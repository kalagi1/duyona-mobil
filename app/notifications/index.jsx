import { getPostNotificationRoute } from "../src/lib/postNotification";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation } from "../src/lib/safeNavigation";
import { router } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Alert,
  Dimensions,
  Image,
  Linking,
  Modal,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import SearchInput from "../components/SearchInput";
import { API_CONFIG } from "../src/config/api";
import { getAvatarInitials } from "../src/lib/avatar";
import apiClient from "../src/lib/apiClient";
import { queryClient } from "../src/lib/queryClient";
import { notificationsQueryOptions, queryKeys } from "../src/services/queryOptions";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const FONT = "Roboto";
const NOTIFICATION_FETCH_LIMIT = 20;
// Sayfalama ile yuklenen eski bildirimler de tutulur (sayfa basina 20, toplamda en fazla bu kadar)
const NOTIFICATIONS_MAX_KEPT = 300;
const NOTIFICATIONS_CACHE_KEY = "duyona.notifications.cache.v1";
const NOTIFICATIONS_UNREAD_KEY = "duyona.notifications.unread.v1";
const NOTIFICATIONS_DISMISSED_KEY = "duyona.notifications.dismissed.v1";

const TABS = [
  { key: "all", label: "Tümü" },
  { key: "unread", label: "Okunmamış" },
  { key: "rooms", label: "Odalar" },
  { key: "social", label: "Sosyal" },
];

const SOCIAL_TYPES = new Set([
  "follow_request",
  "follow_accepted",
  "follow_request_accepted",
  "follow_request_rejected",
  "post_like",
  "post_comment",
  "comment_like",
  "mention",
]);

const PSYCHOLOGY_TYPES = new Set([
  "appointment_created",
  "appointment_cancelled",
  "appointment_reminder",
  "mood_daily_reminder",
  "task_assigned",
  "task_daily_reminder",
  "task_weekly_reminder",
  "education_approved",
  "new_offer",
  "session_reminder",
]);

const ROOM_TYPES = new Set([
  "room_invite",
  "room_started",
  "room_ended",
  "room_message",
  "room_category_opened",
  "room_followed_scheduled",
  "room_category_planned",
  "room_rescheduled",
  "room_reminder",
  "room_host_starting_soon",
  "room_cancelled",
  "room_speaker_permission_granted",
  "room_speaker_permission_denied",
]);

const SOCIAL_EXTRA_TYPES = new Set([
  "story_like",
  "story_comment",
  "story_comment_reply",
  "story_view",
]);

const HIDDEN_SERVICE_NOTIFICATION_TYPES = new Set([
  ...PSYCHOLOGY_TYPES,
  "session_started",
  "session_joined",
  "appointment_paid",
  "appointment_completed",
]);

export const unstable_settings = {
  headerShown: false,
};

function getNotificationBodyText(item) {
  const body = item?.body;
  if (typeof body === "string") return body;
  if (typeof body === "number") return String(body);
  if (!body || typeof body !== "object") return "";

  return String(
    body?.message ||
      body?.body ||
      body?.text ||
      body?.content ||
      body?.question?.question ||
      body?.question ||
      ""
  );
}

function getNotificationTitleText(item) {
  const title = item?.title;
  if (typeof title === "string") return title;
  if (typeof title === "number") return String(title);
  if (!title || typeof title !== "object") return "Bildirim";

  return String(
    title?.message ||
      title?.title ||
      title?.text ||
      title?.content ||
      title?.sender ||
      "Bildirim"
  );
}

function getTabByNotification(item) {
  const type = String(item?.data?.type || "").toLowerCase();
  const text = `${item?.title || ""} ${getNotificationBodyText(item)}`.toLowerCase();

  if (
    ROOM_TYPES.has(type) ||
    type.includes("room") ||
    text.includes("oda") ||
    text.includes("sohbet")
  ) {
    return "rooms";
  }

  if (
    PSYCHOLOGY_TYPES.has(type) ||
    type.includes("appointment") ||
    type.includes("task") ||
    type.includes("education") ||
    text.includes("randevu") ||
    text.includes("seans") ||
    text.includes("görev") ||
    text.includes("terapi") ||
    text.includes("psikolog")
  ) {
    return "psychology";
  }

  if (
    SOCIAL_TYPES.has(type) ||
    SOCIAL_EXTRA_TYPES.has(type) ||
    type.includes("follow") ||
    type.includes("comment") ||
    type.includes("like") ||
    type.includes("post") ||
    type.includes("story")
  ) {
    return "social";
  }

  return "social";
}

function normalizeNotifications(items) {
  const rawItems = Array.isArray(items) ? items : [];
  return [...rawItems]
    .filter((item) => {
      const type = String(item?.data?.type || "").toLowerCase();
      const text = `${getNotificationTitleText(item)} ${getNotificationBodyText(item)}`.toLocaleLowerCase("tr-TR");
      return !(
        HIDDEN_SERVICE_NOTIFICATION_TYPES.has(type) ||
        type.includes("appointment") ||
        type.includes("session") ||
        type.includes("therapy") ||
        type.includes("task") ||
        text.includes("terapi") ||
        text.includes("seans") ||
        text.includes("randevu") ||
        text.includes("psikolog")
      );
    })
    .sort((a, b) => {
      const aTime = new Date(a?.created_at || 0).getTime();
      const bTime = new Date(b?.created_at || 0).getTime();
      return bTime - aTime;
    })
    .slice(0, NOTIFICATIONS_MAX_KEPT);
}

function getFollowRequestId(item) {
  const data = item?.data || {};
  return (
    data.follow_id ||
    data.follow_request_id ||
    data.request_id ||
    data.relation_id ||
    data.user_follow_id ||
    item?.follow_id ||
    item?.follow_request_id
  );
}

function formatDateLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) {
    return `Dün ${date.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}`;
  }

  return date.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit" });
}

function formatRelativeTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = Date.now();
  const diffSec = Math.max(0, Math.floor((now - date.getTime()) / 1000));
  if (diffSec < 45) return "Şimdi";
  if (diffSec < 3600) return `${Math.max(1, Math.floor(diffSec / 60))} dk önce`;
  if (diffSec < 86400) return `${Math.max(1, Math.floor(diffSec / 3600))} sa önce`;
  return formatDateLabel(value);
}

function getDayGroup(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Daha Eski";
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const now = new Date();
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86400000);
  if (dayDiff <= 0) return "Bugün";
  if (dayDiff === 1) return "Dün";
  if (dayDiff < 7) return "Bu Hafta";
  if (date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear()) return "Bu Ay";
  return "Daha Eski";
}

const mediaUrl = (raw) => {
  if (!raw) return null;
  const value = String(raw);
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  const cleaned = value.replace(/^\/+/, "");
  const baseFront =
    API_CONFIG.FRONT_URL ||
    (API_CONFIG.BASE_URL ? API_CONFIG.BASE_URL.replace(/\/api\/?$/, "/") : "");
  if (cleaned.startsWith("storage/")) return `${baseFront}${cleaned}`;
  return `${baseFront}storage/${cleaned}`;
};

function getNotificationIcon(item) {
  const type = String(item?.data?.type || "").toLowerCase();

  if (type.includes("room")) return "volume-medium-outline";
  if (type.includes("appointment") || type.includes("session")) return "calendar-outline";
  if (type.includes("task")) return "checkmark-done-outline";
  if (type.includes("follow") || type.includes("like")) return "heart-outline";
  return "notifications-outline";
}

function getNotificationTone(item) {
  const type = String(item?.data?.type || "").toLowerCase();
  if (type.includes("room")) {
    return {
      bg: "#DDF6EB",
      icon: "#39A36C",
      accentBg: "#E6F7EF",
      accentText: "#3CA06E",
    };
  }
  if (type.includes("appointment") || type.includes("session") || type.includes("task")) {
    return {
      bg: "#FBF1DB",
      icon: "#C78A1A",
      accentBg: "#FFF4D9",
      accentText: "#BE8918",
    };
  }
  return {
    bg: "#F6E8DB",
    icon: PRIMARY,
    accentBg: "#FFF0E6",
    accentText: PRIMARY,
  };
}

function getInitialsLabel(item) {
  const source =
    item?.data?.actor_name ||
    item?.data?.sender_name ||
    getNotificationTitleText(item);
  return getAvatarInitials(source, "DY");
}

function getMetaLine(item) {
  const raw =
    item?.data?.subtitle ||
    item?.data?.meta ||
    item?.data?.description ||
    item?.data?.room_meta;
  if (raw) return String(raw);

  const type = String(item?.data?.type || "").toLowerCase();
  if (type === "room_started" || type === "room_category_opened") {
    const host = item?.data?.host_name || item?.data?.moderator_name;
    const participants = item?.data?.participant_count || item?.data?.participants;
    const capacity = item?.data?.capacity;
    const parts = [];
    if (host) parts.push(`Dan. ${host} yönetiminde`);
    if (participants || capacity) parts.push(`${participants || 0}/${capacity || 0} katılımcı`);
    return parts.join(" · ");
  }
  return "";
}

function getNotificationActionLabel(item) {
  const type = String(item?.data?.type || "").toLowerCase();
  if (type === "room_started" || type === "room_category_opened") return "Odaya Katıl";
  if (type === "room_invite") return "Odaya Dön";
  if (
    type === "room_followed_scheduled" ||
    type === "room_reminder" ||
    type === "room_host_starting_soon"
  ) {
    return "Hazırlan";
  }
  if (type === "room_category_planned" || type === "room_rescheduled") {
    return "Detaya Git";
  }
  if (
    type === "appointment_created" ||
    type === "appointment_cancelled" ||
    type === "appointment_reminder"
  ) {
    return "Detaya Git";
  }
  if (type === "mood_daily_reminder") return "Ruh Haline Git";
  return "";
}

function getNotificationStatusChip(item) {
  const type = String(item?.data?.type || "").toLowerCase();
  if (type === "room_started" || type === "room_category_opened") {
    return { label: "CANLI", bg: "#DDF6EB", color: "#3CA06E" };
  }
  if (
    type === "room_followed_scheduled" ||
    type === "room_category_planned" ||
    type === "room_rescheduled" ||
    type === "room_reminder" ||
    type === "room_host_starting_soon"
  ) {
    return { label: "YAKLAŞAN", bg: "#FFF4D9", color: "#BE8918" };
  }
  return null;
}

function getNotificationActorId(item) {
  return String(
    item?.data?.actor_id ||
      item?.data?.sender_id ||
      item?.data?.from_user_id ||
      item?.data?.follower_id ||
      item?.data?.user_id ||
      "",
  ).trim();
}

function getNotificationSecondaryBadge(item) {
  const type = String(item?.data?.type || "").toLowerCase();
  if (type === "room_invite") {
    return {
      icon: "mic",
      bg: "#E6F7EF",
      color: "#39A36C",
    };
  }
  return null;
}

export default function NotificationsScreen() {
  // Bu ekran duz bir expo-router route'u (Tabs.tsx'in izole klasik
  // Tab.Navigator'i disinda) - useNavigation()/useFocusEffect() context
  // bulamayip 'Couldn't find a navigation object' ile cokerdi.
  let navigation = null;
  try {
    navigation = useNavigation();
  } catch {
    navigation = null;
  }
  const [notifications, setNotifications] = useState([]);
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState([]);
  const [activeTab, setActiveTab] = useState("all");
  const [educationModalVisible, setEducationModalVisible] = useState(false);
  const [selectedEducation, setSelectedEducation] = useState(null);
  const [followActionBusyId, setFollowActionBusyId] = useState(null);
  const [roomReminderBusyId, setRoomReminderBusyId] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [toastText, setToastText] = useState("");
  const toastAnim = React.useRef(new Animated.Value(0)).current;
  const [hasMore, setHasMore] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [menuNotificationId, setMenuNotificationId] = useState(null);
  const [menuAnchorY, setMenuAnchorY] = useState(116);

  const filterDismissedNotifications = useCallback(
    (items) =>
      (Array.isArray(items) ? items : []).filter(
        (item) => !dismissedNotificationIds.includes(String(item?.id || ""))
      ),
    [dismissedNotificationIds]
  );

  const persistNotifications = useCallback(async (items) => {
    const normalized = normalizeNotifications(filterDismissedNotifications(items));
    setNotifications(normalized);
    queryClient.setQueryData(
      queryKeys.notifications(NOTIFICATION_FETCH_LIMIT),
      normalized
    );
    try {
      await AsyncStorage.multiSet([
        [NOTIFICATIONS_CACHE_KEY, JSON.stringify(normalized)],
        [NOTIFICATIONS_UNREAD_KEY, normalized.some((item) => !item?.is_read) ? "1" : "0"],
      ]);
    } catch {
      // Storage sync is best-effort only.
    }
    return normalized;
  }, [filterDismissedNotifications]);

  const hydrateCachedNotifications = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(NOTIFICATIONS_CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) {
        setNotifications(normalizeNotifications(filterDismissedNotifications(parsed)));
      }
    } catch {
      // sessiz
    }
  }, [filterDismissedNotifications]);

  const hydrateDismissedNotifications = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(NOTIFICATIONS_DISMISSED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      setDismissedNotificationIds(Array.isArray(parsed) ? parsed.map((item) => String(item)) : []);
    } catch {
      setDismissedNotificationIds([]);
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await queryClient.fetchQuery(
        notificationsQueryOptions(NOTIFICATION_FETCH_LIMIT)
      );
      return await persistNotifications(Array.isArray(data) ? data : []);
    } catch (_err) {
      // sessiz
      return [];
    }
  }, [persistNotifications]);

  useEffect(() => {
    hydrateDismissedNotifications();
  }, [hydrateDismissedNotifications]);

  useEffect(() => {
    hydrateCachedNotifications();
  }, [hydrateCachedNotifications]);

  const loadMoreNotifications = useCallback(async () => {
    if (loadingMore || !hasMore || notifications.length === 0) return;
    const ids = notifications
      .map((item) => Number(item?.id))
      .filter((id) => Number.isFinite(id));
    if (ids.length === 0) return;
    const beforeId = Math.min(...ids);

    setLoadingMore(true);
    try {
      const { data } = await apiClient.get("/notifications", {
        params: { limit: NOTIFICATION_FETCH_LIMIT, before_id: beforeId },
      });
      const incoming = Array.isArray(data) ? data : [];
      const known = new Set(notifications.map((item) => String(item?.id || "")));
      const fresh = incoming.filter((item) => !known.has(String(item?.id || "")));
      if (fresh.length === 0) {
        // sunucu eski surumse (sayfalama yok) ya da liste bitti
        setHasMore(false);
      } else {
        await persistNotifications([...notifications, ...fresh]);
      }
    } catch (_err) {
      // sessiz; kullanici tekrar kaydirinca yeniden dener
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, notifications, persistNotifications]);

  const markAllRead = useCallback(async (items = notifications) => {
    try {
      await apiClient.post("/notifications/read-all");
      const nextNotifications = (Array.isArray(items) ? items : []).map((n) => ({ ...n, is_read: true }));
      queryClient.setQueryData(
        queryKeys.notifications(NOTIFICATION_FETCH_LIMIT),
        nextNotifications
      );
      await persistNotifications(nextNotifications);
    } catch (_err) {
      // sessiz
    }
  }, [notifications, persistNotifications]);

  // Ekrana girince bildirimler OTOMATIK okundu yapilmaz: her bildirim basinca
  // okundu olur, topluca okundu icin ust kosedeki isaret kullanilir.
  const hydrateAndMarkRead = useCallback(async () => {
    await hydrateDismissedNotifications();
    await hydrateCachedNotifications();
    setHasMore(true);
    await fetchNotifications();
  }, [fetchNotifications, hydrateCachedNotifications, hydrateDismissedNotifications]);

  useEffect(() => {
    hydrateAndMarkRead();
    if (!navigation?.addListener) return undefined;
    return navigation.addListener("focus", hydrateAndMarkRead);
  }, [navigation, hydrateAndMarkRead]);

  const deleteNotificationItem = useCallback(
    async (item) => {
      const notificationId = String(item?.id || "");
      if (!notificationId) return;
      const nextDismissed = Array.from(new Set([...dismissedNotificationIds, notificationId]));
      setMenuNotificationId(null);
      setDismissedNotificationIds(nextDismissed);
      try {
        await AsyncStorage.setItem(NOTIFICATIONS_DISMISSED_KEY, JSON.stringify(nextDismissed));
      } catch {
        // sessiz
      }
      const nextNotifications = notifications.filter(
        (notification) => String(notification?.id || "") !== notificationId
      );
      await persistNotifications(nextNotifications);
    },
    [dismissedNotificationIds, notifications, persistNotifications]
  );

  const openEducationModal = async (educationId) => {
    if (!educationId) return;
    try {
      const { data } = await apiClient.get(`/educations/${educationId}`);
      setSelectedEducation(data || null);
      setEducationModalVisible(true);
    } catch (_err) {
      // sessiz
    }
  };

  const handleFollowRequestAction = async (item, action) => {
    const followId = getFollowRequestId(item);
    if (!followId || followActionBusyId) return;

    setFollowActionBusyId(String(item?.id || followId));
    try {
      await apiClient.post(`/follows/${followId}/${action}`);
      await persistNotifications(
        notifications.filter((n) => String(n?.id || "") !== String(item?.id || ""))
      );
    } catch (error) {
      const status = error?.response?.status;
      const message = String(error?.response?.data?.message || "").toLowerCase();
      if (status === 404 || status === 422 || message.includes("beklemede değil")) {
        await persistNotifications(
          notifications.filter((n) => String(n?.id || "") !== String(item?.id || ""))
        );
      } else {
        Alert.alert("Takip isteği", "Takip isteği güncellenemedi. Lütfen tekrar deneyin.");
      }
    } finally {
      setFollowActionBusyId(null);
    }
  };

  const handleNotificationPress = async (item) => {
    if (!item?.is_read) {
      const nextNotifications = notifications.map((n) =>
        String(n?.id) === String(item?.id) ? { ...n, is_read: true } : n
      );
      await persistNotifications(nextNotifications);
      try {
        await apiClient.post(`/notifications/${item.id}/read`);
      } catch {
        // sessiz
      }
    }

    if (item?.data?.campaign_id) {
      apiClient.post("/notifications/track-open", { campaign_id: item.data.campaign_id }).catch(() => {});
    }

    const webUrl = String(item?.data?.web_url || "").trim();
    if (webUrl && /^https:\/\/(www\.)?duyona\.com(?:\/|$)/i.test(webUrl)) {
      await Linking.openURL(webUrl);
      return;
    }

    if (item?.data?.type === "education_approved") {
      await openEducationModal(item?.data?.education_id);
      return;
    }

    if (
      item?.data?.type === "appointment_created" ||
      item?.data?.type === "appointment_cancelled" ||
      item?.data?.type === "appointment_reminder"
    ) {
      // Randevu/seans akisi mobilde kapali (duyona.com'a tasindi). Eskiden
      // /appointment/appointment-detail veya /appointment/list'e gidiyordu ama
      // _layout bu ekranlari ana sayfaya yonlendirdigi icin "olu" tiklamaydi.
      // Bildirim sadece okundu isaretlenir, yonlendirme yok.
      return;
    }

    if (item?.data?.type === "mood_daily_reminder") {
      router.push("/profile/mood-history");
      return;
    }

    if (
      (
        item?.data?.type === "room_invite" ||
        item?.data?.type === "room_category_opened" ||
        item?.data?.type === "room_followed_scheduled" ||
        item?.data?.type === "room_category_planned" ||
        item?.data?.type === "room_rescheduled" ||
        item?.data?.type === "room_reminder" ||
        item?.data?.type === "room_host_starting_soon"
      ) &&
      item?.data?.room_id
    ) {
      const shouldAutoJoin =
        item?.data?.type === "room_reminder" || item?.data?.type === "room_host_starting_soon";
      router.push({
        pathname: `/rooms/${item.data.room_id}`,
        params: shouldAutoJoin ? { autoJoin: "1" } : undefined,
      });
      return;
    }

    if (
      (item?.data?.type === "post_like" ||
        item?.data?.type === "post_comment" ||
        item?.data?.type === "post_comment_reply") &&
      item?.data?.post_id
    ) {
      router.push(getPostNotificationRoute(item.data));
      return;
    }

    if (
      (item?.data?.type === "story_like" ||
        item?.data?.type === "story_comment" ||
        item?.data?.type === "story_comment_reply") &&
      item?.data?.story_id
    ) {
      const storyUserId =
        item?.data?.story_user_id ||
        item?.data?.target_user_id ||
        item?.data?.actor_id ||
        item?.data?.sender_id;

      router.push({
        pathname: "/home",
        params: {
          story_id: String(item.data.story_id),
          ...(storyUserId ? { story_user_id: String(storyUserId) } : {}),
        },
      });
      return;
    }

    if (
      item?.data?.type === "task_assigned" ||
      item?.data?.type === "task_daily_reminder" ||
      item?.data?.type === "task_weekly_reminder"
    ) {
      let freq = String(item?.data?.frequency || "").toLowerCase();
      if (!freq && item?.data?.task_id) {
        try {
          const { data } = await apiClient.get(`/tasks/${item.data.task_id}`);
          freq = String(data?.frequency || "").toLowerCase();
        } catch {
          // sessiz
        }
      }

      router.push({
        pathname: "/home",
        params: {
          task_id: String(item?.data?.task_id || ""),
          frequency: freq === "weekly" ? "weekly" : "daily",
        },
      });
      return;
    }

    if (item?.data?.post_id) {
      router.push(getPostNotificationRoute(item.data));
      return;
    }

    // Eşleşen bir hedef yoksa: bildirimi tetikleyen kişinin profilini aç
    // (takip, takip kabul, bahsetme, beğeni vb. — "boşa tıklama" olmasın).
    const actorId = String(
      item?.data?.actor_id ||
        item?.data?.sender_id ||
        item?.data?.from_user_id ||
        item?.data?.follower_id ||
        item?.data?.user_id ||
        "",
    ).trim();
    if (actorId) {
      router.push({
        pathname: "/appointment/detail",
        params: {
          id: actorId,
          role: String(item?.data?.actor_role || "user"),
          name: String(item?.data?.actor_name || ""),
          username: String(item?.data?.actor_username || ""),
        },
      });
    }
  };

  const openActorProfile = (item) => {
    const actorId = getNotificationActorId(item);
    if (!actorId) return;
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: actorId,
        role: String(item?.data?.actor_role || "user"),
        name: String(item?.data?.actor_name || ""),
        username: String(item?.data?.actor_username || ""),
      },
    });
  };

  const handleRoomReminderCreate = async (item) => {
    const roomId = String(item?.data?.room_id || "");
    const notificationId = String(item?.id || roomId);
    if (!roomId || roomReminderBusyId) return;

    setRoomReminderBusyId(notificationId);
    try {
      await apiClient.post(`/rooms/${roomId}/reminder`, { source: "notification" });
      await persistNotifications(
        notifications.map((n) =>
          String(n?.id || "") === String(item?.id || "")
            ? {
                ...n,
                data: {
                  ...(n?.data || {}),
                  reminder_created: true,
                },
              }
            : n
        )
      );
    } catch {
      // sessiz
    } finally {
      setRoomReminderBusyId(null);
    }
  };

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item?.is_read).length,
    [notifications]
  );

  const searchResults = useMemo(() => {
    const query = String(searchText || "").trim().toLocaleLowerCase("tr-TR");
    if (!query) return notifications.slice(0, 12);
    return notifications.filter((item) => {
      const title = getNotificationTitleText(item).toLocaleLowerCase("tr-TR");
      const body = getNotificationBodyText(item).toLocaleLowerCase("tr-TR");
      const meta = getMetaLine(item).toLocaleLowerCase("tr-TR");
      return title.includes(query) || body.includes(query) || meta.includes(query);
    });
  }, [notifications, searchText]);

  const filteredNotifications = useMemo(() => {
    if (activeTab === "all") return notifications;
    if (activeTab === "unread") return notifications.filter((item) => !item?.is_read);
    return notifications.filter((item) => getTabByNotification(item) === activeTab);
  }, [notifications, activeTab]);

  const sections = useMemo(() => {
    const order = ["Bugün", "Dün", "Bu Hafta", "Bu Ay", "Daha Eski"];
    const buckets = new Map(order.map((title) => [title, []]));
    filteredNotifications.forEach((item) => {
      buckets.get(getDayGroup(item?.created_at)).push(item);
    });
    return order
      .filter((title) => buckets.get(title).length)
      .map((title) => ({ title, data: buckets.get(title) }));
  }, [filteredNotifications]);

  const renderNotificationCard = (item, { compact = false, onPress } = {}) => {
    const iconName = getNotificationIcon(item);
    const notifType = String(item?.data?.type || "").toLowerCase();
    const leftAvatar = mediaUrl(item?.data?.actor_profile_image || item?.data?.actor_avatar_url);
    const isFollowRequest = notifType === "follow_request";
    const canCreateRoomReminder =
      notifType === "room_followed_scheduled" &&
      Boolean(item?.data?.room_id) &&
      !Boolean(item?.data?.reminder_created);
    const followActionId = String(item?.id || getFollowRequestId(item) || "");
    const followBusy = followActionBusyId === followActionId;
    const roomReminderBusy = roomReminderBusyId === followActionId;
    const titleText = getNotificationTitleText(item);
    const bodyText = getNotificationBodyText(item);
    const tone = getNotificationTone(item);
    const actorInitials = getInitialsLabel(item);
    const metaLine = getMetaLine(item);
    const showUnread = !item?.is_read;
    const statusChip = getNotificationStatusChip(item);
    const actionLabel = getNotificationActionLabel(item);
    const secondaryBadge = getNotificationSecondaryBadge(item);

    // Metin yogunlugunu azalt: baslik/meta ile ayni olan body'yi tekrar gosterme
    const norm = (s) => String(s || "").trim().toLocaleLowerCase("tr-TR");
    const showMeta = Boolean(metaLine) && norm(metaLine) !== norm(bodyText);
    const showBody =
      Boolean(bodyText) &&
      norm(bodyText) !== norm(titleText) &&
      norm(bodyText) !== norm(metaLine);

    return (
      <TouchableOpacity
        style={[
          styles.itemRow,
          compact && styles.itemRowCompact,
          showUnread && !compact && styles.itemRowUnread,
        ]}
        activeOpacity={0.82}
        onPress={() => {
          if (onPress) {
            onPress(item);
            return;
          }
          handleNotificationPress(item);
        }}
      >
        <View style={styles.itemUnreadRail}>{showUnread ? <View style={styles.unreadDot} /> : null}</View>

        <View style={styles.itemLeadingColumn}>
          {leftAvatar ? (
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!getNotificationActorId(item)}
              onPress={() => openActorProfile(item)}
              hitSlop={6}
              style={styles.itemAvatarWrap}
            >
              <Image source={{ uri: leftAvatar }} style={styles.actorAvatar} />
            </TouchableOpacity>
          ) : notifType.includes("follow") ? (
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!getNotificationActorId(item)}
              onPress={() => openActorProfile(item)}
              hitSlop={6}
              style={[styles.itemIconWrap, { backgroundColor: tone.bg }]}
            >
              <Text style={[styles.initialsText, { color: tone.icon }]}>{actorInitials}</Text>
            </TouchableOpacity>
          ) : (
            <View style={[styles.itemIconWrap, { backgroundColor: tone.bg }]}>
              <Ionicons name={iconName} size={22} color={tone.icon} />
            </View>
          )}
          {secondaryBadge ? (
            <View style={[styles.itemMiniBadge, { backgroundColor: secondaryBadge.bg }]}>
              <Ionicons name={secondaryBadge.icon} size={11} color={secondaryBadge.color} />
            </View>
          ) : null}
        </View>

        <View style={styles.itemMain}>
          <View style={styles.itemTopRow}>
            <View style={styles.itemTitleWrap}>
              <Text style={styles.itemTitle}>{titleText}</Text>
            </View>
            <TouchableOpacity
              style={styles.itemMenuBtn}
              activeOpacity={0.7}
              onPress={(e) => {
                const pageY = e?.nativeEvent?.pageY || 116;
                const screenH = Dimensions.get("window").height;
                setMenuAnchorY(Math.min(Math.max(pageY - 8, 60), screenH - 140));
                setMenuNotificationId(String(item?.id || ""));
              }}
            >
              <Ionicons name="ellipsis-vertical" size={15} color="#98A0B3" />
            </TouchableOpacity>
          </View>

          {showMeta ? <Text style={styles.itemMeta}>{metaLine}</Text> : null}
          {showBody ? <Text style={styles.itemBody} numberOfLines={3}>{bodyText}</Text> : null}

          <View style={styles.itemFooterRow}>
            <Text style={styles.itemTime}>{formatRelativeTime(item?.created_at)}</Text>
            {statusChip ? (
              <>
                <Text style={styles.itemFooterDot}>·</Text>
                <View style={[styles.statusChip, { backgroundColor: statusChip.bg }]}>
                  <Text style={[styles.statusChipText, { color: statusChip.color }]}>{statusChip.label}</Text>
                </View>
              </>
            ) : null}
            {actionLabel ? (
              <>
                <Text style={styles.itemFooterDot}>·</Text>
                <Text style={styles.itemActionLink}>{actionLabel}</Text>
              </>
            ) : null}
          </View>

          {isFollowRequest ? (
            <View style={styles.followActionsRow}>
              <TouchableOpacity
                style={[styles.followActionBtn, styles.followRejectBtn]}
                activeOpacity={0.85}
                disabled={followBusy}
                onPress={() => handleFollowRequestAction(item, "reject")}
              >
                {followBusy ? (
                  <ActivityIndicator size="small" color="#7A3B2F" />
                ) : (
                  <Text style={styles.followRejectText}>Reddet</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.followActionBtn, styles.followAcceptBtn]}
                activeOpacity={0.85}
                disabled={followBusy}
                onPress={() => handleFollowRequestAction(item, "accept")}
              >
                {followBusy ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.followAcceptText}>Kabul Et</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}

          {canCreateRoomReminder ? (
            <View style={styles.followActionsRow}>
              <TouchableOpacity
                style={[styles.followActionBtn, styles.followAcceptBtn]}
                activeOpacity={0.85}
                disabled={roomReminderBusy}
                onPress={() => handleRoomReminderCreate(item)}
              >
                {roomReminderBusy ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.followAcceptText}>Hatırlatıcı Oluştur</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  const showToast = useCallback(
    (text) => {
      setToastText(text);
      toastAnim.stopAnimation();
      toastAnim.setValue(0);
      Animated.sequence([
        Animated.timing(toastAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.delay(1600),
        Animated.timing(toastAnim, { toValue: 0, duration: 260, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) setToastText("");
      });
    },
    [toastAnim]
  );

  const handleMarkAllReadPress = useCallback(async () => {
    if (unreadCount === 0) {
      showToast("Okunmamış bildirimin yok");
      return;
    }
    // NOT: onPress'in verdigi event markAllRead'e gecmemeli, yoksa liste bosalir.
    await markAllRead(notifications);
    showToast("Tüm bildirimler okundu");
  }, [markAllRead, notifications, showToast, unreadCount]);

  const renderItem = ({ item }) => renderNotificationCard(item);

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <AppHeader
          title="Bildirimler"
          showBack
          onBackPress={() => (navigation?.goBack ? navigation.goBack() : router.back())}
          rightContent={
            <View style={styles.headerActions}>
              <AppHeader.IconButton icon="search-outline" onPress={() => setSearchOpen(true)} chromeless />
              <View>
                <AppHeader.IconButton
                  icon="checkmark-circle-outline"
                  onPress={handleMarkAllReadPress}
                  color={unreadCount === 0 ? "#C5CBD6" : undefined}
                  chromeless
                />
                {unreadCount > 0 ? (
                  <View pointerEvents="none" style={styles.markAllBadge}>
                    <Text style={styles.markAllBadgeText}>
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          }
          backgroundColor={BG}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroller}
        contentContainerStyle={styles.tabsRow}
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.key;
          const count =
            tab.key === "unread"
              ? unreadCount
              : tab.key === "rooms"
                ? notifications.filter((item) => getTabByNotification(item) === "rooms").length
                : null;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabBtn, active ? styles.tabBtnActive : null]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.tabText, active ? styles.tabTextActive : null]}>{tab.label}</Text>
              {count ? (
                <View style={[styles.tabBadge, active ? styles.tabBadgeActive : null]}>
                  <Text style={[styles.tabBadgeText, active ? styles.tabBadgeTextActive : null]}>{count}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id?.toString?.() ?? String(item.id)}
        renderItem={renderItem}
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle}>{section.title.toLocaleUpperCase("tr-TR")}</Text>
        )}
        ListHeaderComponent={<View style={styles.listStartTightener} />}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        stickySectionHeadersEnabled={false}
        ItemSeparatorComponent={() => <View style={styles.itemSeparator} />}
        onEndReached={loadMoreNotifications}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          loadingMore ? (
            <View style={styles.footerLoading}>
              <ActivityIndicator color={PRIMARY} />
            </View>
          ) : sections.length > 0 && !hasMore ? (
            <Text style={styles.footerEnd}>Tüm bildirimler yüklendi</Text>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIconCircle}>
              <Ionicons
                name={
                  searchText.trim()
                    ? "search-outline"
                    : activeTab === "unread"
                      ? "checkmark-done-outline"
                      : activeTab === "rooms"
                        ? "mic-outline"
                        : activeTab === "social"
                          ? "people-outline"
                          : "notifications-outline"
                }
                size={26}
                color={PRIMARY}
              />
            </View>
            <Text style={styles.emptyTitle}>
              {searchText.trim()
                ? "Sonuç bulunamadı"
                : activeTab === "unread"
                  ? "Hepsini okudun"
                  : activeTab === "rooms"
                    ? "Oda bildirimi yok"
                    : activeTab === "social"
                      ? "Sosyal bildirim yok"
                      : "Şimdilik sessiz"}
            </Text>
            <Text style={styles.emptySub}>
              {searchText.trim()
                ? "Aramanla eşleşen bir bildirim yok. Başka bir kelime deneyebilirsin."
                : activeTab === "unread"
                  ? "Okunmamış bildirimin kalmadı. Yeni bir hareket olunca burada görünür."
                  : activeTab === "rooms"
                    ? "Takip ettiğin odalar ve hatırlatmalar burada görünür."
                    : activeTab === "social"
                      ? "Takip, beğeni ve yorumlar burada görünür."
                      : "Bir hareket olduğunda burada göreceksin."}
            </Text>
          </View>
        }
      />

      {toastText ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            {
              opacity: toastAnim,
              transform: [
                {
                  translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }),
                },
              ],
            },
          ]}
        >
          <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
          <Text style={styles.toastText}>{toastText}</Text>
        </Animated.View>
      ) : null}

      <Modal
        visible={Boolean(menuNotificationId)}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuNotificationId(null)}
      >
        <View style={styles.menuOverlay}>
          <TouchableOpacity style={styles.menuBackdrop} activeOpacity={1} onPress={() => setMenuNotificationId(null)} />
          <View style={[styles.menuCard, { marginTop: menuAnchorY }]}>
            <TouchableOpacity
              style={styles.menuActionRow}
              activeOpacity={0.82}
              onPress={() => {
                const target = notifications.find((item) => String(item?.id || "") === String(menuNotificationId));
                if (target) {
                  deleteNotificationItem(target);
                } else {
                  setMenuNotificationId(null);
                }
              }}
            >
              <Ionicons name="trash-outline" size={18} color="#DC2626" />
              <Text style={styles.menuActionTextDanger}>Bildirimi Sil</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={searchOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSearchOpen(false)}
      >
        <View style={styles.searchOverlay}>
          <TouchableOpacity style={styles.searchBackdrop} activeOpacity={1} onPress={() => setSearchOpen(false)} />
          <View style={styles.searchModalCard}>
            <SearchInput
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Bildirimlerde ara"
              fieldStyle={styles.searchInputRow}
              iconColor="#7C8497"
              clearIconColor="#9AA1B2"
              placeholderTextColor="#9AA1B2"
              autoFocus
            />

            <ScrollView
              style={styles.searchResultsList}
              contentContainerStyle={styles.searchResultsContent}
              keyboardShouldPersistTaps="handled"
            >
              {searchResults.length ? (
                searchResults.map((item) => (
                  <View key={`search-result-${item.id}`}>
                    {renderNotificationCard(item, {
                      compact: true,
                      onPress: (pressedItem) => {
                        setSearchOpen(false);
                        setSearchText("");
                        handleNotificationPress(pressedItem);
                      },
                    })}
                  </View>
                ))
              ) : (
                <Text style={styles.searchEmpty}>Sonuc bulunamadı.</Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={educationModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEducationModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Eğitim Onayı</Text>
            {selectedEducation ? (
              <View style={styles.modalContent}>
                <Text style={styles.modalLabel}>
                  Okul: <Text style={styles.modalValue}>{selectedEducation.school}</Text>
                </Text>
                {selectedEducation.degree ? (
                  <Text style={styles.modalLabel}>
                    Derece: <Text style={styles.modalValue}>{selectedEducation.degree}</Text>
                  </Text>
                ) : null}
                {selectedEducation.field ? (
                  <Text style={styles.modalLabel}>
                    Bölüm: <Text style={styles.modalValue}>{selectedEducation.field}</Text>
                  </Text>
                ) : null}
                {selectedEducation.start_year || selectedEducation.end_year ? (
                  <Text style={styles.modalLabel}>
                    Yıllar:{" "}
                    <Text style={styles.modalValue}>
                      {selectedEducation.start_year || "-"} - {selectedEducation.end_year || "-"}
                    </Text>
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text style={styles.modalValue}>Eğitim bilgisi yüklenemedi.</Text>
            )}

            <TouchableOpacity style={styles.modalButton} onPress={() => setEducationModalVisible(false)}>
              <Text style={styles.modalButtonText}>Kapat</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
  },
  header: {
    paddingTop: 0,
    paddingBottom: 0,
    backgroundColor: BG,
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 2,
    paddingVertical: 7,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E4E6EC",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1F2430",
    fontFamily: FONT,
  },
  headerPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 0,
    borderColor: "transparent",
  },
  headerPillButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  tabsScroller: {
    flexGrow: 0,
    marginBottom: 0,
  },
  tabsRow: {
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 0,
    gap: 8,
  },
  tabBtn: {
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E7EAF0",
    backgroundColor: "#F7F8FA",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
  },
  tabBtnActive: {
    backgroundColor: "#111111",
    borderColor: "#111111",
  },
  tabText: {
    color: "#5E6472",
    fontSize: 13,
    fontWeight: "700",
    fontFamily: FONT,
  },
  tabTextActive: {
    color: "#FFFFFF",
  },
  tabBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#EEF1F5",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  tabBadgeActive: {
    backgroundColor: "#FFFFFF",
  },
  tabBadgeText: {
    color: "#5E6472",
    fontSize: 11,
    fontWeight: "800",
    fontFamily: FONT,
  },
  tabBadgeTextActive: {
    color: "#111111",
  },
  list: {
    flex: 1,
    alignSelf: "stretch",
  },
  listContent: {
    backgroundColor: "#FFFFFF",
    paddingTop: 12,
    paddingBottom: 24,
    paddingHorizontal: 0,
    justifyContent: "flex-start",
  },
  listStartTightener: {
    height: 4,
  },
  sectionTitle: {
    marginTop: 8,
    marginBottom: 8,
    paddingHorizontal: 12,
    color: "#7D8496",
    fontSize: 11,
    fontWeight: "800",
    fontFamily: FONT,
  },
  itemSeparator: {
    height: 8,
    backgroundColor: "transparent",
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EEF1F5",
    marginHorizontal: 12,
  },
  itemRowCompact: {
    paddingHorizontal: 0,
    paddingVertical: 10,
    borderWidth: 0,
    borderRadius: 0,
    marginHorizontal: 0,
  },
  itemUnreadRail: {
    width: 10,
    alignItems: "flex-start",
    paddingTop: 6,
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: PRIMARY,
  },
  itemLeadingColumn: {
    width: 42,
    alignItems: "center",
    position: "relative",
  },
  itemAvatarWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: "hidden",
    backgroundColor: "#F1F3F7",
  },
  actorAvatar: {
    width: "100%",
    height: "100%",
  },
  itemIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  itemMiniBadge: {
    position: "absolute",
    right: -2,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  initialsText: {
    fontSize: 14,
    fontWeight: "800",
    fontFamily: FONT,
  },
  itemMain: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
  },
  itemTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 6,
    width: "100%",
  },
  itemTitleWrap: {
    flex: 1,
    minWidth: 0,
    paddingTop: 2,
  },
  itemMenuBtn: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: {
    color: "#1F2430",
    fontSize: 13,
    fontWeight: "700",
    fontFamily: FONT,
    textAlign: "left",
  },
  itemMeta: {
    marginTop: 3,
    color: "#7C8497",
    fontSize: 11,
    fontFamily: FONT,
    textAlign: "left",
  },
  itemBody: {
    marginTop: 5,
    color: "#667085",
    fontSize: 12,
    lineHeight: 18,
    fontFamily: FONT,
    textAlign: "left",
  },
  itemFooterRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 4,
  },
  itemTime: {
    color: "#8B94A6",
    fontSize: 11,
    fontFamily: FONT,
  },
  itemFooterDot: {
    color: "#C0C6D3",
    fontSize: 11,
    fontFamily: FONT,
  },
  statusChip: {
    paddingHorizontal: 8,
    minHeight: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  statusChipText: {
    fontSize: 10,
    fontWeight: "800",
    fontFamily: FONT,
  },
  itemActionLink: {
    color: PRIMARY,
    fontSize: 11,
    fontWeight: "700",
    fontFamily: FONT,
  },
  followActionsRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 10,
  },
  followActionBtn: {
    minWidth: 78,
    minHeight: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  followRejectBtn: {
    backgroundColor: "#F7E8E3",
  },
  followAcceptBtn: {
    backgroundColor: PRIMARY,
  },
  followRejectText: {
    color: "#7A3B2F",
    fontSize: 11,
    fontWeight: "800",
    fontFamily: FONT,
  },
  followAcceptText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
    fontFamily: FONT,
  },
  empty: {
    textAlign: "center",
    color: "#8B94A6",
    marginHorizontal: 12,
    marginTop: 6,
    paddingVertical: 28,
    fontWeight: "600",
    fontSize: 14,
    fontFamily: FONT,
    backgroundColor: "#F8F9FB",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EEF1F5",
  },
  itemRowUnread: {
    backgroundColor: `${PRIMARY}0A`,
    borderColor: `${PRIMARY}33`,
  },
  markAllBadge: {
    position: "absolute",
    top: 0,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  markAllBadgeText: { color: "#FFFFFF", fontSize: 9, fontWeight: "800", fontFamily: FONT },
  toast: {
    position: "absolute",
    bottom: 36,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: "rgba(17,24,39,0.92)",
  },
  toastText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700", fontFamily: FONT },
  footerLoading: { paddingVertical: 18, alignItems: "center" },
  footerEnd: {
    paddingVertical: 18,
    textAlign: "center",
    fontSize: 12,
    color: "#A0A8B8",
    fontFamily: FONT,
  },
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 44,
    paddingHorizontal: 32,
    marginHorizontal: 12,
    marginTop: 6,
    backgroundColor: "#F8F9FB",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EEF1F5",
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${PRIMARY}14`,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1F2430",
    fontFamily: FONT,
  },
  emptySub: {
    fontSize: 12.5,
    color: "#8B94A6",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
    fontFamily: FONT,
  },
  searchOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  menuOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.12)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
  },
  menuBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  menuCard: {
    marginTop: 116,
    marginRight: 18,
    minWidth: 176,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#EEF2F7",
    shadowColor: "#0F172A",
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  menuActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  menuActionTextDanger: {
    color: "#DC2626",
    fontSize: 14,
    fontWeight: "700",
  },
  searchBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  searchModalCard: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "72%",
    backgroundColor: "#FFFFFF",
    borderRadius: 26,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E9ECF1",
  },
  searchInputRow: {
    height: 48,
    borderRadius: 18,
    backgroundColor: "#F4F6F9",
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: "#202636",
    fontFamily: FONT,
    paddingVertical: 0,
  },
  searchResultsList: {
    marginTop: 12,
  },
  searchResultsContent: {
    gap: 0,
    paddingBottom: 4,
  },
  searchEmpty: {
    textAlign: "center",
    color: "#8B94A6",
    paddingVertical: 24,
    fontSize: 13,
    fontFamily: FONT,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#3A1F1A",
    marginBottom: 12,
    fontFamily: FONT,
  },
  modalContent: {
    gap: 6,
  },
  modalLabel: {
    fontSize: 13,
    color: "#666",
    fontFamily: FONT,
  },
  modalValue: {
    color: "#1F1F1F",
    fontWeight: "600",
    fontFamily: FONT,
  },
  modalButton: {
    marginTop: 16,
    backgroundColor: PRIMARY,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  modalButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontFamily: FONT,
  },
});
