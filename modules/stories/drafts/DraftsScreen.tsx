import { STORY_UI, STORY_BRAND_COLOR } from '../config';
import Ionicons from '../ui/StoryIcon';
import { Image } from 'expo-image';
import { createVideoPlayer, type VideoThumbnail } from 'expo-video';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useProfileQuery } from '../../../app/src/hooks/useAppQueries';
import { listCaptureDrafts, removeCaptureDraft, type LocalDraft } from '../storage/captures';
import { Surface } from '../export/SnapshotRenderer';
import { mediaRect } from '../editor/geometry';
import type { Composition } from '../core/composition';

export function DraftsLink({ ownerId }: { ownerId: number }) {
  return <Pressable disabled={!Number.isSafeInteger(ownerId) || ownerId <= 0} accessibilityRole="button" accessibilityLabel="Story taslaklarını aç" onPress={() => router.push('/story/drafts')} style={s.link}><Ionicons name="layers-outline" color="white" size={18} /><Text style={s.linkText}>Taslaklar</Text></Pressable>;
}
function VideoFrame({ scene, width, height }: { scene: Composition; width: number; height: number }) {
  const [frame, setFrame] = useState<VideoThumbnail | null>(null);
  const bg = scene.background;
  const uri = bg.kind === 'single' ? bg.asset.uri : '';
  useEffect(() => {
    let alive = true, thumbnail: VideoThumbnail | undefined;
    const player = createVideoPlayer(null);
    const loaded = player.addListener('sourceLoad', () => {
      void player.generateThumbnailsAsync(0).then(frames => {
        thumbnail = frames[0]; if (alive) setFrame(thumbnail || null); else thumbnail?.release();
      }).catch(() => {});
    });
    void player.replaceAsync({ uri }).catch(() => {});
    return () => { alive = false; loaded.remove(); thumbnail?.release(); player.release(); };
  }, [uri]);
  if (!frame || bg.kind !== 'single') return null;
  const rect = mediaRect(bg.asset, width, height, bg.transform);
  return <Image source={frame} style={{ position: 'absolute', ...rect, transform: [{ rotate: `${bg.transform.rotation}rad` }] }} contentFit="fill" />;
}
function DraftPreview({ scene, width }: { scene: Composition; width: number }) {
  const height = width * 16 / 9, video = scene.background.kind === 'single' && scene.background.asset.kind === 'video';
  return <Surface preview width={width} height={height} videoFrame={video ? <VideoFrame scene={scene} width={width} height={height} /> : undefined} request={{ id: 0, composition: scene, part: { background: !video, drawing: true, layers: scene.layers.filter(layer => layer.kind !== 'stroke') }, resolve() {}, reject() {} }} />;
}
export default function DraftsScreen() {
  const profile = useProfileQuery(), ownerId = Number((profile.data as any)?.id);
  const insets = useSafeAreaInsets(), { width } = useWindowDimensions(), cell = (width - 4) / 3;
  const [data, setData] = useState<{ ownerId: number; items: LocalDraft[] } | null>(null);
  const [loading, setLoading] = useState(false), [error, setError] = useState('');
  const [selection, setSelection] = useState<string[] | null>(null), [deleting, setDeleting] = useState(false);
  const items = data?.ownerId === ownerId ? data.items : [];
  const refresh = useCallback(async (alive: () => boolean = () => true) => {
    if (!Number.isSafeInteger(ownerId) || ownerId <= 0) return;
    setLoading(true); setError('');
    try { const drafts = await listCaptureDrafts(ownerId); if (alive()) setData({ ownerId, items: drafts }); }
    catch { if (alive()) setError('Taslaklar okunamadı. Tekrar dene.'); }
    finally { if (alive()) setLoading(false); }
  }, [ownerId]);
  useFocusEffect(useCallback(() => { let alive = true; setSelection(null); void refresh(() => alive); return () => { alive = false; }; }, [refresh]));
  const select = (id: string) => setSelection(current => current?.includes(id) ? current.filter(value => value !== id) : [...(current || []), id]);
  function remove() {
    if (!selection?.length || deleting) return;
    const ids = [...selection], account = ownerId;
    Alert.alert('Taslaklar silinsin mi?', `${ids.length} taslak bu cihazdan silinecek.`, [
      { text: 'İptal', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => {
        setDeleting(true);
        void (async () => {
          const failures: string[] = [];
          for (const id of ids) try { await removeCaptureDraft(id, account); } catch (error) { failures.push(error instanceof Error ? error.message : 'Taslak silinemedi.'); }
          setSelection(null); await refresh(); if (failures.length) setError(failures[0]);
        })().finally(() => setDeleting(false));
      } },
    ]);
  }
  return <View style={[s.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
    <View style={s.header}><Pressable disabled={deleting} accessibilityRole="button" accessibilityLabel="Taslakları kapat" onPress={() => router.back()} style={s.icon}><Ionicons name="chevron-back" size={26} color="white" /></Pressable><Text style={s.title}>Taslaklar</Text><Pressable disabled={deleting || !items.length} accessibilityRole="button" onPress={() => setSelection(selection ? null : [])} style={s.icon}><Text style={s.linkText}>{selection ? 'İptal' : 'Seç'}</Text></Pressable></View>
    {!!error && <Pressable onPress={() => void refresh()}><Text style={s.error}>{error}</Text></Pressable>}
    <FlatList key={ownerId} data={items} numColumns={3} extraData={selection} keyExtractor={item => item.id} columnWrapperStyle={{ gap: 2 }} initialNumToRender={6} maxToRenderPerBatch={3} windowSize={3} refreshing={loading} onRefresh={() => void refresh()} renderItem={({ item }) => <Pressable disabled={deleting} accessibilityRole="button" accessibilityLabel={item.session?.cameraProcessing ? 'Kamera videosunu işlemeye devam et' : item.session ? 'Story taslağını aç' : 'Eksik medyalı taslak'} accessibilityState={{ selected: !!selection?.includes(item.id) }} onLongPress={() => select(item.id)} onPress={() => {
      if (selection) { select(item.id); return; }
      if (!item.session) { Alert.alert('Taslak açılamadı', item.error || 'Medya dosyası eksik.', [{ text: 'Tamam' }, { text: 'Seç', onPress: () => select(item.id) }]); return; }
      router.push({ pathname: '/story/editor', params: { sessionId: item.id } });
    }} style={{ width: cell, height: cell * 16 / 9, marginBottom: 2, overflow: 'hidden', backgroundColor: '#202020' }}>
      {item.session ? <DraftPreview scene={item.session.composition} width={cell} /> : <View style={s.center}><Ionicons name="image-outline" size={28} color="#777" /><Text style={s.caption}>Medya eksik</Text></View>}
      {item.session?.composition.background.kind === 'single' && item.session.composition.background.asset.kind === 'video' && <Ionicons name="play" color="white" size={15} style={{ position: 'absolute', left: 8, top: 8 }} />}
      {item.session?.cameraProcessing && <View style={{position:'absolute',bottom:6,left:4,right:4,backgroundColor:'#0009',padding:5,borderRadius:5}}><Text style={{color:'white',fontSize:10,textAlign:'center'}}>İşlemeye devam et</Text></View>}
      {selection && <View style={[s.check, selection.includes(item.id) && { backgroundColor: STORY_BRAND_COLOR, borderColor: '#B55239' }]}>{selection.includes(item.id) && <Ionicons name="checkmark" size={14} color="white" />}</View>}
    </Pressable>} ListEmptyComponent={<View style={s.empty}>{loading || profile.isPending ? <ActivityIndicator color="white" /> : <><Ionicons name="layers-outline" color="#888" size={35} /><Text style={s.title}>Henüz taslak yok</Text><Text style={s.caption}>Düzenlediğin hikâyeler burada saklanır.</Text></>}</View>} />
    {selection && <Pressable accessibilityRole="button" disabled={!selection.length || deleting} onPress={remove} style={[s.delete, !selection.length && { opacity: .4 }]}>{deleting ? <ActivityIndicator color="white" /> : <Text style={s.linkText}>Seçilenleri sil ({selection.length})</Text>}</Pressable>}
  </View>;
}
const s = StyleSheet.create({ root: { flex: 1, backgroundColor: STORY_UI.background }, header: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 }, icon: { minWidth: 44, height: 44, justifyContent: 'center', alignItems: 'center' }, title: { color: 'white', fontSize: 17, fontWeight: '600' }, link: { flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', padding: 10 }, linkText: { color: 'white', fontSize: 14, fontWeight: '600' }, caption: { color: '#999', fontSize: 12, textAlign: 'center' }, empty: { paddingTop: 100, alignItems: 'center', gap: 12 }, error: { color: '#efb19e', textAlign: 'center', padding: 12 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 7 }, check: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#fff', backgroundColor: '#0005', alignItems: 'center', justifyContent: 'center' }, delete: { margin: 12, padding: 14, borderRadius: 25, backgroundColor: STORY_BRAND_COLOR, alignItems: 'center' } });
