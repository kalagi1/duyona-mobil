import { STORY_UI, STORY_BRAND_COLOR } from '../config';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useIsFocused, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import apiClient from '../../../app/src/lib/apiClient';
import { publishError, storyFeedKey } from '../publish/api';
import { mediaSource } from '../viewer/api';
import StoryVideo from '../viewer/StoryVideo';
import { useStoryFeed } from '../viewer/useStoryFeed';

type ArchivedStory = { id: number; created_at: string; media_type: 'image' | 'video'; has_cover: boolean };
type Page = { days: number[]; items: ArchivedStory[]; next_cursor: string | null };
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const dayLabel = (iso: string) => new Date(iso).toLocaleDateString('tr-TR');
const ignore = () => {};

function Button({ label, onPress, disabled = false, selected = false }: {
  label: string; onPress: () => void; disabled?: boolean; selected?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress}
    style={[styles.button, selected && styles.selected, disabled && { opacity: .45 }]}>
    <Text style={styles.text}>{label}</Text>
  </Pressable>;
}

function Preview({ item, owner, close }: { item: ArchivedStory; owner: number; close: () => void }) {
  const focused = useIsFocused();
  const query = useQuery({ queryKey: ['story-archive-media', owner, item.id], queryFn: () => mediaSource(item.id, 'media', 'archive'), gcTime: 0 });
  const [error, setError] = useState(false), [paused, setPaused] = useState(false);
  return <Modal onRequestClose={close}><SafeAreaView style={styles.root}>
    <Button label="Önizlemeyi kapat" onPress={close} />
    <View style={{ flex: 1 }}>
      {query.isPending && <ActivityIndicator color="white" />}
      {query.isError || error ? <Text style={styles.text}>Arşiv medyası açılamadı.</Text> : query.data &&
        (item.media_type === 'video' ? <StoryVideo source={query.data} paused={!focused || paused} muted={false}
          onReady={ignore} onProgress={ignore} onEnd={() => setPaused(true)} onError={() => setError(true)} /> :
          <Image source={query.data} cachePolicy="none" contentFit="contain" style={StyleSheet.absoluteFill} onError={() => setError(true)} />)}
    </View>
  </SafeAreaView></Modal>;
}

export default function ArchiveScreen() {
  const feed = useStoryFeed();
  return feed.enabled ? <Archive key={feed.ownerId} owner={feed.ownerId} /> : <SafeAreaView style={styles.root}>
    <Button label="Geri" onPress={() => router.canGoBack() ? router.back() : router.replace('/profile')} />
    <ActivityIndicator color="white" />
  </SafeAreaView>;
}

function Archive({ owner }: { owner: number }) {
  const client = useQueryClient();
  const [month, setMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  const [memories, setMemories] = useState(false), [day, setDay] = useState<number | null>(null);
  const [selection, setSelection] = useState<number[] | null>(null), [preview, setPreview] = useState<ArchivedStory | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const requestIds = useRef(new Map<number, string>());
  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
  const query = useInfiniteQuery({
    queryKey: ['story-archive', owner, memories ? 'memories' : monthKey],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const { data } = await apiClient.get<Page>('/stories/archive', {
        params: { timezone, ...(memories ? { memories: 1 } : { month: monthKey }), cursor: pageParam }, signal,
      });
      return data;
    },
    getNextPageParam: page => page.next_cursor ?? undefined,
  });
  const { refetch } = query;
  useFocusEffect(useCallback(() => { void refetch({ cancelRefetch: false }); }, [refetch]));
  const items = query.data?.pages.flatMap(page => page.items) ?? [];
  const markedDays = new Set(query.data?.pages[0]?.days ?? []);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const firstDay = (month.getDay() + 6) % 7;

  function moveMonth(offset: number) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));
    setDay(null); setSelection(null);
  }
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await action(); }
    catch (error) { Alert.alert('İşlem tamamlanamadı', publishError(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  function remove() {
    if (!selection?.length) return;
    Alert.alert('Hikâyeler silinsin mi?', `${selection.length} hikâye arşivden silinecek.`, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: () => void run(async () => {
        await apiClient.post('/stories/archive/delete', { ids: selection });
        await client.invalidateQueries({ queryKey: ['story-archive', owner] });
        setSelection(null);
      }) },
    ]);
  }
  function reshare(item: ArchivedStory) {
    Alert.alert('Yeniden paylaş', 'Hikâye mevcut paylaşım kitlesiyle 24 saat boyunca yayınlanacak.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Paylaş', onPress: () => void run(async () => {
        const id = requestIds.current.get(item.id) ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2).padEnd(12, '0')}`;
        requestIds.current.set(item.id, id);
        await apiClient.post(`/stories/archive/${item.id}/reshare`, { request_id: id });
        requestIds.current.delete(item.id);
        await client.invalidateQueries({ queryKey: storyFeedKey(owner) });
        Alert.alert('Hikâye paylaşıldı');
      }) },
    ]);
  }
  return <SafeAreaView style={styles.root}>
    <View style={styles.row}>
      <Button label="Geri" onPress={() => router.canGoBack() ? router.back() : router.replace('/profile')} />
      <Text accessibilityRole="header" style={[styles.text, styles.title]}>Hikâye arşivi</Text>
      <Button label={selection ? 'İptal' : 'Seç'} disabled={busy} onPress={() => setSelection(selection ? null : [])} />
    </View>
    <View style={styles.row}>
      <Button label="Takvim" selected={!memories} disabled={busy} onPress={() => { setMemories(false); setSelection(null); }} />
      <Button label="Geçmişte bugün" selected={memories} disabled={busy} onPress={() => { setMemories(true); setSelection(null); }} />
      {!!selection?.length && <Button label={`Sil (${selection.length})`} disabled={busy} onPress={remove} />}
    </View>
    {!memories && <>
      <View style={styles.row}>
        <Button label="Önceki ay" disabled={busy} onPress={() => moveMonth(-1)} />
        <Text style={styles.text}>{month.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })}</Text>
        <Button label="Sonraki ay" disabled={busy} onPress={() => moveMonth(1)} />
      </View>
      <View style={styles.calendar}>
        {['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pa'].map(label => <Text key={label} style={[styles.text, styles.cell]}>{label}</Text>)}
        {Array.from({ length: firstDay }, (_, index) => <View key={`blank-${index}`} style={styles.cell} />)}
        {Array.from({ length: days }, (_, index) => {
          const date = index + 1;
          return <Pressable key={date} accessibilityRole="button" accessibilityState={{ selected: day === date }}
            disabled={busy} onPress={() => setDay(day === date ? null : date)} style={[styles.cell, day === date && styles.selected]}>
            <Text style={[styles.text, markedDays.has(date) && { color: '#efa188', fontWeight: '700' }]}>{date}</Text>
          </Pressable>;
        })}
      </View>
    </>}
    {query.isPending && <ActivityIndicator color="white" />}
    {query.isError && <Button label="Arşiv yüklenemedi. Tekrar dene" onPress={() => void query.refetch()} />}
    <FlatList data={items.filter(item => memories || day === null || new Date(item.created_at).getDate() === day)}
      keyExtractor={item => String(item.id)} contentContainerStyle={{ gap: 6, padding: 8 }}
      ListEmptyComponent={query.isSuccess ? <Text style={styles.text}>Bu tarihte arşivlenmiş hikâye yok.</Text> : null}
      ListFooterComponent={query.hasNextPage ? <Button label="Daha fazla yükle" disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : null}
      renderItem={({ item }) => <View style={styles.row}>
        <Button label={`${dayLabel(item.created_at)} · ${item.media_type === 'video' ? 'Video' : 'Fotoğraf'}`} disabled={busy}
          selected={selection?.includes(item.id)} onPress={() => {
            if (selection === null) setPreview(item);
            else if (selection.includes(item.id)) setSelection(selection.filter(id => id !== item.id));
            else if (selection.length < 100) setSelection([...selection, item.id]);
          }} />
        {!selection && <Button label="Yeniden paylaş" disabled={busy} onPress={() => reshare(item)} />}
      </View>} />
    {busy && <ActivityIndicator color="white" />}
    {preview && <Preview item={preview} owner={owner} close={() => setPreview(null)} />}
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  root: { flex: 1, padding: 8, backgroundColor: STORY_UI.background },
  title: { fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  button: { minHeight:44,justifyContent:'center',backgroundColor: STORY_UI.control, padding: 9, borderWidth:1,borderColor:'transparent',borderRadius: 22, marginVertical: 3 },
  selected: { borderColor: STORY_BRAND_COLOR, backgroundColor: STORY_UI.control },
  text: { color: 'white', textAlign: 'center' },
  calendar: { flexDirection: 'row', flexWrap: 'wrap', marginVertical: 10 },
  cell: { width: '14.28%', minHeight:44,paddingVertical: 8, borderWidth:1,borderColor:'transparent',borderRadius: 22 },
});
