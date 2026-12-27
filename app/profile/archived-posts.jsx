import { backToSettings } from "../src/lib/settingsNavigation";
import { SETTINGS } from "../src/theme/settings";
import { EMPTY_LAYOUT } from "../src/theme/emptyState";
import { router } from "expo-router";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import FeedPostCard from "../components/FeedPostCard";
import { EmptyState, PRIMARY, SearchField, SectionCard } from "./_settingsShared";
import apiClient from "../src/lib/apiClient";
import { getArchivedPosts, removeArchivedPost } from "../src/services/archivedPosts";

function SkeletonBlock({ style, animatedStyle }) {
  return <Animated.View style={[styles.skeletonBlock, animatedStyle, style]} />;
}

export default function ArchivedPostsScreen() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [items, setItems] = useState([]);
  const [postMenuOpen, setPostMenuOpen] = useState(false);
  const [postMenuPost, setPostMenuPost] = useState(null);
  const [postMenuBusy, setPostMenuBusy] = useState(false);
  const [skeletonPulse] = useState(() => new Animated.Value(0.55));

  const skeletonAnimatedStyle = useMemo(() => ({ opacity: skeletonPulse }), [skeletonPulse]);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await getArchivedPosts();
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

  const closePostMenu = useCallback(() => {
    if (postMenuBusy) return;
    setPostMenuOpen(false);
    setPostMenuPost(null);
  }, [postMenuBusy]);

  const openPostMenu = useCallback((post) => {
    if (!post) return;
    setPostMenuPost(post);
    setPostMenuOpen(true);
  }, []);

  const unarchivePost = useCallback(async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      try {
        await apiClient.delete(`/posts/${post.id}/archive`);
      } catch {
        try {
          await apiClient.post(`/posts/${post.id}/unarchive`);
        } catch {
          try {
            await apiClient.post(`/posts/${post.id}/archive`, { archived: false });
          } catch {
            // local archive screen should still recover even if backend endpoint differs
          }
        }
      }
      await removeArchivedPost(post.id);
      setItems((prev) => prev.filter((item) => Number(item?.id) !== Number(post.id)));
      closePostMenu();
    } finally {
      setPostMenuBusy(false);
    }
  }, [closePostMenu]);

  const deletePost = useCallback(async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.delete(`/posts/${post.id}`);
      await removeArchivedPost(post.id);
      setItems((prev) => prev.filter((item) => Number(item?.id) !== Number(post.id)));
      closePostMenu();
      Alert.alert("Tamam", "Gönderi silindi.");
    } catch {
      Alert.alert("Hata", "Gönderi silinemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  }, [closePostMenu]);

  const confirmDeletePost = useCallback((post) => {
    Alert.alert("Gönderi Silinsin Mi?", "Bu işlem geri alınamaz.", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: () => {
          deletePost(post);
        },
      },
    ]);
  }, [deletePost]);

  const renderSkeletonFeed = () => (
    <View style={styles.feedList}>
      {Array.from({ length: 3 }).map((_, index) => (
        <SectionCard key={`archived-skeleton-${index}`} style={styles.skeletonCard}>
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
    <SafeAreaView style={styles.screen} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Arşiv"

          showBack
          onBackPress={backToSettings}
          centerTitle={false}
          bordered={false}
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
          <SnakeRefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={PRIMARY} />
        }
      >
        <View style={styles.searchWrap}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Arşivde gönderi veya kullanıcı ara..." />
        </View>

        {loading ? (
          renderSkeletonFeed()
        ) : filtered.length === 0 ? (
          <SectionCard style={styles.emptyCard}>
            <EmptyState
              icon="archive"
              title={query.trim() ? "Sonuç bulunamadı" : "Arşivde gönderi yok"}
              text={
                query.trim()
                  ? "Farklı bir arama deneyebilir veya tüm arşivine geri dönebilirsin."
                  : "Arşive aldığın gönderiler burada listelenecek."
              }
              containerStyle={styles.emptyState}
              iconWrapStyle={styles.emptyStateIcon}
            />
          </SectionCard>
        ) : (
          <View style={styles.feedList}>
            {filtered.map((post) => (
              <FeedPostCard onMediaCommentCountChange={(id, delta) => setItems(items => items.map(item => String(item.id) === String(id) ? { ...item, comments_count: Math.max(0, Number(item.comments_count || 0) + delta) } : item))} mediaPosts={filtered}
                key={`archived-post-${post?.id}`}
                post={post}
                onPress={() => openPostDetail(post)}
                onProfilePress={() => openProfile(post)}
                onLikePress={toggleLikePost}
                onCommentsPress={() => openPostDetail(post)}
                onOpenLikers={() => openPostDetail(post)}
                onMorePress={openPostMenu}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <Modal transparent animationType="slide" visible={postMenuOpen} onRequestClose={closePostMenu}>
        <Pressable style={styles.postMenuOverlay} onPress={closePostMenu}>
          <Pressable
            style={[styles.postMenuCard, { paddingBottom: Math.max(insets.bottom, 8) }]}
            onPress={() => {}}
          >
            {postMenuPost ? (
              <>
                <Text style={styles.postMenuTitle}>Gönderi Seçenekleri</Text>
                <TouchableOpacity
                  style={styles.postMenuItem}
                  disabled={postMenuBusy}
                  onPress={() => unarchivePost(postMenuPost)}
                >
                  <Text style={styles.postMenuItemText}>Arşivden Çıkar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.postMenuItem}
                  disabled={postMenuBusy}
                  onPress={() => confirmDeletePost(postMenuPost)}
                >
                  <Text style={[styles.postMenuItemText, styles.postMenuDangerText]}>Sil</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.postMenuItem, styles.postMenuCancel]}
                  disabled={postMenuBusy}
                  onPress={closePostMenu}
                >
                  <Text style={styles.postMenuCancelText}>{postMenuBusy ? "İşleniyor..." : "Vazgeç"}</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: SETTINGS.page,
  headerShell: SETTINGS.headerShell,
  headerIconButton: { borderWidth: 0, backgroundColor: SETTINGS.surface },
  headerTitle: SETTINGS.headerTitle,
  headerSubtitle: SETTINGS.headerSubtitle,
  scrollContent: {
    paddingHorizontal: 0,
    paddingTop: 12,
    paddingBottom: 36,
  },
  searchWrap: { paddingHorizontal: 20, marginBottom: 8 },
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
   ...EMPTY_LAYOUT },
  emptyStateIcon: {
    backgroundColor: SETTINGS.primarySoft,
   ...EMPTY_LAYOUT },
  skeletonCard: {
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 16,
  },
  skeletonHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  skeletonAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  skeletonHeaderText: {
    flex: 1,
    gap: 8,
  },
  skeletonMedia: {
    marginTop: 16,
    width: "100%",
    height: 220,
    borderRadius: 18,
  },
  skeletonFooter: {
    marginTop: 16,
    gap: 10,
  },
  skeletonBlock: {
    backgroundColor: "#E7ECF3",
    borderRadius: 12,
  },
  skeletonLineLg: {
    height: 18,
    width: "86%",
  },
  skeletonLineMd: {
    height: 14,
    width: "58%",
  },
  skeletonLineSm: {
    height: 12,
    width: "34%",
  },
  postMenuOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.32)",
    justifyContent: "flex-end",
  },
  postMenuCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 18,
    paddingHorizontal: 18,
    gap: 4,
  },
  postMenuTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: SETTINGS.text,
    marginBottom: 8,
  },
  postMenuItem: {
    minHeight: 54,
    borderRadius: 16,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: SETTINGS.surface,
  },
  postMenuItemText: {
    fontSize: 15,
    fontWeight: "700",
    color: SETTINGS.text,
  },
  postMenuDangerText: {
    color: "#DC2626",
  },
  postMenuCancel: {
    marginTop: 6,
    backgroundColor: SETTINGS.primarySoft,
  },
  postMenuCancelText: {
    fontSize: 15,
    fontWeight: "600",
    color: PRIMARY,
  },
});
