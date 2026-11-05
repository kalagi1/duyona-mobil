import { STORY } from '../theme';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, AppState, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Modal from "../../../app/components/AppModal";
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { storyMediaLibrary } from './useStoryMediaLibrary';
import { formatMediaDuration } from './selection';
import { previewTransform } from './previewTransition';

function VideoPreview({ uri, poster, assetId, playing }) {
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);
  const player = useVideoPlayer(uri, video => { video.loop = true; });
  useEffect(() => {
    if (playing) player.play(); else player.pause();
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') player.pause();
    });
    // useVideoPlayer releases and stops the native player on unmount.
    return () => subscription.remove();
  }, [player, playing]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- Expo's native player exposes mutable properties.
    player.muted = muted;
  }, [player, muted]);
  return <>
    <VideoView player={player} style={s.media} contentFit="contain" surfaceType="textureView" nativeControls allowsPictureInPicture={false} onFirstFrameRender={() => setReady(true)} />
    {!ready && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={{ uri: poster }} recyclingKey={assetId} style={s.media} contentFit="contain" transition={0} />
      <ActivityIndicator style={s.loading} color="#fff" />
    </View>}
    <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Sesi aç' : 'Sesi kapat'} onPress={() => setMuted(value => !value)} style={s.sound}>
      <Ionicons name={muted ? 'volume-mute-outline' : 'volume-high-outline'} size={22} color="#fff" />
    </Pressable>
  </>;
}

function PreviewStage({ asset, playing, inline, origin, target, reducedMotion, onReady }) {
  const [resolved, setResolved] = useState(null);
  const [error, setError] = useState('');
  const [photoReady, setPhotoReady] = useState(false);
  const [motion] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!inline) return;
    if (!playing) { motion.setValue(1); return; }
    const animation = Animated.timing(motion, { toValue: 1, duration: reducedMotion ? 0 : 180, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [inline, motion, reducedMotion, playing]);
  useEffect(() => {
    let active = true;
    storyMediaLibrary.resolve(asset).then(result => {
      if (active) { setResolved(result); onReady(asset.id); }
    }).catch(reason => { if (active) setError(reason.message || 'Önizleme açılamadı.'); });
    return () => { active = false; };
  }, [asset, onReady]);
  // This stage is keyed by the displayed asset. Old decoders, callbacks and
  // animations are disposed together; there is never a crossfade between assets.
  const [from] = useState(() => previewTransform(origin, target));
  const poster = asset.thumbnailUri || asset.uri;
  return <Animated.View testID={`story-preview-stage-${asset.id}`} style={[s.stage, inline && {
    opacity: motion.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }),
    transform: [
      { translateX: motion.interpolate({ inputRange: [0, 1], outputRange: [from.x, 0] }) },
      { translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [from.y, 0] }) },
      { scale: motion.interpolate({ inputRange: [0, 1], outputRange: [from.scale, 1] }) },
    ],
  }]}>
    {resolved?.type === 'video' ? <VideoPreview uri={resolved.uri} poster={poster} assetId={asset.id} playing={playing} /> : <>
      <Image source={{ uri: poster }} recyclingKey={asset.id} style={s.fill} contentFit="contain" cachePolicy="memory-disk" transition={0} />
      {resolved && <Image source={{ uri: resolved.uri }} recyclingKey={`${asset.id}:original`} style={[s.fill, !photoReady && s.hidden]} contentFit="contain" cachePolicy="memory-disk" transition={0}
        onLoad={() => setPhotoReady(true)} onError={() => setError('Fotoğraf yüklenemedi. Tekrar deneyebilirsin.')} />}
    </>}
    {!resolved && !error && <ActivityIndicator style={s.loading} color="#fff" />}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </Animated.View>;
}

export default function StoryMediaPreview({ asset, onClose, onChoose, selected = false, busy = false, chooseLabel, inline = false, previewHeight, origin }) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [shown, setShown] = useState(asset);
  const [readyId, setReadyId] = useState(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [target, setTarget] = useState(() => ({ x: insets.left, y: insets.top + 104, width: window.width - insets.left - insets.right, height: previewHeight || window.height - insets.top - insets.bottom - 52 }));
  const stageRef = useRef(null);
  const requested = useRef(asset.id);
  const displayed = useRef(asset.id);
  useEffect(() => { requested.current = asset.id; }, [asset.id]);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReducedMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => { active = false; subscription.remove(); };
  }, []);
  const onReady = useCallback(id => setReadyId(id), []);
  const replacing = shown.id !== asset.id;
  const commit = () => {
    if (requested.current === asset.id && displayed.current !== asset.id) {
      displayed.current = asset.id;
      setReadyId(null);
      setShown(asset);
    }
  };
  const content = <View style={[s.root, inline ? s.inline : { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
    {!inline && <StatusBar style="light" />}
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Önizlemeyi kapat" disabled={busy} onPress={onClose} style={s.icon}><Ionicons name="close" size={25} color="#fff" /></Pressable>
      <Text style={s.title}>{asset.mediaType === 'video' ? `Video · ${formatMediaDuration(asset.duration)}` : 'Fotoğraf'}</Text>
      {onChoose ? <Pressable accessibilityRole="button" accessibilityLabel={chooseLabel || "Önizlenen medyayı seç"} disabled={busy || replacing || readyId !== asset.id} onPress={onChoose} style={[s.choose, (busy || replacing || readyId !== asset.id) && { opacity: 0.4 }]}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={s.chooseText}>{chooseLabel || (selected ? 'Seçildi' : 'Seç')}</Text>}</Pressable> : <View style={s.icon} />}
    </View>
    <View ref={stageRef} pointerEvents={replacing ? "none" : "auto"} style={[s.stage, inline && { flex: 0, height: previewHeight }]} onLayout={() => {
      stageRef.current?.measureInWindow((x, y, width, height) => setTarget({ x, y, width, height }));
    }}>
      <PreviewStage key={shown.id} asset={shown} playing={!replacing} inline={inline} origin={origin} target={target} reducedMotion={reducedMotion} onReady={onReady} />
      {replacing && <Image key={asset.id} testID="story-preview-candidate" pointerEvents="none" accessible={false}
        source={{ uri: asset.thumbnailUri || asset.uri }} recyclingKey={asset.id} style={[s.fill, s.hidden]}
        contentFit="contain" cachePolicy="memory-disk" transition={0} onLoad={commit} onError={commit} />}
    </View>
  </View>;
  return inline ? content : <Modal visible animationType="fade" onRequestClose={busy ? undefined : onClose} presentationStyle="fullScreen">{content}</Modal>;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: STORY.media },
  inline: { flex: 0, overflow: 'hidden' },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  icon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  title: { color: '#fff', fontSize: 14, fontWeight: '600' },
  choose: { minHeight: 44, minWidth: 56, paddingHorizontal: 18, borderRadius: 22, backgroundColor: STORY.brand, justifyContent: 'center', alignItems: 'center' },
  chooseText: { color: STORY.white, fontSize: 14, fontWeight: '600' },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  hidden: { opacity: 0 },
  stage: { flex: 1, width: '100%', justifyContent: 'center', alignItems: 'center' },
  media: { width: '100%', height: '100%' },
  loading: { position: 'absolute', alignSelf: 'center', top: '50%' },
  error: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#000B', color: '#fff', padding: 12, textAlign: 'center', lineHeight: 20 },
  sound: { position: 'absolute', top: 12, right: 16, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0009', borderRadius: 22 },
});
