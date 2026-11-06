import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { useFocusEffect } from '../../../app/src/lib/safeNavigation';
import { ActivityIndicator, AppState, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useProfileQuery } from '../../../app/src/hooks/useAppQueries';
import { needsVideoExport, type Composition } from '../core/composition';
import type { SnapshotControl } from '../export/SnapshotRenderer';
import type { Audience } from './contracts';
import { getCapabilities, publicationIO, publishError, storyFeedKey } from './api';
import { getJob } from './storage';
import { publishJob, type PublishProgress } from './publisher';

type State = { phase: 'working'; progress: PublishProgress } | { phase: 'error'; message: string } | { phase: 'published' } | null;
export function useStoryPublication(renderer: React.RefObject<SnapshotControl | null>) {
  const profile = useProfileQuery(), ownerId = Number((profile.data as any)?.id), client = useQueryClient();
  const available = Platform.OS === 'ios' && Number.isSafeInteger(ownerId) && ownerId > 0;
  const caps = useQuery({ queryKey: ['stories-v1', 'capabilities', ownerId], queryFn: ({ signal }) => getCapabilities(signal), enabled: available, retry: false, staleTime: 0 });
  const { refetch } = caps;
  useFocusEffect(useCallback(() => { if (available) void refetch(); }, [available, refetch]));
  const [state, setState] = useState<State>(null);
  const active = useRef<AbortController | null>(null), mounted = useRef(true);
  const last = useRef<{ ownerId: number; composition: Composition; audience: Audience; persist?: () => Promise<void> } | null>(null);
  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener('change', value => { if (value !== 'active') active.current?.abort(); });
    return () => { mounted.current = false; active.current?.abort(); sub.remove(); };
  }, []);
  useEffect(() => { active.current?.abort(); }, [ownerId]);
  async function start(composition: Composition, audience: Audience, persist?: () => Promise<void>, retryOwner = ownerId) {
    if (active.current) return;
    if (!available || retryOwner !== ownerId) { setState({ phase: 'error', message: 'Paylaşım hesabı değişti veya bu platform desteklenmiyor.' }); return; }
    last.current = { ownerId, composition, audience, persist };
    const abort = new AbortController(); active.current = abort;
    setState({ phase: 'working', progress: { stage: 'confirming', fraction: 0 } });
    try {
      if (persist) await persist();
      const job = await getJob(ownerId, composition, audience);
      await publishJob(job, publicationIO(renderer, abort.signal), abort.signal, progress => { if (mounted.current) setState({ phase: 'working', progress }); });
      // Receipt is authoritative. A list refresh failing must never retry the POST.
      void client.invalidateQueries({ queryKey: storyFeedKey(ownerId) }).catch(() => {});
      if (mounted.current) setState({ phase: 'published' });
    } catch (error) {
      if (mounted.current) setState({ phase: 'error', message: abort.signal.aborted ? 'İşlem durduruldu. Sunucuya ulaşmış olabilir; yeniden denemede önce mevcut yayın kontrol edilecek.' : publishError(error) });
    } finally { active.current = null; }
  }
  return { state, caps, ownerId, available, accountError: profile.isError, refreshAccount: () => { void profile.refetch(); }, start, busy: state?.phase === 'working', dismiss: () => setState(null), cancel: () => active.current?.abort(), retry: () => { const request = last.current; if (request) void start(request.composition, request.audience, request.persist, request.ownerId); } };
}
type Publication = ReturnType<typeof useStoryPublication>;
export default function ShareControls({ publication: p, composition, disabled, onShare }: { publication: Publication; composition: Composition; disabled: boolean; onShare: (audience: Audience) => void }) {
  const capabilities = p.caps.data;
  const ready = p.available && !!capabilities && capabilities.ownerId === p.ownerId && !p.caps.isError;
  const videoUnsupported = ready && needsVideoExport(composition) && !capabilities.video;
  const message = Platform.OS !== 'ios' ? 'Bu cihazda paylaşım henüz desteklenmiyor.' : !p.available ? p.accountError ? 'Hesabın yüklenemedi. Bağlantını kontrol edip tekrar dene.' : 'Paylaşım için hesabın yükleniyor…' : p.caps.isPending ? 'Paylaşım kontrol ediliyor…' : p.caps.isError ? publishError(p.caps.error) : videoUnsupported ? 'Sunucuda video paylaşımı henüz hazır değil.' : capabilities?.publicLabel === 'Takipçiler' ? 'Hikâyen yalnız takipçilerinle paylaşılır' : '';
  return <View style={styles.area}>
    {!!message && <Text style={styles.hint}>{message}</Text>}
    {!p.available && p.accountError && Platform.OS === 'ios' && <Pressable accessibilityRole="button" onPress={p.refreshAccount}><Text style={styles.retry}>Hesabı tekrar yükle</Text></Pressable>}
    {(p.caps.isError || videoUnsupported) && <Pressable accessibilityRole="button" onPress={() => void p.caps.refetch()}><Text style={styles.retry}>Tekrar kontrol et</Text></Pressable>}
    <View style={styles.row}>{(['public', 'close_friends'] as const).map(audience => {
      const inactive = disabled || !ready || videoUnsupported || !capabilities?.audiences.includes(audience) || (audience === 'close_friends' && !capabilities.closeFriendsCount);
      return <Pressable key={audience} accessibilityRole="button" accessibilityState={{ disabled: !!inactive }} disabled={!!inactive} onPress={() => onShare(audience)} style={[styles.share, inactive && styles.disabled]}>
        <View style={[styles.avatar, { backgroundColor: audience === 'public' ? '#B55239' : '#357a53' }]}><Ionicons name={audience === 'public' ? 'add' : 'star'} size={19} color="white" /></View>
        <Text style={styles.text}>{audience === 'public' ? 'Hikâyen' : 'Yakın Arkadaşlar'}</Text>
      </Pressable>;
    })}</View>
    {ready && capabilities.closeFriendsCount === 0 && <Pressable disabled={disabled} accessibilityRole="button" onPress={() => router.push('/profile/close-friends')}><Text style={styles.hint}>Yakın arkadaş listen boş · Listeyi düzenle</Text></Pressable>}
  </View>;
}
export function PublicationStatus({ publication: p, onDone }: { publication: Publication; onDone: () => void }) {
  const state = p.state; if (!state) return null;
  const working = state.phase === 'working';
  const title = state.phase === 'published' ? 'Hikâyen paylaşıldı' : state.phase === 'error' ? 'Paylaşım tamamlanamadı' : state.progress.stage === 'rendering' ? 'Medya hazırlanıyor' : state.progress.stage === 'uploading' ? 'Yükleniyor' : 'Yayın kontrol ediliyor';
  return <Modal transparent animationType="fade" onRequestClose={() => { if (working) p.cancel(); else p.dismiss(); }}><View style={styles.backdrop}>
    {working && <ActivityIndicator color="#B55239" size="large" />}<Text style={styles.title}>{title}</Text>
    {working && state.progress.stage !== 'confirming' && <Text style={styles.text}>%{Math.round(state.progress.fraction * 100)}</Text>}
    {state.phase === 'error' && <><Text style={styles.message}>{state.message}</Text><Pressable style={styles.action} onPress={p.retry}><Text style={styles.text}>Yeniden dene</Text></Pressable></>}
    {state.phase === 'published' && <Text style={styles.message}>Seçtiğin kitleyle paylaşıldı. Yayın tarihinden itibaren 24 saat geçerlidir.</Text>}
    <Pressable style={styles.action} onPress={working ? p.cancel : state.phase === 'published' ? onDone : p.dismiss}><Text style={styles.text}>{working ? 'Durdur' : state.phase === 'published' ? 'Ana sayfaya dön' : 'Editöre dön'}</Text></Pressable>
  </View></Modal>;
}
const styles = StyleSheet.create({ area: { paddingHorizontal: 14 }, row: { flexDirection: 'row', gap: 9 }, share: { flex: 1, height: 48, borderRadius: 28, backgroundColor: '#ffffff25', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, avatar: { width: 29, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, text: { color: 'white', fontSize: 13, fontWeight: '600' }, hint: { color: '#aaa', fontSize: 10, textAlign: 'center', marginVertical: 4 }, retry: { color: '#efb19e', textAlign: 'center', fontSize: 12, marginBottom: 8 }, disabled: { opacity: .4 }, backdrop: { flex: 1, backgroundColor: '#000e', alignItems: 'center', justifyContent: 'center', padding: 32, gap: 22 }, title: { color: 'white', fontSize: 19, fontWeight: '600' }, message: { color: '#ddd', textAlign: 'center', lineHeight: 21 }, action: { padding: 16, minWidth: 130, alignItems: 'center' } });
