import { useEffect, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
export default function StickerTrayHandle({ onOpen, disabled }: { onOpen: () => void; disabled: boolean }) {
  const input = useRef({ onOpen, disabled });
  useEffect(() => { input.current = { onOpen, disabled }; },[onOpen,disabled]);
  // Stored callbacks run only on touch events.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !input.current.disabled,
    onPanResponderRelease: (_, gesture) => {
      if (input.current.disabled) return;
      if ((gesture.dy < -24 && -gesture.dy > Math.abs(gesture.dx)*1.2) || Math.hypot(gesture.dx,gesture.dy)<8) input.current.onOpen();
    },
  }));
  return <View {...pan.panHandlers} accessible accessibilityRole="button" accessibilityLabel="Çıkartmaları aç" accessibilityHint="Yukarı kaydır veya dokun" accessibilityState={{ disabled }} onAccessibilityAction={() => { if (!disabled) onOpen(); }} accessibilityActions={[{ name: 'activate', label: 'Çıkartmaları aç' }]} style={s.handle}><View pointerEvents="none" style={s.line}/></View>;
}
const s = StyleSheet.create({ handle: { width: 100, height: 44, alignItems: 'center', justifyContent: 'center', gap: 3 }, line: { width: 31, height: 3, borderRadius: 2, backgroundColor: '#ffffff99' } });
