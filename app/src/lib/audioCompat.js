/**
 * expo-audio `AudioPlayer.addListener('playbackStatusUpdate', cb)` için tipli/güvenli sarmalayıcı.
 * expo-modules-core'un global type augmentation'ı TS tarafında her zaman çözülmediği için
 * (ve JS'te de aynı isimlendirmeyi tek yerde tutmak için) bu küçük yardımcı kullanılıyor.
 *
 * status alanları (expo-av'daki millis yerine SANİYE cinsindendir):
 *   { isLoaded, playing, currentTime, duration, didJustFinish }
 */
export function onPlaybackStatus(player, cb) {
  return player.addListener('playbackStatusUpdate', cb);
}

let activePostAudio = null;

export function activatePostAudio(player, stop) {
  activePostAudio?.stop();
  activePostAudio = { player, stop };
}

export function stopAndRemoveAudioPlayer(player) {
  if (!player) return;
  if (activePostAudio?.player === player) activePostAudio = null;

  // On iOS, remove() only unregisters the player. release() tears down AVPlayer.
  try { player.muted = true; } catch {}
  try { player.pause(); } catch {}
  try { player.remove(); } catch {}
  try { player.release(); } catch {}
}
