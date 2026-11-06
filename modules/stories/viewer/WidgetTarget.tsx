import { useCallback, useEffect, useRef, useState } from 'react';
import StoryUserAvatar from '../ui/StoryUserAvatar';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { STORY_SHEET, STORY_UI } from '../config';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ObjectFrame from '../editor/ObjectFrame';
import type { Layer, WidgetContent } from '../editor/model';
import { STICKER_STUDIO as S, WIDGET_LABELS } from '../editor/stickerStudio';
import WidgetCard, { SliderInput } from '../stickers/WidgetCard';
import { storyHaptic } from '../feedback/haptics';
import StoryIcon from '../ui/StoryIcon';
import { answerWidget, getWidget } from './widgetsApi';
import { validAnswer, type WidgetAnswer, type WidgetState } from './widgetState';
type WidgetLayer = Extract<Layer, { kind: 'sticker' }> & { content: WidgetContent };

export default function WidgetTarget({ layer, storyId, ownerId, own, width, height, active, onHold }: { layer: WidgetLayer; storyId: number; ownerId: number; own: boolean; width: number; height: number; active: boolean; onHold: (held: boolean, id?: string) => void }) {
  const hold = useCallback((held: boolean) => onHold(held, layer.id), [onHold, layer.id]);
  const touchHold = useCallback((held: boolean) => onHold(held, layer.id + '-touch'), [onHold, layer.id]);
  const modalHold = useCallback((held: boolean) => onHold(held, layer.id + '-modal'), [onHold, layer.id]);
  const key = ['stories-v1', 'widget', ownerId, storyId, layer.id], client = useQueryClient(), insets = useSafeAreaInsets();
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => getWidget(storyId, layer.id, signal), enabled: active, retry: false, staleTime: 0, gcTime: 0 });
  const [attempted, setAttempted] = useState<WidgetAnswer | null>(null);
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false), [error, setError] = useState('');
  const [modal, setModal] = useState<'question' | 'results' | null>(null), [text, setText] = useState('');
  const [results, setResults] = useState<WidgetState | null>(null), [resultLoading, setResultLoading] = useState(false), [resultError, setResultError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const pending = useRef<WidgetAnswer | null>(null), lock = useRef(false), alive = useRef(true), request = useRef<AbortController | null>(null);
  const resultsRequest = useRef<AbortController | null>(null), resultsLock = useRef(false), resultCursor = useRef<number | undefined>(undefined);
  useEffect(() => { alive.current = true; return () => { alive.current = false; request.current?.abort(); resultsRequest.current?.abort(); hold(false); touchHold(false); modalHold(false); }; }, [hold, touchHold, modalHold]);
  useEffect(() => { modalHold(active && modal !== null); return () => modalHold(false); }, [active, modal, modalHold]);
  useEffect(() => { if (!active || layer.content.kind !== 'countdown') return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [active, layer.content.kind]);
  const close = useCallback(() => { Keyboard.dismiss(); resultsRequest.current?.abort(); setModal(null); modalHold(false); }, [modalHold]);
  const data = query.data?.kind === layer.content.kind ? query.data : undefined;
  const canRespond = active && !query.isError && data?.can_respond && !busy && !uncertain;
  const mine = data?.mine;

  async function send(value: WidgetAnswer) {
    if (lock.current || !active || (!pending.current && (!canRespond || !validAnswer(layer.content.kind, value)))) return;
    lock.current = true; setBusy(true); setError(''); hold(true);
    // An uncertain attempt is immutable until the server confirms or rejects it.
    pending.current ||= value; setAttempted(pending.current); setUncertain(true); request.current = new AbortController();
    function confirmed(next: WidgetState) {
      if (!alive.current) return;
      client.setQueryData(key, next); pending.current = null; setAttempted(null); setUncertain(false);
      Keyboard.dismiss(); setModal(null); modalHold(false); storyHaptic('success');
    }
    try { confirmed(await answerWidget(storyId, layer.id, pending.current, request.current.signal)); }
    catch (e: any) {
      if (!alive.current) return;
      if (e?.response?.status === 409) {
        try { const next = await getWidget(storyId, layer.id, request.current.signal); if (next.mine) { confirmed(next); return; } }
        catch { /* Keep the original payload until its outcome can be verified. */ }
      }
      if ([401, 403, 404, 410, 422].includes(e?.response?.status)) {
        pending.current = null; setAttempted(null); setUncertain(false);
        if ([401, 403, 404, 410].includes(e.response.status)) client.setQueryData(key, (old: WidgetState | undefined) => old ? { ...old, can_respond: false, active: [404, 410].includes(e.response.status) ? false : old.active } : old);
      }
      setError(e?.response?.data?.message || 'Gönderim doğrulanamadı. Aynı yanıtla tekrar dene.'); storyHaptic('error');
    } finally { lock.current = false; if (alive.current) { setBusy(false); hold(false); } }
  }
  async function loadResults(cursor?: number) {
    if (resultsLock.current || !own || !active) return;
    resultsLock.current = true; resultCursor.current = cursor; setResultLoading(true); setResultError(''); modalHold(true); setModal('results');
    const controller = new AbortController(); resultsRequest.current = controller;
    try {
      const page = await getWidget(storyId, layer.id, controller.signal, true, cursor);
      if (alive.current && !controller.signal.aborted) {
        setResults(previous => cursor && previous ? { ...page, responses: [...(previous.responses || []), ...(page.responses || [])].filter((row, i, rows) => rows.findIndex(other => other.id === row.id) === i) } : page);
        client.setQueryData(key, { ...page, responses: undefined, next_cursor: undefined });
      }
    } catch (e: any) { if (alive.current && !controller.signal.aborted) { if (!cursor || [401,403,404,410].includes(e?.response?.status)) setResults(null); setResultError(e?.response?.data?.message || 'Yanıtlar yüklenemedi. Tekrar dene.'); } }
    finally { resultsLock.current = false; if (alive.current) setResultLoading(false); }
  }
  function openQuestion() { if (!active) return; storyHaptic(); modalHold(true); setModal('question'); }
  function retry() { if (pending.current) void send(pending.current); else { setError(''); void query.refetch(); } }
  const offset = data ? Date.parse(data.server_now) - query.dataUpdatedAt : 0;
  const selectedOptionId = mine && 'optionId' in mine ? mine.optionId : undefined;
  const savedText = mine && 'text' in mine ? mine.text : undefined;
  const savedValue = mine && 'value' in mine ? mine.value : undefined;
  const footerColor = layer.content.tone === 'paper' ? '#66534C' : '#FFFFFFCC';
  const footer = <View>
    {own && layer.content.kind === 'slider' && data && !data.can_respond && !mine && !busy && !uncertain && <Text style={[s.cardNotice, { color: footerColor }]}>Bu çıkartma şu anda tepki kabul etmiyor.</Text>}
    {busy ? <ActivityIndicator color={footerColor} size="small" /> : error ? <Pressable accessibilityRole="button" accessibilityLabel="Sticker yanıtını tekrar dene" onPress={retry}><Text numberOfLines={2} style={[s.cardNotice, { color: footerColor }]}>{error} · Tekrar dene</Text></Pressable> : query.isError ? <Pressable accessibilityRole="button" accessibilityLabel="Sticker durumunu yeniden yükle" onPress={() => void query.refetch()}><Text style={[s.cardNotice, { color: footerColor }]}>Yüklenemedi · Tekrar dene</Text></Pressable> : !data ? <ActivityIndicator color={footerColor} size="small" /> : own && layer.content.kind !== 'countdown' ? <Pressable accessibilityRole="button" accessibilityLabel="Sticker sonuçlarını gör" onPress={() => { storyHaptic(); void loadResults(); }} style={s.resultsLink}><Text style={[s.cardNotice, { color: footerColor, fontWeight: '700' }]}>Yanıtlar · {data.count ?? 0} ↗</Text></Pressable> : <Text accessibilityLiveRegion="polite" numberOfLines={2} style={[s.cardNotice, { color: footerColor }]}>{mine ? savedValue !== undefined ? `Tepkin: %${Math.round(savedValue * 100)}` : 'Yanıtın kaydedildi ✓' : !data.active ? 'Hikâye artık yanıt kabul etmiyor.' : layer.content.kind === 'countdown' ? new Date(layer.content.endsAt).getTime() <= now + offset ? 'Geri sayım tamamlandı' : '' : !data.can_respond ? 'Bu hikâyede yanıtlar kapalı.' : layer.content.kind === 'question' ? 'Yanıtını ve profilini yalnızca hikâye sahibi görür.' : layer.content.kind === 'poll' ? 'Seçmek için dokun' : 'Kaydır ve bırak'}</Text>}
  </View>;
  const slider = layer.content.kind === 'slider' && canRespond ? <SliderInput emoji={layer.content.emoji} tone={layer.content.tone} scale={layer.transform.scale} rotation={layer.transform.rotation} disabled={!canRespond} onHold={touchHold} onValue={value => void send({ value })} /> : undefined;
  const questionAction = active && layer.content.kind === 'question' ? canRespond || savedText !== undefined ? openQuestion : own ? () => void loadResults() : undefined : undefined;
  return <>
    <ObjectFrame transform={layer.transform} objectWidth={layer.width * width} width={width} height={height}><WidgetCard onHold={touchHold} content={layer.content} width={layer.width * width} height={layer.height * height} now={now + offset} counts={data?.options} total={data?.count} average={data?.average} sliderValue={savedValue ?? (attempted && 'value' in attempted ? attempted.value : undefined)} selectedOptionId={selectedOptionId} questionAnswered={savedText !== undefined} onVote={canRespond ? id => void send({ optionId: id }) : undefined} onQuestion={questionAction} slider={slider} footer={footer} /></ObjectFrame>
    <Modal visible={active && modal !== null} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Sticker panelini kapat" onPress={close} style={{ flex: 1 }} />
        <View accessibilityViewIsModal style={[s.sheet, { paddingBottom: Math.max(18, insets.bottom) }]}>
          <View style={s.grab} />
          <View style={s.header}><View style={{ flex: 1, gap: 5 }}><Text style={s.eyebrow}>{modal === 'results' ? `${WIDGET_LABELS[layer.content.kind]} · YANITLAR` : savedText !== undefined ? 'SENİN YANITIN' : 'SÖZ SENDE'}</Text><Text numberOfLines={3} style={s.title}>{layer.content.label}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Sticker panelini kapat" onPress={close} style={s.close}><StoryIcon name="close" size={21} color={S.ink} /></Pressable></View>
          {modal === 'question' ? <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={s.formScroll} contentContainerStyle={s.formContent}>
            <TextInput autoFocus={savedText === undefined} multiline editable={!busy && !uncertain && savedText === undefined && !!data?.can_respond} accessibilityLabel="Soru kutusu yanıtı" placeholder="Aklındakini yaz…" placeholderTextColor={S.muted} keyboardAppearance="dark" maxLength={500} value={savedText ?? text} onChangeText={value => { setText(value); if (!pending.current) setError(''); }} style={s.answer} />
            <View style={s.answerMeta}><Text style={[s.hint, { flex: 1 }]}>{own ? 'Kendi yanıtın da sonuçlara eklenir.' : 'Yanıtını ve profilini yalnızca hikâye sahibi görür.'}</Text><Text style={s.hint}>{(savedText ?? text).length}/500</Text></View>
            {savedText === undefined && <Pressable accessibilityRole="button" accessibilityLabel="Soru yanıtını gönder" disabled={!text.trim() || busy || uncertain || !canRespond} onPress={() => void send({ text: text.trim() })} style={[s.primary, (!text.trim() || busy || uncertain || !canRespond) && s.disabled]}><Text style={s.primaryText}>Yanıt gönder</Text></Pressable>}
            {savedText !== undefined && <Text style={s.hint}>Yanıtın kaydedildi. Her çıkartmaya bir kez yanıt verebilirsin.</Text>}
            {!!error && <View style={s.errorBox}><Text accessibilityLiveRegion="polite" style={s.errorText}>{error}</Text>{uncertain && <Pressable accessibilityRole="button" accessibilityLabel="Bekleyen soru yanıtını tekrar dene" disabled={busy} onPress={retry} style={s.retry}><Text style={s.accent}>Aynı yanıtla tekrar dene</Text></Pressable>}</View>}
          </ScrollView> : <>
            <View style={s.summary}><Text style={s.total}>{results?.count ?? data?.count ?? 0}</Text><Text style={s.hint}>yanıt</Text>{results?.average != null && <Text style={s.summaryDetail}>Ortalama %{Math.round(results.average * 100)}</Text>}</View>
            {layer.content.kind === 'poll' && !!results && <View style={{ gap: 7 }}>{layer.content.options.map(option => <View key={option.id} style={s.pollRow}><Text style={[s.hint, { flex: 1 }]}>{option.label}</Text><Text style={s.accent}>{results.options?.[option.id] ?? 0} oy · %{results.count ? Math.round((results.options?.[option.id] ?? 0) / results.count * 100) : 0}</Text></View>)}</View>}
            <FlatList style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" data={results?.responses || []} keyExtractor={row => String(row.id)} renderItem={({ item }) => <View style={s.response}><View style={s.person}><StoryUserAvatar user={item.user} size={36}/><View style={{ flex: 1, gap: 3 }}><Text style={s.personName}>{item.user?.username || item.user?.name || 'Silinmiş hesap'}</Text><Text style={s.hint}>{new Date(item.created_at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text></View></View><Text selectable style={s.responseText}>{'text' in item.answer ? item.answer.text : 'value' in item.answer ? `%${Math.round(item.answer.value * 100)}` : layer.content.kind === 'poll' ? layer.content.options.find(o => o.id === ('optionId' in item.answer ? item.answer.optionId : ''))?.label : ''}</Text></View>} ListEmptyComponent={!resultLoading && !resultError ? <View style={s.empty}><StoryIcon name="chatbubble-ellipses-outline" size={30} color={S.muted} /><Text style={s.hint}>Henüz yanıt yok. İlk yanıt burada görünecek.</Text></View> : null} ListFooterComponent={results?.next_cursor ? <Pressable accessibilityRole="button" accessibilityLabel="Daha fazla sticker yanıtı yükle" disabled={resultLoading} onPress={() => void loadResults(results.next_cursor!)} style={s.retry}><Text style={s.accent}>Daha fazla yanıt</Text></Pressable> : null} />
            {!!resultError && <Pressable accessibilityRole="button" accessibilityLabel="Sticker sonuçlarını tekrar yükle" onPress={() => void loadResults(resultCursor.current)} style={s.errorBox}><Text style={s.errorText}>{resultError}</Text><Text style={s.accent}>Tekrar dene</Text></Pressable>}
          </>}
          {(resultLoading || busy) && <ActivityIndicator color={S.accent} />}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </>;
}
const s = StyleSheet.create({
  cardNotice: { fontSize: 10, lineHeight: 13, textAlign: 'center' }, resultsLink: { paddingVertical: 3 },
  backdrop: { flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end', alignItems: 'stretch' }, sheet: { ...STORY_SHEET, maxHeight: '90%', paddingHorizontal: 20, paddingTop: 14, gap: 16 }, formScroll: { flexShrink: 1 }, formContent: { gap: 14, paddingBottom: 2 },
  grab: { width: 34, height: 4, borderRadius: 3, backgroundColor: '#FFFFFF30', alignSelf: 'center' }, header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 2 }, eyebrow: { color: S.muted, fontSize: 10, fontWeight: '600', letterSpacing: 1 }, title: { color: S.ink, fontSize: 18, lineHeight: 24, fontWeight: '700' }, close: { width: STORY_UI.touchSize, height: STORY_UI.touchSize, borderRadius: STORY_UI.cardRadius, backgroundColor: S.card, alignItems: 'center', justifyContent: 'center' },
  answer: { color: S.ink, backgroundColor: S.input, borderRadius: STORY_UI.cardRadius, borderWidth: 1, borderColor: S.border, padding: 16, fontSize: 16, lineHeight: 23, minHeight: 112, maxHeight: 200, textAlignVertical: 'top' }, answerMeta: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' }, hint: { color: S.muted, fontSize: 12, lineHeight: 18 }, primary: { minHeight: 52, backgroundColor: S.ink, borderRadius: STORY_UI.cardRadius, alignItems: 'center', justifyContent: 'center' }, primaryText: { color: STORY_UI.selectedText, fontSize: 15, fontWeight: '700' }, disabled: { opacity: .4 },
  errorBox: { padding: 13, borderRadius: 15, backgroundColor: '#F0B59F0B', gap: 8 }, errorText: { color: S.accent, fontSize: 13, lineHeight: 18 }, retry: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, accent: { color: S.accent, fontSize: 12, fontWeight: '600' },
  summary: { flexDirection: 'row', alignItems: 'baseline', gap: 8 }, total: { color: S.ink, fontSize: 32, fontWeight: '700' }, summaryDetail: { marginLeft: 'auto', color: S.accent, fontSize: 13 }, pollRow: { flexDirection: 'row', gap: 12, padding: 10, borderRadius: 12, backgroundColor: S.card },
  response: { padding: 14, borderRadius: STORY_UI.cardRadius, backgroundColor: S.card, marginTop: 9, gap: 11 }, person: { flexDirection: 'row', gap: 10, alignItems: 'center' }, avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F0B59F18', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: S.accent, fontSize: 14, fontWeight: '700' }, personName: { color: S.ink, fontSize: 13, fontWeight: '600' }, responseText: { color: S.ink, fontSize: 15, lineHeight: 22 }, empty: { alignItems: 'center', gap: 14, paddingVertical: 30 },
});
