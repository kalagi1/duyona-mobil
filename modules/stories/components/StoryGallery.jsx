import { STORY, storyLibraryColors } from '../theme';
import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, FlatList, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Alert } from "../../../app/src/lib/feedback/store";
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useFeedAppearance } from '../../../app/src/theme/feedAppearance';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useStoryMediaLibrary, { storyMediaLibrary } from '../media-picker/useStoryMediaLibrary';
import { canReadLibrary } from '../media-picker/library';
import { formatMediaDuration, initialPickerSelection, pickerSelectionReducer, STORY_SELECTION_LIMIT } from '../media-picker/selection';
import StoryMediaPreview from '../media-picker/StoryMediaPreview';
import { galleryCellOrigin } from '../media-picker/previewTransition';

export { STORY_SELECTION_LIMIT } from '../media-picker/selection';
const BRAND = STORY.brand;
const GAP = 2;
const CAMERA = { id: '__camera' };
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 1 };
const ALBUM_LAYOUT = (_, index) => ({ length: 64, offset: 64 * index, index });

// The asset URI is passed untouched to Photos/Glide. They request a tile-sized
// thumbnail; local originals are resolved only for preview and Continue.
const Thumbnail = memo(function Thumbnail({ asset, style }) {
  return <Image source={{ uri: asset.thumbnailUri || asset.uri }} style={style} contentFit="cover" cachePolicy="memory-disk" recyclingKey={asset.id} allowDownscaling enforceEarlyResizing />;
});

const MediaTile = memo(function MediaTile({ asset, size, order, multi, disabled, onToggle, onPreview, onCamera, styles: s }) {
  if (asset.id === CAMERA.id) return <Pressable accessibilityRole="button" accessibilityLabel="Kamerayı aç" disabled={disabled} onPress={onCamera} style={[s.camera, { width: size, height: size * 5 / 4 }]}>
    <Ionicons name="camera-outline" size={28} color={BRAND} /><Text style={s.cameraLabel}>Kamera</Text>
  </Pressable>;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${asset.mediaType === 'video' ? 'Video' : 'Fotoğraf'}${order ? `, ${order}. seçili` : ''}`} accessibilityHint={multi ? "Seçmek için dokun, önizlemek için basılı tut." : "Önizlemek için dokun."} accessibilityState={{ selected: !!order, disabled }} disabled={disabled} onPress={event => multi ? onToggle(asset) : onPreview(asset, galleryCellOrigin(event, size))} onLongPress={multi ? event => onPreview(asset, galleryCellOrigin(event, size)) : undefined} style={{ width: size, height: size * 5 / 4, backgroundColor: s.trayTile.backgroundColor }}>
    <Thumbnail asset={asset} style={StyleSheet.absoluteFill} />
    {asset.mediaType === 'video' && <>
      <View pointerEvents="none" style={[s.videoIcon, (multi || !!order) && { right: 37 }]}><Ionicons name="videocam" size={14} color="#fff" /></View>
      <View pointerEvents="none" style={s.duration}><Text style={s.durationText}>{formatMediaDuration(asset.duration)}</Text></View>
    </>}
    {(multi || !!order) && <View pointerEvents="none" style={[s.number, order && s.numberSelected]}><Text style={s.numberText}>{order || ''}</Text></View>}
  </Pressable>;
});

const AlbumRow = memo(function AlbumRow({ album, selected, onSelect, styles: s }) {
  const [cover, setCover] = useState(album.cover || null);
  useEffect(() => {
    let active = true;
    if (!album.cover) storyMediaLibrary.cover(album).then(asset => { if (active) setCover(asset); }).catch(() => {});
    return () => { active = false; };
  }, [album]);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Albüm: ${album.title}`} accessibilityState={{ selected }} onPress={() => onSelect(album)} style={s.albumRow}>
    <View style={s.albumThumbnail}>{cover ? <Thumbnail asset={cover} style={StyleSheet.absoluteFill} /> : <Ionicons name="images-outline" size={19} color="#AC9386" />}</View>
    <View style={s.albumInfo}><Text style={[s.albumName, selected && s.brandText]} numberOfLines={1}>{album.title}</Text><Text style={s.albumCount}>{album.assetCount == null ? '' : `${album.assetCount} medya`}</Text></View>
    {selected && <Ionicons name="checkmark" size={19} color={BRAND} />}
  </Pressable>;
});

export default function StoryGallery({ onSelect, onCamera, onClose, onDrafts, active = true, backActionRef, remaining = STORY_SELECTION_LIMIT }) {
  const colors = useFeedAppearance();
  const s = useMemo(() => createStyles(storyLibraryColors(colors)), [colors]);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const tile = (width - insets.left - insets.right - GAP * 2) / 3;
  const rowHeight = tile * 5 / 4 + GAP;
  const limit = Math.max(0, Math.min(STORY_SELECTION_LIMIT, remaining));
  const [selection, dispatch] = useReducer(pickerSelectionReducer, initialPickerSelection);
  const [albumsOpen, setAlbumsOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [previewOrigin, setPreviewOrigin] = useState(null);
  const [resolving, setResolving] = useState(false);
  const selectedRef = useRef([]);
  const locked = useRef(false);
  const mounted = useRef(false);
  const list = useRef(null);
  const trayList = useRef(null);
  const trayWidth = useRef(0);
  const scrollPosition = useRef({ id: null, offset: 0, rowRemainder: 0 });
  const pendingAnchor = useRef(null);
  const previewRef = useRef(null);
  const [albumMotion] = useState(() => new Animated.Value(0));
  useEffect(() => { previewRef.current = preview; }, [preview]);
  useEffect(() => {
    const animation = Animated.timing(albumMotion, { toValue: albumsOpen ? 1 : 0, duration: 180, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [albumsOpen, albumMotion]);
  useEffect(() => { selectedRef.current = selection.assets; }, [selection.assets]);
  useEffect(() => { if (!selection.assets.length) trayWidth.current = 0; }, [selection.assets.length]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const accessChanged = useCallback(async (permission, event) => {
    if (event?.type === 'before-update') {
      pendingAnchor.current = event.reset ? { offset: 0 } : { ...scrollPosition.current };
      return;
    }
    if (event?.reset) setPreview(null);
    if (!canReadLibrary(permission)) {
      setPreview(null);
      dispatch({ type: 'retain', ids: [] });
    } else {
      const checked = [...selectedRef.current];
      if (previewRef.current && !checked.some(asset => asset.id === previewRef.current.id)) checked.push(previewRef.current);
      if (checked.length) {
        const ids = await storyMediaLibrary.accessibleIds(checked);
        if (!mounted.current) return;
        dispatch({ type: 'retain', ids, checkedIds: checked.map(asset => asset.id) });
        setPreview(current => current && checked.some(asset => asset.id === current.id) && !ids.includes(current.id) ? null : current);
      }
    }
  }, []);
  const library = useStoryMediaLibrary(accessChanged);
  const granted = canReadLibrary(library.permission);
  const interactionBlocked = resolving || library.checkingAccess;
  const orders = useMemo(() => new Map(selection.assets.map((asset, index) => [asset.id, index + 1])), [selection.assets]);
  const data = useMemo(() => [CAMERA, ...library.assets], [library.assets]);
  useEffect(() => {
    const anchor = pendingAnchor.current;
    if (!anchor) return;
    pendingAnchor.current = null;
    const index = anchor.id ? data.findIndex(asset => asset.id === anchor.id) : -1;
    const offset = index >= 0 ? Math.floor(index / 3) * rowHeight + (anchor.rowRemainder || 0) : Math.min(anchor.offset, Math.max(0, (Math.ceil(data.length / 3) - 1) * rowHeight));
    list.current?.scrollToOffset({ offset, animated: false });
    scrollPosition.current = { ...anchor, offset };
  }, [library.contentUpdate, data, rowHeight]);
  const onViewableItemsChanged = useCallback(({ viewableItems }) => {
    const first = viewableItems.find(item => item.isViewable && item.item?.id !== CAMERA.id);
    if (first) scrollPosition.current.id = first.item.id;
  }, []);
  useEffect(() => {
    if (selection.notice) {
      Alert.alert('Seçim sınırı', selection.notice);
      dispatch({ type: 'notice-read' });
    }
  }, [selection.notice]);
  useEffect(() => {
    if (!active) return;
    const handleBack = () => {
      if (locked.current) return true;
      if (albumsOpen) { setAlbumsOpen(false); return true; }
      if (previewRef.current) { setPreview(null); return true; }
      return false;
    };
    if (backActionRef) backActionRef.current = handleBack;
    const subscription = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => {
      subscription.remove();
      if (backActionRef) backActionRef.current = null;
    };
  }, [active, albumsOpen, backActionRef]);

  const toggle = useCallback(asset => { if (!locked.current) dispatch({ type: 'toggle', asset, limit }); }, [limit]);
  const openPreview = useCallback((asset, origin = null) => {
    if (locked.current) return;
    if (!selection.multi) dispatch({ type: 'single', asset, limit });
    setPreviewOrigin(origin);
    setPreview(asset);
  }, [selection.multi, limit]);
  const changeMode = () => {
    setPreview(null);
    if (selection.multi && selection.assets.length > 1) {
      Alert.alert('Tekli seçime geç', 'İlk seçtiğin medya korunacak, diğer seçimler kaldırılacak.', [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Tekli seçime geç', onPress: () => dispatch({ type: 'mode', multi: false }) },
      ]);
    } else dispatch({ type: 'mode', multi: !selection.multi });
  };
  const finish = async (assets = selection.assets) => {
    if (locked.current || library.checkingAccess || !assets.length || !limit) return;
    locked.current = true;
    setResolving(true);
    try {
      const permission = await storyMediaLibrary.permission();
      if (!canReadLibrary(permission)) throw new Error('Galeri erişimi değişti. Fotoğraf izinlerini kontrol et.');
      const resolved = [];
      for (const [index, asset] of assets.slice(0, limit).entries()) {
        resolved.push(await storyMediaLibrary.resolve(asset, index + 1));
      }
      if (mounted.current) {
        await onSelect(resolved);
        // The gallery stays mounted across editor/camera visits to retain its
        // album and scroll position. A completed handoff starts a fresh choice.
        if (mounted.current) {
          setPreview(null);
          dispatch({ type: 'retain', ids: [] });
          dispatch({ type: 'mode', multi: false });
        }
      }
    } catch (error) {
      if (mounted.current) Alert.alert('Medya hazırlanamadı', error.message || 'Tekrar deneyebilirsin.');
    } finally {
      locked.current = false;
      if (mounted.current) setResolving(false);
    }
  };
  const selectAlbum = library.selectAlbum;
  const chooseAlbum = useCallback(next => {
    setAlbumsOpen(false);
    list.current?.scrollToOffset({ offset: 0, animated: false });
    void selectAlbum(next);
  }, [selectAlbum]);

  const openCamera = useCallback(() => onCamera(library.assets[0] || null), [onCamera, library.assets]);
  const renderMedia = useCallback(({ item }) => <MediaTile asset={item} size={tile} order={orders.get(item.id)} multi={selection.multi} disabled={interactionBlocked} onToggle={toggle} onPreview={openPreview} onCamera={openCamera} styles={s} />, [s, tile, orders, selection.multi, interactionBlocked, toggle, openPreview, openCamera]);
  const gridLayout = useCallback((_, index) => ({ length: rowHeight, offset: rowHeight * index, index }), [rowHeight]);
  const onScroll = useCallback(event => {
    if (!active) return;
    const offset = event.nativeEvent.contentOffset.y;
    scrollPosition.current.offset = offset;
    scrollPosition.current.rowRemainder = Math.max(0, offset % rowHeight);
  }, [active, rowHeight]);
  const restoreScroll = useCallback(() => {
    if (active) list.current?.scrollToOffset({ offset: scrollPosition.current.offset, animated: false });
  }, [active]);

  return <View style={[s.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
    {active && <StatusBar style={colors.text === '#F1F3F5' ? 'light' : 'dark'} />}
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Kapat" disabled={resolving} onPress={onClose} style={s.icon}><Ionicons name="close" size={24} color={colors.text} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Albüm seç" accessibilityState={{ expanded: albumsOpen }} disabled={interactionBlocked || !granted} onPress={() => setAlbumsOpen(value => !value)} style={s.albumButton}>
        <Text style={s.albumName} numberOfLines={1}>{library.album.title}</Text><Ionicons name={albumsOpen ? 'chevron-up' : 'chevron-down'} size={15} color={colors.text} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Çoklu seçim" accessibilityState={{ selected: selection.multi }} disabled={interactionBlocked} onPress={changeMode} style={[s.mode, selection.multi && s.modeActive]}>
        <Ionicons name="copy-outline" size={17} color={selection.multi ? '#fff' : BRAND} /><Text style={[s.modeText, selection.multi && s.white]}>Çoklu seç</Text>
      </Pressable>
    </View>
    {onDrafts && <View style={s.subheader}><Pressable accessibilityRole="button" accessibilityLabel="Hikâye taslakları" disabled={interactionBlocked} onPress={onDrafts} style={s.drafts}><Text style={s.draftsText}>Taslaklar</Text><Ionicons name="albums-outline" size={14} color={BRAND} /></Pressable></View>}
    {library.permission?.accessPrivileges === 'limited' && <Pressable accessibilityRole="button" disabled={interactionBlocked} onPress={library.manageAccess} style={s.notice}><Text style={s.noticeText}>Yalnızca izin verdiğin medyalar · Erişimi düzenle</Text></Pressable>}
    {active && preview && !selection.multi && <StoryMediaPreview origin={previewOrigin} inline previewHeight={Math.max(140, Math.min(420, width * 0.9, (height - insets.top - insets.bottom - 108) * 0.42))} asset={preview} selected={orders.has(preview.id)} busy={interactionBlocked} chooseLabel="Düzenle" onChoose={!limit ? undefined : () => finish([preview])} onClose={() => { if (!locked.current) setPreview(null); }} />}
    <View style={s.body}>
      {granted ? <FlatList ref={list} onLayout={restoreScroll} data={data} numColumns={3} keyExtractor={asset => asset.id} extraData={orders} renderItem={renderMedia} onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={VIEWABILITY_CONFIG} onScroll={onScroll} scrollEventThrottle={32} showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never"
        columnWrapperStyle={s.gridRow} ItemSeparatorComponent={GridSeparator} getItemLayout={gridLayout}
        initialNumToRender={18} maxToRenderPerBatch={12} windowSize={5} onEndReached={() => { if (!library.error && !interactionBlocked) void library.loadMore(); }} onEndReachedThreshold={0.5}
        ListFooterComponent={<View style={s.gridFooter}>{library.loading ? <ActivityIndicator color={BRAND} /> : library.error ? <Pressable accessibilityRole="button" onPress={library.retry}><Text style={s.noticeText}>{library.error} Yeniden dene</Text></Pressable> : library.assets.length === 0 ? <Text style={s.emptyText}>Bu albümde fotoğraf veya video yok.</Text> : null}</View>} />
        : <View style={s.permission}>
          <Ionicons name="images-outline" size={38} color={BRAND} /><Text style={s.permissionTitle}>Anıların burada</Text>
          <Text style={s.permissionCopy}>{library.error || 'Fotoğraf ve videolarını görmek için galeri erişimine izin ver. Yalnızca izin verdiğin içerikler gösterilir.'}</Text>
          {library.loading ? <ActivityIndicator color={BRAND} /> : <>
            <Pressable accessibilityRole="button" onPress={() => library.permission?.canAskAgain === false ? Linking.openSettings().catch(() => Alert.alert('Ayarlar açılamadı', 'Cihaz ayarlarından Duyona fotoğraf izinlerini düzenleyebilirsin.')) : library.refresh(true)} style={s.permissionAction}><Text style={s.continueText}>{library.permission?.canAskAgain === false ? 'Ayarları aç' : 'Erişime izin ver'}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Kamerayı aç" onPress={openCamera} style={s.permissionCamera}><Text style={s.draftsText}>Kamerayı kullan</Text></Pressable>
          </>}
        </View>}
      {albumsOpen && granted && <Animated.View style={[s.albumOverlay, { opacity: albumMotion }]}>
        <Pressable accessibilityLabel="Albüm menüsünü kapat" onPress={() => setAlbumsOpen(false)} style={s.backdrop} />
        <Animated.View style={[s.albumMenu, { maxHeight: Math.min(320, Math.max(64, (height - insets.top - insets.bottom - 100) * 0.5)), transform: [{ translateY: albumMotion.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] }]}>
          <FlatList data={library.albums} keyExtractor={item => `${library.coverVersion}:${item.id}`} initialNumToRender={8} maxToRenderPerBatch={6} windowSize={3} getItemLayout={ALBUM_LAYOUT} renderItem={({ item }) => <AlbumRow album={item} selected={library.album.id === item.id} onSelect={chooseAlbum} styles={s} />} ListFooterComponent={library.albumError ? <Pressable accessibilityRole="button" onPress={() => library.refresh()} style={s.albumRow}><Text style={s.noticeText}>{library.albumError}</Text></Pressable> : null} />
        </Animated.View>
      </Animated.View>}
    </View>
    {selection.multi && !!selection.assets.length && <View style={s.selectionTray}>
      <View style={s.trayHeader}><Text style={s.trayLabel}>{selection.assets.length} / {limit} seçildi</Text><Pressable accessibilityRole="button" accessibilityLabel="Seçili medyayı önizle" disabled={interactionBlocked} onPress={() => openPreview(selection.assets.at(-1))} style={s.previewButton}><Ionicons name="expand-outline" size={14} color={BRAND} /><Text style={s.draftsText}>Önizle</Text></Pressable></View>
      <FlatList ref={trayList} style={s.trayList} horizontal showsHorizontalScrollIndicator={false} data={selection.assets} onContentSizeChange={contentWidth => {
        if (contentWidth > trayWidth.current) trayList.current?.scrollToEnd({ animated: true });
        trayWidth.current = contentWidth;
      }} keyExtractor={asset => asset.id} contentContainerStyle={s.trayContent} renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityLabel={`${index + 1}. seçimi kaldır`} accessibilityHint="Önizlemek için basılı tut." disabled={interactionBlocked} onPress={() => dispatch({ type: 'remove', id: item.id })} onLongPress={() => openPreview(item)} style={s.trayTile}>
        <Thumbnail asset={item} style={StyleSheet.absoluteFill} /><View pointerEvents="none" style={s.trayNumber}><Text style={s.numberText}>{index + 1}</Text></View><View pointerEvents="none" style={s.removeIcon}><Ionicons name="close" size={11} color="#fff" /></View>
      </Pressable>} />
    </View>}
    {selection.multi ? <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <Text style={s.footerHint}>{resolving ? 'Medya hazırlanıyor…' : selection.assets.length ? 'Seçim sırası hikâye sırası olur.' : 'Fotoğraf veya video seç.'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Seçili medyalarla devam et" accessibilityState={{ disabled: !selection.assets.length || interactionBlocked || !limit }} disabled={!selection.assets.length || interactionBlocked || !limit} onPress={() => finish()} style={[s.continue, (!selection.assets.length || interactionBlocked || !limit) && s.disabled]}>
        {resolving ? <ActivityIndicator color="#fff" /> : <><Text style={s.continueText}>İleri</Text><Ionicons name="arrow-forward" size={17} color="#fff" /></>}
      </Pressable>
    </View> : <View style={{ height: insets.bottom, backgroundColor: colors.background }} />}
    {active && preview && selection.multi && <StoryMediaPreview key={preview.id} asset={preview} selected={orders.has(preview.id)} busy={interactionBlocked} onClose={() => { if (!locked.current) setPreview(null); }} />}
  </View>;
}
function GridSeparator() { return <View style={{ height: GAP }} />; }
const createStyles = colors => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { height: 56, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  albumButton: { flex: 1, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  albumName: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  mode: { minWidth: 94, minHeight: 44, paddingHorizontal: 12, borderRadius: 22, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  modeActive: { backgroundColor: BRAND },
  modeText: { fontSize: 12, fontWeight: '600', color: BRAND },
  white: { color: '#fff' },
  subheader: { paddingHorizontal: 16, minHeight: 44, alignItems: 'flex-end' },
  drafts: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 },
  draftsText: { fontSize: 12, color: BRAND, fontWeight: '600' },
  body: { flex: 1 },
  gridRow: { gap: GAP },
  camera: { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 8 },
  cameraLabel: { color: BRAND, fontSize: 12, fontWeight: '600' },
  videoIcon: { position: 'absolute', top: 7, right: 7, backgroundColor: '#0006', borderRadius: 5, padding: 3 },
  duration: { position: 'absolute', bottom: 6, right: 6, borderRadius: 4, backgroundColor: '#0008', paddingHorizontal: 4, paddingVertical: 2 },
  durationText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  number: { position: 'absolute', right: 7, top: 7, width: 23, height: 23, borderRadius: 12, backgroundColor: '#0004', borderWidth: 1.5, borderColor: '#fff', justifyContent: 'center', alignItems: 'center' },
  numberSelected: { backgroundColor: BRAND },
  numberText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  gridFooter: { padding: 20, alignItems: 'center' },
  emptyText: { color: colors.secondary, fontSize: 13 },
  notice: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.surface },
  noticeText: { color: BRAND, fontSize: 12, lineHeight: 18 },
  permission: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 16 },
  permissionTitle: { fontSize: 22, color: colors.text, fontWeight: '600' },
  permissionCopy: { color: colors.secondary, fontSize: 14, lineHeight: 22, textAlign: 'center' },
  permissionAction: { minHeight: 44, paddingHorizontal: 22, borderRadius: 22, backgroundColor: BRAND, alignItems: 'center', justifyContent: 'center' },
  permissionCamera: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  albumOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 5 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: '#29232130' },
  albumMenu: { marginHorizontal: 12, marginTop: 4, width: '92%', maxWidth: 360, alignSelf: 'center', backgroundColor: colors.background, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  albumRow: { height: 64, paddingVertical: 10, gap: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  albumThumbnail: { width: 40, height: 40, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center' },
  albumInfo: { flex: 1, gap: 4 },
  albumCount: { fontSize: 11, color: colors.secondary },
  brandText: { color: BRAND },
  selectionTray: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingTop: 2 },
  trayHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  trayLabel: { fontSize: 11, color: colors.secondary },
  previewButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 },
  trayList: { height: 68, flexGrow: 0 },
  trayContent: { gap: 8, paddingHorizontal: 16, paddingBottom: 6 },
  trayTile: { width: 44, height: 56, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.surface },
  trayNumber: { position: 'absolute', bottom: 3, left: 3, backgroundColor: BRAND, width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  removeIcon: { position: 'absolute', top: 3, right: 3, backgroundColor: '#0008', borderRadius: 8, padding: 2 },
  footer: { paddingHorizontal: 16, paddingTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  footerHint: { flex: 1, fontSize: 11, lineHeight: 17, color: colors.secondary },
  continue: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: BRAND, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  continueText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  disabled: { opacity: 0.4 },
});
