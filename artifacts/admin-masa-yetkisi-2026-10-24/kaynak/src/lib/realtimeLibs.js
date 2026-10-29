// Ably ve LiveKit sadece giriş yapmış kullanıcıda gerekir; ana sayfa açılışında indirilmesin diye sonradan yüklenir.
// ES "live binding": yükleme bitince bu değişkenler diğer dosyalarda da güncel görünür.
export let Ably = null
export let LiveKitRoom = null
export let RoomEvent = null
export let Track = null

let yukleniyor = null

export function loadRealtimeLibs() {
  if (!yukleniyor) {
    yukleniyor = Promise.all([import('ably'), import('livekit-client')])
      .then(([a, l]) => {
        Ably = a
        LiveKitRoom = l.Room
        RoomEvent = l.RoomEvent
        Track = l.Track
      })
      .catch((e) => { yukleniyor = null; throw e })
  }
  return yukleniyor
}
