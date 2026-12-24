import { STORY_UI, STORY_BRAND_COLOR } from '../config';
import Ionicons from '../ui/StoryIcon';
import { storyHaptic } from '../feedback/haptics';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { useFocusEffect } from '../../../app/src/lib/safeNavigation';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useProfileQuery } from '../../../app/src/hooks/useAppQueries';
import { androidBlocker, needsVideoExport, type Composition } from '../core/composition';
import { videoExportAvailable } from '../export/native';
import type { Audience } from './contracts';
import { getCapabilities, publishError } from './api';
import { getJob } from './storage';
import { usePublicationQueue } from './PublicationProvider';
import { retryable } from './retry';
import { hasInteractiveStickers, hasTextMentions } from '../viewer/interactions';

type State = { phase: 'working' } | { phase: 'error'; message: string } | null;
export function useStoryPublication() {
  const profile = useProfileQuery(), ownerId = Number((profile.data as any)?.id);
  const { queue } = usePublicationQueue();
  const available = (Platform.OS === 'ios' || Platform.OS === 'android') && Number.isSafeInteger(ownerId) && ownerId > 0;
  const caps = useQuery({ queryKey: ['stories-v1', 'capabilities', ownerId], queryFn: ({ signal }) => getCapabilities(signal), enabled: available, retry: false, staleTime: 0 });
  const { refetch } = caps;
  useFocusEffect(useCallback(() => { if (available) void refetch(); }, [available, refetch]));
  const [state, setState] = useState<State>(null);
  const active = useRef(false), mounted = useRef(true);
  const last = useRef<{ ownerId: number; composition: Composition; audience: Audience; size: { width: number; height: number }; persist?: () => Promise<void> } | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function start(composition: Composition, audience: Audience, size: { width: number; height: number }, persist?: () => Promise<void>, retryOwner = ownerId) {
    if (active.current) return;
    if (!available || retryOwner !== ownerId) { setState({ phase: 'error', message: 'Paylaşım hesabı değişti veya bu platform desteklenmiyor.' }); return; }
    last.current = { ownerId, composition, audience, size, persist };
    active.current = true; setState({ phase: 'working' });
    try {
      if (persist) await persist();
      const job = await getJob(ownerId, composition, audience);
      await queue.enqueue(job, size);
      // Hand off only after the scene and queue intent are durable. Export and
      // upload use the root renderer and no longer depend on this screen.
      if (mounted.current) { storyHaptic('success'); setState(null); router.replace('/home'); }
    } catch (error) {
      if (mounted.current) { storyHaptic('error'); setState({ phase: 'error', message: publishError(error) }); }
    } finally { active.current = false; }
  }
  return { state, caps, ownerId, available, accountError: profile.isError, refreshAccount: () => { void profile.refetch(); }, start, busy: state?.phase === 'working', dismiss: () => setState(null), retry: () => { const request = last.current; if (request) void start(request.composition, request.audience, request.size, request.persist, request.ownerId); } };
}
type Publication = ReturnType<typeof useStoryPublication>;
export default function ShareControls({ publication: p, composition, disabled, onShare }: { publication: Publication; composition: Composition; disabled: boolean; onShare: (audience: Audience) => void }) {
  const capabilities = p.caps.data;
  const canQueueWithCachedCapabilities = p.caps.isError && retryable(p.caps.error);
  const ready = p.available && !!capabilities && capabilities.ownerId === p.ownerId && (!p.caps.isError || canQueueWithCachedCapabilities);
  const interactionsUnsupported = ready && (hasInteractiveStickers(composition) && !capabilities.interactions || hasTextMentions(composition) && !capabilities.textMentions);
  const sourceUnsupported = ready && !!composition.reshareSource && !capabilities.resharing;
  const videoUnsupported = ready && needsVideoExport(composition) && !capabilities.video;
  const blocker = Platform.OS === 'android' ? androidBlocker(composition, videoExportAvailable()) : '';
  const message = Platform.OS !== 'ios' && Platform.OS !== 'android' ? 'Bu cihazda paylaşım henüz desteklenmiyor.' : blocker ? blocker : !p.available ? p.accountError ? 'Hesabın yüklenemedi. Bağlantını kontrol edip tekrar dene.' : 'Paylaşım için hesabın yükleniyor…' : p.caps.isPending ? 'Paylaşım kontrol ediliyor…' : canQueueWithCachedCapabilities && ready ? 'Paylaşım sıraya alınacak ve bağlantı geldiğinde yeniden doğrulanacak.' : p.caps.isError ? publishError(p.caps.error) : interactionsUnsupported ? 'Etiketli hikâye paylaşımı şu anda kullanılamıyor.' : sourceUnsupported ? 'Sunucuda kaynak paylaşımı henüz hazır değil.' : videoUnsupported ? 'Sunucuda video paylaşımı henüz hazır değil.' : capabilities?.publicLabel === 'Takipçiler' ? 'Hikâyen yalnız takipçilerinle paylaşılır' : '';
  return <View style={styles.area}>
    <View style={{ position: 'absolute', bottom: '100%', left: 14, right: 14, backgroundColor: '#0009', borderRadius: 8 }}>
    {p.state?.phase === 'error' && <Pressable accessibilityRole="button" accessibilityLabel={`${p.state.message} Tekrar dene`} onPress={p.retry}><Text style={styles.retry}>{p.state.message} · Tekrar dene</Text></Pressable>}
    {!!message && <Text style={styles.hint}>{message}</Text>}
    {!p.available && p.accountError && <Pressable accessibilityRole="button" onPress={p.refreshAccount}><Text style={styles.retry}>Hesabı tekrar yükle</Text></Pressable>}
    {(p.caps.isError || videoUnsupported) && <Pressable accessibilityRole="button" onPress={() => void p.caps.refetch()}><Text style={styles.retry}>Tekrar kontrol et</Text></Pressable>}
    {ready && capabilities.closeFriendsCount === 0 && <Pressable disabled={disabled} accessibilityRole="button" onPress={() => router.push('/profile/close-friends')}><Text style={styles.hint}>Yakın arkadaş listen boş · Listeyi düzenle</Text></Pressable>}
    </View>
    <View style={styles.row}>{(['public', 'close_friends'] as const).map(audience => {
      const inactive = disabled || !ready || !!blocker || sourceUnsupported || videoUnsupported || interactionsUnsupported || !capabilities?.audiences.includes(audience) || (audience === 'close_friends' && !capabilities.closeFriendsCount);
      return <Pressable key={audience} accessibilityRole="button" accessibilityLabel={audience==='public'?'Hikayende paylaş':'Yakın arkadaşlarınla paylaş'} accessibilityState={{ disabled: !!inactive, busy:p.busy }} disabled={!!inactive} onPress={() => onShare(audience)} style={[styles.share, inactive && styles.disabled]}>
        <View style={[styles.avatar, { backgroundColor: audience === 'public' ? STORY_BRAND_COLOR : '#357a53' }]}><Ionicons name={audience === 'public' ? 'add' : 'star'} size={19} color="white" /></View>
        {p.busy ? <ActivityIndicator color="white" size="small" /> : <Text style={styles.text}>{audience === 'public' ? 'Hikâyen' : 'Yakın Arkadaşlar'}</Text>}
      </Pressable>;
    })}</View>
  </View>;
}
const styles = StyleSheet.create({ area: { paddingHorizontal: 14 }, row: { flexDirection: 'row', gap: 9 }, share: { flex: 1, height: 48, borderRadius: 24, borderWidth:1,borderColor:STORY_UI.border, backgroundColor: STORY_UI.control, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, avatar: { width: 29, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, text: { color: 'white', fontSize: 13, fontWeight: '600' }, hint: { color: '#aaa', fontSize: 10, textAlign: 'center', marginVertical: 4 }, retry: { color: '#efb19e', textAlign: 'center', fontSize: 12, marginBottom: 8 }, disabled: { opacity: .4 } });
