import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ActivityIndicator, FlatList, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getChainPage } from './chainsApi';
import { STICKER_STUDIO as S } from '../editor/stickerStudio';
import { storyHaptic } from '../feedback/haptics';
import StoryIcon from '../ui/StoryIcon';
import { STORY_SHEET, STORY_UI } from '../config';

export default function ChainSheet({ storyId, ownerId, onClose }: { storyId: number; ownerId: number; onClose: () => void }) {
  const insets = useSafeAreaInsets(), [visible, setVisible] = useState(true);
  const closing = useRef(false), finished = useRef(false), pending = useRef<(() => void) | null>(null);
  const query = useInfiniteQuery({
    queryKey: ['story-chain', ownerId, storyId],
    queryFn: ({ pageParam, signal }) => getChainPage(storyId, signal, pageParam),
    initialPageParam: 0, getNextPageParam: page => page.next_cursor ?? undefined, gcTime: 0, retry: false,
  });
  function finish() { if (finished.current) return; finished.current = true; const action = pending.current; pending.current = null; onClose(); action?.(); }
  function dismiss(action?: () => void) { if (closing.current) return; closing.current = true; pending.current = action ?? null; storyHaptic(); setVisible(false); if (Platform.OS !== 'ios') finish(); }
  const accessDenied = [401,403,404,410].includes((query.error as any)?.response?.status);
  const data = accessDenied || query.isError && !query.isFetchNextPageError ? undefined : query.data?.pages[0];
  const participants = data ? (query.data?.pages.flatMap(page => page.participants) ?? []).filter((row, i, rows) => rows.findIndex(other => other.story_id === row.story_id) === i) : [];
  const validating = query.isFetching && !query.isFetchingNextPage;
  return <Modal visible={visible} transparent animationType="slide" onDismiss={() => { if (Platform.OS === 'ios') finish(); }} onRequestClose={() => dismiss()}>
    <View style={s.backdrop}>
      <Pressable accessibilityRole="button" accessibilityLabel="Zinciri kapat" style={{ flex: 1 }} onPress={() => dismiss()} />
      <View accessibilityViewIsModal style={[s.sheet, { paddingBottom: Math.max(18, insets.bottom) }]}>
        <View style={s.grab} />
        <View style={s.header}><View style={{ flex: 1, gap: 3 }}><Text style={s.eyebrow}>BİRLİKTE BİR HİKÂYE</Text><Text style={s.title}>Sen de ekle</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Zinciri kapat" style={s.close} onPress={() => dismiss()}><StoryIcon name="close" size={21} color={S.ink} /></Pressable></View>
        {data && <>
          <View style={s.promptCard}><View style={s.promptIcon}><StoryIcon name="add" size={18} color="#DFEEE4" /></View><Text style={s.prompt}>{data.prompt}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Galeriden hikâye ekle" accessibilityState={{ disabled: !data.can_join || validating }} disabled={!data.can_join || validating} onPress={() => dismiss(() => router.push({ pathname: '/story/gallery', params: { chainStoryId: String(storyId) } }))} style={[s.join, (!data.can_join || validating) && s.disabled]}><StoryIcon name={data.can_join ? 'add' : 'checkmark'} size={18} color={STORY_UI.selectedText} /><Text style={s.joinText}>{data.can_join ? 'Kendi hikâyeni ekle' : data.join_status === 'owner' ? 'Bu zinciri sen başlattın' : data.join_status === 'joined' ? 'Bu zincire katıldın' : 'Şu anda katılım kapalı'}</Text></Pressable>
          <View style={s.listHeading}><Text style={s.eyebrow}>BU HİKÂYEYE KATILANLAR</Text><Text style={s.hint}>{participants.length}{query.hasNextPage ? '+' : ''} görünür hikâye</Text></View>
          <Text style={s.hint}>Yalnızca görüntüleme iznin olan hikâyeler listelenir.</Text>
        </>}
        <FlatList style={{ flexShrink: 1 }} data={participants} keyExtractor={person => String(person.story_id)} renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}, zincir hikâyesini aç`} onPress={() => dismiss(() => router.push({ pathname: '/story/viewer', params: { userId: String(item.user_id), storyId: String(item.story_id), scope: 'profile' } }))} style={s.person}><View style={s.avatar}><Text style={s.initial}>{(item.name || '?').slice(0, 1).toLocaleUpperCase('tr-TR')}</Text></View><View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={s.name}>{item.name}</Text><Text style={s.hint}>Hikâyeyi gör</Text></View><StoryIcon name="chevron-forward" size={19} color={S.muted} /></Pressable>} ListEmptyComponent={data && !query.isFetching && !query.isError ? <Text style={s.empty}>Görüntüleyebileceğin bir katılım henüz yok.</Text> : null} ListFooterComponent={data && query.hasNextPage ? <Pressable accessibilityRole="button" accessibilityLabel="Daha fazla zincir katılımcısı yükle" disabled={query.isFetchingNextPage} onPress={() => { if (!query.isFetchingNextPage) void query.fetchNextPage(); }} style={s.retry}><Text style={s.accent}>Daha fazla hikâye</Text></Pressable> : null} />
        {query.isFetching && <ActivityIndicator color={S.accent} />}
        {query.isError && <View style={s.error}><Text accessibilityLiveRegion="polite" style={s.hint}>{query.isFetchNextPageError ? 'Diğer hikâyeler yüklenemedi.' : 'Zincir açılamadı. Süresi dolmuş veya görüntüleme iznin değişmiş olabilir.'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Zinciri tekrar yükle" onPress={() => { if (query.isFetchNextPageError) void query.fetchNextPage(); else void query.refetch(); }} style={s.retry}><Text style={s.accent}>Tekrar dene</Text></Pressable></View>}
      </View>
    </View>
  </Modal>;
}
const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008', alignItems: 'stretch' }, sheet: { ...STORY_SHEET, maxHeight: '80%', paddingHorizontal: 20, paddingTop: 12, gap: 12 }, grab: { width: 34, height: 4, borderRadius: 3, backgroundColor: '#FFFFFF30', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 2 }, eyebrow: { color: S.muted, fontSize: 10, fontWeight: '600', letterSpacing: .7 }, title: { color: S.ink, fontSize: 16, lineHeight: 21, fontWeight: '600' }, close: { width: STORY_UI.touchSize, height: STORY_UI.touchSize, borderRadius: STORY_UI.cardRadius, backgroundColor: S.card, alignItems: 'center', justifyContent: 'center' },
  promptCard: { backgroundColor: '#263B32', borderRadius: STORY_UI.cardRadius, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 11 }, promptIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#FFFFFF10', alignItems: 'center', justifyContent: 'center' }, prompt: { flex: 1, color: '#DFEEE4', fontSize: 15, fontWeight: '500', lineHeight: 21 }, join: { flexDirection: 'row', minHeight: 48, paddingHorizontal: 12, borderRadius: STORY_UI.cardRadius, backgroundColor: S.ink, alignItems: 'center', justifyContent: 'center', gap: 7 }, joinText: { color: STORY_UI.selectedText, fontWeight: '600', fontSize: 13, lineHeight: 18, flexShrink: 1 }, disabled: { opacity: .45 }, listHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 4 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, borderBottomWidth: 1, borderColor: S.border }, avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F0B59F18', alignItems: 'center', justifyContent: 'center' }, initial: { color: S.accent, fontSize: 14, fontWeight: '600' }, name: { color: S.ink, fontWeight: '500', fontSize: 13, lineHeight: 18 }, hint: { color: S.muted, fontSize: 11, lineHeight: 16 }, empty: { color: S.muted, paddingVertical: 20, textAlign: 'center', fontSize: 12, lineHeight: 18 }, retry: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, accent: { color: S.accent, fontSize: 12, fontWeight: '600' }, error: { padding: 12, backgroundColor: S.card, borderRadius: STORY_UI.cardRadius, gap: 6 },
});
