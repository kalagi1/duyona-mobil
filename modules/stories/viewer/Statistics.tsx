import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORY_SHEET, STORY_UI } from '../config';
import StoryUserAvatar from '../ui/StoryUserAvatar';
import StoryIcon from '../ui/StoryIcon';
import { storyHaptic } from '../feedback/haptics';
import { router } from 'expo-router';
import apiClient from '../../../app/src/lib/apiClient';

const DETAILS = [['dm_replies', 'DM yanıtı'], ['widget_responses', 'Çıkartma yanıtı'], ['mention_taps', 'Etiket'], ['link_taps', 'Bağlantı'], ['sticker_taps', 'Çıkartma dokunuşu'], ['forward', 'İleri'], ['back', 'Geri'], ['exits', 'Çıkış']] as const;
export default function Statistics({ storyId, open, onClose }: { storyId: number; open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState<Record<string, any> | null>(null), [rows, setRows] = useState<any[]>([]), [cursor, setCursor] = useState<number | null>(null);
  const [q, setQ] = useState(''), [error, setError] = useState(''), [summaryError, setSummaryError] = useState(''), [busy, setBusy] = useState(true);
  const [details, setDetails] = useState(false), [searching, setSearching] = useState(false), [attempt, setAttempt] = useState(0);
  const listVersion = useRef(0), pageLock = useRef(false), pageRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!open) return;
    let alive = true; const controller = new AbortController();
    const timer = setTimeout(() => {
      setSummary(null); setSummaryError('');
      apiClient.get(`/stories/${storyId}/statistics`, { signal: controller.signal, timeout: 15000 }).then(({ data }) => { if (alive) setSummary(data); }).catch(() => { if (alive) setSummaryError('Özet yüklenemedi.'); });
    }, 0);
    return () => { alive = false; clearTimeout(timer); controller.abort(); };
  }, [storyId, open, attempt]);
  useEffect(() => {
    if (!open) return;
    let alive = true; const controller = new AbortController(); const version = ++listVersion.current; pageLock.current = false;
    const timer = setTimeout(() => {
      setRows([]); setCursor(null); setError(''); setBusy(true);
      apiClient.get(`/stories/${storyId}/statistics/viewers`, { params: { q }, signal: controller.signal, timeout: 15000 }).then(({ data }) => { if (alive) { setRows(data.data); setCursor(data.next_cursor); } }).catch(() => { if (alive) setError('Görüntüleyenler yüklenemedi.'); }).finally(() => { if (alive) setBusy(false); });
    }, 200);
    return () => { alive = false; listVersion.current = version + 1; clearTimeout(timer); controller.abort(); pageRequest.current?.abort(); };
  }, [storyId, open, q, attempt]);
  async function more() {
    if (pageLock.current || busy || !cursor) return;
    pageLock.current = true; const version = listVersion.current; const controller = new AbortController(); pageRequest.current = controller; setBusy(true); setError('');
    try {
      const { data } = await apiClient.get(`/stories/${storyId}/statistics/viewers`, { params: { q, cursor }, signal: controller.signal, timeout: 15000 });
      if (version === listVersion.current && !controller.signal.aborted) { setRows(old => [...old, ...data.data].filter((row, i, all) => all.findIndex(other => other.id === row.id) === i)); setCursor(data.next_cursor); }
    } catch { if (version === listVersion.current && !controller.signal.aborted) setError('Diğer görüntüleyenler yüklenemedi.'); }
    finally { if (version === listVersion.current) { pageLock.current = false; setBusy(false); } }
  }
  const metrics = [
    { label: 'Görüntüleme', value: summary?.views },
    { label: 'Beğeni', value: summary?.likes },
    { label: 'Yanıt', value: summary && Number.isFinite(summary.dm_replies) && Number.isFinite(summary.widget_responses) ? summary.dm_replies + summary.widget_responses : undefined },
  ];
  return <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.backdrop}>
      <Pressable accessibilityRole="button" accessibilityLabel="İstatistikleri kapat" onPress={onClose} style={{ flex: 1 }} />
      <View accessibilityViewIsModal style={[s.sheet, { paddingBottom: Math.max(16, insets.bottom) }]}>
        <View style={s.grab} />
        <View style={s.header}><View style={{ flex: 1, gap: 3 }}><Text style={s.title}>İstatistikler</Text><Text style={s.hint}>{summary ? `${summary.unique_viewers} kişiye ulaştı` : 'Hikâyenin hareketleri'}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="İstatistikleri kapat" onPress={onClose} style={s.icon}><StoryIcon name="close" size={20} color="white" /></Pressable></View>
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
          <View style={s.metrics}>{metrics.map(metric => <View key={metric.label} accessibilityLabel={`${metric.label}: ${metric.value ?? 'Yükleniyor'}`} style={s.metric}><Text style={s.value}>{metric.value ?? '—'}</Text><Text style={s.metricLabel}>{metric.label}</Text></View>)}</View>
          <View style={s.detailHeader}><Text style={s.hint}>Etkileşim {summary?.engagement_rate != null ? `%${(summary.engagement_rate * 100).toFixed(1)}` : '—'}</Text><Pressable accessibilityRole="button" accessibilityLabel="İstatistik ayrıntılarını göster" accessibilityState={{ expanded: details }} onPress={() => { storyHaptic(); setDetails(value => !value); }} style={s.detailButton}><Text style={s.secondary}>{details ? 'Daha az' : 'Detaylar'}</Text><StoryIcon name={details ? 'chevron-up' : 'chevron-down'} size={14} color={STORY_UI.muted} /></Pressable></View>
          {details && <View style={s.details}><View style={s.detailGrid}>{DETAILS.map(([key, label]) => <View key={key} style={s.detailCell}><Text style={[s.hint, { flex: 1 }]}>{label}</Text><Text style={s.detailValue}>{summary?.[key] ?? '—'}</Text></View>)}</View><Text style={s.note}>Eski hikâyelerin tekrar izleme ve gezinme ölçümleri geriye dönük hesaplanmaz.</Text></View>}
          <View style={s.listHeader}><Text style={s.listTitle}>Görüntüleyenler</Text><Pressable accessibilityRole="button" accessibilityLabel={searching ? 'Görüntüleyen aramasını kapat' : 'Görüntüleyenlerde aramayı aç'} accessibilityState={{ expanded: searching }} onPress={() => { storyHaptic(); if (searching) { Keyboard.dismiss(); setQ(''); } setSearching(value => !value); }} style={s.icon}><StoryIcon name={searching ? 'close' : 'search'} size={18} color={STORY_UI.muted} /></Pressable></View>
          {searching && <TextInput autoFocus accessibilityLabel="Görüntüleyenlerde ara" value={q} onChangeText={setQ} maxLength={80} keyboardAppearance="dark" placeholder="İsim veya kullanıcı adı" placeholderTextColor={STORY_UI.muted} style={s.search} />}
          <View>{rows.map(row => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={`${row.user?.username || row.user?.name || 'Kullanıcı'} profilini aç`} disabled={!row.user?.id} onPress={() => { onClose(); router.push({ pathname: '/appointment/detail', params: { id: String(row.user.id) } }); }} style={s.person}><StoryUserAvatar user={row.user} size={32} /><Text numberOfLines={1} style={s.name}>{row.user?.username || row.user?.name || 'Silinmiş hesap'}</Text>{row.liked && <StoryIcon name="heart" size={16} color="#B55239" />}</Pressable>)}</View>
          {cursor && !error ? <Pressable accessibilityRole="button" accessibilityLabel="Daha fazla görüntüleyen yükle" disabled={busy} onPress={() => void more()} style={s.more}><Text style={s.secondary}>Daha fazla</Text><StoryIcon name="chevron-down" size={14} color={STORY_UI.muted} /></Pressable> : null}
          {busy && <ActivityIndicator size="small" color="#B55239" />}
          {!busy && !error && !rows.length && <Text style={s.empty}>{q.trim() ? 'Bu aramada kimse bulunamadı.' : 'İlk görüntüleyenler burada görünecek.'}</Text>}
          {!!(error || summaryError) && <Pressable accessibilityRole="button" accessibilityLabel="İstatistikleri yeniden yükle" onPress={() => { if (error && cursor) void more(); else setAttempt(value => value + 1); }} style={s.error}><Text style={s.hint}>{error || summaryError}</Text><Text style={s.secondary}>Tekrar dene</Text></Pressable>}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }, sheet: { ...STORY_SHEET, maxHeight: '68%', paddingHorizontal: 20, paddingTop: 12, gap: 10 }, grab: { width: 34, height: 4, borderRadius: 3, backgroundColor: STORY_UI.border, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 }, title: { color: 'white', fontSize: 16, lineHeight: 21, fontWeight: '600' }, hint: { color: STORY_UI.muted, fontSize: 11, lineHeight: 16 }, icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, content: { gap: 8 },
  metrics: { flexDirection: 'row', gap: 8 }, metric: { flex: 1, padding: 10, minHeight: 60, borderRadius: STORY_UI.cardRadius, backgroundColor: STORY_UI.card, alignItems: 'center', justifyContent: 'center', gap: 4 }, value: { color: 'white', fontSize: 18, lineHeight: 23, fontWeight: '600', fontVariant: ['tabular-nums'] }, metricLabel: { color: STORY_UI.muted, fontSize: 11 },
  detailHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, detailButton: { minHeight: 44, paddingLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 5 }, secondary: { color: '#efb19e', fontSize: 12, fontWeight: '500' }, details: { gap: 8, paddingBottom: 6 }, detailGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, detailCell: { width: '47%', flexGrow: 1, minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 9, borderRadius: 10, backgroundColor: STORY_UI.card }, detailValue: { color: 'white', fontSize: 12, fontWeight: '600' }, note: { color: STORY_UI.muted, fontSize: 10, lineHeight: 15 },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: STORY_UI.panelBorder }, listTitle: { color: 'white', fontSize: 13, fontWeight: '600' }, search: { color: 'white', fontSize: 13, minHeight: 44, paddingHorizontal: 13, backgroundColor: STORY_UI.control, borderRadius: STORY_UI.cardRadius },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderBottomWidth: 1, borderColor: STORY_UI.panelBorder }, name: { color: 'white', flex: 1, fontSize: 13 }, more: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }, empty: { color: STORY_UI.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', paddingVertical: 14 }, error: { minHeight: 44, gap: 6, alignItems: 'center', paddingVertical: 10 },
});
