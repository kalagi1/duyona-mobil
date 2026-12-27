import { EMPTY_TITLE } from "../src/theme/emptyState";
import FeedPostCard from "../components/FeedPostCard";

import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,

  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import ProfilePostTabs from "../components/ProfilePostTabs";
import { useFeedHeaderScroll } from "../src/hooks/useFeedHeaderScroll";
import apiClient from "../src/lib/apiClient";

import { getPostCategoryLabel } from "../src/lib/postClassification";



const BG = "#FFFFFF";
const PRIMARY = "#A34A38";
const CATEGORIES = [
  { key: "all", label: "Hepsi" },
  { key: "thoughts", label: "Düşünceler" },
  { key: "poems", label: "Şiirler" },
  { key: "posts", label: "Gönderiler", icons: ["images-outline", "images"] },
  { key: "books", label: "Kitap Notları" },
  { key: "audio", label: "Ses" },
];

const normalizeList = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  const keys = ["items", "data", "results", "posts"];
  for (const key of keys) {
    if (Array.isArray(raw?.[key])) return raw[key];
  }
  return [];
};



export default function DiscoverLikedScreen() {
  const [activeCategory, setActiveCategory] = useState("all");
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState([]);

  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const scrollRef = useRef(null);
  const mounted = useRef(false);
  const feedHeader = useFeedHeaderScroll(activeCategory);

  const load = useCallback(async () => {

      try {
        const { data } = await apiClient.get("/posts", {
          params: { per_page: 40, feed_scope: "discover", public_only: 1 },
        });
        const normalized = normalizeList(data)
          .filter((post) => {
            const hasId = post?.id !== undefined && post?.id !== null;
            const hasUser = Boolean(post?.user?.id || post?.user?.name);
            const hasContent =
              Boolean(String(post?.caption || "").trim()) ||
              Boolean(String(post?.title || "").trim()) ||
              (Array.isArray(post?.media) && post.media.length > 0);
            return hasId && hasUser && hasContent;
          })
          .map((post) => ({
            ...post,
            category: getPostCategoryLabel(post),
          }))
          .sort((a, b) => Number(b?.likes_count || 0) - Number(a?.likes_count || 0));
        if (mounted.current) {
          setPosts(normalized);
          setError(false);
        }
      } catch {
        if (mounted.current) setError(true);
      } finally {
        if (mounted.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
  }, []);

  useEffect(() => {
    mounted.current = true;
    // State updates in load run after the asynchronous API request completes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    return () => { mounted.current = false; };
  }, [load]);

  const refresh = () => {
    setRefreshing(true);
    load();
  };

  // Kart bu islemleri almazsa kalbe/kaydet'e basinca dokunus karta duser ve gonderi detayi acilir.
  const toggleLikePost = useCallback(async (postId) => {
    if (!postId) return;
    try {
      const { data } = await apiClient.post(`/posts/${postId}/like`);
      setPosts((prev) =>
        prev.map((item) =>
          String(item.id) === String(postId)
            ? { ...item, liked_by_me: Boolean(data?.liked), likes_count: Number(data?.likes_count ?? item.likes_count ?? 0) }
            : item
        )
      );
    } catch {
      // ignore
    }
  }, []);

  const toggleSavePost = useCallback(async (postId) => {
    if (!postId) return;
    try {
      const { data } = await apiClient.post(`/posts/${postId}/save`);
      setPosts((prev) =>
        prev.map((item) =>
          String(item.id) === String(postId)
            ? { ...item, saved_by_me: Boolean(data?.saved), saves_count: Number(data?.saves_count ?? item.saves_count ?? 0) }
            : item
        )
      );
    } catch {
      // ignore
    }
  }, []);

  const filtered = useMemo(() => {
    if (activeCategory === "all") return posts;
    const category = CATEGORIES.find((item) => item.key === activeCategory);
    return posts.filter((item) => item.category === category?.label);
  }, [activeCategory, posts]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.container}>
        <View style={styles.headerWrap}>
          <Animated.View style={feedHeader.style}>
            <AppHeader
              title="En Çok Beğenilenler"
              showBack
              onBackPress={() => router.back()}
              bordered={false}
              contentStyle={styles.headerContent}
              leftSlotStyle={styles.headerSlot}
              rightSlotStyle={styles.headerSlot}
            />
          </Animated.View>
          <ProfilePostTabs
            centered
            tabs={CATEGORIES}
            activeTab={activeCategory}
            onChange={(key) => {
              if (key === activeCategory) return;
              scrollRef.current?.scrollTo({ y: 0, animated: false });
              setActiveCategory(key);
            }}
          />
        </View>

        {loading ? (
          <View style={styles.centerState}>
            <SnakeLoader />
          </View>
        ) : (
          <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false}
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
            onScroll={({ nativeEvent }) => feedHeader.onScroll(nativeEvent)}
            scrollEventThrottle={16}
            refreshControl={<SnakeRefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={PRIMARY} />}
          >
            {error ? (
              <TouchableOpacity style={styles.errorState} onPress={refresh} accessibilityRole="button">
                <Text style={styles.emptyTitle}>İçerikler yüklenemedi. Tekrar dene.</Text>
              </TouchableOpacity>
            ) : null}
            {filtered.map((item) => (
              <FeedPostCard onMediaCommentCountChange={(id, delta) => setPosts(items => items.map(item => String(item.id) === String(id) ? { ...item, comments_count: Math.max(0, Number(item.comments_count || 0) + delta) } : item))} mediaPosts={filtered} key={String(item.id)} post={item}
                onProfilePress={() => router.push({ pathname: "/appointment/detail", params: { id: String(item?.user?.id || item?.user_id) } })}
                onLikePress={toggleLikePost}
                onSavePress={toggleSavePost}
              />
            ))}

            {!filtered.length && !error ? (
              <View style={styles.centerState}>
                <MaterialIcons name="favorite-border" size={52} color="#CBD5E1" />
                <Text style={styles.emptyTitle}>Henüz içerik yok</Text>
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  container: { flex: 1, backgroundColor: BG },
  headerWrap: { backgroundColor: BG, zIndex: 20 },
  headerContent: { minHeight: 52, height: 52 },
  headerSlot: { minHeight: 52 },
  content: {
    flexGrow: 1,
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  errorState: { alignItems: "center", padding: 20 },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  emptyTitle: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: "700",
    color: "#94a3b8",
   ...EMPTY_TITLE },
});
