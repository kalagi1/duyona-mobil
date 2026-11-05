import type { Composition } from '../core/composition';
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
export const MAX_AUDIO_DURATION_MS = 600_000;
export const MAX_MUSIC_CLIP_MS = 60_000;
export type AudioTrack = Readonly<{ id: string; uri: string; title: string; artist: string; durationMs: number; waveform: readonly number[] }>;
export type Music = Readonly<{ track: AudioTrack; startMs: number; endMs: number; volume: number; rights: { basis: 'owner' | 'permission'; confirmedAt: number; version: 1 } }>;
export function validateMusic(music: Music): void {
  const { track, startMs, endMs, volume, rights } = music;
  if (!track || !/^[a-z0-9-]+$/.test(track.id) || !track.uri.startsWith('file:///') || !track.title.trim() || track.title.length > 120 || track.artist.length > 120 || !Number.isFinite(track.durationMs) || track.durationMs < 1000 || track.durationMs > MAX_AUDIO_DURATION_MS || !Array.isArray(track.waveform) || track.waveform.length !== 80 || track.waveform.some(v => !Number.isFinite(v) || v < 0 || v > 1)) throw new Error('Geçerli bir yerel ses dosyası seç.');
  if (![startMs, endMs, volume].every(Number.isFinite) || startMs < 0 || endMs > track.durationMs || endMs - startMs < 1000 || endMs - startMs > MAX_MUSIC_CLIP_MS || volume < 0 || volume > 1) throw new Error('Müzik bölümü 1–60 saniye ve dosya sınırları içinde olmalı.');
  if (!rights || !['owner','permission'].includes(rights.basis) || rights.version !== 1 || !Number.isSafeInteger(rights.confirmedAt) || rights.confirmedAt <= 0) throw new Error('Müziği Story’de kullanma ve paylaşma hakkını onayla.');
}
export function storyDurationMs(composition: Composition): number {
  if (composition.background.kind === 'single' && composition.background.asset.kind === 'video') return composition.background.asset.durationMs;
  if (composition.music) return composition.music.endMs - composition.music.startMs;
  return Math.max(3000, ...composition.layers.map(layer => layer.kind === 'sticker' && layer.content.kind === 'gif' ? layer.content.durationMs : 0));
}
// No looping: music begins at Story t=0, stops at the selected end; video keeps its duration.
export function musicTime(music: Music, timelineMs: number): number | null {
  return timelineMs < 0 || timelineMs >= music.endMs - music.startMs ? null : (music.startMs + timelineMs) / 1000;
}
export function searchTracks(tracks: readonly AudioTrack[], query: string): AudioTrack[] {
  const q = query.trim().toLocaleLowerCase('tr');
  return tracks.filter(track => `${track.title} ${track.artist}`.toLocaleLowerCase('tr').includes(q));
}
