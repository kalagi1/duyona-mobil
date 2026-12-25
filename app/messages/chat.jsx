import StoryReplyCard from "../../modules/stories/viewer/StoryReplyCard";
import { parseStoryReply, storyReplyBody } from "../src/lib/storyReply";
import MessageComposerInput from "../components/MessageComposerInput";
import GroupMessageRow from "../components/GroupMessageRow";
import { messageSenderIdentity, messageSenderProfileRoute, sameMessageSender } from "../src/lib/messageAvatar";
import { replyFields, replyPreview } from "../src/lib/messageReply";
import MenuBottomSheet from "../components/MenuBottomSheet";
import { openReportPage } from "../src/lib/reportNavigation";
import { togglePinnedConversation } from "../src/services/conversationPins";
import SwipeDeleteMessage from "../components/SwipeDeleteMessage";
import { VoiceMessage, VoiceRecorderButton } from "../components/VoiceMessage";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, Image, ActivityIndicator, Linking } from "react-native";
import Modal from "../components/AppModal";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AvatarWithFallback from "../components/AvatarWithFallback";
import apiClient from "../src/lib/apiClient";
import { optimizeImageForUpload } from "../src/lib/optimizeImageUpload";
import { waitForModalDismiss } from "../src/lib/modalGate";
import {
  mergeBlockedUserIntoList,
} from "../src/lib/blockedUsers";
import { queryClient } from "../src/lib/queryClient";
import { queryKeys } from "../src/services/queryOptions";
import { getAblyClient } from "../src/services/ablyClient";
import {
  fetchUserMessagePresence,
  fetchCurrentUser,
  deleteMessage,
  fetchMessagesPage,
  formatLastSeenLabel,
  formatMessageTime,
  markConversationRead,
  isConversationMuted,
  openOrCreateConversation,
  sendMessage,
  toAbsoluteMedia,
  updateMessagePresence,
} from "../src/services/directMessages";
import { dismissConversationNotifications } from "../src/services/pushNotifications";

const PRIMARY = "#B55239";
const SELF_MESSAGE_DEDUPE_WINDOW_MS = 12000;
const PINNED_KEY = "dm_pinned_conversations";
const ARCHIVED_KEY = "dm_archived_conversations";
const EMPTY_MESSAGE_IDS = [];
const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
const startOfDay = (value) => {
  const d = new Date(value);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

const formatDayLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diff = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
  if (diff <= 0) return "Bugün";
  if (diff === 1) return "Dün";
  try {
    return date.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return date.toDateString();
  }
};

// Mesajdaki baglantilari tiklanabilir yapar.
const renderLinkedText = (text, linkStyle) => {
  const value = String(text || "");
  const parts = value.split(URL_REGEX);
  if (parts.length === 1) return value;
  return parts.map((part, index) => {
    if (!part) return null;
    if (/^(https?:\/\/|www\.)/i.test(part)) {
      const url = /^https?:\/\//i.test(part) ? part : `https://${part}`;
      return (
        <Text
          key={`l-${index}`}
          style={linkStyle}
          onPress={() => Linking.openURL(url).catch(() => {})}
        >
          {part}
        </Text>
      );
    }
    return part;
  });
};

const inferType = (name) => {
  const lower = String(name || "").toLowerCase();
  if (lower.startsWith("psk.") || lower.startsWith("dr.")) return "psikolog";
  if (lower.includes("destek")) return "destek";
  return "kullanici";
};

const getInitials = (name) => {
  const parts = String(name || "K")
    .replace(/Dr\.\s*|Psk\.\s*/gi, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase("tr-TR");
  return (parts[0]?.[0] || "K").toLocaleUpperCase("tr-TR");
};

// Geri gidecek ekran yoksa (bildirimden soguk acilis) Mesajlar sekmesine git.
const goBackSafe = () => {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace({ pathname: "/", params: { main_tab: "Messages", main_tab_request: String(Date.now()) } });
  }
};

export default function MessageChatScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const notificationMessageId = String(params?.messageId || "");
  const notificationJump = useRef({ key: "", loading: false, done: false });
  const initialConversationId = String(params?.conversationId || "");
  const initialMyUserId = String(params?.myUserId || "");
  const targetUserId = String(params?.targetUserId || "");
  const [isGroup, setIsGroup] = useState(String(params?.isGroup || "") === "1");
  const [targetName, setTargetName] = useState(String(params?.targetName || "Kullanıcı"));
  const [targetAvatar, setTargetAvatar] = useState(() => toAbsoluteMedia(String(params?.targetAvatar || "")) || "");
  const [myName, setMyName] = useState("");
  const [groupPhotoBusy, setGroupPhotoBusy] = useState(false);
  const groupPhotoLock = useRef(false);
  useEffect(() => { let active = true; fetchCurrentUser().then(user => { if (active) setMyName(String(user?.name || user?.full_name || "Kullanıcı")); }).catch(() => {}); return () => { active = false; }; }, []);
  const targetOnline = String(params?.targetOnline || "0");
  const targetType = inferType(targetName);

  const chatFocusedRef = useRef(false);
  const chatTitleRef = useRef({ name: targetName, isGroup });
  useEffect(() => { chatTitleRef.current = { name: targetName, isGroup }; }, [targetName, isGroup]);
  const scrollRef = useRef(null);
  // Kullanıcı sohbetin sonundaysa klavye açılınca/görünür alan küçülünce son mesajlar görünür kalsın.
  const nearBottomRef = useRef(true);
  const inputRef = useRef(null);
  const typingStopTimeoutRef = useRef(null);
  const typingHeartbeatRef = useRef(null);
  const typingChannelRef = useRef(null);
  const typingActiveRef = useRef(false);
  const otherTypingClearRef = useRef({});

  const [messages, setMessages] = useState([]);
  const [hiddenMessages, setHiddenMessages] = useState({ key: "", ids: [] });
  const [swipedMessageId, setSwipedMessageId] = useState(null);
  const [input, setInput] = useState("");
  const [showMenu, setShowMenu] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [composerFocused, setComposerFocused] = useState(false);
  const [longPressMessageId, setLongPressMessageId] = useState(null);
  const [conversationId, setConversationId] = useState(initialConversationId);
  const [myUserId, setMyUserId] = useState(initialMyUserId);
  const hiddenMessagesKey = `dm_hidden_messages:${myUserId}:${conversationId}`;
  const hiddenMessageIds = hiddenMessages.key === hiddenMessagesKey ? hiddenMessages.ids : EMPTY_MESSAGE_IDS;
  const [conversationReady, setConversationReady] = useState(Boolean(initialConversationId));
  const [presence, setPresence] = useState({
    isOnline: targetOnline === "1",
    lastSeenAt: null,
  });
  const [typingUsers, setTypingUsers] = useState({});
  const otherUserTyping = Object.keys(typingUsers).length > 0;
  const typingNames = Object.values(typingUsers).join(", ");
  const [isPinned, setIsPinned] = useState(false);
  const [isArchived, setIsArchived] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [muteSaving, setMuteSaving] = useState(false);
  const muteSavingRef = useRef(false);
  const muteRevisionRef = useRef(0);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [nextBeforeId, setNextBeforeId] = useState(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [peerReadAt, setPeerReadAt] = useState(null);
  const [myPrevReadAt, setMyPrevReadAt] = useState(null);
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [viewerImage, setViewerImage] = useState("");
  
  const initialReadRef = useRef(false);
  const skipAutoScrollRef = useRef(false);
  const olderLoadedRef = useRef(false);

  const persistConversationIds = useCallback(async (storageKey, updater) => {
    try {
      const raw = await AsyncStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      const current = Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
      const next = updater(current);
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
      if (nearBottomRef.current) {
        setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 80);
      }
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const [userRetry, setUserRetry] = useState(0);
  useEffect(() => {
    let mounted = true;
    let retryTimer = null;

    const ensureConversation = async () => {
      try {
        let currentUserId = String(myUserId || "");
        if (!currentUserId) {
          const currentUser = await fetchCurrentUser();
          currentUserId = String(currentUser?.id || "");
          if (mounted) {
            setMyUserId(currentUserId);
          }
        }

        if (conversationId || !targetUserId) {
          if (mounted && conversationId) {
            setConversationReady(true);
          }
          if (!conversationId && mounted) {
            setIsInitialLoading(false);
          }
          return;
        }

        const conversation = await openOrCreateConversation({
          myUserId: currentUserId,
          targetUser: {
            id: targetUserId,
            name: targetName,
            avatar_url: targetAvatar,
            profile_image: targetAvatar,
            role: targetType === "psikolog" ? "psychologist" : "user",
            is_online: targetOnline === "1",
          },
        });

        if (!mounted) return;
        if (!targetAvatar && String(conversation?.participant?.id || "") === targetUserId) {
          const participantAvatar = toAbsoluteMedia(conversation.participant.avatar_url);
          if (participantAvatar) setTargetAvatar(participantAvatar);
        }
        setConversationId(String(conversation?.id || ""));
        setConversationReady(Boolean(conversation?.id));
      } catch {
        if (mounted && conversationId) {
          // Sohbet belli, yalnizca kullanici bilgisi alinamadi (bildirimle soguk acilis): kapatma, yeniden dene.
          retryTimer = setTimeout(() => setUserRetry((n) => n + 1), 2000);
          return;
        }
        if (mounted) {
          setIsInitialLoading(false);
          Alert.alert("Hata", "Sohbet açılamadı.");
          goBackSafe();
        }
      }
    };

    ensureConversation();

    return () => {
      mounted = false;
      clearTimeout(retryTimer);
    };
  }, [conversationId, myUserId, targetAvatar, targetName, targetOnline, targetType, targetUserId, userRetry]);

  const loadMessages = useCallback(async () => {
    if (!conversationId) return;
    const jumpKey = notificationMessageId ? `${conversationId}:${notificationMessageId}` : "";
    if (notificationJump.current.key !== jumpKey) notificationJump.current = { key: jumpKey, loading: false, done: false };
    const jump = notificationJump.current;
    if (jump.loading) return;
    if (jumpKey && !jump.done) jump.loading = true;
    try {
      const muteRevision = muteRevisionRef.current;
      const page = await fetchMessagesPage({ conversationId, myUserId });
      let cursor = page.nextBeforeId, hasMore = page.hasMore;
      const context = [];
      if (jump.loading) {
        while (hasMore && cursor && Number(cursor) > Number(notificationMessageId)) {
          const older = await fetchMessagesPage({ conversationId, myUserId, beforeId: cursor });
          if (notificationJump.current !== jump) return;
          context.unshift(...older.items);
          if (Number(older.nextBeforeId) >= Number(cursor)) break;
          cursor = older.nextBeforeId;
          hasMore = older.hasMore;
        }
        jump.done = true;
      }
      if (!muteSavingRef.current && muteRevision === muteRevisionRef.current) setIsMuted(page.isMuted);
      // Kullanici eski sayfalari yukledikten sonra imleci en yeni sayfaya geri sarma.
      if (!olderLoadedRef.current) {
        setHasMore(hasMore);
        setNextBeforeId(cursor);
      }
      setIsGroup(page.isGroup);
      if (page.isGroup && page.groupName) setTargetName(page.groupName);
      if (page.isGroup) setTargetAvatar(toAbsoluteMedia(page.groupAvatar) || "");
      setPeerReadAt(page.peerLastReadAt);
      if (!initialReadRef.current) {
        initialReadRef.current = true;
        setMyPrevReadAt(page.myLastReadAt);
      }
      setMessages((prev) => {
        const server = [...context, ...page.items];
        const serverIds = new Set(server.map((m) => String(m.id)));
        const numericIds = server.map((m) => Number(m.id)).filter((n) => Number.isFinite(n));
        const minServerId = numericIds.length ? Math.min(...numericIds) : null;
        // Eski sayfalardan yuklenenler ve gonderilmekte/gonderilemeyen taslaklar korunur.
        const kept = prev.filter((m) => {
          if (m?.status === "sending" || m?.status === "failed") return true;
          if (serverIds.has(String(m.id))) return false;
          const n = Number(m.id);
          if (n <= page.clearedBeforeId) return false;
          return minServerId !== null && Number.isFinite(n) && n < minServerId;
        });
        return [...kept, ...server];
      });
      if (chatFocusedRef.current && AppState.currentState === "active") {
        await markConversationRead(conversationId);
        dismissConversationNotifications(conversationId, chatTitleRef.current);
      }
    } catch (error) {
      if ([403, 404].includes(error?.response?.status)) {
        setMessages([]);
        router.replace("/messages");
      }
      // ag hatasi: eldeki mesajlar korunur
    } finally {
      jump.loading = false;
      setIsInitialLoading(false);
    }
  }, [conversationId, myUserId, notificationMessageId]);

  const loadOlderMessages = useCallback(async () => {
    if (!conversationId || !nextBeforeId || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await fetchMessagesPage({ conversationId, myUserId, beforeId: nextBeforeId });
      skipAutoScrollRef.current = true;
      olderLoadedRef.current = true;
      setMessages((prev) => {
        const known = new Set(prev.map((m) => String(m.id)));
        return [...page.items.filter((m) => !known.has(String(m.id))), ...prev];
      });
      setHasMore(page.hasMore);
      setNextBeforeId(page.nextBeforeId);
    } catch {
      Alert.alert("Hata", "Önceki mesajlar yüklenemedi.");
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, loadingOlder, myUserId, nextBeforeId]);

  const loadPresence = useCallback(async () => {
    if (!targetUserId || isGroup || targetUserId.startsWith("group-")) return;
    const data = await fetchUserMessagePresence(targetUserId);
    if (!data) return;
    setPresence({
      isOnline: Boolean(data?.is_online),
      lastSeenAt: data?.last_seen_at || null,
    });
  }, [targetUserId, isGroup]);

  const publishTypingState = useCallback(async (isTyping) => {
    const channel = typingChannelRef.current;
    if (!channel || !conversationId || !myUserId) return;
    try {
      await channel.publish("typing", {
        userId: String(myUserId),
        userName: myName,
        conversationId: String(conversationId),
        isTyping: Boolean(isTyping),
      });
    } catch {
      // ignore realtime typing errors
    }
  }, [conversationId, myUserId, myName]);

  useFocusEffect(
    useCallback(() => {
      chatFocusedRef.current = true;
      dismissConversationNotifications(conversationId, chatTitleRef.current);
      let cancelled = false;
      let channel = null;
      let onRealtimeMessage = null;
      let onTypingEvent = null;
      let onReadEvent = null;
      let onDeletedEvent = null;

      let polling = false;
      const refreshTimer = setInterval(async () => {
        if (polling || AppState.currentState !== "active") return;
        polling = true; try { await loadMessages(); } finally { polling = false; }
      }, 6000);
      loadMessages();
      loadPresence();
      updateMessagePresence(true).catch(() => {});

      const waitForAblyConnection = (client) =>
        new Promise((resolve, reject) => {
          if (!client) {
            reject(new Error("Ably client yok"));
            return;
          }
          if (client.connection.state === "connected") {
            resolve();
            return;
          }
          if (client.connection.state === "failed" || client.connection.state === "closed") {
            reject(new Error(`Ably bağlantı durumu: ${client.connection.state}`));
            return;
          }
          const onConnected = () => {
            cleanup();
            resolve();
          };
          const onFailed = () => {
            cleanup();
            reject(new Error(`Ably bağlantı durumu: ${client.connection.state}`));
          };
          const cleanup = () => {
            client.connection.off("connected", onConnected);
            client.connection.off("failed", onFailed);
            client.connection.off("closed", onFailed);
          };
          client.connection.on("connected", onConnected);
          client.connection.on("failed", onFailed);
          client.connection.on("closed", onFailed);
        });

      (async () => {
        try {
          const client = getAblyClient();
          await waitForAblyConnection(client);
          if (cancelled) return;
          channel = client.channels.get(`dm:conversation:${conversationId}`);
          typingChannelRef.current = channel;
          onRealtimeMessage = (msg) => {
            const data = msg?.data || {};
            if (data.refresh) { loadMessages(); return; }
            const incoming = {
              id: String(data?.id || ""),
              text: String(data?.message || ""),
              ...messageSenderIdentity(data),
              mine: String(data?.user_id || "") === myUserId,
              createdAt: data?.created_at || new Date().toISOString(),
              attachmentType: data?.attachment_type || null,
              attachmentUrl: toAbsoluteMedia(data?.attachment_url || data?.attachment_path) || null,
              attachmentName: data?.attachment_name || null,
              isDeleted: false,
              replyToId: data?.reply_to_id ? String(data.reply_to_id) : null,
              ...(data?.reply_to ? replyFields({ ...data.reply_to, attachment_url: toAbsoluteMedia(data.reply_to.attachment_url) }, myUserId) : { replyText: data?.reply_text || null }),
            };
            if (!incoming.id || (!incoming.text && !incoming.attachmentUrl)) return;
            setMessages((prev) => {
              if (prev.some((m) => String(m.id) === incoming.id)) return prev;
              if (incoming.mine) {
                // gonderilmekte olan kendi taslagimiz varsa onun yanit gelince degisecek
                if (prev.some((m) => m?.status === "sending")) return prev;
                const incomingTime = incoming?.createdAt ? new Date(incoming.createdAt).getTime() : Date.now();
                const hasSameMineMessage = prev.some((m) => {
                  const mine = Boolean(m?.mine || String(m?.senderId || "") === myUserId);
                  if (!mine) return false;
                  if ((incoming.attachmentUrl || m?.attachmentUrl) && incoming.attachmentUrl !== m?.attachmentUrl) return false;
                  if (String(m?.text || "").trim() !== String(incoming.text || "").trim()) return false;
                  const existingTime = m?.createdAt ? new Date(m.createdAt).getTime() : 0;
                  return Math.abs(incomingTime - existingTime) <= SELF_MESSAGE_DEDUPE_WINDOW_MS;
                });
                if (hasSameMineMessage) return prev;
              }
              return [...prev, incoming];
            });
            if (chatFocusedRef.current && AppState.currentState === "active" && String(incoming.senderId) !== String(myUserId || "")) {
              markConversationRead(conversationId).catch(() => {});
              dismissConversationNotifications(conversationId, chatTitleRef.current);
            }
          };
          onTypingEvent = (msg) => {
            const data = msg?.data || {};
            const id = String(data?.userId || "");
            if (!id || id === String(myUserId || "")) return;
            clearTimeout(otherTypingClearRef.current[id]);
            const remove = () => {
              delete otherTypingClearRef.current[id];
              setTypingUsers(prev => { const next = { ...prev }; delete next[id]; return next; });
            };
            if (data?.isTyping) {
              const name = String(data?.userName || data?.user_name || "Bir katılımcı").trim();
              setTypingUsers(prev => ({ ...prev, [id]: name }));
              otherTypingClearRef.current[id] = setTimeout(remove, 7000);
            } else remove();
          };
          onReadEvent = (msg) => {
            const data = msg?.data || {};
            if (String(data?.user_id || "") === String(myUserId || "")) return;
            if (data?.read_at) setPeerReadAt(data.read_at);
          };
          onDeletedEvent = (msg) => {
            const id = String(msg?.data?.id || "");
            if (!id) return;
            setMessages((prev) =>
              prev.map((m) =>
                String(m.id) === id
                  ? { ...m, isDeleted: true, text: "", attachmentUrl: null, attachmentType: null }
                  : m,
              ),
            );
          };
          await channel.subscribe("message", onRealtimeMessage);
          await channel.subscribe("typing", onTypingEvent);
          await channel.subscribe("read", onReadEvent);
          await channel.subscribe("message_deleted", onDeletedEvent);
        } catch {
          // ignore realtime errors
        }
      })();

      return () => {
        cancelled = true;
        chatFocusedRef.current = false;
        clearInterval(refreshTimer);
        setTypingUsers({});
        Object.values(otherTypingClearRef.current).forEach(clearTimeout);
        otherTypingClearRef.current = {};
        if (typingActiveRef.current) {
          typingActiveRef.current = false;
          publishTypingState(false).catch(() => {});
        }
        updateMessagePresence(false).catch(() => {});
        if (channel && onRealtimeMessage) {
          channel.unsubscribe("message", onRealtimeMessage);
        }
        if (channel && onTypingEvent) {
          channel.unsubscribe("typing", onTypingEvent);
        }
        if (channel && onReadEvent) {
          channel.unsubscribe("read", onReadEvent);
        }
        if (channel && onDeletedEvent) {
          channel.unsubscribe("message_deleted", onDeletedEvent);
        }
        typingChannelRef.current = null;
      };
    }, [conversationId, loadMessages, loadPresence, myUserId, publishTypingState])
  );

  useEffect(() => {
    let active = true;

    const loadConversationPrefs = async () => {
      const key = String(conversationId || "");
      if (!key) {
        if (active) {
          setIsPinned(false);
          setIsArchived(false);
          }
        return;
      }

      try {
        const [pinnedRaw, archivedRaw] = await Promise.all([
          AsyncStorage.getItem(PINNED_KEY),
          AsyncStorage.getItem(ARCHIVED_KEY),
        ]);
        if (!active) return;
        const pinned = pinnedRaw ? JSON.parse(pinnedRaw) : [];
        const archived = archivedRaw ? JSON.parse(archivedRaw) : [];
        setIsPinned(Array.isArray(pinned) ? pinned.map(String).includes(key) : false);
        setIsArchived(Array.isArray(archived) ? archived.map(String).includes(key) : false);
      } catch {
        if (!active) return;
        setIsPinned(false);
        setIsArchived(false);
      }
    };

    loadConversationPrefs();
    return () => {
      active = false;
    };
  }, [conversationId]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      const isActive = state === "active";
      updateMessagePresence(isActive).catch(() => {});
      if (!isActive) {
        setTypingUsers({});
        Object.values(otherTypingClearRef.current).forEach(clearTimeout);
        otherTypingClearRef.current = {};
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const hasText = input.trim().length > 0;

    if (hasText && !typingActiveRef.current) {
      typingActiveRef.current = true;
      publishTypingState(true).catch(() => {});
    }

    if (typingStopTimeoutRef.current) {
      clearTimeout(typingStopTimeoutRef.current);
      typingStopTimeoutRef.current = null;
    }

    if (typingHeartbeatRef.current) {
      clearInterval(typingHeartbeatRef.current);
      typingHeartbeatRef.current = null;
    }

    if (hasText) {
      // Heartbeat, "durdu" zaman asimindan KISA olmali ki surekli yazarken
      // karsi tarafta "yazıyor" sonmesin. Kisa dusunme molalari da (4sn)
      // gostergeyi oldurmesin.
      typingHeartbeatRef.current = setInterval(() => {
        publishTypingState(true).catch(() => {});
      }, 3000);

      typingStopTimeoutRef.current = setTimeout(() => {
        typingActiveRef.current = false;
        publishTypingState(false).catch(() => {});
        loadPresence().catch(() => {});
      }, 4000);
    } else if (typingActiveRef.current) {
      typingActiveRef.current = false;
      publishTypingState(false).catch(() => {});
      loadPresence().catch(() => {});
    }

    return () => {
      if (typingStopTimeoutRef.current) {
        clearTimeout(typingStopTimeoutRef.current);
        typingStopTimeoutRef.current = null;
      }
      if (typingHeartbeatRef.current) {
        clearInterval(typingHeartbeatRef.current);
        typingHeartbeatRef.current = null;
      }
    };
  }, [input, loadPresence, publishTypingState]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(hiddenMessagesKey)
      .then((raw) => {
        const ids = JSON.parse(raw || "[]");
        if (active) setHiddenMessages({ key: hiddenMessagesKey, ids: Array.isArray(ids) ? ids.map(String) : [] });
      })
      .catch(() => {
        if (active) setHiddenMessages({ key: hiddenMessagesKey, ids: [] });
      });
    return () => { active = false; };
  }, [hiddenMessagesKey]);

  const sortedMessages = useMemo(() => {
    const list = messages.filter((item) => !hiddenMessageIds.includes(String(item.id)));
    list.sort((a, b) => {
      const tA = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tA - tB;
    });
    return list;
  }, [messages, hiddenMessageIds]);

  const messagesById = useMemo(() => new Map(messages.map(message => [String(message.id), message])), [messages]);
  const composerReply = replyTo ? replyPreview(replyFields(replyTo, myUserId), messagesById.get(String(replyTo.id)), { isGroup, targetName, myUserId }) : null;

  const longPressMessage = useMemo(
    () => sortedMessages.find((item) => String(item?.id || "") === String(longPressMessageId || "")) || null,
    [longPressMessageId, sortedMessages]
  );

  const deliverMessage = async (draft) => {
    try {
      const created = await sendMessage({
        conversationId,
        text: draft.text,
        myUserId,
        targetUserId,
        targetName,
        targetAvatar,
        attachment: draft.attachment || null,
        replyToId: draft.replyToId || null,
      });
      setMessages((prev) => {
        const withoutDraft = prev.filter((m) => m.id !== draft.tempId);
        if (!created?.id) return withoutDraft;
        if (withoutDraft.some((m) => String(m.id) === String(created.id))) return withoutDraft;
        return [
          ...withoutDraft,
          {
            ...created,
            replyToId: created.replyToId || draft.replyToId || null,
            replyText: created.replyText || draft.replyText || null,
            replyMine: created.replyMine ?? draft.replyMine ?? null,
            replySenderName: created.replySenderName ?? draft.replySenderName ?? null,
            replyAttachmentType: created.replyAttachmentType ?? draft.replyAttachmentType ?? null,
            replyAttachmentUrl: created.replyAttachmentUrl ?? draft.replyAttachmentUrl ?? null,
            replyDeleted: created.replyDeleted ?? draft.replyDeleted ?? false,
          },
        ];
      });
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m.id === draft.tempId ? { ...m, status: "failed" } : m)),
      );
    }
  };

  const onSend = async (voiceAttachment = null) => {
    const text = voiceAttachment ? "" : input.trim();
    const attachment = voiceAttachment || pendingAttachment;
    if ((!text && !attachment) || !conversationId || !conversationReady) return;

    const pendingReply = replyTo;
    const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const draft = {
      tempId,
      text,
      attachment,
      ...replyFields(pendingReply, myUserId),
    };

    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        text,
        senderId: String(myUserId || ""),
        mine: true,
        createdAt: new Date().toISOString(),
        attachmentType: attachment ? (attachment.type || "image") : null,
        attachmentUrl: attachment?.uri || null,
        replyToId: draft.replyToId,
        replyText: draft.replyText,
        replyMine: draft.replyMine,
        replySenderName: draft.replySenderName,
        replyAttachmentType: draft.replyAttachmentType,
        replyAttachmentUrl: draft.replyAttachmentUrl,
        replyDeleted: draft.replyDeleted,
        status: "sending",
        draft,
      },
    ]);
    if (!voiceAttachment) {
      setInput("");
      setPendingAttachment(null);
    }
    setReplyTo(null);
    typingActiveRef.current = false;
    publishTypingState(false).catch(() => {});
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd?.({ animated: true });
    });

    await deliverMessage(draft);
  };

  const retryMessage = (message) => {
    if (!message?.draft) return;
    setMessages((prev) =>
      prev.map((m) => (m.id === message.id ? { ...m, status: "sending" } : m)),
    );
    deliverMessage(message.draft);
  };

  const pickPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("İzin gerekli", "Fotoğraf göndermek için galeri izni vermelisin.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 1,
        allowsEditing: false,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const optimized = await optimizeImageForUpload(result.assets[0], "dm");
      setPendingAttachment({
        uri: optimized.uri,
        name: optimized.name || `dm-${Date.now()}.jpg`,
        mimeType: optimized.type || "image/jpeg",
      });
    } catch {
      Alert.alert("Hata", "Fotoğraf seçilemedi.");
    }
  };

  

  const confirmDeleteForEveryone = (message) => {
    setLongPressMessageId(null);
    if (!message?.id) return;
    Alert.alert("Mesajı sil", "Bu mesaj sohbetteki herkes için silinecek.", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteMessage({ conversationId, messageId: message.id });
            setMessages((prev) =>
              prev.map((m) =>
                String(m.id) === String(message.id)
                  ? { ...m, isDeleted: true, text: "", attachmentUrl: null, attachmentType: null }
                  : m,
              ),
            );
          } catch {
            Alert.alert("Hata", "Mesaj silinemedi. Lütfen tekrar dene.");
          }
        },
      },
    ]);
  };

  const replyToMessage = useCallback((message) => {
    if (!message || message.isDeleted || message.status === "sending" || message.status === "failed") return;
    setReplyTo({
      ...message,
      id: String(message.id),
      text: String(message.text || ""),
      mine: Boolean(message.mine || String(message.senderId || "") === myUserId),
    });
    setLongPressMessageId(null);
    setTimeout(() => inputRef.current?.focus?.(), 80);
  }, [myUserId]);

  const deleteLocalMessage = (id) => {
    const next = [...new Set([...hiddenMessageIds, String(id)])];
    setHiddenMessages({ key: hiddenMessagesKey, ids: next });
    AsyncStorage.setItem(hiddenMessagesKey, JSON.stringify(next)).catch(() => {
      Alert.alert("Hata", "Mesaj gizleme tercihi kaydedilemedi.");
    });
    setLongPressMessageId(null);
  };

  const changeGroupPhoto = useCallback(async () => {
    if (!isGroup || groupPhotoLock.current) return;
    groupPhotoLock.current = true;
    setShowMenu(false);
    try {
      await waitForModalDismiss();
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { Alert.alert("İzin gerekli", "Grup fotoğrafı için galeri izni ver."); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
      if (result.canceled || !result.assets?.[0]) return;
      setGroupPhotoBusy(true);
      const image = await optimizeImageForUpload(result.assets[0], "group");
      const { fileToBase64DataUri } = await import("../src/lib/mediaUpload");
      const image_base64 = await fileToBase64DataUri(image.uri, image.name, image.type);
      const { data } = await apiClient.put(`/messages/groups/${conversationId}/photo`, { image_base64 });
      setTargetAvatar(toAbsoluteMedia(data?.participant?.avatar_url) || "");
    } catch (error) { Alert.alert("Fotoğraf değiştirilemedi", error?.response?.data?.message || "Lütfen tekrar dene."); }
    finally { groupPhotoLock.current = false; setGroupPhotoBusy(false); }
  }, [isGroup, conversationId]);

  const openTargetProfile = useCallback(() => {
    if (isGroup) return;
    setShowMenu(false);
    if (!targetUserId || isGroup || targetUserId.startsWith("group-")) return;
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(targetUserId),
        role: targetType === "psikolog" ? "psychologist" : "user",
        name: targetName,
        profile_image: targetAvatar,
        avatar_url: targetAvatar,
      },
    });
  }, [targetAvatar, targetName, targetType, targetUserId, isGroup]);

  const toggleConversationPinned = useCallback(async () => {
    const key = String(conversationId || "");
    if (!key) return;
    try {
      const next = await togglePinnedConversation(key);
      const pinned = next.includes(key);
      setIsPinned(pinned);
      if (pinned) setIsArchived(false);
      setShowMenu(false);
      Alert.alert(pinned ? "Sohbet sabitlendi" : "Sabitleme kaldırıldı", pinned ? "Bu sohbet mesajlar listesinin en üstünde görünecek." : "Sohbet normal sıralamasına döndü.");
    } catch {
      Alert.alert("Hata", "Sabitleme kaydedilemedi. Lütfen tekrar dene.");
    }
  }, [conversationId]);

  const toggleConversationMuted = useCallback(async () => {
    if (!conversationId || muteSavingRef.current) return;
    muteSavingRef.current = true;
    setMuteSaving(true);
    muteRevisionRef.current += 1;
    try {
      const { data } = await apiClient.put(`/messages/conversations/${conversationId}/notifications`, { is_muted: !isMuted });
      const muted = isConversationMuted(data.is_muted);
      setIsMuted(muted);
      setShowMenu(false);
      Alert.alert("Mesajlar", muted ? "Bu sohbetten mesaj bildirimi gelmeyecek." : "Bu sohbetin mesaj bildirimleri açıldı.");
    } catch (error) {
      Alert.alert("Hata", error?.response?.data?.message || "Bildirim tercihi kaydedilemedi. Lütfen tekrar dene.");
    } finally {
      muteSavingRef.current = false;
      setMuteSaving(false);
      muteRevisionRef.current += 1;
    }
  }, [conversationId, isMuted]);

  const archiveCurrentConversation = useCallback(async () => {
    const key = String(conversationId || "");
    if (!key) return;
    const next = await persistConversationIds(ARCHIVED_KEY, (current) =>
      current.includes(key) ? current : [key, ...current]
    );
    setIsArchived(next.includes(key));
    setShowMenu(false);
    goBackSafe();
  }, [conversationId, persistConversationIds]);

  const blockCurrentUser = useCallback(() => {
    if (!targetUserId || isGroup || targetUserId.startsWith("group-")) return;
    Alert.alert("Kullanıcıyı Engelle", "Bu kullanıcıyı engellemek istiyor musun?", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Engelle",
        style: "destructive",
        onPress: async () => {
          try {
            await apiClient.post(`/users/${targetUserId}/block`);
            queryClient.setQueryData(queryKeys.userBlocks(), (previous) =>
              mergeBlockedUserIntoList(previous, {
                id: targetUserId,
                blocked_user_id: targetUserId,
                user_id: targetUserId,
                name: targetName,
                profile_image: targetAvatar,
              }),
            );
            setShowMenu(false);
            goBackSafe();
          } catch {
            Alert.alert("Hata", "Kullanıcı engellenemedi.");
          }
        },
      },
    ]);
  }, [targetUserId, isGroup, targetName, targetAvatar]);

  const copyMessage = async (message) => {
    const text = String(storyReplyBody(message?.text) || "");
    setLongPressMessageId(null);
    if (!text) return;
    try {
      const Clipboard = require("expo-clipboard");
      await Clipboard.setStringAsync(text);
      Alert.alert("Tamam", "Mesaj kopyalandı");
    } catch {
      Alert.alert(
        "Bilgi",
        "Kopyalama bu sürümde çalışmıyor; uygulamanın güncel sürümünü yükleyin.",
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
        <View style={styles.container}>
          <View style={styles.headerShell}>
            <AppHeader
              showBack
              onBackPress={() => goBackSafe()}
              centerTitle={false}
              centerContent={
                <TouchableOpacity
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={isGroup ? "Grup bilgilerini aç" : `${targetName} profilini aç`}
                  onPress={isGroup ? () => router.push({ pathname: "/messages/group-detail", params: { conversationId: String(conversationId) } }) : openTargetProfile}
                  style={styles.headerProfile}
                >
                  <View style={styles.avatarWrap}>
                    <AvatarWithFallback
                      uri={targetAvatar}
                      label={getInitials(targetName)}
                      style={styles.avatarImage}
                      fallbackStyle={styles.avatarFallback}
                      textStyle={styles.avatarInitials}
                    />
                    {!isGroup && presence.isOnline ? <View style={styles.onlineDot} /> : null}
                  </View>

                  <View style={styles.headerMeta}>
                    <View style={styles.headerNameRow}>
                      <Text style={styles.headerName} numberOfLines={1}>
                        {targetName}
                      </Text>
                    </View>
                    {isGroup ? <Text style={styles.headerStatus} numberOfLines={1}>{groupPhotoBusy ? "Fotoğraf yükleniyor…" : "Grup bilgileri"}</Text> : formatLastSeenLabel(presence.lastSeenAt, presence.isOnline) ? (
                      <Text numberOfLines={1} style={[styles.headerStatus, presence.isOnline ? styles.headerStatusOnline : null]}>
                        {formatLastSeenLabel(presence.lastSeenAt, presence.isOnline)}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              }
              rightContent={
                <AppHeader.IconButton
                  icon="ellipsis-horizontal"
                  accessibilityLabel="Sohbet seçenekleri"
                  onPress={() => setShowMenu((prev) => !prev)}
                  color="#6B7280"
                  chromeless
                />
              }
              rightContentPill={false}
              backgroundColor="#FFFFFF"
            />

            <MenuBottomSheet visible={showMenu} onClose={() => setShowMenu(false)} title="Sohbet Seçenekleri" showCancel>
              {[
                ...(isGroup ? [{ key: "photo", icon: "photo-camera", label: "Grup fotoğrafını değiştir" }] : [{ key: "profile", icon: "person", label: "Profili Görüntüle" }]),
                { key: "notifications", icon: isMuted ? "notifications-active" : "notifications-off", label: isMuted ? "Bildirimleri Aç" : "Bildirimleri Kapat" },
                { key: "pin", icon: "push-pin", label: isPinned ? "Sabitlemeyi Kaldır" : "Sohbeti Sabitle" },
                { key: "archive", icon: "archive", label: isArchived ? "Zaten Arşivde" : "Arşivle" },
                ...(!isGroup ? [
                  { key: "report", icon: "flag", label: "Bildir", color: "#EF4444" },
                  { key: "block", icon: "block", label: "Engelle", color: "#EF4444" },
                ] : []),
              ].map(item => (
                <TouchableOpacity
                  key={item.key || item.label}
                  style={styles.headerMenuItem}
                  accessibilityRole={item.key === "notifications" ? "switch" : "button"}
                  accessibilityLabel={item.label}
                  accessibilityState={item.key === "notifications" ? { checked: !isMuted, disabled: muteSaving || isInitialLoading } : undefined}
                  disabled={item.key === "notifications" && (muteSaving || isInitialLoading)}
                  onPress={() => {
                    setShowMenu(false);
                    switch (item.key) {
                      case "photo": return changeGroupPhoto();
                      case "profile": return openTargetProfile();
                      case "notifications": return toggleConversationMuted();
                      case "pin": return toggleConversationPinned();
                      case "archive": return archiveCurrentConversation();
                      case "report": return openReportPage("user", targetUserId);
                      case "block": return blockCurrentUser();
                    }
                  }}
                >
                  <MaterialIcons name={item.icon} size={20} color={item.color || "#6B7280"} />
                  <Text style={[styles.headerMenuText, item.color ? { color: item.color } : null]}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </MenuBottomSheet>
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.messagesScroll}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.messagesContent}
            onContentSizeChange={() => {
              if (notificationMessageId && !notificationJump.current.scrolled && messagesById.has(notificationMessageId)) return;
              if (skipAutoScrollRef.current) {
                skipAutoScrollRef.current = false;
                return;
              }
              scrollRef.current?.scrollToEnd?.({ animated: false });
            }}
            onScroll={(event) => {
              const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
              nearBottomRef.current = contentSize.height - (contentOffset.y + layoutMeasurement.height) < 160;
            }}
            scrollEventThrottle={64}
            onLayout={() => {
              // Klavye açılınca liste kısalır; kullanıcı sondaysa en alta kaydır.
              if (nearBottomRef.current) {
                requestAnimationFrame(() => scrollRef.current?.scrollToEnd?.({ animated: false }));
              }
            }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          >
            {isInitialLoading ? (
              <View style={styles.skeletonList}>
                {[0, 1, 2, 3, 4].map((item) => (
                  <View
                    key={item}
                    style={[
                      styles.skeletonRow,
                      item % 2 === 0 ? styles.skeletonRowOther : styles.skeletonRowMine,
                    ]}
                  >
                    <View style={styles.skeletonBubble} />
                    <View style={styles.skeletonMeta} />
                  </View>
                ))}
              </View>
            ) : (
              <>
                {hasMore ? (
                  <TouchableOpacity
                    onPress={loadOlderMessages}
                    disabled={loadingOlder}
                    style={styles.loadOlderBtn}
                  >
                    {loadingOlder ? (
                      <ActivityIndicator size="small" color={PRIMARY} />
                    ) : (
                      <Text style={styles.loadOlderText}>Önceki mesajları göster</Text>
                    )}
                  </TouchableOpacity>
                ) : null}
                {sortedMessages.map((message, index) => {
                  const quoted = replyPreview(message, messagesById.get(String(message.replyToId)), { isGroup, targetName, myUserId });
                  const previous = index > 0 ? sortedMessages[index - 1] : null;
                  const mine = Boolean(message?.mine || String(message?.senderId || "") === myUserId);
                  const storyReply = !isGroup && !message?.isDeleted ? parseStoryReply(message?.text) : null;
                  const sameSenderAsPrevious = sameMessageSender(previous, message);
                  const showGroupSender = isGroup && !mine && !message?.isDeleted;
                  const showDay =
                    !previous || startOfDay(previous?.createdAt) !== startOfDay(message?.createdAt);
                  const messageMarginTop = sameSenderAsPrevious && !showDay ? 3 : 12;
                  const showUnreadDivider =
                    !mine &&
                    myPrevReadAt &&
                    new Date(message?.createdAt).getTime() > new Date(myPrevReadAt).getTime() &&
                    !sortedMessages.slice(0, index).some(
                      (m) =>
                        !(m?.mine || String(m?.senderId || "") === myUserId) &&
                        new Date(m?.createdAt).getTime() > new Date(myPrevReadAt).getTime(),
                    );
                  const isRead =
                    !isGroup && mine &&
                    peerReadAt &&
                    new Date(message?.createdAt).getTime() <= new Date(peerReadAt).getTime();
                  const hasAudio = Boolean(message?.attachmentUrl) && message?.attachmentType === "audio";
                  const hasImage = Boolean(message?.attachmentUrl) && message?.attachmentType === "image";
                  const failed = message?.status === "failed";
                  const sending = message?.status === "sending";

                  return (
                    <View key={String(message?.id || index)} onLayout={String(message.id) === notificationMessageId ? event => {
                      const jump = notificationJump.current;
                      if (jump.scrolled) return;
                      const y = event.nativeEvent.layout.y;
                      jump.scrolled = true;
                      requestAnimationFrame(() => scrollRef.current?.scrollTo?.({ y: Math.max(0, y - 16), animated: false }));
                    } : undefined}>
                      {showDay ? (
                        <View style={styles.dayChipWrap}>
                          <Text style={styles.dayChip}>{formatDayLabel(message?.createdAt)}</Text>
                        </View>
                      ) : null}
                      {showUnreadDivider ? (
                        <View style={styles.unreadDivider}>
                          <View style={styles.unreadDividerLine} />
                          <Text style={styles.unreadDividerText}>Yeni mesajlar</Text>
                          <View style={styles.unreadDividerLine} />
                        </View>
                      ) : null}
                      <SwipeDeleteMessage
                        open={swipedMessageId === String(message.id)}
                        disabled={!mine || sending || message?.isDeleted}
                        mine={mine}
                        onOpen={() => setSwipedMessageId(String(message.id))}
                        onClose={() => setSwipedMessageId(null)}
                        onDelete={() => {
                          setSwipedMessageId(null);
                          if (mine && !failed) confirmDeleteForEveryone(message);
                          else deleteLocalMessage(message.id);
                        }}
                      >
                      <GroupMessageRow
                        enabled={showGroupSender}
                        message={message}
                        marginTop={messageMarginTop}
                        onOpenProfile={() => {
                          const route = messageSenderProfileRoute(message);
                          if (route) { Keyboard.dismiss(); router.push(route); }
                        }}
                      >
                      <TouchableOpacity
                        activeOpacity={0.8}
                        delayLongPress={400}
                        onPress={failed ? () => retryMessage(message) : undefined}
                        onLongPress={() => { Keyboard.dismiss(); setLongPressMessageId(String(message?.id || "")); }}
                        style={[
                          styles.messageWrap,
                          mine ? styles.messageWrapMine : styles.messageWrapOther,
                          showGroupSender && styles.groupMessageContent,
                          { marginTop: showGroupSender ? 0 : messageMarginTop },
                        ]}
                      >
                        {message?.isDeleted ? (
                          <View style={[styles.bubble, styles.bubbleDeleted]}>
                            <Text style={styles.bubbleDeletedText}>Bu mesaj silindi</Text>
                          </View>
                        ) : (
                          <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther, hasImage && styles.bubbleImage]}>
                            {quoted ? (
                              <View style={[styles.replyPreview, mine ? styles.replyPreviewMine : styles.replyPreviewOther]}>
                                <View style={styles.replyPreviewCopy}>
                                  <Text numberOfLines={1} style={[styles.replyPreviewTitle, mine ? styles.replyPreviewTitleMine : styles.replyPreviewTitleOther]}>{quoted.name}</Text>
                                  <Text numberOfLines={2} style={[styles.replyPreviewText, mine ? styles.replyPreviewTextMine : styles.replyPreviewTextOther]}>{quoted.text}</Text>
                                </View>
                                {quoted.image ? <Image source={{ uri: quoted.image }} style={styles.replyPreviewImage} resizeMode="cover" /> : null}
                              </View>
                            ) : null}
                            {storyReply ? <StoryReplyCard storyId={storyReply.storyId} storyOwnerId={Number(mine ? targetUserId : myUserId)} viewerId={Number(myUserId)} mine={mine} /> : null}
                            {hasAudio ? <VoiceMessage uri={message.attachmentUrl} mine={mine} /> : null}
                            {hasImage ? (
                              <TouchableOpacity activeOpacity={0.9} onPress={() => setViewerImage(message.attachmentUrl)}>
                                <Image
                                  source={{ uri: message.attachmentUrl }}
                                  style={styles.messageImage}
                                  resizeMode="cover"
                                />
                              </TouchableOpacity>
                            ) : null}
                            {message?.text ? (
                              <Text
                                style={[
                                  styles.bubbleText,
                                  mine ? styles.bubbleTextMine : null,
                                  hasImage && styles.bubbleImageCaption,
                                ]}
                              >
                                {renderLinkedText(
                                  storyReply?.text ?? message.text,
                                  mine ? styles.linkTextMine : styles.linkText,
                                )}
                              </Text>
                            ) : null}
                          </View>
                        )}

                        <Text style={[styles.messageTime, mine ? styles.messageTimeMine : null]}>
                          {formatMessageTime(message?.createdAt)}
                          {mine && !message?.isDeleted ? (
                            failed ? (
                              <Text style={styles.tickFailed}>{"  Gönderilemedi · tekrar dene"}</Text>
                            ) : sending ? (
                              <Text style={styles.tickSending}>{"  ⌛"}</Text>
                            ) : isRead ? (
                              <Text>{"  "}<Ionicons name="checkmark-done" size={16} color="#258CF4" accessibilityLabel="Okundu" /></Text>
                            ) : (
                              <Text style={styles.tickSent}>{"  ✓"}</Text>
                            )
                          ) : null}
                        </Text>
                      </TouchableOpacity>
                      </GroupMessageRow>
                      </SwipeDeleteMessage>
                    </View>
                  );
                })}
              </>
            )}

          </ScrollView>

          

          <Modal
            visible={!!viewerImage}
            transparent
            animationType="fade"
            onRequestClose={() => setViewerImage("")}
          >
            <Pressable style={styles.viewerOverlay} onPress={() => setViewerImage("")}>
              {viewerImage ? (
                <Image source={{ uri: viewerImage }} style={styles.viewerImage} resizeMode="contain" />
              ) : null}
              <View style={[styles.viewerClose, { top: Math.max(insets.top + 8, 48) }]}>
                <MaterialIcons name="close" size={24} color="#FFFFFF" />
              </View>
            </Pressable>
          </Modal>

          <MenuBottomSheet
            visible={!!longPressMessageId}
            onClose={() => setLongPressMessageId(null)}
            title="Mesaj Seçenekleri"
            showCancel
          >
            {(() => {
              const lp = longPressMessage;
              const lpMine = Boolean(lp?.mine || String(lp?.senderId || "") === myUserId);
              const lpFailedOrSending = lp?.status === "failed" || lp?.status === "sending";
              const items = [];
              if (lp && !lp.isDeleted && !lpFailedOrSending) {
                items.push({ icon: "reply", label: "Yanıtla", action: "reply" });
              }
              if (lp?.text) {
                items.push({ icon: "content-copy", label: "Kopyala", action: "copy" });
              }
              if (lpFailedOrSending) {
                items.push({
                  icon: "delete-outline",
                  label: "Mesajı Sil",
                  color: "#EF4444",
                  action: "delete-local",
                });
              } else if (lpMine && lp && !lp.isDeleted) {
                items.push({
                  icon: "delete-outline",
                  label: "Herkesten Sil",
                  color: "#EF4444",
                  action: "delete-everyone",
                });
              }
              return items;
            })().map((item) => (
              <TouchableOpacity key={item.label} onPress={() => {
                switch (item.action) {
                  case "reply": return replyToMessage(longPressMessage);
                  case "copy": return copyMessage(longPressMessage);
                  case "delete-local": return deleteLocalMessage(longPressMessage?.id);
                  case "delete-everyone": return confirmDeleteForEveryone(longPressMessage);
                }
              }} style={styles.longPressAction}>
                <MaterialIcons name={item.icon} size={20} color={item.color || "#6B7280"} />
                <Text style={[styles.longPressActionText, item.color ? { color: item.color } : null]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </MenuBottomSheet>

          <View testID="chat-composer-section" style={[styles.inputSection, { paddingBottom: keyboardVisible ? 6 : Math.max(insets.bottom, 8) }]}>
            {otherUserTyping ? (
              <View style={styles.composerTypingRow}>
                <View style={styles.composerTypingDots}>
                  <View style={styles.composerTypingDot} />
                  <View style={styles.composerTypingDot} />
                  <View style={styles.composerTypingDot} />
                </View>
                <Text numberOfLines={1} style={styles.composerTypingText}>{isGroup ? typingNames : targetName.split(" ")[0]} yazıyor...</Text>
              </View>
            ) : null}
            <View style={[styles.composerCard, composerFocused && styles.composerCardFocused]}>
              {replyTo ? (
                <View style={styles.replyBar}>
                  <View style={styles.replyBarIndicator} />
                  <View style={styles.composerPreviewCopy}>
                    <Text style={styles.replyBarTitle} numberOfLines={1}>
                      {composerReply?.name === "Sen" ? "Kendine yanıt" : `${composerReply?.name || "Kullanıcı"} adlı kişiye yanıt`}
                    </Text>
                    <Text style={styles.replyBarText} numberOfLines={1}>
                      {composerReply?.text}
                    </Text>
                  </View>
                  {composerReply?.image ? <Image source={{ uri: composerReply.image }} style={{ width: 40, height: 40, borderRadius: 6, marginRight: 8 }} /> : null}
                  <TouchableOpacity onPress={() => setReplyTo(null)} accessibilityRole="button" accessibilityLabel="Yanıtı iptal et" style={styles.previewClose}>
                    <Ionicons name="close" size={18} color="#7A8190" />
                  </TouchableOpacity>
                </View>
              ) : null}
              <VoiceRecorderButton
                onRecorded={setPendingAttachment}
                triggerStyle={styles.composerMic}
                disabled={!conversationReady || Boolean(pendingAttachment)}
                renderIdle={(recordButton) => <>
                  {pendingAttachment ? (
                    <View style={styles.attachPreviewRow}>
                      {pendingAttachment.type === "audio" ? (
                        <View style={styles.composerPreviewCopy}>
                          <Text style={styles.attachPreviewTitle}>Sesli mesaj</Text>
                          <VoiceMessage uri={pendingAttachment.uri} />
                        </View>
                      ) : <>
                        <Image source={{ uri: pendingAttachment.uri }} style={styles.attachPreviewImage} />
                        <View style={styles.composerPreviewCopy}>
                          <Text style={styles.attachPreviewTitle}>Fotoğraf hazır</Text>
                          <Text style={styles.attachPreviewText}>Bir mesaj da ekleyebilirsin.</Text>
                        </View>
                      </>}
                      <TouchableOpacity onPress={() => setPendingAttachment(null)} accessibilityRole="button" accessibilityLabel="Eki kaldır" style={styles.previewClose}>
                        <Ionicons name="close" size={18} color="#7A8190" />
                      </TouchableOpacity>
                    </View>
                  ) : null}
                  <View style={styles.composerToolbar}>
                      <TouchableOpacity
                        onPress={pickPhoto}
                        accessibilityRole="button"
                        accessibilityLabel={pendingAttachment?.type === "image" ? "Fotoğrafı değiştir" : "Fotoğraf ekle"}
                        disabled={!conversationReady || pendingAttachment?.type === "audio"}
                        style={[styles.attachBtn, (!conversationReady || pendingAttachment?.type === "audio") && styles.composerToolDisabled]}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="image-outline" size={20} color="#8C8580" />
                      </TouchableOpacity>
                  <MessageComposerInput
                    ref={inputRef}
                    value={input}
                    onChangeText={setInput}
                    onFocus={() => setComposerFocused(true)}
                    onBlur={() => setComposerFocused(false)}
                    editable={conversationReady}
                    accessibilityLabel="Mesaj"
                    placeholder={conversationReady ? "Mesaj yaz…" : "Hazırlanıyor…"}
                    placeholderTextColor="#92908E"
                    style={styles.composerInput}
                  />
                      {recordButton}
                    <TouchableOpacity
                      onPress={() => onSend()}
                      accessibilityRole="button"
                      accessibilityLabel="Mesajı gönder"
                      accessibilityState={{ disabled: !conversationReady || (!input.trim() && !pendingAttachment) }}
                      disabled={!conversationReady || (!input.trim() && !pendingAttachment)}
                      activeOpacity={0.8}
                      style={[styles.sendBtn, (!conversationReady || (!input.trim() && !pendingAttachment)) && styles.sendBtnDisabled]}
                    >
                      <Ionicons name="arrow-up" size={22} color={!conversationReady || (!input.trim() && !pendingAttachment) ? "#9A9DA7" : "#FFFFFF"} />
                    </TouchableOpacity>
                  </View>
                </>}
              />
            </View>
          </View>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  groupMessageContent: { maxWidth: "100%", minWidth: 0 },
  composerCard: { backgroundColor: "#FFFFFF", borderRadius: 28, borderWidth: 1, borderColor: "#E5E1DE", overflow: "hidden" },
  composerCardFocused: { borderColor: "#C99483" },
  composerInput: { fontSize: 16, color: "#292624", paddingHorizontal: 6 },
  composerToolbar: { flexDirection: "row", alignItems: "flex-end", minHeight: 54, paddingVertical: 5, paddingLeft: 4, paddingRight: 5, gap: 0 },
  composerMic: { backgroundColor: "transparent", borderWidth: 0 },
  composerToolDisabled: { opacity: 0.4 },
  composerPreviewCopy: { flex: 1, minWidth: 0 },
  previewClose: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  attachPreviewTitle: { fontSize: 12, fontWeight: "600", color: "#505563", marginBottom: 2 },
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  container: { flex: 1, backgroundColor: "#F8F7F5" },
  headerShell: {
    backgroundColor: "#fff",
    zIndex: 30,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E9E5E1",
  },
  headerProfile: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
    minHeight: 44,
  },
  avatarWrap: { position: "relative" },
  avatarFallback: {
    width: 44, height: 44, borderRadius: 22,
    justifyContent: "center", alignItems: "center", backgroundColor: "#F4E8E2",
  },
  avatarImage: { width: 44, height: 44, borderRadius: 22 },
  avatarInitials: { color: PRIMARY, fontSize: 15, fontWeight: "600" },
  onlineDot: {
    position: "absolute",
    bottom: -1,
    right: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#438362",
    borderWidth: 2,
    borderColor: "#fff",
  },
  headerMeta: { marginLeft: 11, flex: 1, minWidth: 0 },
  headerNameRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  headerName: { fontSize: 16, lineHeight: 21, fontWeight: "600", color: "#282523", flexShrink: 1 },
  headerStatus: { fontSize: 12, lineHeight: 17, fontWeight: "400", color: "#827C77", marginTop: 1 },
  headerStatusOnline: { color: "#438362" },
  headerMenuBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: -1000,
    zIndex: 90,
  },
  headerMenu: {
    position: "absolute",
    top: 64,
    right: 12,
    zIndex: 100,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 6,
    minWidth: 200,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  headerMenuItem: { minHeight: 48, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#F0F1F4" },
  headerMenuText: { fontSize: 15, fontWeight: "600", color: "#111827" },
  messagesScroll: { flex: 1 },
  messagesContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 20 },
  skeletonList: { gap: 12, paddingTop: 4 },
  skeletonRow: { maxWidth: "78%" },
  skeletonRowMine: { alignSelf: "flex-end", alignItems: "flex-end" },
  skeletonRowOther: { alignSelf: "flex-start", alignItems: "flex-start" },
  skeletonBubble: {
    width: 180,
    maxWidth: "100%",
    height: 44,
    borderRadius: 18,
    backgroundColor: "#F3F4F6",
  },
  skeletonMeta: {
    width: 56,
    height: 10,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
    marginTop: 7,
    marginHorizontal: 4,
  },
  loadOlderBtn: { alignSelf: "center", paddingVertical: 8, paddingHorizontal: 14, borderRadius: 14, backgroundColor: "#F3F4F6", marginBottom: 6 },
  loadOlderText: { fontSize: 12, fontWeight: "700", color: PRIMARY },
  dayChipWrap: { alignItems: "center", marginTop: 16, marginBottom: 12 },
  dayChip: {
    fontSize: 11, lineHeight: 16, fontWeight: "500", color: "#827B75",
    backgroundColor: "#EEECE8", paddingHorizontal: 12, paddingVertical: 5,
    borderRadius: 13, overflow: "hidden",
  },
  unreadDivider: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
  unreadDividerLine: { flex: 1, height: 1, backgroundColor: "#F0CFC6" },
  unreadDividerText: { fontSize: 11, fontWeight: "600", color: PRIMARY },
  bubbleDeleted: { backgroundColor: "#F3F4F6", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  bubbleDeletedText: { fontSize: 13, fontStyle: "italic", color: "#9CA3AF" },
  bubbleImage: { padding: 4, overflow: "hidden" },
  messageImage: { width: 220, maxWidth: "100%", height: 220, borderRadius: 18, backgroundColor: "#EAE6E1" },
  bubbleImageCaption: { paddingHorizontal: 8, paddingTop: 6, paddingBottom: 4 },
  linkText: { color: "#2563EB", textDecorationLine: "underline" },
  linkTextMine: { color: "#FFFFFF", textDecorationLine: "underline" },
  tickSent: { color: "#9CA3AF" },
  tickSending: { color: "#9CA3AF" },
  tickFailed: { color: "#DC2626", fontWeight: "700" },
  attachBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  attachPreviewRow: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 10, marginTop: 10, padding: 10, borderRadius: 16, backgroundColor: "#FFFFFF", borderWidth: StyleSheet.hairlineWidth, borderColor: "#E6E7EB" },
  attachPreviewImage: { width: 48, height: 48, borderRadius: 12, backgroundColor: "#E5E7EB" },
  attachPreviewText: { fontSize: 12, lineHeight: 17, color: "#8A909C", marginTop: 3 },
  reportTitle: { fontSize: 15, fontWeight: "800", color: "#111827", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 },
  viewerOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.94)", alignItems: "center", justifyContent: "center" },
  viewerImage: { width: "100%", height: "80%" },
  viewerClose: { position: "absolute", top: 48, right: 20, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  messageWrap: { maxWidth: "82%", minWidth: 0 },
  messageWrapMine: { alignSelf: "flex-end" },
  messageWrapOther: { alignSelf: "flex-start" },
  replyPreviewCopy: { flex: 1, minWidth: 0, gap: 3 },
  replyPreviewImage: { width: 42, height: 42, borderRadius: 6 },
  replyPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 150,
    maxWidth: "100%",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    borderLeftWidth: 2,
  },
  replyPreviewMine: {
    backgroundColor: "rgba(255,255,255,0.15)",
    borderLeftColor: "#F1C8BB",
  },
  replyPreviewOther: {
    backgroundColor: "#F3F4F6",
    borderLeftColor: PRIMARY,
  },
  replyPreviewTitle: { fontSize: 12, lineHeight: 16, fontWeight: "600" },
  replyPreviewTitleMine: { color: "#FFF0E9" },
  replyPreviewTitleOther: { color: PRIMARY },
  replyPreviewText: { fontSize: 12, lineHeight: 17 },
  replyPreviewTextMine: { color: "#FFFFFF" },
  replyPreviewTextOther: { color: "#6B7280" },
  bubble: {
    borderRadius: 22, paddingHorizontal: 15, paddingVertical: 11,
    borderWidth: StyleSheet.hairlineWidth, borderColor: "transparent",
  },
  bubbleMine: { backgroundColor: PRIMARY, borderBottomRightRadius: 7 },
  bubbleOther: { backgroundColor: "#FFFFFF", borderColor: "#E7E2DD", borderBottomLeftRadius: 7 },
  bubbleText: { fontSize: 16, color: "#2D2926", lineHeight: 23 },
  bubbleTextMine: { color: "#FFFFFF" },
  messageTime: {
    fontSize: 10, lineHeight: 15, color: "#938B84", marginTop: 4,
    alignSelf: "flex-start", marginHorizontal: 5, fontVariant: ["tabular-nums"],
  },
  messageTimeMine: { alignSelf: "flex-end" },
  typingWrap: {
    alignSelf: "flex-start",
    marginTop: 12,
    marginLeft: 4,
  },
  typingInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  typingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: PRIMARY,
  },
  typingText: { fontSize: 11, color: "#9CA3AF", fontWeight: "600", marginLeft: 4 },
  longPressAction: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#F0F1F4",
    gap: 12,
  },
  longPressActionText: {
    fontSize: 14.5,
    fontWeight: "500",
    color: "#1F2937",
  },
  replyBar: { flexDirection: "row", alignItems: "center", marginHorizontal: 10, marginTop: 10, paddingLeft: 12, paddingRight: 4, paddingVertical: 4, borderRadius: 14, backgroundColor: "#F2EAE6" },
  replyBarIndicator: {
    width: 3,
    height: 30,
    backgroundColor: PRIMARY,
    borderRadius: 2,
    marginRight: 10,
  },
  replyBarTitle: { fontSize: 11.5, fontWeight: "600", color: PRIMARY },
  replyBarText: { fontSize: 12.5, color: "#6B7280", marginTop: 1 },
  emojiWrap: {
    backgroundColor: "#fff",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
    paddingVertical: 12,
  },
  emojiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 12,
    gap: 4,
    justifyContent: "center",
  },
  emojiBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  inputSection: { flexShrink: 0, backgroundColor: "#F8F7F5", paddingHorizontal: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E9E5E1" },
  composerTypingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  composerTypingDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#F5EDE9",
  },
  composerTypingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: PRIMARY,
  },
  composerTypingText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#9A6B60",
  },
  sendBtn: { width: 44, height: 44, borderRadius: 22, marginLeft: 2, backgroundColor: PRIMARY, justifyContent: "center", alignItems: "center" },
  sendBtnDisabled: { backgroundColor: "#F0EEEB" },
});
