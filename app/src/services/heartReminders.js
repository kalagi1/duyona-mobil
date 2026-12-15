// Baslik KOYULMAZ: Android/iOS zaten uygulama adini (Duyona) gosterir, tekrar yazmak ikilemeye yol aciyor.
// "Seninleyiz" destek mesajlari: 2-3 gunde bir, gunun makul bir saatinde YEREL bildirim.
// Sunucu/FCM gerektirmez (cihazda zamanlanir), internet yokken de calisir.
// Ekranda gordugun kalp mesajlariyla ayni havuzdan secilir.
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { DEFAULT_HEART_MESSAGES } from "../constants/heartMessages";
import { getNotificationSettings, isHeartOptedOut } from "./pushNotifications";

const HEART_TYPE = "heart_message";
const WINDOW_SIZE = 8; // ayni anda zamanlanan bildirim sayisi
const REFILL_BELOW = 4; // bu sayinin altina dusunce yeniden doldur
const MIN_GAP_DAYS = 2;
const MAX_GAP_DAYS = 3;
const HOUR_FROM = 10;
const HOUR_TO = 20;

const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const pickDate = (after) => {
  const date = new Date(after);
  date.setDate(date.getDate() + randomInt(MIN_GAP_DAYS, MAX_GAP_DAYS));
  date.setHours(randomInt(HOUR_FROM, HOUR_TO), randomInt(0, 59), 0, 0);
  return date;
};

const shuffle = (list) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const getScheduledHeart = async () => {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    return all.filter((item) => item?.content?.data?.type === HEART_TYPE);
  } catch {
    return [];
  }
};

export async function cancelHeartNotifications() {
  const scheduled = await getScheduledHeart();
  await Promise.all(
    scheduled.map((item) =>
      Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {}),
    ),
  );
}

// Uygulama acildikca cagrilir; yeterli bildirim kalmissa dokunmaz (saatler kaymaz).
export async function scheduleHeartNotifications() {
  try {
    const settings = await getNotificationSettings();
    if (!settings.push || (await isHeartOptedOut())) {
      await cancelHeartNotifications();
      return;
    }

    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted") return;

    const existing = await getScheduledHeart();
    if (existing.length >= REFILL_BELOW) return;

    const used = new Set(existing.map((item) => String(item?.content?.body || "")));
    const pool = shuffle(
      DEFAULT_HEART_MESSAGES.map((item) => String(item?.text || "").trim()).filter(
        (text) => text && !used.has(text),
      ),
    );

    const lastTime = existing.reduce((max, item) => {
      const t = Number(item?.trigger?.value || item?.trigger?.date || 0);
      const ms = t > 1e12 ? t : t * 1000;
      return Math.max(max, ms || 0);
    }, 0);
    let cursor = lastTime > Date.now() ? new Date(lastTime) : new Date();

    for (let i = 0; i < WINDOW_SIZE - existing.length && i < pool.length; i += 1) {
      cursor = pickDate(cursor);
      await Notifications.scheduleNotificationAsync({
        content: {
          body: pool[i],
          data: { type: HEART_TYPE, text: pool[i] },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: cursor,
          ...(Platform.OS === "android" ? { channelId: "reminders" } : {}),
        },
      });
    }
  } catch {
    // zamanlama hatasi uygulamayi etkilememeli
  }
}

// GELISTIRME TESTI: ~10 sn sonra tek bir destek mesaji bildirimi gosterir.
export async function sendHeartTestNotification(delaySeconds = 10) {
  const perm = await Notifications.getPermissionsAsync();
  if (perm.status !== "granted") {
    const req = await Notifications.requestPermissionsAsync();
    if (req.status !== "granted") return false;
  }
  const pool = DEFAULT_HEART_MESSAGES.map((item) => String(item?.text || "").trim()).filter(Boolean);
  const text = pool[Math.floor(Math.random() * pool.length)] || "Seninleyiz.";
  await Notifications.scheduleNotificationAsync({
    content: {
      body: text,
      data: { type: HEART_TYPE, text },
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.max(2, delaySeconds),
      repeats: false,
      ...(Platform.OS === "android" ? { channelId: "reminders" } : {}),
    },
  });
  return true;
}
