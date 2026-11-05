import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONT_IDS, type TextLayer } from './tools';
import { fontStyle } from './fonts';
import { ObjectContent } from './SceneObject';
import { activeMention, changeMentionText, insertMention } from './mentions';
import { searchMentionUsers, type MentionUser } from '../stickers/mentionUsers';
const TEXT_COLORS = ['#FFFFFF', '#171717', '#B55239', '#F7D166', '#EE84A1', '#A78BDA', '#73C7CE', '#9DD69C', '#EF4444', '#447BEE'];
const FONT_NAMES = ['Klasik', 'Modern', 'Serif', 'Daktilo', 'El yazısı'];
export function Swatches({ color, onColor }: { color: string; onColor: (color: string) => void }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={s.swatches}>{COLORS.map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Renk ${value}`} accessibilityState={{ selected: color === value }} onPress={() => onColor(value)} style={s.swatchHit}><View style={[s.swatch, { backgroundColor: value }, color === value && s.swatchSelected]} /></Pressable>)}</ScrollView>;
}
export default function TextTool({ initial, width, top, onDraftChange, onDone, onCancel, error: validationError }: { onDraftChange?: (layer: TextLayer) => void; error?: string; initial: TextLayer; width: number; top: number; onDone: (layer: TextLayer) => void; onCancel: () => void }) {
  const insets = useSafeAreaInsets(), input = useRef<TextInput>(null);
  const [draft, setDraft] = useState(initial);
  const [tray, setTray] = useState<'fonts' | 'colors'>('fonts');
  const draftCallback = useRef(onDraftChange);
  useEffect(() => { draftCallback.current = onDraftChange; }, [onDraftChange]);
  useEffect(() => { draftCallback.current?.(draft); }, [draft]);
  const [inputHeight, setInputHeight] = useState(52);
  const [selection, setSelection] = useState({ start: initial.text.length, end: initial.text.length });
  const [result, setResult] = useState<{ query: string; items: MentionUser[]; error?: string } | null>(null);
  const [retry, setRetry] = useState(0), [notice, setNotice] = useState('');
  const cancelRef=useRef<()=>void>(()=>{});
  const cancelDraft=()=>{
    const discard=()=>{Keyboard.dismiss();onCancel();};
    if(JSON.stringify(draft)===JSON.stringify(initial)){discard();return;}
    Alert.alert('Metin düzenlemesini kapat?', 'Kaydetmek için Bitti’ye dokunabilirsin.', [
      {text:'Devam et',style:'cancel'}, {text:'Değişiklikleri bırak',style:'destructive',onPress:discard},
    ]);
  };
  useLayoutEffect(()=>{cancelRef.current=cancelDraft;});
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{cancelRef.current();return true;});return()=>sub.remove();},[]);
  const mention = activeMention(draft.text, selection), query = mention?.query;
  const patch = (value: Partial<TextLayer>) => setDraft(current => ({ ...current, ...value }));
  useEffect(() => {
    if (!query) return;
    const abort = new AbortController(); let alive = true;
    const timer = setTimeout(() => {
      searchMentionUsers(query, abort.signal).then(items => { if (alive) setResult({ query, items }); })
        .catch(error => { if (alive) setResult({ query, items: [], error: error.message || 'Arama yapılamadı.' }); });
    }, 180);
    return () => { alive = false; clearTimeout(timer); abort.abort(); };
  }, [query, retry]);
  const items = query && result?.query === query ? result.items : [];
  const loading = !!query && result?.query !== query;
  const error = query && result?.query === query ? result.error : null;
  function choose(user: MentionUser) {
    if (!mention) return;
    try {
      const next = insertMention(draft.text, draft.mentions || [], mention, user);
      patch({ text: next.text, mentions: next.mentions }); setSelection({ start: next.caret, end: next.caret }); setNotice(''); input.current?.focus();
      requestAnimationFrame(() => input.current?.setNativeProps({ selection: { start: next.caret, end: next.caret } }));
    } catch (error) { setNotice((error as Error).message); }
  }
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[s.root, { paddingTop: Math.max(insets.top, Math.min(top, insets.top + 8)) }]}>
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Metni iptal et" onPress={cancelDraft} style={s.icon}><Ionicons name="close" color="white" size={26} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Metni tamamla" disabled={!draft.text.trim()} onPress={() => onDone(draft)} style={s.done}><Text style={[s.label, { opacity: draft.text.trim() ? 1 : .3, fontWeight: '700' }]}>Bitti</Text></Pressable>
    </View>
    <View accessibilityRole="adjustable" accessibilityLabel="Metin boyutu" accessibilityValue={{ min: 25, max: 130, now: Math.round(draft.fontSize * 1000) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => patch({ fontSize: Math.max(.025, Math.min(.13, draft.fontSize + (event.nativeEvent.actionName === 'increment' ? .005 : -.005))) })} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={event => patch({ fontSize: .025 + .105 * (1 - Math.max(0, Math.min(180, event.nativeEvent.locationY)) / 180) })} onResponderMove={event => patch({ fontSize: .025 + .105 * (1 - Math.max(0, Math.min(180, event.nativeEvent.locationY)) / 180) })} style={s.verticalSize}><View pointerEvents="none" style={s.verticalTrack} /><View pointerEvents="none" style={[s.sizeKnob, { top: (1 - (draft.fontSize - .025) / .105) * 180 - 10 }]} /></View>
    <ScrollView style={s.stage} keyboardShouldPersistTaps="always" contentContainerStyle={s.stageContent}>
      <Text accessible={false} pointerEvents="none" allowFontScaling={false} onLayout={event => { const next=Math.max(52,Math.ceil(event.nativeEvent.layout.height)+4);setInputHeight(previous=>previous===next?previous:next); }} style={[fontStyle(draft.fontId), { position: 'absolute', opacity: 0, width: width * draft.width, fontSize: draft.fontSize * width, paddingHorizontal: width * 8 / 390, paddingVertical: width * 5 / 390 }]}>{draft.text + '\u200b'}</Text>
      <View style={{ width: width * draft.width }}>
        {!!draft.background && <View pointerEvents="none" style={StyleSheet.absoluteFill}><ObjectContent layer={{ ...draft, color: 'transparent' }} width={width} height={width * 16 / 9} /></View>}
      <TextInput ref={input} allowFontScaling={false} autoFocus multiline scrollEnabled={false} submitBehavior="newline" returnKeyType="default" autoCorrect={false} autoCapitalize="none" onSelectionChange={event => setSelection(event.nativeEvent.selection)} maxLength={800} placeholder="Bir şeyler yaz…" placeholderTextColor="#ffffff77" accessibilityLabel="Story metni" value={draft.text} onChangeText={text => {
        const next = changeMentionText(draft.text, text, draft.mentions); patch({ text, mentions: next.mentions }); setSelection({ start: next.caret, end: next.caret }); setNotice('');
      }} style={[fontStyle(draft.fontId), s.textInput, { width: width * draft.width, height: inputHeight, fontSize: draft.fontSize * width, textAlign: draft.alignment, color: draft.color, backgroundColor: 'transparent', paddingHorizontal: width * 8 / 390, paddingVertical: width * 5 / 390 }]} />
      </View>
    </ScrollView>
    {!!(notice || validationError) && <Text accessibilityLiveRegion="polite" style={s.notice}>{notice || validationError}</Text>}
    {mention ? <View style={[s.suggestions, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={s.searchTitle}><Text style={s.caption}>Kişi etiketle</Text>{loading && <ActivityIndicator color="#B55239" size="small" />}</View>
      <FlatList keyboardShouldPersistTaps="always" data={items} keyExtractor={item => item.id} style={{ maxHeight: 156 }} renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`@${item.username} etiketle`} onPress={() => choose(item)} style={s.person}>
        <View style={s.avatar}>{item.avatar ? <Image source={{ uri: item.avatar }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ionicons name="person" size={20} color="#ccc" />}</View>
        <View style={{ flex: 1 }}><Text numberOfLines={1} style={s.personHandle}>@{item.username}</Text><Text numberOfLines={1} style={s.personName}>{item.name}</Text></View><Ionicons name="add" color="white" size={22} />
      </Pressable>} ListEmptyComponent={!loading ? <Text style={s.notice}>{error || (query ? 'Kullanıcı bulunamadı.' : 'Kullanıcı adını yazmaya başla.')}</Text> : null} />
      {!!error && <Pressable accessibilityRole="button" onPress={() => { setResult(null); setRetry(value => value + 1); }} style={s.retry}><Text style={s.label}>Yeniden dene</Text></Pressable>}
    </View> : <View style={[s.controls, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {tray === 'fonts' ? <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ flexGrow: 0 }} contentContainerStyle={s.fonts}>{FONT_IDS.map((id, index) => <Pressable accessibilityRole="button" accessibilityLabel={`${FONT_NAMES[index]} font`} accessibilityState={{ selected: id === draft.fontId }} key={id} onPress={() => patch({ fontId: id })} style={[s.font, id === draft.fontId && s.fontSelected]}><Text style={[fontStyle(id), s.label, { fontSize: 15, color: id === draft.fontId ? '#111' : '#fff' }]}>{FONT_NAMES[index]}</Text></Pressable>)}</ScrollView> : <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ flexGrow: 0 }} contentContainerStyle={s.colorThumbs} snapToInterval={54} decelerationRate="fast">{TEXT_COLORS.map(color => <Pressable key={color} accessibilityRole="button" accessibilityLabel={`Metin rengi ${color}`} accessibilityState={{ selected: draft.color === color }} onPress={() => patch({ color })} style={[s.colorThumb, { backgroundColor: color }, draft.color === color && { borderColor: '#fff', borderWidth: 3 }]}>{draft.color === color && <Ionicons name="checkmark" size={22} color={color === '#FFFFFF' || color === '#F7D166' ? '#111' : '#fff'} />}</Pressable>)}</ScrollView>}
      <View style={s.toolbar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Font seçimi" accessibilityState={{ selected: tray === 'fonts' }} onPress={() => setTray('fonts')} style={[s.icon, tray === 'fonts' && s.activeTool]}><Text style={{ color: '#fff', fontSize: 25 }}>Aa</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Renk seçimi" accessibilityState={{ selected: tray === 'colors' }} onPress={() => setTray('colors')} style={[s.icon, tray === 'colors' && s.activeTool]}><LinearGradient colors={['#FA5252','#FFDC55','#52D488','#40B9F1','#9457EF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#fff' }} /></Pressable>

        <Pressable accessibilityRole="button" accessibilityLabel={`Metin hizalama: ${draft.alignment === 'left' ? 'sol' : draft.alignment === 'center' ? 'orta' : 'sağ'}`} onPress={() => patch({ alignment: draft.alignment === 'left' ? 'center' : draft.alignment === 'center' ? 'right' : 'left' })} style={s.icon}><View style={{ gap: 4, alignItems: draft.alignment === 'left' ? 'flex-start' : draft.alignment === 'right' ? 'flex-end' : 'center' }}>{[22, 15, 22].map((size, i) => <View key={i} style={{ width: size, height: 2, borderRadius: 1, backgroundColor: 'white' }} />)}</View></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Metin arka planı" onPress={() => patch({ background: !draft.background ? '#171717' : draft.background === '#171717' ? '#FFFFFF' : null })} style={s.icon}><Text style={[s.backgroundIcon, { backgroundColor: draft.background || 'transparent', color: draft.background === '#FFFFFF' ? '#171717' : '#fff' }]}>A</Text></Pressable>
            </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Kişiden bahset" onPress={() => {
        const prefix = draft.text.slice(0, selection.start), suffix = draft.text.slice(selection.end);
        const insertion = (prefix && !/\s$/.test(prefix) ? ' ' : '') + '@';
        const text = prefix + insertion + suffix;
        if (text.length > 800) return;
        patch({ text, mentions: changeMentionText(draft.text, text, draft.mentions).mentions });
        const caret = prefix.length + insertion.length; setSelection({ start: caret, end: caret }); input.current?.focus();
        requestAnimationFrame(() => input.current?.setNativeProps({ selection: { start: caret, end: caret } }));
      }} style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={[s.label, { fontSize: 16, fontWeight: '600' }]}>@ Bahset</Text></Pressable>
    </View>}
  </KeyboardAvoidingView>;
}
const s = StyleSheet.create({ toolbar: { marginHorizontal: 48, padding: 2, borderRadius: 12, backgroundColor: '#242424bb', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' }, activeTool: { backgroundColor: '#ffffff33', borderRadius: 10 }, colorThumbs: { paddingHorizontal: 16, gap: 10 }, colorThumb: { width: 44, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#ffffff44' }, verticalSize: { position: 'absolute', left: 0, top: '25%', width: 28, height: 180, zIndex: 5 }, verticalTrack: { position: 'absolute', left: 6, top: 0, bottom: 0, width: 3, borderRadius: 2, backgroundColor: '#ffffff66' }, sizeKnob: { position: 'absolute', left: -3, width: 17, height: 17, borderRadius: 9, backgroundColor: '#fff' }, root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#0007' }, header: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 }, headerTools: { flexDirection: 'row', gap: 8 }, icon: { minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, done: { minWidth: 52, height: 44, alignItems: 'center', justifyContent: 'center' }, backgroundIcon: { fontSize: 21, fontWeight: '700', borderWidth: 1, borderColor: '#ffffff66', borderRadius: 6, width: 29, textAlign: 'center' }, label: { color: 'white', fontSize: 14 }, stage: { flex: 1 }, stageContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 16 }, textInput: { borderRadius: 7, paddingHorizontal: 8, paddingVertical: 5, textAlignVertical: 'top' }, controls: { gap: 6, paddingTop: 4 }, sizeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 }, sizeTrack: { height: 3, width: 110, borderRadius: 2, backgroundColor: '#ffffff44', overflow: 'hidden' }, sizeFill: { height: '100%', backgroundColor: '#B55239' }, fonts: { gap: 8, paddingHorizontal: 16 }, font: { minWidth: 68, height: 34, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#ffffff08', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#ffffff22' }, fontSelected: { borderColor: '#fff', backgroundColor: '#fff' }, swatches: { flexGrow: 1, paddingHorizontal: 8, justifyContent: 'center' }, swatchHit: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' }, swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: '#ffffff77' }, swatchSelected: { borderWidth: 3, borderColor: '#B55239' }, suggestions: { backgroundColor: '#171717', borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 16 }, searchTitle: { height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, caption: { color: '#aaa', fontSize: 12, fontWeight: '600' }, person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 55 }, avatar: { width: 38, height: 38, borderRadius: 19, overflow: 'hidden', backgroundColor: '#35302e', alignItems: 'center', justifyContent: 'center' }, personHandle: { color: 'white', fontSize: 14, fontWeight: '600' }, personName: { color: '#aaa', fontSize: 12, marginTop: 2 }, notice: { color: '#ddd', fontSize: 12, textAlign: 'center', padding: 12 }, retry: { padding: 12, alignItems: 'center' } });
