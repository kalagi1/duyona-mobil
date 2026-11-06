import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { WidgetContent, WidgetTone } from './model';
import { newLayerId } from './tools';
import { emojiValue } from './stickerPresentation';
import { validWidget } from '../stickers/widgets';
import { storyHaptic } from '../feedback/haptics';
import StickerPreview from './StickerPreview';
import { STICKER_STUDIO as S, WIDGET_PROMPTS } from './stickerStudio';
import { STORY_UI } from '../config';

export default function WidgetForm({ kind, initial, onDone }: { kind: WidgetContent['kind']; initial?: WidgetContent; onDone: (content: WidgetContent) => void }) {
  const [label, setLabel] = useState(initial?.label || ''), [tone, setTone] = useState<WidgetTone>(initial?.tone || 'paper');
  const [options, setOptions] = useState(initial?.kind === 'poll' ? [...initial.options] : [{ id: 'option-1', label: '' }, { id: 'option-2', label: '' }]);
  const [emoji, setEmoji] = useState(initial?.kind === 'slider' ? initial.emoji : '❤️');
  const [date, setDate] = useState(() => initial?.kind === 'countdown' ? new Date(initial.endsAt) : new Date(Date.now() + 3600000));
  const [picker, setPicker] = useState<'date' | 'time' | null>(null), [error, setError] = useState('');
  function content(preview = false): WidgetContent {
    const base = { label: label.trim() || (preview ? WIDGET_PROMPTS[kind] : ''), tone };
    if (kind === 'poll') return { ...base, kind, options: options.map((o, i) => ({ ...o, label: o.label.trim() || (preview ? `Seçenek ${i + 1}` : '') })) };
    if (kind === 'slider') {
      let value = emoji;
      if (preview) { try { value = emojiValue(emoji); } catch { value = '❤️'; } }
      else value = emojiValue(emoji);
      return { ...base, kind, emoji: value };
    }
    if (kind === 'countdown') return { ...base, kind, endsAt: date.toISOString() };
    return { ...base, kind };
  }
  function commit() {
    try {
      const value = content();
      if (!validWidget(value)) throw Error('Başlığı ve sticker alanlarını tamamla.');
      if (kind === 'countdown' && date.getTime() <= Date.now()) throw Error('Gelecek bir tarih ve saat seç.');
      storyHaptic('success'); onDone(value);
    } catch (e) { storyHaptic('error'); setError((e as Error).message); }
  }
  return <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={s.form}>
    <StickerPreview content={content(true)} />
    <Text style={s.caption}>{kind === 'countdown' ? 'BİR İSİM VER' : 'SÖZ SENDE'}</Text>
    <TextInput accessibilityLabel="Sticker başlığı" placeholder={WIDGET_PROMPTS[kind]} placeholderTextColor={S.muted} keyboardAppearance="dark" maxLength={120} value={label} onChangeText={value => { setLabel(value); setError(''); }} style={s.input} />
    {kind === 'poll' && <View style={s.group}>
      <Text style={s.caption}>SEÇENEKLER</Text>
      {options.map((o, i) => <View key={o.id} style={s.option}>
        <Text style={s.optionNumber}>{String(i + 1).padStart(2, '0')}</Text>
        <TextInput accessibilityLabel={`${i + 1}. seçenek`} placeholder={`Seçenek ${i + 1}`} keyboardAppearance="dark" placeholderTextColor={S.muted} maxLength={60} value={o.label} onChangeText={text => { setError(''); setOptions(items => items.map((item, n) => n === i ? { ...item, label: text } : item)); }} style={s.optionInput} />
        {options.length > 2 && <Pressable accessibilityRole="button" accessibilityLabel={`${i + 1}. seçeneği kaldır`} style={s.remove} onPress={() => { storyHaptic(); setOptions(items => items.filter((_, n) => n !== i)); }}><Text style={s.removeText}>×</Text></Pressable>}
      </View>)}
      {options.length < 4 && <Pressable accessibilityRole="button" accessibilityLabel="Seçenek ekle" onPress={() => { storyHaptic(); setOptions(items => [...items, { id: `option-${newLayerId()}`, label: '' }]); }} style={s.addOption}><Text style={s.accent}>Seçenek ekle</Text></Pressable>}
    </View>}
    {kind === 'slider' && <View style={s.group}>
      <Text style={s.caption}>TEPKİNİN EMOJİSİ</Text>
      <View style={s.emojiRow}><TextInput accessibilityLabel="Kaydırıcı emojisi" keyboardAppearance="dark" value={emoji} onChangeText={value => { setEmoji(value); setError(''); }} maxLength={32} style={[s.input, s.emoji]} /><Text style={[s.hint, { flex: 1 }]}>Dokun, klavyenden sana ait bir emoji seç.</Text></View>
    </View>}
    {kind === 'countdown' && <View style={s.group}>
      <Text style={s.caption}>NE ZAMAN?</Text>
      <View style={s.dateRow}>{(['date', 'time'] as const).map(mode => <Pressable key={mode} accessibilityRole="button" accessibilityState={{ expanded: picker === mode }} accessibilityLabel={mode === 'date' ? 'Geri sayım tarihi' : 'Geri sayım saati'} onPress={() => { storyHaptic(); setPicker(mode); }} style={[s.date, picker === mode && s.dateSelected]}><Text style={s.hint}>{mode === 'date' ? 'Tarih' : 'Saat'}</Text><Text style={s.dateText}>{mode === 'date' ? date.toLocaleDateString('tr-TR') : date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</Text></Pressable>)}</View>
      {picker && <><DateTimePicker value={date} mode={picker} minimumDate={picker === 'date' ? new Date() : undefined} onChange={(_, value) => { if (Platform.OS !== 'ios') setPicker(null); if (value) { setDate(value); setError(''); } }} themeVariant="dark" />{Platform.OS === 'ios' && <Pressable accessibilityRole="button" onPress={() => { storyHaptic(); setPicker(null); }} style={s.addOption}><Text style={s.accent}>Tarihi uygula</Text></Pressable>}</>}
    </View>}
    <Text style={s.caption}>GÖRÜNÜM</Text>
    <View style={s.tones}>{(['paper', 'brand', 'dark'] as const).map((value, i) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Sticker teması ${value}`} accessibilityState={{ selected: tone === value }} onPress={() => { storyHaptic(); setTone(value); }} style={[s.tone, tone === value && s.toneSelected]}><View style={[s.toneDot, { backgroundColor: value === 'paper' ? '#FFFFFF' : value === 'brand' ? '#B55239' : '#171717' }]} /><Text style={[s.hint, tone === value && s.toneLabel]}>{['Kâğıt', 'Toprak', 'Gece'][i]}</Text></Pressable>)}</View>
    {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel="Etkileşimli sticker ekle" onPress={commit} style={({ pressed }) => [s.done, pressed && { opacity: .8 }]}><Text style={s.doneText}>{initial ? 'Değişiklikleri uygula' : 'Story’ye ekle'}</Text></Pressable>
  </ScrollView>;
}
const s = StyleSheet.create({
  form: { paddingBottom: 20, gap: 12 }, group: { gap: 9, marginTop: 6 },
  caption: { color: S.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.6, marginTop: 5 },
  input: { color: S.ink, backgroundColor: S.input, borderWidth: 1, borderColor: S.border, borderRadius: STORY_UI.cardRadius, minHeight: 54, padding: 15, fontSize: 16 },
  option: { flexDirection: 'row', alignItems: 'center', backgroundColor: S.input, borderRadius: 15, paddingLeft: 15 },
  optionNumber: { color: S.accent, fontSize: 11, fontWeight: '700', width: 28 }, optionInput: { flex: 1, minHeight: 50, paddingVertical: 13, paddingRight: 12, color: S.ink, fontSize: 15 },
  remove: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }, removeText: { color: S.muted, fontSize: 24 }, addOption: { minHeight: 44, justifyContent: 'center', alignItems: 'center' }, accent: { color: S.accent, fontSize: 13, fontWeight: '600' },
  hint: { color: S.muted, fontSize: 12, lineHeight: 18 }, emojiRow: { flexDirection: 'row', gap: 16, alignItems: 'center' }, emoji: { fontSize: 32, width: 88, textAlign: 'center' },
  dateRow: { flexDirection: 'row', gap: 10 }, date: { flex: 1, padding: 15, backgroundColor: S.input, borderRadius: 16, gap: 6, borderWidth: 1, borderColor: S.border }, dateSelected: { borderColor: S.accent }, dateText: { color: S.ink, fontSize: 17, fontWeight: '600' },
  tones: { flexDirection: 'row', gap: 8 }, tone: { flex: 1, minHeight: 50, borderRadius: 15, backgroundColor: S.card, borderWidth: 1, borderColor: S.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, toneSelected: { borderColor: S.accent, backgroundColor: '#F0B59F0D' }, toneDot: { width: 17, height: 17, borderRadius: 9, borderWidth: 1, borderColor: '#FFFFFF33' }, toneLabel: { color: S.ink },
  error: { color: S.accent, fontSize: 13 }, done: { minHeight: 54, borderRadius: STORY_UI.cardRadius, backgroundColor: S.ink, alignItems: 'center', justifyContent: 'center', marginTop: 4 }, doneText: { color: '#182021', fontSize: 15, fontWeight: '700' },
});
