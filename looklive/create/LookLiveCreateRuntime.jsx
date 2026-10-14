// src/screens/story/StoryCreate.jsx
import React, { useEffect, useContext, useRef, useState, useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Alert, Dimensions, FlatList, Animated, Platform, Keyboard, KeyboardAvoidingView, PanResponder, Modal, Pressable, ActivityIndicator, DeviceEventEmitter, Image as RNImage } from "react-native";
import Image from "../../../components/ui/AppImage";
import { ColorMatrix } from "react-native-color-matrix-image-filters";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CameraRoll } from "@react-native-camera-roll/camera-roll";
import { useTranslation } from "react-i18next";
import Ionicons from "react-native-vector-icons/Ionicons";
import LinearGradient from "react-native-linear-gradient";
import StoryCreateCamera from "../../../screens/Story/StoryCreateCamera";
import LocationSticker from "../../../screens/Story/LocationSticker";
import TextSticker from "../../../screens/Story/TextSticker";
import MediaZoomView from "../../../screens/Story/MediaZoomView";
import StoryDrawLayer from "../../../screens/Story/StoryDrawLayer";
import StoryTextToolbar from "../../../screens/Story/StoryTextToolbar";
import TextEditorModal from "../../../screens/Story/TextEditorModal";
import LinkSticker from "../../../screens/Story/LinkSticker";
import StoryCanvasEditor from "../../../screens/Story/StoryCanvasEditor";
import { MallContext } from "../../../contexts/MallContext";
import { AuthContext } from "../../../contexts/AuthContext";
import client from "../../../api/client";
import ViewShot from "react-native-view-shot";
import ImageResizer from "react-native-image-resizer";
import { showMessage } from "react-native-flash-message";
import {
    clampStoryStickerTopLeft,
    getStoryImageRect,
    storyStickerAbsoluteFromRelative,
    storyStickerRelativeFromAbsolute,
} from "../../../components/stories/storyLayout";
import { computeContrastColor } from "../../../screens/Story/editorUtils";
import { APP_FULLSCREEN_STATUS_BG } from "../../../system/statusBar";
import { SCREEN_APPEARANCE, useScreenAppearance } from "../../../system/screenAppearance";
import CustomButton from "../../../components/CustomButton";
import { COMMON_ICONS } from "../../../assets/brandAssets";
import useNetworkStatus from "../../../hooks/useNetworkStatus";
import { persistMediaForOffline } from "../../../services/offlineMedia";
import { palette } from "../../../design/colors";
import { useTheme } from "../../../contexts/ThemeContext";
import { useIsFocused } from "@react-navigation/native";
import { triggerLightFilterHaptic } from "../../../utils/haptics";
import {
    STORY_FILTER_PRESETS,
    getStoryFilterPreset,
} from "../../../components/stories/storyFilters";
import { DEFAULT_STORY_TEXT_PRESET } from "../../../screens/Story/storyTextFonts";
import {
    check,
    PERMISSIONS,
    request,
    RESULTS,
} from "react-native-permissions";
import useLinkPreviewConfirmation from "../../../hooks/useLinkPreviewConfirmation";
import LinkPreviewConfirmCard from "../../../components/ui/LinkPreviewConfirmCard";
import LinkTypeSelector from "../../../components/ui/LinkTypeSelector";
import { normalizeLinkType } from "../../../utils/linkSticker";
import { resetRootToMainTab } from "../../../navigation/rootNavigation";
import FullScreenContainer from "../../../components/layout/FullScreenContainer";
import useStoryUploadSync from "../../../components/stories/hooks/useStoryUploadSync";
import {
    LOOKPLAY_FRAME_RADIUS,
    LOOKPLAY_FRAME_SIDE_INSET,
    LOOKPLAY_FRAME_TOP_GAP,
} from "../../../screens/Reels/lookPlayFrame";
import useStoryEditorEngine from "../editor/useStoryEditorEngine";
const { width: W, height: H } = Dimensions.get("window");
const HEADER_HEIGHT = 55;
const IMAGE_RATIO = 9 / 16;
const DRAW_COLORS = [
    "#FFFFFF",
    palette.blue[500],
    "#FF5A5F",
    "#FFD166",
    "#06D6A0",
    "#118AB2",
    "#9B5DE5",
    "#F15BB5",
    "#000000",
];
const DRAW_SIZES = [5, 10, 16];
const MAX_DRAW_STROKES = 20;
const VIDEO_RATES = [1, 1.25, 1.5, 2];
const getFileExt = (uri = "") => {
    const clean = String(uri || "").split("?")[0];
    const ext = clean.split(".").pop();
    return ext ? ext.toLowerCase() : "";
};
const getVideoFileMeta = (uri = "") => {
    const ext = getFileExt(uri);
    if (ext === "mov") return { name: "story.mov", type: "video/quicktime" };
    if (ext === "m4v") return { name: "story.m4v", type: "video/x-m4v" };
    return { name: "story.mp4", type: "video/mp4" };
};
const isAllowedImageExt = (ext) =>
    ext === "jpg" || ext === "jpeg" || ext === "png";
const normalizeSearchText = (value = "") =>
    String(value || "")
        .toLocaleLowerCase("tr-TR")
        .replace(/i̇/g, "i")
        .replace(/ı/g, "i")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
const normalizeUrl = (value = "") => {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://${raw}`;
};
/* ================= SHEET CONFIG ================= */
// “Yukarı çekince sheet” için: kapalıyken ekran dışında, açılınca aşağıdan gelir.
const SHEET_MIN_Y = H * 0.45; // yarım açık
const SHEET_MAX_Y = H * 0.1;  // full open
const SHEET_CLOSED_Y = H;     // tamamen kapalı
const DRAG_THRESHOLD = 80;
export default function StoryCreate({ navigation, route }) {
    useScreenAppearance(SCREEN_APPEARANCE.FORCED_DARK_MEDIA);
    const isFocused = useIsFocused();
    /* ================= CONTEXT ================= */
    const theme = useTheme();
    const { t } = useTranslation("common");
    const { mallList, fetchNextPage, mallLoading, hasMore } = useContext(MallContext);
    const storyUploadSync = useStoryUploadSync();
    const {
        fetchStories,
        addPendingStory,
        addOptimisticStory,
        removePendingStory,
    } = storyUploadSync;
    const { user } = useContext(AuthContext);
    const isOnline = useNetworkStatus();
    const businessId =
        user?.business?.id ?? user?.business_id ?? user?.businessId ?? null;
    const isMallBusiness =
        user?.business?.category?.value === "mall" ||
        user?.business?.category === "mall";
    const isBusinessUser = !!businessId;
    const ownMall = useMemo(() => {
        if (!isMallBusiness || !businessId) return null;
        return {
            id: businessId,
            business_name:
                user?.business?.business_name || user?.business?.name || "AVM",
        };
    }, [isMallBusiness, businessId, user?.business?.business_name, user?.business?.name]);
    const [businessMalls, setBusinessMalls] = useState([]);
    /* ================= STATE ================= */
    const [mediaMeta, setMediaMeta] = useState(null); // { width, height }
    const [isVideoMuted, setIsVideoMuted] = useState(false);
    const [videoRate, setVideoRate] = useState(1);
    const [zoomSensitivity] = useState(1.35);
    const [activeMediaControl, setActiveMediaControl] = useState(null);
    const activeMediaControlTimer = useRef(null);
    const [linkModalVisible, setLinkModalVisible] = useState(false);
    const [linkDraft, setLinkDraft] = useState("");
    const [linkLabelDraft, setLinkLabelDraft] = useState("");
    const [linkTypeDraft, setLinkTypeDraft] = useState("product");
    const [drawMode, setDrawMode] = useState(false);
    const [drawColor, setDrawColor] = useState(DRAW_COLORS[0]);
    const [drawSize, setDrawSize] = useState(DRAW_SIZES[1]);
    const [drawEraser, setDrawEraser] = useState(false);
    const [mallQuery, setMallQuery] = useState("");
    // overlay drag kilidi
    const [isDraggingOverlay, setIsDraggingOverlay] = useState(false);
    const overlayGestureLock = useRef(false);
    const [imageRect, setImageRect] = useState({
        width: W,
        height: H,
        offsetX: 0,
        offsetY: 0,
    });
    // text edit state
    const [activeTextId, setActiveTextId] = useState(null);
    const [isTextEditing, setIsTextEditing] = useState(false);
    const [activeLayer, setActiveLayer] = useState(null); // "text" | "location"
    const [layerPickerVisible, setLayerPickerVisible] = useState(false);
    const insets = useSafeAreaInsets();
    const shareDockHeight = Math.max(insets.bottom, 6) + 48;
    const {
        media,
        setMedia,
        fitMode,
        setFitMode,
        selectedFilterKey,
        setSelectedFilterKey,
        locationSticker,
        setLocationSticker,
        linkSticker,
        setLinkSticker,
        textStickers,
        setTextStickers,
        drawPaths,
        setDrawPaths,
        erasePaths,
        setErasePaths,
        drawHistory,
        setDrawHistory,
        selectedOverlayId,
        setSelectedOverlayId,
        bringOverlayToFront,
        canUndo: canUndoEditor,
        undo: undoEditor,
        buildEditorPayload,
        buildSubmissionPayload,
    } = useStoryEditorEngine({
        imageRect,
        headerHeight: HEADER_HEIGHT,
    });
    const {
        preview: linkPreview,
        loading: linkPreviewLoading,
        needsConfirmation: linkNeedsConfirmation,
        isConfirmed: isLinkConfirmed,
        confirmedUrl: confirmedLinkUrl,
        confirmPreview: confirmLinkPreview,
        rejectPreview: rejectLinkPreview,
    } = useLinkPreviewConfirmation({
        url: linkDraft,
        label: linkLabelDraft,
        setUrl: setLinkDraft,
        setLabel: setLinkLabelDraft,
        initialConfirmedUrl: linkSticker?.url || "",
    });
    const [textEditorVisible, setTextEditorVisible] = useState(false);
    const [textEditorDraft, setTextEditorDraft] = useState(null);
    const [isEditingExistingText, setIsEditingExistingText] = useState(false);
    const [showTrash, setShowTrash] = useState(false);
    const [isOverTrash, setIsOverTrash] = useState(false);
    const [guideState, setGuideState] = useState({ vertical: false, horizontal: false });
    const [deletingTextId, setDeletingTextId] = useState(null);
    const trashScale = useRef(new Animated.Value(0)).current;
    const guidePulse = useRef(new Animated.Value(0)).current;
    const createNewTextRef = useRef(false);
    // sheet state
    const [sheetVisible, setSheetVisible] = useState(false);
    const [sheetMode, setSheetMode] = useState("actions"); // actions | location
    const drawModeRef = useRef(false);
    const mediaUriRef = useRef(null);
    const sheetVisibleRef = useRef(false);
    const textEditorVisibleRef = useRef(false);
    const draggingOverlayRef = useRef(false);
    const initialMedia = route?.params?.initialMedia || null;
    const republishSource = route?.params?.republishSource || null;
    const [republishDraft, setRepublishDraft] = useState(null);
    const [republishSnapshotPreview, setRepublishSnapshotPreview] = useState(false);
    const fromGrid = !!route?.params?.fromGrid;
    const initialCameraFacing = route?.params?.cameraFacing || "back";
    const [gridModeActive, setGridModeActive] = useState(false);
    const [pendingGridMedia, setPendingGridMedia] = useState(null);
    const [republishCardMode, setRepublishCardMode] = useState("rounded");
    const canvasEditorRef = useRef(null);
    const canvasExportUriRef = useRef("");
    useEffect(() => {
        drawModeRef.current = drawMode;
    }, [drawMode]);

    useEffect(() => {
        mediaUriRef.current = media?.uri || null;
    }, [media?.uri]);

    useEffect(() => {
        sheetVisibleRef.current = sheetVisible;
    }, [sheetVisible]);

    useEffect(() => {
        textEditorVisibleRef.current = textEditorVisible;
    }, [textEditorVisible]);

    useEffect(() => {
        draggingOverlayRef.current = isDraggingOverlay;
    }, [isDraggingOverlay]);

    useEffect(() => {
        if (!media?.uri) {
            setMediaMeta(null);
            return;
        }
        if (media?.width && media?.height) {
            setMediaMeta({
                width: Number(media.width),
                height: Number(media.height),
            });
            return;
        }
        if (media.type === "video") {
            setMediaMeta(null);
            return;
        }
        RNImage.getSize(
            media.uri,
            (width, height) => setMediaMeta({ width, height }),
            () => setMediaMeta(null)
        );
    }, [media]);

    const currentFitMode = useMemo(() => {
        if (fitMode) return fitMode;
        if (activeRepublish?.storyId || media?.source === "story-mention") {
            return "contain";
        }
        // Kamera ve galeriden gelen fotoğraflar ilk açılışta ekranı doldursun.
        if (media?.source === "camera") return "cover";
        if (String(media?.type || "").toLowerCase().startsWith("video")) {
            return "contain";
        }
        return "cover";
    }, [activeRepublish?.storyId, fitMode, media?.source, media?.type]);
    const selectedFilterPreset = useMemo(
        () => getStoryFilterPreset(selectedFilterKey),
        [selectedFilterKey]
    );
    const activeFilterPreviewUri = useMemo(() => {
        if (!media?.uri) return null;
        return String(media?.type || "").toLowerCase().startsWith("video") ? null : media.uri;
    }, [media?.type, media?.uri]);
    const editorLocationSticker = useMemo(() => {
        if (!locationSticker || !imageRect) return locationSticker;
        const size = locationSticker?.size || { width: 160, height: 44 };
        const absolute = storyStickerAbsoluteFromRelative({
            sticker: locationSticker,
            imageRect,
            size,
            fallbackX: W / 2 - size.width / 2,
            fallbackY: HEADER_HEIGHT + 80,
        });
        return {
            ...locationSticker,
            x: absolute.x,
            y: absolute.y,
        };
    }, [imageRect, locationSticker]);

    useEffect(() => {
        setDrawPaths([]);
        setErasePaths([]);
        setDrawHistory([]);
    }, [media?.uri, setDrawHistory, setDrawPaths, setErasePaths]);

    useEffect(() => {
        // Yeni medya seçilince varsayılanı kırpmasız başlat.
        setFitMode(null);
        setSelectedFilterKey("normal");
        setIsVideoMuted(false);
        setVideoRate(1);
        setActiveMediaControl(null);
    }, [media?.uri, setFitMode, setSelectedFilterKey]);

    useEffect(
        () => () => {
            if (activeMediaControlTimer.current) {
                clearTimeout(activeMediaControlTimer.current);
                activeMediaControlTimer.current = null;
            }
        },
        []
    );

    const markMediaControlActive = useCallback((id, keepOpen = false) => {
        if (activeMediaControlTimer.current) {
            clearTimeout(activeMediaControlTimer.current);
            activeMediaControlTimer.current = null;
        }
        setActiveMediaControl(id);
        if (!keepOpen) {
            activeMediaControlTimer.current = setTimeout(() => {
                setActiveMediaControl(null);
                activeMediaControlTimer.current = null;
            }, 1200);
        }
    }, []);
    const toggleFitMode = useCallback(() => {
        markMediaControlActive("fit");
        setFitMode((prev) =>
            (prev || currentFitMode) === "cover" ? "contain" : "cover"
        );
    }, [currentFitMode, markMediaControlActive, setFitMode]);
    const activeRepublish = republishDraft || republishSource || null;
    const republishPreviewStory = useMemo(() => {
        const src = activeRepublish?.story;
        if (!src) return null;
        let parsedLocation =
            src?.location ??
            src?.location_sticker ??
            src?.locationSticker ??
            null;
        if (typeof parsedLocation === "string") {
            try {
                parsedLocation = JSON.parse(parsedLocation);
            } catch {
                parsedLocation = null;
            }
        }
        return {
            ...src,
            location: parsedLocation || null,
        };
    }, [activeRepublish?.story]);

    useEffect(() => {
        if (!initialMedia?.uri) return;
        const resolvedType = String(initialMedia.type || "").toLowerCase().startsWith("video")
            ? "video"
            : "photo";
        if (fromGrid || gridModeActive) {
            if (resolvedType === "video") {
                Alert.alert(t("common.warning"), t("looklive.create.gridVideoWarning"));
                return;
            }
            setPendingGridMedia({ uri: initialMedia.uri, type: resolvedType });
            navigation.setParams({ initialMedia: null, fromGrid: false, republishSource: null });
            return;
        }
        setMedia({
            uri: initialMedia.uri,
            type: resolvedType,
            width: Number(initialMedia?.width) || null,
            height: Number(initialMedia?.height) || null,
            source: String(initialMedia?.source || "gallery"),
        });
        setRepublishSnapshotPreview(!!initialMedia?.republishSnapshot);
        if (republishSource?.storyId) {
            setRepublishDraft(republishSource);
            setRepublishCardMode("rounded");
            setFitMode("contain");
        } else {
            setRepublishDraft(null);
            setFitMode(null);
        }
        navigation.setParams({
            initialMedia: null,
            fromGrid: false,
            republishSource: null,
        });
    }, [
        initialMedia?.uri,
        initialMedia?.type,
        initialMedia?.width,
        initialMedia?.height,
        initialMedia?.source,
        initialMedia?.republishSnapshot,
        republishSource,
        gridModeActive,
        fromGrid,
        navigation,
        setMedia,
        setFitMode,
        t,
    ]);

    useEffect(() => {
        const sub = DeviceEventEmitter.addListener("storyGallerySelect", (payload) => {
            if (!payload?.uri) return;
            const resolvedType = String(payload.type || "").toLowerCase().startsWith("video")
                ? "video"
                : "photo";
            const shouldGrid = payload.fromGrid || gridModeActive;
            if (shouldGrid) {
                if (resolvedType === "video") {
                    Alert.alert(t("common.warning"), t("looklive.create.gridVideoWarning"));
                    return;
                }
                setPendingGridMedia({ uri: payload.uri, type: resolvedType });
                return;
            }
            setMedia({
                uri: payload.uri,
                type: resolvedType,
                width: Number(payload?.width) || null,
                height: Number(payload?.height) || null,
                source: String(payload?.source || "gallery"),
            });
            setRepublishSnapshotPreview(!!payload?.republishSnapshot);
        });
        return () => sub.remove();
    }, [gridModeActive, setMedia, t]);

    const gallerySwipeResponder = useRef(
        PanResponder.create({
            onMoveShouldSetPanResponder: (_, g) => {
                if (mediaUriRef.current) return false;
                if (
                    sheetVisibleRef.current ||
                    textEditorVisibleRef.current ||
                    draggingOverlayRef.current
                ) {
                    return false;
                }
                if (overlayGestureLock.current) return false;
                if (drawModeRef.current) return false;
                const absDx = Math.abs(g.dx);
                const absDy = Math.abs(g.dy);
                return g.dy < -30 && absDy > absDx * 1.2;
            },
            onPanResponderRelease: (_, g) => {
                if (overlayGestureLock.current || draggingOverlayRef.current) return;
                if (g.dy < -80) {
                    navigation.navigate("StoryAdd", {
                        galleryOnly: true,
                        fromGrid: gridModeActive,
                    });
                }
            },
        })
    ).current;
    const ensureJpegUri = useCallback(async (inputUri) => {
        if (!inputUri) return inputUri;
        try {
            const baseWidth = Math.max(1, Number(imageRect.width) || W || 1080);
            const baseHeight = Math.max(1, Number(imageRect.height) || H || 1920);
            const targetWidth = 1080;
            const targetHeight = Math.max(
                1,
                Math.round((targetWidth * baseHeight) / baseWidth)
            );
            const resized = await ImageResizer.createResizedImage(
                inputUri,
                targetWidth,
                targetHeight,
                "JPEG",
                80
            );
            return resized?.uri || inputUri;
        } catch {
            return inputUri;
        }
    }, [imageRect.height, imageRect.width]);
    const applyFilterSelection = useCallback((nextKey) => {
        if (!nextKey || nextKey === selectedFilterKey) return;
        triggerLightFilterHaptic();
        setSelectedFilterKey(nextKey);
    }, [selectedFilterKey, setSelectedFilterKey]);
    const cycleFilterByStep = useCallback((step) => {
        if (!step) return;
        const currentIndex = STORY_FILTER_PRESETS.findIndex(
            (item) => item.key === selectedFilterKey
        );
        const safeIndex = currentIndex >= 0 ? currentIndex : 0;
        const nextIndex = Math.max(
            0,
            Math.min(STORY_FILTER_PRESETS.length - 1, safeIndex + step)
        );
        if (nextIndex === safeIndex) return;
        applyFilterSelection(STORY_FILTER_PRESETS[nextIndex].key);
    }, [applyFilterSelection, selectedFilterKey]);
    /* ================= KEYBOARD ================= */
    const [keyboardOpen, setKeyboardOpen] = useState(false);
    const kbHeight = useRef(new Animated.Value(0)).current;
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const [keyboardScreenY, setKeyboardScreenY] = useState(H);
    const editRestorePos = useRef(null);
    useEffect(() => {
        const showEvt = Platform.OS === "ios" ? "keyboardWillChangeFrame" : "keyboardDidShow";
        const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
        const s1 = Keyboard.addListener(showEvt, (e) => {
            const h = e?.endCoordinates?.height ?? 0;
            const screenY = e?.endCoordinates?.screenY ?? 0;
            const windowH = Dimensions.get("window").height;
            const safeHeight = Math.max(0, windowH - screenY);
            const nextHeight = safeHeight > 0 ? safeHeight : h;
            const isOpen = nextHeight > 0;
            setKeyboardOpen(isOpen);
            setKeyboardHeight(nextHeight);
            setKeyboardScreenY(screenY || H);
            Animated.timing(kbHeight, {
                toValue: nextHeight,
                duration: 160,
                useNativeDriver: false,
            }).start();
        });
        const s2 = Keyboard.addListener(hideEvt, () => {
            setKeyboardOpen(false);
            setKeyboardHeight(0);
            setKeyboardScreenY(H);
            Animated.timing(kbHeight, {
                toValue: 0,
                duration: 140,
                useNativeDriver: false,
            }).start();
            // ❗ edit state BURADA ASLA KAPATILMAZ
        });
        return () => {
            s1.remove();
            s2.remove();
        };
    }, [kbHeight]);
    /* ================= TOOLBAR VISIBILITY ================= */
    // İstek: klavye açıkken toolbar açık olsun, drag moddayken olmasın
    const showTextToolbar = isTextEditing && !isDraggingOverlay;
    const moveTextToEditPosition = useCallback(() => {
        if (!activeTextId) return;
        const target = textStickers.find((t) => t.id === activeTextId);
        if (!target) return;
        if (!editRestorePos.current) {
            editRestorePos.current = { x: target.x, y: target.y };
        }
        const targetY = Math.max(
            insets.top + 24,
            (keyboardScreenY || H) - 240
        );
        setTextStickers((prev) =>
            prev.map((t) =>
                t.id === activeTextId
                    ? {
                        ...t,
                        x: 16,
                        y: targetY,
                        style: { ...(t.style ?? {}), textAlign: "left" },
                    }
                    : t
            )
        );
    }, [activeTextId, textStickers, keyboardScreenY, insets.top, setTextStickers]);
    /* ================= SHEET ANIMATION ================= */
    const sheetY = useRef(new Animated.Value(SHEET_CLOSED_Y)).current;
    const lastSheetY = useRef(SHEET_MIN_Y);
    const openSheet = useCallback((toFull = false) => {
        if (keyboardOpen) Keyboard.dismiss();
        setSheetVisible(true); // ✅ modal render
        const y = toFull ? SHEET_MAX_Y : SHEET_MIN_Y;
        lastSheetY.current = y;
        Animated.spring(sheetY, {
            toValue: y,
            useNativeDriver: true,
        }).start();
    }, [keyboardOpen, sheetY]);
    const [isSharing, setIsSharing] = useState(false);
    const [shareModalVisible, setShareModalVisible] = useState(false);
    const [isSavingImage, setIsSavingImage] = useState(false);
    const closeSheet = useCallback(() => {
        Animated.spring(sheetY, {
            toValue: SHEET_CLOSED_Y,
            useNativeDriver: true,
        }).start(() => {
            setSheetVisible(false);
            setSheetMode("actions");
        });
    }, [sheetY]);
    const ensureSavePermission = useCallback(async () => {
        if (Platform.OS === "ios") {
            const permissionsToTry = [
                PERMISSIONS.IOS.PHOTO_LIBRARY_ADD_ONLY,
                PERMISSIONS.IOS.PHOTO_LIBRARY,
            ];
            for (const permission of permissionsToTry) {
                let result = await check(permission);
                if (result !== RESULTS.GRANTED && result !== RESULTS.LIMITED) {
                    result = await request(permission);
                }
                if (result === RESULTS.GRANTED || result === RESULTS.LIMITED) {
                    return true;
                }
            }
            return false;
        }
        const permission =
            Number(Platform.Version) >= 33
                ? PERMISSIONS.ANDROID.READ_MEDIA_IMAGES
                : PERMISSIONS.ANDROID.WRITE_EXTERNAL_STORAGE;
        let result = await check(permission);
        if (result !== RESULTS.GRANTED) {
            result = await request(permission);
        }
        return result === RESULTS.GRANTED;
    }, []);
    const handleSaveToGallery = useCallback(async () => {
        if (!media?.uri || isSavingImage) return;
        setIsSavingImage(true);
        try {
            const allowed = await ensureSavePermission();
            if (!allowed) {
                showMessage({
                    message: t("common.permissionRequired"),
                    description: t("looklive.create.savePermissionDescription"),
                    type: "warning",
                    duration: 2400,
                });
                return;
            }
            Keyboard.dismiss();
            await new Promise((resolve) => requestAnimationFrame(() => resolve()));
            await new Promise((resolve) => setTimeout(resolve, 40));

            let exportUri =
                republishSnapshotPreview && canvasEditorRef.current?.exportImage
                    ? await canvasEditorRef.current.exportImage()
                    : null;

            const captureOptions = {
                format: "png",
                quality: 1,
                result: "tmpfile",
            };

            if (!exportUri) {
                try {
                    exportUri = await storyRef.current?.capture?.(captureOptions);
                } catch {
                    exportUri = null;
                }
            }

            if (!exportUri) {
                await new Promise((resolve) => setTimeout(resolve, 120));
                try {
                    exportUri = await storyRef.current?.capture?.(captureOptions);
                } catch {
                    exportUri = null;
                }
            }

            const targetUri =
                exportUri ||
                (String(media?.type || "").toLowerCase().startsWith("video") ? null : media?.uri) ||
                null;
            if (!targetUri) {
                throw new Error("save_capture_missing");
            }
            try {
                await CameraRoll.save(targetUri, { type: "photo" });
            } catch {
                await CameraRoll.saveAsset(targetUri, { type: "photo" });
            }
            showMessage({
                message: t("looklive.create.saveSuccessTitle"),
                description: t("looklive.create.saveSuccessDescription"),
                type: "success",
                duration: 2200,
            });
        } catch {
            showMessage({
                message: t("looklive.create.saveFailedTitle"),
                description: t("looklive.create.saveFailedDescription"),
                type: "warning",
                duration: 2200,
            });
        } finally {
            setIsSavingImage(false);
        }
    }, [ensureSavePermission, isSavingImage, media?.type, media?.uri, republishSnapshotPreview, t]);
    const sheetPanResponder = useRef(
        PanResponder.create({
            onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8,
            onPanResponderGrant: () => {
                sheetY.stopAnimation();
            },
            onPanResponderMove: (_, g) => {
                const next = lastSheetY.current + g.dy;
                // clamp
                sheetY.setValue(Math.min(SHEET_CLOSED_Y, Math.max(SHEET_MAX_Y, next)));
            },
            onPanResponderRelease: (_, g) => {
                // aşağı çek -> kapat
                if (g.dy > DRAG_THRESHOLD) {
                    closeSheet();
                    return;
                }
                // yukarı çek -> full
                if (g.dy < -DRAG_THRESHOLD) {
                    lastSheetY.current = SHEET_MAX_Y;
                    openSheet(true);
                    return;
                }
                // orta -> min open
                lastSheetY.current = SHEET_MIN_Y;
                openSheet(false);
            },
        })
    ).current;
    const handleShare = useCallback(async () => {
        const notifyStoryMentions = async (storyId, mentionMeta = []) => {
            const cleanId = Number(storyId);
            if (!Number.isFinite(cleanId) || cleanId <= 0) return;
            const users = (Array.isArray(mentionMeta) ? mentionMeta : [])
                .map((item) => ({
                    user_id: item?.user_id || item?.userId || null,
                    business_id: item?.business_id || item?.businessId || null,
                    handle: item?.handle || null,
                }))
                .filter((item) => item.user_id || item.business_id || item.handle);
            if (!users.length) return;
            const tries = [
                () => client.post(`/stories/${cleanId}/mentions/notify`, { mentions: users }),
                () => client.post(`/looklive/${cleanId}/mentions/notify`, { mentions: users }),
                () => client.post("/stories/mentions/notify", { story_id: cleanId, mentions: users }),
                () => client.post("/notifications/story-mention", { story_id: cleanId, mentions: users }),
            ];
            for (const run of tries) {
                try {
                    await run();
                    break;
                } catch (e) {
                    const status = Number(e?.response?.status || 0);
                    if (![404, 405, 422, 501].includes(status)) break;
                }
            }
        };
        const queueStory = async ({
            uri,
            isVideo,
            filterKey,
            fitMode: pendingFitMode,
            locationPayload,
            textPayload,
            linkPayload,
            mentionsPayload,
        }) => {
            const offlineMedia = await persistMediaForOffline([
                { uri, type: isVideo ? "video" : "image" },
            ]);
            const safeUri = offlineMedia?.[0]?.uri || uri;
            await addPendingStory({
                media: { uri: safeUri },
                type: isVideo ? "video" : "photo",
                filterKey: filterKey || "normal",
                fitMode: pendingFitMode || currentFitMode || "contain",
                locationSticker: locationPayload,
                textSticker: textPayload,
                linkSticker: linkPayload,
                sourceStory: activeRepublish
                    ? {
                        source_story_id: Number(activeRepublish?.storyId) || null,
                        source_user_id: Number(activeRepublish?.userId) || null,
                        source_story_style: String(republishCardMode || "rounded"),
                    }
                    : null,
                mentions: mentionsPayload?.mentions || [],
                mentionsMeta: mentionsPayload?.mentionMeta || [],
            });
            setShareModalVisible(false);
            setIsSharing(false);
            showMessage({
                message: t("offline.noConnection"),
                description: t("offline.storyQueued"),
                type: "info",
                duration: 2600,
            });
            resetRootToMainTab("Home");
        };
        let isVideo = false;
        let uri = null;
        let locationPayload = null;
        let textPayload = null;
        let linkPayload = null;
        let mentionsPayload = { mentions: [], mentionMeta: [] };
        let optimisticStoryId = null;
        let editorSnapshot = null;
        let submissionPayload = null;
        try {
            editorSnapshot = buildEditorPayload();
            if (!editorSnapshot?.media?.uri) {
                throw new Error("Media missing");
            }
            if (isBusinessUser && !isMallBusiness && !locationSticker) {
                Alert.alert(
                    t("looklive.create.businessLocationRequiredTitle"),
                    t("looklive.create.businessLocationRequiredDescription")
                );
                setSheetMode("location");
                openSheet(false);
                return;
            }
            const mediaType = String(editorSnapshot?.media?.type || media?.type || "").toLowerCase();
            const isRepublishCompose = !!activeRepublish?.storyId;
            isVideo = !isRepublishCompose && (mediaType === "video" || mediaType.startsWith("video"));
            if (isVideo) {
                uri = editorSnapshot.media.uri;
            } else if (republishSnapshotPreview && canvasEditorRef.current?.exportImage) {
                const exported = await canvasEditorRef.current.exportImage();
                uri = exported || (await storyRef.current.capture());
            } else {
                uri = await storyRef.current.capture();
            }
            if (isVideo) {
                showMessage({
                    message: t("looklive.create.videoPreparingTitle"),
                    description: t("looklive.create.videoPreparingDescription"),
                    type: "info",
                    duration: 1600,
                });
            } else {
                uri = await ensureJpegUri(uri);
            }
            submissionPayload = buildSubmissionPayload();
            locationPayload = submissionPayload.locationSticker;
            textPayload = submissionPayload.textSticker;
            linkPayload = submissionPayload.linkSticker
                ? {
                    ...submissionPayload.linkSticker,
                    url: normalizeUrl(submissionPayload.linkSticker.url),
                }
                : null;
            mentionsPayload = submissionPayload.mentions;
            if (!isOnline) {
                await queueStory({
                    uri,
                    isVideo,
                    filterKey: submissionPayload.filterKey,
                    fitMode: submissionPayload.fitMode || currentFitMode || "contain",
                    locationPayload,
                    textPayload,
                    linkPayload,
                    mentionsPayload,
                });
                return;
            }
            optimisticStoryId = await addOptimisticStory?.({
                media: { uri },
                type: isVideo ? "video" : "photo",
                filterKey: submissionPayload.filterKey,
                fitMode: submissionPayload.fitMode || currentFitMode || "contain",
                locationSticker: locationPayload,
                textSticker: textPayload,
                linkSticker: linkPayload,
                mentions: mentionsPayload?.mentions || [],
                mentionsMeta: mentionsPayload?.mentionMeta || [],
                sourceStory: activeRepublish
                    ? {
                        source_story_id: Number(activeRepublish?.storyId) || null,
                        source_user_id: Number(activeRepublish?.userId) || null,
                        source_story_style: String(republishCardMode || "rounded"),
                    }
                    : null,
            });
            const fd = new FormData();
            fd.append("type", isVideo ? "video" : "photo");
            fd.append("caption", "");
            fd.append("fit_mode", submissionPayload.fitMode || currentFitMode);
            fd.append("filter_key", submissionPayload.filterKey);
            const videoMeta = isVideo ? getVideoFileMeta(uri) : null;
            fd.append("media[]", {
                uri,
                type: isVideo ? videoMeta.type : "image/jpeg",
                name: isVideo ? videoMeta.name : "story.jpg",
            });
            if (locationPayload) {
                fd.append("mall_id", String(locationPayload?.target_id || locationSticker?.id || ""));
                fd.append("mall_name", String(locationPayload?.title || locationSticker?.title || ""));
                fd.append("location_sticker", JSON.stringify(locationPayload));
            }
            if (textPayload) {
                fd.append("text_sticker", JSON.stringify(textPayload));
            }
            if (linkPayload) {
                fd.append("link_sticker", JSON.stringify(linkPayload));
                fd.append("link_url", linkPayload.url);
            }
            if (activeRepublish?.storyId) {
                fd.append("source_story_id", String(Number(activeRepublish.storyId)));
            }
            if (activeRepublish?.userId) {
                fd.append("source_user_id", String(Number(activeRepublish.userId)));
            }
            if (activeRepublish?.storyId) {
                fd.append("source_story_style", String(republishCardMode || "rounded"));
            }
            // NOTE:
            // Mention bilgisi story payload'ına yazılınca bazı backend akışlarında
            // viewer'da ikinci bir mention katmanı oluşabiliyor.
            // Bildirimleri create sonrası notifyStoryMentions ile gönderiyoruz.
            const createRes = await client.post("/stories", fd, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            const createdStoryId =
                createRes?.data?.data?.id ||
                createRes?.data?.story?.id ||
                createRes?.data?.id ||
                null;
            await notifyStoryMentions(createdStoryId, mentionsPayload.mentionMeta);
            if (optimisticStoryId) {
                removePendingStory?.(optimisticStoryId);
            }
            await fetchStories({ force: true });
            setShareModalVisible(false);
            setIsSharing(false);
            showMessage({
                message: t("looklive.create.publishSuccessTitle"),
                description: t("looklive.create.publishSuccessDescription"),
                type: "success",
                icon: "success",
                duration: 2500,
            });
            resetRootToMainTab("Home");
        } catch (e) {
            console.log("Story upload error:", e);
            setIsSharing(false);
            setShareModalVisible(false);
            if (optimisticStoryId) {
                removePendingStory?.(optimisticStoryId);
            }
            if (!e?.response && uri) {
                try {
                    await queueStory({
                        uri,
                        isVideo,
                        filterKey: submissionPayload.filterKey,
                        fitMode: submissionPayload.fitMode || currentFitMode || "contain",
                        locationPayload,
                        textPayload,
                        linkPayload,
                        mentionsPayload,
                    });
                    return;
                } catch { }
            }
            const serverMessage = e?.response?.data?.message;
            if (serverMessage && String(serverMessage).includes("media.0")) {
                Alert.alert(
                    t("common.error"),
                    t("looklive.create.videoPrepareFailed")
                );
            } else {
                Alert.alert(t("common.error"), t("looklive.create.shareFailed"));
            }
        }
    }, [
        media,
        locationSticker,
        fetchStories,
        isOnline,
        addPendingStory,
        addOptimisticStory,
        ensureJpegUri,
        activeRepublish,
        republishCardMode,
        republishSnapshotPreview,
        isBusinessUser,
        isMallBusiness,
        currentFitMode,
        buildEditorPayload,
        buildSubmissionPayload,
        setSheetMode,
        openSheet,
        removePendingStory,
        t,
    ]);
    const storyRef = useRef(null);
    /* ================= ACTIONS (SHEET) ================= */
    const defaultTextPayload = useMemo(
        () => ({
            text: "",
            preset: DEFAULT_STORY_TEXT_PRESET.key,
            color: "#FFFFFF",
            align: "left",
            mode: "plain",
            fontSize: 34,
            letterSpacing: DEFAULT_STORY_TEXT_PRESET.style.letterSpacing ?? 0,
            fontWeight: DEFAULT_STORY_TEXT_PRESET.style.fontWeight ?? "normal",
            fontStyle: DEFAULT_STORY_TEXT_PRESET.style.fontStyle ?? "normal",
            fontFamily: DEFAULT_STORY_TEXT_PRESET.style.fontFamily,
            canvasBgEnabled: false,
            canvasBgColor: "#000000",
        }),
        []
    );
    const mapPayloadToStyle = (payload) => ({
        color:
            payload.mode === "bg"
                ? computeContrastColor(payload.bgColor ?? payload.color)
                : payload.color,
        fontSize: payload.fontSize,
        fontFamily: payload.fontFamily,
        fontWeight: payload.fontWeight,
        fontStyle: payload.fontStyle,
        letterSpacing: payload.letterSpacing ?? 0,
        textAlign: payload.align,
        backgroundMode:
            payload.mode === "bg" ? "solid" : payload.mode === "outline" ? "soft" : "none",
        bgColor: payload.mode === "bg" ? payload.bgColor ?? payload.color : payload.bgColor,
        mentions: Array.isArray(payload.mentions) ? payload.mentions : [],
        mentionsMeta: Array.isArray(payload.mentionsMeta)
            ? payload.mentionsMeta
            : [],
    });
    const addTextSticker = useCallback(() => {
        createNewTextRef.current = true;
        setIsEditingExistingText(false);
        setActiveTextId(null);
        setTextEditorDraft({
            ...defaultTextPayload,
            canvasBgEnabled: storyBgEnabled,
            canvasBgColor: storyBgColor,
        });
        setTextEditorVisible(true);
        setIsTextEditing(true);
        setActiveLayer("text");
        closeSheet();
    }, [closeSheet, storyBgEnabled, storyBgColor, defaultTextPayload]);
    const addMentionSticker = useCallback(() => {
        createNewTextRef.current = true;
        setIsEditingExistingText(false);
        setActiveTextId(null);
        setTextEditorDraft({
            ...defaultTextPayload,
            text: "@",
            canvasBgEnabled: storyBgEnabled,
            canvasBgColor: storyBgColor,
        });
        setTextEditorVisible(true);
        setIsTextEditing(true);
        setActiveLayer("text");
        closeSheet();
    }, [closeSheet, defaultTextPayload, storyBgColor, storyBgEnabled]);
    const addLocationSticker = useCallback(
        (mall) => {
            setLocationSticker({
                id: mall.id,
                title: mall.business_name,
                x: 0.5,
                y: 0.18,
                anchor: "center",
                coordinateSpace: "image_rect",
                mode: "black_fill", // 👈 DEFAULT
                scale: 1,
            });
            setActiveLayer("location");
            closeSheet();
        },
        [closeSheet, setLocationSticker]
    );
    const openLinkEditor = useCallback(() => {
        if (!linkModalVisible) {
            setLinkDraft(linkSticker?.url || "");
            setLinkLabelDraft(linkSticker?.label || "");
            setLinkTypeDraft(normalizeLinkType(linkSticker?.type || "product"));
        }
        setLinkModalVisible(true);
    }, [linkModalVisible, linkSticker?.label, linkSticker?.type, linkSticker?.url]);
    const saveLinkSticker = useCallback(() => {
        const nextUrl = normalizeUrl(linkDraft);
        if (!nextUrl) {
            setLinkSticker(null);
            setLinkModalVisible(false);
            return;
        }
        if (!/^https?:\/\/[^\s]+$/i.test(nextUrl)) {
            Alert.alert(t("looklive.link.invalidTitle"), t("looklive.link.invalidDescription"));
            return;
        }
        if (nextUrl !== confirmedLinkUrl) {
            Alert.alert(t("looklive.link.previewTitle"), t("looklive.link.previewRequired"));
            return;
        }
        setLinkSticker((prev) => ({
            url: nextUrl,
            label: String(linkLabelDraft || "").trim() || t("looklive.link.defaultLabel"),
            type: normalizeLinkType(linkTypeDraft),
            x: Number.isFinite(prev?.x) ? prev.x : 16,
            y: Number.isFinite(prev?.y) ? prev.y : HEADER_HEIGHT + 40,
            mode: prev?.mode || "black_fill",
            size: prev?.size || null,
        }));
        setLinkModalVisible(false);
    }, [confirmedLinkUrl, linkDraft, linkLabelDraft, linkTypeDraft, setLinkSticker, t]);
    const lockMallSelection = useMemo(
        () => isBusinessUser && isMallBusiness,
        [isBusinessUser, isMallBusiness]
    );
    const handleOpenLocationSheet = useCallback(() => {
        if (lockMallSelection && ownMall?.id) {
            if (!locationSticker?.id) {
                addLocationSticker(ownMall);
            } else {
                setActiveLayer("location");
            }
            return;
        }
        setMallQuery("");
        if (!isBusinessUser) {
            fetchNextPage?.({ reset: true, search: "", loadAll: true });
        }
        setSheetMode("location");
        openSheet(false);
    }, [
        addLocationSticker,
        fetchNextPage,
        isBusinessUser,
        locationSticker?.id,
        lockMallSelection,
        openSheet,
        ownMall,
        setSheetMode,
    ]);
    useEffect(() => {
        if (!isBusinessUser || isMallBusiness) return;
        const fetchBusinessMalls = async () => {
            try {
                const res = await client.get("/business/malls");
                const list = Array.isArray(res?.data?.data) ? res.data.data : [];
                setBusinessMalls(list);
            } catch {
                setBusinessMalls([]);
            }
        };
        fetchBusinessMalls();
    }, [isBusinessUser, isMallBusiness]);
    useEffect(() => {
        if (!isMallBusiness) return;
        if (!media?.uri) return;
        if (locationSticker) return;
        if (!ownMall?.id) return;
        setLocationSticker({
            id: ownMall.id,
            title: ownMall.business_name,
            x: 0.5,
            y: 0.18,
            anchor: "center",
            coordinateSpace: "image_rect",
            mode: "black_fill",
            scale: 1,
        });
        setActiveLayer("location");
    }, [isMallBusiness, media?.uri, locationSticker, ownMall?.id, ownMall?.business_name, setLocationSticker]);
    const mallInitials = useCallback((name = "") => {
        return name
            .trim()
            .split(" ")
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0])
            .join("")
            .toUpperCase();
    }, []);
    const renderSheetContent = () => {
        if (sheetMode === "location") {
            return (
                <>
                    <View style={styles.sheetTopRow}>
                        <View style={{ width: 60 }} />
                        <Text style={styles.sheetTitle}>{t("lookplay.create.selectLocation")}</Text>
                        <View style={{ width: 60 }} />
                    </View>
                    {!lockMallSelection && (
                        <View style={styles.locationSearchBar}>
                            <Ionicons name="search-outline" size={18} color="#6B7280" />
                            <TextInput
                                placeholder={t("lookplay.create.searchMall")}
                                placeholderTextColor="#9CA3AF"
                                style={styles.locationSearchInput}
                                value={mallQuery}
                                onChangeText={setMallQuery}
                                returnKeyType="search"
                                autoCorrect={false}
                                autoCapitalize="none"
                            />
                            {!!mallQuery && (
                                <TouchableOpacity
                                    onPress={() => setMallQuery("")}
                                    style={styles.locationSearchClear}
                                    activeOpacity={0.7}
                                >
                                    <Ionicons name="close-circle" size={18} color="#9CA3AF" />
                                </TouchableOpacity>
                            )}
                        </View>
                    )}
                    <FlatList
                        data={filteredMalls}
                        keyExtractor={(i) => String(i.id)}
                        style={{ marginBottom: keyboardOpen ? keyboardHeight : 0 }}
                        onEndReachedThreshold={0.4}
                        onEndReached={() => {
                            if (lockMallSelection || isBusinessUser) return;
                            if (hasMore && !mallLoading) {
                                fetchNextPage({ search: mallQuery, loadAll: true });
                            }
                        }}
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode="on-drag"
                        onScrollBeginDrag={() => Keyboard.dismiss()}
                        contentContainerStyle={
                            filteredMalls.length === 0
                                ? {
                                      paddingBottom: insets.bottom + 24 + (keyboardOpen ? keyboardHeight : 0),
                                      flexGrow: 1,
                                  }
                                : {
                                      paddingBottom: insets.bottom + 24 + (keyboardOpen ? keyboardHeight : 0),
                                  }
                        }
                        renderItem={({ item }) => {
                            const avatar =
                                item?.user?.avatar?.url ||
                                item?.avatar_url ||
                                item?.avatar?.url ||
                                item?.logo_url ||
                                item?.logo ||
                                item?.cover_url ||
                                item?.cover ||
                                null;
                            return (
                            <TouchableOpacity
                                style={styles.locationItem}
                                onPress={() => {
                                    if (lockMallSelection) return;
                                    Keyboard.dismiss();
                                    addLocationSticker(item);
                                }}
                                activeOpacity={lockMallSelection ? 1 : 0.7}
                                disabled={lockMallSelection}
                            >
                                {avatar ? (
                                    <Image
                                        source={{ uri: avatar }}
                                        style={[
                                            styles.locationAvatar,
                                            {
                                                borderWidth: StyleSheet.hairlineWidth,
                                                borderColor: theme.colors.border,
                                            },
                                        ]}
                                        resizeMode="cover"
                                    />
                                ) : (
                                    <View
                                        style={[
                                            styles.locationAvatarFallback,
                                            {
                                                borderWidth: StyleSheet.hairlineWidth,
                                                borderColor: theme.colors.border,
                                            },
                                        ]}
                                    >
                                        <Text style={styles.locationAvatarText}>
                                            {mallInitials(item.business_name)}
                                        </Text>
                                    </View>
                                )}
                                <Text style={styles.locationText}>{item.business_name}</Text>
                                {(lockMallSelection || locationSticker?.id === item.id) && (
                                    <Ionicons
                                        name="checkmark-circle"
                                        size={18}
                                        color="#16a34a"
                                        style={{ marginLeft: "auto" }}
                                    />
                                )}
                            </TouchableOpacity>
                        );
                        }}
                        ListEmptyComponent={
                            !mallLoading ? (
                                <View style={styles.locationEmptyWrap}>
                                    <Text style={styles.locationEmptyText}>
                                        {t("common.noResults")}
                                    </Text>
                                </View>
                            ) : null
                        }
                        ListFooterComponent={
                            mallLoading ? <ActivityIndicator style={{ padding: 16 }} /> : null
                        }
                    />
                </>
            );
        }
        return null;
    };
    const [storyBgColor, setStoryBgColor] = useState("#000");
    const [storyBgEnabled, setStoryBgEnabled] = useState(false);
    const [showBgPicker, setShowBgPicker] = useState(false);
    const STORY_BG_COLORS = [
        "#000000",
        "#FFFFFF",
        "#4DA6FF",
        "#FF5A5F",
        "#34C759",
        "#FFB703",
        "#8E44AD",
    ];
    const availableMalls = useMemo(() => {
        if (isBusinessUser) {
            if (isMallBusiness) return ownMall ? [ownMall] : [];
            return businessMalls;
        }
        return mallList;
    }, [isBusinessUser, isMallBusiness, ownMall, businessMalls, mallList]);
    const filteredMalls = useMemo(() => {
        const q = normalizeSearchText(mallQuery.trim());
        if (!q) return availableMalls;
        return availableMalls.filter((m) =>
            normalizeSearchText(
                [m?.business_name, m?.name, m?.city, m?.location?.city?.name]
                    .filter(Boolean)
                    .join(" ")
            ).includes(q)
        );
    }, [availableMalls, mallQuery]);
    const screenSize = useMemo(() => ({ width: W, height: H }), []);
    const editBounds = useMemo(
        () => ({
            top: insets.top + 24,
            bottom: (keyboardScreenY || H) - 160,
        }),
        [insets.top, keyboardScreenY]
    );
    /* ================= RENDER ================= */
    const SNAP_THRESHOLD = 90;
    const snapToNearestCorner = ({
        x,
        y,
        stickerWidth,
        stickerHeight,
        imageRect,
        headerHeight,
        margin = 12,
        threshold = SNAP_THRESHOLD,
    }) => {
        const { offsetX, offsetY, width, height } = imageRect;
        const corners = {
            topLeft: {
                x: offsetX + margin,
                y: offsetY + headerHeight + margin,
            },
            topRight: {
                x: offsetX + width - stickerWidth - margin,
                y: offsetY + headerHeight + margin,
            },
            bottomLeft: {
                x: offsetX + margin,
                y: offsetY + height - stickerHeight - margin,
            },
            bottomRight: {
                x: offsetX + width - stickerWidth - margin,
                y: offsetY + height - stickerHeight - margin,
            },
        };
        let nearest = null;
        let minDistance = Infinity;
        Object.entries(corners).forEach(([key, c]) => {
            const dx = x - c.x;
            const dy = y - c.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < minDistance) {
                minDistance = dist;
                nearest = c;
            }
        });
        if (!nearest || minDistance > threshold) return null;
        return nearest;
    };
    const GUIDE_THRESHOLD = 14;
    const updateGuideState = useCallback(
        ({ x, y, width, height }) => {
            const centerX = Number(x || 0) + Number(width || 0) / 2;
            const centerY = Number(y || 0) + Number(height || 0) / 2;
            const imageCenterX = imageRect.offsetX + imageRect.width / 2;
            const imageCenterY = imageRect.offsetY + imageRect.height / 2;
            const next = {
                vertical: Math.abs(centerX - imageCenterX) < GUIDE_THRESHOLD,
                horizontal: Math.abs(centerY - imageCenterY) < GUIDE_THRESHOLD,
            };
            setGuideState((prev) =>
                prev.vertical === next.vertical && prev.horizontal === next.horizontal
                    ? prev
                    : next
            );
        },
        [imageRect]
    );
    const resetGuideState = useCallback(() => {
        setGuideState((prev) =>
            prev.vertical || prev.horizontal ? { vertical: false, horizontal: false } : prev
        );
    }, []);
    const TRASH_HIT = 180;
    const isInTrashZone = useCallback(
        ({ x, y, id }) => {
            if (x == null || y == null) return false;
            const current = textStickers.find((t) => t.id === id);
            const textW = current?.size?.width ?? 160;
            const textH = current?.size?.height ?? 44;
            const centerX = x + textW / 2;
            const centerY = y + textH / 2;
            const trashX = W / 2;
            const trashY = H - (insets.bottom + 70);
            return (
                Math.abs(centerX - trashX) < TRASH_HIT / 2 &&
                Math.abs(centerY - trashY) < TRASH_HIT / 2
            );
        },
        [textStickers, insets.bottom]
    );
    const isLocationInTrashZone = useCallback(
        ({ x, y }) => {
            if (x == null || y == null) return false;
            if (!locationSticker) return false;
            const locW = locationSticker?.size?.width ?? 160;
            const locH = locationSticker?.size?.height ?? 44;
            const centerX = x + locW / 2;
            const centerY = y + locH / 2;
            const trashX = W / 2;
            const trashY = H - (insets.bottom + 70);
            return (
                Math.abs(centerX - trashX) < TRASH_HIT / 2 &&
                Math.abs(centerY - trashY) < TRASH_HIT / 2
            );
        },
        [locationSticker, insets.bottom]
    );
    const isLinkInTrashZone = useCallback(
        ({ x, y }) => {
            if (x == null || y == null) return false;
            if (!linkSticker) return false;
            const linkW = linkSticker?.size?.width ?? 220;
            const linkH = linkSticker?.size?.height ?? 40;
            const centerX = x + linkW / 2;
            const centerY = y + linkH / 2;
            const trashX = W / 2;
            const trashY = H - (insets.bottom + 70);
            return (
                Math.abs(centerX - trashX) < TRASH_HIT / 2 &&
                Math.abs(centerY - trashY) < TRASH_HIT / 2
            );
        },
        [linkSticker, insets.bottom]
    );
    const isOverTrashRef = useRef(false);
    const setIsOverTrashSafe = useCallback((next) => {
        if (isOverTrashRef.current === next) return;
        isOverTrashRef.current = next;
        setIsOverTrash(next);
    }, []);
    const handleTextChangeStyle = useCallback((id, patch) => {
        setTextStickers((prev) =>
            prev.map((item) =>
                item.id === id
                    ? { ...item, style: { ...(item?.style ?? {}), ...patch } }
                    : item
            )
        );
    }, [setTextStickers]);
    const handleTextSizeChange = useCallback((id, size) => {
        setTextStickers((prev) =>
            prev.map((item) => (item.id === id ? { ...item, size } : item))
        );
    }, [setTextStickers]);
    const handleTextRequestSelect = useCallback((id) => {
        setActiveTextId(id);
        setActiveLayer("text");
        setIsTextEditing(false);
        setSelectedOverlayId(id);
        bringOverlayToFront(id);
    }, [bringOverlayToFront, setSelectedOverlayId]);
    const handleTextRequestEdit = useCallback(
        (id) => {
            editRestorePos.current = null;
            createNewTextRef.current = false;
            setIsEditingExistingText(true);
            setActiveTextId(id);
            setActiveLayer("text");
            setSelectedOverlayId(id);
            bringOverlayToFront(id);
            const current = textStickers.find((x) => x.id === id);
            setTextEditorDraft({
                text: current?.text ?? "",
                preset: current?.preset ?? "strong",
                color: current?.style?.color ?? "#FFFFFF",
                align: current?.style?.textAlign ?? "left",
                mode:
                    current?.style?.backgroundMode === "solid"
                        ? "bg"
                        : current?.style?.backgroundMode === "soft"
                        ? "outline"
                        : "plain",
                fontSize: current?.style?.fontSize ?? 34,
                letterSpacing: current?.style?.letterSpacing ?? 0,
                fontWeight: current?.style?.fontWeight ?? "600",
                fontStyle: current?.style?.fontStyle ?? "normal",
                fontFamily:
                    current?.style?.fontFamily ?? DEFAULT_STORY_TEXT_PRESET.style.fontFamily,
                bgColor: current?.style?.bgColor,
                mentions: current?.style?.mentions ?? [],
                mentionsMeta: current?.style?.mentionsMeta ?? [],
                canvasBgEnabled: storyBgEnabled,
                canvasBgColor: storyBgColor,
            });
            setTextEditorVisible(true);
            setIsTextEditing(true);
        },
        [bringOverlayToFront, setSelectedOverlayId, textStickers, storyBgEnabled, storyBgColor]
    );
    const handleTextRequestLayerSelect = useCallback(() => {
        if (textStickers.length > 0 && locationSticker) {
            setLayerPickerVisible(true);
        }
    }, [textStickers.length, locationSticker]);
    const handleTextCommit = useCallback((id, text) => {
        setTextStickers((prev) =>
            prev.map((item) =>
                item.id === id ? { ...item, text, style: item?.style ?? {} } : item
            )
        );
    }, [setTextStickers]);
    const handleTextMove = useCallback(
        (id, pos) => {
            const next = isInTrashZone({ ...pos, id });
            setIsOverTrashSafe(next);
            const current = textStickers.find((t) => t.id === id);
            updateGuideState({
                x: pos.x,
                y: pos.y,
                width: current?.size?.width ?? 160,
                height: current?.size?.height ?? 44,
            });
        },
        [isInTrashZone, setIsOverTrashSafe, textStickers, updateGuideState]
    );
    const handleTextMoveEnd = useCallback(
        (id, pos) => {
            if (isInTrashZone({ ...pos, id })) {
                setDeletingTextId(id);
                setIsOverTrashSafe(false);
                return;
            }
            const current = textStickers.find((t) => t.id === id);
            const stickerWidth = current?.size?.width ?? 160;
            const stickerHeight = current?.size?.height ?? 44;
            const clampedX = Math.max(
                imageRect.offsetX,
                Math.min(
                    pos.x,
                    imageRect.offsetX + imageRect.width - stickerWidth
                )
            );
            const clampedY = Math.max(
                imageRect.offsetY,
                Math.min(
                    pos.y,
                    imageRect.offsetY + imageRect.height - stickerHeight
                )
            );
            const snapped = snapToNearestCorner({
                x: clampedX,
                y: clampedY,
                stickerWidth,
                stickerHeight,
                imageRect,
                headerHeight: HEADER_HEIGHT,
            });
            setTextStickers((prev) =>
                prev.map((item) =>
                    item.id === id
                        ? {
                              ...item,
                              x: snapped?.x ?? clampedX,
                              y: snapped?.y ?? clampedY,
                          }
                        : item
                )
            );
            resetGuideState();
        },
        [imageRect, isInTrashZone, resetGuideState, setIsOverTrashSafe, textStickers, setTextStickers]
    );
    const handleTextDragStateChange = useCallback(
        (v) => {
            setIsDraggingOverlay(v);
            overlayGestureLock.current = v;
            setShowTrash(!!v);
            if (!v) {
                setIsOverTrashSafe(false);
                resetGuideState();
            }
        },
        [resetGuideState, setIsOverTrashSafe]
    );
    const handleTextDeleteComplete = useCallback(
        (id) => {
            setTextStickers((prev) => prev.filter((item) => item.id !== id));
            if (activeTextId === id) {
                setActiveLayer(null);
                setActiveTextId(null);
                setSelectedOverlayId(null);
            }
            setShowTrash(false);
            setDeletingTextId(null);
        },
        [activeTextId, setSelectedOverlayId, setTextStickers]
    );
    const handleLocationMove = useCallback(
        (pos) => {
            const next = isLocationInTrashZone(pos);
            setIsOverTrashSafe(next);
            const nextSize = locationSticker?.size || { width: 160, height: 44 };
            updateGuideState({
                x: pos.x,
                y: pos.y,
                width: nextSize.width,
                height: nextSize.height,
            });
        },
        [isLocationInTrashZone, locationSticker?.size, setIsOverTrashSafe, updateGuideState]
    );
    const handleLocationMoveEnd = useCallback(
        (pos) => {
            if (isLocationInTrashZone(pos)) {
                setLocationSticker(null);
                setShowTrash(false);
                setIsOverTrashSafe(false);
                return;
            }
            const nextSize = locationSticker?.size || { width: 160, height: 44 };
            const clamped = clampStoryStickerTopLeft({
                x: pos.x,
                y: pos.y,
                size: nextSize,
                imageRect,
                padding: 12,
            });
            const snappedCenter = {
                x: imageRect.offsetX + imageRect.width / 2 - nextSize.width / 2,
                y: clamped.y,
            };
            const shouldSnapCenter =
                Math.abs(
                    clamped.x + nextSize.width / 2 - (imageRect.offsetX + imageRect.width / 2)
                ) < 14;
            const normalized = storyStickerRelativeFromAbsolute({
                x: shouldSnapCenter ? snappedCenter.x : clamped.x,
                y: shouldSnapCenter ? snappedCenter.y : clamped.y,
                size: nextSize,
                imageRect,
                anchor: "center",
            });
            setLocationSticker((p) =>
                p
                    ? {
                          ...p,
                          x: normalized.x,
                          y: normalized.y,
                          anchor: "center",
                          coordinateSpace: "image_rect",
                      }
                    : p
            );
            resetGuideState();
        },
        [imageRect, isLocationInTrashZone, locationSticker?.size, resetGuideState, setIsOverTrashSafe, setLocationSticker]
    );
    const handleLocationDragStateChange = useCallback(
        (v) => {
            setIsDraggingOverlay(v);
            overlayGestureLock.current = v;
            setShowTrash(!!v);
            if (!v) {
                setIsOverTrashSafe(false);
                resetGuideState();
            }
        },
        [resetGuideState, setIsOverTrashSafe]
    );
    const handleLinkMove = useCallback(
        (pos) => {
            const next = isLinkInTrashZone(pos);
            setIsOverTrashSafe(next);
            const nextSize = linkSticker?.size || { width: 220, height: 40 };
            updateGuideState({
                x: pos.x,
                y: pos.y,
                width: nextSize.width,
                height: nextSize.height,
            });
        },
        [isLinkInTrashZone, linkSticker?.size, setIsOverTrashSafe, updateGuideState]
    );
    const handleLinkMoveEnd = useCallback(
        (pos) => {
            if (isLinkInTrashZone(pos)) {
                setLinkSticker(null);
                setShowTrash(false);
                setIsOverTrashSafe(false);
                return;
            }
            setLinkSticker((p) =>
                p
                    ? {
                          ...p,
                          x: pos.x,
                          y: Math.max(0, pos.y),
                      }
                    : p
            );
            resetGuideState();
        },
        [isLinkInTrashZone, resetGuideState, setIsOverTrashSafe, setLinkSticker]
    );
    const handleLinkDragStateChange = useCallback(
        (v) => {
            setIsDraggingOverlay(v);
            overlayGestureLock.current = v;
            setShowTrash(!!v);
            if (!v) {
                setIsOverTrashSafe(false);
                resetGuideState();
            }
        },
        [resetGuideState, setIsOverTrashSafe]
    );

    const handleCommitStroke = useCallback(
        (type, stroke) => {
            if (!stroke?.id || !stroke?.d) return;
            if (type === "erase") {
                setErasePaths((prev) => [...prev, stroke]);
            } else {
                setDrawPaths((prev) => [...prev, stroke]);
            }
            setDrawHistory((prev) => {
                const next = [...prev, { id: stroke.id, type }];
                if (next.length > MAX_DRAW_STROKES) {
                    const removed = next.shift();
                    if (removed?.type === "erase") {
                        setErasePaths((p) => p.filter((item) => item.id !== removed.id));
                    } else {
                        setDrawPaths((p) => p.filter((item) => item.id !== removed.id));
                    }
                }
                return next;
            });
        },
        [setDrawHistory, setDrawPaths, setErasePaths]
    );

    const handleUndoDraw = useCallback(() => {
        setDrawHistory((prev) => {
            if (!prev.length) return prev;
            const last = prev[prev.length - 1];
            if (last?.type === "erase") {
                setErasePaths((p) => p.filter((item) => item.id !== last.id));
            } else {
                setDrawPaths((p) => p.filter((item) => item.id !== last.id));
            }
            return prev.slice(0, -1);
        });
    }, [setDrawHistory, setDrawPaths, setErasePaths]);
    const canUndoCurrent = drawHistory.length > 0 || canUndoEditor;

    const toggleDrawMode = useCallback(() => {
        setDrawMode((prev) => {
            const next = !prev;
            if (next) {
                setDrawEraser(false);
                setActiveLayer(null);
                setSelectedOverlayId(null);
                setIsTextEditing(false);
                setTextEditorVisible(false);
                setLayerPickerVisible(false);
                setSheetVisible(false);
            }
            return next;
        });
    }, [setSelectedOverlayId]);
    useEffect(() => {
        const toValue = showTrash ? (isOverTrash ? 1.15 : 1) : 0;
        Animated.timing(trashScale, {
            toValue,
            duration: 120,
            useNativeDriver: true,
        }).start();
    }, [showTrash, isOverTrash, trashScale]);
    useEffect(() => {
        const isCenterGuideActive = guideState.vertical || guideState.horizontal;
        Animated.spring(guidePulse, {
            toValue: isCenterGuideActive ? 1 : 0,
            friction: 8,
            tension: 90,
            useNativeDriver: true,
        }).start();
    }, [guidePulse, guideState.horizontal, guideState.vertical]);
    useEffect(() => {
        if (!isTextEditing || !keyboardOpen) return;
        moveTextToEditPosition();
    }, [isTextEditing, keyboardOpen, keyboardHeight, moveTextToEditPosition]);
    const guidePulseStyle = useMemo(
        () => ({
            opacity: guidePulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.55, 1],
            }),
            transform: [
                {
                    scale: guidePulse.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.985, 1],
                    }),
                },
            ],
        }),
        [guidePulse]
    );
    const safeGuideFrame = useMemo(() => {
        const insetX = Math.min(16, imageRect.width * 0.05);
        const insetTop = Math.min(16, imageRect.height * 0.04);
        const insetBottom = Math.min(34, imageRect.height * 0.08);
        return {
            left: imageRect.offsetX + insetX,
            top: imageRect.offsetY + insetTop,
            width: Math.max(0, imageRect.width - insetX * 2),
            height: Math.max(0, imageRect.height - insetTop - insetBottom),
        };
    }, [imageRect]);
    return (
        <FullScreenContainer
            backgroundColor={APP_FULLSCREEN_STATUS_BG}
            topBackgroundColor={APP_FULLSCREEN_STATUS_BG}
            includeTopSafeArea={false}
            includeBottomSafeArea={false}
            barStyle="light-content"
            contentInsetTop={Math.max(insets.top, 0)}
            safeAreaStyle={styles.container}
        >
            <View {...gallerySwipeResponder.panHandlers} style={styles.gestureLayer}>
            {media && !isTextEditing && !drawMode && (
                <View style={[styles.topActions, { top: insets.top + LOOKPLAY_FRAME_TOP_GAP }]}>
                    <View style={styles.headerActionRow}>
                        <Text style={styles.headerActionLabel}>{t("looklive.editor.location")}</Text>
                        <TouchableOpacity
                            style={styles.headerAction}
                            onPress={handleOpenLocationSheet}
                        >
                            <Image source={COMMON_ICONS.map} resizeMode="contain" style={styles.headerActionIcon} />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.headerActionRow}>
                        <Text style={styles.headerActionLabel}>{t("looklive.editor.mention")}</Text>
                        <TouchableOpacity style={styles.headerAction} onPress={addMentionSticker}>
                            <Ionicons name="at-outline" size={22} color="#fff" />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.headerActionRow}>
                        <Text style={styles.headerActionLabel}>{t("looklive.editor.text")}</Text>
                        <TouchableOpacity
                            style={styles.headerAction}
                            onPress={addTextSticker}
                        >
                            <Ionicons name="text-outline" size={24} color="#fff" />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.headerActionRow}>
                        <Text style={styles.headerActionLabel}>{t("looklive.editor.drawing")}</Text>
                        <TouchableOpacity
                            style={[
                                styles.headerAction,
                                drawMode && styles.headerActionActive,
                            ]}
                            onPress={toggleDrawMode}
                        >
                            <Ionicons name="brush-outline" size={22} color="#fff" />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.headerActionRow}>
                        <Text style={styles.headerActionLabel}>{t("looklive.editor.link")}</Text>
                        <TouchableOpacity style={styles.headerAction} onPress={openLinkEditor}>
                            <Ionicons name="link-outline" size={22} color="#fff" />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.headerActionRow}>
                        <Text style={styles.headerActionLabel}>{t("common.save")}</Text>
                        <TouchableOpacity
                            style={[
                                styles.headerAction,
                                isSavingImage && styles.headerActionDisabled,
                            ]}
                            onPress={handleSaveToGallery}
                            disabled={isSavingImage}
                        >
                            <Ionicons
                                name={isSavingImage ? "hourglass-outline" : "download-outline"}
                                size={22}
                                color="#fff"
                            />
                        </TouchableOpacity>
                    </View>
                    {!activeRepublish?.storyId && !republishSnapshotPreview && (
                        <View style={styles.headerActionRow}>
                            <Text style={styles.headerActionLabel}>
                                {currentFitMode === "cover" ? t("looklive.editor.fill") : t("looklive.editor.fit")}
                            </Text>
                            <TouchableOpacity
                                style={[
                                    styles.headerAction,
                                    activeMediaControl === "fit" && styles.headerActionActive,
                                ]}
                                onPress={toggleFitMode}
                            >
                                <Ionicons
                                    name={currentFitMode === "cover" ? "scan-outline" : "expand-outline"}
                                    size={22}
                                    color="#fff"
                                />
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            )}
            <TouchableOpacity
                style={[styles.backBtn, { top: insets.top + LOOKPLAY_FRAME_TOP_GAP }]}
                onPress={() => navigation.goBack()}
                activeOpacity={0.8}
            >
                <Ionicons name="close-outline" size={30} color="#FFFFFF" />
            </TouchableOpacity>
            <View
                style={[
                    styles.captureViewport,
                    {
                        paddingTop: 0,
                        paddingBottom: shareDockHeight,
                    },
                ]}
            >
            <View style={styles.captureShell}>
                <ViewShot
                    ref={storyRef}
                    collapsable={false}
                    options={{
                        format: "jpg",
                        quality: 0.95,
                        result: "tmpfile",
                    }}
                    style={styles.captureShellInner}
                    pointerEvents="box-none"
                >
                    {/* BODY */}
                    <View
                        onLayout={(e) => {
                            const { width, height } = e.nativeEvent.layout;
                            setImageRect(getStoryImageRect(width, height));
                        }}
                        style={[
                            styles.storyCanvas,
                            {
                                backgroundColor: storyBgEnabled ? storyBgColor : "#0B1826",
                            },
                        ]}
                    >
                        {!media ? (
                            <StoryCreateCamera
                                onCapture={(uri, type, source = "camera", meta = null) =>
                                    {
                                        setRepublishSnapshotPreview(false);
                                        setMedia({
                                            uri,
                                            type,
                                            source: String(source || "camera"),
                                            width: Number(meta?.width) || null,
                                            height: Number(meta?.height) || null,
                                            orientation: meta?.orientation || null,
                                        });
                                    }
                                }
                                initialCameraPosition={initialCameraFacing}
                                onOpenGallery={() =>
                                    navigation.navigate("StoryAdd", {
                                        galleryOnly: true,
                                        fromGrid: gridModeActive,
                                    })
                                }
                                onGridModeChange={setGridModeActive}
                                pendingGalleryItem={pendingGridMedia}
                                onGridMediaConsumed={() => setPendingGridMedia(null)}
                            />
                        ) : (
                            <View
                                style={styles.mediaWrapper}
                                pointerEvents={drawMode ? "none" : "box-none"}
                            >
                                {(() => {
                                    const resizeMode = currentFitMode;
                                    const mediaTypeRaw = String(media?.type || "").toLowerCase();
                                    const isImageMedia = !mediaTypeRaw.startsWith("video");
                                    const allowFreePhotoTransform = false;
                                    return (
                                        republishSnapshotPreview ? (
                                            <View
                                                style={[
                                                    styles.snapshotPreviewFrame,
                                                    currentFitMode === "cover" && styles.snapshotPreviewFill,
                                                ]}
                                                pointerEvents="box-none"
                                            >
                                                <StoryCanvasEditor
                                                    ref={canvasEditorRef}
                                                    imageUri={media.uri}
                                                    initialFullScreen={false}
                                                    backgroundColor={
                                                        storyBgEnabled ? storyBgColor : "#101418"
                                                    }
                                                    onExport={(uri) => {
                                                        canvasExportUriRef.current = uri || "";
                                                    }}
                                                    style={styles.snapshotPreviewMediaContainer}
                                                />
                                            </View>
                                        ) : (
                                            <MediaZoomView
                                                uri={media.uri}
                                                mediaType={media.type}
                                                resizeMode={resizeMode}
                                                gesturesEnabled={!drawMode}
                                                onSingleTap={toggleFitMode}
                                                onHorizontalSwipe={cycleFilterByStep}
                                                filterMatrix={selectedFilterPreset?.matrix || null}
                                                muted={isVideoMuted}
                                                rate={videoRate}
                                                zoomSensitivity={zoomSensitivity}
                                                minScale={1}
                                                maxScale={5.5}
                                                doubleTapScale={2.3}
                                                freePan={allowFreePhotoTransform}
                                                panRequiresTwoFingers
                                                onVideoLoad={(meta) => {
                                                    const natural = meta?.naturalSize;
                                                    if (natural?.width && natural?.height) {
                                                        setMediaMeta({
                                                            width: natural.width,
                                                            height: natural.height,
                                                        });
                                                    }
                                                }}
                                            />
                                        )
                                    );
                                })()}
                                {selectedFilterPreset?.overlays?.length ? (
                                    <View pointerEvents="none" style={styles.filterOverlayLayer}>
                                        {selectedFilterPreset.overlays.map((overlay, index) =>
                                            overlay.type === "gradient" ? (
                                                <LinearGradient
                                                    key={`${selectedFilterPreset.key}-gradient-${index}`}
                                                    colors={overlay.colors}
                                                    start={overlay.start}
                                                    end={overlay.end}
                                                    style={styles.filterOverlayFill}
                                                />
                                            ) : (
                                                <View
                                                    key={`${selectedFilterPreset.key}-solid-${index}`}
                                                    style={[
                                                        styles.filterOverlayFill,
                                                        { backgroundColor: overlay.color },
                                                    ]}
                                                />
                                            )
                                        )}
                                    </View>
                                ) : null}
                            </View>
                        )}
                        {media && (
                            <StoryDrawLayer
                                enabled={drawMode}
                                strokeColor={drawColor}
                                strokeWidth={drawSize}
                                isEraser={drawEraser}
                                drawPaths={drawPaths}
                                eraserPaths={erasePaths}
                                onCanvasLongPress={() => {
                                    setStoryBgColor(drawColor);
                                    setStoryBgEnabled(true);
                                }}
                                onCommitStroke={handleCommitStroke}
                            />
                        )}
                        {media && isDraggingOverlay ? (
                            <View pointerEvents="none" style={styles.guideLayer}>
                                <View
                                    style={[
                                        styles.guideSafeFrame,
                                        {
                                            left: safeGuideFrame.left,
                                            top: safeGuideFrame.top,
                                            width: safeGuideFrame.width,
                                            height: safeGuideFrame.height,
                                        },
                                    ]}
                                />
                                {[1 / 3, 2 / 3].map((step) => (
                                    <View
                                        key={`grid-v-${step}`}
                                        style={[
                                            styles.guideGridVertical,
                                            {
                                                left: imageRect.offsetX + imageRect.width * step - 0.5,
                                                top: imageRect.offsetY,
                                                height: imageRect.height,
                                            },
                                        ]}
                                    />
                                ))}
                                {[1 / 3, 2 / 3].map((step) => (
                                    <View
                                        key={`grid-h-${step}`}
                                        style={[
                                            styles.guideGridHorizontal,
                                            {
                                                top: imageRect.offsetY + imageRect.height * step - 0.5,
                                                left: imageRect.offsetX,
                                                width: imageRect.width,
                                            },
                                        ]}
                                    />
                                ))}
                                {guideState.vertical ? (
                                    <Animated.View
                                        style={[
                                            styles.guideLineVertical,
                                            guidePulseStyle,
                                            {
                                                left: imageRect.offsetX + imageRect.width / 2 - 0.5,
                                                top: imageRect.offsetY,
                                                height: imageRect.height,
                                            },
                                        ]}
                                    />
                                ) : null}
                                {guideState.horizontal ? (
                                    <Animated.View
                                        style={[
                                            styles.guideLineHorizontal,
                                            guidePulseStyle,
                                            {
                                                top: imageRect.offsetY + imageRect.height / 2 - 0.5,
                                                left: imageRect.offsetX,
                                                width: imageRect.width,
                                            },
                                        ]}
                                    />
                                ) : null}
                            </View>
                        ) : null}
                    </View>
                </ViewShot>
                {/* LOCATION STICKER */}
            {media && locationSticker && (
                <LocationSticker
                    sticker={editorLocationSticker}
                    disabled={drawMode}
                    screen={screenSize}
                    headerHeight={HEADER_HEIGHT}
                    isActive={selectedOverlayId === locationSticker?.overlayId}
                        onRequestSelect={() => {
                            setActiveLayer("location");
                            setIsTextEditing(false);
                            if (locationSticker?.overlayId) {
                                setSelectedOverlayId(locationSticker.overlayId);
                                bringOverlayToFront(locationSticker.overlayId);
                            }
                        }}
                        onRequestLayerSelect={() => {
                            if (textStickers.length > 0 && locationSticker) {
                                setLayerPickerVisible(true);
                            }
                        }}
                        onSizeChange={(size) =>
                            setLocationSticker((p) => (p ? { ...p, size } : p))
                        }
                        onStyleChange={(style) =>
                            setLocationSticker((p) => ({ ...p, ...style }))
                        }
                        onMove={handleLocationMove}
                        onMoveEnd={handleLocationMoveEnd}
                        onDeleted={() => setLocationSticker(null)}
                        onDragStateChange={handleLocationDragStateChange}
                    />
                )}
                {media && linkSticker?.url && (
                    <LinkSticker
                        sticker={linkSticker}
                        disabled={drawMode}
                        isActive={selectedOverlayId === linkSticker?.overlayId}
                        screen={screenSize}
                        headerHeight={HEADER_HEIGHT}
                        onRequestSelect={() => {
                            setActiveLayer("link");
                            setIsTextEditing(false);
                            if (linkSticker?.overlayId) {
                                setSelectedOverlayId(linkSticker.overlayId);
                                bringOverlayToFront(linkSticker.overlayId);
                            }
                        }}
                        onRequestLayerSelect={() => setLayerPickerVisible(true)}
                        onMove={handleLinkMove}
                        onMoveEnd={handleLinkMoveEnd}
                        onDragStateChange={handleLinkDragStateChange}
                        onCycleMode={() => {
                            const modes = [
                                "plain_white",
                                "plain_black",
                                "black_fill",
                                "white_fill",
                                "primary_fill",
                                "accent_fill",
                            ];
                            setLinkSticker((prev) => {
                                if (!prev) return prev;
                                const idx = modes.indexOf(String(prev.mode || "black_fill"));
                                const nextMode = modes[(idx + 1) % modes.length];
                                return { ...prev, mode: nextMode };
                            });
                        }}
                        onRequestRemove={() => setLinkSticker(null)}
                        onSizeChange={(size) => {
                            setLinkSticker((prev) => (prev ? { ...prev, size } : prev));
                        }}
                    />
                )}
                {media && textStickers.length > 0 && (
                    <View
                        pointerEvents={
                            textEditorVisible || drawMode ? "none" : "auto"
                        }
                        style={styles.textStickerLayer}
                    >
                        {textStickers.map((t) => {
                            if (
                                textEditorVisible &&
                                isEditingExistingText &&
                                t.id === activeTextId
                            ) {
                                return null;
                            }
                            return (
                                <TextSticker
                                    key={t.id}
                                    id={t.id}
                                    value={t}
                                    isActive={selectedOverlayId === t.id}
                                    isEditing={false}
                                    isDeleting={deletingTextId === t.id}
                                    screen={screenSize}
                                    headerHeight={HEADER_HEIGHT}
                                    editBounds={editBounds}
                                    onChangeStyle={handleTextChangeStyle}
                                    onSizeChange={handleTextSizeChange}
                                    onRequestSelect={handleTextRequestSelect}
                                    onRequestEdit={handleTextRequestEdit}
                                    onRequestLayerSelect={handleTextRequestLayerSelect}
                                    onCommitText={handleTextCommit}
                                    onMove={handleTextMove}
                                    onMoveEnd={handleTextMoveEnd}
                                    onDragStateChange={handleTextDragStateChange}
                                    onDeleteComplete={handleTextDeleteComplete}
                                />
                            );
                        })}
                    </View>
                )}
            </View>
            </View>
            {showTrash && (
                <Animated.View
                    style={[
                        styles.trashZone,
                        { bottom: insets.bottom + 5, transform: [{ scale: trashScale }] },
                    ]}
                >
                    <View style={styles.trashCircle}>
                        <Ionicons name="trash-outline" size={24} color="#fff" />
                    </View>
                    <Text style={styles.trashText}>Sil</Text>
                </Animated.View>
            )}
            {/* TEXT TOOLBAR (klavye açık + edit + drag değilken) */}
            {/* TextEditorModal aktifken eski toolbar kullanılmıyor */}
            <TextEditorModal
                visible={textEditorVisible}
                initialValue={textEditorDraft ?? defaultTextPayload}
                keyboardScreenY={keyboardScreenY}
                onCancel={() => {
                    if (isEditingExistingText && activeTextId && editRestorePos.current) {
                        const restore = editRestorePos.current;
                        setTextStickers((prev) =>
                            prev.map((item) =>
                                item.id === activeTextId
                                    ? { ...item, x: restore.x, y: restore.y }
                                    : item
                            )
                        );
                    }
                    editRestorePos.current = null;
                    setTextEditorVisible(false);
                    setIsTextEditing(false);
                    setIsEditingExistingText(false);
                }}
                onCommit={(payload) => {
                    setTextEditorVisible(false);
                    setIsTextEditing(false);
                    setIsEditingExistingText(false);
                    if (typeof payload?.canvasBgEnabled === "boolean") {
                        setStoryBgEnabled(payload.canvasBgEnabled);
                    }
                    if (payload?.canvasBgColor) {
                        setStoryBgColor(payload.canvasBgColor);
                    }
                    if (!payload?.text?.trim()) {
                        if (isEditingExistingText && activeTextId && editRestorePos.current) {
                            const restore = editRestorePos.current;
                            setTextStickers((prev) =>
                                prev.map((item) =>
                                    item.id === activeTextId
                                        ? { ...item, x: restore.x, y: restore.y }
                                        : item
                                )
                            );
                        }
                        editRestorePos.current = null;
                        return;
                    }
                    const isNew = createNewTextRef.current;
                    createNewTextRef.current = false;
                    const id = activeTextId ?? `text-${Date.now()}`;
                    const leftX = 16;
                    const current = textStickers.find((t) => t.id === id);
                    const restore = editRestorePos.current;
                    const y = isNew
                        ? HEADER_HEIGHT + 120
                        : (restore?.y ?? current?.y ?? HEADER_HEIGHT + 120);
                    const x = isNew
                        ? leftX
                        : (restore?.x ?? current?.x ?? leftX);
                    setActiveTextId(id);
                    setActiveLayer("text");
                    setTextStickers((prev) => {
                        if (isNew || !current) {
                            return [
                                ...prev,
                                {
                                    id,
                                    text: payload.text,
                                    x,
                                    y,
                                    preset: payload.preset,
                                    style: mapPayloadToStyle(payload),
                                },
                            ];
                        }
                        return prev.map((item) =>
                            item.id === id
                                ? {
                                    ...item,
                                    text: payload.text,
                                    x,
                                    y,
                                    preset: payload.preset,
                                    style: mapPayloadToStyle(payload),
                                }
                                : item
                        );
                    });
                    editRestorePos.current = null;
                }}
                onMention={() => {}}
                onLocation={() => {
                    setTextEditorVisible(false);
                    setIsEditingExistingText(false);
                    setSheetMode("location");
                    openSheet(false);
                }}
            />
            {/* Bitti butonu TextEditorModal içinde */}
            {media && !isTextEditing && !drawMode && (
                <View style={[styles.filterRailWrap, { bottom: shareDockHeight + 12 }]}>
                    <FlatList
                        data={STORY_FILTER_PRESETS}
                        horizontal
                        keyExtractor={(item) => item.key}
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.filterRailContent}
                        renderItem={({ item }) => {
                            const active = item.key === selectedFilterKey;
                            return (
                                <TouchableOpacity
                                    style={[
                                        styles.filterChip,
                                        active && styles.filterChipActive,
                                    ]}
                                    activeOpacity={0.88}
                                    onPress={() => applyFilterSelection(item.key)}
                                >
                                    <View style={[styles.filterThumb, active && styles.filterThumbActive]}>
                                        {activeFilterPreviewUri ? (
                                            item.matrix ? (
                                                <ColorMatrix matrix={item.matrix}>
                                                    <Image
                                                        source={{ uri: activeFilterPreviewUri }}
                                                        style={styles.filterThumbImage}
                                                        resizeMode="cover"
                                                    />
                                                </ColorMatrix>
                                            ) : (
                                                <Image
                                                    source={{ uri: activeFilterPreviewUri }}
                                                    style={styles.filterThumbImage}
                                                    resizeMode="cover"
                                                />
                                            )
                                        ) : (
                                            <View style={styles.filterThumbFallback} />
                                        )}
                                        {item.overlays?.length ? (
                                            <View pointerEvents="none" style={styles.filterThumbOverlay}>
                                                {item.overlays.map((overlay, overlayIndex) =>
                                                    overlay.type === "gradient" ? (
                                                        <LinearGradient
                                                            key={`${item.key}-thumb-gradient-${overlayIndex}`}
                                                            colors={overlay.colors}
                                                            start={overlay.start}
                                                            end={overlay.end}
                                                            style={styles.filterThumbOverlay}
                                                        />
                                                    ) : (
                                                        <View
                                                            key={`${item.key}-thumb-solid-${overlayIndex}`}
                                                            style={[
                                                                styles.filterThumbOverlay,
                                                                { backgroundColor: overlay.color },
                                                            ]}
                                                        />
                                                    )
                                                )}
                                            </View>
                                        ) : null}
                                    </View>
                                    <View style={styles.filterChipLabel}>
                                        <Text
                                            style={[
                                                styles.filterChipText,
                                                active && styles.filterChipTextActive,
                                            ]}
                                        >
                                            {item.label}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        }}
                    />
                </View>
            )}
            {/* SHARE (alt dock) — edit değilken görünür */}
            {media && !isTextEditing && !drawMode && (
                <View style={[styles.bottomDock, { height: shareDockHeight }]}>
                    <View style={styles.shareDockContent}>
                        <CustomButton
                            title={t("create.look.share")}
                            variant="primary"
                            fullWidth={false}
                            style={styles.shareBtn}
                            onPress={() => {
                                // ❗ KONUM ZORUNLU
                                if (!locationSticker) {
                                    Alert.alert(
                                        t("looklive.create.locationRequiredTitle"),
                                        t("looklive.create.locationRequiredDescription")
                                    );
                                    setSheetMode("location");
                                    openSheet(false);
                                    return;
                                }
                                setShareModalVisible(true);
                                setIsSharing(true);
                                handleShare();
                            }}
                        />
                    </View>
                </View>
            )}
            {media &&
                !isTextEditing &&
                !drawMode &&
                !activeRepublish?.storyId &&
                !republishSnapshotPreview &&
                String(media?.type || "").toLowerCase().startsWith("video") && (
                <View style={styles.mediaControlDock}>
                        <>
                            <View style={styles.mediaControlItem}>
                                <TouchableOpacity
                                    style={[
                                        styles.mediaControlBtn,
                                        activeMediaControl === "mute" && styles.mediaControlBtnActive,
                                    ]}
                                    onPress={() => {
                                        markMediaControlActive("mute");
                                        setIsVideoMuted((prev) => !prev);
                                    }}
                                    activeOpacity={0.85}
                                >
                                    <Ionicons
                                        name={isVideoMuted ? "volume-mute-outline" : "volume-high-outline"}
                                        size={16}
                                        color="#fff"
                                    />
                                </TouchableOpacity>
                                {activeMediaControl === "mute" && (
                                    <View style={styles.mediaControlPopover}>
                                        <Text style={styles.mediaControlText}>
                                            {isVideoMuted ? t("looklive.editor.muted") : t("looklive.editor.soundOn")}
                                        </Text>
                                    </View>
                                )}
                            </View>
                            <View style={styles.mediaControlItem}>
                                <TouchableOpacity
                                    style={[
                                        styles.mediaControlBtn,
                                        activeMediaControl === "rate" && styles.mediaControlBtnActive,
                                    ]}
                                    onPress={() => {
                                        markMediaControlActive("rate");
                                        const currentIndex = VIDEO_RATES.indexOf(videoRate);
                                        const nextIndex = (currentIndex + 1) % VIDEO_RATES.length;
                                        setVideoRate(VIDEO_RATES[nextIndex]);
                                    }}
                                    activeOpacity={0.85}
                                >
                                    <Ionicons name="speedometer-outline" size={16} color="#fff" />
                                </TouchableOpacity>
                                {activeMediaControl === "rate" && (
                                    <View style={styles.mediaControlPopover}>
                                        <Text style={styles.mediaControlText}>{videoRate}x</Text>
                                    </View>
                                )}
                            </View>
                        </>
                </View>
            )}
            {shareModalVisible && (
                <View style={styles.shareModalOverlay}>
                    <View
                        style={[
                            styles.shareModalCard,
                            {
                                backgroundColor: theme.isDark ? "#121318" : "#FFFFFF",
                            },
                        ]}
                    >
                        <ActivityIndicator size="large" color={theme.colors.primary} />
                        <Text
                            style={[
                                styles.shareModalTitle,
                                { color: theme.isDark ? "#FFFFFF" : "#111111" },
                            ]}
                        >
                            {t("looklive.create.sharingTitle")}
                        </Text>
                        <Text
                            style={[
                                styles.shareModalDesc,
                                { color: theme.isDark ? "rgba(255,255,255,0.72)" : "#6B7280" },
                            ]}
                        >
                            {t("looklive.create.sharingDescription")}
                        </Text>
                        <TouchableOpacity
                            onPress={() => {
                                setIsSharing(false);
                                setShareModalVisible(false);
                            }}
                            style={[
                                styles.shareCancelBtn,
                                {
                                    backgroundColor: theme.isDark ? "rgba(255,255,255,0.10)" : "#F3F4F6",
                                },
                            ]}
                            activeOpacity={0.8}
                        >
                            <Text
                                style={[
                                    styles.shareCancelText,
                                    { color: theme.isDark ? "#FFFFFF" : "#111111" },
                                ]}
                            >
                                {t("common.cancel")}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}
            {/* SHEET */}
            {sheetVisible && (
                <>
                    <Animated.View
                        style={[styles.sheet, { transform: [{ translateY: sheetY }] }]}
                    >
                        <View style={styles.sheetHandleTouch} {...sheetPanResponder.panHandlers}>
                            <View style={styles.sheetHandle} />
                        </View>
                        {renderSheetContent()}
                    </Animated.View>
                </>
            )}
            {/* Hint: media varken, edit yokken alt bölgede “yukarı çek” alanı */}
            {media && !sheetVisible && !isTextEditing && !drawMode && (
                <View pointerEvents="none" style={styles.swipeHint}>
                    <View style={styles.swipePill} />
                </View>
            )}
            {drawMode && (
                <View style={[styles.drawToolbar, { bottom: insets.bottom + 10 }]}>
                    <View style={styles.drawPalette}>
                        {DRAW_COLORS.map((color) => {
                            const active = color === drawColor;
                            return (
                                <TouchableOpacity
                                    key={color}
                                    style={[
                                        styles.drawColorItem,
                                        { backgroundColor: color },
                                        active && styles.drawColorActive,
                                    ]}
                                    onPress={() => {
                                        setDrawColor(color);
                                        setDrawEraser(false);
                                    }}
                                    onLongPress={() => {
                                        setDrawColor(color);
                                        setDrawEraser(false);
                                        setStoryBgColor(color);
                                        setStoryBgEnabled(true);
                                    }}
                                    delayLongPress={180}
                                    activeOpacity={0.9}
                                />
                            );
                        })}
                    </View>
                    <View style={styles.drawToolsRow}>
                        <View style={styles.drawSizesRow}>
                            {DRAW_SIZES.map((size) => {
                                const active = size === drawSize;
                                return (
                                    <TouchableOpacity
                                        key={size}
                                        style={[
                                            styles.drawSizeBtn,
                                            active && styles.drawSizeActive,
                                        ]}
                                        onPress={() => setDrawSize(size)}
                                        activeOpacity={0.85}
                                    >
                                        <View
                                            style={[
                                                styles.drawSizeDot,
                                                {
                                                    width: size * 2,
                                                    height: size * 2,
                                                    borderRadius: size,
                                                },
                                            ]}
                                        />
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                        <View style={styles.drawActionsRow}>
                            <TouchableOpacity
                                style={[
                                    styles.drawActionBtn,
                                    drawEraser && styles.drawActionActive,
                                ]}
                                onPress={() => setDrawEraser((prev) => !prev)}
                                activeOpacity={0.85}
                            >
                                <Ionicons name="backspace-outline" size={18} color="#fff" />
                                <Text style={styles.drawActionText}>{t("looklive.editor.eraser")}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.drawActionBtn,
                                    canUndoCurrent && styles.drawActionActive,
                                ]}
                                onPress={() => {
                                    if (drawHistory.length > 0) {
                                        handleUndoDraw();
                                        return;
                                    }
                                    if (canUndoEditor) {
                                        undoEditor();
                                    }
                                }}
                                disabled={!canUndoCurrent}
                                activeOpacity={0.85}
                            >
                                <Ionicons name="arrow-undo-outline" size={18} color="#fff" />
                                <Text style={styles.drawActionText}>{t("common.back")}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.drawActionBtn, styles.drawDoneBtn]}
                                onPress={() => setDrawMode(false)}
                                activeOpacity={0.9}
                            >
                                <Text style={styles.drawDoneText}>{t("looklive.editor.done")}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            )}
            {/* LAYER PICKER */}
            {layerPickerVisible && (
                <Modal transparent animationType="fade">
                    <Pressable
                        style={styles.layerBackdrop}
                        onPress={() => setLayerPickerVisible(false)}
                    >
                        <View style={styles.layerSheet}>
                            <TouchableOpacity
                                style={[
                                    styles.layerBtn,
                                    activeLayer === "text" && styles.layerBtnActive,
                                ]}
                                onPress={() => {
                                    setActiveLayer("text");
                                    if (activeTextId) {
                                        setSelectedOverlayId(activeTextId);
                                        bringOverlayToFront(activeTextId);
                                    }
                                    setLayerPickerVisible(false);
                                }}
                            >
                                <Text style={styles.layerText}>{t("looklive.editor.text")}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.layerBtn,
                                    activeLayer === "location" && styles.layerBtnActive,
                                ]}
                                onPress={() => {
                                    setActiveLayer("location");
                                    if (locationSticker?.overlayId) {
                                        setSelectedOverlayId(locationSticker.overlayId);
                                        bringOverlayToFront(locationSticker.overlayId);
                                    }
                                    setLayerPickerVisible(false);
                                }}
                            >
                                <Text style={styles.layerText}>{t("looklive.editor.location")}</Text>
                            </TouchableOpacity>
                            {linkSticker?.overlayId ? (
                                <TouchableOpacity
                                    style={[
                                        styles.layerBtn,
                                        activeLayer === "link" && styles.layerBtnActive,
                                    ]}
                                    onPress={() => {
                                        setActiveLayer("link");
                                        setSelectedOverlayId(linkSticker.overlayId);
                                        bringOverlayToFront(linkSticker.overlayId);
                                        setLayerPickerVisible(false);
                                    }}
                                >
                                    <Text style={styles.layerText}>{t("looklive.link.defaultLabel")}</Text>
                                </TouchableOpacity>
                            ) : null}
                            <TouchableOpacity
                                style={styles.layerBtn}
                                onPress={() => setLayerPickerVisible(false)}
                            >
                                <Text style={[styles.layerText, { color: "#FF4D4F" }]}>{t("common.cancel")}</Text>
                            </TouchableOpacity>
                        </View>
                    </Pressable>
                </Modal>
            )}
            {linkModalVisible && (
                <Modal transparent animationType="fade">
                    <Pressable style={styles.linkModalBackdrop} onPress={() => setLinkModalVisible(false)}>
                        <KeyboardAvoidingView
                            behavior={Platform.OS === "ios" ? "padding" : "height"}
                            keyboardVerticalOffset={Platform.OS === "ios" ? 16 : 0}
                            style={styles.linkModalKeyboardWrap}
                        >
                            <Pressable style={styles.linkModalCard} onPress={() => {}}>
                                <Text style={styles.linkModalTitle}>{t("looklive.link.addTitle")}</Text>
                                <TextInput
                                    value={linkDraft}
                                    onChangeText={setLinkDraft}
                                    placeholder="https://ornek.com"
                                    placeholderTextColor="#9CA3AF"
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    keyboardType="url"
                                    style={styles.linkModalInput}
                                />
                                <TextInput
                                    value={linkLabelDraft}
                                    onChangeText={setLinkLabelDraft}
                                    placeholder={t("looklive.link.labelPlaceholder")}
                                    placeholderTextColor="#9CA3AF"
                                    autoCorrect={false}
                                    style={styles.linkModalInput}
                                />
                                <LinkTypeSelector
                                    theme={theme}
                                    value={linkTypeDraft}
                                    onChange={setLinkTypeDraft}
                                />
                                <LinkPreviewConfirmCard
                                    theme={theme}
                                    preview={linkPreview}
                                    loading={linkPreviewLoading}
                                    needsConfirmation={linkNeedsConfirmation}
                                    isConfirmed={isLinkConfirmed}
                                    onConfirm={confirmLinkPreview}
                                    onReject={rejectLinkPreview}
                                />
                                <View style={styles.linkModalActions}>
                                    <TouchableOpacity
                                        style={styles.linkModalGhostBtn}
                                        onPress={() => {
                                            setLinkSticker(null);
                                            setLinkDraft("");
                                            setLinkLabelDraft("");
                                            setLinkModalVisible(false);
                                        }}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.linkModalGhostText}>{t("common.remove")}</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.linkModalSaveBtn}
                                        onPress={saveLinkSticker}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.linkModalSaveText}>{t("common.save")}</Text>
                                    </TouchableOpacity>
                                </View>
                            </Pressable>
                        </KeyboardAvoidingView>
                    </Pressable>
                </Modal>
            )}
            </View>
        </FullScreenContainer>
    );
}
/* ================= HELPERS ================= */
const SheetAction = ({ icon, label, onPress }) => (
    <TouchableOpacity style={styles.sheetActionBtn} onPress={onPress} activeOpacity={0.8}>
        <Ionicons name={icon} size={22} color="#fff" />
        <Text style={styles.sheetActionText}>{label}</Text>
    </TouchableOpacity>
);
/* ================= STYLES ================= */
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: "#0B1826" },
    gestureLayer: { flex: 1 },
    captureViewport: {
        flex: 1,
        paddingHorizontal: 0,
        backgroundColor: "#0B1826",
    },
    captureShell: {
        flex: 1,
        marginTop: 0,
        borderTopLeftRadius: LOOKPLAY_FRAME_RADIUS,
        borderTopRightRadius: LOOKPLAY_FRAME_RADIUS,
        borderBottomLeftRadius: LOOKPLAY_FRAME_RADIUS,
        borderBottomRightRadius: LOOKPLAY_FRAME_RADIUS,
        overflow: "hidden",
        backgroundColor: "#0B1826",
    },
    captureShellInner: {
        flex: 1,
        backgroundColor: "#0B1826",
    },
    storyCanvas: {
        flex: 1,
    },
    headerActionRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        justifyContent: "flex-end",
        width: "100%",
    },
    headerActionLabel: {
        color: "#fff",
        fontSize: 12.5,
        fontWeight: "700",
        minWidth: 54,
        textAlign: "right",
    },
    headerAction: {
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(11,24,38,0.66)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.12)",
    },
    headerActionActive: {
        borderWidth: 1,
        borderColor: palette.blue[500],
        backgroundColor: "rgba(60,100,180,0.35)",
    },
    headerActionDisabled: {
        opacity: 0.5,
    },
    headerActionIcon: {
        width: 26,
        height: 26,
        tintColor: "#fff",
    },
    mediaWrapper: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: "center",
        alignItems: "center",
    },
    filterOverlayLayer: {
        ...StyleSheet.absoluteFillObject,
    },
    filterOverlayFill: {
        ...StyleSheet.absoluteFillObject,
    },
    snapshotPreviewFrame: {
        ...StyleSheet.absoluteFillObject,
        marginHorizontal: 0,
        marginVertical: 0,
        borderRadius: 0,
        overflow: "hidden",
        backgroundColor: "transparent",
    },
    snapshotPreviewMediaContainer: {
        borderRadius: 0,
        overflow: "hidden",
    },
    snapshotPreviewMedia: {
        borderRadius: 0,
    },
    snapshotPreviewFill: {
        marginHorizontal: 0,
        marginVertical: 0,
        borderRadius: 0,
    },
    republishComposeWrap: {
        ...StyleSheet.absoluteFillObject,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 18,
    },
    republishCardBase: {
        width: "64%",
        maxWidth: 286,
        aspectRatio: 9 / 16,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.28)",
        backgroundColor: "rgba(0,0,0,0.18)",
        overflow: "hidden",
    },
    republishStoryStaticLayer: {
        ...StyleSheet.absoluteFillObject,
    },
    republishCardRounded: {
        borderRadius: 34,
    },
    republishCardSquare: {
        borderRadius: 16,
    },
    republishCardFull: {
        width: "100%",
        maxWidth: "100%",
        height: "100%",
        aspectRatio: undefined,
        borderRadius: 16,
        borderColor: "rgba(255,255,255,0.26)",
    },
    republishNameBadge: {
        position: "absolute",
        left: 10,
        top: 10,
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 6,
        backgroundColor: "rgba(0,0,0,0.56)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.28)",
    },
    republishNameText: {
        color: "#fff",
        fontSize: 11,
        fontWeight: "600",
    },
    textStickerLayer: {
        ...StyleSheet.absoluteFillObject,
    },
    guideLayer: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 58,
    },
    guideSafeFrame: {
        position: "absolute",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.18)",
        borderRadius: 18,
    },
    guideGridVertical: {
        position: "absolute",
        width: 1,
        backgroundColor: "rgba(255,255,255,0.12)",
    },
    guideGridHorizontal: {
        position: "absolute",
        height: 1,
        backgroundColor: "rgba(255,255,255,0.12)",
    },
    guideLineVertical: {
        position: "absolute",
        width: 1,
        backgroundColor: "rgba(255,255,255,0.82)",
        shadowColor: "#FFFFFF",
        shadowOpacity: 0.22,
        shadowRadius: 4,
    },
    guideLineHorizontal: {
        position: "absolute",
        height: 1,
        backgroundColor: "rgba(255,255,255,0.82)",
        shadowColor: "#FFFFFF",
        shadowOpacity: 0.22,
        shadowRadius: 4,
    },
    /* BACK (top-left) */
    backBtn: {
        position: "absolute",
        top: LOOKPLAY_FRAME_TOP_GAP,
        left: 12,
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: "transparent",
        borderWidth: 0,
        borderColor: "transparent",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 80,
    },
    topActions: {
        position: "absolute",
        top: LOOKPLAY_FRAME_TOP_GAP,
        right: LOOKPLAY_FRAME_SIDE_INSET,
        gap: 8,
        zIndex: 80,
        alignItems: "flex-end",
        width: 118,
    },
    bottomDock: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "#0B1826",
        zIndex: 70,
    },
    filterRailWrap: {
        position: "absolute",
        left: 0,
        right: 0,
        zIndex: 74,
    },
    filterRailContent: {
        paddingHorizontal: 16,
        gap: 8,
    },
    filterChip: {
        width: 92,
        minHeight: 76,
        paddingHorizontal: 6,
        paddingVertical: 6,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.16)",
        backgroundColor: "rgba(0,0,0,0.38)",
        alignItems: "center",
        justifyContent: "center",
    },
    filterChipLabel: {
        alignItems: "center",
        marginTop: 5,
    },
    filterChipActive: {
        borderColor: "rgba(255,255,255,0.82)",
        backgroundColor: "rgba(0,0,0,0.62)",
        shadowColor: "#FFFFFF",
        shadowOpacity: 0.22,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 0 },
        elevation: 4,
    },
    filterThumb: {
        width: 58,
        height: 42,
        borderRadius: 8,
        overflow: "hidden",
        backgroundColor: "rgba(255,255,255,0.12)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.14)",
    },
    filterThumbActive: {
        borderColor: "rgba(255,255,255,0.72)",
    },
    filterThumbImage: {
        width: 58,
        height: 42,
    },
    filterThumbFallback: {
        flex: 1,
        backgroundColor: "rgba(255,255,255,0.16)",
    },
    filterThumbOverlay: {
        ...StyleSheet.absoluteFillObject,
    },
    filterChipText: {
        color: "rgba(255,255,255,0.74)",
        fontSize: 11.5,
        fontWeight: "700",
    },
    filterChipTextActive: {
        color: "#FFFFFF",
    },
    shareDockContent: {
        flex: 1,
        alignItems: "flex-end",
        justifyContent: "center",
        paddingRight: LOOKPLAY_FRAME_SIDE_INSET,
    },
    /* SHARE */
    shareBtn: {
        minWidth: 92,
        minHeight: 36,
        height: 36,
        borderRadius: 999,
        paddingHorizontal: 14,
        zIndex: 70,
    },
    mediaControlDock: {
        position: "absolute",
        right: LOOKPLAY_FRAME_SIDE_INSET,
        flexDirection: "column",
        gap: 8,
        zIndex: 70,
        overflow: "visible",
        alignItems: "flex-end",
    },
    mediaControlItem: {
        position: "relative",
        alignSelf: "flex-end",
        overflow: "visible",
    },
    mediaControlBtn: {
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(11,24,38,0.66)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.12)",
    },
    mediaControlBtnActive: {
        backgroundColor: "rgba(60,100,180,0.35)",
        borderColor: palette.blue[500],
    },
    mediaControlPopover: {
        position: "absolute",
        right: 48,
        top: 4,
        backgroundColor: "rgba(0,0,0,0.55)",
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 7,
        minWidth: 84,
        alignItems: "center",
        justifyContent: "center",
    },
    mediaControlText: {
        color: "#fff",
        fontSize: 10.5,
        fontWeight: "600",
    },
    trashZone: {
        position: "absolute",
        left: 0,
        right: 0,
        alignItems: "center",
        zIndex: 90,
    },
    trashCircle: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: "rgba(255,0,0,0.7)",
        alignItems: "center",
        justifyContent: "center",
    },
    trashText: {
        marginTop: 6,
        color: "#fff",
        fontWeight: "600",
        fontSize: 12,
    },
    doneTopBtn: {
        position: "absolute",
        right: 16,
        paddingHorizontal: 14,
        height: 34,
        borderRadius: 17,
        backgroundColor: "rgba(0,0,0,0.55)",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 120,
    },
    doneTopText: {
        color: "#fff",
        fontWeight: "600",
        fontSize: 13,
    },
    /* SHEET */
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(0,0,0,0.25)",
        zIndex: 90,
    },
    storyBgRow: {
        marginTop: 10,
        gap: 8,
        alignItems: "center",
    },
    storyBgCircle: {
        width: 26,
        height: 26,
        borderRadius: 13,
        borderColor: "#fff",
    },
    sheet: {
        position: "absolute",
        top: 0,
        height: H,
        width: "100%",
        backgroundColor: "#FFFFFF",
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        zIndex: 100,
        overflow: "hidden",
    },
    bgPickerWrapper: {
        alignItems: "center",
        gap: 6,
    },
    bgPickerLabel: {
        fontSize: 12,
        fontWeight: "600",
        color: "#fff",
        opacity: 0.9,
    },
    bgColorRow: {
        flexDirection: "column",
        gap: 8,
        marginTop: 4,
    },
    shareModalOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(0,0,0,0.55)",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 200,
    },
    shareModalCard: {
        width: "80%",
        backgroundColor: "#FFFFFF",
        borderRadius: 30,
        paddingTop: 24,
        paddingHorizontal: 24,
        paddingBottom: 18,
        alignItems: "center",
    },
    shareModalTitle: {
        marginTop: 14,
        fontSize: 15,
        fontWeight: "600",
        color: "#111",
    },
    shareModalDesc: {
        marginTop: 6,
        fontSize: 12.5,
        color: "#6B7280",
        textAlign: "center",
    },
    shareCancelBtn: {
        marginTop: 12,
        paddingVertical: 10,
        paddingHorizontal: 18,
        borderRadius: 14,
        backgroundColor: "#F3F4F6",
    },
    shareCancelText: {
        fontWeight: "600",
        color: "#111",
    },
    bgColorCircle: {
        width: 26,
        height: 26,
        borderRadius: 13,
        borderColor: "#fff",
    },
    sheetHandle: {
        width: 40,
        height: 4,
        backgroundColor: "#D1D5DB",
        borderRadius: 2,
        alignSelf: "center",
        marginVertical: 10,
    },
    sheetHandleTouch: {
        alignItems: "center",
        paddingTop: 2,
        paddingBottom: 4,
    },
    /* Sheet: actions row */
    sheetActions: {
        position: "absolute",
        top: 16,
        right: 16,
        width: 40,
        height: 40,
        borderRadius: 16,
        backgroundColor: "rgba(0,0,0,0.45)",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 80,
    },
    sheetActionBtn: {
        alignItems: "center",
        gap: 4,
        backgroundColor: "rgba(0,0,0,0.45)",
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderRadius: 16,
    },
    sheetActionText: {
        fontSize: 11,
        fontWeight: "600",
        color: "#fff",
    },
    /* Sheet: location */
    sheetTopRow: {
        paddingHorizontal: 12,
        paddingBottom: 8,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    sheetBackMini: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingVertical: 6,
        paddingHorizontal: 8,
        borderRadius: 10,
        backgroundColor: "transparent",
    },
    sheetBackText: {
        fontSize: 13,
        fontWeight: "600",
        color: "#111",
    },
    sheetTitle: {
        fontSize: 16,
        fontWeight: "600",
        color: "#111",
    },
    locationSearchBar: {
        flexDirection: "row",
        alignItems: "center",
        marginHorizontal: 12,
        marginBottom: 8,
        paddingHorizontal: 12,
        height: 40,
        borderRadius: 16,
        backgroundColor: "#F3F4F6",
    },
    locationSearchInput: {
        flex: 1,
        marginLeft: 8,
        color: "#111",
        paddingVertical: 0,
    },
    locationSearchClear: {
        paddingLeft: 6,
        paddingVertical: 4,
    },
    locationItem: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: "#F3F4F6",
    },
    locationText: { fontSize: 14, fontWeight: "600", color: "#111" },
    locationAvatar: {
        width: 42,
        height: 42,
        borderRadius: 14,
        backgroundColor: "#E5E7EB",
    },
    locationAvatarFallback: {
        width: 42,
        height: 42,
        borderRadius: 14,
        backgroundColor: "#E5E7EB",
        borderWidth: 1,
        borderColor: "rgba(17,24,39,0.08)",
        alignItems: "center",
        justifyContent: "center",
    },
    locationAvatarText: {
        fontSize: 11,
        fontWeight: "600",
        color: "#374151",
    },
    locationEmptyWrap: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 24,
    },
    locationEmptyText: {
        fontSize: 13,
        fontWeight: "600",
        color: "#9CA3AF",
    },
    /* Swipe hint */
    swipeHint: {
        position: "absolute",
        bottom: 8,
        left: 0,
        right: 0,
        alignItems: "center",
        zIndex: 10,
    },
    swipePill: {
        width: 54,
        height: 5,
        borderRadius: 3,
        backgroundColor: "rgba(255,255,255,0.35)",
    },
    layerBackdrop: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.4)",
        justifyContent: "flex-end",
    },
    layerSheet: {
        backgroundColor: "#111",
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        paddingVertical: 10,
    },
    layerBtn: {
        paddingVertical: 16,
        alignItems: "center",
    },
    layerBtnActive: {
        backgroundColor: "rgba(60,100,180,0.18)",
    },
    layerText: {
        color: "#fff",
        fontSize: 16,
        fontWeight: "600",
    },
    linkModalBackdrop: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.45)",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 22,
    },
    linkModalKeyboardWrap: {
        width: "100%",
        justifyContent: "center",
    },
    linkModalCard: {
        width: "100%",
        borderRadius: 30,
        backgroundColor: "#fff",
        padding: 16,
        gap: 12,
    },
    linkModalTitle: {
        fontSize: 16,
        fontWeight: "600",
        color: "#111827",
    },
    linkModalInput: {
        height: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#E5E7EB",
        paddingHorizontal: 12,
        color: "#111827",
    },
    linkModalActions: {
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: 10,
    },
    linkModalGhostBtn: {
        height: 40,
        borderRadius: 12,
        paddingHorizontal: 14,
        backgroundColor: "#F3F4F6",
        alignItems: "center",
        justifyContent: "center",
    },
    linkModalGhostText: {
        color: "#111827",
        fontWeight: "600",
    },
    linkModalSaveBtn: {
        height: 40,
        borderRadius: 12,
        paddingHorizontal: 16,
        backgroundColor: "#111827",
        alignItems: "center",
        justifyContent: "center",
    },
    linkModalSaveText: {
        color: "#fff",
        fontWeight: "600",
    },
    drawToolbar: {
        position: "absolute",
        left: 12,
        right: 12,
        padding: 12,
        borderRadius: 16,
        backgroundColor: "rgba(0,0,0,0.7)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.08)",
        zIndex: 90,
    },
    drawPalette: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: "rgba(255,255,255,0.08)",
        marginBottom: 10,
    },
    drawColorItem: {
        width: 26,
        height: 26,
        borderRadius: 13,
        borderWidth: 2,
        borderColor: "rgba(255,255,255,0.35)",
    },
    drawColorActive: {
        borderColor: "#fff",
        borderWidth: 3,
    },
    drawToolsRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    drawSizesRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    drawSizeBtn: {
        width: 36,
        height: 36,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255,255,255,0.08)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.12)",
    },
    drawSizeActive: {
        borderColor: palette.blue[500],
        backgroundColor: "rgba(60,100,180,0.28)",
    },
    drawSizeDot: {
        backgroundColor: "#fff",
    },
    drawActionsRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    drawActionBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 12,
        backgroundColor: "rgba(255,255,255,0.08)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.12)",
    },
    drawActionActive: {
        borderColor: palette.blue[500],
        backgroundColor: "rgba(60,100,180,0.28)",
    },
    drawActionText: {
        color: "#fff",
        fontSize: 12,
        fontWeight: "600",
    },
    drawDoneBtn: {
        backgroundColor: palette.blue[500],
        borderColor: palette.blue[500],
    },
    drawDoneText: {
        color: "#fff",
        fontSize: 12,
        fontWeight: "600",
    },
});
