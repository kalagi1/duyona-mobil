import { VoiceMessage, VoiceRecorderButton } from "../components/VoiceMessage";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
  Image,
  Alert,
  ActivityIndicator,
  Linking,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";
import { optimizeImageForUpload } from "../src/lib/optimizeImageUpload";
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
  openOrCreateConversation,
  sendMessage,
  toAbsoluteMedia,
  updateMessagePresence,
} from "../src/services/directMessages";

const PRIMARY = "#A34A38";
const SELF_MESSAGE_DEDUPE_WINDOW_MS = 12000;
const PINNED_KEY = "dm_pinned_conversations";
const ARCHIVED_KEY = "dm_archived_conversations";
const MUTED_KEY = "dm_muted_conversations";
const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
const REPORT_REASONS = [
  "Taciz veya zorbalık",
  "Spam veya reklam",
  "Uygunsuz içerik",
  "Sahte hesap",
  "Diğer",
];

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
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (parts[0]?.[0] || "K").toUpperCase();
};

export default function MessageChatScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const initialConversationId = String(params?.conversationId || "");
  const initialMyUserId = String(params?.myUserId || "");
  const targetUserId = String(params?.targetUserId || "");
  const targetName = String(params?.targetName || "Kullanıcı");
  const targetAvatar = String(params?.targetAvatar || "");
  const targetOnline = String(params?.targetOnline || "0");
  const targetType = inferType(targetName);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const typingStopTimeoutRef = useRef(null);
  const typingHeartbeatRef = useRef(null);
  const typingChannelRef = useRef(null);
  const typingActiveRef = useRef(false);
  const otherTypingClearRef = useRef(null);

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [showMenu, setShowMenu] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [longPressMessageId, setLongPressMessageId] = useState(null);
  const [conversationId, setConversationId] = useState(initialConversationId);
  const [myUserId, setMyUserId] = useState(initialMyUserId);
  const [conversationReady, setConversationReady] = useState(Boolean(initialConversationId));
  const [presence, setPresence] = useState({
    isOnline: targetOnline === "1",
    lastSeenAt: null,
  });
  const [otherUserTyping, setOtherUserTyping] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isArchived, setIsArchived] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [nextBeforeId, setNextBeforeId] = useState(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [peerReadAt, setPeerReadAt] = useState(null);
  const [myPrevReadAt, setMyPrevReadAt] = useState(null);
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [viewerImage, setViewerImage] = useState("");
  const [reportVisible, setReportVisible] = useState(false);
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

    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    let mounted = true;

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
        setConversationId(String(conversation?.id || ""));
        setConversationReady(Boolean(conversation?.id));
      } catch {
        if (mounted) {
          setIsInitialLoading(false);
          Alert.alert("Hata", "Sohbet açılamadı.");
          router.back();
        }
      }
    };

    ensureConversation();

    return () => {
      mounted = false;
    };
  }, [conversationId, myUserId, targetAvatar, targetName, targetOnline, targetType, targetUserId]);

  const loadMessages = useCallback(async () => {
    if (!conversationId) return;
    try {
      const page = await fetchMessagesPage({ conversationId, myUserId });
      // Kullanici eski sayfalari yukledikten sonra imleci en yeni sayfaya geri sarma.
      if (!olderLoadedRef.current) {
        setHasMore(page.hasMore);
        setNextBeforeId(page.nextBeforeId);
      }
      setPeerReadAt(page.peerLastReadAt);
      if (!initialReadRef.current) {
        initialReadRef.current = true;
        setMyPrevReadAt(page.myLastReadAt);
      }
      setMessages((prev) => {
        const server = page.items;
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
      await markConversationRead(conversationId);
    } catch {
      // ag hatasi: eldeki mesajlar korunur
    } finally {
      setIsInitialLoading(false);
    }
  }, [conversationId, myUserId]);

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
    if (!targetUserId) return;
    const data = await fetchUserMessagePresence(targetUserId);
    if (!data) return;
    setPresence({
      isOnline: Boolean(data?.is_online),
      lastSeenAt: data?.last_seen_at || null,
    });
  }, [targetUserId]);

  const publishTypingState = useCallback(async (isTyping) => {
    const channel = typingChannelRef.current;
    if (!channel || !conversationId || !myUserId) return;
    try {
      await channel.publish("typing", {
        userId: String(myUserId),
        conversationId: String(conversationId),
        isTyping: Boolean(isTyping),
      });
    } catch {
      // ignore realtime typing errors
    }
  }, [conversationId, myUserId]);

  useFocusEffect(
    useCallback(() => {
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
          channel = client.channels.get(`dm:conversation:${conversationId}`);
          typingChannelRef.current = channel;
          onRealtimeMessage = (msg) => {
            const data = msg?.data || {};
            const incoming = {
              id: String(data?.id || ""),
              text: String(data?.message || ""),
              senderId: String(data?.user_id || ""),
              mine: String(data?.user_id || "") === myUserId,
              createdAt: data?.created_at || new Date().toISOString(),
              attachmentType: data?.attachment_type || null,
              attachmentUrl: toAbsoluteMedia(data?.attachment_url || data?.attachment_path) || null,
              attachmentName: data?.attachment_name || null,
              isDeleted: false,
              replyToId: data?.reply_to_id ? String(data.reply_to_id) : null,
              replyText: data?.reply_to?.message ? String(data.reply_to.message) : data?.reply_text || null,
              replyMine: data?.reply_to ? String(data.reply_to.user_id || "") === String(myUserId || "") : null,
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
            if (String(incoming.senderId) !== String(myUserId || "")) {
              markConversationRead(conversationId).catch(() => {});
            }
          };
          onTypingEvent = (msg) => {
            const data = msg?.data || {};
            if (String(data?.userId || "") === String(myUserId || "")) return;
            const isTyping = Boolean(data?.isTyping);

            if (otherTypingClearRef.current) {
              clearTimeout(otherTypingClearRef.current);
              otherTypingClearRef.current = null;
            }

            setOtherUserTyping(isTyping);

            if (isTyping) {
              // Karsi taraf "durdu" olayini kaybedersek gosterge sonsuza dek
              // takili kalmasin - heartbeat 3sn, 7sn gelmezse otomatik temizle.
              otherTypingClearRef.current = setTimeout(() => {
                setOtherUserTyping(false);
              }, 7000);
            } else {
              loadPresence().catch(() => {});
            }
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
        clearInterval(refreshTimer);
        setOtherUserTyping(false);
        if (otherTypingClearRef.current) {
          clearTimeout(otherTypingClearRef.current);
          otherTypingClearRef.current = null;
        }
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
          setIsMuted(false);
        }
        return;
      }

      try {
        const [pinnedRaw, archivedRaw, mutedRaw] = await Promise.all([
          AsyncStorage.getItem(PINNED_KEY),
          AsyncStorage.getItem(ARCHIVED_KEY),
          AsyncStorage.getItem(MUTED_KEY),
        ]);
        if (!active) return;
        const pinned = pinnedRaw ? JSON.parse(pinnedRaw) : [];
        const archived = archivedRaw ? JSON.parse(archivedRaw) : [];
        const muted = mutedRaw ? JSON.parse(mutedRaw) : [];
        setIsPinned(Array.isArray(pinned) ? pinned.map(String).includes(key) : false);
        setIsArchived(Array.isArray(archived) ? archived.map(String).includes(key) : false);
        setIsMuted(Array.isArray(muted) ? muted.map(String).includes(key) : false);
      } catch {
        if (!active) return;
        setIsPinned(false);
        setIsArchived(false);
        setIsMuted(false);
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
        setOtherUserTyping(false);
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

  const sortedMessages = useMemo(() => {
    const list = [...messages];
    list.sort((a, b) => {
      const tA = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tA - tB;
    });
    return list;
  }, [messages]);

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
          },
        ];
      });
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m.id === draft.tempId ? { ...m, status: "failed" } : m)),
      );
    }
  };

  const onSend = async () => {
    const text = input.trim();
    const attachment = pendingAttachment;
    if ((!text && !attachment) || !conversationId || !conversationReady) return;

    const pendingReply = replyTo;
    const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const draft = {
      tempId,
      text,
      attachment,
      replyToId: pendingReply?.id || null,
      replyText: pendingReply?.text || null,
      replyMine: pendingReply ? Boolean(pendingReply.mine) : null,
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
        status: "sending",
        draft,
      },
    ]);
    setInput("");
    setPendingAttachment(null);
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

  const submitReport = async (reason) => {
    setReportVisible(false);
    try {
      await apiClient.post(`/users/${targetUserId}/report`, { reason });
      Alert.alert("Teşekkürler", "Şikayetin alındı. İnceleyip gerekeni yapacağız.");
    } catch {
      Alert.alert("Hata", "Şikayet şu an gönderilemedi. Lütfen tekrar dene.");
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

  const replyToMessage = (message) => {
    if (!message) return;
    setReplyTo({
      id: String(message.id),
      text: String(message.text || ""),
      mine: Boolean(message.mine || String(message.senderId || "") === myUserId),
    });
    setLongPressMessageId(null);
    setTimeout(() => inputRef.current?.focus?.(), 80);
  };

  const deleteLocalMessage = (id) => {
    setMessages((prev) => prev.filter((item) => String(item?.id || "") !== String(id || "")));
    setLongPressMessageId(null);
  };

  const openTargetProfile = useCallback(() => {
    setShowMenu(false);
    if (!targetUserId) return;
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
  }, [targetAvatar, targetName, targetType, targetUserId]);

  const toggleConversationPinned = useCallback(async () => {
    const key = String(conversationId || "");
    if (!key) return;
    const next = await persistConversationIds(PINNED_KEY, (current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [key, ...current.filter((item) => item !== key)]
    );
    setIsPinned(next.includes(key));
    setShowMenu(false);
  }, [conversationId, persistConversationIds]);

  const toggleConversationMuted = useCallback(async () => {
    const key = String(conversationId || "");
    if (!key) return;
    const next = await persistConversationIds(MUTED_KEY, (current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [key, ...current]
    );
    const nowMuted = next.includes(key);
    setIsMuted(nowMuted);
    setShowMenu(false);
    Alert.alert("Mesajlar", nowMuted ? "Bu sohbet sessize alındı." : "Bu sohbetin sessizi kaldırıldı.");
  }, [conversationId, persistConversationIds]);

  const archiveCurrentConversation = useCallback(async () => {
    const key = String(conversationId || "");
    if (!key) return;
    const next = await persistConversationIds(ARCHIVED_KEY, (current) =>
      current.includes(key) ? current : [key, ...current]
    );
    setIsArchived(next.includes(key));
    setShowMenu(false);
    router.back();
  }, [conversationId, persistConversationIds]);

  const blockCurrentUser = useCallback(() => {
    if (!targetUserId) return;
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
            router.back();
          } catch {
            Alert.alert("Hata", "Kullanıcı engellenemedi.");
          }
        },
      },
    ]);
  }, [targetUserId]);

  const copyMessage = async (message) => {
    const text = String(message?.text || "");
    setLongPressMessageId(null);
    if (!text) return;
    try {
      const Clipboard = require("expo-clipboard");
      await Clipboard.setStringAsync(text);
      if (Platform.OS === "android" && ToastAndroid?.show) {
        ToastAndroid.show("Mesaj kopyalandı", ToastAndroid.SHORT);
      }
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
              onBackPress={() => router.back()}
              centerTitle={false}
              centerContent={
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={openTargetProfile}
                  style={styles.headerProfile}
                >
                  <View style={styles.avatarWrap}>
                    {targetAvatar ? (
                      <Image source={{ uri: targetAvatar }} style={styles.avatarImage} />
                    ) : (
                      <View style={styles.avatarFallback}>
                        <Text style={styles.avatarInitials}>{getInitials(targetName)}</Text>
                      </View>
                    )}
                    {targetOnline === "1" ? <View style={styles.onlineDot} /> : null}
                  </View>

                  <View style={styles.headerMeta}>
                    <View style={styles.headerNameRow}>
                      <Text style={styles.headerName} numberOfLines={1}>
                        {targetName}
                      </Text>
                    </View>
                    {formatLastSeenLabel(presence.lastSeenAt, presence.isOnline) ? (
                      <Text style={[styles.headerStatus, presence.isOnline ? styles.headerStatusOnline : null]}>
                        {formatLastSeenLabel(presence.lastSeenAt, presence.isOnline)}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              }
              rightContent={
                <AppHeader.IconButton
                  icon="ellipsis-horizontal"
                  onPress={() => setShowMenu((prev) => !prev)}
                  color="#6B7280"
                  chromeless
                />
              }
              backgroundColor="#FFFFFF"
            />

            {showMenu ? (
              <>
                <TouchableOpacity
                  activeOpacity={1}
                  onPress={() => setShowMenu(false)}
                  style={styles.headerMenuBackdrop}
                />
                <View style={styles.headerMenu}>
                  {[
                    { icon: "person", label: "Profili Görüntüle", onPress: openTargetProfile },
                    {
                      icon: isMuted ? "notifications-active" : "notifications-off",
                      label: isMuted ? "Bildirimleri Aç" : "Bildirimleri Kapat",
                      onPress: toggleConversationMuted,
                    },
                    {
                      icon: "push-pin",
                      label: isPinned ? "Sabitlemeyi Kaldır" : "Sohbeti Sabitle",
                      onPress: toggleConversationPinned,
                    },
                    {
                      icon: "archive",
                      label: isArchived ? "Zaten Arşivde" : "Arşivle",
                      onPress: archiveCurrentConversation,
                    },
                    {
                      icon: "flag",
                      label: "Şikayet Et",
                      color: "#EF4444",
                      onPress: () => {
                        setShowMenu(false);
                        setReportVisible(true);
                      },
                    },
                    { icon: "block", label: "Engelle", color: "#EF4444", onPress: blockCurrentUser },
                  ].map((item) => (
                    <TouchableOpacity
                      key={item.label}
                      onPress={item.onPress}
                      style={styles.headerMenuItem}
                    >
                      <MaterialIcons name={item.icon} size={20} color={item.color || "#6B7280"} />
                      <Text style={[styles.headerMenuText, item.color ? { color: item.color } : null]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : null}
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.messagesScroll}
            contentContainerStyle={styles.messagesContent}
            onContentSizeChange={() => {
              if (skipAutoScrollRef.current) {
                skipAutoScrollRef.current = false;
                return;
              }
              scrollRef.current?.scrollToEnd?.({ animated: false });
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
                  const previous = index > 0 ? sortedMessages[index - 1] : null;
                  const mine = Boolean(message?.mine || String(message?.senderId || "") === myUserId);
                  const sameSenderAsPrevious =
                    previous &&
                    Boolean(previous?.mine || String(previous?.senderId || "") === myUserId) === mine;
                  const showDay =
                    !previous || startOfDay(previous?.createdAt) !== startOfDay(message?.createdAt);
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
                    mine &&
                    peerReadAt &&
                    new Date(message?.createdAt).getTime() <= new Date(peerReadAt).getTime();
                  const hasAudio = Boolean(message?.attachmentUrl) && message?.attachmentType === "audio";
                  const hasImage = Boolean(message?.attachmentUrl) && message?.attachmentType === "image";
                  const failed = message?.status === "failed";
                  const sending = message?.status === "sending";

                  return (
                    <View key={String(message?.id || index)}>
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
                      <TouchableOpacity
                        activeOpacity={0.8}
                        delayLongPress={400}
                        onPress={failed ? () => retryMessage(message) : undefined}
                        onLongPress={() => setLongPressMessageId(String(message?.id || ""))}
                        style={[
                          styles.messageWrap,
                          mine ? styles.messageWrapMine : styles.messageWrapOther,
                          { marginTop: sameSenderAsPrevious && !showDay ? 3 : 12 },
                        ]}
                      >
                        {message?.replyText && !message?.isDeleted ? (
                          <View
                            style={[
                              styles.replyPreview,
                              mine ? styles.replyPreviewMine : styles.replyPreviewOther,
                            ]}
                          >
                            <Text
                              style={[
                                styles.replyPreviewTitle,
                                mine ? styles.replyPreviewTitleMine : styles.replyPreviewTitleOther,
                              ]}
                            >
                              {message?.replyMine ? "Sen" : targetName.split(" ")[0]}
                            </Text>
                            <Text
                              style={[
                                styles.replyPreviewText,
                                mine ? styles.replyPreviewTextMine : styles.replyPreviewTextOther,
                              ]}
                              numberOfLines={1}
                            >
                              {message.replyText}
                            </Text>
                          </View>
                        ) : null}

                        {message?.isDeleted ? (
                          <View style={[styles.bubble, styles.bubbleDeleted]}>
                            <Text style={styles.bubbleDeletedText}>Bu mesaj silindi</Text>
                          </View>
                        ) : (
                          <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther, hasImage && styles.bubbleImage]}>
                            {hasAudio ? <VoiceMessage uri={message.attachmentUrl} /> : null}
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
                                  message.text,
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
                              <Text style={styles.tickRead}>{"  ✓✓"}</Text>
                            ) : (
                              <Text style={styles.tickSent}>{"  ✓"}</Text>
                            )
                          ) : null}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </>
            )}

          </ScrollView>

          <Modal
            visible={reportVisible}
            transparent
            animationType="fade"
            onRequestClose={() => setReportVisible(false)}
          >
            <Pressable style={styles.longPressOverlay} onPress={() => setReportVisible(false)}>
              <Pressable style={styles.longPressCard} onPress={() => {}}>
                <Text style={styles.reportTitle}>{targetName.split(" ")[0]} kişisini şikayet et</Text>
                {REPORT_REASONS.map((reason) => (
                  <TouchableOpacity
                    key={reason}
                    onPress={() => submitReport(reason)}
                    style={styles.longPressAction}
                  >
                    <MaterialIcons name="flag" size={20} color="#EF4444" />
                    <Text style={styles.longPressActionText}>{reason}</Text>
                  </TouchableOpacity>
                ))}
              </Pressable>
            </Pressable>
          </Modal>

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
              <View style={styles.viewerClose}>
                <MaterialIcons name="close" size={24} color="#FFFFFF" />
              </View>
            </Pressable>
          </Modal>

          <Modal
            visible={!!longPressMessageId}
            transparent
            animationType="fade"
            onRequestClose={() => setLongPressMessageId(null)}
          >
            <Pressable style={styles.longPressOverlay} onPress={() => setLongPressMessageId(null)}>
              <Pressable style={styles.longPressCard} onPress={() => {}}>
                {(() => {
                  const lp = longPressMessage;
                  const lpMine = Boolean(lp?.mine || String(lp?.senderId || "") === myUserId);
                  const lpFailedOrSending = lp?.status === "failed" || lp?.status === "sending";
                  const items = [];
                  if (lp && !lp.isDeleted && !lpFailedOrSending) {
                    items.push({ icon: "reply", label: "Yanıtla", action: () => replyToMessage(lp) });
                  }
                  if (lp?.text) {
                    items.push({ icon: "content-copy", label: "Kopyala", action: () => copyMessage(lp) });
                  }
                  if (lpFailedOrSending) {
                    items.push({
                      icon: "delete-outline",
                      label: "Mesajı Sil",
                      color: "#EF4444",
                      action: () => deleteLocalMessage(lp?.id),
                    });
                  } else if (lpMine && lp && !lp.isDeleted) {
                    items.push({
                      icon: "delete-outline",
                      label: "Herkesten Sil",
                      color: "#EF4444",
                      action: () => confirmDeleteForEveryone(lp),
                    });
                  }
                  return items;
                })().map((item) => (
                  <TouchableOpacity key={item.label} onPress={item.action} style={styles.longPressAction}>
                    <MaterialIcons name={item.icon} size={20} color={item.color || "#6B7280"} />
                    <Text style={[styles.longPressActionText, item.color ? { color: item.color } : null]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </Pressable>
            </Pressable>
          </Modal>

          {replyTo ? (
            <View style={styles.replyBar}>
              <View style={styles.replyBarIndicator} />
              <View style={{ flex: 1 }}>
                <Text style={styles.replyBarTitle}>
                  {replyTo?.mine ? "Kendine yanıt" : `${targetName.split(" ")[0]} adlı kişiye yanıt`}
                </Text>
                <Text style={styles.replyBarText} numberOfLines={1}>
                  {replyTo?.text}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setReplyTo(null)} style={{ padding: 4 }}>
                <MaterialIcons name="close" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            </View>
          ) : null}

          <View
            style={[
              styles.inputSection,
              { paddingBottom: keyboardVisible ? 12 : Math.max(insets.bottom, 10) + 12 },
            ]}
          >
            {otherUserTyping ? (
              <View style={styles.composerTypingRow}>
                <View style={styles.composerTypingDots}>
                  <View style={styles.composerTypingDot} />
                  <View style={styles.composerTypingDot} />
                  <View style={styles.composerTypingDot} />
                </View>
                <Text style={styles.composerTypingText}>{targetName.split(" ")[0]} yazıyor...</Text>
              </View>
            ) : null}
            {pendingAttachment ? (
              <View style={styles.attachPreviewRow}>
                {pendingAttachment.type === "audio" ? <VoiceMessage uri={pendingAttachment.uri} /> : <Image source={{ uri: pendingAttachment.uri }} style={styles.attachPreviewImage} />}
                <Text style={styles.attachPreviewText} numberOfLines={1}>
                  {pendingAttachment.type === "audio" ? "Ses kaydı hazır" : "Fotoğraf gönderilecek"}
                </Text>
                <TouchableOpacity onPress={() => setPendingAttachment(null)} style={{ padding: 4 }}>
                  <MaterialIcons name="close" size={18} color="#9CA3AF" />
                </TouchableOpacity>
              </View>
            ) : null}
            <View style={styles.inputRow}>
              <VoiceRecorderButton onRecorded={setPendingAttachment} disabled={!conversationReady} />
              <TouchableOpacity onPress={pickPhoto} accessibilityLabel="Fotoğraf gönder" style={styles.attachBtn} activeOpacity={0.8}>
                <MaterialIcons name="photo-library" size={22} color="#6B7280" />
              </TouchableOpacity>
              <View style={styles.inputField}>
                <TextInput
                  ref={inputRef}
                  value={input}
                  onChangeText={setInput}
                  placeholder="Mesaj yaz..."
                  placeholderTextColor="#9CA3AF"
                  multiline
                  style={styles.input}
                />
              </View>
              <TouchableOpacity
                onPress={onSend}
                disabled={!input.trim() && !pendingAttachment}
                style={[
                  styles.sendBtn,
                  !input.trim() && !pendingAttachment ? styles.sendBtnDisabled : null,
                ]}
              >
                <Ionicons name="arrow-up" size={18} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  headerShell: {
    backgroundColor: "#fff",
    zIndex: 30,
  },
  headerProfile: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
  },
  avatarWrap: { position: "relative" },
  avatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E7ECF2",
    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  avatarImage: { width: 40, height: 40, borderRadius: 20 },
  avatarInitials: { color: PRIMARY, fontSize: 14, fontWeight: "800" },
  onlineDot: {
    position: "absolute",
    bottom: -1,
    right: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#22C55E",
    borderWidth: 2,
    borderColor: "#fff",
  },
  headerMeta: { marginLeft: 10, flex: 1 },
  headerNameRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  headerName: { fontSize: 16, fontWeight: "700", color: "#1F2937", flexShrink: 1 },
  headerStatus: { fontSize: 12, fontWeight: "500", color: "#9CA3AF", marginTop: 1 },
  headerStatusOnline: { color: "#22C55E" },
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
  headerMenuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  headerMenuText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#1F2937",
  },
  messagesScroll: { flex: 1 },
  messagesContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10 },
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
  dayChipWrap: { alignItems: "center", marginTop: 14, marginBottom: 2 },
  dayChip: {
    fontSize: 11,
    fontWeight: "700",
    color: "#6B7280",
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: "hidden",
  },
  unreadDivider: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
  unreadDividerLine: { flex: 1, height: 1, backgroundColor: "#F0CFC6" },
  unreadDividerText: { fontSize: 11, fontWeight: "800", color: PRIMARY },
  bubbleDeleted: { backgroundColor: "#F3F4F6", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  bubbleDeletedText: { fontSize: 13, fontStyle: "italic", color: "#9CA3AF" },
  bubbleImage: { padding: 4, overflow: "hidden" },
  messageImage: { width: 220, height: 220, borderRadius: 14, backgroundColor: "#E5E7EB" },
  bubbleImageCaption: { paddingHorizontal: 8, paddingTop: 6, paddingBottom: 4 },
  linkText: { color: "#2563EB", textDecorationLine: "underline" },
  linkTextMine: { color: "#FFFFFF", textDecorationLine: "underline" },
  tickSent: { color: "#9CA3AF" },
  tickRead: { color: "#258CF4", fontWeight: "800" },
  tickSending: { color: "#9CA3AF" },
  tickFailed: { color: "#DC2626", fontWeight: "700" },
  attachBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", marginRight: 6, marginBottom: 14 },
  attachPreviewRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 8 },
  attachPreviewImage: { width: 44, height: 44, borderRadius: 10, backgroundColor: "#E5E7EB" },
  attachPreviewText: { flex: 1, fontSize: 13, color: "#475569", fontWeight: "600" },
  reportTitle: { fontSize: 15, fontWeight: "800", color: "#111827", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 },
  viewerOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.94)", alignItems: "center", justifyContent: "center" },
  viewerImage: { width: "100%", height: "80%" },
  viewerClose: { position: "absolute", top: 48, right: 20, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  messageWrap: { maxWidth: "78%" },
  messageWrapMine: { alignSelf: "flex-end" },
  messageWrapOther: { alignSelf: "flex-start" },
  replyPreview: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 3,
    borderLeftWidth: 3,
  },
  replyPreviewMine: {
    backgroundColor: "rgba(255,255,255,0.15)",
    borderLeftColor: "#E8A090",
  },
  replyPreviewOther: {
    backgroundColor: "#F3F4F6",
    borderLeftColor: PRIMARY,
  },
  replyPreviewTitle: { fontSize: 10.5, fontWeight: "600" },
  replyPreviewTitleMine: { color: "#E8A090" },
  replyPreviewTitleOther: { color: PRIMARY },
  replyPreviewText: { fontSize: 11.5 },
  replyPreviewTextMine: { color: "rgba(255,255,255,0.7)" },
  replyPreviewTextOther: { color: "#6B7280" },
  bubble: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  bubbleMine: {
    backgroundColor: PRIMARY,
    borderTopRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 4,
  },
  bubbleText: { fontSize: 14.5, color: "#1F2937", lineHeight: 20 },
  bubbleTextMine: { color: "#fff" },
  messageTime: {
    fontSize: 10.5,
    color: "#9CA3AF",
    marginTop: 3,
    alignSelf: "flex-start",
    marginHorizontal: 4,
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
  longPressOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
  },
  longPressCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    paddingVertical: 8,
    width: 220,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  longPressAction: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 13,
    gap: 12,
  },
  longPressActionText: {
    fontSize: 14.5,
    fontWeight: "500",
    color: "#1F2937",
  },
  replyBar: {
    backgroundColor: "#fff",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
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
  inputSection: {
    backgroundColor: "#fff",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
    paddingHorizontal: 16,
    paddingTop: 10,
  },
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
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
  },
  inputField: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "#F8F8F8",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#ECECEC",
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 46,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: "#1F2937",
    maxHeight: 100,
    lineHeight: 20,
  },
  sendBtn: {
    marginBottom: 12,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: PRIMARY,
    justifyContent: "center",
    alignItems: "center",
  },
  sendBtnDisabled: {
    backgroundColor: "#E5E7EB",
  },
});
