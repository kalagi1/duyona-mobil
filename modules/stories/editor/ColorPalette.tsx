import { useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { storyHaptic } from '../feedback/haptics';
import { hexToHsv, hsvToHex, STORY_COLORS } from './colors';

export default function ColorPalette({ color, onColor }: { color: string; onColor: (value: string) => void }) {
  const [custom, setCustom] = useState(false), [storedHsv, setHsv] = useState(() => hexToHsv(color));
  const hsv = hsvToHex(storedHsv.h, storedHsv.s, storedHsv.v) === color.toUpperCase() ? storedHsv : hexToHsv(color);
  const [hexDraft, setHexDraft] = useState({ source: color, text: color });
  const hex = hexDraft.source === color ? hexDraft.text : color;
  const area = useRef({ width: 1, height: 1 }), hueWidth = useRef(1);
  function choose(value: string) { storyHaptic(); onColor(value); }
  function update(patch: Partial<typeof hsv>) {
    const next = { ...hsv, ...patch }; setHsv(next); onColor(hsvToHex(next.h, next.s, next.v));
  }
  function position(x: number, y: number) { update({ s: Math.max(0, Math.min(1, x / area.current.width)), v: 1 - Math.max(0, Math.min(1, y / area.current.height)) }); }
  return <View style={{ gap: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Özel renk seçici" accessibilityState={{ expanded: custom }} onPress={() => { storyHaptic(); setCustom(open => !open); }} style={{ padding: 5 }}>
        <LinearGradient colors={['#F44336', '#FFEB3B', '#4CAF50', '#2196F3', '#9C27B0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: 'white' }} />
      </Pressable>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>
        {STORY_COLORS.map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Renk ${value}`} accessibilityState={{ selected: color.toUpperCase() === value }} onPress={() => choose(value)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: value, borderWidth: color.toUpperCase() === value ? 3 : 1, borderColor: color.toUpperCase() === value ? '#B55239' : '#ffffff55' }} />
        </Pressable>)}
      </ScrollView>
    </View>
    {custom && <View style={{ gap: 10, paddingHorizontal: 12 }}>
      <View accessibilityLabel="Renk doygunluğu ve parlaklığı" onLayout={event => { area.current = event.nativeEvent.layout; }} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={e => position(e.nativeEvent.locationX, e.nativeEvent.locationY)} onResponderMove={e => position(e.nativeEvent.locationX, e.nativeEvent.locationY)} style={{ height: 96, borderRadius: 12, overflow: 'hidden', backgroundColor: hsvToHex(hsv.h, 1, 1) }}>
        <LinearGradient pointerEvents="none" colors={['#FFFFFF', '#FFFFFF00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', inset: 0 }} />
        <LinearGradient pointerEvents="none" colors={['#00000000', '#000000']} style={{ position: 'absolute', inset: 0 }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, width: 16, height: 16, marginLeft: -8, marginTop: -8, borderRadius: 8, borderWidth: 2, borderColor: 'white' }} />
      </View>
      <View onLayout={e => { hueWidth.current = Math.max(1, e.nativeEvent.layout.width); }} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={e => update({ h: Math.max(0, Math.min(359.99, e.nativeEvent.locationX / hueWidth.current * 360)) })} onResponderMove={e => update({ h: Math.max(0, Math.min(359.99, e.nativeEvent.locationX / hueWidth.current * 360)) })} accessibilityRole="adjustable" accessibilityLabel="Renk tonu" accessibilityValue={{ min: 0, max: 360, now: Math.round(hsv.h) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => update({ h: (hsv.h + (e.nativeEvent.actionName === 'increment' ? 10 : 350)) % 360 })} style={{ height: 28, justifyContent: 'center' }}>
        <LinearGradient pointerEvents="none" colors={['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF', '#FF0000']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 12, borderRadius: 6 }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: `${hsv.h / 360 * 100}%`, marginLeft: -3, width: 6, height: 24, borderRadius: 3, backgroundColor: 'white' }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: color, borderWidth: 1, borderColor: '#ffffff55' }} /><Text style={{ color: '#aaa' }}>HEX</Text><TextInput accessibilityLabel="Özel renk HEX kodu" value={hex} onChangeText={text => { const valid = /^#[0-9a-f]{6}$/i.test(text); setHexDraft({source:valid?text.toUpperCase():color,text}); if(valid) onColor(text.toUpperCase()); }} autoCapitalize="characters" autoCorrect={false} maxLength={7} style={{ flex: 1, color: 'white', minHeight: 44, fontSize: 15 }} /></View>
    </View>}
  </View>;
}
