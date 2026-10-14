import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import FeedPostCard from "../components/FeedPostCard";
import SearchInput from "../components/SearchInput";
import apiClient from "../src/lib/apiClient";
import { API_CONFIG } from "../src/config/api";

const PRIMARY = "#A34A38";
const BG = "#F6F7F9";
const HISTORY_KEY = "discover_recent_searches";
const DEFAULT_HISTORY = [];
const LEGACY_DEFAULT_HISTORY = ["Dr. Ayşe Yılmaz", "Kaygı Yönetimi", "Grup Terapisi"];

const DISCOVER_CARDS = [
  {
    id: "liked",
    title: "En Çok Beğenilenler",
    subtitle: "Popüler Gönderiler",
    icon: "favorite",
    color: "#e11d48",
    route: "/discover/liked",
  },
  {
    id: "games",
    title: "Oyunlar",
    subtitle: "Zihnini Dinlendir",
    icon: "sports-esports",
    color: "#7c3aed",
    route: "/games",
  },
  {
    id: "quotes",
    title: "Günün Sözü",
    subtitle: '"Her gün yeni bir başlangıçtır."',
    icon: "format-quote",
    color: "#0891b2",
    route: "/discover/quotes",
  },
  {
    id: "updates",
    title: "Hikayemiz",
    subtitle: "Duyona'yı Keşfet",
    icon: "new-releases",
    color: "#ea580c",
    route: "/discover/updates",
  },
];

function normalizeHashtag(value) {
  return String(Array.isArray(value) ? value[0] : value || "")
    .trim()
    .replace(/^#+/, "")
    .replace(/[^\p{L}\p{N}_]/gu, "");
}

function normalizeList(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  const keys = ["items", "data", "results", "users"];
  for (const key of keys) {
    if (Array.isArray(raw?.[key])) return raw[key];
  }
  return [];
}

function normalizeFeedPost(post) {
  return {
    ...post,
    caption: String(post?.caption ?? post?.content ?? "").trim(),
    likes_count: Number(post?.likes_count ?? post?.like_count ?? 0),
    comments_count: Number(
      post?.comments_count ??
        post?.comment_count ??
        post?.commentsCount ??
        post?.commentCount ??
        (Array.isArray(post?.comments) ? post.comments.length : undefined) ??
        (Array.isArray(post?.comments?.data) ? post.comments.data.length : undefined) ??
        0
    ),
    saves_count: Number(post?.saves_count ?? post?.save_count ?? 0),
    liked_by_me: Boolean(post?.liked_by_me ?? post?.liked ?? false),
    saved_by_me: Boolean(post?.saved_by_me ?? post?.saved ?? false),
    created_at: post?.created_at || post?.post_time || post?.updated_at || null,
    updated_at: post?.updated_at || post?.created_at || post?.post_time || null,
    images: Array.isArray(post?.images) ? post.images : [],
  };
}

function toMediaUrl(raw) {
  if (!raw) return null;
  const value = String(raw);
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  const cleaned = value.replace(/^\/+/, "");
  const baseFront =
    API_CONFIG.FRONT_URL ||
    (API_CONFIG.BASE_URL ? API_CONFIG.BASE_URL.replace(/\/api\/?$/, "/") : "");
  if (cleaned.startsWith("storage/")) return `${baseFront}${cleaned}`;
  return `${baseFront}storage/${cleaned}`;
}

function getAccentFromName(name = "") {
  const palette = ["#A34A38", "#7C3AED", "#0891B2", "#E11D48", "#16A34A", "#EA580C", "#2563EB"];
  const sum = String(name)
    .split("")
    .reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return palette[sum % palette.length];
}

export default function DiscoverScreen() {
  const params = useLocalSearchParams();
  const { width } = useWindowDimensions();
  const inputRef = useRef(null);
  const [searchText, setSearchText] = useState("");
  const [history, setHistory] = useState(DEFAULT_HISTORY);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userResults, setUserResults] = useState([]);
  const [hashtagLoading, setHashtagLoading] = useState(false);
  const [hashtagResults, setHashtagResults] = useState([]);
  const [forcedHashtag, setForcedHashtag] = useState("");
  const [currentUserId, setCurrentUserId] = useState(null);

  useEffect(() => {
    const nextHashtag = normalizeHashtag(params?.hashtag);
    if (!nextHashtag) return;
    setForcedHashtag(nextHashtag);
    setSearchText(`#${nextHashtag}`);
  }, [params?.hashtag]);

  useEffect(() => {
    (async () => {
      try {
        const rawUser = await AsyncStorage.getItem("user");
        const parsedUser = rawUser ? JSON.parse(rawUser) : null;
        if (parsedUser?.id) {
          setCurrentUserId(parsedUser.id);
        }
        const raw = await AsyncStorage.getItem(HISTORY_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (Array.isArray(parsed) && parsed.length) {
          const filtered = parsed
            .filter(
              (item) =>
                !LEGACY_DEFAULT_HISTORY.some(
                  (legacy) =>
                    String(legacy).toLocaleLowerCase("tr-TR") ===
                    String(item).toLocaleLowerCase("tr-TR")
                )
            )
            .slice(0, 5);
          setHistory(filtered);
          if (filtered.length !== parsed.length) {
            await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(filtered));
          }
        }
      } catch {
        // ignore storage read errors
      }
    })();
  }, []);

  const saveHistory = async (nextList) => {
    const next = nextList.slice(0, 5);
    setHistory(next);
    try {
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // ignore storage write errors
    }
  };

  const addRecentSearch = async (text) => {
    const clean = String(text || "").trim();
    if (!clean) return;
    const next = [clean, ...history.filter((item) => item.toLowerCase() !== clean.toLowerCase())];
    await saveHistory(next);
  };

  const deleteHistoryItem = async (index) => {
    await saveHistory(history.filter((_, idx) => idx !== index));
  };

  useEffect(() => {
    const q = searchText.trim();
    if (!q || q.startsWith("#")) {
      setUserResults([]);
      setUsersLoading(false);
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setUsersLoading(true);
      const requests = [
        () => apiClient.get("/users/search", { params: { q } }),
        () => apiClient.get("/psychologists", { params: { q } }),
      ];

      let merged = [];
      for (const run of requests) {
        try {
          const res = await run();
          const list = normalizeList(res?.data);
          if (list.length) merged = [...merged, ...list];
        } catch {
          // try next endpoint
        }
      }

      const seen = new Set();
      const loweredQuery = q.toLocaleLowerCase("tr-TR");
      const normalized = merged
        .map((item) => item?.user || item)
        .map((user) => ({
          id: String(user?.id || ""),
          name: user?.name || user?.full_name || "Kullanıcı",
          username: user?.username || `user${user?.id || ""}`,
          role: user?.role || "user",
          bio: user?.bio || user?.about || user?.specialization || "",
          profile_image: user?.profile_image || user?.avatar_url || user?.profile_photo || "",
          accent: getAccentFromName(user?.name || user?.username || ""),
        }))
        .filter((user) => user.id && !seen.has(user.id) && seen.add(user.id))
        .filter((user) => {
          const haystacks = [user.name, user.username]
            .filter(Boolean)
            .map((value) => String(value).toLocaleLowerCase("tr-TR"));
          return haystacks.some((value) => value.includes(loweredQuery));
        })
        .slice(0, 8);

      if (active) {
        setUserResults(normalized);
        setUsersLoading(false);
      }
    }, 260);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchText]);

  const activeHashtag = useMemo(() => {
    const q = searchText.trim();
    if (q.startsWith("#")) return normalizeHashtag(q);
    return forcedHashtag;
  }, [forcedHashtag, searchText]);

  const hashtagMode = Boolean(activeHashtag);

  useEffect(() => {
    if (!hashtagMode || !activeHashtag) {
      setHashtagResults([]);
      setHashtagLoading(false);
      return;
    }

    let mounted = true;
    const load = async () => {
      setHashtagLoading(true);
      try {
        const { data } = await apiClient.get("/posts", {
          params: {
            feed_scope: "hashtag",
            public_only: 1,
            hashtag: activeHashtag,
            per_page: 30,
          },
        });
        if (mounted) {
          setHashtagResults(normalizeList(data).map(normalizeFeedPost));
        }
      } catch {
        if (mounted) setHashtagResults([]);
      } finally {
        if (mounted) setHashtagLoading(false);
      }
    };

    load();
    return () => {
      mounted = false;
    };
  }, [activeHashtag, hashtagMode]);

  const filteredUsers = useMemo(() => userResults, [userResults]);
  const cardWidth = (width - 52) / 2;

  const handleSearchChange = (value) => {
    const next = String(value || "");
    setSearchText(next);
    if (!next.trim().startsWith("#")) {
      setForcedHashtag("");
      if (params?.hashtag) {
        router.setParams({ hashtag: undefined });
      }
    }
  };

  const handleSubmitSearch = async () => {
    const q = searchText.trim();
    if (!q) return;
    await addRecentSearch(q);
    Keyboard.dismiss();
  };

  const openPostDetail = (post) => {
    if (!post?.id) return;
    router.push({ pathname: "/post/detail", params: { id: String(post.id) } });
  };

  const openPostProfile = (post) => {
    const user = post?.user;
    if (!user?.id) return;
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(user.id),
        role: String(user?.role || "user"),
        name: String(user?.name || ""),
        username: String(user?.username || ""),
        profile_image: String(user?.profile_image || user?.avatar_url || ""),
        avatar_url: String(user?.avatar_url || user?.profile_image || ""),
      },
    });
  };

  const openUser = async (user) => {
    await addRecentSearch(user?.name || user?.username || "");
    Keyboard.dismiss();
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(user?.id || ""),
        role: String(user?.role || "user"),
        name: String(user?.name || ""),
        username: String(user?.username || ""),
        profile_image: String(user?.profile_image || ""),
        avatar_url: String(user?.profile_image || ""),
      },
    });
  };

  return (
    <SafeAreaView
      style={[styles.safe, hashtagMode && styles.hashtagFeedSurface]}
      edges={["top", "left", "right"]}
    >
      <View style={[styles.container, hashtagMode && styles.hashtagFeedSurface]}>
        <AppHeader title="Arama" showBack onBackPress={() => router.back()} backgroundColor="#FFFFFF" />

        <View style={styles.searchWrap}>
          <SearchInput
            inputRef={inputRef}
            value={searchText}
            onChangeText={handleSearchChange}
            placeholder="Kişi, uzman veya #hashtag ara..."
            returnKeyType="search"
            onSubmitEditing={handleSubmitSearch}
            iconColor={PRIMARY}
          />
        </View>

        {searchText.trim().length > 0 ? (
          hashtagMode ? (
            hashtagLoading ? (
              <View style={styles.centerState}>
                <ActivityIndicator color={PRIMARY} />
              </View>
            ) : hashtagResults.length > 0 ? (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[styles.scrollContent, styles.hashtagFeedContent]}
              >
                <View style={[styles.resultsHeader, styles.hashtagResultsHeader]}>
                  <Text style={[styles.resultsTitle, styles.hashtagResultsTitle]}>#{activeHashtag}</Text>
                  <Text style={styles.resultsCount}>{hashtagResults.length} gönderi</Text>
                </View>
                <View style={styles.hashtagList}>
                  {hashtagResults.map((post) => (
                    <FeedPostCard
                      key={`hashtag-post-${post?.id}`}
                      post={post}
                      currentUserId={currentUserId}
                      onProfilePress={() => openPostProfile(post)}
                      onCommentsPress={() => openPostDetail(post)}
                      onOpenLikers={() => openPostDetail(post)}
                      onMorePress={() => openPostDetail(post)}
                    />
                  ))}
                </View>
              </ScrollView>
            ) : (
              <View style={styles.centerState}>
                <MaterialIcons name="tag" size={56} color="#CBD5E1" />
                <Text style={styles.emptyTitle}>Bu etiket için içerik yok</Text>
                <Text style={styles.emptyText}>#{activeHashtag} etiketiyle henüz herkese açık gönderi bulunamadı</Text>
              </View>
            )
          ) : usersLoading ? (
            <View style={styles.centerState}>
              <ActivityIndicator color={PRIMARY} />
            </View>
          ) : filteredUsers.length > 0 ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollContent}
            >
              <View style={styles.resultsHeader}>
                <Text style={styles.resultsTitle}>Kişiler</Text>
                <Text style={styles.resultsCount}>{filteredUsers.length} sonuç</Text>
              </View>
              <View style={styles.resultsList}>
                {filteredUsers.map((user) => {
                  const avatar = toMediaUrl(user.profile_image);
                  return (
                    <TouchableOpacity
                      key={`${user.id}-${user.username}`}
                      activeOpacity={0.84}
                      onPress={() => openUser(user)}
                      style={styles.userCard}
                    >
                      <View style={[styles.userAvatarFallback, { backgroundColor: `${user.accent}14` }]}>
                        {avatar ? (
                          <Image source={{ uri: avatar }} style={styles.userAvatar} />
                        ) : (
                          <Text style={[styles.userAvatarLetter, { color: user.accent }]}>
                            {String(user.name || "K").charAt(0).toUpperCase()}
                          </Text>
                        )}
                      </View>
                      <View style={styles.userContent}>
                        <Text style={styles.userName}>{user.name}</Text>
                        <Text style={styles.userUsername}>@{user.username}</Text>
                      </View>
                      <MaterialIcons name="chevron-right" size={20} color="#CBD5E1" />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          ) : (
            <View style={styles.centerState}>
              <MaterialIcons name="search-off" size={56} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>Sonuç bulunamadı</Text>
              <Text style={styles.emptyText}>Farklı bir isim veya kullanıcı adı dene</Text>
            </View>
          )
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {history.length > 0 ? (
              <View style={styles.historySection}>
                <View style={styles.historyHeader}>
                  <Text style={styles.sectionTitle}>Son Aramalar</Text>
                  <TouchableOpacity onPress={() => saveHistory([])} activeOpacity={0.75}>
                    <Text style={styles.clearText}>Temizle</Text>
                  </TouchableOpacity>
                </View>
                {history.map((item, index) => (
                  <TouchableOpacity
                    key={`${item}-${index}`}
                    activeOpacity={0.8}
                    onPress={() => {
                      setSearchText(item);
                      inputRef.current?.focus();
                    }}
                    style={styles.historyRow}
                  >
                    <View style={styles.historyLeft}>
                      <View style={styles.historyIcon}>
                        <Ionicons name="time-outline" size={20} color={PRIMARY} />
                      </View>
                      <Text style={styles.historyText}>{item}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => deleteHistoryItem(index)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      activeOpacity={0.7}
                    >
                      <MaterialIcons name="close" size={18} color="#94A3B8" />
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            <View style={styles.discoverSection}>
              <Text style={styles.sectionTitle}>Keşfet</Text>
              <View style={styles.cardsGrid}>
                {DISCOVER_CARDS.map((card) => (
                  <TouchableOpacity
                    key={card.id}
                    activeOpacity={0.88}
                    onPress={() => router.push(card.route)}
                    style={[
                      styles.discoverCard,
                      { width: cardWidth, backgroundColor: card.color, shadowColor: card.color },
                    ]}
                  >
                    <View style={styles.cardBubbleTop} />
                    <View style={styles.cardBubbleBottom} />
                    <View style={styles.cardIconWrap}>
                      <MaterialIcons name={card.icon} size={26} color="#fff" />
                    </View>
                    <View>
                      <Text style={styles.cardTitle}>{card.title}</Text>
                      <Text style={styles.cardSubtitle}>{card.subtitle}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: BG,
  },
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  hashtagFeedSurface: {
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    color: "#1E293B",
    marginRight: 40,
  },
  searchWrap: {
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: "#1E293B",
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  hashtagFeedContent: {
    paddingBottom: 22,
  },
  resultsHeader: {
    paddingHorizontal: 20,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  resultsTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#94A3B8",
  },
  hashtagResultsHeader: {
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  hashtagResultsTitle: {
    color: "#64748B",
  },
  resultsCount: {
    fontSize: 12,
    fontWeight: "500",
    color: "#CBD5E1",
  },
  resultsList: {
    paddingHorizontal: 20,
    gap: 10,
  },
  hashtagList: {
    paddingHorizontal: 16,
    gap: 0,
  },
  hashtagCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  hashtagCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  hashtagBadge: {
    backgroundColor: "#FFF3EC",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  hashtagBadgeText: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "800",
  },
  hashtagAuthor: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 6,
  },
  hashtagCaption: {
    fontSize: 14,
    lineHeight: 21,
    color: "#475569",
  },
  hashtagMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
  },
  hashtagMetaText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#94A3B8",
  },
  hashtagMetaDot: {
    marginHorizontal: 8,
    color: "#CBD5E1",
  },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    backgroundColor: "#fff",
    borderRadius: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  userAvatarFallback: {
    width: 50,
    height: 50,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  userAvatar: {
    width: "100%",
    height: "100%",
  },
  userAvatarLetter: {
    fontSize: 20,
    fontWeight: "800",
  },
  userContent: {
    flex: 1,
  },
  userName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  userUsername: {
    fontSize: 12,
    color: "#94A3B8",
    fontWeight: "500",
    marginTop: 1,
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#94A3B8",
    marginTop: 12,
  },
  emptyText: {
    fontSize: 13,
    color: "#CBD5E1",
    marginTop: 4,
  },
  historySection: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
  },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1E293B",
  },
  clearText: {
    fontSize: 13,
    fontWeight: "600",
    color: PRIMARY,
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 4,
    borderRadius: 14,
  },
  historyLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    flex: 1,
  },
  historyIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: `${PRIMARY}14`,
    alignItems: "center",
    justifyContent: "center",
  },
  historyText: {
    fontSize: 15,
    fontWeight: "500",
    color: "#1E293B",
    flex: 1,
  },
  discoverSection: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  cardsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 16,
  },
  discoverCard: {
    aspectRatio: 1,
    borderRadius: 24,
    overflow: "hidden",
    padding: 16,
    justifyContent: "space-between",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  cardBubbleTop: {
    position: "absolute",
    top: -20,
    right: -20,
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  cardBubbleBottom: {
    position: "absolute",
    bottom: -30,
    left: -20,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  cardIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#fff",
    marginBottom: 4,
    letterSpacing: 0.2,
  },
  cardSubtitle: {
    fontSize: 11,
    color: "rgba(255,255,255,0.72)",
    fontWeight: "500",
    lineHeight: 15,
  },
});
