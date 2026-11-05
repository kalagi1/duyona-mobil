import { Image } from 'expo-image';
import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { mediaSource } from './api';

type Source = Awaited<ReturnType<typeof mediaSource>>;
export type WarmMedia = {
  source: Source;
  player?: VideoPlayer;
  image?: Promise<boolean>;
};

export async function preloadMedia(id: number, kind: 'image' | 'video', signal: AbortSignal): Promise<WarmMedia | undefined> {
  const source = await mediaSource(id);
  if (signal.aborted) return;
  if (kind === 'video') {
    const player = createVideoPlayer(source);
    player.bufferOptions = { preferredForwardBufferDuration: 3 };
    return { source, player };
  }
  // Isolate memory-cache entries across visits and accounts.
  source.uri += '?warm=' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  return { source, image: Image.prefetch(source.uri, { cachePolicy: 'memory', headers: source.headers }) };
}

export async function authorizeWarmMedia(source: Source, signal: AbortSignal) {
  const response = await fetch(source.uri, { method: 'HEAD', headers: source.headers, signal });
  return response.ok;
}
