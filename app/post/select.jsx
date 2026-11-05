import AppHeader from "../components/AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as MediaLibrary from "expo-media-library/legacy";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Dimensions, FlatList, Image, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";

const PRIMARY = "#A34A38";
const GRID_GAP = 2;
const ITEM_SIZE = (Dimensions.get("window").width - GRID_GAP * 4) / 3;
const PAGE_SIZE = 90;

export default function PostSelectScreen() {
  const params = useLocalSearchParams();
  return String(params?.share_type || "post") === "story"
    ? <StorySelectScreen />
    : <NativePostSelectScreen />;
}

function NativePostSelectScreen() {
  const params = useLocalSearchParams();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const agendaId = String(params?.agenda_id || "");
  const agendaTitle = String(params?.agenda_title || "");
  const pickPhotos = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        orderedSelection: true,
        quality: 1,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      if (result.canceled || !result.assets?.length) return;
      router.replace({
        pathname: "/post/create",
        params: {
          share_type: "post",
          agenda_id: agendaId,
          agenda_title: agendaTitle,
          selected_assets: JSON.stringify(result.assets.map((asset) => ({
            id: asset.assetId || asset.uri,
            uri: asset.uri,
            fileName: asset.uri.split("/").pop() || asset.fileName || "",
          }))),
        },
      });
    } catch {
      Alert.alert("Galeri açılamadı", "Fotoğraf seçici açılamadı. Lütfen tekrar dene.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [agendaId, agendaTitle]);


  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.container}>
      <AppHeader title="Yeni Gönderi" showBack onBackPress={() => router.back()} />
      <View style={styles.permissionWrap}>
        <Ionicons name="images-outline" size={38} color={PRIMARY} />
        <Text style={styles.nativePickerTitle}>Fotoğraflarını seç</Text>
        <Text style={styles.nativePickerHint}>Telefonunun galerisinden paylaşmak istediğin fotoğrafları seç.</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Galeriden fotoğraf seç" disabled={busy} onPress={pickPhotos} style={[styles.nativePickerButton, busy && { opacity: 0.6 }]}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.nativePickerButtonText}>Galeriyi aç</Text>}
        </TouchableOpacity>
        {busy && <Text style={styles.nativePickerHint}>Fotoğraflar cihazdan alınıyor. iCloud üzerindeki fotoğraflar için internet bağlantısı gerekebilir.</Text>}

      </View>
    </SafeAreaView>
  );
}

function StorySelectScreen() {
  const params = useLocalSearchParams();
  const shareType = String(params?.share_type || "post");
  const agendaId = params?.agenda_id ? String(params.agenda_id) : "";
  const agendaTitle = params?.agenda_title ? String(params.agenda_title) : "";
  const isStoryMode = shareType === "story";
  const isStoryGridMode = isStoryMode && String(params?.grid_mode || "0") === "1";
  const storyGridCount = Math.max(1, Math.min(4, Number(params?.grid_count || 1)));
  const storyGridTemplate = params?.story_grid_template ? String(params.story_grid_template) : "";
  const [hasPermission, setHasPermission] = useState(null);
  const [assets, setAssets] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [selectedAlbum, setSelectedAlbum] = useState(null);
  const [selected, setSelected] = useState([]);
  const [isMultiSelect, setIsMultiSelect] = useState(false);
  const [albumsOpen, setAlbumsOpen] = useState(false);
  const [endCursor, setEndCursor] = useState(null);
  const [hasNextPage, setHasNextPage] = useState(true);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadAlbums = useCallback(async () => {
    const fetched = await MediaLibrary.getAlbumsAsync({
      includeSmartAlbums: true,
    });
    const normalized = Array.isArray(fetched) ? fetched.filter(Boolean) : [];
    setAlbums(normalized);
  }, []);

  const loadAssets = useCallback(async (album = null, append = false, cursor = null) => {
    const setLoadingState = append ? setLoadingMore : setLoadingAssets;
    setLoadingState(true);
    try {
      const res = await MediaLibrary.getAssetsAsync({
        mediaType: "photo",
        sortBy: ["creationTime"],
        first: PAGE_SIZE,
        ...(album ? { album } : {}),
        ...(cursor ? { after: cursor } : {}),
      });
      const nextAssets = (Array.isArray(res?.assets) ? res.assets : [])
        .filter((asset) => asset?.uri)
        .map((asset) => ({
          ...asset,
          id: String(asset?.id || asset?.assetId || asset?.uri || ""),
          uri: String(asset?.uri || ""),
          fileName: String(asset?.filename || asset?.fileName || ""),
          filename: String(asset?.filename || asset?.fileName || ""),
          mediaType: String(asset?.mediaType || "photo"),
        }));
      setAssets((prev) => (append ? [...prev, ...nextAssets] : nextAssets));
      setEndCursor(res?.endCursor || null);
      setHasNextPage(Boolean(res?.hasNextPage));
    } finally {
      setLoadingState(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const perm = await MediaLibrary.requestPermissionsAsync(false, ["photo"]);
      setHasPermission(perm?.granted);
      if (perm?.granted) {
        await Promise.all([loadAlbums(), loadAssets(null, false, null)]);
      }
    })().catch(() => { setHasPermission(false); Alert.alert("Galeri açılamadı", "Fotoğraf erişim iznini ayarlardan kontrol et."); });
  }, [isStoryMode, loadAlbums, loadAssets]);

  const selectAlbum = useCallback(
    async (album) => {
      setAlbumsOpen(false);
      setSelectedAlbum(album || null);
      setSelected([]);
      await loadAssets(album || null, false, null);
    },
    [loadAssets]
  );

  const loadMoreAssets = useCallback(async () => {
    if (loadingMore || loadingAssets || !hasNextPage || !endCursor) return;
    await loadAssets(selectedAlbum, true, endCursor);
  }, [endCursor, hasNextPage, loadAssets, loadingAssets, loadingMore, selectedAlbum]);

  const toggleSelect = useCallback((id) => {
    setSelected((prev) => {
      if (isMultiSelect || isStoryGridMode) {
        if (prev.includes(id)) {
          return prev.filter((x) => x !== id);
        }
        if (isStoryGridMode && prev.length >= storyGridCount) {
          return prev;
        }
        return [...prev, id];
      }

      if (prev[0] === id) return [];
      return [id];
    });
  }, [isMultiSelect, isStoryGridMode, storyGridCount]);

  const openCamera = useCallback(async (exitIfCanceled = false) => {
    if (isStoryMode) {
      router.push("/story/create");
      return;
    }
    const camPerm = await ImagePicker.requestCameraPermissionsAsync();
    if (!camPerm.granted) {
      if (exitIfCanceled) router.back();
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      cameraType: ImagePicker.CameraType.back,
      quality: isStoryMode ? 0.6 : 0.8,
      ...(ImagePicker.UIImagePickerPreferredAssetRepresentationMode?.Compatible
        ? {
            preferredAssetRepresentationMode:
              ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
          }
        : {}),
    });
    if (result.canceled) {
      if (exitIfCanceled) router.back();
      return;
    }

    const asset = result.assets?.[0];
    if (!asset?.uri) {
      if (exitIfCanceled) router.back();
      return;
    }

    const assetId = asset?.assetId;
    if (assetId) {
      toggleSelect(assetId);
      return;
    }
    router.push({
      pathname: "/post/create",
      params: {
        camera_uri: asset.uri,
        share_type: shareType,
        agenda_id: agendaId,
        agenda_title: agendaTitle,
      },
    });
  }, [agendaId, agendaTitle, isStoryMode, shareType, toggleSelect]);

  const renderItem = ({ item, index }) => {
    if (index === 0) {
      return (
        <TouchableOpacity
          style={[styles.cameraTile, isStoryMode && styles.storyCameraTile]}
          onPress={openCamera}
        >
          <Ionicons name="camera-outline" size={24} color={isStoryMode ? "#fff" : "#1f2937"} />
          <Text style={[styles.cameraText, isStoryMode && styles.storyCameraText]}>KAMERA</Text>
        </TouchableOpacity>
      );
    }

    const asset = assets[index - 1];
    if (!asset) return null;
    const isSelected = selected.includes(asset.id);
    const order = selected.indexOf(asset.id) + 1;

    return (
      <Pressable
        style={[styles.photoTile, isStoryMode && styles.storyPhotoTile]}
        onPress={() => toggleSelect(asset.id)}
      >
        <Image source={{ uri: asset.uri }} style={styles.photoImage} />
        {isSelected ? (
          <View style={styles.selectBadge}>
            <Text style={styles.selectBadgeText}>{order}</Text>
          </View>
        ) : null}
      </Pressable>
    );
  };

  if (hasPermission === false) {
    return (
      <SafeAreaView style={[styles.container, isStoryMode && styles.storyContainer]} edges={["top"]}>
        <View style={styles.permissionWrap}>
        <Text style={[styles.permissionText, isStoryMode && styles.storyPermissionText]}>Fotoğraf erişim izni gerekli.</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 14, paddingHorizontal: 16, paddingVertical: 8 }}>
          <Text style={[styles.topBarAction, isStoryMode && styles.storyTopBarAction]}>Geri Dön</Text>
        </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, isStoryMode && styles.storyContainer]} edges={["top"]}>
      <AppHeader title={isStoryGridMode ? "Story Grid Seç" : shareType === "story" ? "Story Ekle" : "Yeni Gönderi"} showBack onBackPress={() => router.back()} rightContent={<><TouchableOpacity
          onPress={() =>
            router.push({
              pathname: "/post/create",
              params: {
                ids: JSON.stringify(selected),
                selected_assets: JSON.stringify(
                  assets
                    .filter((a) => selected.includes(a.id))
                    .map((a) => ({
                      id: a.id,
                      uri: a.uri,
                      fileName: a.fileName || a.filename || "",
                      filename: a.filename || a.fileName || "",
                      mediaType: a.mediaType || "photo",
                    }))
                ),
                share_type: shareType,
                agenda_id: agendaId,
                agenda_title: agendaTitle,
                story_grid_template: storyGridTemplate,
              },
            })
          }
          disabled={selected.length === 0}
        >
          <Text
            style={[
              styles.topBarAction,
              selected.length === 0 && styles.disabledText,
            ]}
          >
            İleri
          </Text>
        </TouchableOpacity></>} />

      <View style={[styles.albumRow, isStoryMode && styles.storyAlbumRow]}>
        <TouchableOpacity
          style={styles.albumPickerBtn}
          activeOpacity={0.82}
          onPress={() => setAlbumsOpen(true)}
        >
          <Text style={[styles.albumTitle, isStoryMode && styles.storyAlbumTitle]}>
            {selectedAlbum?.title || (isStoryMode ? "Tüm Fotoğraflar" : "Tüm Fotoğraflar")}
          </Text>
          <Ionicons name="chevron-down" size={16} color={isStoryMode ? "#a1a1aa" : "#6b7280"} />
        </TouchableOpacity>
        <View style={{ flex: 1 }} />
        {!isStoryMode ? (
          <TouchableOpacity
            style={[styles.multiSelectIcon, isMultiSelect && styles.multiSelectIconActive]}
            onPress={() => {
              setIsMultiSelect((prev) => {
                const next = !prev;
                if (!next && selected.length > 1) {
                  setSelected((s) => (s.length ? [s[s.length - 1]] : []));
                }
                return next;
              });
            }}
          >
            <Ionicons
              name={isMultiSelect ? "albums-outline" : "square-outline"}
              size={18}
              color={isMultiSelect ? "#fff" : PRIMARY}
            />
          </TouchableOpacity>
        ) : (
          <View style={styles.storyMultiHint}>
            <Text style={styles.storyMultiHintText}>{selected.length}/{storyGridCount}</Text>
          </View>
        )}
      </View>

      <FlatList
        data={[{ id: "camera" }, ...assets]}
        keyExtractor={(item) => item.id}
        numColumns={3}
        renderItem={renderItem}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={[styles.grid, isStoryMode && styles.storyGrid]}
        onEndReachedThreshold={0.45}
        onEndReached={loadMoreAssets}
        ListFooterComponent={
          loadingMore ? (
            <View style={styles.gridFooterLoader}>
              <ActivityIndicator size="small" color={PRIMARY} />
            </View>
          ) : null
        }
      />

      <Modal
        visible={albumsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAlbumsOpen(false)}
      >
        <View style={styles.albumModalOverlay}>
          <TouchableOpacity style={styles.albumModalBackdrop} activeOpacity={1} onPress={() => setAlbumsOpen(false)} />
          <View style={[styles.albumModalCard, isStoryMode && styles.storyAlbumModalCard]}>
            <Text style={[styles.albumModalTitle, isStoryMode && styles.storyAlbumModalTitle]}>Albüm Seç</Text>
            <FlatList
              data={[{ id: "all", title: "Tüm Fotoğraflar", count: assets.length, all: true }, ...albums]}
              keyExtractor={(item) => String(item?.id || item?.title || Math.random())}
              renderItem={({ item }) => {
                const isActive =
                  (item?.all && !selectedAlbum) ||
                  String(selectedAlbum?.id || "") === String(item?.id || "");
                return (
                  <TouchableOpacity
                    style={[styles.albumOption, isActive && styles.albumOptionActive]}
                    activeOpacity={0.82}
                    onPress={() => selectAlbum(item?.all ? null : item)}
                  >
                    <View>
                      <Text
                        style={[
                          styles.albumOptionTitle,
                          isStoryMode && styles.storyAlbumOptionTitle,
                          isActive && styles.albumOptionTitleActive,
                        ]}
                      >
                        {item?.title || "Albüm"}
                      </Text>
                      {typeof item?.assetCount === "number" ? (
                        <Text style={styles.albumOptionCount}>{item.assetCount} öğe</Text>
                      ) : null}
                    </View>
                    {isActive ? <Ionicons name="checkmark" size={18} color={PRIMARY} /> : null}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>

      {loadingAssets ? (
        <View style={styles.initialLoaderOverlay}>
          <ActivityIndicator size="small" color={PRIMARY} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  nativePickerTitle: { fontSize: 20, fontWeight: "600", color: "#302C2A", marginTop: 18 },
  nativePickerHint: { fontSize: 14, lineHeight: 21, color: "#8A817B", textAlign: "center", maxWidth: 290, marginTop: 10 },
  nativePickerButton: { minHeight: 46, minWidth: 180, paddingHorizontal: 24, borderRadius: 23, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center", marginTop: 24 },
  nativePickerButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  container: { flex: 1, backgroundColor: "#fff" },
  storyContainer: { backgroundColor: "#000" },
  topBar: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#f1e7e3",
  },
  storyTopBar: {
    borderBottomWidth: 0,
    paddingTop: 12,
    paddingBottom: 10,
  },
  topBarTitle: { fontSize: 16, fontWeight: "700", color: "#1f2937" },
  topBarAction: { color: PRIMARY, fontWeight: "600" },
  storyTopBarTitle: { color: "#fff" },
  storyTopBarAction: { color: "#fff" },
  disabledText: { opacity: 0.4 },
  albumRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  storyAlbumRow: {
    paddingTop: 4,
    paddingBottom: 14,
  },
  albumPickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  albumTitle: { fontSize: 14, fontWeight: "600", color: "#1f2937" },
  storyAlbumTitle: { color: "#fff" },
  multiSelectIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#f6edea",
    alignItems: "center",
    justifyContent: "center",
  },
  multiSelectIconActive: {
    backgroundColor: PRIMARY,
  },
  storyMultiHint: {
    minWidth: 48,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  storyMultiHintText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "800",
  },
  grid: { paddingBottom: 20 },
  storyGrid: { paddingBottom: 44 },
  gridRow: {
    gap: GRID_GAP,
    marginBottom: GRID_GAP,
    justifyContent: "flex-start",
  },
  cameraTile: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    backgroundColor: "#f4f4f4",
    alignItems: "center",
    justifyContent: "center",
  },
  storyCameraTile: {
    backgroundColor: "#151515",
  },
  cameraText: { marginTop: 6, fontSize: 12, color: "#111827" },
  storyCameraText: { color: "#fff" },
  photoTile: { width: ITEM_SIZE, height: ITEM_SIZE },
  storyPhotoTile: {
    backgroundColor: "#111",
  },
  photoImage: { width: "100%", height: "100%" },
  selectBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  selectBadgeText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  permissionWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  permissionText: { color: "#6b7280" },
  storyPermissionText: { color: "#fff" },
  gridFooterLoader: {
    paddingVertical: 14,
  },
  albumModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.32)",
    justifyContent: "flex-end",
  },
  albumModalBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  albumModalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 14,
    paddingBottom: 22,
    maxHeight: "68%",
  },
  storyAlbumModalCard: {
    backgroundColor: "#111111",
  },
  albumModalTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1f2937",
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  storyAlbumModalTitle: {
    color: "#fff",
  },
  albumOption: {
    minHeight: 56,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  albumOptionActive: {
    backgroundColor: "#FFF6F1",
  },
  albumOptionTitle: {
    fontSize: 14,
    color: "#1f2937",
    fontWeight: "600",
  },
  storyAlbumOptionTitle: {
    color: "#fff",
  },
  albumOptionTitleActive: {
    color: PRIMARY,
  },
  albumOptionCount: {
    marginTop: 2,
    fontSize: 11,
    color: "#8A94A6",
  },
  initialLoaderOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.35)",
  },
});
