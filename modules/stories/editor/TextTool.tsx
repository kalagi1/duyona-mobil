import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS, FONT_IDS, type TextLayer } from './tools';
import { fontStyle } from './fonts';
export function Swatches({ color, onColor }: { color: string; onColor: (color: string) => void }) {
  return <View style={s.row}>{COLORS.map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Renk ${value}`} accessibilityState={{ selected: color === value }} onPress={() => onColor(value)} style={{ padding: 4 }}><View style={{ width: 23, height: 23, borderRadius: 12, backgroundColor: value, borderWidth: color === value ? 3 : 1, borderColor: color === value ? '#B55239' : '#aaa' }} /></Pressable>)}</View>;
}
export default function TextTool({ initial, width, top, onDone, onCancel }: { initial: TextLayer; width: number; top: number; onDone: (layer: TextLayer) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(initial);
  const patch = (value: Partial<TextLayer>) => setDraft(current => ({ ...current, ...value }));
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[StyleSheet.absoluteFill, { backgroundColor: '#0005', paddingTop: top }]}>
    <View style={s.header}><Pressable accessibilityLabel="Metni iptal et" onPress={onCancel}><Text style={s.label}>İptal</Text></Pressable>
      <Pressable accessibilityLabel="Metin hizalama" onPress={() => patch({ alignment: draft.alignment === 'left' ? 'center' : draft.alignment === 'center' ? 'right' : 'left' })}><Text style={s.label}>{draft.alignment === 'left' ? '≡ Sol' : draft.alignment === 'center' ? '≡ Orta' : '≡ Sağ'}</Text></Pressable>
      <Pressable accessibilityLabel="Metin arka planı" onPress={() => patch({ background: !draft.background ? '#171717' : draft.background === '#171717' ? '#FFFFFF' : null })}><Text style={[s.label, { backgroundColor: draft.background || 'transparent', color: draft.background === '#FFFFFF' ? '#171717' : '#fff', padding: 5, borderRadius: 4 }]}>A▣</Text></Pressable>
      <Pressable accessibilityLabel="Metni tamamla" disabled={!draft.text.trim()} onPress={() => onDone({ ...draft, text: draft.text.trim() })}><Text style={[s.label, { opacity: draft.text.trim() ? 1 : .3, fontWeight: '700' }]}>Bitti</Text></Pressable></View>
    <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}>
      <TextInput autoFocus multiline maxLength={800} placeholder="Bir şeyler yaz…" placeholderTextColor="#ffffff77" accessibilityLabel="Story metni" value={draft.text} onChangeText={text => patch({ text })} style={[fontStyle(draft.fontId), { width: width * draft.width, fontSize: draft.fontSize * width, textAlign: draft.alignment, color: draft.color, backgroundColor: draft.background || 'transparent', borderRadius: 7, padding: 8 }]} />
    </ScrollView>
    <View style={s.controls}>
      <View style={s.row}><Pressable accessibilityLabel="Yazıyı küçült" onPress={() => patch({ fontSize: Math.max(.025, draft.fontSize - .005) })} style={s.step}><Text style={s.label}>A−</Text></Pressable><Text style={s.label}>{Math.round(draft.fontSize * 1080)}</Text><Pressable accessibilityLabel="Yazıyı büyüt" onPress={() => patch({ fontSize: Math.min(.13, draft.fontSize + .005) })} style={s.step}><Text style={s.label}>A+</Text></Pressable></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>{FONT_IDS.map((id, index) => <Pressable accessibilityLabel={`${['Klasik', 'Modern', 'Serif', 'Daktilo', 'El yazısı'][index]} font`} accessibilityState={{ selected: id === draft.fontId }} key={id} onPress={() => patch({ fontId: id })} style={[s.font, { borderColor: id === draft.fontId ? '#B55239' : '#ffffff44' }]}><Text style={[fontStyle(id), s.label]}>Aa</Text></Pressable>)}</ScrollView>
      <Swatches color={draft.color} onColor={color => patch({ color })} />
    </View>
  </KeyboardAvoidingView>;
}
const s = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }, label: { color: 'white', fontSize: 15 }, controls: { backgroundColor: '#0008', gap: 12, paddingVertical: 12 }, font: { width: 53, height: 42, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' }, step: { padding: 10 } });
