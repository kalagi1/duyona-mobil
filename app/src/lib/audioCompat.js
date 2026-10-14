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
