/* eslint-disable react-hooks/immutability -- Expo AudioPlayer exposes native setters for volume. */
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { musicTime, type Music } from './model';
export type AudioClock = { time: number; playing: boolean };
// The video clock is authoritative. Re-seek after stalls, loops, scrubs and resume;
// ordinary ticks do not seek, avoiding audible discontinuities during playback.
export default function AudioPreview({ music, enabled, durationMs, clock, onError, onProgress }: { music: Music; enabled: boolean; durationMs: number; clock?: () => AudioClock | null; onError: (error: string) => void; onProgress?: (ms: number) => void }) {
  const player = useAudioPlayer(music.track.uri, { updateInterval: 80 });
  const focused = useRef(true);
  const status = useAudioPlayerStatus(player);
  const callbacks = useRef({ clock, onError, onProgress });
  useEffect(() => { callbacks.current = { clock, onError, onProgress }; }, [clock, onError, onProgress]);
  useEffect(() => {
    // Expo audio exposes mutable native volume; this is its documented API.
    player.volume = music.volume;
    let active = true, seeking = false, failed = false, started = Date.now(), wasPlaying = false;
    const stop = () => { try { player.pause(); } catch { /* Native release. */ } };
    const fail = (error: unknown) => { if (!active || failed) return; failed = true; stop(); callbacks.current.onError(error instanceof Error ? error.message : 'Ses önizlemesi açılamadı.'); };
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: 'mixWithOthers' }).catch(fail);
    const tick = async () => {
      if (!active || failed || seeking) return;
      try {
        const video = callbacks.current.clock?.();
        const timeline = callbacks.current.clock ? (video?.time ?? 0) * 1000 : (Date.now() - started) % durationMs;
        callbacks.current.onProgress?.(timeline);
        const target = musicTime(music, timeline);
        const playing = focused.current && enabled && AppState.currentState === 'active' && (!callbacks.current.clock || video?.playing === true) && target !== null;
        if (!playing || !player.isLoaded) { stop(); wasPlaying = false; return; }
        if (!wasPlaying || Math.abs(player.currentTime - target!) > .16) {
          seeking = true;
          await player.seekTo(target!, 0, 0);
          seeking = false;
          if (!active || !focused.current || AppState.currentState !== 'active') return;
        }
        if (!player.playing) player.play();
        wasPlaying = true;
      } catch (error) { seeking = false; fail(error); }
    };
    const interval = setInterval(() => { void tick(); }, 80);
    const sub = AppState.addEventListener('change', state => { if (state !== 'active') { stop(); wasPlaying = false; } else started = Date.now(); });
    void tick();
    return () => { active = false; clearInterval(interval); sub.remove(); stop(); };
  }, [player, music, durationMs, enabled]);
  useFocusEffect(useCallback(() => { focused.current = true; return () => { focused.current = false; try { player.pause(); } catch { /* Native release. */ } }; }, [player]));
  useEffect(() => { if (status.error) onError('Ses önizlemesi çözümlenemedi. Dosyayı yeniden seç.'); }, [status, onError]);
  return null;
}
