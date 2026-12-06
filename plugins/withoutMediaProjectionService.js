// Android: react-native-webrtc kutuphanesi ekran paylasimi icin bir "mediaProjection" on plan
// hizmeti ekliyor. Duyona ekran paylasimi kullanmadigi icin hizmet manifestten cikarilir
// (Google Play "On plan hizmeti izinleri" beyani gerektirmesin).
const { withAndroidManifest } = require("expo/config-plugins");

module.exports = function withoutMediaProjectionService(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
    const app = manifest.application && manifest.application[0];
    if (!app) return cfg;
    app.service = app.service || [];
    // MediaProjectionService: ekran paylasimi. AudioControlsService: expo-audio kilit ekrani
    // kontrolleri (mediaPlayback on plan hizmeti); uygulama arka plan sesi/kilit ekrani kontrolu kullanmiyor.
    const names = [
      "com.oney.WebRTCModule.MediaProjectionService",
      "expo.modules.audio.service.AudioControlsService",
    ];
    for (const name of names) {
      const exists = app.service.some((s) => s.$ && s.$["android:name"] === name);
      if (!exists) {
        app.service.push({ $: { "android:name": name, "tools:node": "remove" } });
      }
    }
    return cfg;
  });
};
