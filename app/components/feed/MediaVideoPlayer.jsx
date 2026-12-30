import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatAudioClock } from '../../src/lib/feedPresentation';
import { MediaButton } from './MediaControls';

function setMuted(player, muted) { player.muted = muted; }
function seek(player, seconds) { player.currentTime = Math.max(0, seconds); }

function Player({ uri, muted, poster, blocked, onRetry, onDimensions, onHoldChange, onPlayerReady, controlsHidden = false, externalGestures = false }) {
  const [paused, setPaused] = useState(false);
  const player = useVideoPlayer(uri, instance => { instance.loop = true; instance.muted = muted; instance.timeUpdateEventInterval = 0.25; });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const source = useEvent(player, 'sourceLoad', { duration: player.duration || 0 });
  const [firstFrame, setFirstFrame] = useState(false);
  const heldRef = useRef(false);
  const size = player.videoTrack?.size || source.availableVideoTracks?.[0]?.size;
  useEffect(() => {
    if (size?.width > 0 && size?.height > 0) onDimensions?.(size.width, size.height);
  }, [size?.width, size?.height, onDimensions]);
  useEffect(() => {
    onPlayerReady?.({ player, setPaused });
    return () => onPlayerReady?.(null);
  }, [player, onPlayerReady]);
  useEffect(() => () => onHoldChange?.(false), [onHoldChange]);
  useEffect(() => { setMuted(player, muted); }, [player, muted]);
  useEffect(() => {
    if (paused || blocked) player.pause();
    else if (status === 'readyToPlay') player.play();
  }, [player, status, paused, blocked]);
  const loading = status === 'idle' || status === 'loading' || (!firstFrame && status !== 'error');
  return <View style={styles.fill}>
    <VideoView player={player} surfaceType="textureView" style={styles.fill} contentFit="contain" nativeControls={false} onFirstFrameRender={() => setFirstFrame(true)} />
    {!firstFrame && poster && <Image pointerEvents="none" source={{ uri: poster }} style={styles.fill} resizeMode="contain" />}
    {!externalGestures && <Pressable accessibilityRole="button" accessibilityLabel={paused ? 'Videoyu oynat' : 'Videoyu duraklat'} style={styles.fill}
      accessibilityHint="Basılı tuttuğunda yazılar ve kontroller gizlenir."
      delayLongPress={250}
      onPressIn={() => { heldRef.current = false; }}
      onLongPress={() => { heldRef.current = true; onHoldChange?.(true); }}
      onPressOut={() => onHoldChange?.(false)}
      onPress={() => { if (!heldRef.current) setPaused(value => !value); }} />}
    <View pointerEvents={controlsHidden ? "none" : "box-none"} accessibilityElementsHidden={controlsHidden} importantForAccessibility={controlsHidden ? "no-hide-descendants" : "auto"} style={[styles.fill, controlsHidden && { opacity: 0 }]}>
    {loading && <View pointerEvents="none" style={styles.center}><ActivityIndicator size="large" color="#FFFFFF" /></View>}
    {status === 'error' && <View style={styles.center}>
      <Text accessibilityRole="alert" style={styles.error}>Video yüklenemedi.</Text>
      <MediaButton icon="refresh" label="Videoyu yeniden yükle" onPress={onRetry} />
    </View>}
    {!isPlaying && !loading && status !== 'error' && <View pointerEvents="box-none" style={styles.center}>
      <MediaButton icon="play" label="Videoyu oynat" onPress={() => { setPaused(false); player.play(); }} />
    </View>}

    </View>
  </View>;
}

export function MediaVideoControls({ playback, muted, onMute, blocked }) {
  const { player, setPaused } = playback;
  const [seekWidth, setSeekWidth] = useState(1);
  const wasPlaying = useRef(false);
  const touchStart = useRef({ x: 0, pageX: 0 });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { currentTime } = useEvent(player, 'timeUpdate', { currentTime: player.currentTime || 0 });
  const source = useEvent(player, 'sourceLoad', { duration: player.duration || 0 });
  const duration = Number(source.duration || player.duration || 0);
  // Android'de locationX, parmağın o an üzerinde olduğu görünüme göredir; parmak çubuktan
  // taşınca sıfıra düşer. Bu yüzden konum, ilk dokunuş + ekrandaki kayma mesafesinden hesaplanır.
  const seekTo = event => {
    if (!(duration > 0)) return;
    const x = touchStart.current.x + event.nativeEvent.pageX - touchStart.current.pageX;
    seek(player, Math.min(1, Math.max(0, x / seekWidth)) * duration);
  };
  const startSeek = event => {
    touchStart.current = { x: event.nativeEvent.locationX, pageX: event.nativeEvent.pageX };
    wasPlaying.current = isPlaying;
    player.pause();
    seekTo(event);
  };
  return (    <View style={styles.controls}>
      <View accessibilityRole="adjustable" accessibilityLabel="Video ilerlemesi" accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(currentTime) }}
        accessibilityActions={[{ name: 'increment', label: '10 saniye ileri' }, { name: 'decrement', label: '10 saniye geri' }]}
        onAccessibilityAction={event => seek(player, Math.min(duration, currentTime + (event.nativeEvent.actionName === 'increment' ? 10 : -10)))}
        onLayout={event => setSeekWidth(event.nativeEvent.layout.width)} style={styles.seekTouch}
        onStartShouldSetResponder={() => duration > 0} onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false} onResponderGrant={startSeek}
        onResponderMove={seekTo} onResponderRelease={event => { seekTo(event); if (wasPlaying.current && !blocked) player.play(); }}
        onResponderTerminate={() => { if (wasPlaying.current && !blocked) player.play(); }}>
        <View pointerEvents="none" style={styles.track}><View style={[styles.progress, { width: `${duration ? Math.min(100, currentTime / duration * 100) : 0}%` }]} /></View>
      </View>
      <View style={styles.controlRow}>
        <MediaButton iconSize={18} style={styles.controlButton} icon={isPlaying ? 'pause' : 'play'} label={isPlaying ? 'Videoyu duraklat' : 'Videoyu oynat'} onPress={() => { setPaused(isPlaying); if (!isPlaying) player.play(); }} />
        <Text style={styles.clock}>{formatAudioClock(currentTime)} / {formatAudioClock(duration)}</Text>
        <MediaButton iconSize={18} style={styles.controlButton} icon="play-skip-back" label="Baştan oynat" onPress={() => { seek(player, 0); setPaused(false); if (!blocked) player.play(); }} />
        <MediaButton iconSize={18} style={styles.controlButton} icon={muted ? 'volume-mute' : 'volume-high'} label={muted ? 'Sesi aç' : 'Sesi kapat'} onPress={onMute} />
      </View>
    </View>);
}

export default function MediaVideoPlayer(props) {
  const [attempt, setAttempt] = useState(0);
  return <Player key={`${props.uri}:${attempt}`} {...props} onRetry={() => setAttempt(value => value + 1)} />;
}
const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 12 },
  error: { color: '#FFFFFF', padding: 20, textAlign: 'center' },
  controls: { alignSelf: 'stretch' },
  controlButton: { backgroundColor: 'transparent' },
  controlRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  clock: { color: '#FFFFFF', fontSize: 11, flex: 1, fontVariant: ['tabular-nums'], textShadowColor: '#000000', textShadowRadius: 4 },
  seekTouch: { height: 32, marginHorizontal: -16, justifyContent: 'center' },
  track: { height: 3, borderRadius: 2, backgroundColor: '#FFFFFF40' },
  progress: { height: 3, borderRadius: 2, backgroundColor: '#D58A71' },
});
