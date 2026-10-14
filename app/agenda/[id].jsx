import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
  { label: "Gönderi Oluştur", subtitle: "Fikrini paylaş", pathname: "/post/gonderi", extra: {} },
  { label: "Düşünce Paylaş", subtitle: "İçinden geçenleri yaz", pathname: "/post/create", extra: { share_type: "post", text_only: "1", text_category: "thought", locked_category: "1" } },
  { label: "Ses Paylaş", subtitle: "Sesinle anlat", pathname: "/post/create", extra: { share_type: "post", text_only: "1", text_category: "audio", locked_category: "1" } },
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
  const [refreshing, setRefreshing] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [activePost, setActivePost] = useState(null);
  const [likesOpen, setLikesOpen] = useState(false);
  const [likesPostId, setLikesPostId] = useState(null);
  const [postMenuOpen, setPostMenuOpen] = useState(false);
  const [postMenuPost, setPostMenuPost] = useState(null);
  const [postMenuBusy, setPostMenuBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportPost, setReportPost] = useState(null);
  const [reportText, setReportText] = useState("");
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
      setPosts(
        sortAgendaPostsChronologically(
          filterBlockedPosts(normalizeList(data), blockedUsers),
        ),
      );
    } catch {
      setPosts([]);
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

  const openPostDetail = (post) => {
    if (!post?.id) return;
    router.push({ pathname: "/post/detail", params: { id: String(post.id) } });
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
    setReportPost(post);
    setReportText("");
    setReportOpen(true);
  };

  const submitReport = async () => {
    const reason = String(reportText || "").trim();
    if (!reportPost?.id || !reason) {
      Alert.alert("Eksik", "Lütfen şikayet nedenini yaz.");
      return;
    }
    try {
      await apiClient.post(`/posts/${reportPost.id}/report`, { reason });
      setReportOpen(false);
      setReportPost(null);
      setReportText("");
      Alert.alert("Tamam", "Gönderi şikayet edildi.");
    } catch {
      Alert.alert("Hata", "Gönderi şikayet edilemedi.");
    }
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
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={22} color="#1f2937" />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>{agendaTitle}</Text>
          <Text style={styles.headerSubtitle}>Gündem paylaşımları</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load({ silent: true })} tintColor={PRIMARY} />
        }
      >
        <TouchableOpacity style={styles.shareCard} activeOpacity={0.92} onPress={openShareChooser}>
          <View style={styles.shareIconWrap}>
            <Ionicons name="sparkles" size={18} color={PRIMARY} />
          </View>
          <View style={styles.shareTextWrap}>
            <Text style={styles.shareTitle}>Bu gündemle ilgili paylaşımda bulun</Text>
            <Text style={styles.shareSubtitle}>{agendaDescription || "Gönderi, düşünce, şiir ya da ses paylaşabilirsin."}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={PRIMARY} />
        </TouchableOpacity>

        <View style={styles.agendaMetaRow}>
          <Text style={styles.agendaBadge}>{agendaBadge}</Text>
          <Text style={styles.agendaCount}>{posts.length} paylaşım</Text>
        </View>

        {loading ? (
          <ActivityIndicator color={PRIMARY} style={{ marginTop: 28 }} />
        ) : posts.length === 0 ? (
          <Text style={styles.emptyText}>Bu gündemle ilgili henüz paylaşım yok.</Text>
        ) : (
          posts.map((post) => (
            <FeedPostCard
              key={post.id}
              post={post}
              currentUserId={currentUserId}
              onPress={() => openPostDetail(post)}
              onPressUser={(user) => {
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

      <Modal transparent animationType="fade" visible={postMenuOpen} onRequestClose={closePostMenu}>
        <Pressable style={styles.postMenuOverlay} onPress={closePostMenu}>
          <Pressable
            style={[
              styles.postMenuCard,
              { paddingBottom: Math.max(insets.bottom, 8) },
            ]}
            onPress={() => {}}
          >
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
                      <Text style={styles.postMenuItemText}>Şikayet Et</Text>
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
          </Pressable>
        </Pressable>
      </Modal>

      <Modal transparent animationType="fade" visible={reportOpen} onRequestClose={() => setReportOpen(false)}>
        <View style={styles.reportOverlay}>
          <View style={styles.reportCard}>
            <Text style={styles.reportTitle}>Şikayet Et</Text>
            <Text style={styles.reportHint}>Lütfen şikayet nedenini kısa bir şekilde yazın.</Text>
            <TextInput
              style={styles.reportInput}
              placeholder="Örn: Uygunsuz içerik"
              placeholderTextColor="#9ca3af"
              value={reportText}
              onChangeText={setReportText}
              multiline
            />
            <View style={styles.reportActions}>
              <TouchableOpacity style={styles.reportCancel} onPress={() => setReportOpen(false)}>
                <Text style={styles.reportCancelText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.reportSend} onPress={submitReport}>
                <Text style={styles.reportSendText}>Gönder</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal transparent animationType="fade" visible={sharePickerOpen} onRequestClose={() => setSharePickerOpen(false)}>
        <View style={styles.fabMenuRoot} pointerEvents="box-none">
          <Pressable style={styles.fabMenuBackdrop} onPress={() => setSharePickerOpen(false)} />
          <View style={[styles.fabOpenCenterWrap, { bottom: Math.max(insets.bottom, 20) + 64 }]}>
            <TouchableOpacity activeOpacity={0.85} style={styles.fabTouch} onPress={() => setSharePickerOpen(false)}>
              <View style={styles.fabOpenCenter}>
                <Ionicons name="close" size={26} color="#fff" />
              </View>
            </TouchableOpacity>
          </View>
          <View style={[styles.fabStackWrap, { bottom: Math.max(insets.bottom, 20) + 152 }]}>
            {SHARE_OPTIONS.map((option) => (
              <View key={option.label} style={styles.fabStackItem}>
                <TouchableOpacity activeOpacity={0.9} style={styles.fabStackButton} onPress={() => goToAgendaShareOption(option)}>
                  <View style={styles.fabStackTextBlock}>
                    <Text style={styles.fabStackLabel}>{option.label}</Text>
                    <Text numberOfLines={2} style={styles.fabStackSubtitle}>{option.subtitle}</Text>
                  </View>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </View>
      </Modal>

      <TouchableOpacity
        style={[styles.fab, { bottom: Math.max(insets.bottom, 20) + 64 }]}
        activeOpacity={0.9}
        onPress={openShareChooser}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f6f7f9",
  },
  headerTextWrap: { marginLeft: 12, flex: 1 },
  headerTitle: { fontSize: 18, fontWeight: "800", color: "#111827" },
  headerSubtitle: { marginTop: 2, fontSize: 12, color: "#6b7280" },
  content: { paddingTop: 16, paddingBottom: 120 },
  shareCard: {
    marginHorizontal: 16,
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#f0dfdb",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  shareIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#f6e7e3",
    alignItems: "center",
    justifyContent: "center",
  },
  shareTextWrap: { flex: 1 },
  shareTitle: { fontSize: 15, fontWeight: "800", color: "#111827" },
  shareSubtitle: { marginTop: 4, fontSize: 12, color: "#6b7280", lineHeight: 18 },
  agendaMetaRow: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  agendaBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#f6e7e3",
    color: PRIMARY,
    fontSize: 11,
    fontWeight: "800",
  },
  agendaCount: { fontSize: 12, color: "#6b7280", fontWeight: "700" },
  emptyText: { textAlign: "center", marginTop: 32, color: "#6b7280", fontSize: 14 },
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
  postMenuOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.35)",
    justifyContent: "flex-end",
  },
  postMenuCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 26,
  },
  postMenuTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111827",
    textAlign: "center",
    marginBottom: 10,
  },
  postMenuItem: {
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  postMenuItemText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
    textAlign: "center",
  },
  postMenuDangerText: {
    color: "#dc2626",
  },
  postMenuCancel: {
    borderBottomWidth: 0,
    marginTop: 8,
  },
  postMenuCancelText: {
    fontSize: 15,
    fontWeight: "800",
    color: PRIMARY,
    textAlign: "center",
  },
  reportOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    padding: 24,
  },
  reportCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 20,
  },
  reportTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 6,
  },
  reportHint: {
    fontSize: 13,
    color: "#6b7280",
    marginBottom: 12,
    lineHeight: 19,
  },
  reportInput: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#111827",
    textAlignVertical: "top",
  },
  reportActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  reportCancel: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 13,
    backgroundColor: "#f3f4f6",
    alignItems: "center",
  },
  reportCancelText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#374151",
  },
  reportSend: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 13,
    backgroundColor: PRIMARY,
    alignItems: "center",
  },
  reportSendText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#fff",
  },
  fabMenuRoot: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
  },
  fabMenuBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(15,23,42,0.12)",
  },
  fabTouch: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  fabOpenCenterWrap: {
    position: "absolute",
    right: 16,
    width: 58,
    height: 58,
    zIndex: 1003,
    elevation: 20,
  },
  fabOpenCenter: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 16,
  },
  fabStackWrap: {
    position: "absolute",
    right: 16,
    alignItems: "flex-end",
    zIndex: 1002,
    elevation: 18,
  },
  fabStackItem: {
    marginBottom: 10,
  },
  fabStackButton: {
    width: 188,
    height: 76,
    paddingVertical: 10,
    paddingHorizontal: 9,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#111827",
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  fabStackTextBlock: {
    flex: 1,
    alignItems: "center",
  },
  fabStackLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: "#111827",
    textAlign: "center",
  },
  fabStackSubtitle: {
    marginTop: 3,
    fontSize: 11,
    lineHeight: 15,
    color: "#6B7280",
    fontWeight: "600",
    textAlign: "center",
  },
});
