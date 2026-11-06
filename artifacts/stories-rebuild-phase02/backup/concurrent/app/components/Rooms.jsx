import AppHeader from "./AppHeader";
import SearchInput from "./SearchInput";
import { filterDiscoveryRooms, sortUpcomingRooms, isOpenDemoRoom } from "../src/lib/roomDiscovery";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { HEADER_BUTTON_SHAPE } from "../src/theme/header";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import AvatarWithFallback from "./AvatarWithFallback";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "./AppModal";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { API_CONFIG } from "../src/config/api";
import { useRoomSession } from "../src/context/RoomSessionContext";
import { useShadowMatch } from "../src/context/ShadowMatchContext";
import apiClient from "../src/lib/apiClient";
import { getAvatarInitials } from "../src/lib/avatar";
import RoomCoverArt, {
  isRoomCoverPreset,
  toRoomCoverPresetValue,
} from "../src/lib/roomCoverPresets";
import { queryClient } from "../src/lib/queryClient";
import {
  followingQueryOptions,
  profileQueryOptions,
  roomsQueryOptions,
} from "../src/services/queryOptions";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const SHADOW_GHOST_ICON = require("../../assets/images/icon-profile.png");
const ANONYMOUS_JOIN_NAME = "Rumuz";
const JOINED_ROOMS_KEY = "@duyona_joined_rooms";
const ROOM_REMINDERS_KEY = "@duyona_room_reminders";
const ROOM_NOTIFICATION_PREFS_KEY = "rooms_notification_preferences_v1";
const FAVORITE_MANAGERS_KEY = "@duyona_favorite_managers";
const ROOMS_LOCAL_OVERRIDES_KEY = "rooms_local_overrides_v1";

const ROOM_ICON_MAP = {
  depresyon: "mood-bad",
  anksiyete: "psychology",
  iliski: "favorite-border",
  ilişkiler: "favorite-border",
  motivasyon: "emoji-objects",
  ozguven: "auto-awesome",
  özgüven: "auto-awesome",
  yas: "spa",
  kayip: "water-drop",
  kayıp: "water-drop",
  aile: "family-restroom",
  is: "work-outline",
  iş: "work-outline",
  stres: "bolt",
  travma: "healing",
  uyku: "nights-stay",
  farkindalik: "self-improvement",
  farkındalık: "self-improvement",
};

const ROOM_COLOR_PRESETS = [
  { color: "#8B5CF6", bg: "#F5F3FF" },
  { color: "#F59E0B", bg: "#FFFBEB" },
  { color: "#EC4899", bg: "#FDF2F8" },
  { color: "#06B6D4", bg: "#ECFEFF" },
  { color: "#22C55E", bg: "#F0FDF4" },
  { color: "#EF4444", bg: "#FEF2F2" },
];

const ROOM_TAG_GROUPS = [
  {
    key: "emotion",
    title: "Duygu Kategorileri",
    items: ["Kaygı & Panik", "Depresyon", "Yalnızlık", "Öfke Yönetimi", "Yas & Kayıp"],
  },
  {
    key: "topic",
    title: "Konu Kategorileri",
    items: ["İlişkiler", "Aile", "İş & Kariyer", "Özgüven", "Travma"],
  },
  {
    key: "mood",
    title: "Ruh Hali Etiketleri",
    items: ["Dinlemek istiyorum", "Konuşmak istiyorum", "Sadece buradayım"],
  },
];

const normalizeLookupKey = (value = "") =>
  String(value || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/&/g, " ve ")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const findBestCategoryMatch = (list = [], group) => {
  if (!group || !Array.isArray(list) || list.length === 0) return null;

  const groupKeys = [group.title, ...group.items].map(normalizeLookupKey).filter(Boolean);

  return (
    list.find((category) => {
      const categoryKey = normalizeLookupKey(category?.title || category?.name || "");
      if (!categoryKey) return false;
      return groupKeys.some(
        (groupKey) =>
          categoryKey === groupKey ||
          categoryKey.includes(groupKey) ||
          groupKey.includes(categoryKey)
      );
    }) || null
  );
};

const findBestTagMatch = (list = [], label = "") => {
  const targetKey = normalizeLookupKey(label);
  if (!targetKey) return null;

  return (
    list.find((tag) => {
      const tagKey = normalizeLookupKey(tag?.title || tag?.name || "");
      return tagKey === targetKey || tagKey.includes(targetKey) || targetKey.includes(tagKey);
    }) || null
  );
};

const hasRoomCreatePermission = (user) => {
  const role = String(user?.role || "").toLocaleLowerCase("tr-TR");
  return (
    role === "psychologist" ||
    role === "psikolog" ||
    role === "admin" ||
    user?.can_create_room === 1 ||
    user?.can_create_room === "1" ||
    user?.can_create_room === true
  );
};

const getUpcomingDateParts = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return { day: "--", month: "YAKINDA", time: "" };
  }
  const months = ["OCA", "ŞUB", "MAR", "NİS", "MAY", "HAZ", "TEM", "AĞU", "EYL", "EKİ", "KAS", "ARA"];
  return {
    day: String(date.getDate()),
    month: months[date.getMonth()],
    time: `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`,
  };
};

const formatDateLabel = (value) => {
  if (!value) return "Yakında";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Yakında";
  return date.toLocaleString("tr-TR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const pickFirstNumber = (...values) => {
  for (const value of values) {
    const num = Number(value);
    if (Number.isFinite(num) && num >= 0) return num;
  }
  return null;
};

const pickArrayLength = (...arrays) => {
  for (const arr of arrays) {
    if (Array.isArray(arr)) return arr.length;
  }
  return null;
};

const pickRoomId = (room) =>
  room?.room_id ||
  room?.id ||
  room?.roomId ||
  room?.room?.room_id ||
  room?.room?.id ||
  null;

const hasRoomOwner = (room) =>
  Boolean(
    room?.user_id ||
      room?.owner_id ||
      room?.host_id ||
      room?.moderator_id ||
      room?.user?.id ||
      room?.user?.name ||
      room?.creator_name ||
      room?.moderator_name ||
      room?.host_name
  );

const getOwnerAvatarUrl = (room, toMediaUrl) =>
  toMediaUrl(
    room?.user?.profile_image ||
      room?.user?.avatar_url ||
      room?.user?.avatar ||
      room?.user?.profileImage ||
      room?.user?.profilePhoto ||
      room?.owner?.profile_image ||
      room?.owner?.avatar_url ||
      room?.owner?.avatar ||
      room?.owner?.profileImage ||
      room?.owner?.profilePhoto ||
      room?.profile_image ||
      room?.avatar_url ||
      null
  );

const extractListPayload = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.rooms)) return payload.rooms;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
};

const isRoomEnded = (room) =>
  room?.is_ended === true ||
  room?.is_ended === 1 ||
  room?.is_ended === "1" ||
  room?.ended === true ||
  room?.status === "ended";

const getRoomParticipantCount = (room) =>
  pickFirstNumber(
    room?.participant_count,
    room?.participants_count,
    room?.listener_count,
    room?.listeners_count,
    room?.current_participants
  ) ?? pickArrayLength(room?.participants, room?.room_users, room?.users);

const getLiveParticipantTokens = (room) => {
  const rawLists = [room?.participants, room?.room_users, room?.users].filter(Array.isArray);
  const seen = new Set();
  const tokens = [];

  rawLists.forEach((list) => {
    list.forEach((entry) => {
      const label =
        entry?.full_name ||
        entry?.name ||
        entry?.username ||
        entry?.user?.full_name ||
        entry?.user?.name ||
        entry?.user?.username ||
        "";
      const key = String(
        entry?.id ||
          entry?.user_id ||
          entry?.username ||
          entry?.name ||
          entry?.full_name ||
          label
      )
        .trim()
        .toLowerCase();
      const token = getAvatarInitials(label || key, "");
      if (!key || !token || seen.has(key)) return;
      seen.add(key);
      tokens.push(token);
    });
  });

  return tokens;
};

export default function CallRooms({ embedded = false }) {
  const router = useRouter();
  const sheetInsets = useSafeAreaInsets();
  const { openActiveRoomSession, requestJoinForRoom, pendingJoinRequest } = useRoomSession();
  const { shadowMatch } = useShadowMatch();
  const [roomSearch, setRoomSearch] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(6);
  const [searchOpen, setSearchOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState(false);
  const [liveRooms, setLiveRooms] = useState([]);
  const [scheduledRooms, setScheduledRooms] = useState([]);
  const [roomsUpdatedAt, setRoomsUpdatedAt] = useState(() => Date.now());
  const [reservationState, setReservationState] = useState({});
  const [roomDetailsMap, setRoomDetailsMap] = useState({});
  const [currentUser, setCurrentUser] = useState(null);
  const [username, setUsername] = useState(null);
  const [expandedRoomId, setExpandedRoomId] = useState(null);
  const [joinedRooms, setJoinedRooms] = useState([]);
  const [reminderRooms, setReminderRooms] = useState([]);
  const [notifyModalVisible, setNotifyModalVisible] = useState(false);
  const [notifyCategories, setNotifyCategories] = useState([]);
  const [notifyTagsByGroup, setNotifyTagsByGroup] = useState({});
  const [tagDictionary, setTagDictionary] = useState({});
  const [notifyLoading, setNotifyLoading] = useState(false);
  const [notifySaving, setNotifySaving] = useState(false);
  const [selectedNotifyGroupKey, setSelectedNotifyGroupKey] = useState(ROOM_TAG_GROUPS[0].key);
  const [selectedNotifyTagIds, setSelectedNotifyTagIds] = useState([]);
  const [upcomingRoom, setUpcomingRoom] = useState(null);
  const [upcomingDescOpen, setUpcomingDescOpen] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState({ text: "", type: "success" });
  const [favoriteManagerIds, setFavoriteManagerIds] = useState([]);
  const [followingIds, setFollowingIds] = useState([]);
  const [joiningRoomId, setJoiningRoomId] = useState(null);
  const [joinModePromptVisible, setJoinModePromptVisible] = useState(false);
  const [pendingJoinRoom, setPendingJoinRoom] = useState(null);
  const fetchedDetailsRef = useRef(new Set());
  const didSyncNotifyGroupFromCategoryRef = useRef(false);

  const hasAnonymousJoinAccess = useMemo(
    () =>
      Boolean(currentUser?.is_premium) &&
      (!currentUser?.premium_until || new Date(currentUser.premium_until).getTime() > Date.now()),
    [currentUser?.is_premium, currentUser?.premium_until]
  );

  const toMediaUrl = useCallback((raw) => {
    if (!raw) return null;
    const value = String(raw).trim().replace(/\\/g, "/");
    if (!value) return null;
    if (value.startsWith("http://") || value.startsWith("https://")) return encodeURI(value);
    const base = API_CONFIG.FRONT_URL || "https://api.duyona.com/public/";
    return encodeURI(`${base}${value.replace(/^\/+/, "")}`);
  }, []);
  const selectedNotifyGroup = useMemo(
    () => ROOM_TAG_GROUPS.find((group) => group.key === selectedNotifyGroupKey) || ROOM_TAG_GROUPS[0],
    [selectedNotifyGroupKey]
  );
  const notifyCategoryIdByGroup = useMemo(() => {
    const next = {};
    ROOM_TAG_GROUPS.forEach((group) => {
      const match = findBestCategoryMatch(notifyCategories, group);
      next[group.key] = match?.id ? String(match.id) : null;
    });
    return next;
  }, [notifyCategories]);
  const currentNotifyTags = notifyTagsByGroup[selectedNotifyGroupKey] || [];

  const extractTags = useCallback((room) => {
    const values = [
      room?.tags,
      room?.room_tags,
      room?.tag_list,
      room?.selected_tags,
      room?.topic_tags,
    ].filter(Array.isArray);
    const direct = [];
    values.forEach((list) => {
      list.forEach((item) => {
        if (typeof item === "string" || typeof item === "number") {
          const normalized = String(item);
          direct.push(tagDictionary[normalized] || normalized);
        } else if (item?.title || item?.name) {
          direct.push(item?.title || item?.name);
        } else if (item?.id != null) {
          const normalized = String(item.id);
          direct.push(tagDictionary[normalized] || normalized);
        }
      });
    });
    const unique = Array.from(new Set(direct.filter(Boolean)));
    return unique.slice(0, 3);
  }, [tagDictionary]);

  const resolveCounts = useCallback((room) => {
    const current =
      pickFirstNumber(
        room?.participant_count,
        room?.participants_count,
        room?.listener_count,
        room?.listeners_count,
        room?.current_participants
      ) ??
      pickArrayLength(room?.participants, room?.room_users, room?.users) ??
      0;

    const maxRaw = pickFirstNumber(
      room?.max_participants,
      room?.participant_limit,
      room?.capacity,
      room?.max_users
    );
    const max = maxRaw === null || maxRaw === 0 ? Infinity : maxRaw;
    return { current, max };
  }, []);

  const normalizeRoom = useCallback(
    (rawItem, index = 0) => {
      const detail = roomDetailsMap[String(pickRoomId(rawItem))] || {};
      const base = { ...detail, ...rawItem };
      const roomId = pickRoomId(base);
      const tags = extractTags(base);
      const { current, max } = resolveCounts(base);
      const categoryTitle = String(base?.category_title || base?.category?.title || tags[0] || "Destek");
      const lowered = `${categoryTitle} ${tags.join(" ")}`.toLocaleLowerCase("tr-TR");
      const palette = ROOM_COLOR_PRESETS[index % ROOM_COLOR_PRESETS.length];
      const matchedIcon = Object.entries(ROOM_ICON_MAP).find(([key]) => lowered.includes(key))?.[1] || "groups";
      const ownerName =
        base?.creator_name ||
        base?.user?.full_name ||
        base?.user?.name ||
        base?.user?.username ||
        base?.owner?.full_name ||
        base?.owner?.name ||
        base?.owner?.username ||
        "Uzman";
      const ownerInitials = getAvatarInitials(ownerName, "UZ");
      const liveParticipantTokens = getLiveParticipantTokens(base);

      return {
        ...base,
        id: roomId,
        room_id: roomId,
        room_title: base?.room_title || "Grup Sohbeti",
        description: base?.description || "Bu odada destekleyici bir sohbet alanı seni bekliyor.",
        creator_name: ownerName,
        initials: ownerInitials || "UZ",
        tags,
        categoryTitle,
        listenerCount: current,
        capacity: max,
        icon: matchedIcon,
        color: palette.color,
        bgColor: palette.bg,
        coverUrl: (() => {
          const rawCover =
            base?.room_cover ||
            base?.cover_image ||
            base?.cover_url ||
            (base?.cover_preset ? toRoomCoverPresetValue(base.cover_preset) : "");
          if (isRoomCoverPreset(rawCover)) return String(rawCover).trim();
          return toMediaUrl(rawCover);
        })(),
        avatarUrl: getOwnerAvatarUrl(base, toMediaUrl),
        scheduleLabel: formatDateLabel(base?.scheduled_at),
        allowAnonymous: !!(
          base?.allow_anonymous ||
          base?.allowAnonymous ||
          base?.is_anonim ||
          base?.is_anonymous
        ),
        allowMic: !!base?.allow_mic,
        previewTokens: liveParticipantTokens.slice(0, 5),
        previewOverflow: Math.max(0, liveParticipantTokens.length - 5),
      };
    },
    [extractTags, resolveCounts, roomDetailsMap, toMediaUrl]
  );

  const hydrateRoomDetails = useCallback(async (rooms) => {
    const targets = rooms
      .map((room) => pickRoomId(room))
      .filter((id) => id && !fetchedDetailsRef.current.has(String(id)))
      .slice(0, 10);

    if (!targets.length) return;
    targets.forEach((id) => fetchedDetailsRef.current.add(String(id)));

    const responses = await Promise.all(
      targets.map(async (id) => {
        try {
          const res = await apiClient.get(`/rooms/${id}`);
          return [String(id), res?.data || null];
        } catch {
          return [String(id), null];
        }
      })
    );

    setRoomDetailsMap((prev) => {
      const next = { ...prev };
      responses.forEach(([id, data]) => {
        if (data) next[id] = data;
      });
      return next;
    });
  }, []);

  const loadLocalState = useCallback(async () => {
    try {
      const [joinedRaw, reminderRaw, notifyRaw, userRaw, favoriteRaw, overridesRaw] = await Promise.all([
        AsyncStorage.getItem(JOINED_ROOMS_KEY),
        AsyncStorage.getItem(ROOM_REMINDERS_KEY),
        AsyncStorage.getItem(ROOM_NOTIFICATION_PREFS_KEY),
        AsyncStorage.getItem("user"),
        AsyncStorage.getItem(FAVORITE_MANAGERS_KEY),
        AsyncStorage.getItem(ROOMS_LOCAL_OVERRIDES_KEY),
      ]);

      setJoinedRooms(joinedRaw ? JSON.parse(joinedRaw) : []);
      setReminderRooms(reminderRaw ? JSON.parse(reminderRaw) : []);

      const notify = notifyRaw ? JSON.parse(notifyRaw) : null;
      if (notify?.groupKey) {
        setSelectedNotifyGroupKey(String(notify.groupKey));
      }
      if (Array.isArray(notify?.tagIds)) {
        setSelectedNotifyTagIds(notify.tagIds.map(String));
      }

      if (userRaw) {
        const user = JSON.parse(userRaw);
        setCurrentUser(user);
        setUsername(user?.username || user?.name || null);
      }

      const parsedFavorites = favoriteRaw ? JSON.parse(favoriteRaw) : [];
      const favoriteIds = Array.isArray(parsedFavorites)
        ? parsedFavorites
            .map((item) =>
              String(
                item?.id ??
                  item?.user_id ??
                  item?.manager_id ??
                  item?.profile_id ??
                  item
              )
            )
            .filter(Boolean)
        : [];
      setFavoriteManagerIds(Array.from(new Set(favoriteIds)));

      const parsedOverrides = overridesRaw ? JSON.parse(overridesRaw) : {};
      if (parsedOverrides && typeof parsedOverrides === "object") {
        setRoomDetailsMap((prev) => ({ ...parsedOverrides, ...prev }));
      }
    } catch {
      setJoinedRooms([]);
      setReminderRooms([]);
      setFavoriteManagerIds([]);
    }
  }, []);

  const loadFollowingIds = useCallback(async (profile = null) => {
    const myId = profile?.id || currentUser?.id;
    if (!myId) {
      setFollowingIds([]);
      return;
    }
    try {
      const list = await queryClient.fetchQuery(followingQueryOptions(myId));
      const ids = list
        .map((item) => String(item?.id || item?.user_id || item?.followed_id || ""))
        .filter(Boolean);
      setFollowingIds(Array.from(new Set(ids)));
    } catch {
      setFollowingIds([]);
    }
  }, [currentUser?.id]);

  const loadNotifyPrefs = useCallback(async () => {
    try {
      const localRaw = await AsyncStorage.getItem(ROOM_NOTIFICATION_PREFS_KEY);
      const localPref = localRaw ? JSON.parse(localRaw) : null;
      const res = await apiClient.get("/rooms/category-reminder-preference");
      const pref = res?.data || null;
      const nextTagIds = Array.isArray(pref?.tag_ids) ? pref.tag_ids.map(String) : [];
      const nextGroupKey =
        String(localPref?.groupKey || "").trim() || ROOM_TAG_GROUPS[0].key;

      setSelectedNotifyGroupKey(nextGroupKey);
      setSelectedNotifyTagIds(nextTagIds);

      await AsyncStorage.setItem(
        ROOM_NOTIFICATION_PREFS_KEY,
        JSON.stringify({
          groupKey: nextGroupKey,
          tagIds: nextTagIds,
        })
      );
    } catch {}
  }, []);

  const loadRoomReminders = useCallback(async () => {
    try {
      const res = await apiClient.get("/rooms/reminders");
      const ids = Array.isArray(res?.data?.room_ids) ? res.data.room_ids.map(String) : [];
      setReminderRooms(ids);
      await AsyncStorage.setItem(ROOM_REMINDERS_KEY, JSON.stringify(ids));
    } catch {
      // local fallback kalsın
    }
  }, []);

  const persistJoinedRooms = useCallback(async (value) => {
    setJoinedRooms(value);
    try {
      await AsyncStorage.setItem(JOINED_ROOMS_KEY, JSON.stringify(value));
    } catch {}
  }, []);

  const persistReminderRooms = useCallback(async (value) => {
    setReminderRooms(value);
    try {
      await AsyncStorage.setItem(ROOM_REMINDERS_KEY, JSON.stringify(value));
    } catch {}
  }, []);

  const fetchRooms = useCallback(async () => {
    try {
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      const [liveRes, allRes, profileRes] = await Promise.allSettled([
        queryClient.fetchQuery(
          roomsQueryOptions({ status: "live", include_counts: 1 }, { staleTime: 0 })
        ),
        queryClient.fetchQuery(
          roomsQueryOptions({ include_counts: 1 }, { staleTime: 0 })
        ),
        queryClient.fetchQuery(profileQueryOptions()),
      ]);

      // Planlı odalar yalnızca genel oda isteğinde gelir. Bu istek başarısızsa
      // boş listeyi başarılı sonuç gibi göstermeyip kullanıcıya tekrar deneme sun.
      if (allRes.status === "rejected") {
        throw allRes.reason || new Error("Oda listesi yüklenemedi");
      }

      const livePayload = liveRes.status === "fulfilled" ? liveRes.value : [];
      const liveList = extractListPayload(livePayload).filter(
        (room) => hasRoomOwner(room) || pickRoomId(room)
      );

      const allPayload = allRes.value;
      const allList = extractListPayload(allPayload).filter(
        (room) => hasRoomOwner(room) || pickRoomId(room)
      );
      const profile = profileRes.status === "fulfilled" && profileRes.value ? profileRes.value : null;
      const now = Date.now();
      setRoomsUpdatedAt(now);
      const hasParticipants = (room) => {
        if (isRoomEnded(room)) return false;
        const count = getRoomParticipantCount(room);
        return Number(count) > 0;
      };
      const shouldShowLiveRoom = (room) => {
        if (isRoomEnded(room)) return false;
        return hasParticipants(room) || isOpenDemoRoom(room, now);
      };

      const duePlannedRooms = allList.filter((room) => {
        const mode = String(room?.room_mode || room?.status || "").toLowerCase();
        const hasSchedule = Boolean(mode === "planned" || room?.scheduled_at);
        if (!hasSchedule || !room?.scheduled_at) return false;
        const scheduledAt = new Date(room.scheduled_at);
        if (Number.isNaN(scheduledAt.getTime())) return false;
        return scheduledAt.getTime() <= now && shouldShowLiveRoom(room);
      });

      const mergedLiveMap = new Map();
      [...liveList, ...duePlannedRooms].forEach((room) => {
        const roomId = String(pickRoomId(room) || "");
        if (!roomId) return;
        if (!mergedLiveMap.has(roomId)) {
          mergedLiveMap.set(roomId, room);
        }
      });

      let filteredLiveList = Array.from(mergedLiveMap.values()).filter((room) => {
        if (isRoomEnded(room)) return false;
        if (!shouldShowLiveRoom(room)) return false;
        const mode = String(room?.room_mode || "").toLowerCase();
        if (mode !== "planned" && !room?.scheduled_at) return true;
        const scheduledAt = room?.scheduled_at ? new Date(room.scheduled_at) : null;
        if (!scheduledAt || Number.isNaN(scheduledAt.getTime())) return mode !== "planned";
        return scheduledAt.getTime() <= now;
      });

      if (!filteredLiveList.length) {
        filteredLiveList = allList
          .filter((room) => {
            if (isRoomEnded(room)) return false;
            if (!shouldShowLiveRoom(room)) return false;
            const mode = String(room?.room_mode || room?.status || "").toLowerCase();
            return mode !== "planned";
          })
          .slice(0, 8);
      }

      filteredLiveList = filteredLiveList.filter((room) => Number(getRoomParticipantCount(room)) > 0 || isOpenDemoRoom(room, now));

      setLiveRooms(filteredLiveList);
      setScheduledRooms(
        allList.filter((room) => {
          if (isRoomEnded(room)) return false;
          const mode = String(room?.room_mode || "").toLowerCase();
          const hasSchedule = Boolean(mode === "planned" || room?.scheduled_at);
          if (!hasSchedule) return false;
          const scheduledAt = room?.scheduled_at ? new Date(room.scheduled_at) : null;
          if (!scheduledAt || Number.isNaN(scheduledAt.getTime())) {
            return mode === "planned";
          }
          // Başlangıç saati geçmiş olsa da henüz açılmamış planlı oda,
          // sahibi başlatana veya iptal edene kadar görünür kalır.
          if (mode === "planned") return !hasParticipants(room);
          return scheduledAt.getTime() > now;
        })
      );

      if (profile) {
        setCurrentUser(profile);
        setUsername(profile?.username || profile?.name || null);
        loadFollowingIds(profile);
      }

      setRoomsError(false);
      hydrateRoomDetails([...filteredLiveList, ...allList]);
    } catch {
      setLiveRooms([]);
      setScheduledRooms([]);
      setRoomsError(true);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [hydrateRoomDetails, loadFollowingIds]);

  useFocusEffect(
    useCallback(() => {
      loadLocalState();
      loadNotifyPrefs();
      loadRoomReminders();
      fetchRooms();
      const interval = setInterval(fetchRooms, 15000);
      return () => clearInterval(interval);
    }, [fetchRooms, loadLocalState, loadNotifyPrefs, loadRoomReminders])
  );

  useEffect(() => {
    apiClient
      .get("/room-categories")
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : [];
        setNotifyCategories(list);
      })
      .catch(() => setNotifyCategories([]));
  }, []);

  useEffect(() => {
    if (!notifyCategories.length || didSyncNotifyGroupFromCategoryRef.current) return;
    didSyncNotifyGroupFromCategoryRef.current = true;
  }, [notifyCategories]);

  useEffect(() => {
    const categoryId = notifyCategoryIdByGroup[selectedNotifyGroupKey];
    if (!categoryId) {
      return;
    }
    if (Array.isArray(notifyTagsByGroup[selectedNotifyGroupKey])) {
      return;
    }
    setNotifyLoading(true);
    apiClient
      .get("/room-tags", { params: { category_id: categoryId } })
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : [];
        setNotifyTagsByGroup((prev) => ({ ...prev, [selectedNotifyGroupKey]: list }));
        setTagDictionary((prev) => {
          const next = { ...prev };
          list.forEach((tag) => {
            if (tag?.id == null) return;
            next[String(tag.id)] = tag?.title || tag?.name || String(tag.id);
          });
          return next;
        });
      })
      .catch(() => setNotifyTagsByGroup((prev) => ({ ...prev, [selectedNotifyGroupKey]: [] })))
      .finally(() => setNotifyLoading(false));
  }, [notifyCategoryIdByGroup, notifyTagsByGroup, selectedNotifyGroupKey]);

  const saveNotifyPrefs = async () => {
    if (notifySaving) return;
    const selectedCategoryId = Number(notifyCategoryIdByGroup[selectedNotifyGroupKey] || 0);
    const resolvedTagIds = Array.from(
      new Set(
        selectedNotifyTagIds
          .map((tagKey) => {
            const matched = currentNotifyTags.find(
              (tag) => String(tag?.id || `local-${normalizeLookupKey(tag?.title || tag?.name || "")}`) === String(tagKey)
            );
            return matched?.id != null ? Number(matched.id) : null;
          })
          .filter(Number.isFinite)
      )
    );

    if (!selectedCategoryId) {
      setFeedbackToast({
        text: "Kategori bilgisi henüz hazır değil. Birkaç saniye sonra tekrar dene.",
        type: "error",
      });
      return;
    }

    try {
      setNotifySaving(true);
      const payload = {
        category_id: selectedCategoryId,
        tag_ids: resolvedTagIds,
      };
      await apiClient.post("/rooms/category-reminder-preference", payload);
      await AsyncStorage.setItem(
        ROOM_NOTIFICATION_PREFS_KEY,
        JSON.stringify({
          groupKey: selectedNotifyGroupKey,
          tagIds: selectedNotifyTagIds,
        })
      );
      setFeedbackToast({
        text: "Bu kategoride oda açıldığında bildirim alacaksın.",
        type: "success",
      });
    } catch (error) {
      console.log("Kategori oda bildirimi kaydedilemedi:", error?.response?.data || error?.message || error);
      setFeedbackToast({
        text: "Kategori bildirimi kaydedilemedi.",
        type: "error",
      });
      return;
    } finally {
      setNotifySaving(false);
    }
    setNotifyModalVisible(false);
  };

  useEffect(() => {
    if (!feedbackToast.text) return;
    const timer = setTimeout(() => {
      setFeedbackToast({ text: "", type: "success" });
    }, 2400);
    return () => clearTimeout(timer);
  }, [feedbackToast.text]);

  useEffect(() => {
    if (pendingJoinRequest?.status === "pending") return;
    setJoinedRooms((prev) => {
      if (!prev.length) return prev;
      const pendingRoomId = String(pendingJoinRequest?.roomId || "");
      const next = pendingRoomId ? prev.filter((id) => String(id) !== pendingRoomId) : prev;
      if (next.length === prev.length) return prev;
      AsyncStorage.setItem(JOINED_ROOMS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, [pendingJoinRequest?.roomId, pendingJoinRequest?.status]);

  const sortRoomsByPriority = useCallback((rooms) => {
    const favoriteSet = new Set(favoriteManagerIds.map(String));
    const followingSet = new Set(followingIds.map(String));
    return [...rooms].sort((a, b) => {
      const ownerA = String(a?.user_id || a?.user?.id || a?.owner_id || a?.host_id || "");
      const ownerB = String(b?.user_id || b?.user?.id || b?.owner_id || b?.host_id || "");
      const favoriteA = favoriteSet.has(ownerA) ? 1 : 0;
      const favoriteB = favoriteSet.has(ownerB) ? 1 : 0;
      if (favoriteA !== favoriteB) return favoriteB - favoriteA;
      const followingA = followingSet.has(ownerA) ? 1 : 0;
      const followingB = followingSet.has(ownerB) ? 1 : 0;
      if (followingA !== followingB) return followingB - followingA;
      return 0;
    });
  }, [favoriteManagerIds, followingIds]);

  const liveCards = useMemo(
    () => sortRoomsByPriority(liveRooms).map((room, index) => normalizeRoom(room, index)),
    [liveRooms, normalizeRoom, sortRoomsByPriority]
  );
  const upcomingCards = useMemo(
    () =>
      sortUpcomingRooms(sortRoomsByPriority(scheduledRooms), roomsUpdatedAt).map((room, index) =>
        normalizeRoom(room, index + liveCards.length)
      ),
    [scheduledRooms, normalizeRoom, liveCards.length, sortRoomsByPriority, roomsUpdatedAt]
  );

  const filteredLive = useMemo(() => filterDiscoveryRooms(liveCards, roomSearch), [liveCards, roomSearch]);
  const filteredUpcoming = useMemo(() => filterDiscoveryRooms(upcomingCards, roomSearch), [upcomingCards, roomSearch]);
  const visibleRoomCount = filteredLive.length + filteredUpcoming.length;
  const nextRoom = upcomingCards.find(room => new Date(room.scheduled_at).getTime() > roomsUpdatedAt);

  const canCreateRoom = hasRoomCreatePermission(currentUser);

  const joinRoomDirectly = useCallback(
    async (room, joinAnonymously = false) => {
      const roomId = String(room?.room_id || room?.id || "");
      if (!roomId || joiningRoomId === roomId) return;

      const isOwnRoom =
        String(currentUser?.id || "") ===
        String(room?.user_id || room?.user?.id || room?.owner_id || room?.host_id || "");
      const isPlannedRoom = String(room?.room_mode || "").toLowerCase() === "planned";
      const isJoinWindowOpen = Boolean(room?.join_window_opened_at);
      const joinBlockedByPlan = !isOwnRoom && isPlannedRoom && !isJoinWindowOpen;

      if (joinBlockedByPlan) {
        Alert.alert(
          "Katılım kapalı",
          "Bu planlı oda henüz katılıma açılmadı. Oda yöneticisi katıldığında istek gönderebilirsin."
        );
        return;
      }

      if (!isOwnRoom && shadowMatch?.status === "searching") {
        Alert.alert(
          "Gölge sohbet bekleniyor",
          "Gölge sohbette eşleşme beklerken sohbet odasına katılım isteği gönderemezsin."
        );
        return;
      }

      if (!currentUser?.id) {
        Alert.alert("Bekleyin", "Kullanıcı bilgileri yükleniyor. Lütfen birkaç saniye sonra tekrar deneyin.");
        return;
      }

      if (room.capacity !== Infinity && room.listenerCount >= room.capacity) {
        Alert.alert("Oda dolu", "Bu odanın kapasitesi şu an dolu görünüyor.");
        return;
      }

      // Rumuz yalnizca odanin izin verdigi odalarda ve aboneler icin (iOS dahil)
      const roomAllowsAnonymous = room?.allowAnonymous !== false;
      if (joinAnonymously && !roomAllowsAnonymous) {
        joinAnonymously = false;
      }

      if (
        !isOwnRoom &&
        !joinAnonymously &&
        hasAnonymousJoinAccess &&
        roomAllowsAnonymous
      ) {
        setPendingJoinRoom(room);
        setJoinModePromptVisible(true);
        return;
      }

      const displayName = joinAnonymously
        ? ANONYMOUS_JOIN_NAME
        : username || currentUser?.username || currentUser?.name || "Kullanıcı";
      const profileImage = joinAnonymously
        ? ""
        : currentUser?.profile_image || currentUser?.avatar_url || "";
      const joinParams = {
        userId: currentUser?.id,
        username: displayName,
        name: displayName,
        displayName,
        isAdmin: isOwnRoom ? 1 : 0,
        isAnonim: joinAnonymously ? 1 : 0,
        is_anonymous: joinAnonymously ? 1 : 0,
        anonymousAvatar: joinAnonymously ? 1 : 0,
        roomId,
        profileImage,
      };

      setJoiningRoomId(roomId);
      try {
        if (isOwnRoom) {
          await openActiveRoomSession({
            roomId,
            roomTitle: room?.room_title || "Sohbet Odası",
            minimized: false,
            params: joinParams,
          });
          persistJoinedRooms(Array.from(new Set([...joinedRooms, roomId])));
          setFeedbackToast({ text: "Oda açılıyor.", type: "success" });
          return;
        }

        const { data } = await apiClient.post(`/rooms/${roomId}/join-request`, {
          is_anonymous: joinAnonymously ? 1 : 0,
        });

        await requestJoinForRoom({
          requestId: String(data?.request_id || ""),
          roomId,
          roomTitle: room?.room_title || "Sohbet Odası",
          roomMode: String(room?.room_mode || "live"),
          requestedAt: data?.requested_at || new Date().toISOString(),
          username: displayName,
          profileImage,
          isAnonim: joinAnonymously ? 1 : 0,
          status: "pending",
          joinParams,
        });

        persistJoinedRooms(Array.from(new Set([...joinedRooms, roomId])));
        setFeedbackToast({ text: "Katılım isteği gönderildi.", type: "success" });
      } catch (error) {
        setFeedbackToast({
          text: error?.response?.data?.message || "Katılım isteği gönderilemedi.",
          type: "error",
        });
      } finally {
        setJoiningRoomId(null);
      }
    },
    [
      currentUser?.avatar_url,
      currentUser?.id,
      currentUser?.is_premium,
      currentUser?.name,
      currentUser?.profile_image,
      currentUser?.premium_until,
      currentUser?.username,
      hasAnonymousJoinAccess,
      joinedRooms,
      joiningRoomId,
      openActiveRoomSession,
      persistJoinedRooms,
      requestJoinForRoom,
      shadowMatch?.status,
      username,
    ]
  );

  const getReservationInfo = (room) => {
    const id = String(room?.room_id || "");
    const local = reservationState[id] || {};
    const cap = Number(room?.max_participants || 0);
    const count = Number(local.count ?? room?.reserved_count ?? 0);
    return {
      reserved: local.my ?? !!room?.my_reservation,
      count,
      cap,
      full: local.full ?? (!!room?.is_full || (cap > 0 && count >= cap)),
    };
  };

  const toggleReminder = async (room) => {
    const key = String(room?.room_id || "");
    if (!key) return;
    const info = getReservationInfo(room);
    const patch = (next) =>
      setReservationState((prev) => ({ ...prev, [key]: { ...(prev[key] || {}), ...next } }));

    try {
      if (info.reserved) {
        const res = await apiClient.delete(`/rooms/${key}/reservation`);
        patch({
          my: false,
          count: Number(res?.data?.reserved_count ?? Math.max(0, info.count - 1)),
          full: false,
        });
        return;
      }

      if (info.full) {
        Alert.alert("Kontenjan doldu", "Bu odanın tüm yerleri ayrıldı.");
        return;
      }

      const res = await apiClient.post(`/rooms/${key}/reservation`);
      patch({
        my: true,
        count: Number(res?.data?.reserved_count ?? info.count + 1),
        full: !!res?.data?.is_full,
      });
      Alert.alert(
        "Yerin ayrıldı",
        "Oda başlamadan önce sana bildirim göndereceğiz. Oda açıldığında onay beklemeden katılabilirsin."
      );
    } catch (error) {
      const status = error?.response?.status;
      if (status === 409) {
        patch({ my: false, full: true, count: Number(error?.response?.data?.reserved_count ?? info.cap) });
        Alert.alert("Kontenjan doldu", "Bu odanın tüm yerleri ayrıldı.");
        return;
      }
      if (status === 404 || status === 405) {
        // Sunucuda rezervasyon henuz yoksa eski hatirlatici akisina dus.
        try {
          if (reminderRooms.includes(key)) {
            await apiClient.delete(`/rooms/${key}/reminder`);
            persistReminderRooms(reminderRooms.filter((item) => item !== key));
          } else {
            await apiClient.post(`/rooms/${key}/reminder`, { source: "rooms_screen" });
            persistReminderRooms(Array.from(new Set([...reminderRooms, key])));
            Alert.alert("Hatırlatıcı kuruldu", "Bu oda için bildirim alacaksın.");
          }
          return;
        } catch {}
      }
      Alert.alert(
        "Hata",
        error?.response?.data?.message || "Yer ayırtma şu anda yapılamadı."
      );
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchRooms();
  }, [fetchRooms]);

  return (
    <SafeAreaView style={styles.safe} edges={embedded ? ["left", "right"] : ["top", "left", "right"]}>
      {feedbackToast.text ? (
        <View
          style={[
            styles.feedbackToast,
            feedbackToast.type === "error" ? styles.feedbackToastError : styles.feedbackToastSuccess,
          ]}
        >
          <Ionicons
            name={feedbackToast.type === "error" ? "alert-circle" : "checkmark-circle"}
            size={18}
            color={feedbackToast.type === "error" ? "#DC2626" : "#16A34A"}
          />
          <Text
            style={[
              styles.feedbackToastText,
              feedbackToast.type === "error" ? styles.feedbackToastTextError : null,
            ]}
          >
            {feedbackToast.text}
          </Text>
        </View>
      ) : null}

      <AppHeader title="Grup Sohbetleri" rightContentPill={false}
        rightContent={<View style={styles.headerRoomActions}>
          <AppHeader.IconButton icon={searchOpen ? "close" : "search-outline"} accessibilityLabel={searchOpen ? "Aramayı kapat" : "Oda ara"} onPress={() => { setSearchOpen(!searchOpen); setRoomSearch(""); setVisibleLimit(6); }} />
          <AppHeader.IconButton icon="notifications-outline" accessibilityLabel="Oda bildirim tercihleri" onPress={() => setNotifyModalVisible(true)} />
          {canCreateRoom && <AppHeader.IconButton icon="add" accessibilityLabel="Oda aç" color={PRIMARY} onPress={() => router.push("/rooms/create")} />}
        </View>} />
      {searchOpen && <View style={styles.discoveryControls}><SearchInput value={roomSearch} onChangeText={value => { setRoomSearch(value); setVisibleLimit(6); }} placeholder="Oda, konu veya uzman ara" autoFocus /></View>}

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
        contentContainerStyle={[styles.content, embedded && { paddingBottom: 120 }]}
      >
        <TouchableOpacity accessibilityRole="button" activeOpacity={0.85} onPress={() => setNotifyModalVisible(true)} style={styles.notifyIntroCard}>
          <Ionicons name="notifications-outline" size={22} color="#FFFFFF" />
          <Text style={styles.notifyIntroTitle}>Oda açılınca haber ver</Text>
          <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
        </TouchableOpacity>
        {!isLoading && !roomsError && !roomSearch.trim() && liveCards.length > 0 && (
          <View style={styles.discoveryHero}>
            <View style={styles.discoveryEyebrowRow}>
              <View style={[styles.discoveryStatusIcon, !liveCards.length && styles.discoveryStatusQuiet]}><Ionicons name={liveCards.length ? "radio-outline" : "time-outline"} size={20} color={liveCards.length ? "#397458" : PRIMARY} /></View>
              <Text style={styles.discoveryEyebrow}>{liveCards.length ? "SOHBET DEVAM EDİYOR" : "BİR SONRAKİ SOHBET"}</Text>
              {canCreateRoom && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Planlı odalarım" onPress={() => router.push("/rooms/planned")} style={styles.discoveryCalendar}><Ionicons name="calendar-outline" size={20} color={PRIMARY} /></TouchableOpacity>}
            </View>
            <Text style={styles.discoveryHeroTitle}>{liveCards.length ? `${liveCards.length} oda şu an canlı` : "Şu an canlı oda yok"}</Text>
            <Text style={styles.discoveryHeroCopy}>{liveCards.length ? "Sana iyi gelen bir sohbet bul. İstersen sadece dinle." : nextRoom ? `En yakın sohbet ${formatDateLabel(nextRoom.scheduled_at)}.` : upcomingCards.length ? "Planlanan sohbetlere göz at, sana uygun odada yerini ayır." : "Yeni sohbetler burada görünecek. İlgi alanlarına göre haber alabilirsin."}</Text>

          </View>
        )}

        {!isLoading && !roomsError && !roomSearch.trim() && liveCards.length === 0 && (
          <View style={styles.roomsEmptyState}>
            <View style={styles.roomsEmptyArtwork} accessible={false}>
              <View style={styles.roomsEmptyIcon}><Ionicons name="chatbubbles-outline" size={30} color={PRIMARY} /></View>
              <View style={styles.roomsEmptyClock}><Ionicons name="time-outline" size={14} color={PRIMARY} /></View>
            </View>
            <Text style={styles.roomsEmptyTitle}>Şu an canlı oda yok</Text>
            <Text style={styles.roomsEmptyDescription}>{upcomingCards.length ? "Bir sonraki sohbette buluşalım. Yaklaşan odalara göz atıp yerini ayırabilirsin." : "Sohbet başladığında burada buluşacağız. Yeni odalardan haberdar olmak için bildirimlerini açabilirsin."}</Text>
            {nextRoom && <View style={styles.roomsEmptyNext}><Ionicons name="calendar-outline" size={14} color={PRIMARY} /><Text style={styles.roomsEmptyNextText}>En yakın sohbet · {formatDateLabel(nextRoom.scheduled_at)}</Text></View>}
            {canCreateRoom && <TouchableOpacity accessibilityRole="button" onPress={() => router.push("/rooms/planned")} style={styles.discoveryMore}><Text style={styles.discoveryNotifyText}>Planlı odalarım</Text><Ionicons name="arrow-forward" size={15} color={PRIMARY} /></TouchableOpacity>}
          </View>
        )}

        <View style={styles.roomsContentInset}>
        {isLoading && !liveCards.length && !upcomingCards.length ? (
          <View style={styles.loadingWrap}>
            <Text style={styles.loadingText}>Odalar hazırlanıyor...</Text>
          </View>
        ) : null}

        {!isLoading && !roomsError && filteredLive.length > 0 && <View style={styles.sectionHeader}><Text style={styles.sectionHeaderText}>Şimdi canlı</Text><Text style={styles.discoverySectionCount}>{filteredLive.length} oda</Text></View>}
        {filteredLive.slice(0, visibleLimit).map((room) => {
          const isExpanded = expandedRoomId === String(room.room_id);
          const roomIdKey = String(room.room_id);
          const isOwnRoom =
            String(currentUser?.id || "") ===
            String(room?.user_id || room?.user?.id || room?.owner_id || room?.host_id || "");
          const fillRatio =
            room.capacity === Infinity ? 0.32 : Math.min(1, room.listenerCount / Math.max(room.capacity, 1));
          const fillColor = fillRatio > 0.8 ? "#EF4444" : fillRatio > 0.5 ? "#F59E0B" : "#22C55E";
          const joinPending =
            !isOwnRoom &&
            pendingJoinRequest?.status === "pending" &&
            String(pendingJoinRequest?.roomId || "") === roomIdKey;


          return (
            <TouchableOpacity
              key={roomIdKey}
              accessibilityRole="button"
              accessibilityLabel={room.room_title}
              accessibilityState={{ expanded: isExpanded }}
              activeOpacity={0.9}
              onPress={() => setExpandedRoomId(isExpanded ? null : roomIdKey)}
              style={styles.roomCard}
            >
              <View style={styles.roomDiscoveryTop}>
                <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveBadgeText}>CANLI</Text></View>
                <Text style={styles.roomDiscoveryListeners}>{room.listenerCount} kişi sohbette</Text>
              </View>

              {/* Alt içerik */}
              <View style={styles.roomBody}>
                <View style={styles.roomBodyTitleRow}>
                  <Text style={styles.roomBodyTitle} numberOfLines={2}>
                    {room.room_title}
                  </Text>
                  <MaterialIcons
                    name={isExpanded ? "keyboard-arrow-up" : "keyboard-arrow-down"}
                    size={22}
                    color="#94a3b8"
                  />
                </View>

                    <View style={styles.roomDetailHostRow}>
                      <AvatarWithFallback uri={room.avatarUrl} label={room.creator_name} style={styles.roomDetailHostAvatar} fallbackStyle={{ backgroundColor: "#F3E7E0" }} />
                      <Text style={styles.roomDetailHostName} numberOfLines={1}>
                        {room.creator_name}
                      </Text>
                      {room.tags.slice(0, 1).map((tag) => (
                        <View
                          key={`${roomIdKey}-t-${tag}`}
                          style={[styles.roomDetailTag, { backgroundColor: `${room.color}12` }]}
                        >
                          <Text style={[styles.roomDetailTagText, { color: room.color }]}>
                            #{tag}
                          </Text>
                        </View>
                      ))}
                    </View>

                {isExpanded && <View style={styles.roomDetail}>
                  {room.coverUrl && <View style={styles.roomExpandedCover}>{isRoomCoverPreset(room.coverUrl) ? <RoomCoverArt presetKey={room.coverUrl} style={styles.roomHero130Cover} /> : <Image source={{ uri: room.coverUrl }} style={styles.roomHero130Cover} />}</View>}
                  <Text style={styles.roomDetailDesc}>{room.description}</Text>
                </View>}
                <View style={styles.roomActionRow}>
<View style={styles.roomFillRow}>
                  <View style={styles.roomFillTrack}>
                    <View
                      style={[
                        styles.roomFillBar,
                        { width: `${Math.max(10, fillRatio * 100)}%`, backgroundColor: fillColor },
                      ]}
                    />
                  </View>
                  <Text style={styles.roomFillText}>
                    {room.listenerCount}/{room.capacity === Infinity ? "∞" : room.capacity}
                  </Text>
                </View>
                    <TouchableOpacity
                      accessibilityRole="button"
                      activeOpacity={0.85}
                      disabled={joinPending || joiningRoomId === roomIdKey}
                      onPress={event => { event.stopPropagation(); joinRoomDirectly(room); }}
                      style={[
                        styles.roomJoinBtn,
                        joinPending
                          ? styles.roomJoinBtnPending
                          : isOwnRoom
                            ? styles.roomJoinBtnOwn
                            : null,
                      ]}
                    >
                      {joinPending ? (
                        <View style={styles.roomJoinBtnRow}>
                          <MaterialIcons name="hourglass-top" size={16} color="#94a3b8" />
                          <Text style={styles.roomJoinBtnPendingText}>Onay Bekleniyor</Text>
                        </View>
                      ) : (
                        <Text
                          style={[
                            styles.roomJoinBtnText,
                            isOwnRoom && styles.roomJoinBtnOwnText,
                          ]}
                        >
                          {joiningRoomId === roomIdKey
                            ? "Gönderiliyor..."
                            : isOwnRoom
                              ? "Odaya Gir"
                              : "Katıl"}
                        </Text>
                      )}
                    </TouchableOpacity>
                </View>

              </View>
            </TouchableOpacity>
          );
        })}

        {!isLoading && roomsError && <TouchableOpacity accessibilityRole="button" onPress={onRefresh} style={styles.loadErrorRow}>
          <Ionicons name="refresh-outline" size={18} color={PRIMARY} />
          <Text style={styles.loadErrorText}>Odalar yüklenemedi. Yeniden dene.</Text>
        </TouchableOpacity>}

        {filteredLive.length > visibleLimit && <TouchableOpacity accessibilityRole="button" style={styles.discoveryMore} onPress={() => setVisibleLimit(value => value + 6)}><Text style={styles.discoveryNotifyText}>Daha fazla canlı oda</Text><Ionicons name="chevron-down" size={16} color={PRIMARY} /></TouchableOpacity>}
        {!isLoading && !roomsError && !visibleRoomCount && Boolean(roomSearch.trim()) && <View style={styles.discoveryEmpty}><Ionicons name="search-outline" size={28} color={PRIMARY} /><Text style={styles.discoveryEmptyTitle}>Aramana uygun oda bulunamadı</Text><Text style={styles.discoveryEmptyCopy}>Farklı bir konu veya uzman adı deneyebilirsin.</Text></View>}
        {filteredUpcoming.length ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeaderText}>Yakında başlayacak</Text><Text style={styles.discoverySectionCount}>{filteredUpcoming.length} oda</Text>
            </View>
            {filteredUpcoming.slice(0, visibleLimit).map((room) => {
            const resInfo = getReservationInfo(room);
            const dateParts = getUpcomingDateParts(room?.scheduled_at);
            const reminderEnabled = resInfo.reserved || reminderRooms.includes(String(room.room_id));
            const isOwnPlannedRoom =
              String(currentUser?.id || "") ===
              String(room?.user_id || room?.user?.id || "");
            return (
              <TouchableOpacity
                key={`upcoming-${room.room_id}`}
                accessibilityRole="button"
                activeOpacity={0.9}
                onPress={() => {
                  if (isOwnPlannedRoom) {
                    router.push({
                      pathname: `/rooms/${room.room_id}`,
                      params: {
                        username: username || currentUser?.name || "Kullanıcı",
                      },
                    });
                    return;
                  }
                  setUpcomingRoom(room);
                }}
                style={styles.upCard}
              >
                <View style={styles.upSummaryRow}>
                <View style={styles.upDateBlock}>
                  <Text style={styles.upDateDay}>{dateParts.day}</Text>
                  <Text style={styles.upDateMonth}>{dateParts.month}</Text>
                  <Text style={styles.upDateTime}>{dateParts.time}</Text>
                </View>

                <View style={styles.upCardBody}>
                  <Text style={styles.upCardTitle} numberOfLines={2}>
                    {room.room_title}
                  </Text>
                  <View style={styles.upCardHostRow}>
                    <AvatarWithFallback uri={room.avatarUrl} label={room.creator_name} style={styles.upCardAvatar} fallbackStyle={{ backgroundColor: "#F4EEE9" }} />
                    <Text style={styles.upCardHost} numberOfLines={1}>
                      {room.creator_name}
                    </Text>
                    {room.categoryTitle ? (
                      <Text style={[styles.upCardTag, { color: room.color, backgroundColor: `${room.color}14` }]} numberOfLines={1}>
                        {room.categoryTitle}
                      </Text>
                    ) : null}
                  </View>

                </View>
                </View>
                  <View style={styles.upBottomRow}>
                  {resInfo.cap > 0 ? (
                    <View style={styles.upSeatWrap}>
                      <View style={styles.upSeatTrack}>
                        <View
                          style={[
                            styles.upSeatFill,
                            {
                              width: `${Math.min(100, Math.round((resInfo.count / resInfo.cap) * 100))}%`,
                              backgroundColor: resInfo.full ? "#EF4444" : room.color,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.upSeatText}>
                        {resInfo.count}/{resInfo.cap} yer ayrıldı
                      </Text>
                    </View>
                  ) : <View style={{ flex: 1 }} />}

                    {isOwnPlannedRoom ? null : (
                      <TouchableOpacity
                        accessibilityRole="button"
                        activeOpacity={0.78}
                        accessibilityState={{ disabled: resInfo.full && !reminderEnabled }}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        disabled={resInfo.full && !reminderEnabled}
                        onPress={(event) => {
                          event.stopPropagation();
                          toggleReminder(room);
                        }}
                        style={[
                          styles.upBtn,
                          reminderEnabled
                            ? styles.upBtnGhost
                            : resInfo.full
                              ? styles.upBtnFull
                              : styles.upBtnPrimary,
                        ]}
                      >
                        <Ionicons
                          name={
                            reminderEnabled
                              ? "checkmark"
                              : resInfo.full
                                ? "lock-closed-outline"
                                : "ticket-outline"
                          }
                          size={15}
                          color={reminderEnabled ? "#52725B" : resInfo.full ? "#94A3B8" : "#fff"}
                        />
                        <Text
                          style={[
                            styles.upBtnText,
                            { color: reminderEnabled ? "#52725B" : resInfo.full ? "#94A3B8" : "#fff" },
                          ]}
                        >
                          {reminderEnabled ? "Yerin Ayrıldı" : resInfo.full ? "Dolu" : "Yer Ayırt"}
                        </Text>
                      </TouchableOpacity>
                    )}
                {isOwnPlannedRoom ? (
                  <View style={styles.upDetailWrap} pointerEvents="none">
                    <View style={[styles.upBtn, styles.upBtnGhost]}>
                      <Text style={[styles.upBtnText, { color: PRIMARY }]}>Detay</Text>
                    </View>
                  </View>
                ) : null}
                  </View>
              </TouchableOpacity>
            );
          })}
          {filteredUpcoming.length > visibleLimit && <TouchableOpacity accessibilityRole="button" style={styles.discoveryMore} onPress={() => setVisibleLimit(value => value + 6)}><Text style={styles.discoveryNotifyText}>Daha fazla planlı oda</Text><Ionicons name="chevron-down" size={16} color={PRIMARY} /></TouchableOpacity>}
          </>
        ) : null}
        </View>
      </ScrollView>

      <Modal
        visible={!!upcomingRoom}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setUpcomingRoom(null);
          setUpcomingDescOpen(false);
        }}
      >
        {(() => {
          const room = upcomingRoom;
          if (!room) return <View />;
          const info = getReservationInfo(room);
          const parts = getUpcomingDateParts(room.scheduled_at);
          const closeSheet = () => {
            setUpcomingRoom(null);
            setUpcomingDescOpen(false);
          };
          const desc = String(room.description || "").trim();
          const longDesc = desc.length > 110;
          const percent = info.cap > 0 ? Math.min(100, Math.round((info.count / info.cap) * 100)) : 0;
          return (
            <View style={styles.modalOverlay}>
              <Pressable style={styles.modalBackdrop} onPress={closeSheet} />
              <View style={[styles.upSheet, { marginTop: sheetInsets.top + 12 }]} accessibilityViewIsModal>
                <View style={styles.upSheetHandle} />
                <View style={styles.upSheetTopbar}>
                  <View style={styles.upSheetCategory}><Ionicons name="chatbubbles-outline" size={14} color={PRIMARY} /><Text style={styles.upSheetCategoryText} numberOfLines={1}>{room.categoryTitle || "Grup sohbeti"}</Text></View>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Oda detayını kapat" onPress={closeSheet} style={styles.upSheetClose} hitSlop={8}>
                    <Ionicons name="close" size={20} color="#69584F" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.upSheetScroll} contentContainerStyle={styles.upSheetBody} showsVerticalScrollIndicator={false}>
                  <View style={styles.upSheetHeading}>
                    <View style={styles.upSheetHero}>
                      {isRoomCoverPreset(room.coverUrl) ? <RoomCoverArt presetKey={room.coverUrl} style={styles.upSheetHeroImage} /> : room.coverUrl ? <Image source={{ uri: room.coverUrl }} style={styles.upSheetHeroImage} /> : <Ionicons name="chatbubbles-outline" size={28} color={PRIMARY} />}
                    </View>
                    <View style={styles.upSheetHeadingCopy}>
                      <Text style={styles.upSheetTitle}>{room.room_title}</Text>
                    </View>
                  </View>
                  <View style={styles.upSheetHost}>
                    <AvatarWithFallback uri={room.avatarUrl} label={room.creator_name} style={styles.upSheetAvatar} fallbackStyle={{ backgroundColor: "#F1E4DB" }} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.upSheetHostLabel}>Sohbeti yöneten</Text>
                      <Text style={styles.upSheetHostName}>{room.creator_name}</Text>
                    </View>
                    <Ionicons name="mic-outline" size={18} color="#A89080" />
                  </View>

                  <View style={styles.upSheetChips}>
                    <View style={styles.upSheetChip}>
                      <Ionicons name="calendar-outline" size={15} color={PRIMARY} />
                      <View style={styles.upSheetChipCopy}><Text style={styles.upSheetChipLabel}>Tarih</Text><Text style={styles.upSheetChipValue}>{parts.day} {parts.month}</Text></View>
                    </View>
                    <View style={styles.upSheetChip}>
                      <Ionicons name="time-outline" size={15} color={PRIMARY} />
                      <View style={styles.upSheetChipCopy}><Text style={styles.upSheetChipLabel}>Saat</Text><Text style={styles.upSheetChipValue}>{parts.time || "Belirlenecek"}</Text></View>
                    </View>
                    {info.cap > 0 && <View style={styles.upSheetChip}>
                      <Ionicons name="people-outline" size={15} color={PRIMARY} />
                      <View style={styles.upSheetChipCopy}><Text style={styles.upSheetChipLabel}>Kontenjan</Text><Text style={styles.upSheetChipValue}>{info.count}/{info.cap}</Text></View>
                    </View>}
                  </View>

                  {info.cap > 0 ? (
                    <View style={styles.upSheetBar}>
                      <View
                        style={[
                          styles.upSeatFill,
                          { width: `${percent}%`, backgroundColor: PRIMARY },
                        ]}
                      />
                    </View>
                  ) : null}

                  {desc ? (
                    <View style={styles.upSheetDescWrap}>
                      <Text style={styles.upSheetSectionTitle}>Sohbet hakkında</Text>
                      <Text style={styles.upSheetDesc} numberOfLines={upcomingDescOpen ? undefined : 3}>
                        {desc}
                      </Text>
                      {longDesc ? (
                        <TouchableOpacity onPress={() => setUpcomingDescOpen((v) => !v)}>
                          <Text style={styles.upSheetMore}>
                            {upcomingDescOpen ? "Daha az göster" : "Devamını oku"}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : null}

                </ScrollView>
                <View style={[styles.upSheetFooter, { paddingBottom: Math.max(16, sheetInsets.bottom) }]}>
                  <View style={styles.upSheetReservation}>
                    <Ionicons name={info.reserved ? "checkmark-circle-outline" : info.full ? "people-outline" : "ticket-outline"} size={17} color={info.reserved ? "#4C7C5D" : PRIMARY} />
                    <Text style={styles.upSheetReservationText}>{info.reserved ? "Bu sohbette yerin ayrıldı" : info.full ? "Bu odanın kontenjanı doldu" : info.cap > 0 ? `${Math.max(0, info.cap - info.count)} kişilik yer var` : "Sohbete şimdiden yerini ayır"}</Text>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ disabled: info.full && !info.reserved }}
                    activeOpacity={0.78}
                    disabled={info.full && !info.reserved}
                    style={[
                      styles.upSheetBtn,
                      info.reserved ? styles.upSheetBtnGhost : info.full ? styles.upSheetBtnFull : null,
                    ]}
                    onPress={() => {
                      if (room.room_id) toggleReminder(room);
                      closeSheet();
                    }}
                  >
                    <Ionicons
                      name={info.reserved ? "close-circle-outline" : info.full ? "lock-closed-outline" : "ticket-outline"}
                      size={18}
                      color={info.reserved ? PRIMARY : info.full ? "#94A3B8" : "#fff"}
                    />
                    <Text
                      style={[
                        styles.upSheetBtnText,
                        { color: info.reserved ? PRIMARY : info.full ? "#94A3B8" : "#fff" },
                      ]}
                    >
                      {info.reserved ? "Yer Ayırtmayı İptal Et" : info.full ? "Kontenjan Doldu" : "Yerimi Ayırt"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          );
        })()}
      </Modal>

      <Modal
        visible={joinModePromptVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setJoinModePromptVisible(false);
          setPendingJoinRoom(null);
        }}
      >
        <Pressable
          style={styles.joinModeOverlay}
          onPress={() => {
            setJoinModePromptVisible(false);
            setPendingJoinRoom(null);
          }}
        >
          <Pressable style={styles.joinModeCard} onPress={() => {}}>
            <View style={styles.joinModeIconWrap}>
              <Image source={SHADOW_GHOST_ICON} style={styles.joinModeIcon} resizeMode="contain" />
            </View>
            <Text style={styles.joinModeTitle}>Odaya nasıl katılmak istersin?</Text>
            <Text style={styles.joinModeText}>
              Aboneliğin sayesinde bu odaya rumuzlu (anonim) olarak da katılabilirsin.
            </Text>

            <View style={styles.joinModeOptions}>
              <TouchableOpacity
                style={styles.joinModeOption}
                activeOpacity={0.9}
                onPress={async () => {
                  const room = pendingJoinRoom;
                  setJoinModePromptVisible(false);
                  setPendingJoinRoom(null);
                  if (room) {
                    await joinRoomDirectly(room, true);
                  }
                }}
              >
                <View style={styles.joinModeOptionIcon}>
                  <Ionicons name="eye-off-outline" size={18} color="#6B7280" />
                </View>
                <View style={styles.joinModeOptionBody}>
                  <Text style={styles.joinModeOptionTitle}>Rumuz ile katıl</Text>
                  <Text style={styles.joinModeOptionSub}>
                    İsmin “Rumuz” görünür, fotoğrafın gizlenir
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.joinModeOption, styles.joinModeOptionPrimary]}
                activeOpacity={0.9}
                onPress={async () => {
                  const room = pendingJoinRoom;
                  setJoinModePromptVisible(false);
                  setPendingJoinRoom(null);
                  if (room) {
                    await joinRoomDirectly(room, false);
                  }
                }}
              >
                <View style={[styles.joinModeOptionIcon, styles.joinModeOptionIconPrimary]}>
                  <Ionicons name="person-outline" size={18} color="#B75B4F" />
                </View>
                <View style={styles.joinModeOptionBody}>
                  <Text style={[styles.joinModeOptionTitle, styles.joinModeOptionTitlePrimary]}>
                    Kendi ismimle katıl
                  </Text>
                  <Text style={styles.joinModeOptionSub}>
                    Diğer katılımcılar seni tanır
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#B75B4F" />
              </TouchableOpacity>
            </View>

            <View style={styles.joinModeNote}>
              <Ionicons name="heart-outline" size={15} color="#B75B4F" />
              <Text style={styles.joinModeNoteText}>
                Kendine güven. Hazır hissettiğinde maskeni indirip kendin olmaya
                başlamanı öneririz — gerçek bağ orada kuruluyor.
              </Text>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={notifyModalVisible} transparent animationType="slide" onRequestClose={() => setNotifyModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <SafeAreaView style={styles.notifySafe} edges={["bottom"]}>
            <Pressable style={styles.modalBackdrop} onPress={() => setNotifyModalVisible(false)} />
            <View style={styles.notifyCard}>
              <View style={styles.sheetHandle} />
              <View style={styles.notifyHeader}>
                <View>
                  <Text style={styles.notifyTitle}>Bildirim Ayarları</Text>
                  <Text style={styles.notifySubtitle}>Takip etmek istediğin oda konularını seç.</Text>
                </View>
                <TouchableOpacity onPress={() => setNotifyModalVisible(false)} style={styles.modalCloseBtn}>
                  <Ionicons name="close" size={24} color="#5B463F" />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.notifyCategoryScroll}
                >
                  {ROOM_TAG_GROUPS.map((item) => {
                    const active = item.key === selectedNotifyGroupKey;
                    return (
                      <TouchableOpacity
                        key={`cat-${item.key}`}
                        style={[styles.notifyCategoryChip, active && styles.notifyCategoryChipActive]}
                        onPress={() => setSelectedNotifyGroupKey(item.key)}
                      >
                        <Text style={[styles.notifyCategoryText, active && styles.notifyCategoryTextActive]}>
                          {item?.title || "Ana etiket"}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <View style={styles.notifyOptionsWrap}>
                  {notifyLoading ? (
                    <Text style={styles.notifyEmptyText}>Alt kategoriler yükleniyor...</Text>
                  ) : selectedNotifyGroup?.items?.length ? (
                    selectedNotifyGroup.items.map((label) => {
                      const matchedTag = findBestTagMatch(currentNotifyTags, label);
                      const tagKey = String(matchedTag?.id || `local-${normalizeLookupKey(label)}`);
                      const active = selectedNotifyTagIds.includes(tagKey);
                      return (
                        <TouchableOpacity
                          key={`tag-${tagKey}`}
                          style={[styles.notifyOption, active && styles.notifyOptionActive]}
                          onPress={() =>
                            setSelectedNotifyTagIds((prev) =>
                              active ? prev.filter((id) => id !== tagKey) : [...prev, tagKey]
                            )
                          }
                        >
                          <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                            {active ? <View style={styles.radioInner} /> : null}
                          </View>
                          <Text style={[styles.notifyOptionText, active && styles.notifyOptionTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })
                  ) : (
                    <Text style={styles.notifyEmptyText}>Bu ana etiket için alt etiket bulunamadı.</Text>
                  )}
                </View>
              </ScrollView>

              <View style={styles.notifyActions}>
                <TouchableOpacity style={styles.notifyClearBtn} onPress={() => setSelectedNotifyTagIds([])}>
                  <Text style={styles.notifyClearText}>Temizle</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.notifyApplyBtn, notifySaving && styles.notifyApplyBtnDisabled]}
                  onPress={saveNotifyPrefs}
                  disabled={notifySaving}
                >
                  <Text style={styles.notifyApplyText}>
                    {notifySaving ? "Kaydediliyor..." : "Uygula"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  roomExpandedCover: { height: 90, borderRadius: 10, overflow: "hidden", marginBottom: 8 },
  roomsEmptyState: { ...EMPTY_LAYOUT, paddingHorizontal: 30, paddingVertical: 28, gap: 10 },
  roomsEmptyArtwork: { width: 76, height: 72, marginBottom: 4, alignItems: "center", justifyContent: "center" },
  roomsEmptyIcon: { width: 64, height: 64, borderRadius: 24, backgroundColor: "#F8EEE8", alignItems: "center", justifyContent: "center" },
  roomsEmptyClock: { position: "absolute", right: 0, bottom: 0, width: 26, height: 26, borderRadius: 13, backgroundColor: "#F2E1D7", borderWidth: 3, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  roomsEmptyTitle: { ...EMPTY_TITLE },
  roomsEmptyDescription: { ...EMPTY_DESCRIPTION, maxWidth: 300 },
  roomsEmptyNext: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: "#FAF5F1" },
  roomsEmptyNextText: { flexShrink: 1, fontSize: 11, lineHeight: 17, color: "#927565" },
  discoveryControls: { paddingHorizontal: 16, paddingVertical: 12, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#EEE8E3", backgroundColor: "#FFFFFF" },
  discoveryHero: { marginHorizontal: 16, padding: 18, borderRadius: 22, backgroundColor: "#F9F3EF", gap: 10 },
  discoveryEyebrowRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  discoveryStatusIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: "#E7F0E8", alignItems: "center", justifyContent: "center" },
  discoveryStatusQuiet: { backgroundColor: "#F1E2DA" },
  discoveryEyebrow: { flex: 1, fontSize: 9, letterSpacing: 1.3, fontWeight: "700", color: "#89766B" },
  discoveryCalendar: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  discoveryHeroTitle: { fontSize: 25, lineHeight: 31, fontWeight: "600", letterSpacing: -0.8, color: "#382B25" },
  discoveryHeroCopy: { fontSize: 13, lineHeight: 20, color: "#8B776B" },
  discoveryNotifyText: { fontSize: 12, fontWeight: "600", color: PRIMARY },
  discoverySectionCount: { fontSize: 11, color: "#A29186" },
  discoveryMore: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", minHeight: 44 },
  discoveryEmpty: { ...EMPTY_LAYOUT, paddingHorizontal: 20, paddingVertical: 28, gap: 10 },
  discoveryEmptyTitle: { ...EMPTY_TITLE },
  discoveryEmptyCopy: { ...EMPTY_DESCRIPTION },
  roomDiscoveryTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 12, paddingTop: 12 },
  roomDiscoveryCover: { width: 48, height: 48, borderRadius: 14, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  roomDiscoveryStatus: { flex: 1, minWidth: 90, gap: 5 },
  roomDiscoveryListeners: { fontSize: 11, color: "#938579" },

  headerRoomActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  upSummaryRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  roomActionRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, paddingTop: 6 },
  loadErrorRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingVertical: 10 },
  loadErrorText: { flex: 1, color: PRIMARY, fontSize: 13, lineHeight: 19 },
  liveBadge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 6, backgroundColor: "#EDF5EF" },
  liveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "#3F805E" },
  liveBadgeText: { fontSize: 9, fontWeight: "700", letterSpacing: 1, color: "#33684D" },
  safe: {
    flex: 1,
    backgroundColor: BG,
  },
  feedbackToast: {
    position: "absolute",
    top: 18,
    left: 16,
    right: 16,
    zIndex: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
  },
  feedbackToastSuccess: {
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  feedbackToastError: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  feedbackToastText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700",
    color: "#166534",
  },
  feedbackToastTextError: {
    color: "#991B1B",
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2F6",
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    justifyContent: "center",
  },
  headerCopy: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#121826",
  },
  headerSpacer: {
    width: 36,
    height: 36,
  },
  headerNotifyButton: { ...HEADER_BUTTON_SHAPE,
    backgroundColor: "#FFF5EF",
    borderWidth: 1,
    borderColor: "#F8DFD2",
  },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", paddingBottom: 100, gap: 16 },
  roomsContentInset: { paddingHorizontal: 16, gap: 12 },
  notifyIntroCard: { alignSelf: "stretch", minHeight: 54, paddingHorizontal: 20, paddingVertical: 14, backgroundColor: "#B55340", flexDirection: "row", alignItems: "center", gap: 10 },
  notifyIntroTitle: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "600", color: "#FFFFFF" },
  loadingWrap: {
    paddingVertical: 36,
    alignItems: "center",
  },
  loadingText: {
    color: "#94A3B8",
    fontWeight: "700",
  },
  roomCard: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#EFE9E4", borderRadius: 14, overflow: "hidden" },
  roomHero130: { height: 112, position: "relative", justifyContent: "center", alignItems: "center" },
  roomHero130Cover: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: "100%",
    height: "100%",
  },
  roomHeroBlobTR: {
    position: "absolute",
    top: -20,
    right: -20,
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  roomHeroBlobBL: {
    position: "absolute",
    bottom: -30,
    left: -10,
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  roomHeroIconBox: { width: 48, height: 48, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.8)", alignItems: "center", justifyContent: "center" },
  roomHeroAvatars: { flexDirection: "row", flexShrink: 0 },
  roomHeroAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  roomHeroAvatarText: {
    fontSize: 9,
    fontWeight: "800",
  },
  roomHeroAvatarMore: {
    backgroundColor: "#f1f5f9",
    marginLeft: -8,
  },
  roomHeroAvatarMoreText: {
    fontSize: 8,
    fontWeight: "800",
    color: "#94a3b8",
  },
  roomBody: { padding: 12, paddingTop: 8, gap: 8 },
  roomBodyTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  roomBodyTitle: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 21, fontWeight: "600", letterSpacing: -0.2, color: "#352C28" },
  roomFillRow: { flex: 1, minWidth: 100, flexDirection: "row", alignItems: "center", gap: 8 },
  roomFillTrack: { width: 56, height: 3, backgroundColor: "#F0EDE9", borderRadius: 3, overflow: "hidden" },
  roomFillBar: {
    height: 4,
    borderRadius: 99,
  },
  roomFillText: { fontSize: 12, fontWeight: "500", color: "#80736B" },
  roomDetail: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E8E1DB" },
  roomDetailDesc: { fontSize: 14, lineHeight: 21, color: "#756961" },
  roomDetailHostRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  roomDetailHostAvatar: { width: 22, height: 22, borderRadius: 11, flexShrink: 0 },
  roomDetailHostInitials: {
    fontSize: 9,
    fontWeight: "800",
  },
  roomDetailHostName: { flexShrink: 1, fontSize: 12, fontWeight: "500", color: "#64584F" },
  roomDetailTag: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  roomDetailTagText: {
    fontSize: 10,
    fontWeight: "700",
  },
  roomJoinBtn: { minWidth: 86, minHeight: 44, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY },
  roomJoinBtnOwn: {
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: PRIMARY,
  },
  roomJoinBtnPending: {
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  roomJoinBtnRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  roomJoinBtnText: { fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
  roomJoinBtnOwnText: {
    color: PRIMARY,
  },
  roomJoinBtnPendingText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#94a3b8",
  },
  roomPreviewOverlay: {
    position: "absolute",
    left: 22,
    right: 22,
    bottom: 10,
    zIndex: 2,
  },
  roomHero: {
    height: 220,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  roomHeroImage: {
    width: "100%",
    height: "100%",
    position: "absolute",
    top: 0,
    left: 0,
    opacity: 1,
  },
  heroBlob: {
    position: "absolute",
    borderRadius: 999,
  },
  heroBlobLeft: {
    width: 180,
    height: 180,
    left: -56,
    bottom: -42,
  },
  heroBlobRight: {
    width: 150,
    height: 150,
    right: -34,
    top: -18,
  },
  roomCardContent: {
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 16,
    marginTop: 0,
    backgroundColor: "#FFFFFF",
  },
  roomHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 6,
    gap: 10,
  },
  previewStack: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 2,
  },
  previewAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  previewAvatarText: {
    fontSize: 10,
    fontWeight: "800",
  },
  previewAvatarOverflow: {
    backgroundColor: "#EEF2F7",
  },
  previewAvatarOverflowText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#8A94A6",
  },
  roomExpandButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  roomTitleLarge: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "800",
    color: "#1E293B",
    letterSpacing: -0.2,
    flex: 1,
    marginBottom: 2,
  },
  capacityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 0,
  },
  capacityTrackLarge: {
    width: 82,
    height: 7,
    borderRadius: 999,
    backgroundColor: "#E8EDF3",
    overflow: "hidden",
  },
  capacityFillLarge: {
    height: "100%",
    borderRadius: 999,
  },
  capacityTextLarge: {
    fontSize: 12,
    fontWeight: "700",
    color: "#94A3B8",
  },
  expandedArea: {
    marginTop: 8,
    paddingTop: 0,
  },
  roomDescriptionExpanded: {
    fontSize: 12,
    lineHeight: 19,
    color: "#98A2B3",
    fontWeight: "500",
  },
  hostMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    marginBottom: 12,
  },
  hostInlineMeta: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
    flexWrap: "wrap",
  },
  hostInlineTags: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
    flexShrink: 1,
  },
  hostBadgeAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  hostBadgeAvatarImage: {
    width: "100%",
    height: "100%",
  },
  hostBadgeAvatarText: {
    fontSize: 11,
    fontWeight: "700",
  },
  hostNameInline: {
    fontSize: 12,
    fontWeight: "700",
    color: "#4B5563",
    flexShrink: 0,
  },
  tagPillSoft: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
  },
  tagPillSoftText: {
    fontSize: 10,
    fontWeight: "700",
  },
  joinButtonLarge: {
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: "center",
    shadowColor: PRIMARY,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
  joinButtonLargeDisabled: {
    opacity: 0.58,
  },
  joinButtonLargeText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6, marginBottom: 2 },
  sectionHeaderText: { fontSize: 16, fontWeight: "600", color: "#352C28", letterSpacing: -0.3 },
  upCard: { backgroundColor: "#FFFFFF", borderRadius: 14, padding: 12, borderWidth: 1, borderColor: "#EFE9E4", gap: 8 },
  upDateBlock: { width: 44, flexShrink: 0, borderRadius: 10, alignItems: "center", paddingVertical: 6, backgroundColor: "#F8F4F0" },
  upDateDay: { fontSize: 18, lineHeight: 21, fontWeight: "600", color: "#4C3930" },
  upDateMonth: { fontSize: 9, lineHeight: 13, fontWeight: "500", letterSpacing: 0.5, color: "#927969" },
  upDateDivider: { width: 18, height: StyleSheet.hairlineWidth, backgroundColor: "#DED2C9", marginVertical: 4 },
  upDateTime: { marginTop: 3, fontSize: 10, fontWeight: "600", color: "#806455" },
  upCardBody: { flex: 1, minWidth: 0 },
  upCardTitle: { fontSize: 15, lineHeight: 21, fontWeight: "600", letterSpacing: -0.2, color: "#352C28" },
  upCardHostRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 5, marginTop: 6 },
  upCardAvatar: { width: 20, height: 20, borderRadius: 10, flexShrink: 0 },
  upCardAvatarFallback: { alignItems: "center", justifyContent: "center" },
  upCardAvatarInitials: { fontSize: 8, fontWeight: "800" },
  upCardHost: { flexShrink: 1, fontSize: 12, fontWeight: "500", color: "#7D726B" },
  upCardTag: {
    fontSize: 10,
    fontWeight: "700",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: "hidden",
    marginLeft: 4,
    flexShrink: 1,
  },
  upBottomRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 2 },
  upSeatWrap: { flex: 1, minWidth: 100, gap: 6 },
  upSeatTrack: { width: 90, height: 3, borderRadius: 2, backgroundColor: "#F0ECE8", overflow: "hidden" },
  upSeatFill: { height: "100%", borderRadius: 3 },
  upSeatText: { fontSize: 11, lineHeight: 16, fontWeight: "500", color: "#8B7E75" },
  upCardFooter: { flexDirection: "row", justifyContent: "flex-end", marginTop: 10 },
  upBtn: { minHeight: 34, maxWidth: "100%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9, borderWidth: 1 },
  upDetailWrap: { alignItems: "flex-end" },
  upBtnPrimary: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  upBtnGhost: { backgroundColor: "#F0F5EF", borderColor: "#DDE7DB" },
  upBtnFull: { backgroundColor: "#F5F2EF", borderColor: "#E9E3DE" },
  upBtnText: { flexShrink: 1, fontSize: 11, lineHeight: 16, fontWeight: "600" },
  upcomingCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#EEF1F4",
  },
  upcomingIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  upcomingCoverThumb: {
    width: "100%",
    height: "100%",
    borderRadius: 15,
  },
  upcomingBody: {
    flex: 1,
  },
  upcomingTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
  },
  upcomingHost: {
    fontSize: 11,
    fontWeight: "500",
    color: "#94A3B8",
  },
  upcomingSchedule: {
    marginTop: 3,
    fontSize: 11,
    color: "#6B7280",
  },
  upcomingSeats: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: "600",
    color: PRIMARY,
  },
  upcomingRight: {
    alignItems: "flex-end",
    justifyContent: "center",
  },
  reminderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  reminderText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#94A3B8",
  },
  reminderTextActive: {
    color: PRIMARY,
  },
  emptyUpcoming: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 18,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#EEF1F4",
   ...EMPTY_LAYOUT },
  emptyUpcomingTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E293B",
   ...EMPTY_TITLE },
  emptyUpcomingText: {
    marginTop: 8,
    textAlign: "center",
    fontSize: 12,
    lineHeight: 18,
    color: "#94A3B8",
   ...EMPTY_DESCRIPTION },
  fabSecondary: {
    position: "absolute",
    right: 25,
    bottom: 235,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8EDF3",
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
  },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 165,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  modalBackdrop: {
    flex: 1,
  },
  upSheet: { maxHeight: "90%", width: "100%", maxWidth: 640, alignSelf: "center", flexShrink: 1, backgroundColor: "#FFFCFA", borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden" },
  upSheetHandle: { width: 34, height: 4, borderRadius: 2, alignSelf: "center", backgroundColor: "#DFD4CD", marginTop: 10, marginBottom: 8 },
  upSheetTopbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: 18, paddingBottom: 10 },
  upSheetCategory: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, backgroundColor: "#F5E9E2", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9 },
  upSheetCategoryText: { flexShrink: 1, color: PRIMARY, fontSize: 11, fontWeight: "600" },
  upSheetClose: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#F5EFEA", borderWidth: 1, borderColor: "#EDE3DC", alignItems: "center", justifyContent: "center" },
  upSheetScroll: { flexShrink: 1 },
  upSheetBody: { paddingHorizontal: 18, paddingBottom: 14 },
  upSheetHeading: { flexDirection: "row", alignItems: "center", gap: 10 },
  upSheetHeadingCopy: { flex: 1, minWidth: 0, gap: 5 },
  upSheetHero: { width: 48, height: 48, borderRadius: 12, overflow: "hidden", backgroundColor: "#F3E6DD", alignItems: "center", justifyContent: "center" },
  upSheetHeroImage: { width: "100%", height: "100%" },
  upSheetTitle: { fontSize: 18, fontWeight: "600", letterSpacing: -0.3, color: "#352C28", lineHeight: 24 },
  upSheetHost: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: "#EDE3DC" },
  upSheetAvatar: { width: 30, height: 30, borderRadius: 15 },
  upSheetHostLabel: { fontSize: 10, color: "#9C887B", marginBottom: 3 },
  upSheetHostName: { fontSize: 12, color: "#5C493D", fontWeight: "600" },
  upSheetChips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
  upSheetChip: { flex: 1, minWidth: 84, flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 10, backgroundColor: "#F7F0EB" },
  upSheetChipCopy: { flex: 1, minWidth: 0, gap: 2 },
  upSheetChipValue: { fontSize: 12, lineHeight: 17, fontWeight: "600", color: "#594337" },
  upSheetChipLabel: { fontSize: 10, color: "#A08B7D" },
  upSheetBar: { height: 3, borderRadius: 2, backgroundColor: "#EFE5DD", overflow: "hidden", marginTop: 12 },
  upSheetDescWrap: { marginTop: 14 },
  upSheetSectionTitle: { fontSize: 12, fontWeight: "600", color: "#5C493D", marginBottom: 5 },
  upSheetDesc: { fontSize: 13, lineHeight: 19, color: "#8C786B" },
  upSheetMore: { paddingVertical: 8, fontSize: 12, fontWeight: "600", color: PRIMARY },
  upSheetFooter: { paddingHorizontal: 18, paddingTop: 10, backgroundColor: "#FFFCFA", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#EDE3DC", gap: 8 },
  upSheetReservation: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  upSheetReservationText: { flexShrink: 1, fontSize: 11, color: "#8C786B", textAlign: "center" },
  upSheetBtn: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, backgroundColor: "#A34A38", borderWidth: 1, borderColor: "#B86B53" },
  upSheetBtnGhost: { backgroundColor: "#F7EEE8", borderColor: "#EAD7CB", shadowOpacity: 0, elevation: 0 },
  upSheetBtnFull: { backgroundColor: "#F5F2EF", borderColor: "#E9E3DE", shadowOpacity: 0, elevation: 0 },
  upSheetBtnText: { flexShrink: 1, textAlign: "center", fontSize: 13, lineHeight: 18, fontWeight: "600" },
  upcomingModalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 26,
  },
  sheetHandle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#E2E8F0",
    alignSelf: "center",
    marginBottom: 16,
  },
  upcomingModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  upcomingModalTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  upcomingModalDesc: {
    marginTop: 14,
    fontSize: 14,
    color: "#64748B",
    lineHeight: 22,
  },
  upcomingModalMeta: {
    marginTop: 14,
  },
  upcomingModalMetaLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94A3B8",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  upcomingModalMetaValue: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  reminderPrimaryBtn: {
    marginTop: 20,
    backgroundColor: PRIMARY,
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: "center",
  },
  reminderPrimaryText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
  notifySafe: {
    flex: 1,
    justifyContent: "flex-end",
  },
  notifyCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    maxHeight: "82%",
  },
  notifyHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  notifyTitle: { fontSize: 20, fontWeight: "600", color: "#352C28" },
  notifySubtitle: {
    marginTop: 4,
    fontSize: 12,
    color: "#94A3B8",
    lineHeight: 18,
  },
  notifyCategoryScroll: {
    gap: 10,
    paddingVertical: 8,
  },
  notifyCategoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  notifyCategoryChipActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  notifyCategoryText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
  },
  notifyCategoryTextActive: {
    color: "#fff",
  },
  notifyOptionsWrap: {
    gap: 10,
    paddingTop: 16,
    paddingBottom: 10,
  },
  notifyOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  notifyOptionActive: {
    borderColor: PRIMARY,
    backgroundColor: "#FFF7F4",
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  radioOuterActive: {
    borderColor: PRIMARY,
  },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: PRIMARY,
  },
  notifyOptionText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
  },
  notifyOptionTextActive: {
    color: PRIMARY,
  },
  notifyEmptyText: {
    fontSize: 13,
    color: "#94A3B8",
    textAlign: "center",
    paddingVertical: 18,
   ...EMPTY_DESCRIPTION },
  notifyActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 10,
  },
  notifyClearBtn: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
    backgroundColor: "#fff",
  },
  notifyClearText: {
    color: "#64748B",
    fontWeight: "700",
    fontSize: 14,
  },
  notifyApplyBtn: {
    flex: 1,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
    backgroundColor: PRIMARY,
  },
  notifyApplyBtnDisabled: {
    opacity: 0.7,
  },
  notifyApplyText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 14,
  },
  joinModeOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    justifyContent: "flex-end",
    alignItems: "stretch",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0,
  },
  joinModeCard: {
    width: "100%",
    maxWidth: 560,
    backgroundColor: "#fff",
    borderRadius: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,

    maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  joinModeIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0F1B3D",
    marginBottom: 12,
  },
  joinModeIcon: {
    width: 30,
    height: 30,
  },
  joinModeTitle: {
    color: "#111827",
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  joinModeText: {
    color: "#6B7280",
    textAlign: "center",
    fontSize: 14,
    lineHeight: 21,
  },
  joinModeActions: {
    gap: 10,
    marginTop: 16,
  },
  joinModeSecondaryBtn: {
    minHeight: 48,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9FAFB",
  },
  joinModeSecondaryText: {
    color: "#374151",
    fontSize: 15,
    fontWeight: "700",
  },
  joinModePrimaryBtn: {
    minHeight: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#B75B4F",
  },
  joinModePrimaryText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  joinModeOptions: {
    gap: 10,
    marginTop: 18,
  },
  joinModeOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E9EBEF",
    backgroundColor: "#F8F9FB",
  },
  joinModeOptionPrimary: {
    borderColor: "#E7C4BC",
    backgroundColor: "#FCF3F1",
  },
  joinModeOptionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EDEFF3",
  },
  joinModeOptionIconPrimary: {
    backgroundColor: "#F3DED9",
  },
  joinModeOptionBody: {
    flex: 1,
  },
  joinModeOptionTitle: {
    color: "#1F2430",
    fontSize: 14.5,
    fontWeight: "800",
  },
  joinModeOptionTitlePrimary: {
    color: "#7A3B33",
  },
  joinModeOptionSub: {
    color: "#8B94A6",
    fontSize: 12,
    marginTop: 2,
  },
  joinModeNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderRadius: 14,
    backgroundColor: "#FBF1EE",
  },
  joinModeNoteText: {
    flex: 1,
    flexShrink: 1,
    color: "#8A5B52",
    fontSize: 12.5,
    lineHeight: 18,
  },
});
