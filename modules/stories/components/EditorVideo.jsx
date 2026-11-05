/* eslint-disable react-hooks/immutability -- Expo Video and Reanimated expose mutable native handles. */
import { useEffect } from 'react';
import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet } from 'react-native';
export default function EditorVideo({
  media,
  paused = false
}) {
  const player = useVideoPlayer(media.uri, p => {
    p.loop = true;
  });
  useEffect(() => {
    player.muted = media.muted;
    if (paused) player.pause();else player.play();
  }, [player, media.muted, paused]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />;
}
