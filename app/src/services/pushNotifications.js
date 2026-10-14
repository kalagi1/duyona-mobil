import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import apiClient from "../lib/apiClient";

export const NOTIFICATION_SETTINGS_KEY = "@duyona_notification_settings";
export const ROOM_REMINDER_CATEGORY_ID = "ROOM_FOLLOW_REMINDER";
export const ROOM_REMINDER_ACTION_ID = "CREATE_ROOM_REMINDER";
export const DEFAULT_NOTIFICATION_SETTINGS = {
  push: true,
  messages: true,
  reminders: true,
  heart: true,
  campaigns: false,
};

const readNotificationSettings = async () => {
  try {
    const raw = await AsyncStorage.getItem(NOTIFICATION_SETTINGS_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_SETTINGS;
    return { ...DEFAULT_NOTIFICATION_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
};

const notificationLooksLikeMessage = (data) => {
  const type = String(data?.type || data?.notification_type || data?.push_type || "").toLowerCase();
  if (type === "heart_message") return false;
  if (!type) {
    return Boolean(data?.conversation_id || data?.target_user_id || data?.sender_id);
  }
  return (
    type.includes("message") ||
    type.includes("dm") ||
    type.includes("direct") ||
    type.includes("chat")
  );
};

export const shouldPresentInAppNotification = async (notification) => {
  const settings = await readNotificationSettings();
  const data = notification?.request?.content?.data || {};
  const isMessage = notificationLooksLikeMessage(data);
  return Boolean(settings.push && (!isMessage || settings.messages));
};

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const shouldShowAlert = await shouldPresentInAppNotification(notification);
    return {
      shouldShowAlert,
      shouldShowBanner: shouldShowAlert,
      shouldShowList: shouldShowAlert,
      shouldPlaySound: false,
      shouldSetBadge: false,
    };
  },
});

const PUSH_TOKEN_KEY = "expo_push_token";
const DEVICE_ID_KEY = "push_device_id";
const PUSH_TOKEN_SYNCED_KEY = "expo_push_token_synced";
const ANDROID_NOTIFICATION_CHANNELS = [
  {
    id: "default",
    name: "Genel Bildirimler",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#A34A38",
  },
  {
    id: "messages",
    name: "Mesaj Bildirimleri",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: "#A34A38",
  },
  {
    id: "reminders",
    name: "Hatırlatmalar",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 180, 120, 180],
    lightColor: "#A34A38",
  },
];
let lastPresenceState = null;
let lastPresenceSentAt = 0;
let registerPushPromise = null;
let syncPushPromise = null;

const configureAndroidNotificationChannels = async () => {
  if (Platform.OS !== "android") return;
  await Promise.all(
    ANDROID_NOTIFICATION_CHANNELS.map((channel) =>
      Notifications.setNotificationChannelAsync(channel.id, channel)
    )
  );
};

const configureNotificationCategories = async () => {
  await Notifications.setNotificationCategoryAsync(ROOM_REMINDER_CATEGORY_ID, [
    {
      identifier: ROOM_REMINDER_ACTION_ID,
      buttonTitle: "Hatırlatıcı Oluştur",
      options: {
        opensAppToForeground: true,
      },
    },
  ]);
};

const getProjectId = () => {
  return (
    Constants?.expoConfig?.extra?.eas?.projectId ||
    Constants?.easConfig?.projectId ||
    Constants?.expoConfig?.extra?.projectId ||
    undefined
  );
};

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

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== "granted") {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== "granted") {
        console.log("Push: izin verilmedi.", finalStatus);
        return null;
      }

      // "Seninleyiz" destek mesajlari: yerel, 2-3 gunde bir (sunucu gerektirmez)
      import("./heartReminders")
        .then((mod) => mod.scheduleHeartNotifications())
        .catch(() => {});

      const projectId = getProjectId();
      if (!projectId) {
        console.log("Push: projectId bulunamadı. app.json extra.eas.projectId gerekiyor.");
        return null;
      }

      const storedToken = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
      const tokenResponse = await Promise.race([
        Notifications.getExpoPushTokenAsync({ projectId }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Expo push token timeout")), 12000)
        ),
      ]);

      const token = tokenResponse?.data || null;
      console.log("Push token üretildi:", token);

      if (token) {
        await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
        return token;
      }

      return storedToken;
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

export const getRouteFromNotification = (notificationResponse) => {
  const data =
    notificationResponse?.notification?.request?.content?.data ||
    notificationResponse?.request?.content?.data ||
    {};

  const roomId = String(
    data?.room_id || data?.roomId || data?.target_room_id || ""
  );
  const roomType = String(data?.type || data?.notification_type || "").toLowerCase();

  if (roomType === "heart_message") {
    return {
      pathname: "/",
      params: { open_heart: "1", heart_text: String(data?.text || "") },
    };
  }

  const conversationId = String(
    data?.conversation_id || data?.thread_id || data?.chat_id || ""
  );
  const targetUserId = String(
    data?.target_user_id ||
      data?.participant_id ||
      data?.sender_id ||
      data?.actor_id ||
      data?.from_user_id ||
      ""
  );

  if (
    roomId &&
    (roomType.includes("room") ||
      roomType === "room_invite" ||
      roomType === "room_category_opened")
  ) {
    if (roomType === "room_cancelled") {
      return null;
    }
    const shouldAutoJoin =
      roomType === "room_host_starting_soon" || roomType === "room_reminder";
    return {
      pathname: `/rooms/${roomId}`,
      params: {
        id: roomId,
        ...(shouldAutoJoin ? { autoJoin: "1" } : {}),
      },
    };
  }

  // Randevu/seans akisi mobilde kapali (duyona.com'a tasindi). Randevu
  // bildirimine tiklayinca eskiden /appointment/appointment-detail'e
  // gidiyordu ama _layout orayi ana sayfaya yonlendiriyordu (olu tiklama).
  // Artik yonlendirme yok - uygulama sadece acilir.
  if (roomType.startsWith("appointment")) {
    return null;
  }

  if (
    roomType === "task_assigned" ||
    roomType === "task_daily_reminder" ||
    roomType === "task_weekly_reminder"
  ) {
    return {
      pathname: "/home",
      params: {
        task_id: String(data?.task_id || ""),
        frequency: roomType === "task_weekly_reminder" ? "weekly" : String(data?.frequency || "daily"),
      },
    };
  }

  if (roomType === "mood_daily_reminder") {
    return {
      pathname: "/profile/mood-history",
    };
  }

  const storyId = String(data?.story_id || data?.storyId || "");
  const storyUserId = String(
    data?.story_user_id ||
      data?.actor_id ||
      data?.sender_id ||
      data?.target_user_id ||
      ""
  );

  if (storyId) {
    return {
      pathname: "/home",
      params: {
        story_id: storyId,
        ...(storyUserId ? { story_user_id: storyUserId } : {}),
      },
    };
  }

  if (conversationId) {
    return {
      pathname: "/messages/chat",
      params: {
        conversationId,
        targetUserId,
        targetName: String(
          data?.target_name ||
            data?.sender_name ||
            data?.actor_name ||
            data?.from_user_name ||
            "Kullanıcı"
        ),
        targetAvatar: String(
          data?.target_avatar_url ||
            data?.sender_avatar_url ||
            data?.actor_avatar_url ||
            data?.actor_profile_image ||
            ""
        ),
        targetOnline: "0",
      },
    };
  }

  // Eşleşen bir hedef yoksa: bildirimi tetikleyen kişinin profilini aç
  // (takip, takip kabul, bahsetme vb. — "boşa açılan" bildirim olmasın).
  const actorId = String(
    data?.actor_id ||
      data?.sender_id ||
      data?.from_user_id ||
      data?.follower_id ||
      data?.user_id ||
      ""
  ).trim();
  if (actorId) {
    return {
      pathname: "/appointment/detail",
      params: {
        id: actorId,
        role: String(data?.actor_role || "user"),
        name: String(data?.actor_name || data?.sender_name || ""),
        username: String(data?.actor_username || ""),
      },
    };
  }

  return null;
};

export async function handleNotificationResponseAction(response) {
  const actionId = String(response?.actionIdentifier || "");
  if (actionId !== ROOM_REMINDER_ACTION_ID) {
    return false;
  }

  const data =
    response?.notification?.request?.content?.data ||
    response?.request?.content?.data ||
    {};
  const roomId = String(data?.room_id || data?.roomId || data?.target_room_id || "");
  if (!roomId) {
    return true;
  }

  try {
    await apiClient.post(`/rooms/${roomId}/reminder`, { source: "push_action" });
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

export async function sendPushTokenToBackend(token) {
  if (!token) return;
  if (syncPushPromise) {
    return syncPushPromise;
  }

  try {
    const lastSynced = await AsyncStorage.getItem(PUSH_TOKEN_SYNCED_KEY);
    if (lastSynced === token) {
      return;
    }

    syncPushPromise = (async () => {
      try {
        const deviceId = await getOrCreateDeviceId();
        console.log("Push token backend'e gönderiliyor:", token);
        await apiClient.post("/devices/register", {
          expo_push_token: token,
          platform: Platform.OS,
          device_id: deviceId,
          app_state: "active",
        });
        await AsyncStorage.setItem(PUSH_TOKEN_SYNCED_KEY, token);
        console.log("Push token backend'e kaydedildi.");
      } catch (err) {
        console.log("Push token kaydedilemedi:", err?.response?.data || err?.message);
      } finally {
        syncPushPromise = null;
      }
    })();

    await syncPushPromise;
  } catch (err) {
    console.log("Push token senkronizasyonu atlandı:", err?.message || err);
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
      app_state: normalizedState,
    });
    lastPresenceState = normalizedState;
    lastPresenceSentAt = now;
  } catch {
    // endpoint yoksa veya kullanıcı giriş yapmamışsa sessiz geç
  }
}

export async function unregisterPushToken() {
  try {
    const token = await getStoredPushToken();
    if (!token) return;
    await apiClient.post("/devices/unregister", { expo_push_token: token });
  } catch {
    // ignore
  } finally {
    await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
    await AsyncStorage.removeItem(PUSH_TOKEN_SYNCED_KEY);
  }
}

export async function scheduleTaskReminderNotification({
  title,
  body,
  hour = 20,
  minute = 0,
  weekday,
}) {
  const trigger = weekday
    ? {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday,
        hour,
        minute,
      }
    : {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      };

  return Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      priority: Notifications.AndroidNotificationPriority.HIGH,
    },
    trigger,
  });
}

export async function cancelScheduledNotification(notificationId) {
  if (!notificationId) return;
  if (Array.isArray(notificationId)) {
    await Promise.all(notificationId.map((id) => cancelScheduledNotification(id)));
    return;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // ignore stale notification ids
  }
}
