import { EMPTY_LAYOUT } from "../src/theme/emptyState";
import { router } from "expo-router";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import FeedPostCard from "../components/FeedPostCard";
import { EmptyState, PRIMARY, SearchField, SectionCard } from "./_settingsShared";
import apiClient from "../src/lib/apiClient";

function SkeletonBlock({ style, animatedStyle }) {
  return <Animated.View style={[styles.skeletonBlock, animatedStyle, style]} />;
}

export default function SavedPostsScreen() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [items, setItems] = useState([]);
  const skeletonPulse = useRef(new Animated.Value(0.55)).current;

  const skeletonAnimatedStyle = useMemo(() => ({ opacity: skeletonPulse }), [skeletonPulse]);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const { data } = await apiClient.get("/posts/saved");
      setItems(Array.isArray(data) ? data : []);
    } catch {
      setItems([]);
    } finally {
      if (silent) setRefreshing(false);
      else setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) => {
      const caption = String(item?.caption || "").toLowerCase();
      const title = String(item?.title || "").toLowerCase();
      const name = String(item?.user?.name || "").toLowerCase();
      return caption.includes(term) || title.includes(term) || name.includes(term);
    });
  }, [items, query]);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(skeletonPulse, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(skeletonPulse, {
          toValue: 0.55,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [skeletonPulse]);

  const toggleLikePost = async (postId) => {
    if (!postId) return;
    try {
      const { data } = await apiClient.post(`/posts/${postId}/like`);
      setItems((prev) =>
        prev.map((item) =>
          item.id === postId
            ? { ...item, liked_by_me: data?.liked, likes_count: data?.likes_count }
            : item
        )
      );
    } catch {
      // ignore
    }
  };

  const toggleSavePost = async (postId) => {
    if (!postId) return;
    try {
      const { data } = await apiClient.post(`/posts/${postId}/save`);
      if (data?.saved) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === postId ? { ...item, saved_by_me: true, saves_count: Number(data?.saves_count ?? item.saves_count ?? 0) } : item
          )
        );
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== postId));
    } catch {
      // ignore
    }
  };

  const openPostDetail = (post) => {
    if (!post?.id) return;
    router.push({ pathname: "/post/detail", params: { id: String(post.id) } });
  };

  const openProfile = (post) => {
    const userId = post?.user?.id || post?.user_id;
    if (!userId) return;
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(userId),
        role: String(post?.user?.role || "user"),
        name: String(post?.user?.name || ""),
        profile_image: String(post?.user?.profile_image || ""),
        avatar_url: String(post?.user?.avatar_url || ""),
      },
    });
  };

  const renderSkeletonFeed = () => (
    <View style={styles.feedList}>
      {Array.from({ length: 3 }).map((_, index) => (
        <SectionCard key={`saved-skeleton-${index}`} style={styles.skeletonCard}>
          <View style={styles.skeletonHeader}>
            <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonAvatar} />
            <View style={styles.skeletonHeaderText}>
              <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonLineMd} />
              <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonLineSm} />
            </View>
          </View>
          <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonMedia} />
          <View style={styles.skeletonFooter}>
            <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonLineLg} />
            <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonLineMd} />
          </View>
        </SectionCard>
      ))}
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Kaydedilen Gönderiler"
          subtitle="Daha sonra dönmek istediklerin"
          showBack
          onBackPress={() => router.back()}
          centerTitle={false}
          bordered
          backgroundColor="#FFFFFF"
          iconButtonStyle={styles.headerIconButton}
          titleStyle={styles.headerTitle}
          subtitleStyle={styles.headerSubtitle}
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={PRIMARY} />
        }
      >
        <View style={styles.searchWrap}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Gönderi veya kullanıcı ara..." />
        </View>

        {loading ? (
          renderSkeletonFeed()
        ) : filtered.length === 0 ? (
          <SectionCard style={styles.emptyCard}>
            <EmptyState
              icon="bookmark-outline"
              title={query.trim() ? "Sonuç bulunamadı" : "Kaydedilen gönderi yok"}
              text={
                query.trim()
                  ? "Farklı bir arama deneyebilir veya tüm kayıtlarına geri dönebilirsin."
                  : "Kaydettiğin gönderiler burada düzenli şekilde görünecek."
              }
              containerStyle={styles.emptyState}
              iconWrapStyle={styles.emptyStateIcon}
            />
          </SectionCard>
        ) : (
          <View style={styles.feedList}>
            {filtered.map((post) => (
              <FeedPostCard onMediaCommentCountChange={(id, delta) => setItems(items => items.map(item => String(item.id) === String(id) ? { ...item, comments_count: Math.max(0, Number(item.comments_count || 0) + delta) } : item))} mediaPosts={filtered}
                key={`saved-post-${post?.id}`}
                post={post}
                onPress={() => openPostDetail(post)}
                onProfilePress={() => openProfile(post)}
                onLikePress={toggleLikePost}
                onCommentsPress={() => openPostDetail(post)}
                onOpenLikers={() => openPostDetail(post)}
                onSavePress={toggleSavePost}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 0,
    paddingBottom: 0,
  },
  headerIconButton: {
    borderColor: "#DCE2EA",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#121826",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#8A94A6",
    marginTop: 2,
  },
  scrollContent: {
    paddingHorizontal: 0,
    paddingTop: 12,
    paddingBottom: 36,
  },
  searchWrap: {
    paddingHorizontal: 16,
  },
  feedList: {
    paddingHorizontal: 0,
    paddingBottom: 8,
  },
  emptyCard: {
    padding: 10,
    marginHorizontal: 16,
   ...EMPTY_LAYOUT },
  emptyState: {
    paddingVertical: 28,
    paddingHorizontal: 14,
   ...EMPTY_LAYOUT },
  emptyStateIcon: {
    backgroundColor: `${PRIMARY}12`,
   ...EMPTY_LAYOUT },
  skeletonBlock: {
    backgroundColor: "#E9EDF3",
    borderRadius: 12,
  },
  skeletonCard: {
    padding: 14,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  skeletonHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  skeletonAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  skeletonHeaderText: {
    flex: 1,
    gap: 8,
  },
  skeletonMedia: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 18,
  },
  skeletonFooter: {
    marginTop: 14,
    gap: 8,
  },
  skeletonLineLg: {
    width: "82%",
    height: 12,
    borderRadius: 999,
  },
  skeletonLineMd: {
    width: "56%",
    height: 11,
    borderRadius: 999,
  },
  skeletonLineSm: {
    width: "34%",
    height: 10,
    borderRadius: 999,
  },
});
