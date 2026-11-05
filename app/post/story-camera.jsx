import { StatusBar } from "expo-status-bar";
import { storyCameraLayout } from "../src/lib/storyLayout";
import { HEADER_BUTTON_SHAPE } from "../src/theme/header";
import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { useWindowDimensions, PanResponder, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import MediaZoomView from "../../Story/MediaZoomView";
import StoryComposerScreen from "../../modules/stories/next/app/StoryComposerScreen";
import { isStoriesNextEnabled, resolveStoryExperience } from "../../modules/stories/next/navigation/featureFlag";

export default function StoryCameraEntry() {
  const params = useLocalSearchParams();
  return resolveStoryExperience(isStoriesNextEnabled(), params) === "next"
    ? <StoryComposerScreen />
    : <LegacyStoryCameraScreen />;
}

const PRIMARY = "#A34A38";

const GRID_OPTIONS = [
  { key: "off", label: "Tekli", count: 1, cells: [] },
  {
    key: "split-vertical",
    label: "2'li Dikey",
    count: 2,
    cells: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ],
  },
  {
    key: "split-horizontal",
    label: "2'li Yatay",
    count: 2,
    cells: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 },
    ],
  },
  {
    key: "hero-left",
    label: "3'lü Hero",
    count: 3,
    cells: [
      { x: 0, y: 0, w: 0.62, h: 1 },
      { x: 0.62, y: 0, w: 0.38, h: 0.5 },
      { x: 0.62, y: 0.5, w: 0.38, h: 0.5 },
    ],
  },
  {
    key: "top-strip",
    label: "3'lü Şerit",
    count: 3,
    cells: [
      { x: 0, y: 0, w: 1, h: 0.56 },
      { x: 0, y: 0.56, w: 0.5, h: 0.44 },
      { x: 0.5, y: 0.56, w: 0.5, h: 0.44 },
    ],
  },
  {
    key: "quad",
    label: "4'lü Dörtlü",
    count: 4,
    cells: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
  {
    key: "magazine",
    label: "4'lü Dergi",
    count: 4,
    cells: [
      { x: 0, y: 0, w: 0.58, h: 0.58 },
      { x: 0.58, y: 0, w: 0.42, h: 0.32 },
      { x: 0.58, y: 0.32, w: 0.42, h: 0.68 },
      { x: 0, y: 0.58, w: 0.58, h: 0.42 },
    ],
  },
];

const nextEmptySlot = (items, count, current) => {
  for (let i = 0; i < count; i += 1) {
    if (!items[i]?.uri) return i;
  }
  return -1;
};

function LegacyStoryCameraScreen() {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [viewport, setViewport] = useState(null);
  const { frame, controls } = storyCameraLayout(viewport?.width || window.width, viewport?.height || window.height, insets);
  const cameraRef = useRef(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState("back");
  const [busy, setBusy] = useState(false);
  const [gridMenuOpen, setGridMenuOpen] = useState(false);
  const [gridMode, setGridMode] = useState("off");
  const [activeSlot, setActiveSlot] = useState(0);
  const [gridAssets, setGridAssets] = useState([]);

  const activeGrid = useMemo(
    () => GRID_OPTIONS.find((item) => item.key === gridMode) || GRID_OPTIONS[0],
    [gridMode]
  );
  const activeCell = useMemo(() => {
    if (activeGrid.count <= 1 || activeSlot < 0) return null;
    return activeGrid.cells[activeSlot] || null;
  }, [activeGrid, activeSlot]);

  const filledCount = useMemo(
    () => gridAssets.filter((item) => item?.uri).length,
    [gridAssets]
  );
  const activeSlotFilled = activeSlot >= 0 ? Boolean(gridAssets[activeSlot]?.uri) : false;
  const gridComplete = activeGrid.count <= 1 || filledCount >= activeGrid.count;

  const commitGridAsset = useCallback((asset) => {
    if (!asset?.uri) return;
    setGridAssets((prev) => {
      const next = Array.from({ length: activeGrid.count }).map((_, index) => prev[index] || null);
      next[activeSlot] = {
        id: asset.assetId || asset.id || `story-grid-${Date.now()}-${activeSlot}`,
        uri: asset.uri,
        scale: Number(asset.scale || 1) || 1,
        translateX: Number(asset.translateX || 0) || 0,
        translateY: Number(asset.translateY || 0) || 0,
        rotation: Number(asset.rotation || 0) || 0,
      };
      const nextSlot = nextEmptySlot(next, activeGrid.count, activeSlot);
      setActiveSlot(nextSlot);
      return next;
    });
  }, [activeGrid.count, activeSlot]);

  const goToEditor = useCallback((asset, source = "camera") => {
    if (!asset?.uri) return;
    router.replace({
      pathname: "/post/create",
      params: {
        camera_uri: asset.uri,
        share_type: "story",
        media_source: source,
      },
    });
  }, []);

  const openGallery = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const libraryPermission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!libraryPermission?.granted) {
        Alert.alert("İzin Gerekli", "Galeriden seçim için fotoğraf izni vermelisin.");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: false,
        quality: 0.85,
      });

      if (result.canceled) return;
      const asset = result.assets?.find((item) => item?.uri);
      if (!asset?.uri) return;

      if (activeGrid.count > 1) {
        commitGridAsset(asset);
        return;
      }

      goToEditor({ uri: asset.uri, assetId: asset.assetId }, "gallery");
    } finally {
      setBusy(false);
    }
  }, [activeGrid.count, busy, commitGridAsset, goToEditor]);

  const capturePhoto = useCallback(async () => {
    if (busy || !cameraRef.current) return;
    setBusy(true);
    try {
      let photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        skipProcessing: false,
        mirror: facing === "front",
      });
      if (!photo?.uri) return;
      // Camera processing resolves sensor/EXIF orientation. Re-encode without
      // rotating again so portrait captures remain portrait in the editor/upload.
      photo = await ImageManipulator.manipulateAsync(photo.uri, [], {
        compress: 0.9, format: ImageManipulator.SaveFormat.JPEG,
      });

      if (activeGrid.count > 1) {
        commitGridAsset(photo);
        return;
      }

      goToEditor(photo, "camera");
    } catch {
      Alert.alert("Hata", "Fotoğraf çekilemedi.");
    } finally {
      setBusy(false);
    }
  }, [activeGrid.count, busy, commitGridAsset, facing, goToEditor]);

  const continueWithGrid = useCallback(() => {
    const selectedAssets = gridAssets
      .slice(0, activeGrid.count)
      .filter((item) => item?.uri)
      .map((item, index) => ({
        id: item.id || `story-grid-selected-${index}`,
        uri: item.uri,
        scale: Number(item.scale || 1) || 1,
        translateX: Number(item.translateX || 0) || 0,
        translateY: Number(item.translateY || 0) || 0,
        rotation: Number(item.rotation || 0) || 0,
      }));

    if (selectedAssets.length < activeGrid.count) {
      Alert.alert("Eksik Alan", "Devam etmek için tüm grid alanlarını doldur.");
      return;
    }

    router.replace({
      pathname: "/post/create",
      params: {
        selected_assets: JSON.stringify(selectedAssets),
        story_grid_template: activeGrid.key,
        share_type: "story",
        media_source: "grid",
      },
    });
  }, [activeGrid.count, activeGrid.key, gridAssets]);

  const selectGrid = useCallback((key) => {
    const nextGrid = GRID_OPTIONS.find((item) => item.key === key) || GRID_OPTIONS[0];
    setGridMode(nextGrid.key);
    setActiveSlot(0);
    setGridAssets([]);
    setGridMenuOpen(false);
  }, []);

  const toggleFacing = useCallback(() => {
    setFacing((prev) => (prev === "back" ? "front" : "back"));
  }, []);

  const removeGridAsset = useCallback((index) => {
    setGridAssets((prev) => {
      const next = [...prev];
      next[index] = null;
      return next;
    });
    setActiveSlot(index);
  }, []);

  const updateGridAssetTransform = useCallback((index, transform) => {
    setGridAssets((prev) =>
      prev.map((item, itemIndex) =>
        itemIndex === index && item
          ? {
              ...item,
              scale: Number(transform?.scale || 1) || 1,
              translateX: Number(transform?.translateX || 0) || 0,
              translateY: Number(transform?.translateY || 0) || 0,
              rotation: Number(transform?.rotation || 0) || 0,
            }
          : item
      )
    );
  }, []);

  const swipeUpResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (_, gestureState) =>
          Math.abs(gestureState.dy) > 14 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy < -70) {
            openGallery();
          }
        },
        onPanResponderTerminate: () => {},
      }),
    [openGallery]
  );

  if (!permission) {
    return <View style={styles.screen} />;
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.permissionScreen} edges={["top"]}>
        <View style={styles.permissionCard}>
          <Ionicons name="camera-outline" size={38} color="#fff" />
          <Text style={styles.permissionTitle}>Kamera izni gerekli</Text>
          <Text style={styles.permissionText}>
            Story kamerasını açmak için uygulama içinden kamera izni vermelisin.
          </Text>
          <TouchableOpacity style={styles.permissionBtn} onPress={requestPermission}>
            <Text style={styles.permissionBtnText}>Devam Et</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.permissionSecondaryBtn} onPress={() => router.back()}>
            <Text style={styles.permissionSecondaryText}>Vazgeç</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const rootPanHandlers = activeGrid.count > 1 ? {} : swipeUpResponder.panHandlers;

  return (
    <View style={styles.screen} onLayout={({ nativeEvent: { layout } }) => setViewport(previous => previous?.width === layout.width && previous?.height === layout.height ? previous : layout)} {...rootPanHandlers}>
      <StatusBar style="light" translucent backgroundColor="transparent" />
      <View style={styles.stageShell}>
        <View style={[styles.stageFrame, frame]}>
          {activeGrid.count > 1 ? (
            activeCell && !activeSlotFilled ? (
              <CameraView
                ref={cameraRef}
                style={[
                  styles.gridCameraCell,
                  {
                    left: `${activeCell.x * 100}%`,
                    top: `${activeCell.y * 100}%`,
                    width: `${activeCell.w * 100}%`,
                    height: `${activeCell.h * 100}%`,
                  },
                ]}
                responsiveOrientationWhenOrientationLocked
                facing={facing}
                mirror={facing === "front"}
              />
            ) : null
          ) : (
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              responsiveOrientationWhenOrientationLocked
                facing={facing}
              mirror={facing === "front"}
            />
          )}
          {activeGrid.count > 1 ? (
            <View pointerEvents="box-none" style={styles.gridOverlay}>
              {activeGrid.cells.map((cell, index) => {
                const filled = Boolean(gridAssets[index]?.uri);
                const isActive = activeSlot === index;
                return (
                  <View
                    key={`${activeGrid.key}-${index}`}
                    style={[
                      styles.gridTemplateCell,
                      {
                        left: `${cell.x * 100}%`,
                        top: `${cell.y * 100}%`,
                        width: `${cell.w * 100}%`,
                        height: `${cell.h * 100}%`,
                        borderLeftWidth: cell.x > 0 ? 1 : 0,
                        borderTopWidth: cell.y > 0 ? 1 : 0,
                      },
                      filled && styles.gridTemplateCellFilled,
                      isActive && styles.gridTemplateCellActive,
                    ]}
                  >
                    {filled ? (
                      <View pointerEvents="auto" style={styles.gridCellPreviewWrap}>
                        <MediaZoomView
                          uri={gridAssets[index]?.uri}
                          mediaType="image"
                          resizeMode="cover"
                          gesturesEnabled
                          minScale={1}
                          maxScale={5}
                          doubleTapScale={2.2}
                          manualScale={Number(gridAssets[index]?.scale || 1)}
                          initialTranslateX={Number(gridAssets[index]?.translateX || 0)}
                          initialTranslateY={Number(gridAssets[index]?.translateY || 0)}
                          initialRotation={Number(gridAssets[index]?.rotation || 0)}
                          containerStyle={styles.gridCellPreview}
                          mediaStyle={styles.gridCellPreview}
                          onSingleTap={() => setActiveSlot(index)}
                          onTransformCommit={(transform) => updateGridAssetTransform(index, transform)}
                        />
                      </View>
                    ) : (
                      <Pressable style={styles.gridCellTapTarget} onPress={() => setActiveSlot(index)} />
                    )}
                    {!isActive && !filled ? <View pointerEvents="none" style={styles.gridCellShade} /> : null}
                    {!isActive && filled ? <View pointerEvents="none" style={styles.gridCellPreviewShade} /> : null}
                  </View>
                );
              })}
              <View pointerEvents="box-none" style={styles.gridActionsOverlay}>
                {activeGrid.cells.map((cell, index) => {
                  if (!gridAssets[index]?.uri) return null;
                  return (
                    <View
                      key={`remove-${activeGrid.key}-${index}`}
                      pointerEvents="box-none"
                      style={[
                        styles.gridActionSlot,
                        {
                          left: `${cell.x * 100}%`,
                          top: `${cell.y * 100}%`,
                          width: `${cell.w * 100}%`,
                          height: `${cell.h * 100}%`,
                        },
                      ]}
                    >
                      <Pressable
                        style={styles.gridCellRemoveButton}
                        hitSlop={12}
                        onPress={() => removeGridAsset(index)}
                      >
                        <Ionicons name="close" size={14} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.overlay} pointerEvents="box-none">
        <View style={[styles.topBar, { position: "absolute", top: frame.top + 12, left: frame.left, width: frame.width }]} pointerEvents="box-none">
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Geri" style={styles.topIconBtn} onPress={() => router.back()}>
            <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.gridMenuWrap}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Kolaj düzenini seç" accessibilityState={{ expanded: gridMenuOpen }} style={styles.topIconBtn} onPress={() => setGridMenuOpen((prev) => !prev)} activeOpacity={0.88}>
                <Ionicons name="grid-outline" size={22} color="#FFFFFF" />
              </TouchableOpacity>

              {gridMenuOpen ? (
                <View style={styles.gridMenu}>
                  {GRID_OPTIONS.map((item) => {
                    const active = item.key === activeGrid.key;
                    return (
                      <TouchableOpacity
                        key={item.key}
                        accessibilityLabel={item.label}
                        style={[styles.gridMenuItem, active && styles.gridMenuItemActive]}
                        onPress={() => selectGrid(item.key)}
                        activeOpacity={0.88}
                      >
                        <View accessibilityLabel={item.label} style={{ width: 36, height: 48, borderWidth: 1, borderColor: active ? "#fff" : "#aaa", borderRadius: 4, overflow: "hidden" }}>
                          {(item.cells.length ? item.cells : [{x:0,y:0,w:1,h:1}]).map((cell, i) => <View key={i} style={{position:"absolute",left:`${cell.x*100}%`,top:`${cell.y*100}%`,width:`${cell.w*100}%`,height:`${cell.h*100}%`,borderWidth:1,borderColor:"#222",backgroundColor:active ? "#fff" : "#aaa"}} />)}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}
            </View>
        </View>

        <View style={[styles.footer, controls]} pointerEvents="box-none">
          <View style={styles.footerSide}>
            <TouchableOpacity style={styles.utilityAction} onPress={openGallery} disabled={busy} activeOpacity={0.88}>
              <Ionicons name="images-outline" size={18} color="#FFFFFF" />
              <Text style={styles.utilityActionText}>Galeri</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Fotoğraf çek"
            style={[styles.captureButton, busy && styles.captureButtonDisabled]}
            onPress={capturePhoto}
            disabled={busy}
            activeOpacity={0.88}
          >
            <View style={styles.captureButtonInner} />
          </TouchableOpacity>

          <View style={styles.footerSide}>
            {activeGrid.count > 1 ? (
              <TouchableOpacity
                style={[styles.utilityAction, !gridComplete && styles.utilityActionDisabled]}
                onPress={continueWithGrid}
                disabled={!gridComplete}
                activeOpacity={0.88}
              >
                <Ionicons name="arrow-forward-outline" size={18} color="#FFFFFF" />
                <Text style={styles.utilityActionText}>Devam Et</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.utilityAction} onPress={toggleFacing} disabled={busy} activeOpacity={0.88}>
                <Ionicons name="camera-reverse-outline" size={18} color="#FFFFFF" />
                <Text style={styles.utilityActionText}>Çevir</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#000",
  },
  stageShell: { ...StyleSheet.absoluteFillObject, backgroundColor: "#000" },
  stageFrame: { position: "absolute", borderRadius: 24, overflow: "hidden", backgroundColor: "#000" },
  camera: {
    width: "100%",
    height: "100%",
    backgroundColor: "#000",
  },
  gridCameraCell: {
    position: "absolute",
    backgroundColor: "#000",
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "flex-end",
    backgroundColor: "transparent",
  },
  gridOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "transparent",
    zIndex: 10,
  },
  gridTemplateCell: {
    position: "absolute",
    borderColor: "rgba(255,255,255,0.32)",
    backgroundColor: "transparent",
    overflow: "hidden",
    zIndex: 11,
  },
  gridCellTapTarget: {
    ...StyleSheet.absoluteFill,
  },
  gridTemplateCellActive: {
    backgroundColor: "rgba(231,121,54,0.12)",
  },
  gridTemplateCellFilled: {
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  gridCellPreviewWrap: {
    ...StyleSheet.absoluteFill,
    zIndex: 12,
  },
  gridCellPreview: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  gridCellShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.58)",
  },
  gridCellPreviewShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.14)",
  },
  gridActionsOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 40,
    elevation: 40,
  },
  gridActionSlot: {
    position: "absolute",
    zIndex: 41,
    elevation: 41,
  },
  gridCellRemoveButton: {
    position: "absolute",
    right: 8,
    top: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.46)",
    zIndex: 30,
    elevation: 30,
  },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 50,
  },
  leftRail: {
    alignItems: "flex-start",
    gap: 10,
  },
  gridMenuWrap: {
    position: "relative",
  },
  topIconBtn: { ...HEADER_BUTTON_SHAPE,
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: "rgba(20,20,20,0.34)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  gridMenu: {
    position: "absolute",
    top: 52,
    right: 0,
    width: 216,
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 6,
    borderRadius: 18,
    backgroundColor: "rgba(17,17,17,0.94)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    overflow: "hidden",
  },
  gridMenuItem: {
    width: 66,
    height: 68,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  gridMenuItemActive: {
    backgroundColor: "rgba(231,121,54,0.16)",
  },
  gridMenuItemText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  gridMenuItemTextActive: {
    color: "#FFD9C0",
  },
  footer: {
    position: "absolute",
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  footerSide: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  utilityAction: {
    maxWidth: "100%",
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    backgroundColor: "rgba(20,20,20,0.34)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  utilityActionDisabled: {
    opacity: 0.45,
  },
  utilityActionText: {
    flexShrink: 1,
    textAlign: "center",
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  captureButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 3,
    flexShrink: 0,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  captureButtonInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#fff",
  },
  captureButtonDisabled: {
    opacity: 0.55,
  },
  permissionScreen: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  permissionCard: {
    borderRadius: 28,
    backgroundColor: "#111",
    paddingHorizontal: 22,
    paddingVertical: 28,
    alignItems: "center",
  },
  permissionTitle: {
    marginTop: 14,
    color: "#fff",
    fontSize: 22,
    fontWeight: "800",
  },
  permissionText: {
    marginTop: 10,
    color: "rgba(255,255,255,0.72)",
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
  },
  permissionBtn: {
    marginTop: 20,
    minWidth: 160,
    height: 50,
    borderRadius: 25,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  permissionBtnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
  permissionSecondaryBtn: {
    marginTop: 12,
    minWidth: 160,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  permissionSecondaryText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 14,
    fontWeight: "700",
  },
});
