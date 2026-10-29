import { MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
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
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import SearchInput from "../components/SearchInput";
import {
  deleteConversation,
  fetchConversationRequests,
  fetchConversations,
  fetchCurrentUser,
  formatMessageTime,
  markAllConversationsRead,
  markConversationRead,
} from "../src/services/directMessages";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const PINNED_KEY = "dm_pinned_conversations";
const ARCHIVED_KEY = "dm_archived_conversations";
const REQUESTS_SEEN_KEY = "dm_requests_seen_at";

const getInitials = (name) => {
  const cleaned = String(name || "K")
    .replace(/Dr\.\s*|Psk\.\s*/gi, "")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (parts[0]?.[0] || "K").toUpperCase();
};

const inferConversationType = (item) => {
  const role = String(item?.participant?.role || "").toLowerCase();
  const name = String(item?.participant?.name || "").toLowerCase();
  if (role.includes("psychologist") || role.includes("psikolog") || name.startsWith("psk.") || name.startsWith("dr.")) {
    return "psikolog";
  }
  if (role.includes("support") || name.includes("destek")) {
    return "destek";
  }
  return "kullanici";
};

const avatarColorFor = (type, index) => {
  const palette = ["#0EA5E9", "#8B5CF6", "#EC4899", "#F59E0B", "#10B981", "#6366F1"];
  if (type === "psikolog") return PRIMARY;
  if (type === "destek") return "#6366F1";
  return palette[index % palette.length];
};

function MessageRow({ item, index, pinned, onPress, onLongPress }) {
  const unread = Number(item?.unreadCount || 0) > 0;
  const type = inferConversationType(item);
  const avatarColor = avatarColorFor(type, index + 2);

  return (
    <TouchableOpacity
      activeOpacity={0.55}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      style={[styles.row, unread && styles.rowUnread]}
    >
      {unread ? <View style={styles.unreadRail} /> : null}

      <View style={styles.rowAvatarBox}>
        {item?.participant?.avatar_url ? (
          <Image source={{ uri: item.participant.avatar_url }} style={styles.rowAvatarImage} />
        ) : (
          <View style={[styles.rowAvatarFallback, { backgroundColor: avatarColor }]}>
            {type === "destek" ? (
              <MaterialIcons name="support-agent" size={25} color="#fff" />
            ) : (
              <Text style={styles.rowAvatarInitials}>{getInitials(item?.participant?.name)}</Text>
            )}
          </View>
        )}
        {item?.isOnline ? <View style={styles.rowOnlineDot} /> : null}
      </View>

      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text style={[styles.rowName, unread && styles.rowNameUnread]} numberOfLines={1}>
            {item?.participant?.name || "Kullanıcı"}
          </Text>
          <View style={styles.rowTopMeta}>
            {pinned ? <MaterialIcons name="push-pin" size={12} color="#9CA3AF" /> : null}
            <Text style={[styles.rowTime, unread && styles.rowTimeUnread]}>
              {formatMessageTime(item?.lastMessageAt)}
            </Text>
          </View>
        </View>

        <View style={styles.rowBottom}>
          {type === "psikolog" && !unread ? (
            <MaterialIcons name="done-all" size={14} color="#9CA3AF" style={{ marginRight: 4 }} />
          ) : null}
          <Text style={[styles.rowPreview, unread && styles.rowPreviewUnread]} numberOfLines={1}>
            {item?.lastMessage || "Sohbet başlatmak için dokun."}
          </Text>
          {unread ? (
            <View style={styles.rowUnreadBadge}>
              <Text style={styles.rowUnreadBadgeText}>{Number(item.unreadCount || 0)}</Text>
            </View>
          ) : null}
        </View>
      </View>

      <MaterialIcons name="chevron-right" size={18} color="#D1D5DB" style={{ marginLeft: 4 }} />
    </TouchableOpacity>
  );
}

export default function MessagesListScreen() {
  const insets = useSafeAreaInsets();
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [requests, setRequests] = useState([]);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [requestsSeenAt, setRequestsSeenAt] = useState(0);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [pinnedIds, setPinnedIds] = useState([]);
  const [archivedIds, setArchivedIds] = useState([]);
  const [longPressConversation, setLongPressConversation] = useState(null);
  const loadingRef = useRef(false);
  const searchRef = useRef(null);
  const listRef = useRef(null);

  const toggleSearch = useCallback(() => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (!next) {
        setSearch("");
      } else {
        setMenuOpen(false);
        setTimeout(() => searchRef.current?.focus?.(), 120);
      }
      return next;
    });
  }, []);

  const loadStoredIds = useCallback(async () => {
    try {
      const [pinnedRaw, archivedRaw, seenRaw] = await Promise.all([
        AsyncStorage.getItem(PINNED_KEY),
        AsyncStorage.getItem(ARCHIVED_KEY),
        AsyncStorage.getItem(REQUESTS_SEEN_KEY),
      ]);
      setRequestsSeenAt(Number(seenRaw) || 0);
      const pinnedParsed = pinnedRaw ? JSON.parse(pinnedRaw) : [];
      const archivedParsed = archivedRaw ? JSON.parse(archivedRaw) : [];
      setPinnedIds(Array.isArray(pinnedParsed) ? pinnedParsed.map((x) => String(x)) : []);
      setArchivedIds(Array.isArray(archivedParsed) ? archivedParsed.map((x) => String(x)) : []);
    } catch {
      setPinnedIds([]);
      setArchivedIds([]);
    }
  }, []);

  const persistPinnedIds = useCallback((next) => {
    setPinnedIds(next);
    AsyncStorage.setItem(PINNED_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const persistArchivedIds = useCallback((next) => {
    setArchivedIds(next);
    AsyncStorage.setItem(ARCHIVED_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const loadData = useCallback(async (silent = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    if (!silent) setLoading(true);
    try {
      const currentUser = await fetchCurrentUser();
      setMe(currentUser);
      const [conversationList, requestList] = await Promise.all([
        fetchConversations(currentUser?.id),
        fetchConversationRequests(currentUser?.id),
      ]);
      setConversations(Array.isArray(conversationList) ? conversationList : []);
      setRequests(Array.isArray(requestList) ? requestList : []);
      setLoadError(false);
    } catch {
      // Hata durumunda eldeki liste korunur; bos "Mesaj yok" ekrani gosterilmez.
      if (!silent) setLoadError(true);
    } finally {
      loadingRef.current = false;
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadStoredIds();
  }, [loadStoredIds]);

  // Liste acilinca konusmalar OTOMATIK okundu yapilmaz: bir sohbet acilinca o sohbet
  // okundu olur (openChat). Liste acikken yeni mesajlar 10 sn'de bir sessizce yenilenir.
  useFocusEffect(
    useCallback(() => {
      loadStoredIds();
      loadData(false);
      const refreshTimer = setInterval(() => loadData(true), 10000);
      return () => clearInterval(refreshTimer);
    }, [loadData, loadStoredIds])
  );

  const openChat = useCallback(
    async (item) => {
      if (!item?.id || !item?.participant?.id) return;
      setConversations((prev) =>
        prev.map((conversation) =>
          String(conversation?.id || "") === String(item.id)
            ? { ...conversation, unreadCount: 0 }
            : conversation
        )
      );
      router.push({
        pathname: "/messages/chat",
        params: {
          conversationId: String(item.id),
          targetUserId: String(item.participant.id),
          targetName: String(item.participant.name || "Kullanıcı"),
          targetAvatar: String(item.participant.avatar_url || item.participant.profile_image || ""),
          myUserId: String(me?.id || ""),
          targetOnline: item?.isOnline ? "1" : "0",
        },
      });
      markConversationRead(item.id).catch(() => {});
    },
    [me?.id]
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData(true);
  }, [loadData]);

  const visibleConversations = useMemo(() => {
    const query = search.trim().toLowerCase();
    let list = conversations.filter((item) => !archivedIds.includes(String(item?.id || "")));


    if (query) {
      list = list.filter((item) => {
        const name = String(item?.participant?.name || "").toLowerCase();
        const last = String(item?.lastMessage || "").toLowerCase();
        return name.includes(query) || last.includes(query);
      });
    }

    return list;
  }, [archivedIds, conversations, search]);

  const archivedConversations = useMemo(
    () => conversations.filter((item) => archivedIds.includes(String(item?.id || ""))),
    [archivedIds, conversations]
  );

  const pinnedConversations = useMemo(
    () => visibleConversations.filter((item) => pinnedIds.includes(String(item?.id || ""))),
    [pinnedIds, visibleConversations]
  );

  const otherConversations = useMemo(
    () => visibleConversations.filter((item) => !pinnedIds.includes(String(item?.id || ""))),
    [pinnedIds, visibleConversations]
  );


  // Istekler ekrani acilinca "goruldu" sayilir; sadece o zamandan sonra gelen istekler nokta yakar.
  const newRequestCount = useMemo(
    () =>
      requests.filter((item) => {
        const t = item?.lastMessageAt ? new Date(item.lastMessageAt).getTime() : 0;
        return t > requestsSeenAt;
      }).length,
    [requests, requestsSeenAt]
  );

  const visibleRequests = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("tr-TR");
    if (!query) return requests;
    return requests.filter((item) =>
      [item?.participant?.name, item?.participant?.username, item?.lastMessage]
        .some((value) => String(value || "").toLocaleLowerCase("tr-TR").includes(query))
    );
  }, [requests, search]);

  const showRequests = useCallback(() => {
    setRequestsOpen(true);
    setMenuOpen(false);
    const now = Date.now();
    setRequestsSeenAt(now);
    AsyncStorage.setItem(REQUESTS_SEEN_KEY, String(now)).catch(() => {});
  }, []);

  useEffect(() => {
    if (requestsOpen) listRef.current?.scrollTo({ y: 0, animated: true });
  }, [requestsOpen]);

  const togglePinned = useCallback(
    (conversationId) => {
      const key = String(conversationId || "");
      if (!key) return;
      const next = pinnedIds.includes(key)
        ? pinnedIds.filter((id) => id !== key)
        : [key, ...pinnedIds.filter((id) => id !== key)];
      persistPinnedIds(next);
      setLongPressConversation(null);
    },
    [persistPinnedIds, pinnedIds]
  );

  const archiveConversation = useCallback(
    (conversationId) => {
      const key = String(conversationId || "");
      if (!key) return;
      if (archivedIds.includes(key)) return;
      persistArchivedIds([key, ...archivedIds]);
      setLongPressConversation(null);
    },
    [archivedIds, persistArchivedIds]
  );

  const unarchiveConversation = useCallback(
    (conversationId) => {
      const key = String(conversationId || "");
      persistArchivedIds(archivedIds.filter((id) => id !== key));
    },
    [archivedIds, persistArchivedIds]
  );

  const markOneRead = useCallback(async (conversationId) => {
    const key = String(conversationId || "");
    if (!key) return;
    setConversations((prev) =>
      prev.map((item) =>
        String(item?.id || "") === key ? { ...item, unreadCount: 0 } : item
      )
    );
    try {
      await markConversationRead(key);
    } catch {
      // okundu bilgisi sonraki yenilemede duzelir
    }
    setLongPressConversation(null);
  }, []);

  const deleteOne = useCallback(
    (conversationId) => {
      const key = String(conversationId || "");
      if (!key) return;
      Alert.alert("Sohbeti Sil", "Bu sohbeti silmek istediğine emin misin?", [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Sil",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteConversation(key);
            } catch {
              setLongPressConversation(null);
              Alert.alert("Silinemedi", "Sohbet şu an silinemedi. Lütfen tekrar dene.");
              return;
            }
            setConversations((prev) => prev.filter((item) => String(item?.id || "") !== key));
            persistArchivedIds(archivedIds.filter((id) => id !== key));
            persistPinnedIds(pinnedIds.filter((id) => id !== key));
            setLongPressConversation(null);
          },
        },
      ]);
    },
    [archivedIds, persistArchivedIds, persistPinnedIds, pinnedIds]
  );

  const markAllRead = useCallback(async () => {
    setMenuOpen(false);
    setConversations((prev) => prev.map((item) => ({ ...item, unreadCount: 0 })));
    setRequests((prev) => prev.map((item) => ({ ...item, unreadCount: 0 })));
    try {
      await markAllConversationsRead();
    } catch {
      Alert.alert("Okundu işaretlenemedi", "İşlem şu an tamamlanamadı. Lütfen tekrar dene.");
    }
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <StatusBar
        style="dark"
        backgroundColor={BG}
        translucent={false}
      />
      <View style={styles.container}>
        <View style={styles.headerShell}>
          <AppHeader
            title="Mesajlar"
            showBack
            onBackPress={() => router.back()}
            rightContent={
              <View style={styles.headerActions}>
                <AppHeader.IconButton
                  icon={searchOpen ? "close" : "search-outline"}
                  onPress={toggleSearch}
                  color={searchOpen ? PRIMARY : "#5E6472"}
                  chromeless
                />
                <View style={styles.headerActionWrap}>
                  <AppHeader.IconButton
                    icon="ellipsis-horizontal"
                    onPress={() => {
                      setMenuOpen((prev) => !prev);
                      setSearchOpen(false);
                    }}
                    color={menuOpen ? PRIMARY : "#5E6472"}
                    chromeless
                  />
                  {newRequestCount > 0 ? <View style={styles.headerActionDot} /> : null}
                </View>
              </View>
            }
          />
        </View>

        {menuOpen ? (
          <>
            <Pressable style={styles.dropdownBackdrop} onPress={() => setMenuOpen(false)} />
            <View style={styles.dropdownMenu}>
              {[
                {
                  icon: "done-all",
                  label: "Tümünü Okundu İşaretle",
                  active: false,
                  onPress: markAllRead,
                },
                {
                  icon: "archive",
                  label: "Sohbet Arşivi",
                  active: false,
                  onPress: () => {
                    setMenuOpen(false);
                    router.push("/messages/archive");
                  },
                },
                {
                  icon: "mail",
                  label: `İstekler${newRequestCount > 0 ? ` (${newRequestCount} yeni)` : ""}`,
                  active: false,
                  onPress: showRequests,
                },
                {
                  icon: "edit",
                  label: "Yeni Mesaj",
                  active: false,
                  onPress: () => {
                    setMenuOpen(false);
                    router.push("/messages/new");
                  },
                },
              ].map((item) => (
                <TouchableOpacity
                  key={item.label}
                  onPress={() => {
                    setMenuOpen(false);
                    item.onPress?.();
                  }}
                  style={styles.dropdownItem}
                >
                  <MaterialIcons
                    name={item.icon}
                    size={20}
                    color={item.active ? PRIMARY : "#6B7280"}
                  />
                  <Text style={[styles.dropdownText, item.active && styles.dropdownTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        ) : null}

        {requests.length > 0 || requestsOpen ? (
          <TouchableOpacity
            style={styles.requestsBanner}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`${requests.length} mesaj isteği`}
            accessibilityState={{ expanded: requestsOpen }}
            onPress={() => requestsOpen ? setRequestsOpen(false) : showRequests()}
          >
            <View style={styles.requestsIcon}>
              <MaterialIcons name="mark-email-unread" size={22} color={PRIMARY} />
            </View>
            <View style={styles.requestsBannerBody}>
              <Text style={styles.requestsTitle}>Mesaj istekleri</Text>
              <Text style={styles.requestsSubtitle}>
                {requestsOpen ? "Listeyi gizlemek için dokun" : `${requests.length} mesaj isteği seni bekliyor`}
              </Text>
            </View>
            <View style={styles.requestsBadge}>
              <Text style={styles.requestsBadgeText}>{requests.length}</Text>
            </View>
            <MaterialIcons name={requestsOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"} size={22} color={PRIMARY} />
          </TouchableOpacity>
        ) : null}

        {searchOpen ? (
          <View style={styles.searchWrap}>
            <SearchInput
              inputRef={searchRef}
              value={search}
              onChangeText={setSearch}
              placeholder="Kişi veya mesaj ara..."
              fieldStyle={styles.searchField}
              iconColor="#9AA3B2"
              clearIconColor="#9AA3B2"
              placeholderTextColor="#9AA3B2"
            />
          </View>
        ) : null}


        {loading ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={PRIMARY} />
        ) : (
          <ScrollView
            ref={listRef}
            style={styles.list}
            alwaysBounceVertical
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 20 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[PRIMARY]}
                tintColor={PRIMARY}
              />
            }
          >
            {requestsOpen ? (
              <View style={styles.requestsList}>
                <Text style={styles.requestsInfo}>
                  Yanıt yazdığında mesaj isteği sohbetlerine taşınır.
                </Text>
                {visibleRequests.length ? visibleRequests.map((item, index) => (
                  <MessageRow
                    key={`request-${item.id}`}
                    item={item}
                    index={index}
                    pinned={false}
                    onPress={() => openChat(item)}
                  />
                )) : (
                  <Text style={styles.requestsInfo}>
                    {search.trim() ? "Aramana uygun mesaj isteği bulunamadı." : "Bekleyen mesaj isteğin yok."}
                  </Text>
                )}
                <View style={styles.sectionDivider} />
                <View style={styles.sectionHeader}>
                  <MaterialIcons name="chat" size={13} color="#9CA3AF" />
                  <Text style={styles.sectionHeaderText}>Sohbetler</Text>
                </View>
              </View>
            ) : null}

            {!search.trim() ? (
              <>
                <TouchableOpacity
                  onPress={() => setArchivedOpen((prev) => !prev)}
                  activeOpacity={0.6}
                  style={styles.archiveRow}
                >
                  <View style={styles.archiveRowIcon}>
                    <MaterialIcons name="archive" size={18} color="#6B7280" />
                  </View>
                  <Text style={styles.archiveRowText}>Arşivlenmiş Sohbetler</Text>
                  <MaterialIcons
                    name={archivedOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"}
                    size={22}
                    color="#9CA3AF"
                  />
                </TouchableOpacity>

                {archivedOpen ? (
                  archivedConversations.length > 0 ? (
                    <View style={styles.archivedList}>
                      {archivedConversations.map((item, index) => (
                        <View key={`archived-${item.id}`}>
                          <MessageRow
                            item={item}
                            index={index}
                            pinned={pinnedIds.includes(String(item?.id || ""))}
                            onPress={() => openChat(item)}
                            onLongPress={() => setLongPressConversation(item)}
                          />
                          <TouchableOpacity
                            onPress={() => unarchiveConversation(item?.id)}
                            style={styles.unarchiveBtn}
                          >
                            <Text style={styles.unarchiveBtnText}>Arşivden Çıkar</Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View style={styles.archiveEmpty}>
                      <MaterialIcons name="archive" size={28} color="#D1D5DB" />
                      <Text style={styles.archiveEmptyText}>Henüz arşivlenmiş sohbet yok</Text>
                    </View>
                  )
                ) : null}
              </>
            ) : null}

            {visibleConversations.length === 0 && loadError && conversations.length === 0 ? (
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconBox}>
                  <MaterialIcons name="cloud-off" size={32} color={PRIMARY} />
                </View>
                <Text style={styles.emptyTitle}>Mesajlar yüklenemedi</Text>
                <Text style={styles.emptySub}>İnternet bağlantını kontrol edip tekrar dene.</Text>
                <TouchableOpacity style={styles.retryBtn} onPress={() => loadData(false)}>
                  <Text style={styles.retryBtnText}>Tekrar Dene</Text>
                </TouchableOpacity>
              </View>
            ) : visibleConversations.length === 0 ? (
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconBox}>
                  <MaterialIcons
                    name={search.trim() ? "search-off" : "forum"}
                    size={32}
                    color={PRIMARY}
                  />
                </View>
                <Text style={styles.emptyTitle}>{search.trim() ? "Sonuç bulunamadı" : "Mesaj yok"}</Text>
                <Text style={styles.emptySub}>
                  {search.trim() ? "Farklı bir arama deneyin" : "Bu kategoride mesaj bulunmuyor"}
                </Text>
              </View>
            ) : (
              <>
                {pinnedConversations.length > 0 ? (
                  <>
                    <View style={styles.sectionHeader}>
                      <MaterialIcons name="push-pin" size={13} color="#9CA3AF" />
                      <Text style={styles.sectionHeaderText}>Sabitlenmiş</Text>
                    </View>
                    {pinnedConversations.map((item, index) => (
                      <MessageRow
                        key={`pinned-${item.id}`}
                        item={item}
                        index={index}
                        pinned
                        onPress={() => openChat(item)}
                        onLongPress={() => setLongPressConversation(item)}
                      />
                    ))}
                    {otherConversations.length > 0 ? <View style={styles.sectionDivider} /> : null}
                  </>
                ) : null}

                {otherConversations.length > 0 ? (
                  <>
                    {pinnedConversations.length > 0 ? (
                      <View style={styles.sectionHeader}>
                        <MaterialIcons name="chat" size={13} color="#9CA3AF" />
                        <Text style={styles.sectionHeaderText}>Tüm Mesajlar</Text>
                      </View>
                    ) : null}
                    {otherConversations.map((item, index) => (
                      <MessageRow
                        key={`msg-${item.id}`}
                        item={item}
                        index={index + pinnedConversations.length}
                        pinned={false}
                        onPress={() => openChat(item)}
                        onLongPress={() => setLongPressConversation(item)}
                      />
                    ))}
                  </>
                ) : null}
              </>
            )}
          </ScrollView>
        )}

        <Modal
          visible={!!longPressConversation}
          transparent
          animationType="fade"
          onRequestClose={() => setLongPressConversation(null)}
        >
          <View style={styles.longPressOverlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setLongPressConversation(null)}
            />
            <Pressable style={[styles.longPressSheet, { paddingBottom: Math.max(insets.bottom, 20) }]} onPress={() => {}}>
              <View style={styles.sheetHandleWrap}>
                <View style={styles.sheetHandle} />
              </View>

              {longPressConversation ? (
                <View style={styles.longPressHeader}>
                  <View
                    style={[
                      styles.longPressAvatar,
                      {
                        backgroundColor: avatarColorFor(
                          inferConversationType(longPressConversation),
                          0
                        ),
                      },
                    ]}
                  >
                    {longPressConversation?.participant?.avatar_url ? (
                      <Image
                        source={{ uri: longPressConversation.participant.avatar_url }}
                        style={styles.longPressAvatarImage}
                      />
                    ) : inferConversationType(longPressConversation) === "destek" ? (
                      <MaterialIcons name="support-agent" size={22} color="#fff" />
                    ) : (
                      <Text style={styles.longPressAvatarInitials}>
                        {getInitials(longPressConversation?.participant?.name)}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.longPressName}>{longPressConversation?.participant?.name || "Kullanıcı"}</Text>
                    <Text style={styles.longPressPreview} numberOfLines={1}>
                      {longPressConversation?.lastMessage || "Sohbet başlatmak için dokun."}
                    </Text>
                  </View>
                </View>
              ) : null}

              {[
                {
                  icon: "push-pin",
                  label: pinnedIds.includes(String(longPressConversation?.id || ""))
                    ? "Sabitlemeyi Kaldır"
                    : "Sohbeti Sabitle",
                  onPress: () => togglePinned(longPressConversation?.id),
                },
                {
                  icon: "done-all",
                  label: "Okundu Olarak İşaretle",
                  onPress: () => markOneRead(longPressConversation?.id),
                },
                {
                  icon: "archive",
                  label: "Arşivle",
                  onPress: () => archiveConversation(longPressConversation?.id),
                },
                {
                  icon: "delete-outline",
                  label: "Sil",
                  color: "#EF4444",
                  onPress: () => deleteOne(longPressConversation?.id),
                },
              ].map((item) => (
                <TouchableOpacity
                  key={item.label}
                  onPress={item.onPress}
                  style={styles.longPressAction}
                >
                  <MaterialIcons name={item.icon} size={20} color={item.color || "#6B7280"} />
                  <Text style={[styles.longPressActionText, item.color && { color: item.color }]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </Pressable>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  requestsBanner: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 16, marginTop: 4, marginBottom: 12, padding: 12, borderRadius: 16, backgroundColor: "#FBF2EE", borderWidth: 1, borderColor: "#F1DDD4" },
  requestsIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: "#F4E1D8", alignItems: "center", justifyContent: "center" },
  requestsBannerBody: { flex: 1 },
  requestsTitle: { fontSize: 14, fontWeight: "700", color: PRIMARY },
  requestsSubtitle: { fontSize: 12, color: "#92736A", marginTop: 3 },
  requestsBadge: { minWidth: 25, height: 25, paddingHorizontal: 7, borderRadius: 13, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center" },
  requestsBadgeText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  requestsList: { paddingTop: 4 },
  requestsInfo: { paddingHorizontal: 20, paddingVertical: 12, fontSize: 12, lineHeight: 18, color: "#8B909B" },
  safe: { flex: 1, backgroundColor: BG },
  container: { flex: 1, backgroundColor: BG },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 8,
    paddingBottom: 0,
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerActionWrap: { position: "relative" },
  headerActionDot: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: PRIMARY,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D8DDE7",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#121826",
  },
  headerPill: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#D8DDE7",
    backgroundColor: "#FFFFFF",
  },
  headerActionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  dropdownBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
  },
  dropdownMenu: {
    position: "absolute",
    top: 72,
    right: 16,
    zIndex: 30,
    backgroundColor: "#fff",
    borderRadius: 18,
    paddingVertical: 8,
    minWidth: 220,
    borderWidth: 1,
    borderColor: "#EEF2F7",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 22,
    elevation: 5,
  },
  dropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  dropdownText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#121826",
    flex: 1,
  },
  dropdownTextActive: {
    color: PRIMARY,
  },
  dropdownBadge: {
    backgroundColor: PRIMARY,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  dropdownBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#fff",
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  searchField: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 14,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    color: "#121826",
  },
  list: {
    flex: 1,
    backgroundColor: "#fff",
  },
  archiveRow: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 6,
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EEF2F7",
  },
  archiveRowIcon: {
    width: 36,
    height: 36,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
    justifyContent: "center",
    alignItems: "center",
  },
  archiveRowText: {
    flex: 1,
    marginLeft: 12,
    fontSize: 14,
    fontWeight: "600",
    color: "#6B7280",
  },
  archivedList: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EEF2F7",
    overflow: "hidden",
  },
  unarchiveBtn: {
    alignSelf: "flex-start",
    marginLeft: 88,
    marginBottom: 12,
    marginTop: -4,
    borderRadius: 10,
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  unarchiveBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6B7280",
  },
  archiveEmpty: {
    backgroundColor: "#FFFFFF",
    paddingVertical: 20,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  archiveEmptyText: {
    fontSize: 13,
    color: "#9CA3AF",
    marginTop: 8,
    textAlign: "center",
  },
  retryBtn: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: PRIMARY,
  },
  retryBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  emptyBox: {
    alignItems: "center",
    paddingTop: 86,
  },
  emptyIconBox: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: "#FFF4EE",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    color: "#121826",
    fontSize: 17,
    fontWeight: "800",
  },
  emptySub: {
    color: "#98A2B3",
    fontSize: 13,
    marginTop: 6,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 6,
  },
  sectionHeaderText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#9CA3AF",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: "#F3F4F6",
    marginHorizontal: 20,
    marginVertical: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: "transparent",
  },
  rowUnread: {
    backgroundColor: "#FFF9F6",
  },
  unreadRail: {
    position: "absolute",
    left: 0,
    top: 14,
    bottom: 14,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: PRIMARY,
  },
  rowAvatarBox: {
    position: "relative",
  },
  rowAvatarFallback: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: "center",
    alignItems: "center",
  },
  rowAvatarImage: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#E5E7EB",
  },
  rowAvatarInitials: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  rowOnlineDot: {
    position: "absolute",
    bottom: -1,
    right: -1,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: "#22C55E",
    borderWidth: 2.5,
    borderColor: "#fff",
  },
  rowVerifiedBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: PRIMARY,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  rowBody: {
    flex: 1,
    marginLeft: 14,
  },
  rowTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rowName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#121826",
    flex: 1,
    marginRight: 8,
  },
  rowNameUnread: {
    fontWeight: "800",
  },
  rowTopMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rowTime: {
    fontSize: 12,
    color: "#98A2B3",
    fontWeight: "500",
  },
  rowTimeUnread: {
    color: PRIMARY,
    fontWeight: "600",
  },
  rowBottom: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  rowPreview: {
    flex: 1,
    fontSize: 13,
    color: "#98A2B3",
    fontWeight: "400",
  },
  rowPreviewUnread: {
    color: "#475467",
    fontWeight: "600",
  },
  rowUnreadBadge: {
    backgroundColor: PRIMARY,
    borderRadius: 11,
    minWidth: 22,
    height: 22,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 6,
    marginLeft: 10,
    marginTop: 2,
  },
  rowUnreadBadgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
  },
  longPressOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  longPressSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  sheetHandleWrap: {
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 8,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E5E7EB",
  },
  longPressHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  longPressAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  longPressAvatarImage: {
    width: "100%",
    height: "100%",
  },
  longPressAvatarInitials: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  longPressName: {
    fontSize: 16,
    fontWeight: "800",
    color: "#121826",
  },
  longPressPreview: {
    fontSize: 12,
    color: "#9CA3AF",
    marginTop: 1,
  },
  longPressAction: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
  },
  longPressActionText: {
    fontSize: 14.5,
    fontWeight: "600",
    color: "#121826",
  },
});
