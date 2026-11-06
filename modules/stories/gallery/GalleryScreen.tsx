import { useProfileQuery } from '../../../app/src/hooks/useAppQueries';
import { storyHaptic } from '../feedback/haptics';
import { DraftsLink } from '../drafts/DraftsScreen';
import Ionicons from '../ui/StoryIcon';
import { Image } from 'expo-image';
import * as MediaLibrary from 'expo-media-library';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORY_BRAND_COLOR, STORY_UI } from '../config';
import type { MediaAsset, PhotoAsset } from '../core/media';
import { persistCapture, persistCollage } from '../storage/captures';
import { addLayoutPhoto } from '../storage/layoutDraft';
import { loadLibraryAlbums, loadLibraryPage, resolveLibraryItem } from './library';
import { formatDuration, galleryAccess, photoSelectionReducer, type LibraryAlbum, type LibraryItem } from './model';
import { createGalleryPager, type GallerySnapshot } from './pager';
import type { GalleryAccess } from './selection';

export default function GalleryScreen() {
  const profile = useProfileQuery({ placeholderData: undefined }), ownerId = Number((profile.data as any)?.id);
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) return <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 16 }}><Text style={{ color: 'white' }}>{profile.isError ? 'Hesap yüklenemedi.' : 'Hesabın yükleniyor…'}</Text><Pressable accessibilityRole="button" onPress={() => void profile.refetch()}><Text style={{ color: '#efb19e' }}>Yeniden dene</Text></Pressable></View>;
  return <AccountWorkspace key={String(ownerId)} draftOwner={ownerId} />;
}
function AccountWorkspace({ draftOwner }: { draftOwner: number }) {
  const { layoutCell, chainStoryId, reshareKind, reshareId } = useLocalSearchParams<{layoutCell?:string; chainStoryId?:string; reshareKind?:string; reshareId?:string}>();
  const targetCell = layoutCell !== undefined && /^[0-5]$/.test(layoutCell) ? Number(layoutCell) : null;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cellWidth = (width - 4) / 3, cellHeight = cellWidth * 16 / 9;
  const [access, setAccess] = useState<GalleryAccess>('unknown');
  const [page, setPage] = useState<GallerySnapshot>({ items: [], loading: false, error: null, hasMore: true });
  const [albums, setAlbums] = useState<LibraryAlbum[]>([]);
  const [album, setAlbum] = useState<LibraryAlbum | null>(null);
  const [albumList, setAlbumList] = useState(false);
  const [albumLoading, setAlbumLoading] = useState(false);
  const [albumError, setAlbumError] = useState(false);
  const [multiple, setMultiple] = useState(false);
  const [selection, dispatchSelection] = useReducer(photoSelectionReducer, { items: [], error: null });
  const selected = selection.items;
  const [message, setMessage] = useState<string | null>(null);
  const [preparing, setPreparing] = useState<{ current: number; total: number } | null>(null);
  const pager = useRef<ReturnType<typeof createGalleryPager> | null>(null);
  const active = useRef(false), mounted = useRef(false), permissionEpoch = useRef(0);
  const accessRef = useRef<GalleryAccess>('unknown');
  const albumRef = useRef<string | null>(null);
  const importJob = useRef<AbortController | null>(null);
  const albumEpoch = useRef(0);
  const grid = useRef<FlatList<LibraryItem>>(null);
  const allowed = access === 'full' || access === 'limited';

  const fetchAlbums = useCallback(async () => {
    const token = ++albumEpoch.current;
    setAlbumLoading(true); setAlbumError(false);
    try {
      const values = await loadLibraryAlbums();
      if (mounted.current && token === albumEpoch.current) setAlbums(values);
    } catch { if (mounted.current && token === albumEpoch.current) setAlbumError(true); }
    finally { if (mounted.current && token === albumEpoch.current) setAlbumLoading(false); }
  }, []);
  const refreshAccess = useCallback(async (request = false) => {
    const token = ++permissionEpoch.current;
    try {
      let permission = await MediaLibrary.getPermissionsAsync(false, ['photo', 'video']);
      if (request && permission.canAskAgain && !permission.granted && permission.accessPrivileges !== 'limited') {
        permission = await MediaLibrary.requestPermissionsAsync(false, ['photo', 'video']);
      }
      if (!mounted.current || token !== permissionEpoch.current) return;
      const next = galleryAccess(permission);
      if (next !== accessRef.current) dispatchSelection({ type: 'reset' });
      accessRef.current = next; setAccess(next);
      if (next === 'full' || next === 'limited') {
        void pager.current?.reset(albumRef.current);
        void fetchAlbums();
      } else {
        albumEpoch.current++; setAlbums([]); setAlbumLoading(false); setAlbumList(false);
        dispatchSelection({ type: 'reset' }); pager.current?.clear();
      }
    } catch { if (mounted.current && token === permissionEpoch.current) { setAccess('denied'); setMessage('Galeri izni kontrol edilemedi. Yeniden dene.'); } }
  }, [fetchAlbums]);

  useEffect(() => {
    mounted.current = true; permissionEpoch.current++; albumEpoch.current++;
    const instance = createGalleryPager(loadLibraryPage, setPage);
    pager.current = instance;
    // Native permission queries resolve asynchronously before any state update.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshAccess(true);
    return () => { mounted.current = false; instance.dispose(); pager.current = null; importJob.current?.abort(); };
  }, [refreshAccess]);
  useFocusEffect(useCallback(() => {
    active.current = true;
    return () => { active.current = false; importJob.current?.abort(); };
  }, []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state === 'active' && active.current) void refreshAccess(); });
    return () => sub.remove();
  }, [refreshAccess]);
  useEffect(() => {
    if (!allowed) return;
    let timer: ReturnType<typeof setTimeout>;
    const sub = MediaLibrary.addListener(event => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!active.current) return;
        // Limited-access changes invalidate previously selected asset references.
        if (!event.hasIncrementalChanges) { dispatchSelection({ type: 'reset' }); albumRef.current = null; setAlbum(null); }
        void refreshAccess();
      }, 180);
    });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [allowed, refreshAccess]);
  useEffect(() => { if (!message) return; const timer = setTimeout(() => setMessage(null), 5000); return () => clearTimeout(timer); }, [message]);

  const openEditor = useCallback(async (items: readonly LibraryItem[]) => {
    if (!items.length || importJob.current) return;
    const job = new AbortController();
    importJob.current = job; setMessage(null); setPreparing({ current: 1, total: items.length });
    try {
      const assets: MediaAsset[] = [];
      for (const [index, item] of items.entries()) {
        if (job.signal.aborted) throw new Error('İptal edildi.');
        if (mounted.current) setPreparing({ current: index + 1, total: items.length });
        assets.push(await resolveLibraryItem(item, job.signal));
      }
      if (job.signal.aborted) throw new Error('İptal edildi.');
      if (assets.length > 1 && assets.some(asset => asset.kind !== 'photo')) throw new Error('Kolaj için yalnızca fotoğraf seç.');
      if(targetCell!==null){
        if(assets.length!==1||assets[0].kind!=='photo')throw new Error('Layout için fotoğraf seç.');
        await addLayoutPhoto(targetCell,assets[0],draftOwner);
        if(!job.signal.aborted&&active.current)router.back();
        return;
      }
      const sourceId = Number(reshareId);
      const reshareSource: { kind: 'story' | 'post'; id: number } | undefined = (reshareKind === 'story' || reshareKind === 'post') && Number.isSafeInteger(sourceId) && sourceId > 0 ? { kind: reshareKind, id: sourceId } : undefined;
      const sessionId = assets.length === 1 ? await persistCapture(assets[0], draftOwner, reshareSource) : await persistCollage(assets as PhotoAsset[], undefined, draftOwner, reshareSource);
      if (!job.signal.aborted && active.current) router.replace({ pathname: '/story/editor', params: { sessionId, ...(chainStoryId ? { chainStoryId } : {}) } });
    } catch (error) {
      if (!job.signal.aborted && mounted.current) setMessage(error instanceof Error && /depolama/i.test(error.message) ? error.message : 'Medya hazırlanamadı. Depolama alanını, iCloud bağlantısını ve erişim iznini kontrol edip yeniden dene.');
    } finally {
      if (importJob.current === job) { importJob.current = null; if (mounted.current) setPreparing(null); }
    }
  }, [targetCell, draftOwner, chainStoryId, reshareKind, reshareId]);
  const select = useCallback((item: LibraryItem, forceMultiple = false) => {
    if (importJob.current) return;
    storyHaptic();
    if(targetCell!==null){if(item.kind==='photo')void openEditor([item]);else setMessage('Layout için yalnızca fotoğraf seç.');return;}
    if (!multiple && !forceMultiple) { void openEditor([item]); return; }
    if (forceMultiple && item.kind === 'photo') setMultiple(true);
    dispatchSelection({ type: 'toggle', item }); setMessage(null);
  }, [multiple, openEditor, targetCell]);
  const order = useMemo(() => new Map(selected.map((item, index) => [item.id, index + 1])), [selected]);
  const chooseAlbum = (value: LibraryAlbum | null) => {
    albumRef.current = value?.id ?? null; setAlbum(value); setAlbumList(false); setMessage(null);
    grid.current?.scrollToOffset({ offset: 0, animated: false });
    void pager.current?.reset(value?.id ?? null);
  };
  const manageAccess = async () => {
    try { await MediaLibrary.presentPermissionsPicker(); await refreshAccess(); }
    catch { setMessage('Fotoğraf erişimini Ayarlar’dan değiştirebilirsin.'); }
  };
  const close = () => { importJob.current?.abort(); if (router.canGoBack()) router.back(); else router.replace('/story'); };
  return <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
    <StatusBar style="light" />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={albumList ? 'Albümleri kapat' : 'Galeri kapat'} onPress={() => albumList ? setAlbumList(false) : close()} style={styles.icon}><Ionicons name={albumList ? 'chevron-back' : 'close'} color="white" size={28} /></Pressable>
      <Pressable disabled={!allowed || !!preparing} accessibilityRole="button" accessibilityState={{expanded:albumList,disabled:!allowed || !!preparing}} accessibilityLabel="Albüm seç" onPress={() => setAlbumList(!albumList)} style={styles.albumTitle}>
        <Text numberOfLines={1} style={styles.title}>{albumList ? 'Albümler' : album?.title ?? 'Son eklenenler'}</Text><Ionicons name={albumList ? 'chevron-up' : 'chevron-down'} size={16} color="white" />
      </Pressable>
      <Pressable disabled={targetCell!==null || !allowed || albumList || !!preparing} accessibilityElementsHidden={targetCell!==null} importantForAccessibility={targetCell!==null?'no-hide-descendants':'auto'} accessibilityRole="button" accessibilityLabel={multiple ? 'Çoklu seçimi kapat' : 'Birden fazla fotoğraf seç'} accessibilityState={{ selected: multiple,disabled:targetCell!==null || !allowed || albumList || !!preparing }} onPress={() => { setMultiple(!multiple); dispatchSelection({ type: 'reset' }); setMessage(null); }} style={[styles.selectButton, multiple && styles.selectedButton,targetCell!==null&&{opacity:0}]}>
        <Ionicons name="copy-outline" size={17} color="white" /><Text style={styles.selectLabel}>{multiple ? 'İptal' : 'Seç'}</Text>
      </Pressable>
    </View>
    {targetCell!==null&&<View style={styles.context}><Ionicons name="grid-outline" size={18} color="white"/><Text style={styles.muted}>{targetCell+1}. kare için fotoğraf seç</Text></View>}
    {targetCell === null && !preparing && <DraftsLink ownerId={draftOwner} />}
    {access === 'limited' && <Pressable accessibilityRole="button" onPress={() => void manageAccess()} style={styles.limited}><Text style={styles.muted}>Seçili fotoğraflara erişim</Text><Text style={styles.manage}>Yönet</Text></Pressable>}
    {!allowed ? <View style={styles.empty}>
      {access === 'unknown' ? <ActivityIndicator color="white" /> : <>
        <Ionicons name="images-outline" size={36} color="white" /><Text style={styles.emptyTitle}>Fotoğraflarına erişim ver</Text>
        <Pressable accessibilityRole="button" onPress={() => access === 'blocked' ? void Linking.openSettings() : void refreshAccess(true)} style={styles.primary}><Text style={styles.bold}>{access === 'blocked' ? 'Ayarları aç' : 'İzin ver'}</Text></Pressable>
      </>}
    </View> : albumList ? <FlatList data={albums} keyExtractor={item => item.id} initialNumToRender={20}
      ListHeaderComponent={<Pressable accessibilityRole="button" accessibilityState={{selected:!album}} style={styles.albumRow} onPress={() => chooseAlbum(null)}><Ionicons name="images-outline" color="white" size={26} /><Text style={styles.albumLabel}>Son eklenenler</Text>{!album && <Ionicons name="checkmark" color={STORY_BRAND_COLOR} size={23} />}</Pressable>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityState={{selected:album?.id===item.id}} style={styles.albumRow} onPress={() => chooseAlbum(item)}><Ionicons name="albums-outline" size={25} color="#aaa" /><Text style={styles.albumLabel}>{item.title}</Text>{album?.id === item.id && <Ionicons name="checkmark" color={STORY_BRAND_COLOR} size={23} />}</Pressable>}
      ListFooterComponent={albumLoading ? <ActivityIndicator style={styles.loader} color="white" /> : albumError ? <Pressable onPress={() => void fetchAlbums()} style={styles.loader}><Text style={styles.bold}>Albümleri yeniden yükle</Text></Pressable> : null}
    /> : <FlatList ref={grid} data={page.items} numColumns={3} keyExtractor={item => item.id} extraData={order} initialNumToRender={18} maxToRenderPerBatch={12} windowSize={5} columnWrapperStyle={styles.row}
      getItemLayout={(_, index) => ({ length: cellHeight + 2, offset: (cellHeight + 2) * index, index })}
      onEndReached={() => { if (!page.error) void pager.current?.next(); }} onEndReachedThreshold={0.7}
      refreshing={page.loading && page.items.length > 0} onRefresh={() => void pager.current?.reset(albumRef.current)}
      renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`${item.kind === 'video' ? 'Video' : 'Fotoğraf'}${order.has(item.id) ? `, seçim ${order.get(item.id)}` : ''}`} accessibilityState={{ selected: order.has(item.id), disabled: !!preparing || (multiple || targetCell!==null) && item.kind === 'video' }} disabled={!!preparing || (multiple || targetCell!==null) && item.kind==='video'} onPress={() => select(item)} onLongPress={() => select(item, true)} delayLongPress={300} style={{ width: cellWidth, height: cellHeight, marginBottom: 2, backgroundColor: '#1d1d1d' }}>
        <Image source={{ uri: item.thumbnailUri }} style={[StyleSheet.absoluteFill, (multiple || targetCell!==null) && item.kind === 'video' && { opacity: .35 }]} contentFit="cover" recyclingKey={item.id} cachePolicy="memory" enforceEarlyResizing transition={0} />
        {order.has(item.id) && <View pointerEvents="none" style={styles.selectedBorder} />}
        {multiple && item.kind === 'photo' && <View style={[styles.number, order.has(item.id) && styles.numberSelected]}><Text style={styles.numberText}>{order.get(item.id) ?? ''}</Text></View>}
        {item.kind === 'video' && <View style={styles.duration}><Ionicons name="play" size={10} color="white" /><Text style={styles.durationText}>{formatDuration(item.durationMs)}</Text></View>}
      </Pressable>}
      ListEmptyComponent={!page.loading && !page.error ? <View style={styles.emptyGrid}><Ionicons name="images-outline" size={34} color="#999" /><Text style={styles.emptyTitle}>Henüz medya yok</Text>{access === 'limited' && <Pressable onPress={() => void manageAccess()}><Text style={styles.manage}>Fotoğraf seç</Text></Pressable>}</View> : null}
      ListFooterComponent={page.loading ? <ActivityIndicator style={styles.loader} color="white" /> : page.error ? <Pressable onPress={() => void pager.current?.next()} style={styles.loader}><Text style={styles.bold}>{page.error}</Text></Pressable> : null}
    />}
    {(selection.error || message) && <View style={styles.notice}><Text style={styles.noticeText}>{selection.error || message}</Text></View>}
    {multiple && allowed && !albumList && <View style={styles.footer}><Text style={styles.muted}>{selected.length} / 6</Text><Pressable accessibilityRole="button" disabled={!selected.length} onPress={() => void openEditor(selected)} style={[styles.primary, !selected.length && { opacity: .35 }]}><Text style={styles.bold}>{selected.length > 1 ? 'Kolaj oluştur' : 'Devam'}</Text><Ionicons name="arrow-forward" color="white" size={19} /></Pressable></View>}
    {preparing && <View style={styles.processing}><ActivityIndicator size="large" color="white" /><Text style={styles.bold}>Hazırlanıyor {preparing.current}/{preparing.total}</Text><Pressable onPress={() => { importJob.current?.abort(); importJob.current = null; setPreparing(null); }} style={styles.icon}><Text style={styles.muted}>İptal</Text></Pressable></View>}
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: STORY_UI.background }, header: { height: 62, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, albumTitle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }, title: { color: 'white', fontSize: 17, fontWeight: '600', flexShrink: 1 },
  context: {flexDirection:'row',gap:8,alignItems:'center',paddingHorizontal:18,paddingBottom:14},
  selectButton: { borderRadius: 20, backgroundColor: STORY_UI.control, height: STORY_UI.touchSize, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }, selectedButton: { backgroundColor: STORY_BRAND_COLOR }, selectLabel: { color: 'white', fontSize: 12, fontWeight: '600' }, row: { gap: 2 },
  number: { position: 'absolute', top: 8, right: 8, width: 25, height: 25, borderRadius: 13, borderWidth: 1.5, borderColor: 'white', backgroundColor: '#0005', alignItems: 'center', justifyContent: 'center' }, numberSelected: { backgroundColor: STORY_BRAND_COLOR, borderColor: 'white' }, numberText: { color: 'white', fontSize: 13, fontWeight: '700' }, selectedBorder: { ...StyleSheet.absoluteFill, borderWidth: 3, borderColor: STORY_BRAND_COLOR },
  duration: { position: 'absolute', bottom: 7, right: 7, backgroundColor: '#0006', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 2, flexDirection: 'row', alignItems: 'center', gap: 3 }, durationText: { color: 'white', fontSize: 11, fontWeight: '600' },
  limited: { paddingHorizontal: 18, paddingBottom: 14, flexDirection: 'row', justifyContent: 'space-between' }, muted: { color: '#aaa', fontSize: 13 }, manage: { color: '#e5a38e', fontSize: 13, fontWeight: '600' }, bold: { color: 'white', fontSize: 14, fontWeight: '600' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }, emptyGrid: { paddingVertical: 110, alignItems: 'center', gap: 16 }, emptyTitle: { color: '#ddd', fontSize: 15 }, primary: { backgroundColor: STORY_BRAND_COLOR, paddingHorizontal: 20, height: 44, borderRadius: 24, flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'center' },
  loader: { padding: 24, alignItems: 'center' }, albumRow: { minHeight: 64, marginHorizontal:12, marginVertical:3, borderRadius:16, backgroundColor:STORY_UI.control, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }, albumLabel: { flex: 1, color: 'white', fontSize: 16 }, footer: { height: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 }, notice: { padding: 14, backgroundColor: '#25201e' }, noticeText: { color: 'white', fontSize: 13, textAlign: 'center' }, processing: { ...StyleSheet.absoluteFill, backgroundColor: '#000d', alignItems: 'center', justifyContent: 'center', gap: 20 },
});
