import { STORY_UI, STORY_BRAND_COLOR, STORY_PANEL } from '../config';
import Ionicons from '../ui/StoryIcon';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, FlatList, Keyboard, KeyboardAvoidingView, PanResponder, Platform, Pressable, StyleSheet, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WidgetForm from './WidgetForm';
import { isWidget } from '../stickers/widgets';
import type { StickerContent } from './model';
import { emojiValue, safeLink } from './tools';
import { searchStickers, type SearchItem } from '../stickers/search';
type Mode = 'home' | 'emoji' | 'mention' | 'location' | 'link' | 'poll' | 'question' | 'slider' | 'countdown' | 'chain';
const TITLES = { home: 'Çıkartmalar', emoji: 'Emoji', mention: 'Kişi etiketle', location: 'Konum', link: 'Bağlantı', poll:'Anket', question:'Soru kutusu', slider:'Emoji kaydırıcısı', countdown:'Geri sayım', chain:'Sen de Ekle' };
export default function StickerTool({ initial, onDone, onCancel, personalStickers }: { initial?: StickerContent; onDone: (content: StickerContent, aspect?: number) => void; onCancel: () => void; personalStickers?: React.ReactNode }) {
  const initialMode: Mode = initial?.kind === 'gif' || initial?.kind === 'music' || initial?.kind === 'photo' ? 'home' : initial?.kind || 'home';
  const [mode, setMode] = useState<Mode>(initialMode), [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState(initial?.kind === 'mention' || initial?.kind === 'location' ? initial.label : '');
  const [url, setUrl] = useState(initial?.kind === 'link' ? initial.url : ''), [label, setLabel] = useState(initial?.kind === 'link' ? initial.label : '');
  const [prompt, setPrompt] = useState(initial?.kind === 'chain' ? initial.label : '');
  const [emoji, setEmoji] = useState(initial?.kind === 'emoji' ? initial.value : '');
  const [items, setItems] = useState<SearchItem[]>([]), [loading, setLoading] = useState(false), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const insets = useSafeAreaInsets(), callbacks = useRef({ onCancel });
  const [translate] = useState(() => new Animated.Value(120));
  useEffect(() => { Animated.spring(translate,{ toValue: 0, damping: 24, stiffness: 230, useNativeDriver: true }).start(); },[translate]);
  useEffect(() => { callbacks.current = { onCancel }; }, [onCancel]);
  // The handle stores callbacks; ref reads happen only during a drag.
  // eslint-disable-next-line react-hooks/refs
  const [handle] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_, gesture) => translate.setValue(Math.max(0,gesture.dy)),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy > 65 || (gesture.dy > 25 && gesture.vy > .8)) callbacks.current.onCancel();
      else { if (gesture.dy < -30) setExpanded(true); Animated.spring(translate,{ toValue: 0, useNativeDriver: true }).start(); }
    },
    onPanResponderTerminate: () => Animated.spring(translate,{ toValue: 0, useNativeDriver: true }).start(),
  }));
  useEffect(() => {
    if (mode !== 'mention' && mode !== 'location') return;
    const controller = new AbortController(); let active = true, deadline: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      setLoading(true); setError(''); deadline = setTimeout(() => controller.abort(),12000);
      searchStickers(mode,query,controller.signal).then(page => {
        if (active) setItems(page.items.filter(item => item.content?.kind === mode));
      }).catch(error => { if (active) setError(controller.signal.aborted ? 'Arama zaman aşımına uğradı. Tekrar dene.' : error.message || 'Arama yapılamadı.'); })
        .finally(() => { clearTimeout(deadline); if (active) setLoading(false); });
    },300);
    return () => { active = false; clearTimeout(timer); clearTimeout(deadline); controller.abort(); };
  },[mode,query,retry]);
  function switchMode(value: Mode) { Keyboard.dismiss(); setMode(value); setQuery(''); setItems([]); setError(''); setLoading(false); }
  function done(content: StickerContent) { Keyboard.dismiss(); onDone(content); }
  function commitEmoji() { try { done({ kind: 'emoji', value: emojiValue(emoji) }); } catch (error) { setError((error as Error).message); } }
  function commitLink() { try { const normalized = safeLink(url); done({ kind: 'link', url: normalized, label: label.trim() || new URL(normalized).hostname }); } catch (error) { setError((error as Error).message); } }
  return <KeyboardAvoidingView accessibilityViewIsModal behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[StyleSheet.absoluteFill,s.backdrop]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Çıkartmaları kapat" onPress={onCancel} style={{ flex: 1 }} />
      <Animated.View style={[s.sheet,{ height: expanded ? '88%' : mode === 'home' ? '54%' : '70%', paddingBottom: Math.max(18,insets.bottom), transform: [{ translateY: translate }] }]}>
        <View {...handle.panHandlers} style={s.grabArea}><View style={s.grab} /></View>
        <View style={s.header}>
          {mode !== 'home' ? <Pressable accessibilityRole="button" accessibilityLabel="Çıkartmalara dön" onPress={() => switchMode('home')} style={s.icon}><Ionicons name="chevron-back" size={24} color="white" /></Pressable> : <View style={s.icon} />}
          <Text style={s.title}>{TITLES[mode]}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Çıkartmaları kapat" onPress={onCancel} style={s.icon}><Ionicons name="close" size={24} color="white" /></Pressable>
        </View>
        {mode === 'home' ? <ScrollView contentContainerStyle={s.grid}>
          {personalStickers}
          {(['poll','question','slider','countdown'] as const).map(kind=><Pressable key={kind} accessibilityRole="button" accessibilityLabel={`${TITLES[kind]} ekle`} onPress={()=>switchMode(kind)} style={s.tile}><View style={s.preview}><Text style={s.previewText}>{TITLES[kind]}</Text></View></Pressable>)}
          <Pressable accessibilityRole="button" onPress={() => switchMode('chain')} style={s.tile}><View style={s.preview}><Text style={s.previewText}>Sen de Ekle</Text></View></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Konum ekle" onPress={() => switchMode('location')} style={s.tile}><View style={s.preview}><Ionicons name="location-sharp" size={20} color="#B55239" /><Text style={s.previewText}>KONUM</Text></View></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Kişi etiketle" onPress={() => switchMode('mention')} style={s.tile}><View style={s.preview}><Text style={s.previewText}>@BAHSET</Text></View></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Bağlantı ekle" onPress={() => switchMode('link')} style={s.tile}><View style={s.preview}><Ionicons name="link" size={21} color="#B55239" /><Text style={s.previewText}>BAĞLANTI</Text></View></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Klavyeden emoji ekle" onPress={() => switchMode('emoji')} style={s.tile}><Text style={s.emojiPreview}>🫶</Text><Text style={s.tileLabel}>Emoji</Text></Pressable>
        </ScrollView> : ['poll','question','slider','countdown'].includes(mode) ? <WidgetForm key={mode} kind={mode as 'poll'|'question'|'slider'|'countdown'} initial={initial&&isWidget(initial)?initial:undefined} onDone={done}/> : mode === 'chain' ? <View style={s.form}>
          {!(initial?.kind === 'chain' && initial.sourceStoryId) && <TextInput accessibilityLabel="Zincir konusu" placeholder="Zincir konusu" placeholderTextColor="#999" value={prompt} onChangeText={setPrompt} maxLength={80} style={s.input} />}
          <Pressable accessibilityRole="button" disabled={!prompt.trim()} onPress={() => done(initial?.kind === 'chain' && initial.sourceStoryId ? initial : { kind: 'chain', label: prompt.trim() })} style={s.add}><Text style={s.label}>Ekle</Text></Pressable>
        </View> : mode === 'emoji' ? <View style={s.form}>
          <TextInput key="emoji" autoFocus accessibilityLabel="Emoji klavyesi" keyboardAppearance="dark" autoCapitalize="none" autoCorrect={false} value={emoji} onChangeText={value => { setEmoji(value); setError(''); }} placeholder="😊" placeholderTextColor="#888" maxLength={32} returnKeyType="done" onSubmitEditing={commitEmoji} style={s.emojiInput} />
          <Text style={s.hint}>Klavyendeki 🌐 tuşundan Emoji’yi seç.</Text>
          <Pressable accessibilityRole="button" disabled={!emoji.trim()} onPress={commitEmoji} style={[s.add,!emoji.trim() && { opacity: .4 }]}><Text style={s.label}>Ekle</Text></Pressable>
        </View> : mode === 'link' ? <View style={s.form}>
          <TextInput autoFocus accessibilityLabel="Bağlantı adresi" autoCapitalize="none" autoCorrect={false} keyboardType="url" keyboardAppearance="dark" placeholder="https://…" placeholderTextColor="#999" value={url} onChangeText={setUrl} style={s.input} />
          <TextInput accessibilityLabel="Bağlantı yazısı" keyboardAppearance="dark" placeholder="Görünen yazı" placeholderTextColor="#999" value={label} onChangeText={setLabel} maxLength={70} style={s.input} />
          <Pressable accessibilityRole="button" onPress={commitLink} style={s.add}><Text style={s.label}>Ekle</Text></Pressable>
        </View> : <>
          <View style={s.search}><Ionicons name="search" size={19} color="#aaa" /><TextInput autoFocus accessibilityLabel={mode === 'mention' ? 'Kullanıcı ara' : 'Şehir veya bölge ara'} keyboardAppearance="dark" autoCapitalize="none" autoCorrect={false} placeholder={mode === 'mention' ? 'Kullanıcı ara' : 'Şehir veya bölge ara'} placeholderTextColor="#999" value={query} onChangeText={value => { setQuery(value); setItems([]); }} maxLength={50} style={s.searchInput} /></View>
          <FlatList keyboardShouldPersistTaps="handled" data={items} keyExtractor={item => item.id} renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => { if (item.content) done(item.content); }} style={s.result}><View style={s.resultIcon}><Ionicons name={mode === 'location' ? 'location-outline' : 'at'} size={23} color="#B55239" /></View><View style={{ flex: 1 }}><Text style={s.label}>{item.label}</Text><Text style={s.hint}>{item.subtitle}</Text></View></Pressable>} ListEmptyComponent={!loading && !error ? <Text style={s.empty}>{query.trim().length < 2 ? 'Aramak için en az iki harf yaz.' : 'Sonuç bulunamadı.'}</Text> : null} />
        </>}
        {loading && <ActivityIndicator color="#B55239" style={{ padding: 12 }} />}
        {!!error && <View style={s.error}><Text accessibilityLiveRegion="polite" style={s.hint}>{error}</Text>{(mode === 'mention' || mode === 'location') && <Pressable accessibilityRole="button" onPress={() => setRetry(value => value+1)}><Text style={s.retry}>Tekrar dene</Text></Pressable>}</View>}
      </Animated.View>
    </KeyboardAvoidingView>;
}
const s = StyleSheet.create({ backdrop: { flex: 1, backgroundColor: '#0006', justifyContent: 'flex-end' }, sheet: { ...STORY_PANEL, backgroundColor: STORY_UI.surface, borderTopLeftRadius: STORY_UI.sheetRadius, borderTopRightRadius: STORY_UI.sheetRadius, paddingHorizontal: 18 }, grabArea: { height: 25, alignItems: 'center', justifyContent: 'center' }, grab: { width: 35, height: 4, borderRadius: 3, backgroundColor: '#777' }, header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 }, title: { flex: 1, color: 'white', fontSize: 16, fontWeight: '700', textAlign: 'center' }, icon: { width: STORY_UI.touchSize, height: STORY_UI.touchSize, alignItems: 'center', justifyContent: 'center' }, grid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 8, gap: 8 }, tile: { width: '48%', flexGrow: 1, borderRadius: STORY_UI.cardRadius, borderWidth: 1, borderColor: STORY_UI.panelBorder, backgroundColor: STORY_UI.card, minHeight: 88, alignItems: 'center', justifyContent: 'center', gap: 7 }, preview: { flexDirection: 'row', gap: 5, alignItems: 'center', borderRadius: 10, backgroundColor: '#fff', paddingHorizontal: 13, paddingVertical: 10, transform: [{ rotate: '0deg' }] }, previewText: { fontSize: 16, fontWeight: '900', color: '#B55239' }, emojiPreview: { fontSize: 43 }, tileLabel: { color: '#ddd', fontSize: 12 }, form: { paddingHorizontal: 6, gap: 14 }, input: { backgroundColor: '#ffffff0d', borderRadius: 14, paddingHorizontal: 15, paddingVertical: 16, color: 'white', fontSize: 16 }, search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#ffffff0d', borderRadius: 13, paddingHorizontal: 12, marginBottom: 14 }, searchInput: { flex: 1, color: 'white', fontSize: 16, paddingVertical: 14 }, emojiInput: { color: 'white', fontSize: 50, minHeight: 90, textAlign: 'center' }, add: { padding: 14, backgroundColor: STORY_BRAND_COLOR, borderRadius: 24, alignItems: 'center' }, label: { color: 'white', fontSize: 15, fontWeight: '600' }, hint: { color: '#aaa', fontSize: 12, lineHeight: 18 }, result: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 }, resultIcon: { width: 44, height: 44, backgroundColor: '#ffffff0b', borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, empty: { color: '#999', textAlign: 'center', paddingVertical: 20, fontSize: 13 }, error: { paddingVertical: 12, gap: 8 }, retry: { color: '#efb19e', fontSize: 13, textAlign: 'center' } });
