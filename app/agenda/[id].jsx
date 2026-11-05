import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import AppHeader from "../components/AppHeader";
import FeedSkeleton from "../components/feed/FeedSkeleton";
import { FEED } from "../src/theme/feed";
import MenuBottomSheet from "../components/MenuBottomSheet";
import { openReportPage } from "../src/lib/reportNavigation";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import CommentsSheet from "../components/comments/CommentsSheet";
import FeedPostCard from "../components/FeedPostCard";
import PostLikersSheet from "../components/PostLikersSheet";
import { useUserBlocksQuery } from "../src/hooks/useAppQueries";
import { filterBlockedPosts } from "../src/lib/blockedUsers";
import { saveArchivedPost } from "../src/services/archivedPosts";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const SHARE_OPTIONS = [
  { icon: "images-outline", label: "Gönderi Oluştur", subtitle: "Fikrini paylaş", pathname: "/post/gonderi", extra: {} },
  { icon: "chatbubble-ellipses-outline", label: "Düşünce Paylaş", subtitle: "İçinden geçenleri yaz", pathname: "/post/create", extra: { share_type: "post", text_only: "1", text_category: "thought", locked_category: "1" } },
  { icon: "mic-outline", label: "Ses Paylaş", subtitle: "Sesinle anlat", pathname: "/post/create", extra: { share_type: "post", text_only: "1", text_category: "audio", locked_category: "1" } },
];

const normalizeList = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  if (Array.isArray(raw.items)) return raw.items;
  if (Array.isArray(raw.data)) return raw.data;
  return [];
};

const sortAgendaPostsChronologically = (items) =>
  [...items].sort((a, b) => {
    const aTime = new Date(a?.created_at || a?.updated_at || 0).getTime();
    const bTime = new Date(b?.created_at || b?.updated_at || 0).getTime();
    return bTime - aTime;
  });

export default function AgendaDetailScreen() {
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const agendaId = String(params?.id || "").trim();
  const agendaTitle = String(params?.title || "Gündem");
  const agendaDescription = String(params?.description || "");
  const agendaBadge = String(params?.badge || "Gündem");
  const [posts, setPosts] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [activePost, setActivePost] = useState(null);
  const [likesOpen, setLikesOpen] = useState(false);
  const [likesPostId, setLikesPostId] = useState(null);
  const [postMenuOpen, setPostMenuOpen] = useState(false);
  const [postMenuPost, setPostMenuPost] = useState(null);
  const [postMenuBusy, setPostMenuBusy] = useState(false);

  const [sharePickerOpen, setSharePickerOpen] = useState(false);
  const { data: blockedUsersQueryData } = useUserBlocksQuery();
  const blockedUsers = blockedUsersQueryData ?? [];

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem("user");
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed?.id) setCurrentUserId(parsed.id);
        setCurrentUser(parsed || null);
      } catch {
        setCurrentUserId(null);
        setCurrentUser(null);
      }
    })();
  }, []);

  const load = async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const { data } = await apiClient.get("/posts", {
        params: {
          feed_scope: "agenda",
          agenda_id: agendaId,
          per_page: 40,
        },
      });
      setLoadError(false);
      setPosts(
        sortAgendaPostsChronologically(
          filterBlockedPosts(normalizeList(data), blockedUsers),
        ),
      );
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!agendaId) return;
    load();
  }, [agendaId]);

  useEffect(() => {
    setPosts((prev) => filterBlockedPosts(prev, blockedUsers));
  }, [blockedUsers]);

  const shareParams = useMemo(
    () => ({
      agenda_id: agendaId,
      agenda_title: agendaTitle,
    }),
    [agendaId, agendaTitle]
  );

  const openShareChooser = () => {
    setSharePickerOpen(true);
  };

  const goToAgendaShareOption = (option) => {
    setSharePickerOpen(false);
    router.push({
      pathname: option.pathname,
      params: {
        ...option.extra,
        ...shareParams,
      },
    });
  };

  const removePostLocally = (postId) => {
    if (!postId) return;
    setPosts((prev) => prev.filter((item) => Number(item?.id || 0) !== Number(postId)));
    if (Number(activePost?.id || 0) === Number(postId)) {
      setCommentsOpen(false);
      setActivePost(null);
    }
    if (String(likesPostId || "") === String(postId)) {
      setLikesOpen(false);
      setLikesPostId(null);
    }
  };

  const closePostMenu = () => {
    if (postMenuBusy) return;
    setPostMenuOpen(false);
    setPostMenuPost(null);
  };

  const openPostMenu = (post) => {
    if (!post) return;
    setPostMenuPost(post);
    setPostMenuOpen(true);
  };

  const updatePostSettings = async (post, payload) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      const { data } = await apiClient.patch(`/posts/${post.id}/settings`, payload);
      setPosts((prev) => prev.map((item) => Number(item?.id || 0) === Number(post.id) ? { ...item, hide_likes: !!data?.hide_likes, comments_closed: !!data?.comments_closed } : item));
      setPostMenuOpen(false);
      setPostMenuPost(null);
    } catch {
      Alert.alert("Hata", "Gönderi ayarı güncellenemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  };

  const archivePost = async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.post(`/posts/${post.id}/archive`);
      await saveArchivedPost(post);
      removePostLocally(post.id);
      setPostMenuOpen(false);
      setPostMenuPost(null);
      Alert.alert("Tamam", "Gönderi arşive alındı.");
    } catch {
      Alert.alert("Hata", "Gönderi arşive alınamadı.");
    } finally {
      setPostMenuBusy(false);
    }
  };

  const deletePost = async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.delete(`/posts/${post.id}`);
      removePostLocally(post.id);
      setPostMenuOpen(false);
      setPostMenuPost(null);
      Alert.alert("Tamam", "Gönderi silindi.");
    } catch {
      Alert.alert("Hata", "Gönderi silinemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  };

  const confirmDeletePost = (post) => {
    Alert.alert("Gönderi Silinsin Mi?", "Bu işlem geri alınamaz.", [
      { text: "Vazgeç", style: "cancel" },
      { text: "Sil", style: "destructive", onPress: () => deletePost(post) },
    ]);
  };

  const hidePostFromFeed = async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.post(`/posts/${post.id}/hide`);
      removePostLocally(post.id);
      setPostMenuOpen(false);
      setPostMenuPost(null);
      Alert.alert("Tamam", "Gönderi gizlendi.");
    } catch {
      Alert.alert("Hata", "Gönderi gizlenemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  };

  const openReportForPost = (post) => {
    setPostMenuOpen(false);
    setPostMenuPost(null);

    openReportPage("post", post?.id);
  };

  const openComments = (post) => {
    setActivePost(post);
    setCommentsOpen(true);
  };

  const closeCommentsModal = () => {
    setCommentsOpen(false);
  };

  const handlePostCommentCountChange = (postId, delta = 1) => {
    if (!postId || !delta) return;
    setPosts((prev) =>
      prev.map((item) =>
        Number(item?.id || 0) === Number(postId)
          ? { ...item, comments_count: Math.max(0, Number(item?.comments_count || 0) + delta) }
          : item
      )
    );
    if (Number(activePost?.id || 0) === Number(postId)) {
      setActivePost((prev) =>
        prev ? { ...prev, comments_count: Math.max(0, Number(prev?.comments_count || 0) + delta) } : prev
      );
    }
  };

  const toggleLikePost = async (postId) => {
    const targetPost = posts.find((p) => p.id === postId);
    const nextLiked = !Boolean(targetPost?.liked_by_me);
    const nextLikesCount = Math.max(0, Number(targetPost?.likes_count || 0) + (nextLiked ? 1 : -1));

    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, liked_by_me: nextLiked, likes_count: nextLikesCount } : p)));

    try {
      const { data } = await apiClient.post(`/posts/${postId}/like`);
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, liked_by_me: !!data?.liked, likes_count: Number(data?.likes_count || 0) } : p)));
    } catch {
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, liked_by_me: Boolean(targetPost?.liked_by_me), likes_count: Number(targetPost?.likes_count || 0) } : p)));
    }
  };

  const toggleSavePost = async (postId) => {
    const targetPost = posts.find((p) => p.id === postId);
    const nextSaved = !Boolean(targetPost?.saved_by_me);
    const nextSavesCount = Math.max(0, Number(targetPost?.saves_count || 0) + (nextSaved ? 1 : -1));

    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, saved_by_me: nextSaved, saves_count: nextSavesCount } : p)));

    try {
      const { data } = await apiClient.post(`/posts/${postId}/save`);
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, saved_by_me: !!data?.saved, saves_count: typeof data?.saves_count === "number" ? data.saves_count : nextSavesCount } : p)));
    } catch {
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, saved_by_me: Boolean(targetPost?.saved_by_me), saves_count: Number(targetPost?.saves_count || 0) } : p)));
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <AppHeader title="Gündem" showBack onBackPress={() => router.back()} bordered={false}
        contentStyle={styles.headerCompact} leftSlotStyle={styles.headerCompact} rightSlotStyle={styles.headerCompact}
        rightIcon="create-outline" onRightPress={openShareChooser} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load({ silent: true })} tintColor={PRIMARY} />
        }
      >
        <View style={styles.intro}>
          <View style={styles.topicRow}>
            <View style={styles.topicIcon}><Ionicons name="newspaper-outline" size={22} color={PRIMARY} /></View>
            <Text style={styles.agendaBadge}>{agendaBadge}</Text>
          </View>
          <Text style={styles.topicTitle}>{agendaTitle}</Text>
          {agendaDescription ? <Text style={styles.topicDescription}>{agendaDescription}</Text> : null}
          <TouchableOpacity accessibilityRole="button" style={styles.shareCard} activeOpacity={0.8} onPress={openShareChooser}>
            <Ionicons name="add" size={20} color={PRIMARY} />
            <Text style={styles.shareTitle}>Sen de düşünceni paylaş</Text>
            <Ionicons name="arrow-forward" size={18} color={PRIMARY} />
          </TouchableOpacity>
        </View>
        <View style={styles.agendaMetaRow}>
          <Text style={styles.sectionTitle}>Paylaşımlar</Text>
          <Text style={styles.agendaCount}>{loading ? "Yükleniyor…" : `${posts.length} paylaşım`}</Text>
        </View>
        {loadError ? (
          <TouchableOpacity accessibilityRole="button" onPress={() => load({ silent: true })} style={styles.errorRow}>
            <Ionicons name="refresh-outline" size={18} color={PRIMARY} />
            <Text style={styles.errorText}>Paylaşımlar yüklenemedi. Tekrar dene.</Text>
          </TouchableOpacity>
        ) : null}
        {loading ? (
          <FeedSkeleton />
        ) : posts.length === 0 && !loadError ? (
          <View style={styles.emptyState}>
            <View style={styles.topicIcon}><Ionicons name="chatbubbles-outline" size={24} color={PRIMARY} /></View>
            <Text style={styles.emptyTitle}>İlk sözü sen söyle</Text>
            <Text style={styles.emptyText}>Bu gündemde henüz paylaşım yok. Düşünceni paylaşarak sohbeti başlat.</Text>
          </View>
        ) : (
          posts.map((post) => (
            <FeedPostCard
              key={post.id}
              post={post}
              currentUserId={currentUserId}
              mediaPosts={posts}
              onProfilePress={() => {
                const user = post?.user || { id: post?.user_id };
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
              }}
              onLikePress={toggleLikePost}
              onSavePress={toggleSavePost}
              onCommentsPress={() => openComments(post)}
              onOpenLikers={() => {
                setLikesPostId(String(post.id));
                setLikesOpen(true);
              }}
              onMorePress={() => openPostMenu(post)}
            />
          ))
        )}
      </ScrollView>

      <CommentsSheet
        visible={commentsOpen}
        postId={activePost?.id}
        onClose={closeCommentsModal}
        currentUser={currentUser}
        onCommentCountChange={(delta, createdComment) =>
          handlePostCommentCountChange(Number(createdComment?.post_id || activePost?.id || 0), delta)
        }
        onOpenUserProfile={(profileUser) => {
          closeCommentsModal();
          requestAnimationFrame(() => {
            if (!profileUser?.id) return;
            router.push({
              pathname: "/appointment/detail",
              params: {
                id: String(profileUser.id),
                role: String(profileUser?.role || "user"),
                name: String(profileUser?.name || ""),
                profile_image: String(profileUser?.profile_image || profileUser?.avatar_url || ""),
                avatar_url: String(profileUser?.avatar_url || profileUser?.profile_image || ""),
              },
            });
          });
        }}
      />

      <PostLikersSheet
        visible={likesOpen}
        postId={likesPostId}
        onClose={() => setLikesOpen(false)}
      />

      <MenuBottomSheet visible={postMenuOpen} onClose={closePostMenu}>
            {postMenuPost ? (
              <>
                <Text style={styles.postMenuTitle}>Gönderi Seçenekleri</Text>
                {Number(postMenuPost?.user?.id || postMenuPost?.user_id || 0) === Number(currentUserId || 0) ? (
                  <>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => confirmDeletePost(postMenuPost)}>
                      <Text style={[styles.postMenuItemText, styles.postMenuDangerText]}>Sil</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => archivePost(postMenuPost)}>
                      <Text style={styles.postMenuItemText}>Arşive Al</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => updatePostSettings(postMenuPost, { hide_likes: !postMenuPost?.hide_likes })}>
                      <Text style={styles.postMenuItemText}>{postMenuPost?.hide_likes ? "Beğenileri Göster" : "Beğenileri Gizle"}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => updatePostSettings(postMenuPost, { comments_closed: !postMenuPost?.comments_closed })}>
                      <Text style={styles.postMenuItemText}>{postMenuPost?.comments_closed ? "Yorumları Aç" : "Yorum Yapmayı Engelle"}</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => openReportForPost(postMenuPost)}>
                      <Text style={styles.postMenuItemText}>Bildir</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => hidePostFromFeed(postMenuPost)}>
                      <Text style={styles.postMenuItemText}>Gizle</Text>
                    </TouchableOpacity>
                  </>
                )}
                <TouchableOpacity style={[styles.postMenuItem, styles.postMenuCancel]} disabled={postMenuBusy} onPress={closePostMenu}>
                  <Text style={styles.postMenuCancelText}>{postMenuBusy ? "İşleniyor..." : "Vazgeç"}</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </MenuBottomSheet>

      <MenuBottomSheet visible={sharePickerOpen} onClose={() => setSharePickerOpen(false)} title="Gündeme katıl" showCancel>
        {SHARE_OPTIONS.map((option) => (
          <TouchableOpacity key={option.label} accessibilityRole="button" activeOpacity={0.7} style={styles.shareOption} onPress={() => goToAgendaShareOption(option)}>
            <View style={styles.topicIcon}><Ionicons name={option.icon} size={22} color={PRIMARY} /></View>
            <View style={styles.optionCopy}>
              <Text style={styles.optionTitle}>{option.label}</Text>
              <Text style={styles.optionSubtitle}>{option.subtitle}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#A0A6B2" />
          </TouchableOpacity>
        ))}
      </MenuBottomSheet>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Bu gündemde paylaşım oluştur"
        style={[styles.fab, { bottom: Math.max(insets.bottom, 16) }]}
        activeOpacity={0.9}
        onPress={openShareChooser}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  headerCompact: { minHeight: 52, height: 52 },
  intro: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", padding: 20, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5E7EB" },
  topicRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16 },
  topicIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#F8EDE8", alignItems: "center", justifyContent: "center" },
  topicTitle: { fontSize: 23, lineHeight: 31, fontWeight: "700", color: "#202531" },
  topicDescription: { marginTop: 10, color: "#7A8190", fontSize: 14, lineHeight: 22 },
  sectionTitle: { fontSize: 13, fontWeight: "700", color: "#303644" },
  emptyState: { paddingHorizontal: 36, paddingVertical: 40, alignItems: "center", gap: 12 , ...EMPTY_LAYOUT },
  emptyTitle: { color: "#202531", fontSize: 17, fontWeight: "700" , ...EMPTY_TITLE },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 8, padding: 16 },
  errorText: { flex: 1, fontSize: 13, color: PRIMARY },
  shareOption: { minHeight: 72, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5E7EB" },
  optionCopy: { flex: 1, minWidth: 0 },
  optionTitle: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: "#202531", textAlign: "left" },
  optionSubtitle: { marginTop: 3, fontSize: 12, lineHeight: 18, color: "#8A909C", textAlign: "left" },
  safe: { flex: 1, backgroundColor: BG },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eef0f4",
  },

  content: { paddingTop: 0 },
  shareCard: { marginTop: 20, borderRadius: 16, backgroundColor: "#F8EDE8", paddingHorizontal: 14, paddingVertical: 14, flexDirection: "row", alignItems: "center", gap: 10 },

  shareTitle: { flex: 1, fontSize: 13, fontWeight: "600", color: PRIMARY },
  
  agendaMetaRow: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", paddingHorizontal: 16, paddingTop: 20, paddingBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  agendaBadge: { color: PRIMARY, fontSize: 12, fontWeight: "600", flex: 1 },
  agendaCount: { fontSize: 12, color: "#8A909C" },
  emptyText: { textAlign: "center", color: "#8A909C", fontSize: 13, lineHeight: 20 , ...EMPTY_DESCRIPTION },
  fab: {
    position: "absolute",
    right: 16,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
  },

  postMenuTitle: { fontSize: 18, fontWeight: "800", color: "#111827", marginBottom: 10 },
  postMenuItem: { minHeight: 48, paddingVertical: 12, justifyContent: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#F0F1F4" },
  postMenuItemText: { fontSize: 15, fontWeight: "600", color: "#111827" },
  postMenuDangerText: {
    color: "#dc2626",
  },
  postMenuCancel: { minHeight: 48, justifyContent: "center", marginTop: 6 },
  postMenuCancelText: {
    fontSize: 15,
    fontWeight: "800",
    color: PRIMARY,
    textAlign: "center",
  },

});
