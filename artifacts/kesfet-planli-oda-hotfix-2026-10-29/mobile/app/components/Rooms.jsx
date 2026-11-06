import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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

export default function CallRooms() {
  const router = useRouter();
  const { openActiveRoomSession, requestJoinForRoom, pendingJoinRequest } = useRoomSession();
  const { shadowMatch } = useShadowMatch();
  const [refreshing, setRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState(false);
  const [liveRooms, setLiveRooms] = useState([]);
  const [scheduledRooms, setScheduledRooms] = useState([]);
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
      const hasParticipants = (room) => {
        if (isRoomEnded(room)) return false;
        const count = getRoomParticipantCount(room);
        return Number(count) > 0;
      };
      const shouldShowLiveRoom = (room) => {
        if (isRoomEnded(room)) return false;
        return hasParticipants(room);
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

      filteredLiveList = filteredLiveList.filter((room) => Number(getRoomParticipantCount(room)) > 0);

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
      sortRoomsByPriority(scheduledRooms).map((room, index) =>
        normalizeRoom(room, index + liveCards.length)
      ),
    [scheduledRooms, normalizeRoom, liveCards.length, sortRoomsByPriority]
  );

  const canCreateRoom = hasRoomCreatePermission(currentUser);
  const hasVisibleRooms = liveCards.length > 0;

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
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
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

      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.headerLeft}>
            <View style={styles.headerCopy}>
              <Text style={styles.headerTitle}>Grup Sohbetleri</Text>
            </View>
          </View>
          {hasVisibleRooms ? (
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => setNotifyModalVisible(true)}
              style={styles.headerNotifyButton}
            >
              <Ionicons name="notifications-outline" size={18} color={PRIMARY} />
            </TouchableOpacity>
          ) : (
            <View style={styles.headerSpacer} />
          )}
        </View>
      </View>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {!hasVisibleRooms ? (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => setNotifyModalVisible(true)}
            style={styles.notifyIntroCard}
          >
            <View style={styles.notifyIntroIconWrap}>
              <Ionicons name="notifications-outline" size={18} color={PRIMARY} />
            </View>
            <View style={styles.notifyIntroCopy}>
              <Text style={styles.notifyIntroTitle}>Yeni oda açılınca haber verelim mi?</Text>
              <Text style={styles.notifyIntroText}>İlgi alanını seç, yeni oda açılınca bildirimi aç.</Text>
            </View>
            <View style={styles.notifyIntroArrowWrap}>
              <Ionicons name="chevron-forward" size={18} color="#2B3140" />
            </View>
          </TouchableOpacity>
        ) : null}

        <View style={styles.roomsContentInset}>
        {isLoading && !liveCards.length && !upcomingCards.length ? (
          <View style={styles.loadingWrap}>
            <Text style={styles.loadingText}>Odalar hazırlanıyor...</Text>
          </View>
        ) : null}

        {liveCards.map((room) => {
          const isExpanded = expandedRoomId === String(room.room_id);
          const roomIdKey = String(room.room_id);
          const isOwnRoom =
            String(currentUser?.id || "") ===
            String(room?.user_id || room?.user?.id || room?.owner_id || room?.host_id || "");
          const fillRatio =
            room.capacity === Infinity ? 0.32 : Math.min(1, room.listenerCount / Math.max(room.capacity, 1));
          const fillColor = fillRatio > 0.8 ? "#EF4444" : fillRatio > 0.5 ? "#F59E0B" : "#22C55E";
          const previewTokens = room.previewTokens?.length ? room.previewTokens : [];
          const joinPending =
            !isOwnRoom &&
            pendingJoinRequest?.status === "pending" &&
            String(pendingJoinRequest?.roomId || "") === roomIdKey;

          const stackTokens = (previewTokens.length ? previewTokens : [room.initials]).slice(0, 4);
          const stackColors = ["#8b5cf6", "#f59e0b", "#06b6d4", "#22c55e", "#ec4899"];

          return (
            <TouchableOpacity
              key={roomIdKey}
              activeOpacity={0.9}
              onPress={() => setExpandedRoomId(isExpanded ? null : roomIdKey)}
              style={styles.roomCard}
            >
              {/* Renkli üst alan */}
              <View style={[styles.roomHero130, { backgroundColor: `${room.color}15` }]}>
                {isRoomCoverPreset(room.coverUrl) ? (
                  <RoomCoverArt
                    presetKey={room.coverUrl}
                    style={styles.roomHero130Cover}
                  />
                ) : room.coverUrl ? (
                  <Image source={{ uri: room.coverUrl }} style={styles.roomHero130Cover} />
                ) : (
                  <>
                    <View
                      style={[
                        styles.roomHeroBlobTR,
                        { backgroundColor: `${room.color}15` },
                      ]}
                    />
                    <View
                      style={[
                        styles.roomHeroBlobBL,
                        { backgroundColor: `${room.color}10` },
                      ]}
                    />
                    <View style={styles.roomHeroIconBox}>
                      <MaterialIcons name={room.icon} size={26} color={room.color} />
                    </View>
                  </>
                )}

                {/* Avatarlar - sol alt, kenardan taşan */}
                <View style={styles.roomHeroAvatars}>
                  {stackTokens.map((token, index) => {
                    const isAnon = !token || token === "?";
                    const c = stackColors[index % stackColors.length];
                    return (
                      <View
                        key={`${roomIdKey}-p-${index}`}
                        style={[
                          styles.roomHeroAvatar,
                          {
                            marginLeft: index === 0 ? 0 : -8,
                            backgroundColor: isAnon ? "#94a3b820" : `${c}20`,
                          },
                        ]}
                      >
                        {isAnon ? (
                          <Ionicons name="eye-off" size={11} color="#94a3b8" />
                        ) : (
                          <Text style={[styles.roomHeroAvatarText, { color: c }]}>{token}</Text>
                        )}
                      </View>
                    );
                  })}
                  {room.previewOverflow ? (
                    <View style={[styles.roomHeroAvatar, styles.roomHeroAvatarMore]}>
                      <Text style={styles.roomHeroAvatarMoreText}>+{room.previewOverflow}</Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {/* Alt içerik */}
              <View style={styles.roomBody}>
                <View style={styles.roomBodyTitleRow}>
                  <Text style={styles.roomBodyTitle} numberOfLines={1}>
                    {room.room_title}
                  </Text>
                  <MaterialIcons
                    name={isExpanded ? "keyboard-arrow-up" : "keyboard-arrow-down"}
                    size={22}
                    color="#94a3b8"
                  />
                </View>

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

                {isExpanded ? (
                  <View style={styles.roomDetail}>
                    <Text style={styles.roomDetailDesc}>{room.description}</Text>
                    <View style={styles.roomDetailHostRow}>
                      <View
                        style={[
                          styles.roomDetailHostAvatar,
                          { backgroundColor: `${room.color}20` },
                        ]}
                      >
                        <Text style={[styles.roomDetailHostInitials, { color: room.color }]}>
                          {room.initials}
                        </Text>
                      </View>
                      <Text style={styles.roomDetailHostName} numberOfLines={1}>
                        {room.creator_name}
                      </Text>
                      {room.tags.slice(0, 2).map((tag) => (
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

                    <TouchableOpacity
                      activeOpacity={0.85}
                      disabled={joinPending || joiningRoomId === roomIdKey}
                      onPress={() => joinRoomDirectly(room)}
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
                ) : null}
              </View>
            </TouchableOpacity>
          );
        })}

        {!isLoading && !liveCards.length ? (
          <View style={styles.emptyStateCard}>
            <LinearGradient
              colors={["#FBEFE7", "#FFFFFF"]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.emptyStateGradient}
            >
              <View style={styles.emptyStateIcon}>
                <View style={styles.emptyStatePulse} />
                <Image
                  source={require("../../assets/images/icon-grup.png")}
                  style={styles.emptyStateIconImage}
                  resizeMode="contain"
                />
              </View>
              <Text style={styles.emptyStateTitle}>
                {roomsError ? "Odalar yüklenemedi" : "Şu an açık oda yok"}
              </Text>
              <Text style={styles.emptyStateText}>
                {roomsError
                  ? "İnternet bağlantını kontrol edip aşağı çekerek yenile."
                  : canCreateRoom
                    ? "Sesli sohbet odaları canlı olduğunda burada belirir. İlk odayı sen açabilir ya da aşağı çekip yenileyebilirsin."
                    : "Sesli sohbet odaları canlı olduğunda burada belirir. Aşağı çekip yenileyebilirsin."}
              </Text>
              <View style={styles.emptyStateHint}>
                <Ionicons name="arrow-down" size={13} color={PRIMARY} />
                <Text style={styles.emptyStateHintText}>Yenilemek için aşağı çek</Text>
              </View>
            </LinearGradient>
          </View>
        ) : null}

        {upcomingCards.length ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeaderText}>Yaklaşan Odalar</Text>
            </View>
            {upcomingCards.map((room) => {
            const resInfo = getReservationInfo(room);
            const dateParts = getUpcomingDateParts(room?.scheduled_at);
            const reminderEnabled = resInfo.reserved || reminderRooms.includes(String(room.room_id));
            const isOwnPlannedRoom =
              String(currentUser?.id || "") ===
              String(room?.user_id || room?.user?.id || "");
            return (
              <TouchableOpacity
                key={`upcoming-${room.room_id}`}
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
                <View style={[styles.upDateBlock, { backgroundColor: room.color }]}>
                  <Text style={styles.upDateDay}>{dateParts.day}</Text>
                  <Text style={styles.upDateMonth}>{dateParts.month}</Text>
                  <View style={styles.upDateDivider} />
                  <Text style={styles.upDateTime}>{dateParts.time}</Text>
                </View>

                <View style={[styles.upCardBody, isOwnPlannedRoom && { paddingRight: 72 }]}>
                  <Text style={styles.upCardTitle} numberOfLines={2}>
                    {room.room_title}
                  </Text>
                  <View style={styles.upCardHostRow}>
                    {room.avatarUrl ? (
                      <Image source={{ uri: room.avatarUrl }} style={styles.upCardAvatar} />
                    ) : (
                      <View style={[styles.upCardAvatar, styles.upCardAvatarFallback, { backgroundColor: `${room.color}22` }]}>
                        <Text style={[styles.upCardAvatarInitials, { color: room.color }]}>
                          {room.initials}
                        </Text>
                      </View>
                    )}
                    <Text style={styles.upCardHost} numberOfLines={1}>
                      {room.creator_name}
                    </Text>
                    {room.categoryTitle ? (
                      <Text style={[styles.upCardTag, { color: room.color, backgroundColor: `${room.color}14` }]} numberOfLines={1}>
                        {room.categoryTitle}
                      </Text>
                    ) : null}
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
                              ? "checkmark-circle"
                              : resInfo.full
                                ? "lock-closed-outline"
                                : "bookmark-outline"
                          }
                          size={14}
                          color={reminderEnabled ? PRIMARY : resInfo.full ? "#94A3B8" : "#fff"}
                        />
                        <Text
                          style={[
                            styles.upBtnText,
                            { color: reminderEnabled ? PRIMARY : resInfo.full ? "#94A3B8" : "#fff" },
                          ]}
                        >
                          {reminderEnabled ? "Yerin Ayrıldı" : resInfo.full ? "Dolu" : "Yer Ayırt"}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
                {isOwnPlannedRoom ? (
                  <View style={styles.upDetailWrap} pointerEvents="none">
                    <View style={[styles.upBtn, styles.upBtnGhost]}>
                      <Text style={[styles.upBtnText, { color: PRIMARY }]}>Detay</Text>
                    </View>
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
          </>
        ) : null}
        </View>
      </ScrollView>

      {canCreateRoom ? (
        <>
          <TouchableOpacity
            style={styles.fabSecondary}
            onPress={() => router.push("/rooms/planned")}
          >
            <Ionicons name="calendar-outline" size={22} color={PRIMARY} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.fab} onPress={() => router.push("/rooms/create")}>
            <Ionicons name="add" size={24} color="#fff" />
          </TouchableOpacity>
        </>
      ) : null}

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
              <View style={styles.upSheet}>
                <View style={[styles.upSheetHero, { backgroundColor: `${room.color}1F` }]}>
                  {isRoomCoverPreset(room.coverUrl) ? (
                    <RoomCoverArt presetKey={room.coverUrl} style={styles.upSheetHeroImage} />
                  ) : room.coverUrl ? (
                    <Image source={{ uri: room.coverUrl }} style={styles.upSheetHeroImage} />
                  ) : (
                    <Ionicons name="calendar" size={46} color={`${room.color}66`} />
                  )}
                  <TouchableOpacity onPress={closeSheet} style={styles.upSheetClose} hitSlop={8}>
                    <Ionicons name="close" size={18} color="#1E293B" />
                  </TouchableOpacity>
                  {room.categoryTitle ? (
                    <Text style={[styles.upSheetCategory, { color: room.color }]} numberOfLines={1}>
                      {room.categoryTitle}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.upSheetBody}>
                  <Text style={styles.upSheetTitle}>{room.room_title}</Text>

                  <View style={styles.upSheetHost}>
                    {room.avatarUrl ? (
                      <Image source={{ uri: room.avatarUrl }} style={styles.upSheetAvatar} />
                    ) : (
                      <View style={[styles.upSheetAvatar, styles.upCardAvatarFallback, { backgroundColor: `${room.color}22` }]}>
                        <Text style={[styles.upSheetAvatarInitials, { color: room.color }]}>{room.initials}</Text>
                      </View>
                    )}
                    <View>
                      <Text style={styles.upSheetHostLabel}>Moderatör</Text>
                      <Text style={styles.upSheetHostName}>{room.creator_name}</Text>
                    </View>
                  </View>

                  <View style={styles.upSheetChips}>
                    <View style={styles.upSheetChip}>
                      <Ionicons name="calendar-outline" size={16} color={room.color} />
                      <Text style={styles.upSheetChipValue}>
                        {parts.day} {parts.month}
                      </Text>
                      <Text style={styles.upSheetChipLabel}>Tarih</Text>
                    </View>
                    <View style={styles.upSheetChip}>
                      <Ionicons name="time-outline" size={16} color={room.color} />
                      <Text style={styles.upSheetChipValue}>{parts.time}</Text>
                      <Text style={styles.upSheetChipLabel}>Saat</Text>
                    </View>
                    {info.cap > 0 ? (
                      <View style={styles.upSheetChip}>
                        <Ionicons name="people-outline" size={16} color={info.full ? "#EF4444" : room.color} />
                        <Text style={styles.upSheetChipValue}>
                          {info.count}/{info.cap}
                        </Text>
                        <Text style={styles.upSheetChipLabel}>Kontenjan</Text>
                      </View>
                    ) : null}
                  </View>

                  {info.cap > 0 ? (
                    <View style={styles.upSheetBar}>
                      <View
                        style={[
                          styles.upSeatFill,
                          { width: `${percent}%`, backgroundColor: info.full ? "#EF4444" : room.color },
                        ]}
                      />
                    </View>
                  ) : null}

                  {desc ? (
                    <View style={styles.upSheetDescWrap}>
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

                  <TouchableOpacity
                    activeOpacity={0.88}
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
                      name={info.reserved ? "close-circle-outline" : info.full ? "lock-closed-outline" : "bookmark-outline"}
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
        animationType="fade"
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

      <Modal visible={notifyModalVisible} transparent animationType="fade" onRequestClose={() => setNotifyModalVisible(false)}>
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
  headerNotifyButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF5EF",
    borderWidth: 1,
    borderColor: "#F8DFD2",
  },
  content: {
    gap: 10,
    backgroundColor: "#FFFFFF",
  },
  roomsContentInset: {
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 10,
  },
  notifyIntroCard: {
    minHeight: 78,
    backgroundColor: PRIMARY,
    shadowColor: PRIMARY,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 7,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  notifyIntroIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  notifyIntroCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 6,
  },
  notifyIntroTitle: {
    fontSize: 13,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  notifyIntroText: {
    marginTop: 2,
    fontSize: 10,
    lineHeight: 14,
    color: "rgba(255,255,255,0.74)",
  },
  notifyIntroMeta: {
    alignItems: "flex-end",
    justifyContent: "center",
    gap: 0,
    marginRight: 0,
    maxWidth: 62,
    flexShrink: 1,
  },
  notifyIntroMetaText: {
    fontSize: 9,
    fontWeight: "800",
    color: "rgba(255,255,255,0.82)",
    textAlign: "right",
    maxWidth: 62,
  },
  notifyIntroArrowWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.88)",
    alignItems: "center",
    justifyContent: "center",
  },
  loadingWrap: {
    paddingVertical: 36,
    alignItems: "center",
  },
  loadingText: {
    color: "#94A3B8",
    fontWeight: "700",
  },
  emptyStateCard: {
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#F0E4DB",
    marginBottom: 2,
    shadowColor: "#A34A38",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  emptyStateGradient: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 30,
  },
  emptyStateIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    shadowColor: "#A34A38",
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  emptyStatePulse: {
    position: "absolute",
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 6,
    borderColor: "#F5DFD3",
  },
  emptyStateIconImage: {
    width: 36,
    height: 36,
    tintColor: PRIMARY,
  },
  emptyStateTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#3A2A22",
  },
  emptyStateText: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    color: "#8A7A70",
    textAlign: "center",
  },
  emptyStateHint: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "#F0E4DB",
  },
  emptyStateHintText: {
    fontSize: 12,
    fontWeight: "700",
    color: PRIMARY,
  },
  roomCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  roomHero130: {
    height: 130,
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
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
  roomHeroIconBox: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  roomHeroAvatars: {
    position: "absolute",
    bottom: -14,
    left: 16,
    flexDirection: "row",
  },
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
  roomBody: {
    padding: 16,
    paddingTop: 22,
  },
  roomBodyTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  roomBodyTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1e293b",
    flex: 1,
  },
  roomFillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  roomFillTrack: {
    width: 60,
    height: 4,
    backgroundColor: "#f1f5f9",
    borderRadius: 99,
    overflow: "hidden",
  },
  roomFillBar: {
    height: 4,
    borderRadius: 99,
  },
  roomFillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94a3b8",
  },
  roomDetail: {
    marginTop: 14,
  },
  roomDetailDesc: {
    fontSize: 13,
    fontWeight: "500",
    color: "#94a3b8",
    lineHeight: 19,
    marginBottom: 12,
  },
  roomDetailHostRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 12,
    flexWrap: "wrap",
  },
  roomDetailHostAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  roomDetailHostInitials: {
    fontSize: 9,
    fontWeight: "800",
  },
  roomDetailHostName: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748b",
  },
  roomDetailTag: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  roomDetailTagText: {
    fontSize: 10,
    fontWeight: "700",
  },
  roomJoinBtn: {
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    backgroundColor: PRIMARY,
  },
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
  roomJoinBtnText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#fff",
  },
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
  sectionHeader: {
    marginTop: 8,
    marginBottom: 2,
  },
  sectionHeaderText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1F2937",
  },
  upCard: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 8,
    gap: 10,
    borderWidth: 1,
    borderColor: "#EEF1F4",
    marginBottom: 8,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  upDateBlock: {
    width: 54,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
  },
  upDateDay: { fontSize: 20, fontWeight: "800", color: "#fff", lineHeight: 22 },
  upDateMonth: { fontSize: 10, fontWeight: "800", color: "rgba(255,255,255,0.85)", letterSpacing: 1 },
  upDateDivider: { width: 18, height: 1, backgroundColor: "rgba(255,255,255,0.4)", marginVertical: 5 },
  upDateTime: { fontSize: 12, fontWeight: "800", color: "#fff" },
  upCardBody: { flex: 1, paddingVertical: 2 },
  upCardTitle: { fontSize: 14, fontWeight: "800", color: "#1E293B", lineHeight: 18 },
  upCardHostRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 9 },
  upCardAvatar: { width: 20, height: 20, borderRadius: 10 },
  upCardAvatarFallback: { alignItems: "center", justifyContent: "center" },
  upCardAvatarInitials: { fontSize: 8, fontWeight: "800" },
  upCardHost: { flexShrink: 1, fontSize: 11, fontWeight: "500", color: "#64748B" },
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
  upBottomRow: { flexDirection: "row", alignItems: "flex-end", gap: 12, marginTop: 8 },
  upSeatWrap: { flex: 1, gap: 5 },
  upSeatTrack: { height: 6, borderRadius: 3, backgroundColor: "#EEF1F4", overflow: "hidden" },
  upSeatFill: { height: "100%", borderRadius: 3 },
  upSeatText: { fontSize: 12, fontWeight: "700", color: "#64748B" },
  upCardFooter: { flexDirection: "row", justifyContent: "flex-end", marginTop: 10 },
  upBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
  },
  upDetailWrap: { position: "absolute", right: 10, top: 0, bottom: 0, justifyContent: "center" },
  upBtnPrimary: { backgroundColor: PRIMARY },
  upBtnGhost: { backgroundColor: "#FBEFEC", borderWidth: 1, borderColor: "#F3D5CE" },
  upBtnFull: { backgroundColor: "#F1F5F9" },
  upBtnText: { fontSize: 11, fontWeight: "800" },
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
  },
  emptyUpcomingTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E293B",
  },
  emptyUpcomingText: {
    marginTop: 8,
    textAlign: "center",
    fontSize: 12,
    lineHeight: 18,
    color: "#94A3B8",
  },
  fabSecondary: {
    position: "absolute",
    right: 25,
    bottom: 165,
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
    bottom: 95,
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
  upSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  upSheetHero: { height: 130, alignItems: "center", justifyContent: "center" },
  upSheetHeroImage: { width: "100%", height: "100%" },
  upSheetClose: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.95)",
    alignItems: "center",
    justifyContent: "center",
  },
  upSheetCategory: {
    position: "absolute",
    top: 14,
    left: 14,
    maxWidth: "60%",
    fontSize: 11,
    fontWeight: "800",
    backgroundColor: "rgba(255,255,255,0.95)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    overflow: "hidden",
  },
  upSheetBody: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 28 },
  upSheetTitle: { fontSize: 20, fontWeight: "800", color: "#1E293B", lineHeight: 26 },
  upSheetHost: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  upSheetAvatar: { width: 36, height: 36, borderRadius: 18 },
  upSheetAvatarInitials: { fontSize: 13, fontWeight: "800" },
  upSheetHostLabel: { fontSize: 11, color: "#94A3B8", fontWeight: "600" },
  upSheetHostName: { fontSize: 14, color: "#1E293B", fontWeight: "700" },
  upSheetChips: { flexDirection: "row", gap: 10, marginTop: 16 },
  upSheetChip: {
    flex: 1,
    alignItems: "center",
    gap: 3,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#EEF1F4",
  },
  upSheetChipValue: { fontSize: 15, fontWeight: "800", color: "#1E293B" },
  upSheetChipLabel: { fontSize: 11, fontWeight: "600", color: "#94A3B8" },
  upSheetBar: { height: 6, borderRadius: 3, backgroundColor: "#EEF1F4", overflow: "hidden", marginTop: 12 },
  upSheetDescWrap: { marginTop: 16 },
  upSheetDesc: { fontSize: 14, lineHeight: 21, color: "#475569" },
  upSheetMore: { marginTop: 6, fontSize: 13, fontWeight: "700", color: PRIMARY },
  upSheetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 20,
    paddingVertical: 15,
    borderRadius: 16,
    backgroundColor: PRIMARY,
  },
  upSheetBtnGhost: { backgroundColor: "#FBEFEC", borderWidth: 1, borderColor: "#F3D5CE" },
  upSheetBtnFull: { backgroundColor: "#F1F5F9" },
  upSheetBtnText: { fontSize: 15, fontWeight: "800" },
  upcomingModalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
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
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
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
  notifyTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1E293B",
  },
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
  notifyCategoryChipActive: {
    backgroundColor: "#000000",
    borderColor: "#000000",
  },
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
  },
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
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  joinModeCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: "#fff",
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 20,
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
