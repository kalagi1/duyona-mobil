import { EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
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
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBackButton } from "../components/AppHeader";
import FeedPostCard from "../components/FeedPostCard";
import SearchInput from "../components/SearchInput";
import apiClient from "../src/lib/apiClient";
import { normalizeHashtag, fetchHashtagSuggestions, hashtagSearchRoute } from "../src/lib/hashtagSearch";
import { API_CONFIG } from "../src/config/api";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const HISTORY_KEY = "discover_recent_searches";
const DEFAULT_HISTORY = [];
const LEGACY_DEFAULT_HISTORY = ["Dr. Ayşe Yılmaz", "Kaygı Yönetimi", "Grup Terapisi"];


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
    caption: String(post?.caption ?? post?.content ?? ""),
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
  const palette = ["#A34A38", "#7D7167", "#6F8070", "#8B6D61"];
  const sum = String(name)
    .split("")
    .reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return palette[sum % palette.length];
}

export default function DiscoverSearchScreen() {
  const params = useLocalSearchParams();
  const inputRef = useRef(null);
  const [searchText, setSearchText] = useState(() => params.hashtag ? `#${normalizeHashtag(params.hashtag)}` : "");
  const [history, setHistory] = useState(DEFAULT_HISTORY);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userResults, setUserResults] = useState([]);
  const [hashtagFeed, setHashtagFeed] = useState({ tag: null, items: [], status: "loading" });
  const [forcedHashtag, setForcedHashtag] = useState(() => normalizeHashtag(params.hashtag));
  const [currentUserId, setCurrentUserId] = useState(null);
  const [suggestions, setSuggestions] = useState({ query: null, items: [], status: "loading" });
  const [retry, setRetry] = useState(0);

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
        // Sunucu ada gore alfabetik doner; basi eslesenler uste ciksin.
        .map((user) => {
          const startsWord = (value) => String(value || "").toLocaleLowerCase("tr-TR")
            .split(/[\s._-]+/).some((word) => word.startsWith(loweredQuery));
          const name = String(user.name).toLocaleLowerCase("tr-TR");
          const rank = name.startsWith(loweredQuery) ? 0 : startsWord(user.name) ? 1 : startsWord(user.username) ? 2 : 3;
          return { user, rank };
        })
        .sort((a, b) => a.rank - b.rank)
        .map(({ user }) => user)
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

  const hashtagQuery = normalizeHashtag(searchText);
  const hashtagMode = Boolean(forcedHashtag) && hashtagQuery === forcedHashtag;
  const activeHashtag = hashtagMode ? forcedHashtag : "";
  const feedReady = hashtagFeed.tag === activeHashtag;
  const hashtagLoading = hashtagMode && (!feedReady || hashtagFeed.status === "loading");
  const hashtagResults = feedReady ? hashtagFeed.items : [];
  const hashtagError = feedReady && hashtagFeed.status === "error";
  const suggestionMode = searchText.trim().startsWith("#") && !hashtagMode;
  const suggestionsLoading = suggestions.query !== hashtagQuery || suggestions.status === "loading";

  useEffect(() => {
    if (!suggestionMode) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSuggestions({ query: hashtagQuery, items: [], status: "loading" });
      try {
        const items = await fetchHashtagSuggestions(apiClient, hashtagQuery, controller.signal);
        if (!controller.signal.aborted) setSuggestions({ query: hashtagQuery, items, status: "success" });
      } catch {
        if (!controller.signal.aborted) setSuggestions({ query: hashtagQuery, items: [], status: "error" });
      }
    }, 260);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [hashtagQuery, suggestionMode, retry]);

  useEffect(() => {
    if (!hashtagMode || !activeHashtag) return;

    let mounted = true;
    const load = async () => {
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
          setHashtagFeed({ tag: activeHashtag, items: normalizeList(data).map(normalizeFeedPost), status: "success" });
        }
      } catch {
        if (mounted) {
          setHashtagFeed({ tag: activeHashtag, items: [], status: "error" });
        }
      }
    };

    load();
    return () => {
      mounted = false;
    };
  }, [activeHashtag, hashtagMode, retry]);

  const filteredUsers = useMemo(() => userResults, [userResults]);

  const retryHashtagSearch = () => {
    if (suggestionMode) setSuggestions({ query: hashtagQuery, items: [], status: "loading" });
    if (hashtagMode) setHashtagFeed({ tag: activeHashtag, items: [], status: "loading" });
    setRetry(value => value + 1);
  };

  const handleSearchChange = (value) => {
    const next = String(value || "");
    setSearchText(next);
    setForcedHashtag("");
    if (params?.hashtag) router.setParams({ hashtag: undefined });
  };

  const handleSubmitSearch = async () => {
    const q = searchText.trim();
    if (!q) return;
    await addRecentSearch(q);
    Keyboard.dismiss();
    if (q.startsWith("#") && hashtagQuery) {
      setForcedHashtag(hashtagQuery);
      router.setParams({ hashtag: hashtagQuery });
    }
  };

  const openHashtag = async (tag) => {
    await addRecentSearch(`#${tag}`);
    Keyboard.dismiss();
    router.push(hashtagSearchRoute(tag));
  };

  const openPostDetail = (post) => {
    if (!post?.id) return;
    router.push({ pathname: "/post/detail", params: { id: String(post.id) } });
  };

  // Kart bu islemleri almazsa kalbe/kaydet'e basinca dokunus karta duser ve gonderi detayi acilir.
  const patchHashtagPost = (postId, patch) =>
    setHashtagFeed((feed) => ({
      ...feed,
      items: feed.items.map((item) => (String(item.id) === String(postId) ? { ...item, ...patch } : item)),
    }));

  const toggleLikePost = async (postId) => {
    if (!postId) return;
    try {
      const { data } = await apiClient.post(`/posts/${postId}/like`);
      patchHashtagPost(postId, { liked_by_me: Boolean(data?.liked), likes_count: Number(data?.likes_count ?? 0) });
    } catch {
      // ignore
    }
  };

  const toggleSavePost = async (postId) => {
    if (!postId) return;
    try {
      const { data } = await apiClient.post(`/posts/${postId}/save`);
      patchHashtagPost(postId, { saved_by_me: Boolean(data?.saved), saves_count: Number(data?.saves_count ?? 0) });
    } catch {
      // ignore
    }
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
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.searchHeader}>
          <AppBackButton onPress={() => { Keyboard.dismiss(); if (router.canGoBack()) router.back(); else router.replace("/discover"); }} />
          <SearchInput
            containerStyle={styles.searchControl}
            inputRef={inputRef}
            autoFocus={!params.hashtag}
            value={searchText}
            onChangeText={handleSearchChange}
            placeholder="Kişi, uzman veya #hashtag ara..."
            returnKeyType="search"
            onSubmitEditing={handleSubmitSearch}
          />
        </View>

        {searchText.trim().length > 0 ? (
          suggestionMode ? (
            suggestionsLoading ? (
              <View style={styles.centerState}><ActivityIndicator color={PRIMARY} /></View>
            ) : suggestions.status === "error" ? (
              <View style={styles.centerState}>
                <Text style={styles.emptyTitle}>Etiketler yüklenemedi</Text>
                <Text style={styles.emptyText}>Bağlantını kontrol edip tekrar dene.</Text>
                <TouchableOpacity accessibilityRole="button" onPress={retryHashtagSearch} style={styles.retryButton}>
                  <Text style={styles.clearText}>Tekrar dene</Text>
                </TouchableOpacity>
              </View>
            ) : suggestions.items.length ? (
              <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.scrollContent}>
                <View style={styles.resultsHeader}><Text style={styles.resultsTitle}>{hashtagQuery ? "Etiketler" : "Popüler etiketler"}</Text></View>
                <View style={styles.resultsList}>
                  {suggestions.items.map(item => (
                    <TouchableOpacity key={item.tag} accessibilityRole="button" accessibilityLabel={`#${item.tag} etiketini aç`} style={styles.userCard} onPress={() => openHashtag(item.tag)}>
                      <Ionicons name="pricetag-outline" size={24} color={PRIMARY} />
                      <View style={styles.userContent}>
                        <Text style={styles.userName}>#{item.tag}</Text>
                        <Text style={styles.userUsername}>{item.posts_count} gönderi</Text>
                      </View>
                      <MaterialIcons name="chevron-right" size={20} color="#CBD5E1" />
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            ) : (
              <View style={styles.centerState}>
                <Text style={styles.emptyTitle}>{hashtagQuery ? "Etiket bulunamadı" : "Henüz etiket yok"}</Text>
                <Text style={styles.emptyText}>{hashtagQuery ? "Farklı bir etiket veya daha kısa bir kelime dene." : "Herkese açık gönderilerdeki etiketler burada listelenir."}</Text>
              </View>
            )
          ) : hashtagMode ? (
            hashtagLoading ? (
              <View style={styles.centerState}>
                <ActivityIndicator color={PRIMARY} />
              </View>
            ) : hashtagError ? (
              <View style={styles.centerState}>
                <Text style={styles.emptyTitle}>Gönderiler yüklenemedi</Text>
                <Text style={styles.emptyText}>Bağlantını kontrol edip tekrar dene.</Text>
                <TouchableOpacity accessibilityRole="button" onPress={retryHashtagSearch} style={styles.retryButton}>
                  <Text style={styles.clearText}>Tekrar dene</Text>
                </TouchableOpacity>
              </View>
            ) : hashtagResults.length > 0 ? (
              <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false}
                showsVerticalScrollIndicator={false}
                keyboardDismissMode="on-drag"
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[styles.scrollContent, styles.hashtagFeedContent]}
              >
                <View style={[styles.resultsHeader, styles.hashtagResultsHeader]}>
                  <Text style={[styles.resultsTitle, styles.hashtagResultsTitle]}>#{activeHashtag}</Text>
                  <Text style={styles.resultsCount}>{hashtagResults.length} gönderi</Text>
                </View>
                <View style={styles.hashtagList}>
                  {hashtagResults.map((post) => (
                    <FeedPostCard onMediaCommentCountChange={(id, delta) => setHashtagFeed(feed => ({ ...feed, items: feed.items.map(item => String(item.id) === String(id) ? { ...item, comments_count: Math.max(0, Number(item.comments_count || 0) + delta) } : item) }))} mediaPosts={hashtagResults}
                      key={`hashtag-post-${post?.id}`}
                      post={post}
                      currentUserId={currentUserId}
                      onProfilePress={() => openPostProfile(post)}
                      onCommentsPress={() => openPostDetail(post)}
                      onLikePress={toggleLikePost}
                      onSavePress={toggleSavePost}
                      onOpenLikers={() => openPostDetail(post)}
                      onMorePress={openPostDetail}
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
            <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.scrollContent]}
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
                            {String(user.name || "K").charAt(0).toLocaleUpperCase("tr-TR")}
                          </Text>
                        )}
                      </View>
                      <View style={styles.userContent}>
                        <Text style={styles.userName} numberOfLines={1}>{user.name}</Text>
                        <Text style={styles.userUsername} numberOfLines={1}>@{user.username}</Text>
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
          <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scrollContent]}>
            {history.length > 0 ? (
              <View style={styles.historySection}>
                <View style={styles.historyHeader}>
                  <Text style={styles.sectionTitle}>Son Aramalar</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Son aramaları temizle" onPress={() => saveHistory([])} activeOpacity={0.75} hitSlop={8}>
                    <Text style={styles.clearText}>Temizle</Text>
                  </TouchableOpacity>
                </View>
                {history.map((item, index) => (
                  <TouchableOpacity
                    key={`${item}-${index}`}
                    activeOpacity={0.8}
                    onPress={() => {
                      handleSearchChange(item);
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
                      accessibilityRole="button" accessibilityLabel={`${item} aramasını kaldır`}
                      onPress={event => { event.stopPropagation(); deleteHistoryItem(index); }}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      activeOpacity={0.7}
                    >
                      <MaterialIcons name="close" size={18} color="#94A3B8" />
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {!history.length && <View style={styles.searchIntro}>
              <View style={styles.searchIntroIcon}><Ionicons name="search-outline" size={26} color={PRIMARY} /></View>
              <Text style={styles.searchIntroTitle}>Duyona’da keşfet</Text>
              <Text style={styles.searchIntroText}>Kişileri ve uzmanları isimleriyle, gönderileri #etiket ile bul.</Text>
            </View>}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  searchHeader: { width: "100%", maxWidth: 760, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#ECE7E2" },
  retryButton: { paddingHorizontal: 20, paddingVertical: 14, marginTop: 10 },
  searchControl: { flex: 1, width: "auto", minWidth: 0 },
  searchIntro: { paddingHorizontal: 36, paddingVertical: 40, alignItems: "center", gap: 12 },
  searchIntroIcon: { width: 58, height: 58, borderRadius: 19, backgroundColor: "#F7EEE8", alignItems: "center", justifyContent: "center", marginBottom: 4 },
  searchIntroTitle: { fontSize: 19, fontWeight: "600", letterSpacing: -0.4, color: "#352C28" },
  searchIntroText: { maxWidth: 300, fontSize: 13, lineHeight: 21, color: "#8B7C72", textAlign: "center" },
  safe: { flex: 1, backgroundColor: BG },
  container: { flex: 1, backgroundColor: BG },
  hashtagFeedSurface: { backgroundColor: "#FFFFFF" },
  scrollContent: { width: "100%", maxWidth: 760, alignSelf: "center", paddingTop: 20, paddingBottom: 0 },
  hashtagFeedContent: { paddingBottom: 0 },
  resultsHeader: { paddingHorizontal: 20, marginBottom: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  resultsTitle: { fontSize: 14, fontWeight: "600", color: "#34302C", flexShrink: 1 },
  hashtagResultsHeader: { paddingHorizontal: 16 },
  hashtagResultsTitle: { color: PRIMARY },
  resultsCount: { fontSize: 11, color: "#8D8983" },
  resultsList: { paddingHorizontal: 20 },
  hashtagList: { paddingHorizontal: 16 },
  userCard: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#EBE8E3" },
  userAvatarFallback: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  userAvatar: { width: "100%", height: "100%" },
  userAvatarLetter: { fontSize: 18, fontWeight: "600" },
  userContent: { flex: 1, minWidth: 0 },
  userName: { fontSize: 14, fontWeight: "600", color: "#34302C" },
  userUsername: { fontSize: 12, color: "#8D8983", marginTop: 3 },
  centerState: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  emptyTitle: { ...EMPTY_TITLE, color: "#6F6962", marginTop: 12 },
  emptyText: { ...EMPTY_DESCRIPTION, color: "#8D8983", marginTop: 6 },
  historySection: { paddingHorizontal: 20, paddingBottom: 24 },
  historyHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  sectionTitle: { fontSize: 16, fontWeight: "600", letterSpacing: -0.3, color: "#34302C" },
  clearText: { fontSize: 12, fontWeight: "500", color: PRIMARY },
  historyRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 60, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#EFEBE6", gap: 14 },
  historyLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 },
  historyIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "#F7F2EE", alignItems: "center", justifyContent: "center" },
  historyText: { fontSize: 13, color: "#6F6962", flex: 1 },
});
