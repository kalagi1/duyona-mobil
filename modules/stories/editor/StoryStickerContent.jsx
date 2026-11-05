import { useState } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { stickerAssetUri, stickerLabel } from './stickers';

export default function StoryStickerContent({ layer, ratio, onAssetLoad, onAssetError }) {
  const [failedUri, setFailedUri] = useState(null);
  const kind = layer.stickerType, data = layer.payload || {}, fontSize = (layer.fontSize || 44) * ratio;
  const avatar = stickerAssetUri(layer), visual = ['poll', 'question', 'quiz'].includes(kind);
  const text = { color: layer.color || '#242026', fontSize, lineHeight: fontSize * 1.25, fontWeight: '600', textAlign: 'center' };
  if (kind === 'emoji') return <View pointerEvents="none" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text allowFontScaling={false} style={{ fontSize, lineHeight: fontSize * 1.12, includeFontPadding: false }}>{data.label}</Text></View>;
  return <View pointerEvents="none" style={{ width: '100%', height: '100%', justifyContent: 'center', backgroundColor: layer.background || '#FFFFFF', borderRadius: 18 * ratio, paddingHorizontal: 24 * ratio, paddingVertical: 14 * ratio, overflow: 'hidden' }}>
    {visual ? <>
      <Text allowFontScaling={false} numberOfLines={3} style={text}>{data.question}</Text>
      {kind === 'question' ? <View style={{ marginTop: 16 * ratio, padding: 16 * ratio, backgroundColor: '#F6F2EF', borderRadius: 10 * ratio }}><Text allowFontScaling={false} style={{ color: '#7F6E65', textAlign: 'center', fontSize: 34 * ratio }}>Senin düşüncen?</Text></View> : <View style={{ marginTop: 14 * ratio, gap: 8 * ratio, ...(kind === 'poll' ? { flexDirection: 'row' } : {}) }}>
        {(data.options || []).map((option, index) => <View key={index} style={{ ...(kind === 'poll' ? { flex: 1 } : {}), minHeight: 64 * ratio, padding: 10 * ratio, borderRadius: 10 * ratio, backgroundColor: kind === 'quiz' && data.correctIndex === index ? '#E5F0E6' : '#F4F1EE', justifyContent: 'center' }}>
          <Text allowFontScaling={false} numberOfLines={2} style={{ color: '#40352F', textAlign: 'center', fontSize: 36 * ratio, lineHeight: 43 * ratio }}>{kind === 'quiz' ? `${String.fromCharCode(65 + index)} · ` : ''}{option}</Text>
        </View>)}
      </View>}
      <Text allowFontScaling={false} numberOfLines={1} style={{ color: '#897A72', fontSize: 27 * ratio, textAlign: 'center', marginTop: 12 * ratio }}>Görsel · {kind === 'question' ? 'Yanıt alınmaz' : 'Oy alınmaz'}</Text>
    </> : <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 * ratio }}>
      {kind === 'mention' && avatar && avatar !== failedUri ? <Image source={{ uri: avatar }} style={{ width: 80 * ratio, height: 80 * ratio, borderRadius: 40 * ratio }} contentFit="cover" transition={0}
        onLoad={() => onAssetLoad?.(layer.id)} onError={error => { setFailedUri(avatar); onAssetError?.(layer.id, error); }} /> : null}
      <Text allowFontScaling={false} numberOfLines={2} style={[text, { flexShrink: 1, ...(kind === 'location' ? { color: '#B55239' } : {}) }]}>{stickerLabel(layer)}</Text>
    </View>}
  </View>;
}
