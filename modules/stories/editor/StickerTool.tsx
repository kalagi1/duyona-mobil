import Ionicons from '../ui/StoryIcon';
import StoryUserAvatar from '../ui/StoryUserAvatar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, FlatList, Keyboard, KeyboardAvoidingView, PanResponder, Platform, Pressable, StyleSheet, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WidgetForm from './WidgetForm';
import { isWidget } from '../stickers/widgets';
import type { StickerContent } from './model';
import { emojiValue, safeLink } from './tools';
import { searchStickers, type SearchItem } from '../stickers/search';
import { storyHaptic } from '../feedback/haptics';
import StickerPreview from './StickerPreview';
import { STICKER_STUDIO as S, WIDGET_LABELS } from './stickerStudio';
import { STORY_SHEET, STORY_UI } from '../config';
type Mode = 'home' | 'emoji' | 'mention' | 'location' | 'link' | 'poll' | 'question' | 'slider' | 'countdown' | 'chain';
const TITLES = { home: 'Çıkartmalar', emoji: 'Emoji', mention: 'Kişi etiketle', location: 'Konum', link: 'Bağlantı', poll:'Anket', question:'Soru kutusu', slider:'Emoji kaydırıcısı', countdown:'Geri sayım', chain:'Sen de Ekle' };
const WIDGET_ICONS = { poll: 'stats-chart-outline', question: 'chatbubble-ellipses-outline', slider: 'happy-outline', countdown: 'timer-outline' };
const DISCOVER = [
  { mode: 'location', icon: 'location-outline', title: 'Konum', hint: 'Bir yer bırak', label: 'Konum ekle' },
  { mode: 'mention', icon: 'at', title: 'Bahset', hint: 'Birini etiketle', label: 'Kişi etiketle' },
  { mode: 'link', icon: 'link-outline', title: 'Bağlantı', hint: 'Bir şey paylaş', label: 'Bağlantı ekle' },
  { mode: 'emoji', icon: 'happy-outline', title: 'Emoji', hint: 'Bir his ekle', label: 'Klavyeden emoji ekle' },
] as const;
function TilePreview({ kind }: { kind: keyof typeof WIDGET_LABELS }) {
  return <View pointerEvents="none" style={[s.tilePreview, kind === 'question' && { backgroundColor: '#DDE9E0' }, kind === 'slider' && { backgroundColor: '#E9DBD2' }, kind === 'countdown' && { backgroundColor: '#DCE0ED' }]}>
    {kind === 'poll' ? <><Text style={s.miniTitle}>Sen hangisisin?</Text><View style={s.miniOptions}><Text style={s.miniOption}>Bu ☀️</Text><Text style={s.miniOption}>Şu 🌙</Text></View></> : kind === 'question' ? <><Text style={s.miniTitle}>Aklında ne var?</Text><Text style={s.miniAnswer}>Bir şeyler sor…</Text></> : kind === 'slider' ? <><Text style={s.miniTitle}>Ne kadar sevdin?</Text><View style={s.miniTrack}><View style={s.miniFill}/><Text style={s.miniHeart}>😍</Text></View></> : <><Text style={s.miniTitle}>Güzel şeyler yakında</Text><Text style={s.miniTime}>02 : 18 : 45</Text></>}
  </View>;
}
export default function StickerTool({ initial, onDone, onCancel, personalStickers }: { initial?: StickerContent; onDone: (content: StickerContent, aspect?: number) => void; onCancel: () => void; personalStickers?: React.ReactNode }) {
  const initialMode: Mode = initial?.kind === 'gif' || initial?.kind === 'music' || initial?.kind === 'photo' ? 'home' : initial?.kind || 'home';
  const [mode, setMode] = useState<Mode>(initialMode), [expanded, setExpanded] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState('');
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
  function switchMode(value: Mode) { storyHaptic(); Keyboard.dismiss(); setMode(value); setQuery(''); setItems([]); setError(''); setLoading(false); }
  function done(content: StickerContent) { storyHaptic('success'); Keyboard.dismiss(); onDone(content); }
  const matches = (value: string) => value.toLocaleLowerCase('tr-TR').includes(catalogQuery.trim().toLocaleLowerCase('tr-TR'));
  const widgetKinds = (['poll','question','slider','countdown'] as const).filter(kind => matches(TITLES[kind]));
  const discoveries = DISCOVER.filter(item => matches(`${item.title} ${item.hint}`));
  const showChain = matches('Sen de ekle zincir');
  function commitEmoji() { try { done({ kind: 'emoji', value: emojiValue(emoji) }); } catch (error) { setError((error as Error).message); } }
  function commitLink() { try { const normalized = safeLink(url); done({ kind: 'link', url: normalized, label: label.trim() || new URL(normalized).hostname }); } catch (error) { setError((error as Error).message); } }
  function linkPreview(): Extract<StickerContent,{kind:'link'}> {
    try { const target = safeLink(url); return { kind:'link',url:target,label:label.trim()||new URL(target).hostname }; }
    catch { return {kind:'link',url:'https://duyona.com',label:label.trim()||'Bir şey keşfet'}; }
  }
  return <KeyboardAvoidingView accessibilityViewIsModal behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[StyleSheet.absoluteFill,s.backdrop]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Çıkartmaları kapat" onPress={onCancel} style={{ flex: 1 }} />
      <Animated.View style={[s.sheet,{ height: expanded ? '92%' : mode === 'home' ? '78%' : '86%', paddingBottom: Math.max(18,insets.bottom), transform: [{ translateY: translate }] }]}>
        <View {...handle.panHandlers} style={s.grabArea}><View style={s.grab} /></View>
        <View style={s.header}>
          {mode !== 'home' && <Pressable accessibilityRole="button" accessibilityLabel="Çıkartmalara dön" onPress={() => switchMode('home')} style={s.icon}><Ionicons name="chevron-back" size={21} color={S.ink} /></Pressable>}
          <View style={{flex:1,gap:4}}><Text accessibilityRole="header" style={s.title}>{mode === 'home' ? 'Hikâyene ekle' : TITLES[mode]}</Text><Text style={s.subtitle}>{mode === 'home' ? 'Küçük dokunuşlar, senin hikâyen.' : 'Sana göre düzenle.'}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Çıkartmaları kapat" onPress={onCancel} style={s.icon}><Ionicons name="close" size={20} color={S.muted} /></Pressable>
        </View>
        {mode === 'home' ? <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={s.home}>
          <View style={s.search}><Ionicons name="search" size={18} color={S.muted}/><TextInput accessibilityLabel="Çıkartma türü ara" placeholder="Ne eklemek istersin?" placeholderTextColor={S.muted} keyboardAppearance="dark" value={catalogQuery} onChangeText={setCatalogQuery} style={s.searchInput}/>{!!catalogQuery && <Pressable accessibilityRole="button" accessibilityLabel="Çıkartma aramasını temizle" onPress={()=>setCatalogQuery('')} style={s.clear}><Ionicons name="close" size={18} color={S.muted}/></Pressable>}</View>
          {!!widgetKinds.length && <Text style={s.sectionLabel}>BİRLİKTE DAHA GÜZEL</Text>}
          <View style={s.grid}>{widgetKinds.map(kind=><Pressable key={kind} accessibilityRole="button" accessibilityLabel={`${TITLES[kind]} ekle`} onPress={()=>switchMode(kind)} style={({pressed})=>[s.tile,pressed&&s.pressed]}><TilePreview kind={kind}/><View style={s.tileFooter}><Ionicons name={WIDGET_ICONS[kind]} size={15} color={S.accent}/><Text style={s.tileLabel}>{TITLES[kind]}</Text><Ionicons name="add" size={15} color={S.muted}/></View></Pressable>)}</View>
          {showChain && <Pressable accessibilityRole="button" accessibilityLabel="Sen de Ekle ekle" onPress={()=>switchMode('chain')} style={({pressed})=>[s.chain,pressed&&s.pressed]}><View style={s.chainIcon}><Ionicons name="add" size={24} color="#DCE9DF"/></View><View style={{flex:1,gap:4}}><Text style={s.chainTitle}>Sen de ekle</Text><Text style={s.hint}>Bir konu başlat, birlikte devam edin.</Text></View><Ionicons name="chevron-forward" size={19} color="#DCE9DF"/></Pressable>}
          {!!discoveries.length && <Text style={s.sectionLabel}>BİR DOKUNUŞ DAHA</Text>}
          <View style={s.grid}>{discoveries.map(item=><Pressable key={item.mode} accessibilityRole="button" accessibilityLabel={item.label} onPress={()=>switchMode(item.mode)} style={({pressed})=>[s.discovery,pressed&&s.pressed]}><Ionicons name={item.icon} size={23} color={S.accent}/><View style={{flex:1,gap:3}}><Text style={s.tileLabel}>{item.title}</Text><Text style={s.hint}>{item.hint}</Text></View></Pressable>)}</View>
          {!widgetKinds.length && !discoveries.length && !showChain && <Text style={s.empty}>Bu isimde bir çıkartma yok. Başka bir şey dene.</Text>}
          {!catalogQuery.trim() && personalStickers}
        </ScrollView> : ['poll','question','slider','countdown'].includes(mode) ? <WidgetForm key={mode} kind={mode as 'poll'|'question'|'slider'|'countdown'} initial={initial&&isWidget(initial)&&initial.kind===mode?initial:undefined} onDone={done}/> : mode === 'chain' ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}>
          <StickerPreview content={{kind:'chain',label:prompt.trim()||'Küçük mutluluklarını paylaş'}}/>
          <Text style={s.sectionLabel}>BİR KONU BAŞLAT</Text>
          {!(initial?.kind === 'chain' && initial.sourceStoryId) && <TextInput accessibilityLabel="Zincir konusu" placeholder="Bugünün en güzel anı…" keyboardAppearance="dark" placeholderTextColor={S.muted} value={prompt} onChangeText={setPrompt} maxLength={80} style={s.input} />}
          <Pressable accessibilityRole="button" accessibilityLabel="Zinciri Story’ye ekle" disabled={!prompt.trim()} onPress={() => done(initial?.kind === 'chain' && initial.sourceStoryId ? initial : { kind: 'chain', label: prompt.trim() })} style={[s.add,!prompt.trim()&&s.disabled]}><Text style={s.addLabel}>Story’ye ekle</Text></Pressable>
        </ScrollView> : mode === 'emoji' ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}>
          <TextInput key="emoji" autoFocus accessibilityLabel="Emoji klavyesi" keyboardAppearance="dark" autoCapitalize="none" autoCorrect={false} value={emoji} onChangeText={value => { setEmoji(value); setError(''); }} placeholder="😊" placeholderTextColor="#888" maxLength={32} returnKeyType="done" onSubmitEditing={commitEmoji} style={s.emojiInput} />
          <Text style={s.hint}>Klavyendeki 🌐 tuşundan Emoji’yi seç.</Text>
          <Pressable accessibilityRole="button" disabled={!emoji.trim()} onPress={commitEmoji} style={[s.add,!emoji.trim() && s.disabled]}><Text style={s.addLabel}>Ekle</Text></Pressable>
        </ScrollView> : mode === 'link' ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}>
          <StickerPreview content={linkPreview()}/>
          <Text style={s.sectionLabel}>NEREYE GİDELİM?</Text>
          <TextInput autoFocus accessibilityLabel="Bağlantı adresi" autoCapitalize="none" autoCorrect={false} keyboardType="url" keyboardAppearance="dark" placeholder="https://…" placeholderTextColor="#999" value={url} onChangeText={setUrl} style={s.input} />
          <TextInput accessibilityLabel="Bağlantı yazısı" keyboardAppearance="dark" placeholder="Görünen yazı" placeholderTextColor="#999" value={label} onChangeText={setLabel} maxLength={70} style={s.input} />
          <Pressable accessibilityRole="button" onPress={commitLink} style={s.add}><Text style={s.addLabel}>Ekle</Text></Pressable>
        </ScrollView> : <>
          <View style={s.search}><Ionicons name="search" size={19} color="#aaa" /><TextInput autoFocus accessibilityLabel={mode === 'mention' ? 'Kullanıcı ara' : 'Şehir veya bölge ara'} keyboardAppearance="dark" autoCapitalize="none" autoCorrect={false} placeholder={mode === 'mention' ? 'Kullanıcı ara' : 'Şehir veya bölge ara'} placeholderTextColor="#999" value={query} onChangeText={value => { setQuery(value); setItems([]); }} maxLength={50} style={s.searchInput} /></View>
          <FlatList keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} data={items} keyExtractor={item => item.id} renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => { if (item.content) done(item.content); }} style={s.result}>{mode==='mention'?<StoryUserAvatar user={item.user||{id:item.id,name:item.label}} size={42}/>:<View style={s.resultIcon}><Ionicons name="location-outline" size={21} color={S.accent} /></View>}<View style={{ flex: 1,gap:4 }}><Text style={s.label}>{item.label}</Text><Text style={s.hint}>{item.subtitle}</Text></View><Ionicons name="add" size={19} color={S.muted}/></Pressable>} ListEmptyComponent={!loading && !error ? <View style={s.emptyState}><Ionicons name={mode==='location'?'location-outline':'at'} size={32} color={S.muted}/><Text style={s.empty}>{query.trim().length < 2 ? 'Aramak için en az iki harf yaz.' : 'Sonuç bulunamadı.'}</Text></View> : null} />
        </>}
        {loading && <ActivityIndicator color="#B55239" style={{ padding: 12 }} />}
        {!!error && <View style={s.error}><Text accessibilityLiveRegion="polite" style={s.hint}>{error}</Text>{(mode === 'mention' || mode === 'location') && <Pressable accessibilityRole="button" onPress={() => setRetry(value => value+1)}><Text style={s.retry}>Tekrar dene</Text></Pressable>}</View>}
      </Animated.View>
    </KeyboardAvoidingView>;
}
const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' },
  sheet: { ...STORY_SHEET, paddingHorizontal: 20, overflow: 'hidden' },
  grabArea: { height: 26, alignItems: 'center', justifyContent: 'center' }, grab: { width: 32, height: 4, borderRadius: 3, backgroundColor: '#FFFFFF30' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 18, paddingTop: 5 }, title: { color: S.ink, fontSize: 18, lineHeight: 24, fontWeight: '700' },
  subtitle: { color: S.muted, fontSize: 12 }, icon: { width: STORY_UI.touchSize, height: STORY_UI.touchSize, borderRadius: STORY_UI.cardRadius, backgroundColor: S.card, alignItems: 'center', justifyContent: 'center' },
  home: { gap: 14, paddingBottom: 16 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, sectionLabel: { color: S.muted, fontSize: 10, letterSpacing: 1.6, fontWeight: '700', marginTop: 4 },
  tile: { width: '47%', flexGrow: 1, padding: 10, borderRadius: 20, borderWidth: 1, borderColor: S.border, backgroundColor: S.card, gap: 12 },
  pressed: { opacity: .7, transform: [{ scale: .98 }] }, tilePreview: { minHeight: 86, borderRadius: 13, backgroundColor: '#EFE7DB', padding: 10, justifyContent: 'center', gap: 9 },
  miniTitle: { color: '#24312D', fontSize: 10, fontWeight: '700', textAlign: 'center' }, miniOptions: { flexDirection: 'row', gap: 4 }, miniOption: { flex: 1, backgroundColor: '#FFFFFFB0', borderRadius: 7, textAlign: 'center', paddingVertical: 7, fontSize: 10, fontWeight: '600', color: '#444537' },
  miniAnswer: { backgroundColor: '#FFFFFFA0', borderRadius: 8, padding: 8, color: '#748579', fontSize: 10, textAlign: 'center' }, miniTrack: { height: 8, marginHorizontal: 4, borderRadius: 4, backgroundColor: '#FFFFFFA0', marginTop: 8, marginBottom: 6 }, miniFill: { width: '65%', height: 8, borderRadius: 4, backgroundColor: '#B55239' }, miniHeart: { position: 'absolute', left: '53%', top: -13, fontSize: 25 }, miniTime: { textAlign: 'center', fontSize: 19, fontWeight: '700', letterSpacing: 1, color: '#3B4760', fontVariant: ['tabular-nums'] },
  tileFooter: { flexDirection: 'row', alignItems: 'center', gap: 6 }, tileLabel: { flex: 1, color: S.ink, fontSize: 12, fontWeight: '600' },
  chain: { padding: 14, borderRadius: 20, backgroundColor: '#21342E', flexDirection: 'row', alignItems: 'center', gap: 12 }, chainIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#FFFFFF0D', alignItems: 'center', justifyContent: 'center' }, chainTitle: { color: '#E0ECE4', fontSize: 15, fontWeight: '700' },
  discovery: { width: '47%', flexGrow: 1, minHeight: 78, backgroundColor: S.card, borderRadius: 18, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 11 },
  form: { gap: 14, paddingBottom: 20 }, input: { backgroundColor: S.input, borderWidth: 1, borderColor: S.border, borderRadius: 16, paddingHorizontal: 15, paddingVertical: 16, color: S.ink, fontSize: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: S.input, borderRadius: 16, paddingHorizontal: 14 }, searchInput: { flex: 1, color: S.ink, fontSize: 14, minHeight: 50, paddingVertical: 14 }, clear: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  emojiInput: { color: S.ink, backgroundColor: S.card, borderRadius: 22, fontSize: 64, minHeight: 150, textAlign: 'center' }, add: { minHeight: 54, padding: 15, backgroundColor: S.ink, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, addLabel: { color: '#182021', fontSize: 15, fontWeight: '700' }, disabled: { opacity: .4 },
  label: { color: S.ink, fontSize: 15, fontWeight: '600' }, hint: { color: S.muted, fontSize: 11, lineHeight: 17 }, result: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: S.card, borderRadius: 17, marginTop: 8 }, resultIcon: { width: 42, height: 42, backgroundColor: '#F0B59F0D', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  emptyState: { alignItems: 'center', paddingTop: 50, gap: 6 }, empty: { color: S.muted, textAlign: 'center', paddingVertical: 18, fontSize: 13 }, error: { paddingVertical: 12, gap: 8 }, retry: { color: S.accent, fontSize: 13, textAlign: 'center' },
});
