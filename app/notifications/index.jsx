import { useLocalSearchParams } from "expo-router";
import { isStoryNotification, storyNotificationRoute } from "../src/lib/storyNotification";
import { markAllNotificationsRead, markNotificationRead, markVisibleNotificationsRead, notificationSnapshot, refreshNotifications as syncNotifications, resolveStoryNotification, subscribeNotifications } from "../src/services/notificationSync";
import { getRouteFromNotification } from "../src/services/pushNotifications";
import { EMPTY_DESCRIPTION, EMPTY_LAYOUT, EMPTY_TITLE } from "../src/theme/emptyState";
import ProfilePostTabs from "../components/ProfilePostTabs";
import MenuBottomSheet from "../components/MenuBottomSheet";
import { getPostNotificationRoute } from "../src/lib/postNotification";
import { getRoomJoinApprovalRoute, isAnonymousRoomJoinNotification } from "../src/lib/roomNotification";
import { useRoomsQuery } from "../src/hooks/useAppQueries";
import { isRoomEnded } from "../src/lib/roomDiscovery";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useIsFocused, useNavigation } from "../src/lib/safeNavigation";
import { router } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Animated, Image, Linking, SectionList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import SearchInput from "../components/SearchInput";
import NotificationAvatar from "../components/NotificationAvatar";
import { getNewFollowerId, getNotificationActor } from "../src/lib/notificationActor";
import { getAvatarInitials } from "../src/lib/avatar";
import apiClient from "../src/lib/apiClient";
import { queryClient } from "../src/lib/queryClient";
import { notificationsQueryOptions, queryKeys } from "../src/services/queryOptions";
import { ROOM_COLORS } from "../src/theme/roomAppearance";
const SHADOW_GHOST_ICON = require("../../assets/images/icon-profile.png");
const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const FONT = "Roboto";
const NOTIFICATION_FETCH_LIMIT = 20;
const NOTIFICATION_VIEWABILITY = { itemVisiblePercentThreshold: 60, minimumViewTime: 450 };
// Sayfalama ile yuklenen eski bildirimler de tutulur (sayfa basina 20, toplamda en fazla bu kadar)
const NOTIFICATIONS_MAX_KEPT = 300;
const NOTIFICATIONS_CACHE_KEY = "duyona.notifications.cache.v1";
const NOTIFICATIONS_DISMISSED_KEY = "duyona.notifications.dismissed.v1";
const TABS = [{
  key: "all",
  label: "Tümü",
  icons: ["notifications-outline", "notifications"]
}, {
  key: "unread",
  label: "Okunmamış",
  icons: ["mail-unread-outline", "mail-unread"]
}, {
  key: "rooms",
  label: "Odalar",
  icons: ["mic-outline", "mic"]
}, {
  key: "social",
  label: "Sosyal",
  icons: ["people-outline", "people"]
}];
const PSYCHOLOGY_TYPES = new Set(["appointment_created", "appointment_cancelled", "appointment_reminder", "mood_daily_reminder", "task_assigned", "task_daily_reminder", "task_weekly_reminder", "education_approved", "new_offer", "session_reminder"]);
const crisisParams = data => ({
  room_id: String(data?.room_id || ""),
  room_title: String(data?.room_title || ""),
  target_user_id: String(data?.target_user_id || ""),
  target_name: String(data?.target_name || ""),
  reporter_name: String(data?.reporter_name || ""),
  note: String(data?.note || "")
});
const ROOM_TYPES = new Set(["room_invite", "room_started", "room_ended", "room_message", "room_category_opened", "room_followed_scheduled", "room_category_planned", "room_rescheduled", "room_reminder", "room_host_starting_soon", "room_cancelled", "room_speaker_permission_granted", "room_speaker_permission_denied"]);
const HIDDEN_NOTIFICATION_TYPES = new Set([...PSYCHOLOGY_TYPES, "session_started", "session_joined", "appointment_paid", "appointment_completed", "room_join_request_approved"]);
export const unstable_settings = {
  headerShown: false
};
function getNotificationBodyText(item) {
  const body = item?.body;
  if (typeof body === "string") return body;
  if (typeof body === "number") return String(body);
  if (!body || typeof body !== "object") return "";
  return String(body?.message || body?.body || body?.text || body?.content || body?.question?.question || body?.question || "");
}
function getNotificationTitleText(item) {
  const title = item?.title;
  if (typeof title === "string") return title;
  if (typeof title === "number") return String(title);
  if (!title || typeof title !== "object") return "Bildirim";
  return String(title?.message || title?.title || title?.text || title?.content || title?.sender || "Bildirim");
}
function getTabByNotification(item) {
  const type = String(item?.data?.type || "").toLowerCase();
  if (type === "post_repost" || isStoryNotification(item?.data)) return "social";
  const text = `${item?.title || ""} ${getNotificationBodyText(item)}`.toLowerCase();
  if (ROOM_TYPES.has(type) || type.includes("room") || text.includes("oda") || text.includes("sohbet")) {
    return "rooms";
  }
  if (PSYCHOLOGY_TYPES.has(type) || type.includes("appointment") || type.includes("task") || type.includes("education") || text.includes("randevu") || text.includes("seans") || text.includes("görev") || text.includes("terapi") || text.includes("psikolog")) {
    return "psychology";
  }
  return "social";
}
function normalizeNotifications(items) {
  const rawItems = Array.isArray(items) ? items : [];
  return [...rawItems].filter(item => {
    const type = String(item?.data?.type || "").toLowerCase();
    const text = `${getNotificationTitleText(item)} ${getNotificationBodyText(item)}`.toLocaleLowerCase("tr-TR");
    if (type === "post_repost" || type === "crisis_alert" || type === "crisis_support" || isStoryNotification(item?.data)) return true;
    return !(HIDDEN_NOTIFICATION_TYPES.has(type) || type.includes("appointment") || type.includes("session") || type.includes("therapy") || type.includes("task") || text.includes("terapi") || text.includes("seans") || text.includes("randevu") || text.includes("psikolog"));
  }).sort((a, b) => {
    const aTime = new Date(a?.created_at || 0).getTime();
    const bTime = new Date(b?.created_at || 0).getTime();
    return bTime - aTime;
  }).slice(0, NOTIFICATIONS_MAX_KEPT);
}
function getFollowRequestId(item) {
  const data = item?.data || {};
  return data.follow_id || data.follow_request_id || data.request_id || data.relation_id || data.user_follow_id || item?.follow_id || item?.follow_request_id;
}
function formatDateLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const isToday = date.getDate() === now.getDate() && date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  if (isToday) {
    return date.toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit"
    });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.getDate() === yesterday.getDate() && date.getMonth() === yesterday.getMonth() && date.getFullYear() === yesterday.getFullYear();
  if (isYesterday) {
    return `Dün ${date.toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit"
    })}`;
  }
  return date.toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "2-digit"
  });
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
  const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const now = new Date();
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86400000);
  if (dayDiff <= 0) return "Bugün";
  if (dayDiff === 1) return "Dün";
  if (dayDiff < 7) return "Bu Hafta";
  if (date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear()) return "Bu Ay";
  return "Daha Eski";
}
// Henuz baslamamis oda bildirimleri ("Yaklasan" etiketi ve saat ikonu).
const UPCOMING_ROOM_TYPES = ["room_followed_scheduled", "room_category_planned", "room_rescheduled", "room_reminder", "room_host_starting_soon"];
function getNotificationIcon(item) {
  const type = String(item?.data?.type || "").toLowerCase();
  if (type === "crisis_alert") return "warning-outline";
  if (type === "post_repost") return "repeat-outline";
  if (type === "room_started") return "mic";
  if (UPCOMING_ROOM_TYPES.includes(type)) return "time-outline";
  if (type === "room_capacity_low") return "people-outline";
  if (type.includes("room")) return "chatbubbles-outline";
  if (type.includes("appointment") || type.includes("session")) return "calendar-outline";
  if (type.includes("task")) return "checkmark-done-outline";
  if (type.includes("follow") || type.includes("like")) return "heart-outline";
  return "notifications-outline";
}
function getNotificationTone(item) {
  const type = String(item?.data?.type || "").toLowerCase();
  if (type === "room_started") {
    return {
      bg: PRIMARY,
      icon: "#FFFFFF",
      accentBg: "#FFF0E6",
      accentText: PRIMARY
    };
  }
  if (UPCOMING_ROOM_TYPES.includes(type)) {
    return {
      bg: "#FFF4D9",
      icon: "#BE8918",
      accentBg: "#FFF4D9",
      accentText: "#BE8918"
    };
  }
  if (type.includes("appointment") || type.includes("session") || type.includes("task")) {
    return {
      bg: "#FBF1DB",
      icon: "#C78A1A",
      accentBg: "#FFF4D9",
      accentText: "#BE8918"
    };
  }
  return {
    bg: "#F6E8DB",
    icon: PRIMARY,
    accentBg: "#FFF0E6",
    accentText: PRIMARY
  };
}
function getInitialsLabel(item) {
  const source = item?.data?.actor_name || item?.data?.sender_name || getNotificationTitleText(item);
  return getAvatarInitials(source, "DY");
}
function getMetaLine(item) {
  const raw = item?.data?.subtitle || item?.data?.meta || item?.data?.description || item?.data?.room_meta;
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
function getLiveNotificationRoomId(item) {
  const type = String(item?.data?.type || "").toLowerCase();
  return type === "room_started" || type === "room_category_opened"
    ? String(item?.data?.room_id ?? "").trim()
    : "";
}
function getNotificationStatusChip(item, liveRoomIds) {
  const type = String(item?.data?.type || "").toLowerCase();
  if (liveRoomIds.has(getLiveNotificationRoomId(item))) {
    return {
      label: "CANLI",
      bg: "#DDF6EB",
      color: "#3CA06E"
    };
  }
  if (type === "room_followed_scheduled" || type === "room_category_planned" || type === "room_rescheduled" || type === "room_reminder" || type === "room_host_starting_soon") {
    return {
      label: "YAKLAŞAN",
      bg: "#FFF4D9",
      color: "#BE8918"
    };
  }
  return null;
}
function getNotificationSecondaryBadge(item) {
  const type = String(item?.data?.type || "").toLowerCase();
  if (type === "room_invite") {
    return {
      icon: "mic",
      bg: "#E6F7EF",
      color: "#39A36C"
    };
  }
  return null;
}
export default function NotificationsScreen({
  embedded = false
}) {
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
  const activeCacheKeyRef = React.useRef(null);
  const notificationParams = useLocalSearchParams();
  const snapshot = React.useSyncExternalStore(subscribeNotifications, notificationSnapshot);
  const focused = useIsFocused();
  const focusedRef = React.useRef(focused);
  focusedRef.current = focused;
  const seenRef = React.useRef(new Set());
  const pendingReadsRef = React.useRef(new Set());
  const notificationOwnerRef = React.useRef(snapshot.ownerId);
  const applyReadState = useCallback(items => items.map(item =>
    seenRef.current.has(String(item?.id)) && !item?.is_read ? { ...item, is_read: true } : item
  ), []);
  const markVisible = useCallback(async ({ viewableItems }) => {
    if (!focusedRef.current) return;
    const owner = notificationSnapshot().ownerId;
    if (!owner || owner !== notificationOwnerRef.current) return;
    const seen = seenRef.current;
    const pending = pendingReadsRef.current;
    const ids = viewableItems.flatMap(({ item }) => {
      const id = String(item?.id ?? "");
      if (item?.is_read || !/^[1-9]\d*$/.test(id) || seen.has(id) || pending.has(id)) return [];
      pending.add(id);
      return [id];
    });
    if (!ids.length) return;
    try {
      const readIds = await markVisibleNotificationsRead(ids);
      if (seenRef.current !== seen || !readIds.length) return;
      readIds.forEach(id => seen.add(id));
      setNotifications(applyReadState);
    } finally {
      ids.forEach(id => pending.delete(id));
    }
  }, [applyReadState]);
  useEffect(() => { void syncNotifications(); }, []);
  useEffect(() => {
    if (!notificationParams.notificationId) return;
    const snapshot=notificationSnapshot();
    void resolveStoryNotification({type:'story_notification',notification_id:notificationParams.notificationId,recipient_id:snapshot.ownerId}).then(data=>{if(data)router.replace(storyNotificationRoute(data));}).catch(()=>{});
  }, [notificationParams.notificationId]);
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
  const removingFollowerRef = React.useRef(false);
  const insets = useSafeAreaInsets();
  const listRef = React.useRef(null);
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const filterDismissedNotifications = useCallback(items => (Array.isArray(items) ? items : []).filter(item => !dismissedNotificationIds.includes(String(item?.id || ""))), [dismissedNotificationIds]);
  useEffect(() => {
    const ownerChanged = notificationOwnerRef.current !== snapshot.ownerId;
    if (ownerChanged) {
      notificationOwnerRef.current = snapshot.ownerId;
      seenRef.current = new Set();
      pendingReadsRef.current = new Set();
      setMenuNotificationId(null);
    }
    const firstPage = applyReadState(filterDismissedNotifications(snapshot.items));
    const firstPageIds = snapshot.items.map(item => Number(item?.id)).filter(Number.isFinite);
    const oldestId = firstPageIds.length ? Math.min(...firstPageIds) : 0;
    setNotifications(current => normalizeNotifications([
      ...firstPage,
      ...(ownerChanged ? [] : current.filter(item => Number(item.id) < oldestId)),
    ]));
  }, [applyReadState, filterDismissedNotifications, snapshot]);
  const cacheKey = snapshot.ownerId ? `${NOTIFICATIONS_CACHE_KEY}.${snapshot.ownerId}` : null;
  useEffect(() => {
    if (!cacheKey || initialLoading || notifications.length === 0 || cacheKey !== activeCacheKeyRef.current) return;
    const cacheItems = notifications.filter(item => !isStoryNotification(item?.data));
    void AsyncStorage.setItem(cacheKey, JSON.stringify(cacheItems)).catch(() => {});
  }, [cacheKey, initialLoading, notifications]);

  const persistNotifications = useCallback(items => {
    if (snapshot.ownerId !== notificationSnapshot().ownerId) return [];
    activeCacheKeyRef.current = cacheKey;
    const normalized = normalizeNotifications(applyReadState(filterDismissedNotifications(items)));
    setNotifications(normalized);
    queryClient.setQueryData(queryKeys.notifications(NOTIFICATION_FETCH_LIMIT), normalized);
    return normalized;
  }, [applyReadState, cacheKey, filterDismissedNotifications, snapshot.ownerId]);
  const hydrateCachedNotifications = useCallback(async () => {
    try {
      if (!cacheKey) return;
      const raw = await AsyncStorage.getItem(cacheKey);
      if (cacheKey !== `${NOTIFICATIONS_CACHE_KEY}.${notificationSnapshot().ownerId}`) return;
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) {
        activeCacheKeyRef.current = cacheKey;
        setNotifications(normalizeNotifications(applyReadState(filterDismissedNotifications(parsed.filter(item => !isStoryNotification(item?.data))))));
      }
    } catch {
      // sessiz
    }
  }, [applyReadState, cacheKey, filterDismissedNotifications]);
  const hydrateDismissedNotifications = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(NOTIFICATIONS_DISMISSED_KEY);
      const parsed = JSON.parse(raw || "[]");
      if (!Array.isArray(parsed)) return;
      const ids = parsed.map(String);
      setDismissedNotificationIds(previous =>
        previous.length === ids.length && previous.every((id, index) => id === ids[index]) ? previous : ids
      );
    } catch {
      // Keep the current list if the saved preferences cannot be read.
    }
  }, []);
  const fetchNotifications = useCallback(async () => {
    try {
      const data = await queryClient.fetchQuery(notificationsQueryOptions(NOTIFICATION_FETCH_LIMIT));
      setLoadError(false);
      return await persistNotifications(Array.isArray(data) ? data : []);
    } catch (_err) {
      setLoadError(true);
      return [];
    } finally {
      setInitialLoading(false);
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
    const ids = notifications.map(item => Number(item?.id)).filter(id => Number.isFinite(id));
    if (ids.length === 0) return;
    const beforeId = Math.min(...ids);
    setLoadingMore(true);
    try {
      const {
        data
      } = await apiClient.get("/notifications", {
        params: {
          limit: NOTIFICATION_FETCH_LIMIT,
          before_id: beforeId
        }
      });
      const incoming = Array.isArray(data) ? data : [];
      const known = new Set(notifications.map(item => String(item?.id || "")));
      const fresh = incoming.filter(item => !known.has(String(item?.id || "")));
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
  const markAllRead = useCallback(async (items) => {
    if (!await markAllNotificationsRead()) return false;
    const seen = seenRef.current;
    items.forEach(item => seen.add(String(item.id)));
    setNotifications(applyReadState);
    return true;
  }, [applyReadState]);

  const hydrateNotifications = useCallback(async () => {
    await hydrateDismissedNotifications();
    await hydrateCachedNotifications();
    setHasMore(true);
    await fetchNotifications();
  }, [fetchNotifications, hydrateCachedNotifications, hydrateDismissedNotifications]);
  useEffect(() => {
    hydrateNotifications();
    if (!navigation?.addListener) return undefined;
    return navigation.addListener("focus", hydrateNotifications);
  }, [navigation, hydrateNotifications]);
  const deleteNotificationItem = useCallback(async item => {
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
    const nextNotifications = notifications.filter(notification => String(notification?.id || "") !== notificationId);
    await persistNotifications(nextNotifications);
  }, [dismissedNotificationIds, notifications, persistNotifications]);
  const openEducationModal = async educationId => {
    if (!educationId) return;
    try {
      const {
        data
      } = await apiClient.get(`/educations/${educationId}`);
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
      await persistNotifications(notifications.filter(n => String(n?.id || "") !== String(item?.id || "")));
    } catch (error) {
      const status = error?.response?.status;
      const message = String(error?.response?.data?.message || "").toLowerCase();
      if (status === 404 || status === 422 || message.includes("beklemede değil")) {
        await persistNotifications(notifications.filter(n => String(n?.id || "") !== String(item?.id || "")));
      } else {
        Alert.alert("Takip isteği", "Takip isteği güncellenemedi. Lütfen tekrar deneyin.");
      }
    } finally {
      setFollowActionBusyId(null);
    }
  };
  const handleNotificationPress = async item => {
    if (!item?.is_read) {
      const seen = seenRef.current;
      try {
        await markNotificationRead(item.id);
        if (seen === seenRef.current) {
          seen.add(String(item.id));
          setNotifications(applyReadState);
        }
      } catch {
        // Keep the unread state if the server did not confirm the write.
      }
    }
    if (item?.data?.campaign_id) {
      apiClient.post("/notifications/track-open", {
        campaign_id: item.data.campaign_id
      }).catch(() => {});
    }
    if (String(item?.data?.type || "") === "crisis_alert") {
      router.push({ pathname: "/notifications/crisis", params: crisisParams(item.data) });
      return;
    }
    if (isStoryNotification(item?.data)) {
      try { const safe=await resolveStoryNotification({...item.data,notification_id:item.id}); if(safe)router.push(storyNotificationRoute(safe)); }
      catch { showToast('Bildirim açılamadı. Bağlantını kontrol edip tekrar dene.'); }
      return;
    }
    const approvalRoute = getRoomJoinApprovalRoute(item?.data);
    if (approvalRoute) {
      router.push(approvalRoute);
      return;
    }
    const postRoute = getPostNotificationRoute(item?.data);
    if (postRoute) {
      router.push(postRoute);
      return;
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
    // Randevu/seans akisi web'de (duyona.com).
    if (String(item?.data?.type || "").startsWith("appointment")) {
      await Linking.openURL("https://duyona.com/");
      return;
    }
    if (item?.data?.type === "profile_completion_reminder") {
      router.push("/profile/edit");
      return;
    }
    if (item?.data?.type === "room_permission_granted" && !item?.data?.room_id) {
      router.push("/rooms");
      return;
    }
    if (item?.data?.type === "mood_daily_reminder") {
      router.push("/profile/mood-history");
      return;
    }
    // Oda bilgisi tasiyan her bildirim odaya gider (iptal edilen oda haric).
    const roomType = String(item?.data?.type || "");
    if (roomType.includes("room") && roomType !== "room_cancelled" && item?.data?.room_id) {
      const shouldAutoJoin = roomType === "room_reminder" || roomType === "room_host_starting_soon";
      router.push({
        pathname: `/rooms/${item.data.room_id}`,
        params: shouldAutoJoin ? {
          autoJoin: "1"
        } : undefined
      });
      return;
    }
    if (roomType === "room_cancelled") return;
    if (item?.data?.type === "follow_request") {
      router.push("/profile/follow-requests");
      return;
    }
    if (item?.data?.type === "task_assigned" || item?.data?.type === "task_daily_reminder" || item?.data?.type === "task_weekly_reminder") {
      let freq = String(item?.data?.frequency || "").toLowerCase();
      if (!freq && item?.data?.task_id) {
        try {
          const {
            data
          } = await apiClient.get(`/tasks/${item.data.task_id}`);
          freq = String(data?.frequency || "").toLowerCase();
        } catch {
          // sessiz
        }
      }
      router.push({
        pathname: "/home",
        params: {
          task_id: String(item?.data?.task_id || ""),
          frequency: freq === "weekly" ? "weekly" : "daily"
        }
      });
      return;
    }
    const data = item?.data;
    if (data?.conversation_id || data?.thread_id || data?.chat_id || data?.screen_path) {
      const route = getRouteFromNotification({ request: { content: { data } } });
      if (route) {
        router.push(route);
        return;
      }
    }

    openActorProfile(item);
  };
  const openActorProfile = item => {
    const actor = getNotificationActor(item);
    if (!actor.id) return;
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: actor.id,
        role: String(item?.data?.actor_role || "user"),
        name: actor.name,
        username: String(item?.data?.actor_username || "")
      }
    });
  };
  const handleRoomReminderCreate = async item => {
    const roomId = String(item?.data?.room_id || "");
    const notificationId = String(item?.id || roomId);
    if (!roomId || roomReminderBusyId) return;
    setRoomReminderBusyId(notificationId);
    try {
      await apiClient.post(`/rooms/${roomId}/reminder`, {
        source: "notification"
      });
      await persistNotifications(notifications.map(n => String(n?.id || "") === String(item?.id || "") ? {
        ...n,
        data: {
          ...(n?.data || {}),
          reminder_created: true
        }
      } : n));
    } catch {
      // sessiz
    } finally {
      setRoomReminderBusyId(null);
    }
  };
  const unreadCount = Math.max(snapshot.unreadCount, notifications.filter(item => !item?.is_read).length);
  const filteredNotifications = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase("tr-TR");
    return notifications.filter(item => {
      if (activeTab === "unread" && item?.is_read) return false;
      if (!["all", "unread"].includes(activeTab) && getTabByNotification(item) !== activeTab) return false;
      if (!query) return true;
      return [getNotificationTitleText(item), getNotificationBodyText(item), getMetaLine(item)].some(text => String(text || "").toLocaleLowerCase("tr-TR").includes(query));
    });
  }, [notifications, activeTab, searchText]);
  const shouldCheckLiveRooms = focused && Boolean(snapshot.ownerId) &&
    filteredNotifications.some(getLiveNotificationRoomId);
  const liveRooms = useRoomsQuery({ status: "live" }, {
    enabled: shouldCheckLiveRooms,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 15000,
  });
  const liveRoomIds = useMemo(() => {
    if (!shouldCheckLiveRooms || !liveRooms.isFetchedAfterMount || !liveRooms.isSuccess) return new Set();
    return new Set(liveRooms.data
      .filter(room => room?.room_id && !isRoomEnded(room))
      .map(room => String(room.room_id).trim())
      .filter(Boolean));
  }, [shouldCheckLiveRooms, liveRooms.isFetchedAfterMount, liveRooms.isSuccess, liveRooms.data]);
  const refreshNotifications = async () => {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.notifications(NOTIFICATION_FETCH_LIMIT)
      });
      setHasMore(true);
      await Promise.all([
        fetchNotifications(),
        shouldCheckLiveRooms ? liveRooms.refetch() : undefined,
      ]);
    } finally {
      setRefreshing(false);
    }
  };
  const sections = useMemo(() => {
    const order = ["Bugün", "Dün", "Bu Hafta", "Bu Ay", "Daha Eski"];
    const buckets = new Map(order.map(title => [title, []]));
    filteredNotifications.forEach(item => {
      buckets.get(getDayGroup(item?.created_at)).push(item);
    });
    return order.filter(title => buckets.get(title).length).map(title => ({
      title,
      data: buckets.get(title)
    }));
  }, [filteredNotifications]);
  const renderNotificationCard = item => {
    const iconName = getNotificationIcon(item);
    const notifType = String(item?.data?.type || "").toLowerCase();
    const anonymousJoinRequest = isAnonymousRoomJoinNotification(item?.data);
    const actor = getNotificationActor(item);
    const hasActor = Boolean(actor.id || actor.name || actor.avatar || notifType.includes("follow"));
    const isFollowRequest = notifType === "follow_request";
    const canCreateRoomReminder = notifType === "room_followed_scheduled" && Boolean(item?.data?.room_id) && !Boolean(item?.data?.reminder_created);
    const followActionId = String(item?.id || getFollowRequestId(item) || "");
    const followBusy = followActionBusyId === followActionId;
    const roomReminderBusy = roomReminderBusyId === followActionId;
    const titleText = getNotificationTitleText(item);
    const bodyText = getNotificationBodyText(item);
    const tone = getNotificationTone(item);
    const actorInitials = getInitialsLabel(item);
    const metaLine = getMetaLine(item);
    const showUnread = !item?.is_read;
    const statusChip = getNotificationStatusChip(item, liveRoomIds);
    const secondaryBadge = getNotificationSecondaryBadge(item);

    // Metin yogunlugunu azalt: baslik/meta ile ayni olan body'yi tekrar gosterme
    const norm = s => String(s || "").trim().toLocaleLowerCase("tr-TR");
    const showMeta = Boolean(metaLine) && norm(metaLine) !== norm(bodyText);
    const showBody = Boolean(bodyText) && norm(bodyText) !== norm(titleText) && norm(bodyText) !== norm(metaLine);
    return <TouchableOpacity style={[styles.itemRow, showUnread && styles.itemRowUnread]} activeOpacity={0.82} accessibilityRole="button" onPress={() => handleNotificationPress(item)} onLongPress={() => setMenuNotificationId(String(item?.id || ""))}>
        <View style={styles.itemLeadingColumn}>
          {anonymousJoinRequest ? (
            <View style={[styles.itemIconWrap, styles.anonymousJoinAvatar]}>
              <Image source={SHADOW_GHOST_ICON} style={styles.anonymousJoinIcon} resizeMode="contain" accessible={false} />
            </View>
          ) : hasActor ? <TouchableOpacity activeOpacity={0.8} disabled={!actor.id} accessibilityRole="button"
            accessibilityLabel={actor.name ? `${actor.name} profilini aç` : "Bildirimdeki kişinin profilini aç"}
            onPress={event => { event.stopPropagation(); openActorProfile(item); }} hitSlop={6} style={styles.itemAvatarWrap}>
              <NotificationAvatar key={actor.id || item.id} actor={actor} fallback={actorInitials} style={styles.actorAvatar} fallbackStyle={styles.avatarFallback} textStyle={styles.initialsText} />
            </TouchableOpacity> : <View style={[styles.itemIconWrap, {
          backgroundColor: tone.bg
        }]}>
              <Ionicons name={iconName} size={20} color={tone.icon} />
            </View>}
          {secondaryBadge ? <View style={[styles.itemMiniBadge, {
          backgroundColor: secondaryBadge.bg
        }]}>
              <Ionicons name={secondaryBadge.icon} size={11} color={secondaryBadge.color} />
            </View> : null}
        </View>

        <View style={styles.itemMain}>
          <View style={styles.itemTopRow}>
            <View style={styles.itemTitleWrap}>
              <Text numberOfLines={2} style={[styles.itemTitle, showUnread && styles.itemTitleUnread]}>{titleText}</Text>
            </View>
            {showUnread ? <View style={styles.unreadDot} /> : null}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Bildirim seçenekleri" hitSlop={8} style={styles.itemMenuBtn} activeOpacity={0.7} onPress={() => setMenuNotificationId(String(item?.id || ""))}>
              <Ionicons name="ellipsis-horizontal" size={18} color="#98A0B3" />
            </TouchableOpacity>
          </View>

          {showMeta ? <Text numberOfLines={1} style={styles.itemMeta}>{metaLine}</Text> : null}
          {showBody ? <Text style={styles.itemBody} numberOfLines={2}>{bodyText}</Text> : null}

          <View style={styles.itemFooterRow}>
            <Text style={styles.itemTime}>{formatRelativeTime(item?.created_at)}</Text>
            {statusChip ? <>
                <Text style={styles.itemFooterDot}>·</Text>
                <View style={[styles.statusChip, {
              backgroundColor: statusChip.bg
            }]}>
                  <Text style={[styles.statusChipText, {
                color: statusChip.color
              }]}>{statusChip.label}</Text>
                </View>
              </> : null}
          </View>

          {isFollowRequest ? <View style={styles.followActionsRow}>
              <TouchableOpacity style={[styles.followActionBtn, styles.followRejectBtn]} activeOpacity={0.85} disabled={followBusy} onPress={() => handleFollowRequestAction(item, "reject")}>
                {followBusy ? <ActivityIndicator size="small" color="#7A3B2F" /> : <Text style={styles.followRejectText}>Reddet</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={[styles.followActionBtn, styles.followAcceptBtn]} activeOpacity={0.85} disabled={followBusy} onPress={() => handleFollowRequestAction(item, "accept")}>
                {followBusy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.followAcceptText}>Kabul Et</Text>}
              </TouchableOpacity>
            </View> : null}

          {canCreateRoomReminder ? <View style={styles.followActionsRow}>
              <TouchableOpacity style={[styles.followActionBtn, styles.followAcceptBtn]} activeOpacity={0.85} disabled={roomReminderBusy} onPress={() => handleRoomReminderCreate(item)}>
                {roomReminderBusy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.followAcceptText}>Hatırlatıcı Oluştur</Text>}
              </TouchableOpacity>
            </View> : null}
        </View>
      </TouchableOpacity>;
  };
  const showToast = useCallback(text => {
    setToastText(text);
    toastAnim.stopAnimation();
    toastAnim.setValue(0);
    Animated.sequence([Animated.timing(toastAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true
    }), Animated.delay(1600), Animated.timing(toastAnim, {
      toValue: 0,
      duration: 260,
      useNativeDriver: true
    })]).start(({
      finished
    }) => {
      if (finished) setToastText("");
    });
  }, [toastAnim]);
  const menuNotification = menuNotificationId
    ? notifications.find(item => String(item?.id || "") === menuNotificationId)
    : null;
  const menuFollowerId = getNewFollowerId(menuNotification);
  const handleRemoveFollower = async () => {
    const ownerId = snapshot.ownerId;
    if (!ownerId || !menuFollowerId || String(ownerId) === menuFollowerId ||
        ownerId !== notificationSnapshot().ownerId || removingFollowerRef.current) return;

    removingFollowerRef.current = true;
    setMenuNotificationId(null);
    try {
      await apiClient.delete(`/users/${ownerId}/followers/${menuFollowerId}`);
      if (ownerId !== notificationSnapshot().ownerId) return;
      queryClient.setQueryData(queryKeys.followers(ownerId), items =>
        items?.filter(item => String(item.id) !== menuFollowerId)
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.followers(ownerId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile() });
      showToast("Takipçi çıkarıldı");
    } catch {
      if (ownerId === notificationSnapshot().ownerId) {
        Alert.alert("Takipçi çıkarılamadı", "Lütfen tekrar deneyin.");
      }
    } finally {
      removingFollowerRef.current = false;
    }
  };
  const handleMarkAllReadPress = useCallback(async () => {
    if (unreadCount === 0) {
      showToast("Okunmamış bildirimin yok");
      return;
    }
    try {
      if (await markAllRead(notifications)) showToast("Tüm bildirimler okundu");
    } catch {
      showToast("Bildirimler okundu olarak işaretlenemedi.");
    }
  }, [markAllRead, notifications, showToast, unreadCount]);
  const renderItem = ({
    item
  }) => renderNotificationCard(item);
  return <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <AppHeader title="Bildirimler" bordered={false} contentStyle={styles.headerCompact} leftSlotStyle={styles.headerCompact} rightSlotStyle={styles.headerCompact} rightSlotWidth={80} showBack={!embedded} onBackPress={() => navigation?.goBack ? navigation.goBack() : router.back()} rightContent={<View style={styles.headerActions}>
              <AppHeader.IconButton icon={searchOpen ? "close" : "search-outline"} onPress={() => {
          setSearchOpen(!searchOpen);
          setSearchText("");
        }} />
              <View>
                <AppHeader.IconButton icon="checkmark-circle-outline" onPress={handleMarkAllReadPress} color={unreadCount === 0 ? "#C5CBD6" : undefined} chromeless />
                {unreadCount > 0 ? <View pointerEvents="none" style={styles.markAllBadge}>
                    <Text style={styles.markAllBadgeText}>
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </Text>
                  </View> : null}
              </View>
            </View>} backgroundColor={BG} />
      </View>

      <ProfilePostTabs animateLabels={false} centered tabs={TABS} activeTab={activeTab} onChange={key => {
      if (key === activeTab) return;
      listRef.current?.getScrollResponder()?.scrollTo({
        y: 0,
        animated: false
      });
      setActiveTab(key);
    }} />
      {searchOpen ? <View style={styles.searchWrap}>
          <SearchInput value={searchText} onChangeText={setSearchText} placeholder="Bildirimlerde ara" autoFocus />
        </View> : null}

      <SectionList ref={listRef} onViewableItemsChanged={markVisible} viewabilityConfig={NOTIFICATION_VIEWABILITY} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} refreshControl={<SnakeRefreshControl refreshing={refreshing} onRefresh={refreshNotifications} tintColor={PRIMARY} />} sections={sections} keyExtractor={item => item.id?.toString?.() ?? String(item.id)} renderItem={renderItem} renderSectionHeader={({
      section
    }) => <Text style={styles.sectionTitle}>{section.title}</Text>} ListHeaderComponent={loadError ? <TouchableOpacity accessibilityRole="button" onPress={refreshNotifications} style={styles.errorBanner}>
            <Ionicons name="refresh-outline" size={18} color={PRIMARY} />
            <Text style={styles.errorText}>Bildirimler yenilenemedi. Tekrar dene.</Text>
          </TouchableOpacity> : null} style={styles.list} contentContainerStyle={[styles.listContent, {
      paddingBottom: embedded ? 120 : insets.bottom + 24
    }]} automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never" stickySectionHeadersEnabled={false} ItemSeparatorComponent={() => <View style={styles.itemSeparator} />} onEndReached={loadMoreNotifications} onEndReachedThreshold={0.4} ListFooterComponent={loadingMore ? <View style={styles.footerLoading}>
              <SnakeLoader />
            </View> : sections.length > 0 && !hasMore ? <Text style={styles.footerEnd}>Tüm bildirimler yüklendi</Text> : null} ListEmptyComponent={initialLoading ? <View style={styles.loadingState}><SnakeLoader /><Text style={styles.emptySub}>Bildirimler yükleniyor…</Text></View> : loadError ? null : <View style={styles.emptyWrap}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name={searchText.trim() ? "search-outline" : activeTab === "unread" ? "checkmark-done-outline" : activeTab === "rooms" ? "mic-outline" : activeTab === "social" ? "people-outline" : "notifications-outline"} size={26} color={PRIMARY} />
            </View>
            <Text style={styles.emptyTitle}>
              {searchText.trim() ? "Sonuç bulunamadı" : activeTab === "unread" ? "Hepsini okudun" : activeTab === "rooms" ? "Oda bildirimi yok" : activeTab === "social" ? "Sosyal bildirim yok" : "Şimdilik sessiz"}
            </Text>
            <Text style={styles.emptySub}>
              {searchText.trim() ? "Aramanla eşleşen bir bildirim yok. Başka bir kelime deneyebilirsin." : activeTab === "unread" ? "Okunmamış bildirimin kalmadı. Yeni bir hareket olunca burada görünür." : activeTab === "rooms" ? "Takip ettiğin odalar ve hatırlatmalar burada görünür." : activeTab === "social" ? "Takip, beğeni ve yorumlar burada görünür." : "Bir hareket olduğunda burada göreceksin."}
            </Text>
          </View>} />

      {toastText ? <Animated.View pointerEvents="none" style={[styles.toast, {
      opacity: toastAnim,
      transform: [{
        translateY: toastAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [12, 0]
        })
      }]
    }]}>
          <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
          <Text style={styles.toastText}>{toastText}</Text>
        </Animated.View> : null}

      <MenuBottomSheet visible={Boolean(menuNotification)} onClose={() => setMenuNotificationId(null)} title="Bildirim Seçenekleri" showCancel>
        {menuFollowerId && snapshot.ownerId && menuFollowerId !== String(snapshot.ownerId) ? (
          <TouchableOpacity accessibilityRole="button" style={styles.menuActionRow} activeOpacity={0.82} onPress={handleRemoveFollower}>
            <Ionicons name="person-remove-outline" size={18} color="#DC2626" />
            <Text style={styles.menuActionTextDanger}>Takipçiyi Çıkar</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity accessibilityRole="button" style={styles.menuActionRow} activeOpacity={0.82} onPress={() => deleteNotificationItem(menuNotification)}>
          <Ionicons name="trash-outline" size={18} color="#DC2626" />
          <Text style={styles.menuActionTextDanger}>Bildirimi Sil</Text>
        </TouchableOpacity>
      </MenuBottomSheet>

      <MenuBottomSheet visible={educationModalVisible} onClose={() => setEducationModalVisible(false)} title="Eğitim Onayı" showCancel>
            {selectedEducation ? <View style={styles.modalContent}>
                <Text style={styles.modalLabel}>
                  Okul: <Text style={styles.modalValue}>{selectedEducation.school}</Text>
                </Text>
                {selectedEducation.degree ? <Text style={styles.modalLabel}>
                    Derece: <Text style={styles.modalValue}>{selectedEducation.degree}</Text>
                  </Text> : null}
                {selectedEducation.field ? <Text style={styles.modalLabel}>
                    Bölüm: <Text style={styles.modalValue}>{selectedEducation.field}</Text>
                  </Text> : null}
                {selectedEducation.start_year || selectedEducation.end_year ? <Text style={styles.modalLabel}>
                    Yıllar:{" "}
                    <Text style={styles.modalValue}>
                      {selectedEducation.start_year || "-"} - {selectedEducation.end_year || "-"}
                    </Text>
                  </Text> : null}
              </View> : <Text style={styles.modalValue}>Eğitim bilgisi yüklenemedi.</Text>}

      </MenuBottomSheet>
    </SafeAreaView>;
}
const styles = StyleSheet.create({
  headerCompact: {
    minHeight: 52,
    height: 52
  },
  itemTitleUnread: {
    fontWeight: "700",
    color: "#202531"
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB"
  },
  loadingState: {
    paddingVertical: 64,
    alignItems: "center"
  },
  errorBanner: {
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FCF7F5"
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: PRIMARY
  },
  screen: {
    flex: 1,
    backgroundColor: BG
  },
  header: {
    paddingTop: 0,
    paddingBottom: 0,
    backgroundColor: BG
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  list: {
    flex: 1,
    alignSelf: "stretch"
  },
  listContent: {
    flexGrow: 1,
    backgroundColor: BG,
    paddingTop: 0,
    paddingHorizontal: 0
  },
  sectionTitle: {
    paddingTop: 18,
    paddingBottom: 6,
    paddingHorizontal: 16,
    color: "#8A909C",
    fontSize: 12,
    fontWeight: "700"
  },
  itemSeparator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#F0ECE9",
    marginLeft: 72,
    marginRight: 16
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: BG
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: PRIMARY,
    marginTop: 9
  },
  itemLeadingColumn: {
    width: 44,
    alignItems: "center",
    position: "relative"
  },
  itemAvatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "#F1F3F7"
  },
  avatarFallback: {
    backgroundColor: "#F6EEEA"
  },
  actorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    resizeMode: "cover"
  },
  itemIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center"
  },
  anonymousJoinAvatar: {
    backgroundColor: ROOM_COLORS.joinRequestAvatar
  },
  anonymousJoinIcon: {
    width: 23,
    height: 23
  },
  itemMiniBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  initialsText: {
    fontSize: 14,
    fontWeight: "800",
    fontFamily: FONT
  },
  itemMain: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start"
  },
  itemTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 6,
    width: "100%"
  },
  itemTitleWrap: {
    flex: 1,
    minWidth: 0,
    paddingTop: 2
  },
  itemMenuBtn: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center"
  },
  itemTitle: {
    color: "#303644",
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "500"
  },
  itemMeta: {
    marginTop: 3,
    color: "#8A909C",
    fontSize: 12,
    lineHeight: 17
  },
  itemBody: {
    marginTop: 3,
    color: "#7E7773",
    fontSize: 12,
    lineHeight: 17
  },
  itemFooterRow: {
    marginTop: 5,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 4
  },
  itemTime: {
    color: "#A09A96",
    fontSize: 11
  },
  itemFooterDot: {
    color: "#C0C6D3",
    fontSize: 11,
    fontFamily: FONT
  },
  statusChip: {
    paddingHorizontal: 6,
    minHeight: 18,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center"
  },
  statusChipText: {
    fontSize: 10,
    fontWeight: "800",
    fontFamily: FONT
  },
  followActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 9
  },
  followActionBtn: {
    minWidth: 80,
    minHeight: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16
  },
  followRejectBtn: {
    backgroundColor: "#F3F0EE"
  },
  followAcceptBtn: {
    backgroundColor: PRIMARY
  },
  followRejectText: {
    color: "#7A3B2F",
    fontSize: 11,
    fontWeight: "800",
    fontFamily: FONT
  },
  followAcceptText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
    fontFamily: FONT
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
    ...EMPTY_DESCRIPTION
  },
  itemRowUnread: {
    backgroundColor: "#FFFCFA"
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
    justifyContent: "center"
  },
  markAllBadgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "800",
    fontFamily: FONT
  },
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
    backgroundColor: "rgba(17,24,39,0.92)"
  },
  toastText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    fontFamily: FONT
  },
  footerLoading: {
    paddingVertical: 18,
    alignItems: "center"
  },
  footerEnd: {
    paddingVertical: 18,
    textAlign: "center",
    fontSize: 12,
    color: "#A0A8B8",
    fontFamily: FONT
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 64,
    paddingHorizontal: 36,
    ...EMPTY_LAYOUT
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${PRIMARY}14`,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    ...EMPTY_LAYOUT
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#202531",
    ...EMPTY_TITLE
  },
  emptySub: {
    fontSize: 13,
    color: "#8A909C",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
    ...EMPTY_DESCRIPTION
  },
  menuActionRow: {
    minHeight: 48,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#F0F1F4"
  },
  menuActionTextDanger: {
    color: "#DC2626",
    fontSize: 14,
    fontWeight: "700"
  },
  modalContent: {
    gap: 6
  },
  modalLabel: {
    fontSize: 13,
    color: "#666",
    fontFamily: FONT
  },
  modalValue: {
    color: "#1F1F1F",
    fontWeight: "600",
    fontFamily: FONT
  }
});
