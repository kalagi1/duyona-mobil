import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { StickerContent } from './model';
import { safeLink } from './tools';
import { gifConfigured, searchStickers, type SearchItem } from '../stickers/search';
import { storeGif } from '../stickers/storage';
type Mode = 'emoji' | 'mention' | 'location' | 'link' | 'gif';
const EMOJI = ['❤️', '✨', '😍', '🔥', '🥰', '😂', '🫶', '👏', '🤍', '🌸', '🌿', '☀️', '🌙', '🦋', '🎉', '🎂', '☕️', '🌈', '💫', '🙏', '😊', '💜', '🥹', '💐'];
export default function StickerTool({ sessionId, initial, onDone, onCancel }: { sessionId: string; initial?: StickerContent; onDone: (content: StickerContent, aspect?: number) => void; onCancel: () => void }) {
  const [mode, setMode] = useState<Mode>(initial?.kind || 'emoji');
  const [query, setQuery] = useState(''), [url, setUrl] = useState(initial?.kind === 'link' ? initial.url : ''), [label, setLabel] = useState(initial?.kind === 'link' ? initial.label : '');
  const [items, setItems] = useState<SearchItem[]>([]), [loading, setLoading] = useState(false), [error, setError] = useState(''), [adding, setAdding] = useState(false);
  const [offset, setOffset] = useState(0), [more, setMore] = useState(false), [retry, setRetry] = useState(0);
  const alive = useRef(true), addingRef = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (mode !== 'gif' && mode !== 'mention' && mode !== 'location') return;
    const controller = new AbortController(); let active = true;
    const timer = setTimeout(() => {
      setLoading(true); setError('');
      const timeout = setTimeout(() => controller.abort(), 12000);
      searchStickers(mode, query, controller.signal, offset).then(page => {
        if (!active) return;
        setItems(current => offset ? [...current, ...page.items].filter((item, i, all) => all.findIndex(v => v.id === item.id) === i) : page.items); setMore(page.more);
      }).catch(err => { if (active) setError(controller.signal.aborted ? 'Arama zaman aşımına uğradı. Tekrar dene.' : err.message || 'Arama yapılamadı.'); })
        .finally(() => { clearTimeout(timeout); if (active) setLoading(false); });
    }, 350);
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [mode, query, offset, retry]);
  const switchMode = (value: Mode) => { setMode(value); setQuery(''); setItems([]); setError(''); setOffset(0); setMore(false); setLoading(false); };
  const changeQuery = (value: string) => { setQuery(value); setItems([]); setOffset(0); setMore(false); };
  async function choose(item: SearchItem) {
    if (addingRef.current) return;
    if (item.content) { onDone(item.content); return; }
    if (!item.gif) return;
    addingRef.current = true; setAdding(true); setError('');
    try { const result = await storeGif(sessionId, item.gif.id, item.gif.uri); if (alive.current) onDone(result.content, result.aspect); }
    catch (err) { if (alive.current) setError(err instanceof Error ? err.message : 'GIF indirilemedi.'); }
    finally { addingRef.current = false; if (alive.current) setAdding(false); }
  }
  return <Modal transparent animationType="slide" onRequestClose={() => { if (!adding) onCancel(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' }}>
      <View style={s.sheet}>
        <View style={s.header}><Text style={s.title}>Sticker</Text><Pressable disabled={adding} onPress={onCancel} accessibilityLabel="Sticker seçimini kapat"><Text style={s.label}>Bitti</Text></Pressable></View>
        <View style={s.tabs}>{(['emoji', 'mention', 'location', 'link', 'gif'] as const).map((value, i) => <Pressable key={value} disabled={adding} onPress={() => switchMode(value)} accessibilityState={{ selected: value === mode }} style={[s.tab, value === mode && { backgroundColor: '#B55239' }]}><Text style={s.label}>{['😊', '@Kişi', 'Konum', 'Bağlantı', 'GIF'][i]}</Text></Pressable>)}</View>
        {mode === 'emoji' ? <FlatList key="emoji" numColumns={6} data={EMOJI} keyExtractor={v => v} renderItem={({ item }) => <Pressable accessibilityLabel={`${item} ekle`} style={s.emoji} onPress={() => onDone({ kind: 'emoji', value: item })}><Text style={{ fontSize: 34 }}>{item}</Text></Pressable>} />
          : mode === 'link' ? <View style={{ gap: 12, padding: 10 }}><TextInput accessibilityLabel="Bağlantı adresi" autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://…" placeholderTextColor="#aaa" value={url} onChangeText={setUrl} style={s.input} /><TextInput accessibilityLabel="Bağlantı yazısı" placeholder="Sticker yazısı" placeholderTextColor="#aaa" value={label} maxLength={70} onChangeText={setLabel} style={s.input} /><Pressable style={s.add} onPress={() => { try { const normalized = safeLink(url); onDone({ kind: 'link', url: normalized, label: label.trim() || new URL(normalized).hostname }); } catch (err) { setError((err as Error).message); } }}><Text style={s.label}>Ekle</Text></Pressable></View>
          : <>
            <TextInput accessibilityLabel={mode === 'gif' ? 'GIF ara' : mode === 'mention' ? 'Kullanıcı ara' : 'Şehir veya bölge ara'} autoCapitalize="none" autoCorrect={false} editable={!adding && (mode !== 'gif' || gifConfigured())} placeholder={mode === 'gif' ? 'GIPHY’de ara' : mode === 'mention' ? 'Kullanıcı ara' : 'Şehir veya bölge ara'} placeholderTextColor="#aaa" value={query} onChangeText={changeQuery} maxLength={50} style={s.input} />
            {mode === 'gif' && <Text style={s.credit}>Powered by GIPHY</Text>}{mode === 'location' && <Text style={s.credit}>Konumlar: GeoNames · Open-Meteo</Text>}
            <FlatList key={mode} keyboardShouldPersistTaps="handled" data={items} numColumns={mode === 'gif' ? 3 : 1} keyExtractor={item => item.id} renderItem={({ item }) => <Pressable accessibilityLabel={item.label} disabled={adding} onPress={() => void choose(item)} style={mode === 'gif' ? s.gif : s.result}>{item.gif ? <Image source={{ uri: item.gif.uri }} autoplay style={{ width: '100%', height: 100 }} contentFit="contain" /> : <><Text style={s.label}>{mode === 'mention' ? '@' : '⌖ '}{item.label}</Text><Text style={s.credit}>{item.subtitle}</Text></>}</Pressable>} ListEmptyComponent={!loading && !error ? <Text style={s.empty}>{query.trim().length < 2 && mode !== 'gif' ? 'Aramak için en az iki harf yaz.' : 'Sonuç bulunamadı.'}</Text> : null} ListFooterComponent={more && !loading ? <Pressable style={s.add} disabled={adding} onPress={() => setOffset(value => value + 24)}><Text style={s.label}>Daha fazla</Text></Pressable> : null} />
          </>}
        {(loading || adding) && <ActivityIndicator color="#B55239" style={{ padding: 12 }} />}
        {!!error && <View style={{ padding: 12, gap: 10 }}><Text style={s.empty}>{error}</Text>{(mode === 'mention' || mode === 'location' || mode === 'gif' && gifConfigured()) && <Pressable onPress={() => setRetry(v => v + 1)}><Text style={[s.label, { textAlign: 'center' }]}>Yeniden dene</Text></Pressable>}</View>}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
const s = StyleSheet.create({ sheet: { height: '72%', minHeight: 280, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#171717', padding: 14, paddingBottom: 30 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10 }, title: { color: '#fff', fontSize: 18, fontWeight: '600' }, label: { color: '#fff', fontSize: 14 }, tabs: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 12, gap: 3 }, tab: { borderRadius: 10, padding: 9, backgroundColor: '#ffffff12' }, input: { borderRadius: 12, backgroundColor: '#ffffff12', padding: 14, color: 'white' }, emoji: { width: '16.66%', alignItems: 'center', justifyContent: 'center', height: 64 }, add: { padding: 14, borderRadius: 20, backgroundColor: '#B55239', alignItems: 'center' }, credit: { color: '#aaa', fontSize: 11, marginVertical: 8 }, gif: { width: '33.33%', padding: 6 }, result: { padding: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#ffffff22' }, empty: { color: '#bbb', fontSize: 13, textAlign: 'center', paddingVertical: 10 } });
