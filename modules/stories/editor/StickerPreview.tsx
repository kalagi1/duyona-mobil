import { View, Text, StyleSheet } from 'react-native';
import type { StickerContent } from './model';
import { ObjectContent } from './SceneObject';
import { stickerSize } from './stickerPresentation';

export default function StickerPreview({ content }: { content: StickerContent }) {
  const bounds = stickerSize(content);
  const canvasWidth = 220 / bounds.width;
  return <View style={s.stage}>
    <Text style={s.caption}>STORY’DEKİ GÖRÜNÜM</Text>
    <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.preview}>
      <ObjectContent layer={{ id: 'sticker-preview', kind: 'sticker', content, ...bounds, transform: { x: .5, y: .5, scale: 1, rotation: 0 } }} width={canvasWidth} height={canvasWidth * 16 / 9} />
    </View>
  </View>;
}
const s = StyleSheet.create({
  stage: { backgroundColor: '#263735', borderRadius: 22, padding: 18, gap: 16, overflow: 'hidden' },
  caption: { color: '#C3D2CB', fontSize: 9, fontWeight: '700', letterSpacing: 1.8, textAlign: 'center' },
  preview: { minHeight: 76, alignItems: 'center', justifyContent: 'center' },
});
