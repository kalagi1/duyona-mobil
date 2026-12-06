// Reklam olcumu (Meta SDK). Tek giris noktasi.
//
// - Hicbir hassas icerik (oda, ruh hali, psikolog, mesaj) gonderilmez; yalnizca
//   uygulama acilisi, kayit ve satin alma olaylari.
// - iOS'ta once App Tracking Transparency izni istenir; izin verilmese bile
//   anonim olay olcumu devam eder, sadece cihaz reklam kimligi (IDFA) toplanmaz.
// - Android'de reklam kimligi (GAID) hic toplanmaz; anonim olay olcumu devam eder.
// - Native modul yoksa (Expo Go / eski development build) tum cagrilar sessizce
//   no-op olur; uygulama bozulmaz.
import { AppState, Platform } from "react-native";

let fb = null;
let tracking = null;
let initPromise = null;
let ready = false;

const loadModules = () => {
  if (fb !== null) return fb;
  try {
    fb = require("react-native-fbsdk-next");
  } catch {
    fb = false;
  }
  try {
    // Native modul build'de yoksa (eski dev build / Expo Go) require() konsola hata
    // basiyor; once opsiyonel kontrol yapilir.
    const { requireOptionalNativeModule } = require("expo-modules-core");
    tracking = requireOptionalNativeModule("ExpoTrackingTransparency")
      ? require("expo-tracking-transparency")
      : false;
  } catch {
    tracking = false;
  }
  return fb;
};

const waitUntilActive = () =>
  new Promise((resolve) => {
    if (AppState.currentState === "active") {
      resolve();
      return;
    }
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        sub.remove();
        resolve();
      }
    });
  });

const requestIosTrackingPermission = async () => {
  // Android'de izin penceresi yok ve acik bir onay akisi kurulmadigi icin reklam
  // kimligi toplanmaz (false). Olcum anonim olaylarla ve install referrer ile surer.
  if (Platform.OS !== "ios") return false;
  if (!tracking?.requestTrackingPermissionsAsync) return false;
  try {
    // ATT penceresi uygulama aktifken ve arayuz oturduktan sonra gosterilmeli.
    await waitUntilActive();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const { status } = await tracking.requestTrackingPermissionsAsync();
    return status === "granted";
  } catch {
    return false;
  }
};

export const initAdTracking = () => {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const sdk = loadModules();
    if (!sdk?.Settings) return false;

    try {
      const trackingAllowed = await requestIosTrackingPermission();
      const { Settings } = sdk;

      if (Platform.OS === "ios" && Settings.setAdvertiserTrackingEnabled) {
        await Settings.setAdvertiserTrackingEnabled(trackingAllowed);
      }
      Settings.setAdvertiserIDCollectionEnabled(trackingAllowed);
      Settings.setAutoLogAppEventsEnabled(true);
      Settings.initializeSDK();

      ready = true;
      return true;
    } catch {
      return false;
    }
  })();

  return initPromise;
};

const withSdk = async (fn) => {
  try {
    if (!ready) await initAdTracking();
    if (!ready || !fb?.AppEventsLogger) return;
    fn(fb.AppEventsLogger);
  } catch {
    // olcum hatasi uygulamayi etkilememeli
  }
};

// Kayit tamamlandi. method: "email" | "psychologist" gibi kisa etiket.
export const trackRegistration = (method = "email") =>
  withSdk((logger) =>
    logger.logEvent("fb_mobile_complete_registration", {
      fb_registration_method: String(method),
    }),
  );

// Basarili satin alma. value + currency yoksa olay gonderilmez (yanlis tutar
// gondermektense hic gondermemek daha dogru).
export const trackPurchase = ({ value, currency = "TRY", productId } = {}) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return Promise.resolve();
  return withSdk((logger) =>
    logger.logPurchase(amount, String(currency || "TRY"), {
      fb_content_id: productId ? String(productId) : "",
    }),
  );
};

// "₺99,00" / "99,00 TL" / "$4.99" gibi magaza fiyatindan sayi cikarir.
export const parseDisplayPrice = (display) => {
  const raw = String(display || "").replace(/[^\d.,]/g, "");
  if (!raw) return NaN;
  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  let normalized = raw;
  if (lastComma > -1 && lastDot > -1) {
    normalized =
      lastComma > lastDot
        ? raw.replace(/\./g, "").replace(",", ".")
        : raw.replace(/,/g, "");
  } else if (lastComma > -1) {
    // "1,299" binlik, "99,00" ondalik
    normalized = /,\d{3}$/.test(raw) && raw.indexOf(",") === lastComma ? raw.replace(",", "") : raw.replace(",", ".");
  } else if (lastDot > -1 && /\.\d{3}$/.test(raw) && raw.indexOf(".") === lastDot) {
    // "1.299" (TR binlik ayiraci)
    normalized = raw.replace(".", "");
  }
  return Number(normalized);
};
