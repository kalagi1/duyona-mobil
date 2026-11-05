/* eslint-disable react-hooks/immutability -- Expo Video exposes a mutable native player. */
import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
export default function PlaybackVideo({
  uri,
  paused,
  muted = false,
  onProgress,
  onEnd,
  onError
}) {
  const callbacks = useRef({
    onProgress,
    onEnd,
    onError
  });
  useEffect(() => {
    callbacks.current = {
      onProgress,
      onEnd,
      onError
    };
  }, [onProgress, onEnd, onError]);
  const player = useVideoPlayer(uri, p => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.1;
  });
  useEffect(() => {
    const time = player.addListener('timeUpdate', event => {
      if (player.duration > 0) callbacks.current.onProgress?.(Math.min(1, event.currentTime / player.duration));
    });
    const ended = player.addListener('playToEnd', () => callbacks.current.onEnd?.());
    const status = player.addListener('statusChange', event => {
      if (event.status === 'error') callbacks.current.onError?.();
    });
    return () => {
      time.remove();
      ended.remove();
      status.remove();
    };
  }, [player]);
  useEffect(() => {
    player.muted = muted;
    if (paused) player.pause();else player.play();
  }, [player, paused, muted]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />;
}
