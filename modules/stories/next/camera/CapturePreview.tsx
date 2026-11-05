/* eslint-disable react-hooks/immutability -- Expo Video exposes a mutable native player. */
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStoryFocused } from '../navigation/useStoryFocused';
import { composerLayout } from '../theme/layout';
import { STORY_NEXT as T } from '../theme/tokens';
import StoryIconButton from '../components/StoryIconButton';
import type { StoryDocument } from '../core/types';

function PreviewVideo({ uri, active, muted, paused, onReady, onError }: { uri: string; active: boolean; muted: boolean; paused: boolean; onReady(): void; onError(): void }) {
  const player = useVideoPlayer(uri, p => { p.loop = true; });
  useEffect(() => {
    const sub = player.addListener('statusChange', event => {
      if (event.status === 'readyToPlay') onReady();
      if (event.status === 'error') onError();
    });
    if (player.status === 'readyToPlay') onReady();
    return () => sub.remove();
  }, [player, onReady, onError]);
  useEffect(() => {
    player.muted = muted;
    if (active && !paused) player.play(); else player.pause();
  }, [player, active, paused, muted]);
  return <VideoView testID="stories-next-preview-video" player={player} contentFit="cover" nativeControls={false} surfaceType="textureView" style={StyleSheet.absoluteFill} />;
}

interface Props {
  document: StoryDocument;
  active: boolean;
  editorPending: boolean;
  onRetake(): void;
  onClose(): void;
  onNext(): void;
  onReturn(): void;
  verifyMedia(uri: string): Promise<boolean>;
}
export default function CapturePreview({ document, active: foreground, editorPending, onRetake, onClose, onNext, onReturn, verifyMedia }: Props) {
  const insets = useSafeAreaInsets(), window = useWindowDimensions(), focused = useStoryFocused();
  const active = foreground && focused, media = document.media, video = media.kind === 'video';
  const geometry = composerLayout(window.width, window.height, insets);
  const [exists, setExists] = useState(false), [ready, setReady] = useState(false), [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false), [muted, setMuted] = useState(media.muted);
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let current = true;
    if (active) void verifyMedia(media.uri).then(valid => {
      if (current) { setExists(valid); setFailed(!valid); }
    }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [active, media.uri, verifyMedia]);
  useEffect(() => { const animation = Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }); animation.start(); return () => animation.stop(); }, [opacity]);
  const loaded = useCallback(() => setReady(true), []), error = useCallback(() => { setFailed(true); setReady(false); }, []);
  return <Animated.View testID="stories-next-capture-preview" style={[styles.root, { opacity }]}>
    <View testID="stories-next-stage" style={[styles.stage, { top: geometry.top, width: geometry.stageWidth, height: geometry.stageHeight }]}>
      {exists && !failed && (video ? <PreviewVideo uri={media.uri} active={active} paused={paused} muted={muted} onReady={loaded} onError={error} /> : <Image testID="stories-next-preview-photo" source={{ uri: media.uri }} contentFit="cover" style={StyleSheet.absoluteFill} onLoad={loaded} onError={error} />)}
      {!ready && !failed && <View style={styles.loading}><ActivityIndicator color={T.foreground} /></View>}
      {failed && <View style={styles.loading}><Text accessibilityRole="alert" style={styles.copy}>Çekim dosyası açılamadı. Yeniden çekebilirsin.</Text></View>}
    </View>
    <View style={[styles.header, { top: insets.top + 4, left: insets.left + 8, right: insets.right + 8 }]}>
      <StoryIconButton label={editorPending ? 'Önizlemeye dön' : 'Yeniden çek'} icon="chevron-back" onPress={editorPending ? onReturn : onRetake} />
      <View style={styles.flex} />
      {video && <>
        <StoryIconButton label={paused ? 'Videoyu oynat' : 'Videoyu duraklat'} icon={paused ? 'play-outline' : 'pause-outline'} disabled={!ready || failed} onPress={() => setPaused(value => !value)} />
        <StoryIconButton label={muted ? 'Video sesini aç' : 'Video sesini kapat'} icon={muted ? 'volume-mute-outline' : 'volume-high-outline'} disabled={!media.capture?.hasAudio || failed} onPress={() => setMuted(value => !value)} />
      </>}
      <StoryIconButton label="Hikâyeyi kapat" icon="close" onPress={onClose} />
    </View>
    <View style={[styles.footer, { bottom: insets.bottom + 16, left: insets.left + 20, right: insets.right + 20 }]}>
      {editorPending ? <><Text style={styles.copy}>Editör henüz kullanıma hazır değil. Çekimin bu oturumda korunuyor.</Text><Pressable accessibilityRole="button" onPress={onReturn} style={styles.next}><Text style={styles.action}>Önizlemeye dön</Text></Pressable></> : <>
        <Pressable accessibilityRole="button" accessibilityLabel="Çekimi yeniden yap" onPress={onRetake} style={styles.secondary}><Text style={styles.action}>Yeniden çek</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Çekimle devam et" disabled={!ready || failed || !active} onPress={onNext} style={[styles.next, (!ready || failed || !active) && styles.dim]}><Text style={styles.action}>İleri</Text></Pressable>
      </>}
    </View>
  </Animated.View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.background }, stage: { position: 'absolute', alignSelf: 'center', overflow: 'hidden' },
  header: { position: 'absolute', flexDirection: 'row', alignItems: 'center' }, flex: { flex: 1 },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 24 },
  footer: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  copy: { flexShrink: 1, color: T.foreground, fontSize: 13, lineHeight: 20, textAlign: 'center', textShadowColor: '#000000', textShadowRadius: 4 },
  action: { color: T.foreground, fontSize: 14, fontWeight: '600' }, secondary: { minHeight: 44, justifyContent: 'center' },
  next: { minHeight: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: T.brand, justifyContent: 'center' }, dim: { opacity: .35 },
});
