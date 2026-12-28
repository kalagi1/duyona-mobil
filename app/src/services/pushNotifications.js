import { getAccountRevision, isCurrentAccountRevision } from "./accountSessions";
import { isStoryNotification, storyNotificationRoute } from "../lib/storyNotification";
import { getPostNotificationRoute } from "../lib/postNotification";
import { getRoomJoinApprovalRoute } from "../lib/roomNotification";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { Linking, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import apiClient from "../lib/apiClient";
export const NOTIFICATION_SETTINGS_KEY = "@duyona_notification_settings";
export const ROOM_REMINDER_CATEGORY_ID = "ROOM_FOLLOW_REMINDER";
export const ROOM_REMINDER_ACTION_ID = "CREATE_ROOM_REMINDER";
export const DEFAULT_NOTIFICATION_SETTINGS = {
  push: true,
  messages: true,
  social: true,
  rooms: true,
  roomReminders: true,
  psychology: false,
  marketing: false,
  webInfo: false,
  marketingFrequency: "balanced",
  timezone: "Europe/Istanbul"
};
// "Destek sozleri" varsayilan ACIK: yalniz kullanici ayarlardan kapattiysa gitmez.
// (psychology tercihi varsayilan kapali oldugu icin ayri bir isaret tutulur.)
const HEART_OPTOUT_KEY = "@duyona_heart_optout";
export async function isHeartOptedOut() {
  try {
    return (await AsyncStorage.getItem(HEART_OPTOUT_KEY)) === "1";
  } catch {
    return false;
  }
}
export async function setHeartOptOut(optedOut) {
  await AsyncStorage.setItem(HEART_OPTOUT_KEY, optedOut ? "1" : "0");
}
const readNotificationSettings = async () => {
  try {
    const raw = await AsyncStorage.getItem(NOTIFICATION_SETTINGS_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_SETTINGS;
    return {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...JSON.parse(raw)
    };
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
};
const notificationLooksLikeMessage = data => {
  const type = String(data?.type || data?.notification_type || data?.push_type || "").toLowerCase();
  if (type === "heart_message") return false;
  if (!type) {
    return Boolean(data?.conversation_id || data?.target_user_id || data?.sender_id);
  }
  return type.includes("message") || type.includes("dm") || type.includes("direct") || type.includes("chat");
};
const notificationCategory = data => {
  const type = String(data?.type || data?.notification_type || "").toLowerCase();
  if (notificationLooksLikeMessage(data)) return "messages";
  if (type.includes("room") && type.includes("reminder")) return "roomReminders";
  if (type.includes("room")) return "rooms";
  if (type.includes("psychology") || type.includes("daily_content") || type === "heart_message") return "psychology";
  if (type.includes("web_info")) return "webInfo";
  if (type.includes("campaign") || type.includes("announcement") || type.includes("reengagement")) return "marketing";
  if (type === "post_repost" || type.includes("like") || type.includes("comment") || type.includes("follow") || type.includes("mention")) return "social";
  return null;
};
export const shouldPresentInAppNotification = async notification => {
  const settings = await readNotificationSettings();
  const data = notification?.request?.content?.data || {};
  if (data?.type === "crisis_alert") return true; // Kriz bildirimi her zaman gösterilir.
  if (isStoryNotification(data)) return false; // Story updates use the existing inbox, without another popup.
  if (data?.type === "heart_message") return Boolean(settings.push) && !(await isHeartOptedOut());
  const isMessage = notificationLooksLikeMessage(data);
  const category = notificationCategory(data);
  return Boolean(settings.push && (!isMessage || settings.messages) && (!category || settings[category] !== false));
};
Notifications.setNotificationHandler({
  handleNotification: async notification => {
    const shouldShowAlert = await shouldPresentInAppNotification(notification);
    return {
      shouldShowAlert,
      shouldShowBanner: shouldShowAlert,
      shouldShowList: shouldShowAlert,
      shouldPlaySound: notification?.request?.content?.data?.type === "crisis_alert",
      shouldSetBadge: false
    };
  }
});
const PUSH_TOKEN_KEY = "expo_push_token";
const DEVICE_ID_KEY = "push_device_id";
const ANDROID_NOTIFICATION_CHANNELS = [{
  id: "default",
  name: "Genel Bildirimler",
  importance: Notifications.AndroidImportance.MAX,
  vibrationPattern: [0, 250, 250, 250],
  lightColor: "#A34A38"
}, {
  id: "messages",
  name: "Mesaj Bildirimleri",
  importance: Notifications.AndroidImportance.MAX,
  vibrationPattern: [0, 200, 120, 200],
  lightColor: "#A34A38"
}, {
  id: "crisis",
  name: "Acil Destek",
  description: "Kriz sorumlularına giden acil destek uyarıları",
  importance: Notifications.AndroidImportance.MAX,
  vibrationPattern: [0, 600, 250, 600, 250, 600, 250, 900],
  bypassDnd: true,
  enableVibrate: true,
  lightColor: "#B91C1C"
}, {
  id: "reminders",
  name: "Hatırlatmalar",
  importance: Notifications.AndroidImportance.HIGH,
  vibrationPattern: [0, 180, 120, 180],
  lightColor: "#A34A38"
}];
let lastPresenceState = null;
let lastPresenceSentAt = 0;
let registerPushPromise = null;
let syncPushPromise = null;
let lastSyncedToken = null;
// Sunucu Firebase kaydını kabul etmediğinde aynı anahtar bu açılışta yeniden denenmez.
let refusedFirebaseToken = null;
let lastSyncedRevision = null;
let refreshPushPromise = Promise.resolve();
const configureAndroidNotificationChannels = async () => {
  if (Platform.OS !== "android") return;
  await Promise.all(ANDROID_NOTIFICATION_CHANNELS.map(channel => Notifications.setNotificationChannelAsync(channel.id, channel)));
};
const configureNotificationCategories = async () => {
  await Notifications.setNotificationCategoryAsync(ROOM_REMINDER_CATEGORY_ID, [{
    identifier: ROOM_REMINDER_ACTION_ID,
    buttonTitle: "Hatırlatıcı Oluştur",
    options: {
      opensAppToForeground: true
    }
  }]);
};
const getProjectId = () => {
  return Constants?.expoConfig?.extra?.eas?.projectId || Constants?.easConfig?.projectId || Constants?.expoConfig?.extra?.projectId || undefined;
};
async function fetchExpoPushToken(options) {
  let timeout;
  try {
    const response = await Promise.race([
      Notifications.getExpoPushTokenAsync(options),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Expo push token timeout")), 12000);
      })
    ]);
    return response?.data || null;
  } finally {
    clearTimeout(timeout);
  }
}
const firebaseToken = devicePushToken =>
  Platform.OS === "android" && devicePushToken?.type === "android" &&
  typeof devicePushToken.data === "string" && /^[A-Za-z0-9_:-]{1,251}$/.test(devicePushToken.data)
    ? `fcm:${devicePushToken.data}`
    : null;

export function refreshPushToken(devicePushToken) {
  const revision = getAccountRevision();
  const projectId = getProjectId();
  if (!devicePushToken?.data || (!projectId && !firebaseToken(devicePushToken))) return;

  refreshPushPromise = refreshPushPromise.then(async () => {
    await registerPushPromise;
    const token = firebaseToken(devicePushToken) || await fetchExpoPushToken({ projectId, devicePushToken });
    if (!token) return;
    await sendPushTokenToBackend(token, revision);
  }).catch(error => {
    console.log("Push token yenilenemedi:", error?.message);
  });
  return refreshPushPromise;
}
export async function registerForPushNotifications() {
  if (registerPushPromise) {
    return registerPushPromise;
  }
  registerPushPromise = (async () => {
    try {
      console.log("IS DEVICE:", Constants.isDevice, "ENV:", Constants.executionEnvironment);
      if (Platform.OS === "android") {
        await configureAndroidNotificationChannels();
      }
      await configureNotificationCategories();
      const {
        status: existingStatus
      } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== "granted") {
        const {
          status
        } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== "granted") {
        console.log("Push: izin verilmedi.", finalStatus);
        return null;
      }

      // "Seninleyiz" destek mesajlari: yerel, 2-3 gunde bir (sunucu gerektirmez)
      import("./heartReminders").then(mod => mod.scheduleHeartNotifications()).catch(() => {});
      if (Platform.OS === "android") {
        const token = firebaseToken(await Notifications.getDevicePushTokenAsync());
        if (token) return token;
      }
      const projectId = getProjectId();
      if (!projectId) {
        console.log("Push: projectId bulunamadı. app.json extra.eas.projectId gerekiyor.");
        return null;
      }
      const storedToken = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
      const token = await fetchExpoPushToken({ projectId });
      return token || storedToken;
    } catch (err) {
      const storedToken = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
      console.log("Push token alınamadı:", err?.message || err);
      return storedToken || null;
    } finally {
      registerPushPromise = null;
    }
  })();
  return registerPushPromise;
}
export async function getStoredPushToken() {
  return AsyncStorage.getItem(PUSH_TOKEN_KEY);
}
export async function getNotificationSettings() {
  return readNotificationSettings();
}
export async function syncNotificationSettings(settings) {
  const next = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...settings
  };
  await AsyncStorage.setItem(NOTIFICATION_SETTINGS_KEY, JSON.stringify(next));
  try {
    const {
      data
    } = await apiClient.put("/notification-preferences", {
      push_enabled: Boolean(next.push),
      messages_enabled: Boolean(next.messages),
      social_enabled: Boolean(next.social),
      rooms_enabled: Boolean(next.rooms),
      room_reminders_enabled: Boolean(next.roomReminders),
      psychology_content_enabled: Boolean(next.psychology),
      marketing_enabled: Boolean(next.marketing),
      web_info_enabled: Boolean(next.webInfo),
      marketing_frequency: next.marketing ? next.marketingFrequency : "off",
      timezone: next.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Istanbul"
    });
    return data;
  } catch {
    return null;
  }
}
export async function fetchNotificationSettings() {
  const local = await readNotificationSettings();
  try {
    const {
      data
    } = await apiClient.get("/notification-preferences");
    const next = {
      ...local,
      push: Boolean(data?.push_enabled),
      messages: Boolean(data?.messages_enabled),
      social: Boolean(data?.social_enabled),
      rooms: Boolean(data?.rooms_enabled),
      roomReminders: Boolean(data?.room_reminders_enabled),
      psychology: Boolean(data?.psychology_content_enabled),
      marketing: Boolean(data?.marketing_enabled),
      webInfo: Boolean(data?.web_info_enabled),
      marketingFrequency: data?.marketing_frequency || "balanced",
      timezone: data?.timezone || local.timezone
    };
    await AsyncStorage.setItem(NOTIFICATION_SETTINGS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return local;
  }
}
export const getRouteFromNotification = notificationResponse => {
  const data = notificationResponse?.notification?.request?.content?.data || notificationResponse?.request?.content?.data || {};
  if (isStoryNotification(data)) return storyNotificationRoute(data);
  const approvalRoute = getRoomJoinApprovalRoute(data);
  if (approvalRoute) return approvalRoute;
  const screenPath = String(data?.screen_path || "").trim();
  if (/^\/(home|rooms|notifications|discover\/updates)$/.test(screenPath)) {
    return {
      pathname: screenPath
    };
  }
  const roomId = String(data?.room_id || data?.roomId || data?.target_room_id || "");
  const roomType = String(data?.type || data?.notification_type || "").toLowerCase();
  // Admin "Bildirim Yolla" duyurulari (destek sozu dahil) ana sayfayi (Kesfet) acar.
  if (roomType === "app_announcement") {
    return {
      pathname: "/",
      params: {
        main_tab: "Grid",
        main_tab_request: String(Date.now())
      }
    };
  }
  if (roomType === "heart_message") {
    return {
      pathname: "/",
      params: {
        open_heart: "1",
        heart_text: String(data?.text || "")
      }
    };
  }
  const conversationId = String(data?.conversation_id || data?.thread_id || data?.chat_id || "");
  if ([true, 1, "1"].includes(data?.is_group) && data?.conversation_id) {
    return {
      pathname: "/messages/chat",
      params: {
        conversationId: String(data.conversation_id),
        isGroup: "1",
        targetName: String(data.group_name || "Grup sohbeti")
      }
    };
  }
  const targetUserId = String(data?.target_user_id || data?.participant_id || data?.sender_id || data?.actor_id || data?.from_user_id || "");
  if (roomId && (roomType.includes("room") || roomType === "room_invite" || roomType === "room_category_opened")) {
    if (roomType === "room_cancelled") {
      return null;
    }
    const shouldAutoJoin = roomType === "room_host_starting_soon" || roomType === "room_reminder";
    return {
      pathname: `/rooms/${roomId}`,
      params: {
        id: roomId,
        ...(shouldAutoJoin ? {
          autoJoin: "1"
        } : {})
      }
    };
  }

  // Randevu/seans akisi web'de. Uygulama ici rota yok; telefon bildirimine
  // dokununca handleNotificationResponseAction duyona.com'u acar.
  if (roomType.startsWith("appointment")) {
    return null;
  }
  if (roomType === "profile_completion_reminder") {
    return { pathname: "/profile/edit" };
  }
  if (roomType === "room_permission_granted" && !roomId) {
    return { pathname: "/rooms" };
  }
  if (roomType === "task_assigned" || roomType === "task_daily_reminder" || roomType === "task_weekly_reminder") {
    return {
      pathname: "/home",
      params: {
        task_id: String(data?.task_id || ""),
        frequency: roomType === "task_weekly_reminder" ? "weekly" : String(data?.frequency || "daily")
      }
    };
  }
  if (roomType === "follow_request") {
    return { pathname: "/profile/follow-requests" };
  }
  if (roomType === "mood_daily_reminder") {
    return {
      pathname: "/profile/mood-history"
    };
  }
  if (conversationId) {
    return {
      pathname: "/messages/chat",
      params: {
        conversationId,
        targetUserId,
        targetName: String(data?.target_name || data?.sender_name || data?.actor_name || data?.from_user_name || "Kullanıcı"),
        targetAvatar: String(data?.target_avatar_url || data?.sender_avatar_url || data?.actor_avatar_url || data?.actor_profile_image || ""),
        targetOnline: "0"
      }
    };
  }
  const postRoute = getPostNotificationRoute(data);
  if (postRoute) return postRoute;

  // Eşleşen bir hedef yoksa: bildirimi tetikleyen kişinin profilini aç
  // (takip, takip kabul, bahsetme vb. — "boşa açılan" bildirim olmasın).
  const actorId = String(data?.actor_id || data?.sender_id || data?.from_user_id || data?.follower_id || data?.followed_id || data?.user_id || "").trim();
  if (actorId) {
    return {
      pathname: "/appointment/detail",
      params: {
        id: actorId,
        role: String(data?.actor_role || "user"),
        name: String(data?.actor_name || data?.sender_name || ""),
        username: String(data?.actor_username || "")
      }
    };
  }
  return null;
};
export async function handleNotificationResponseAction(response) {
  const responseData = response?.notification?.request?.content?.data || response?.request?.content?.data || {};
  const webUrl = String(responseData?.web_url || "").trim();
  if (responseData?.campaign_id) {
    apiClient.post("/notifications/track-open", {
      campaign_id: responseData.campaign_id
    }).catch(() => {});
  }
  if (webUrl && /^https:\/\/(www\.)?duyona\.com(?:\/|$)/i.test(webUrl)) {
    await Linking.openURL(webUrl);
    return true;
  }
  if (String(responseData?.type || "").startsWith("appointment")) {
    await Linking.openURL("https://duyona.com/");
    return true;
  }
  const actionId = String(response?.actionIdentifier || "");
  if (actionId !== ROOM_REMINDER_ACTION_ID) {
    return false;
  }
  const data = responseData;
  const roomId = String(data?.room_id || data?.roomId || data?.target_room_id || "");
  if (!roomId) {
    return true;
  }
  try {
    await apiClient.post(`/rooms/${roomId}/reminder`, {
      source: "push_action"
    });
  } catch {
    // sessiz geç
  }
  return true;
}
async function getOrCreateDeviceId() {
  const existing = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;
  const generated = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await AsyncStorage.setItem(DEVICE_ID_KEY, generated);
  return generated;
}
export async function sendPushTokenToBackend(token, revision = getAccountRevision()) {
  const usesFirebase = Platform.OS === "android" && typeof token === "string" && /^fcm:[A-Za-z0-9_:-]{1,251}$/.test(token);
  if (!usesFirebase && (typeof token !== "string" || !/^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]+\]$/.test(token))) return;

  const sync = Promise.resolve(syncPushPromise).then(async () => {
    try {
      if (!isCurrentAccountRevision(revision) || (lastSyncedRevision === revision && [lastSyncedToken, refusedFirebaseToken].includes(token))) return;

      const deviceId = await getOrCreateDeviceId();
      if (!isCurrentAccountRevision(revision)) return;
      const registration = {
        platform: Platform.OS,
        device_id: deviceId,
        app_state: "active"
      };
      let registeredToken = token;
      try {
        await apiClient.post("/devices/register", {
          ...registration,
          ...(usesFirebase ? { fcm_push_token: token.slice(4) } : { expo_push_token: token })
        });
      } catch (error) {
        if (!usesFirebase || ![409, 422].includes(error?.response?.status)) throw error;
        const projectId = getProjectId();
        if (!projectId) return;
        registeredToken = await fetchExpoPushToken({ projectId, devicePushToken: { type: "android", data: token.slice(4) } });
        if (!isCurrentAccountRevision(revision) || !registeredToken || (lastSyncedRevision === revision && registeredToken === lastSyncedToken)) return;
        await apiClient.post("/devices/register", { ...registration, expo_push_token: registeredToken });
      }
      if (!isCurrentAccountRevision(revision)) return;
      await AsyncStorage.setItem(PUSH_TOKEN_KEY, registeredToken);
      lastSyncedToken = registeredToken;
      refusedFirebaseToken = registeredToken === token ? null : token;
      lastSyncedRevision = revision;
    } catch (error) {
      console.log("Push token kaydedilemedi:", error?.message);
    }
  });
  syncPushPromise = sync;
  try {
    await sync;
  } finally {
    if (syncPushPromise === sync) syncPushPromise = null;
  }
}
export async function updateDevicePresence(appState) {
  try {
    const token = await getStoredPushToken();
    if (!token) return;
    const normalizedState = appState === "active" ? "active" : "background";
    const now = Date.now();
    if (lastPresenceState === normalizedState && now - lastPresenceSentAt < 60000) {
      return;
    }
    await apiClient.post("/devices/presence", {
      expo_push_token: token,
      app_state: normalizedState
    });
    lastPresenceState = normalizedState;
    lastPresenceSentAt = now;
  } catch {
    // endpoint yoksa veya kullanıcı giriş yapmamışsa sessiz geç
  }
}
export async function unregisterPushToken(accessToken) {
  try {
    await refreshPushPromise;
    await syncPushPromise;
    const token = await getStoredPushToken();
    if (!token) return;
    const options = accessToken ? { skipAuth: true, headers: { Authorization: `Bearer ${accessToken}` } } : undefined;
    await apiClient.post("/devices/unregister", { expo_push_token: token }, options);
  } catch {
    // ignore
  } finally {
    await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
    lastSyncedToken = null;
    refusedFirebaseToken = null;
    lastSyncedRevision = null;
    lastPresenceState = null;
  }
}
export async function scheduleTaskReminderNotification({
  title,
  body,
  hour = 20,
  minute = 0,
  weekday
}) {
  const trigger = weekday ? {
    type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
    weekday,
    hour,
    minute
  } : {
    type: Notifications.SchedulableTriggerInputTypes.DAILY,
    hour,
    minute
  };
  return Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      priority: Notifications.AndroidNotificationPriority.HIGH
    },
    trigger
  });
}
/**
 * Sohbet açıldığında telefonun bildirim çubuğunda kalan o sohbete ait tüm mesaj bildirimlerini kaldırır.
 * (Her mesaj ayrı bildirim olarak gelir; birine basınca diğerleri çubukta kalıyordu.)
 *
 * Android'de uygulama kapaliyken gelen bildirimi Firebase gosterir; sohbet numarasi bildirimde kalmaz.
 * Onlar basliktan taninir: gonderenin adi ya da grup adi (sunucu DirectMessageController'daki $title ile ayni olmali;
 * eski sunucu surumu "<ad> sana mesaj gönderdi" yaziyordu).
 */
export async function dismissConversationNotifications(conversationId, { name = "", isGroup = false } = {}) {
  const target = String(conversationId || "");
  const chatName = String(name || "").trim();
  const systemTitles = !chatName ? [] : isGroup ? [chatName] : [chatName, `${chatName} sana mesaj gönderdi`];
  if (!target) return;
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    const matches = (presented || []).filter(item => {
      let data = item?.request?.content?.data || {};
      if (typeof data?.body === "string" && !data.conversation_id) {
        try { data = { ...data, ...JSON.parse(data.body) }; } catch { /* ignore */ }
      }
      const id = String(data?.conversation_id || data?.thread_id || data?.chat_id || "");
      if (id) return id === target;
      const shownBySystem = String(item?.request?.identifier || "").startsWith("expo-notifications://foreign_notifications");
      return shownBySystem && systemTitles.includes(String(item?.request?.content?.title || "").trim());
    });
    await Promise.all(matches.map(item => Notifications.dismissNotificationAsync(item.request.identifier).catch(() => {})));
  } catch {
    // bildirim izni yoksa ya da platform desteklemiyorsa sessizce geç
  }
}
export async function cancelScheduledNotification(notificationId) {
  if (!notificationId) return;
  if (Array.isArray(notificationId)) {
    await Promise.all(notificationId.map(id => cancelScheduledNotification(id)));
    return;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // ignore stale notification ids
  }
}
