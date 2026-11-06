/* eslint-disable react-hooks/immutability -- Expo VideoPlayer properties use native setters. */
import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView, type VideoPlayer, type VideoSource } from 'expo-video';
import { videoProgress } from './feed';
type Playback = { paused: boolean; muted: boolean; onReady: (ready: boolean) => void; onProgress: (value: number) => void; onTime?: (ms: number) => void; onEnd: () => void; onError: () => void };
export default function StoryVideo({ source, ...props }: Playback & { source: VideoSource }) {
  const player = useVideoPlayer(source);
  return <StoryPlayback player={player} {...props} />;
}
export function StoryPlayback({ player, paused, onReady, onProgress, onTime, onEnd, onError, muted }: Playback & { player: VideoPlayer }) {
  const callbacks = useRef({ onReady, onProgress, onTime, onEnd, onError });
  useEffect(() => { callbacks.current = { onReady, onProgress, onTime, onEnd, onError }; }, [onReady, onProgress, onTime, onEnd, onError]);
  const frame = useRef(false);
  useEffect(() => {
    player.loop = false;
    player.timeUpdateEventInterval = .05;
    player.staysActiveInBackground = false;
    if (player.status === 'error') callbacks.current.onError();
    const status = player.addListener('statusChange', event => {
      callbacks.current.onReady(event.status === 'readyToPlay' && frame.current);
      if (event.status === 'error') callbacks.current.onError();
    });
    const time = player.addListener('timeUpdate', event => {
      callbacks.current.onProgress(videoProgress(event.currentTime, player.duration));
      callbacks.current.onTime?.(event.currentTime * 1000);
    });
    const end = player.addListener('playToEnd', () => callbacks.current.onEnd());
    return () => { status.remove(); time.remove(); end.remove(); };
  }, [player]);
  useEffect(() => {
    try {
      player.muted = muted;
      if (paused) player.pause(); else player.play();
    } catch { /* Native player can be released during navigation. */ }
  }, [player, paused, muted]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} allowsPictureInPicture={false} onFirstFrameRender={() => { frame.current = true; onReady(player.status === 'readyToPlay'); }} />;
}
