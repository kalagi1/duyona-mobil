import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useImperativeHandle, type Ref } from 'react';
import { AppState, StyleSheet } from 'react-native';
export type VideoControl = { toggle: () => void; pause: () => void };
export type VideoState = Readonly<{ ready: boolean; playing: boolean; error: boolean }>;
export default function EditorVideo({ uri, muted, controlRef, onState }: { uri: string; muted: boolean; controlRef: Ref<VideoControl>; onState: (value: VideoState) => void }) {
  const player = useVideoPlayer({ uri }, value => { value.loop = true; value.muted = muted; value.play(); });
  const pause = useCallback(() => { try { player.pause(); } catch { /* Expo may already have released the native player. */ } }, [player]);
  useImperativeHandle(controlRef, () => ({ toggle: () => { if (player.playing) player.pause(); else player.play(); }, pause }), [player, pause]);
  useEffect(() => {
    // The Expo player deliberately exposes mutable native audio properties.
    // eslint-disable-next-line react-hooks/immutability
    player.muted = muted;
  }, [player, muted]);
  useEffect(() => {
    const report = () => onState({ ready: player.status === 'readyToPlay', playing: player.playing, error: player.status === 'error' });
    const status = player.addListener('statusChange', report);
    const playback = player.addListener('playingChange', report);
    report();
    return () => { status.remove(); playback.remove(); };
  }, [player, onState]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') pause(); }); return () => sub.remove(); }, [pause]);
  useFocusEffect(useCallback(() => pause, [pause]));
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="fill" nativeControls={false} surfaceType="textureView" />;
}
