import { messageSenderIdentity, messageUserAvatar } from "../lib/messageAvatar";
import { replyFields } from "../lib/messageReply";
import { resolveMediaUrl } from "../lib/mediaUrl";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getAccountRevision, isCurrentAccountRevision, readActiveAccount } from "./accountSessions";
import { API_CONFIG } from "../config/api";
import apiClient from "../lib/apiClient";
import { queryClient } from "../lib/queryClient";
import { notificationsQueryOptions, profileQueryOptions } from "./queryOptions";

const LOCAL_CONVERSATIONS_KEY = "dm_local_conversations";
const CONVERSATIONS_CACHE_TTL_MS = 2000;
const REQUESTS_CACHE_TTL_MS = 2000;

const conversationsCache = new Map();
const requestsCache = new Map();

const conversationListEndpoints = [
  "/messages/conversations",
  "/messages",
  "/messages/inbox",
  "/messages/threads",
  "/dm/conversations",
  "/conversations",
  "/chats",
];

const createConversationEndpoints = [
  "/messages/conversations",
  "/messages/start",
  "/messages",
  "/dm/conversations",
  "/conversations",
  "/chats",
];

const requestListEndpoints = [
  "/messages/requests",
  "/messages/inbox/requests",
  "/conversations/requests",
  "/dm/requests",
];

const conversationDeleteEndpoints = (conversationId) => [
  `/messages/conversations/${conversationId}`,
  `/conversations/${conversationId}`,
  `/dm/conversations/${conversationId}`,
  `/messages/${conversationId}`,
];

const normalizeList = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  const candidates = [
    "items",
    "data",
    "results",
    "conversations",
    "threads",
    "chats",
    "requests",
    "messages",
  ];
  for (const key of candidates) {
    if (Array.isArray(raw?.[key])) return raw[key];
  }
  return [];
};

export const toAbsoluteMedia = resolveMediaUrl;

const normalizeUser = (userLike) => {
  if (!userLike) return null;
  return {
    id: String(userLike.id || userLike.user_id || userLike.target_user_id || ""),
    name: userLike.name || userLike.full_name || "Kullanıcı",
    username: userLike.username || null,
    role: userLike.role || "user",
    avatar_url: messageUserAvatar(userLike),
    is_online: Boolean(userLike.is_online),
    last_seen_at: userLike.last_seen_at || null,
  };
};

const normalizeConversation = (item, meId) => {
  const selfId = String(meId || "");
  const participants = Array.isArray(item?.participants)
    ? item.participants.map(normalizeUser).filter(Boolean)
    : [];

  const directTarget = normalizeUser(
    item?.target_user ||
      item?.peer ||
      item?.user ||
      item?.participant ||
      item?.recipient ||
      item?.other_user ||
      item?.with_user ||
      item?.counterpart
  );

  const filteredParticipants = participants.filter((p) => String(p?.id || "") !== selfId);
  const directTargetIsSelf = directTarget && String(directTarget?.id || "") === selfId;
  const otherParticipant =
    filteredParticipants[0] || (directTargetIsSelf ? null : directTarget) || null;

  if (!otherParticipant?.id || String(otherParticipant.id) === selfId) {
    return null;
  }

  const latestMessageObj = item?.last_message || item?.latest_message || item?.message || null;
  return {
    id: String(item?.id || item?.conversation_id || item?.thread_id || item?.chat_id || ""),
    participant: otherParticipant,
    isGroup: Boolean(item?.is_group),
    memberCount: Number(item?.member_count || 0),
    lastMessage:
      latestMessageObj?.message ||
      latestMessageObj?.text ||
      latestMessageObj?.body ||
      item?.last_message_text ||
      item?.last_message ||
      item?.latest_message ||
      item?.message ||
      "",
    lastMessageAt:
      latestMessageObj?.created_at ||
      latestMessageObj?.timestamp ||
      item?.last_message_at ||
      item?.updated_at ||
      item?.created_at ||
      null,
    unreadCount: Number(item?.unread_count || item?.unread || 0),
    isOnline: Boolean(item?.is_online || otherParticipant?.is_online),
    lastSeenAt: otherParticipant?.last_seen_at || item?.last_seen_at || null,
  };
};

const normalizeMessage = (msg, fallbackMeId) => {
  const sender = messageSenderIdentity(msg);
  const senderId = sender.senderId;
  const replyTo = msg?.reply_to && typeof msg.reply_to === "object" ? msg.reply_to : null;
  return {
    id: String(msg?.id || msg?.message_id || `${Date.now()}-${Math.random()}`),
    text: String(msg?.message || msg?.text || msg?.body || ""),
    ...sender,
    mine: senderId && String(senderId) === String(fallbackMeId),
    createdAt: msg?.created_at || msg?.timestamp || msg?.createdAt || new Date().toISOString(),
    attachmentType: msg?.attachment_type || null,
    attachmentUrl: toAbsoluteMedia(msg?.attachment_url || msg?.attachment_path) || null,
    attachmentName: msg?.attachment_name || null,
    isDeleted: Boolean(msg?.is_deleted),
    replyToId: msg?.reply_to_id ? String(msg.reply_to_id) : replyTo?.id ? String(replyTo.id) : null,
    ...(replyTo ? replyFields({ ...replyTo, attachment_url: toAbsoluteMedia(replyTo.attachment_url) }, fallbackMeId) : {}),
  };
};

function localConversationOwner(conversation) {
  return String(conversation.id || "").split("-").slice(1)
    .find(id => id && id !== String(conversation.participant?.id || ""));
}

const localConversationKey = userId => `${LOCAL_CONVERSATIONS_KEY}_${userId}`;
const localMessageKey = (userId, conversationId) => `dm_local_messages_${userId}_${conversationId}`;

const readLocalConversations = async (userId) => {
  if (!userId) return [];
  try {
    const raw = await AsyncStorage.getItem(localConversationKey(userId));
    if (raw !== null) {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    }
    const legacy = JSON.parse(await AsyncStorage.getItem(LOCAL_CONVERSATIONS_KEY) || "[]");
    return legacy.filter(item => localConversationOwner(item) === String(userId));
  } catch {
    return [];
  }
};

const writeLocalConversations = async (userId, list) => {
  if (!userId) return;
  await AsyncStorage.setItem(localConversationKey(userId), JSON.stringify(list)).catch(() => {});
};

const readLocalMessages = async (userId, conversationId) => {
  if (!userId) return [];
  try {
    const raw = await AsyncStorage.getItem(localMessageKey(userId, conversationId));
    if (raw !== null) {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    }
    const legacy = JSON.parse(await AsyncStorage.getItem(`dm_local_messages_${conversationId}`) || "[]");
    return legacy.filter(item => String(item.senderId) === String(userId));
  } catch {
    return [];
  }
};

const writeLocalMessages = async (userId, conversationId, list) => {
  if (!userId) return;
  await AsyncStorage.setItem(localMessageKey(userId, conversationId), JSON.stringify(list)).catch(() => {});
};

const attemptGet = async (endpoints) => {
  const revision = getAccountRevision();
  for (const endpoint of endpoints) {
    if (!isCurrentAccountRevision(revision)) throw new Error("Aktif hesap değişti");
    try {
      const { data } = await apiClient.get(endpoint);
      return data;
    } catch {
      // try next endpoint
    }
  }
  if (!isCurrentAccountRevision(revision)) throw new Error("Aktif hesap değişti");
  return null;
};

const attemptPost = async (endpoints, payload) => {
  const revision = getAccountRevision();
  for (const endpoint of endpoints) {
    if (!isCurrentAccountRevision(revision)) throw new Error("Aktif hesap değişti");
    try {
      const { data } = await apiClient.post(endpoint, payload);
      return data;
    } catch {
      // try next endpoint
    }
  }
  if (!isCurrentAccountRevision(revision)) throw new Error("Aktif hesap değişti");
  return null;
};

const attemptDelete = async (endpoints) => {
  const revision = getAccountRevision();
  for (const endpoint of endpoints) {
    if (!isCurrentAccountRevision(revision)) throw new Error("Aktif hesap değişti");
    try {
      await apiClient.delete(endpoint);
      return true;
    } catch {
      // try next endpoint
    }
  }
  if (!isCurrentAccountRevision(revision)) throw new Error("Aktif hesap değişti");
  return false;
};

const mergeById = (list = []) => {
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const key = String(item?.id || "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
};

// Ayni kisiyle birden fazla kayit (bildirimden uretilen sahte kayit, bos kopya
// konusma vb.) tek satira indirilir: mesaji olan ve en yeni olan korunur.
const dedupeByParticipant = (list = []) => {
  const groups = new Map();
  const order = [];
  for (const item of list) {
    const pid = String(item?.participant?.id || "");
    if (!pid) {
      order.push({ solo: item });
      continue;
    }
    if (!groups.has(pid)) {
      groups.set(pid, []);
      order.push({ pid });
    }
    groups.get(pid).push(item);
  }
  const time = (x) => (x?.lastMessageAt ? new Date(x.lastMessageAt).getTime() || 0 : 0);
  return order.map((entry) => {
    if (entry.solo) return entry.solo;
    const items = groups.get(entry.pid);
    if (items.length === 1) return items[0];
    const best = [...items].sort((a, b) => {
      const aHas = String(a?.lastMessage || "").trim() ? 1 : 0;
      const bHas = String(b?.lastMessage || "").trim() ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      return time(b) - time(a);
    })[0];
    const unread = items.reduce((sum, x) => sum + Number(x?.unreadCount || 0), 0);
    return { ...best, unreadCount: unread };
  });
};

const isPseudoConversation = (item) => String(item?.id || "").startsWith("notif-");

const notificationTypeLooksMessage = (rawType) => {
  const type = String(rawType || "").toLowerCase();
  if (!type) return false;
  if (type.includes("room_")) return false;
  return (
    type.includes("message") ||
    type.includes("dm") ||
    type.includes("direct") ||
    type.includes("chat")
  );
};

const notificationToConversation = (item, myUserId) => {
  const data = item?.data || {};
  const actor = normalizeUser({
    id: data?.actor_id || data?.sender_id || data?.from_user_id || data?.user_id || "",
    name: data?.actor_name || data?.sender_name || data?.from_user_name || item?.title || "Kullanıcı",
    username: data?.actor_username || data?.sender_username || data?.from_username || null,
    avatar_url: data?.actor_avatar_url || data?.actor_profile_image || data?.sender_avatar_url || "",
    role: data?.actor_role || data?.sender_role || "user",
  });

  if (!actor?.id || String(actor.id) === String(myUserId || "")) return null;

  const notificationType = String(data?.type || "").toLowerCase();
  const isRequest =
    notificationType.includes("request") ||
    Boolean(data?.is_request) ||
    Boolean(data?.message_request);

  return {
    id: String(
      data?.conversation_id ||
        data?.thread_id ||
        data?.chat_id ||
        `notif-${String(actor.id)}`
    ),
    participant: actor,
    lastMessage: String(data?.message || data?.text || item?.body || ""),
    lastMessageAt: item?.created_at || new Date().toISOString(),
    unreadCount: item?.is_read ? 0 : 1,
    isOnline: false,
    isRequest,
  };
};

const fetchMessageConversationsFromNotifications = async (myUserId) => {
  try {
    const data = await queryClient.fetchQuery(notificationsQueryOptions(undefined));
    const list = normalizeList(data);
    return list
      .filter((item) => notificationTypeLooksMessage(item?.data?.type))
      .map((item) => notificationToConversation(item, myUserId))
      .filter(Boolean);
  } catch {
    return [];
  }
};

export const fetchCurrentUser = async () =>
  normalizeUser(await queryClient.fetchQuery(profileQueryOptions()));

export const fetchFollowingUsers = async (myUserId) => {
  if (!myUserId) return [];
  try {
    const { data } = await apiClient.get(`/users/${myUserId}/following`);
    return (Array.isArray(data) ? data : []).map(normalizeUser).filter((u) => u?.id);
  } catch {
    return [];
  }
};

export const fetchConversations = async (myUserId) => {
  const key = String(myUserId || "anon");
  const now = Date.now();
  const cached = conversationsCache.get(key);
  if (cached?.data && now - cached.at < CONVERSATIONS_CACHE_TTL_MS) {
    return cached.data;
  }
  if (cached?.promise) {
    return cached.promise;
  }

  const promise = (async () => {
    const remoteData = await attemptGet(conversationListEndpoints);
    const remoteList = normalizeList(remoteData);

    const normalizedRemote = remoteList
      .map((item) => normalizeConversation(item, myUserId))
      .filter((c) => c?.id && c?.participant?.id);

    const remoteOk = remoteData !== null && remoteData !== undefined;
    // Bildirim sorgusu yalnizca sunucu listesi gelmediyse gerekli (yedek kaynak)
    const fromNotifications = remoteOk ? [] : await fetchMessageConversationsFromNotifications(myUserId);
    // Sunucu listesi geldiyse o esastir; bildirimden uretilen sahte kayitlar
    // ("notif-...") ayni kisiyi ikinci kez gosterip bos sohbet actigi icin atilir.
    const notificationConversations = remoteOk
      ? []
      : fromNotifications.filter((x) => !x?.isRequest && !isPseudoConversation(x));

    const localList = await readLocalConversations(myUserId);
    const remotePeople = new Set(normalizedRemote.map((c) => String(c?.participant?.id || "")));
    const merged = dedupeByParticipant(
      mergeById([
        ...normalizedRemote,
        ...notificationConversations,
        ...localList.filter((c) => !remotePeople.has(String(c?.participant?.id || ""))),
      ])
    );

    if (!remoteOk && merged.length === 0) {
      throw new Error("Konusmalar yuklenemedi");
    }

    merged.sort((a, b) => {
      const tA = a?.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const tB = b?.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      return tB - tA;
    });

    conversationsCache.set(key, { at: Date.now(), data: merged, promise: null });
    return merged;
  })();

  conversationsCache.set(key, { at: cached?.at || 0, data: cached?.data || null, promise });
  try {
    return await promise;
  } finally {
    const latest = conversationsCache.get(key);
    if (latest?.promise) {
      conversationsCache.set(key, { at: latest.at || 0, data: latest.data || null, promise: null });
    }
  }
};

// Mesaj rozeti icin hafif uc (tek sorgu). Eski sunucuda yoksa (404) oturum boyunca
// bir daha denenmez; cagiran taraf eski liste yontemine duser.
let unreadSummarySupported = true;
export const fetchUnreadSummary = async () => {
  if (!unreadSummarySupported) return null;
  try {
    const { data } = await apiClient.get("/messages/unread-summary");
    return typeof data?.has_unread === "boolean" ? data.has_unread : null;
  } catch (error) {
    if (error?.response?.status === 404) unreadSummarySupported = false;
    return null;
  }
};

export const fetchConversationRequests = async (myUserId) => {
  const key = String(myUserId || "anon");
  const now = Date.now();
  const cached = requestsCache.get(key);
  if (cached?.data && now - cached.at < REQUESTS_CACHE_TTL_MS) {
    return cached.data;
  }
  if (cached?.promise) {
    return cached.promise;
  }

  const promise = (async () => {
    const remoteData = await attemptGet(requestListEndpoints);
    const remoteList = normalizeList(remoteData);
    const normalizedRemote = remoteList
      .map((item) => ({ ...normalizeConversation(item, myUserId), isRequest: true }))
      .filter((c) => c?.participant?.id);

    const remoteOk = remoteData !== null && remoteData !== undefined;
    const fromNotifications = remoteOk ? [] : await fetchMessageConversationsFromNotifications(myUserId);
    const notificationRequests = remoteOk
      ? []
      : fromNotifications.filter((x) => x?.isRequest && !isPseudoConversation(x));

    const merged = dedupeByParticipant(mergeById([...normalizedRemote, ...notificationRequests]));

    if (!remoteOk && merged.length === 0) {
      throw new Error("Istekler yuklenemedi");
    }
    merged.sort((a, b) => {
      const tA = a?.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const tB = b?.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      return tB - tA;
    });

    requestsCache.set(key, { at: Date.now(), data: merged, promise: null });
    return merged;
  })();

  requestsCache.set(key, { at: cached?.at || 0, data: cached?.data || null, promise });
  try {
    return await promise;
  } finally {
    const latest = requestsCache.get(key);
    if (latest?.promise) {
      requestsCache.set(key, { at: latest.at || 0, data: latest.data || null, promise: null });
    }
  }
};

export const openOrCreateConversation = async ({ myUserId, targetUser }) => {
  if (!targetUser?.id) throw new Error("Hedef kullanıcı bulunamadı");

  const existing = (await fetchConversations(myUserId)).find(
    (c) => String(c?.participant?.id) === String(targetUser.id)
  );
  if (existing?.id) return existing;

  const created = await attemptPost(createConversationEndpoints, {
    user_id: targetUser.id,
    target_user_id: targetUser.id,
    participant_id: targetUser.id,
  });

  const normalized = normalizeConversation(created || {}, myUserId);
  if (normalized?.id && normalized?.participant?.id) {
    return normalized;
  }

  const fallbackId = `local-${[String(myUserId || ""), String(targetUser.id)].sort().join("-")}`;
  const localConversation = {
    id: fallbackId,
    participant: normalizeUser(targetUser),
    lastMessage: "",
    lastMessageAt: new Date().toISOString(),
    unreadCount: 0,
    isOnline: false,
  };

  const localList = await readLocalConversations(myUserId);
  if (!localList.some((x) => String(x.id) === fallbackId)) {
    await writeLocalConversations(myUserId, [localConversation, ...localList]);
  }

  return localConversation;
};

// Sayfali mesaj yukleme: {items, hasMore, nextBeforeId, peerLastReadAt, myLastReadAt}
export const isConversationMuted = (value) => value === true || value === 1 || value === "1";

export const fetchMessagesPage = async ({ conversationId, myUserId, beforeId }) => {
  const empty = { items: [], hasMore: false, nextBeforeId: null, peerLastReadAt: null, myLastReadAt: null };
  if (!conversationId) return empty;

  if (String(conversationId).startsWith("local-")) {
    return { ...empty, items: await readLocalMessages(myUserId, conversationId) };
  }

  const { data } = await apiClient.get(`/messages/conversations/${conversationId}/messages`, {
    params: beforeId ? { before_id: beforeId } : undefined,
  });
  const list = normalizeList(data);
  return {
    items: list.map((m) => normalizeMessage(m, myUserId)),
    isGroup: Boolean(data?.is_group),
    isMuted: isConversationMuted(data?.is_muted),
    groupName: data?.name || "",
    groupAvatar: data?.avatar_url || null,
    hasMore: Boolean(data?.has_more),
    nextBeforeId: data?.next_before_id ? String(data.next_before_id) : null,
    clearedBeforeId: Number(data?.cleared_before_message_id || 0),
    peerLastReadAt: data?.peer_last_read_at || null,
    myLastReadAt: data?.my_last_read_at || null,
  };
};

export const fetchMessages = async ({ conversationId, myUserId }) => {
  const page = await fetchMessagesPage({ conversationId, myUserId });
  return page.items;
};

// Kendi mesajini herkesten sil.
export const deleteMessage = async ({ conversationId, messageId }) => {
  if (!conversationId || !messageId) return false;
  await apiClient.delete(`/messages/conversations/${conversationId}/messages/${messageId}`);
  return true;
};

export const sendMessage = async ({
  conversationId,
  text,
  myUserId,
  targetUserId,
  targetName,
  targetAvatar,
  attachment = null, // { uri, name, mimeType }
  replyToId = null,
  storyId, clientMessageId,
}) => {
  const trimmed = String(text || "").trim();
  if (!conversationId || (!trimmed && !attachment?.uri)) return null;

  if (String(conversationId).startsWith("local-")) {
    if (attachment?.uri) throw new Error("Fotoğraf göndermek için sunucu bağlantısı gerekli.");
    const localMessage = {
      id: `${Date.now()}-${Math.random()}`,
      text: trimmed,
      senderId: String(myUserId || "me"),
      mine: true,
      createdAt: new Date().toISOString(),
    };
    const prev = await readLocalMessages(myUserId, conversationId);
    const next = [...prev, localMessage];
    await writeLocalMessages(myUserId, conversationId, next);
    return localMessage;
  }

  const normalizedTargetUserId = String(targetUserId || "");
  const payload = {
    message: trimmed,
    ...(storyId ? { story_id: Number(storyId), client_message_id: clientMessageId } : {}),
    reply_to_id: replyToId ? Number(replyToId) || undefined : undefined,
    recipient_id: normalizedTargetUserId || undefined,
    conversation_id: String(conversationId),
    send_push: true,
    push_type: "direct_message",
    notification_type: "direct_message",
    notification_data: {
      type: "direct_message",
      conversation_id: String(conversationId),
      target_user_id: normalizedTargetUserId || undefined,
      target_name: targetName || undefined,
      target_avatar_url: targetAvatar || undefined,
    },
  };

  if (attachment?.uri) {
    // multipart ($_FILES) bazi sunucularda bozuk; base64 JSON yedegi ile gonderilir.
    const { fileToBase64DataUri } = await import("../lib/mediaUpload");
    payload.attachment_base64 = await fileToBase64DataUri(
      attachment.uri,
      attachment.name || "photo.jpg",
      attachment.mimeType || "image/jpeg",
    );
  }

  // Uzak sohbette gonderim basarisizsa HATA firlatilir (eskiden sahte "yerel" mesaj
  // olusturuluyordu: kullanici gonderildi sanip mesaj hic gitmiyordu).
  const { data: created } = await apiClient.post(
    `/messages/conversations/${conversationId}/messages`,
    payload,
  );
  return normalizeMessage(created, myUserId);
};

export const markConversationRead = async (conversationId) => {
  if (!conversationId || String(conversationId).startsWith("local-")) return false;
  try {
    await apiClient.post(`/messages/conversations/${conversationId}/read`);
    return true;
  } catch {
    return false;
  }
};

export const markAllConversationsRead = async () => {
  try {
    await apiClient.post("/messages/read-all");
    return true;
  } catch {
    return false;
  }
};

export const updateMessagePresence = async (isOnline = true) => {
  try {
    const { data } = await apiClient.post("/messages/presence", {
      is_online: Boolean(isOnline),
    });
    return data || null;
  } catch {
    return null;
  }
};

export const fetchUserMessagePresence = async (userId) => {
  if (!userId) return null;
  try {
    const { data } = await apiClient.get(`/messages/presence/${userId}`);
    return data || null;
  } catch {
    return null;
  }
};

export const deleteConversation = async (conversationId) => {
  if (!conversationId) return false;
  const targetId = String(conversationId);

  const pruneCaches = () => {
    conversationsCache.forEach((entry, key) => {
      const data = Array.isArray(entry?.data)
        ? entry.data.filter((x) => String(x?.id || "") !== targetId)
        : entry?.data;
      conversationsCache.set(key, { ...entry, data });
    });
    requestsCache.forEach((entry, key) => {
      const data = Array.isArray(entry?.data)
        ? entry.data.filter((x) => String(x?.id || "") !== targetId)
        : entry?.data;
      requestsCache.set(key, { ...entry, data });
    });
  };

  if (targetId.startsWith("local-")) {
    const userId = (await readActiveAccount())?.user.id;
    const localList = await readLocalConversations(userId);
    const next = localList.filter((x) => String(x?.id || "") !== targetId);
    await writeLocalConversations(userId, next);
    await writeLocalMessages(userId, targetId, []);
    pruneCaches();
    return true;
  }

  const ok = await attemptDelete(conversationDeleteEndpoints(targetId));
  if (ok) {
    pruneCaches();
  }
  return ok;
};

export const formatMessageTime = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const sameDay =
    now.getFullYear() === date.getFullYear() &&
    now.getMonth() === date.getMonth() &&
    now.getDate() === date.getDate();

  if (sameDay) {
    return date.toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return date.toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "short",
  });
};

export const formatLastSeenLabel = (iso, isOnline = false) => {
  if (isOnline) return "Çevrimiçi";
  if (!iso) return "";

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.max(1, Math.floor(diffMs / 60000));

  if (diffMin < 2) return "Az önce görüldü";
  if (diffMin < 60) return `${diffMin} dk önce görüldü`;

  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa önce görüldü`;

  return `Son görülme ${date.toLocaleDateString("tr-TR")} ${date.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
};
