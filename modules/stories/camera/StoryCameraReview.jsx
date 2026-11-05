import { STORY } from '../theme';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import StoryScene from '../editor/StoryScene';
import { createStoryDocument } from '../core/document';
import { storySceneLayout } from '../../../app/src/lib/storyLayout.js';

function RecordedVideo({ asset, onMetadata, onReady, onError, active, muted }) {
  const player = useVideoPlayer(asset.uri, video => { video.loop = true; });
  useEffect(() => {
    const metadata = event => {
      const size = event.videoTracks?.[0]?.size || player.videoTrack?.size;
      onMetadata(asset.uri, { duration: Math.round((event.duration || player.duration || asset.duration / 1000) * 1000), ...(size ? { width: size.width, height: size.height } : {}) });
    };
    const loaded = player.addListener('sourceLoad', metadata);
    const status = player.addListener('statusChange', event => {
      if (event.status === 'readyToPlay') { metadata({}); onReady(); }
      if (event.status === 'error') onError('Video önizlemesi açılamadı. Tekrar çekebilirsin.');
    });
    if (player.status === 'readyToPlay') { metadata({}); onReady(); }
    const background = AppState.addEventListener('change', value => { if (value !== 'active') player.pause(); });
    return () => { loaded.remove(); status.remove(); background.remove(); };
  }, [player, asset.uri, asset.duration, onMetadata, onReady, onError]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- Expo Video exposes mutable native playback properties.
    player.muted = muted;
    if (active) player.play(); else player.pause();
  }, [player, active, muted]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="fill" nativeControls allowsPictureInPicture={false} />;

}

export default function StoryCameraReview({ asset, session, insets, active, transferring, error }) {
  const window = useWindowDimensions();
  const scene = storySceneLayout(window).scene;
  const [baseDocument] = useState(() => createStoryDocument(asset));
  const document = useMemo(() => ({ ...baseDocument, media: { ...baseDocument.media, uri: asset.uri, type: asset.type, width: asset.width || 0, height: asset.height || 0, durationMs: asset.duration || 0, fit: asset.fit || baseDocument.media.fit, crop: asset.crop || baseDocument.media.crop, transform: { ...baseDocument.media.transform, ...asset.transform } } }), [baseDocument, asset]);
  const [loaded, setLoaded] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [muted, setMuted] = useState(false);
  const onLoaded = useCallback(() => setLoaded(true), []);
  return <View style={s.root}>
    <View style={[s.scene, scene]} testID="story-review-scene">
      <StoryScene document={document} width={scene.width} onMediaLoad={onLoaded} onMediaError={() => setPreviewError('Fotoğraf önizlemesi açılamadı. Tekrar çekebilirsin.')} videoContent={asset.type === 'video' ? <RecordedVideo asset={asset} onMetadata={session.updateVideoMetadata} onReady={onLoaded} onError={setPreviewError} active={active && !transferring} muted={muted} /> : null} />
      {!loaded && !previewError && <View pointerEvents="none" style={s.loading}><ActivityIndicator color="#fff" /></View>}
    </View>
    {asset.type === 'video' && <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Önizleme sesini aç' : 'Önizleme sesini kapat'} onPress={() => setMuted(value => !value)} style={[s.sound, { top: Math.max(insets.top + 60, scene.top + 12), right: Math.max(insets.right || 0, 12) + 8 }]}><Ionicons name={muted ? 'volume-mute-outline' : 'volume-high-outline'} size={22} color="#fff" /></Pressable>}
    <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      {!!(previewError || error) && <Text accessibilityRole="alert" style={s.error}>{previewError || error}</Text>}
      <View style={s.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel="Tekrar çek" disabled={transferring} onPress={session.retake} style={s.button}><Ionicons name="refresh-outline" size={20} color="#fff" /><Text style={s.label}>Tekrar çek</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Çekilen medyayı kullan" disabled={!loaded || !!previewError || transferring || !active} onPress={session.confirm} style={[s.use, (!loaded || previewError || transferring || !active) && s.disabled]}>{transferring ? <ActivityIndicator color="#fff" /> : <><Text style={s.label}>Düzenle</Text><Ionicons name="arrow-forward" size={19} color="#fff" /></>}</Pressable>
      </View>
    </View>
  </View>;
}
const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: '#000' },
  scene: { position: 'absolute', overflow: 'hidden', borderRadius: 0 },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  sound: { position: 'absolute', top: '16%', right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: '#0007', alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 20, paddingTop: 12, backgroundColor: STORY.glass },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16 },
  button: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  use: { minHeight: 46, borderRadius: 23, backgroundColor: '#B55239', paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  label: { color: '#fff', fontSize: 14, fontWeight: '600' },
  error: { color: '#FFDCD0', fontSize: 13, lineHeight: 20, textAlign: 'center', marginBottom: 10 },
  disabled: { opacity: 0.4 },
});
