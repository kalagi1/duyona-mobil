// Reklam olcumu (Meta SDK). Tek giris noktasi.
//
// - Hicbir hassas icerik (oda, ruh hali, psikolog, mesaj) gonderilmez; yalnizca
//   uygulama acilisi, kayit ve satin alma olaylari.
// - Izin yoksa SDK hic baslatilmaz ve hicbir olay gonderilmez (gizlilik metni m.5).
// - iOS'ta izin, App Tracking Transparency penceresidir.
// - Android'de izin, Gizlilik Tercihleri'ndeki "Reklam ölçümü" anahtaridir; varsayilan
//   kapalidir ve reklam kimligi (GAID) izin verilse bile toplanmaz.
// - Native modul yoksa (Expo Go / eski development build) tum cagrilar sessizce
//   no-op olur; uygulama bozulmaz.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, Platform } from "react-native";

const ANDROID_CONSENT_KEY = "@duyona_ad_measurement";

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

export const getAndroidAdConsent = async () => {
  try {
    return (await AsyncStorage.getItem(ANDROID_CONSENT_KEY)) === "1";
  } catch {
    return false;
  }
};

export const setAndroidAdConsent = async (granted) => {
  await AsyncStorage.setItem(ANDROID_CONSENT_KEY, granted ? "1" : "0");
  ready = false;
  initPromise = null;
  await initAdTracking();
};

export const initAdTracking = () => {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const sdk = loadModules();
    if (!sdk?.Settings) return false;

    try {
      const isIos = Platform.OS === "ios";
      const allowed = isIos ? await requestIosTrackingPermission() : await getAndroidAdConsent();
      const { Settings } = sdk;

      // SDK bu ayarlari cihazda saklar; eski surumun actigi olcum burada kapanir.
      Settings.setAutoLogAppEventsEnabled(allowed);
      Settings.setAdvertiserIDCollectionEnabled(isIos && allowed);
      if (isIos && Settings.setAdvertiserTrackingEnabled) {
        await Settings.setAdvertiserTrackingEnabled(allowed);
      }
      if (!allowed) return false;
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
