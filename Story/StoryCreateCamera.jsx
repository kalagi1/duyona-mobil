import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, TouchableOpacity, StyleSheet, Text, Animated, Easing, PanResponder } from "react-native";
import { Alert } from "../app/src/lib/feedback/store";
import { Camera, useCameraDevice } from "react-native-vision-camera";
import Ionicons from "react-native-vector-icons/Ionicons";
import { launchImageLibrary } from "react-native-image-picker";
import { useTranslation } from "react-i18next";
import ViewShot from "react-native-view-shot";
import { captureRef } from "react-native-view-shot";
import useActiveFocus from "../../hooks/useActiveFocus";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MediaZoomView from "./MediaZoomView";
import { normalizeImageOrientation } from "../../services/normalizeMedia";

const GRID_LAYOUTS = {
    "1x1": [
        { x: 0, y: 0, w: 100, h: 50 },
        { x: 0, y: 50, w: 100, h: 50 },
    ],
    "1x2": [
        { x: 0, y: 0, w: 100, h: 50 },
        { x: 0, y: 50, w: 50, h: 50 },
        { x: 50, y: 50, w: 50, h: 50 },
    ],
    "2x2": [
        { x: 0, y: 0, w: 50, h: 50 },
        { x: 50, y: 0, w: 50, h: 50 },
        { x: 0, y: 50, w: 50, h: 50 },
        { x: 50, y: 50, w: 50, h: 50 },
    ],
    "3x3": (() => {
        const cells = [];
        const size = 100 / 3;
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
                cells.push({ x: c * size, y: r * size, w: size, h: size });
            }
        }
        return cells;
    })(),
};

const getGridLayoutForMode = (mode) => GRID_LAYOUTS[mode] || [];
const CAMERA_ZOOM_FACTORS = [0.5, 1, 2, 3];
const createGridMediaItem = (input) => {
    if (!input) return null;
    if (typeof input === "string") {
        return {
            uri: input,
            scale: 1,
            translateX: 0,
            translateY: 0,
            rotation: 0,
        };
    }
    if (!input?.uri) return null;
    return {
        uri: input.uri,
        scale: Number(input?.scale || 1) || 1,
        translateX: Number(input?.translateX || 0) || 0,
        translateY: Number(input?.translateY || 0) || 0,
        rotation: Number(input?.rotation || 0) || 0,
    };
};

export default function StoryCreateCamera({
    onCapture,
    initialCameraPosition = "back",
    onOpenGallery,
    onGridModeChange,
    pendingGalleryItem,
    onGridMediaConsumed,
    bottomInsetOverride = null,
    stageRadius = 0,
    stageBackgroundColor = "#000000",
}) {
    const { t } = useTranslation("common");
    const insets = useSafeAreaInsets();
    const isActive = useActiveFocus();
    const MAX_STORY_VIDEO_MS = 15000;
    const cameraRef = useRef(null);
    const [cameraPosition, setCameraPosition] = useState(initialCameraPosition);
    const device = useCameraDevice(cameraPosition);
    const [isRecording, setIsRecording] = useState(false);
    const [cameraZoom, setCameraZoom] = useState(1);
    const [selectedZoomFactor, setSelectedZoomFactor] = useState(1);
    const mergeRef = useRef(null);
    const swipeHandledRef = useRef(false);
    const effectiveBottomInset =
        bottomInsetOverride == null ? Math.max(insets.bottom || 0, 8) : Number(bottomInsetOverride) || 0;
    const bottomDockHeight = Math.max(effectiveBottomInset, 8) + 56;

    // 🧩 Grid state
    const [gridMode, setGridMode] = useState(null); // null | "1x1" | "1x2" | "2x2" | "3x3"
    const [showGridMenu, setShowGridMenu] = useState(false);
    const [gridImages, setGridImages] = useState({});
    const [activeIndex, setActiveIndex] = useState(0);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [isMerging, setIsMerging] = useState(false);
    // 🔍 Grid doldu mu kontrolü
    const isGridComplete = gridMode
        ? Object.keys(gridImages).length === getGridLayoutForMode(gridMode).length
        : false;

    // 🎞️ Animasyonlar
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const progressAnim = useRef(new Animated.Value(0)).current;
    const recordLoopRef = useRef(null);

    const stopRecordAnimation = () => {
        if (recordLoopRef.current) {
            recordLoopRef.current.stop();
            recordLoopRef.current = null;
        }
    };

    // 📸 Fotoğraf çek
    const handleSingleTap = async () => {
        if (isRecording) return;
        try {
            const photo = await cameraRef.current.takePhoto({
                qualityPrioritization: "speed",
            });

            const rawUri = "file://" + photo.path;
            const normalizedPhoto = await normalizeImageOrientation({
                uri: rawUri,
                width: Number(photo?.width) || null,
                height: Number(photo?.height) || null,
                orientation: photo?.orientation,
                exifOrientation:
                    photo?.metadata?.Exif?.Orientation ??
                    photo?.metadata?.Orientation ??
                    null,
            });
            const uri = normalizedPhoto?.uri || rawUri;
            const meta = {
                width: Number(normalizedPhoto?.width) || Number(photo?.width) || null,
                height: Number(normalizedPhoto?.height) || Number(photo?.height) || null,
                orientation: photo?.orientation || null,
            };
            if (gridMode) handleGridInsert(uri);
            else onCapture(uri, "photo", "camera", meta);
        } catch (err) {
            console.error("📸 Fotoğraf hatası:", err);
            Alert.alert(t("common.error"), t("looklive.camera.photoCaptureFailed"));
        }
    };

    const resolveAssetUri = (asset) => {
        if (!asset) return null;
        const raw = asset.fileCopyUri || asset.uri;
        if (!raw) return null;
        if (raw.startsWith("file://") || raw.startsWith("content://")) return raw;
        if (raw.startsWith("/")) return `file://${raw}`;
        return raw;
    };
    const getOrderedRemainingGridSlots = useCallback(() => {
        const layout = getGridLayoutForMode(gridMode);
        if (!layout.length) return [];
        const ordered = [];
        for (let step = 0; step < layout.length; step++) {
            const index = (activeIndex + step) % layout.length;
            if (!gridImages[index]) {
                ordered.push(index);
            }
        }
        return ordered;
    }, [activeIndex, gridImages, gridMode]);

    const insertAssetsIntoGrid = useCallback(async (assets = []) => {
        const remainingSlots = getOrderedRemainingGridSlots();
        if (!remainingSlots.length) return;

        const normalizedItems = [];
        for (const asset of assets) {
            const resolvedUri = resolveAssetUri(asset);
            if (!resolvedUri) continue;
            const isVideo = String(asset?.type || "").startsWith("video");
            if (isVideo) continue;
            if (resolvedUri) {
                normalizedItems.push(createGridMediaItem(resolvedUri));
            }
            if (normalizedItems.length >= remainingSlots.length) break;
        }

        if (!normalizedItems.length) return;

        setGridImages((prev) => {
            const updated = { ...prev };
            normalizedItems.forEach((item, idx) => {
                const slotIndex = remainingSlots[idx];
                if (slotIndex == null) return;
                updated[slotIndex] = item;
            });

            const nextEmpty = remainingSlots[normalizedItems.length] ?? -1;
            if (nextEmpty !== -1) {
                setActiveIndex(nextEmpty);
            }
            return updated;
        });
    }, [getOrderedRemainingGridSlots]);

    // 📥 Galeriden seç
    const pickFromGallery = useCallback(async () => {
        if (onOpenGallery) {
            onOpenGallery();
            return;
        }
        const res = await launchImageLibrary({
            mediaType: "mixed",
            includeExtra: true,
            selectionLimit: gridMode ? Math.max(getOrderedRemainingGridSlots().length, 1) : 1,
        });
        if (res.assets?.length) {
            if (gridMode) {
                const hasVideo = res.assets.some((item) =>
                    String(item?.type || "").startsWith("video")
                );
                if (hasVideo) {
                    Alert.alert(t("common.warning"), t("looklive.create.gridVideoWarning"));
                    return;
                }
                await insertAssetsIntoGrid(res.assets);
                return;
            }
            const item = res.assets[0];
            const isVideo = String(item.type || "").startsWith("video");
            const resolvedUri = resolveAssetUri(item);
            if (!resolvedUri) return;

            if (isVideo) {
                const durMs = item.duration ? item.duration * 1000 : 0;
                if (durMs && durMs > MAX_STORY_VIDEO_MS) {
                    Alert.alert(t("common.warning"), t("looklive.camera.videoLimit"));
                    return;
                }
                onCapture(resolvedUri, "video", "gallery");
                return;
            }
            onCapture(resolvedUri, "photo", "gallery");
        }
    }, [getOrderedRemainingGridSlots, gridMode, insertAssetsIntoGrid, onCapture, onOpenGallery, t]);

    const bottomDockPanResponder = useMemo(
        () =>
            PanResponder.create({
                onMoveShouldSetPanResponder: (_, gestureState) =>
                    Math.abs(gestureState.dy) > Math.abs(gestureState.dx) &&
                    gestureState.dy < -12,
                onPanResponderGrant: () => {
                    swipeHandledRef.current = false;
                },
                onPanResponderMove: (_, gestureState) => {
                    if (swipeHandledRef.current) return;
                    if (gestureState.dy < -48) {
                        swipeHandledRef.current = true;
                        pickFromGallery();
                    }
                },
                onPanResponderRelease: () => {
                    swipeHandledRef.current = false;
                },
                onPanResponderTerminate: () => {
                    swipeHandledRef.current = false;
                },
            }),
        [pickFromGallery]
    );

    const mergeGridImages = async () => {
        try {
            setDeleteTarget(null);
            setIsMerging(true);
            await new Promise((resolve) => setTimeout(resolve, 40));
            const uri = await captureRef(mergeRef, { format: "jpg", quality: 0.9 });
            setIsMerging(false);
            onCapture(uri, "photo", "camera"); // birleşik kareyi tek fotoğraf olarak gönder
        } catch (err) {
            setIsMerging(false);
            console.error("🧩 Grid birleştirme hatası:", err);
            Alert.alert(t("common.error"), t("looklive.camera.gridMergeFailed"));
        }
    };


    // 🧠 Grid’e yeni resim ekle
    const handleGridInsert = useCallback((asset) => {
        setGridImages((prev) => {
            const nextItem = createGridMediaItem(asset);
            if (!nextItem?.uri) return prev;
            const updated = { ...prev, [activeIndex]: nextItem };

            const gridSize = getGridLayoutForMode(gridMode).length;

            let nextIndex = -1;
            for (let i = 0; i < gridSize; i++) {
                if (!updated[i]) {
                    nextIndex = i;
                    break;
                }
            }
            setActiveIndex(nextIndex === -1 ? activeIndex : nextIndex);
            return updated;
        });
    }, [activeIndex, gridMode]);

    const updateGridCellTransform = useCallback((index, patch = {}) => {
        setGridImages((prev) => {
            const current = createGridMediaItem(prev?.[index]);
            if (!current?.uri) return prev;
            return {
                ...prev,
                [index]: {
                    ...current,
                    scale: patch?.scale == null ? current.scale : Number(patch.scale) || 1,
                    translateX:
                        patch?.translateX == null ? current.translateX : Number(patch.translateX) || 0,
                    translateY:
                        patch?.translateY == null ? current.translateY : Number(patch.translateY) || 0,
                    rotation:
                        patch?.rotation == null ? current.rotation : Number(patch.rotation) || 0,
                },
            };
        });
    }, []);

    // 🗑 Görsel sil
    const removeImage = (i) => {
        setGridImages((prev) => {
            const updated = { ...prev };
            delete updated[i];
            setActiveIndex(i);
            setDeleteTarget(null);
            return updated;
        });
    };

    // 🎥 Video Kaydı
    const handlePressIn = async () => {
        if (gridMode) return;
        try {
            setIsRecording(true);
            startRecordAnimation();

            Animated.timing(progressAnim, {
                toValue: 1,
                duration: MAX_STORY_VIDEO_MS,
                useNativeDriver: false,
            }).start();

            await cameraRef.current.startRecording({
                fileType: "mp4",
                maxDuration: Math.round(MAX_STORY_VIDEO_MS / 1000),
                onRecordingFinished: (video) => {
                    onCapture("file://" + video.path, "video", "camera");
                    resetRecord();
                },
                onRecordingError: () => resetRecord(),
            });
        } catch (e) {
            console.error("🎥 Kayıt hatası:", e);
            resetRecord();
        }
    };

    const handlePressOut = async () => {
        if (isRecording && cameraRef.current) {
            await cameraRef.current.stopRecording();
            resetRecord();
        }
    };

    const resetRecord = () => {
        setIsRecording(false);
        stopRecordAnimation();
        Animated.parallel([
            Animated.timing(progressAnim, { toValue: 0, duration: 0, useNativeDriver: false }),
            Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
        ]).start();
    };

    const startRecordAnimation = () => {
        if (!isActive) return;
        stopRecordAnimation();
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(scaleAnim, {
                    toValue: 1.2,
                    duration: 500,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(scaleAnim, {
                    toValue: 1,
                    duration: 500,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
            ])
        );
        recordLoopRef.current = loop;
        loop.start();
    };

    useEffect(() => {
        if (!isActive) stopRecordAnimation();
    }, [isActive]);

    const minZoom = Number(device?.minZoom) || 1;
    const maxZoom = Number(device?.maxZoom) || 1;
    const neutralZoom = Number(device?.neutralZoom) || 1;
    const zoomOptions = useMemo(
        () =>
            CAMERA_ZOOM_FACTORS.map((factor) => ({
                factor,
                value: Math.max(minZoom, Math.min(neutralZoom * factor, maxZoom)),
            })),
        [maxZoom, minZoom, neutralZoom]
    );

    useEffect(() => {
        if (!device) return;
        const next = Math.max(minZoom, Math.min(neutralZoom, maxZoom));
        setCameraZoom(next);
        setSelectedZoomFactor(1);
    }, [device, maxZoom, minZoom, neutralZoom]);

    useEffect(() => {
        if (initialCameraPosition && initialCameraPosition !== cameraPosition) {
            setCameraPosition(initialCameraPosition);
        }
    }, [initialCameraPosition, cameraPosition]);

    useEffect(() => {
        if (typeof onGridModeChange === "function") {
            onGridModeChange(!!gridMode);
        }
    }, [gridMode, onGridModeChange]);

    useEffect(() => {
        const uri = pendingGalleryItem?.uri;
        if (!uri || !gridMode) return;
        const type = String(pendingGalleryItem?.type || "").toLowerCase();
        if (type.startsWith("video")) {
            Alert.alert(t("common.warning"), t("looklive.create.gridVideoWarning"));
            onGridMediaConsumed?.();
            return;
        }
        const run = async () => {
            handleGridInsert(uri);
            onGridMediaConsumed?.();
        };
        run();
    }, [
        pendingGalleryItem?.uri,
        pendingGalleryItem?.type,
        gridMode,
        onGridMediaConsumed,
        handleGridInsert,
        t,
    ]);

    // 🔳 Grid render
    const renderGridLayout = () => {
        if (!gridMode) return null;

        const layout = getGridLayoutForMode(gridMode);

        return (
            <View style={styles.gridOverlay}>
                {layout.map((rect, i) => {
                    const filled = createGridMediaItem(gridImages[i]);
                    const isActive = i === activeIndex;
                    const isDeleteMode = deleteTarget === i;

                    return (
                        <TouchableOpacity
                            key={i}
                            activeOpacity={0.9}
                            style={[
                                styles.gridCell,
                                isActive && !filled ? styles.gridCellActive : null,
                                {
                                    width: `${rect.w}%`,
                                    height: `${rect.h}%`,
                                    left: `${rect.x}%`,
                                    top: `${rect.y}%`,
                                },
                            ]}
                            onPress={() => {
                                if (filled) {
                                    setActiveIndex(i);
                                    setDeleteTarget(null);
                                } else if (isActive) {
                                    handleSingleTap();
                                } else {
                                    setActiveIndex(i);
                                    setDeleteTarget(null);
                                }
                            }}
                            onLongPress={() => {
                                if (filled) setDeleteTarget(i);
                            }}
                            delayLongPress={250}
                        >
                            {filled ? (
                                <>
                                    <MediaZoomView
                                        uri={filled.uri}
                                        mediaType="image"
                                        resizeMode="cover"
                                        gesturesEnabled={isActive && !isMerging}
                                        minScale={0.75}
                                        maxScale={5}
                                        doubleTapScale={2.2}
                                        manualScale={filled.scale}
                                        initialTranslateX={filled.translateX}
                                        initialTranslateY={filled.translateY}
                                        initialRotation={filled.rotation}
                                        containerStyle={styles.gridImage}
                                        mediaStyle={styles.gridImage}
                                        onTransformCommit={(transform) =>
                                            updateGridCellTransform(i, transform)
                                        }
                                    />
                                    {!isMerging && isDeleteMode && (
                                        <View style={styles.deleteOverlay}>
                                            <TouchableOpacity
                                                style={styles.deleteBtn}
                                                onPress={() => removeImage(i)}
                                            >
                                                <Ionicons name="trash-outline" size={26} color="#fff" />
                                            </TouchableOpacity>
                                        </View>
                                    )}
                                </>
                            ) : (
                                null
                            )}
                        </TouchableOpacity>
                    );
                })}

                {/* Çizgiler */}
                {!isMerging && gridMode === "1x1" && (
                    <View
                        style={[
                            styles.gridLine,
                            { top: "50%", left: 0, width: "100%", height: 0.6 },
                        ]}
                    />
                )}
                {!isMerging && gridMode === "1x2" && (
                    <>
                        <View
                            style={[
                                styles.gridLine,
                                { top: "50%", left: 0, width: "100%", height: 0.6 },
                            ]}
                        />
                        <View
                            style={[
                                styles.gridLine,
                                { top: "50%", left: "50%", width: 0.6, height: "50%" },
                            ]}
                        />
                    </>
                )}
                {!isMerging && gridMode === "2x2" && (
                    <>
                        <View
                            style={[
                                styles.gridLine,
                                { left: "50%", top: 0, height: "100%", width: 0.6 },
                            ]}
                        />
                        <View
                            style={[
                                styles.gridLine,
                                { top: "50%", left: 0, width: "100%", height: 0.6 },
                            ]}
                        />
                    </>
                )}
                {!isMerging && gridMode === "3x3" && (
                    <>
                        <View
                            style={[
                                styles.gridLine,
                                { left: "33.333%", top: 0, height: "100%", width: 0.6 },
                            ]}
                        />
                        <View
                            style={[
                                styles.gridLine,
                                { left: "66.666%", top: 0, height: "100%", width: 0.6 },
                            ]}
                        />
                        <View
                            style={[
                                styles.gridLine,
                                { top: "33.333%", left: 0, width: "100%", height: 0.6 },
                            ]}
                        />
                        <View
                            style={[
                                styles.gridLine,
                                { top: "66.666%", left: 0, width: "100%", height: 0.6 },
                            ]}
                        />
                    </>
                )}
            </View>
        );
    };

    if (!device)
        return (
            <View style={styles.center}>
                <Text style={{ color: "#fff" }}>{t("lookplay.camera.notFound")}</Text>
            </View>
        );

    return (
        <View
            style={[
                styles.container,
                stageRadius
                    ? {
                        borderRadius: stageRadius,
                        overflow: "hidden",
                        backgroundColor: stageBackgroundColor,
                    }
                    : null,
            ]}
        >
            <View style={[styles.previewStage, { bottom: 0 }]}>
            <ViewShot ref={mergeRef} style={{ flex: 1 }} options={{ format: "jpg", quality: 0.9 }}>
                {/* Kamera pozisyonu grid'e göre değişsin */}
                <Camera
                    ref={cameraRef}
                    device={device}
                    isActive
                    photo
                    video
                    outputOrientation="device"
                    zoom={cameraZoom}
                    style={[
                        StyleSheet.absoluteFill,
                        isMerging ? styles.hiddenCameraPreview : null,
                    ]}
                />
                {renderGridLayout()}
            </ViewShot>

            <View style={styles.rightToolbar}>
                <TouchableOpacity
                    onPress={() => setShowGridMenu(!showGridMenu)}
                    style={[
                        styles.toolbarButton,
                        gridMode && styles.toolbarButtonActive,
                    ]}
                >
                    <Ionicons name="grid-outline" size={18} color="#fff" />
                    <Text style={styles.toolbarLabel}>Grid</Text>
                </TouchableOpacity>
                {showGridMenu && (
                    <View style={styles.gridDropdown}>
                        {[t("looklive.camera.gridOff"), "1x1", "1x2", "2x2", "3x3"].map((mode, index) => {
                            const isGridOff = index === 0;
                            const isGridActive = isGridOff ? !gridMode : gridMode === mode;
                            return (
                                <TouchableOpacity
                                    key={index}
                                    onPress={() => {
                                        if (isGridOff) {
                                            setGridMode(null);
                                            setGridImages({});
                                            setActiveIndex(0);
                                            setDeleteTarget(null);
                                        } else {
                                            setGridMode(mode);
                                            setGridImages({});
                                            setActiveIndex(0);
                                            setDeleteTarget(null);
                                        }
                                        setShowGridMenu(false);
                                    }}
                                    style={[
                                        styles.gridOption,
                                        isGridActive && styles.activeGrid,
                                    ]}
                                >
                                    <Text style={[styles.gridText, isGridActive && styles.gridTextActive]}>
                                        {isGridOff ? t("looklive.camera.gridOff") : mode.replace("x", "×")}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                )}
            </View>
            </View>

            <View
                style={[styles.bottomDock, { height: bottomDockHeight }]}
                {...bottomDockPanResponder.panHandlers}
            >
            {/* 🔘 Alt Kontroller */}
            <View style={[styles.controls, { bottom: Math.max(effectiveBottomInset, 8) + 8 }]}>
                {isGridComplete ? (
                    <View style={styles.captureRow}>
                        <TouchableOpacity
                            onPress={pickFromGallery}
                            style={[styles.sideActionBtn, styles.sideActionBtnLeft]}
                            activeOpacity={0.85}
                        >
                            <Ionicons name="images-outline" size={22} color="#fff" />
                        </TouchableOpacity>
                        <View style={styles.captureCenterWrap}>
                            <TouchableOpacity
                                onPress={mergeGridImages}
                                activeOpacity={0.8}
                                style={styles.checkBtn}
                            >
                                <Ionicons name="checkmark-done-outline" size={38} color="#fff" />
                            </TouchableOpacity>
                        </View>
                        <TouchableOpacity
                            onPress={() => setCameraPosition((p) => (p === "back" ? "front" : "back"))}
                            style={[styles.sideActionBtn, styles.sideActionBtnRight]}
                            activeOpacity={0.85}
                        >
                            <Ionicons name="camera-reverse-outline" size={22} color="#fff" />
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={styles.captureWrap}>
                        {!gridMode && (
                            <View style={styles.zoomSelector}>
                                {zoomOptions.map((level) => {
                                    const active = selectedZoomFactor === level.factor;
                                    return (
                                        <TouchableOpacity
                                            key={String(level.factor)}
                                            style={[
                                                styles.zoomChip,
                                                active && styles.zoomChipActive,
                                            ]}
                                            onPress={() => {
                                                setSelectedZoomFactor(level.factor);
                                                setCameraZoom(level.value);
                                            }}
                                            activeOpacity={0.85}
                                        >
                                            <Text
                                                style={[
                                                    styles.zoomChipText,
                                                    active && styles.zoomChipTextActive,
                                                ]}
                                            >
                                                {level.factor}x
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}
                        <View style={styles.captureRow}>
                            <TouchableOpacity
                                onPress={pickFromGallery}
                                style={[styles.sideActionBtn, styles.sideActionBtnLeft]}
                                activeOpacity={0.85}
                            >
                                <Ionicons name="images-outline" size={22} color="#fff" />
                            </TouchableOpacity>
                            <View style={styles.captureCenterWrap}>
                                <TouchableOpacity
                                    onPress={handleSingleTap}
                                    onLongPress={handlePressIn}
                                    onPressOut={handlePressOut}
                                    delayLongPress={150}
                                    activeOpacity={0.8}
                                >
                                    <Animated.View
                                        style={[
                                            styles.recordOuter,
                                            { transform: [{ scale: scaleAnim }], borderColor: isRecording ? "#ff2d55" : "#fff" },
                                        ]}
                                    >
                                        <View
                                            style={[styles.recordInner, { backgroundColor: isRecording ? "#ff2d55" : "#fff" }]}
                                        />
                                    </Animated.View>
                                </TouchableOpacity>
                            </View>
                            <TouchableOpacity
                                onPress={() => setCameraPosition((p) => (p === "back" ? "front" : "back"))}
                                style={[styles.sideActionBtn, styles.sideActionBtnRight]}
                                activeOpacity={0.85}
                            >
                                <Ionicons name="camera-reverse-outline" size={22} color="#fff" />
                            </TouchableOpacity>
                        </View>
                    </View>
                )}
            </View>
            </View>
        </View>
    );
}

/* 🎨 Styles */
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: "#000" },
    previewStage: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        backgroundColor: "#000",
    },
    bottomDock: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "transparent",
    },
    center: { flex: 1, justifyContent: "center", alignItems: "center" },
    hiddenCameraPreview: {
        opacity: 0,
    },

    controls: {
        position: "absolute",
        bottom: 20,
        width: "100%",
        alignItems: "center",
        justifyContent: "center",
    },
    captureCenterWrap: {
        alignItems: "center",
        justifyContent: "center",
        minWidth: 104,
    },
    recordOuter: {
        width: 90,
        height: 90,
        borderRadius: 45,
        borderWidth: 3,
        justifyContent: "center",
        alignItems: "center",
    },
    recordInner: {
        width: 68,
        height: 68,
        borderRadius: 34,
    },
    captureWrap: {
        width: "100%",
        alignItems: "center",
        gap: 12,
    },
    captureRow: {
        width: "100%",
        alignItems: "center",
        justifyContent: "center",
        minHeight: 90,
    },
    sideActionBtn: {
        position: "absolute",
        bottom: 20,
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: "rgba(255,255,255,0.15)",
        alignItems: "center",
        justifyContent: "center",
    },
    sideActionBtnLeft: {
        left: 24,
    },
    sideActionBtnRight: {
        right: 24,
    },
    zoomSelector: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 8,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: "rgba(0,0,0,0.35)",
    },
    zoomChip: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 14,
        backgroundColor: "rgba(255,255,255,0.15)",
    },
    zoomChipActive: {
        backgroundColor: "#fff",
    },
    zoomChipText: {
        color: "#fff",
        fontSize: 12,
        fontWeight: "600",
    },
    zoomChipTextActive: {
        color: "#111",
    },

    gridOverlay: {
        ...StyleSheet.absoluteFillObject,
        flexDirection: "row",
        flexWrap: "wrap",
    },
    gridCell: {
        justifyContent: "center",
        alignItems: "center",
        position: "absolute",
        overflow: "hidden",
    },
    gridCellActive: {
        borderWidth: 1.5,
        borderColor: "rgba(255,255,255,0.88)",
    },
    gridImage: { width: "100%", height: "100%" },

    deleteOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(0,0,0,0.45)",
        justifyContent: "center",
        alignItems: "center",
    },
    deleteBtn: {
        backgroundColor: "rgba(255,255,255,0.2)",
        borderRadius: 40,
        padding: 16,
    },
    gridLine: {
        position: "absolute",
        backgroundColor: "rgba(255,255,255,0.25)",
    },

    rightToolbar: {
        position: "absolute",
        right: 14,
        top: 104,
        alignItems: "flex-end",
        zIndex: 20,
        gap: 12,
    },
    toolbarButton: {
        width: 58,
        minHeight: 58,
        borderRadius: 29,
        backgroundColor: "rgba(0,0,0,0.42)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.12)",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        paddingVertical: 8,
    },
    toolbarButtonActive: {
        backgroundColor: "rgba(245,158,11,0.24)",
        borderColor: "rgba(252,211,77,0.48)",
    },
    toolbarLabel: {
        color: "#fff",
        fontWeight: "800",
        fontSize: 10,
    },
    gridDropdown: {
        position: "absolute",
        right: 0,
        top: 140,
        backgroundColor: "rgba(7,12,18,0.88)",
        borderRadius: 18,
        paddingVertical: 8,
        paddingHorizontal: 8,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.10)",
        minWidth: 86,
        gap: 6,
    },
    gridOption: {
        minHeight: 38,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255,255,255,0.07)",
    },
    activeGrid: {
        backgroundColor: "#FFFFFF",
    },
    gridText: {
        color: "#FFFFFF",
        fontWeight: "800",
        fontSize: 13,
        textAlign: "center"
    },
    gridTextActive: {
        color: "#111827",
    },
    checkBtn: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: "rgba(255,255,255,0.15)",
        justifyContent: "center",
        alignItems: "center",
        borderWidth: 2,
        borderColor: "#fff",
    },

});
