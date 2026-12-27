import AppHeader from "../components/AppHeader";
import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { HEADER_BUTTON_SHAPE } from "../src/theme/header";
import { unwrapPostResponse } from "../src/lib/postNotification";
import { publishPostChange, subscribeReposts } from "../src/services/reposts";
import { saveArchivedPost } from "../src/services/archivedPosts";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import MenuBottomSheet from "../components/MenuBottomSheet";
import PostOwnerMenuItems from "../components/PostOwnerMenuItems";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import FeedPostCard from "../components/FeedPostCard";
import CommentsSheet from "../components/comments/CommentsSheet";
import PostLikersSheet from "../components/PostLikersSheet";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";

export default function PostDetailScreen() {
  const { id, open_comments, comment_id, media, media_index } = useLocalSearchParams();
  const [post, setPost] = useState(null);
  useEffect(() => subscribeReposts((event) => {
    if (!event.data) return;
    setPost((prev) => {
      if (!prev || String(prev.id) !== String(event.postId)) return prev;
      return event.unavailable ? null : { ...prev, ...event.data };
    });
  }), []);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pendingActions = useRef(new Set());
  const [likesOpen, setLikesOpen] = useState(false);
  const [commentsFocus, setCommentsFocus] = useState(0);
  const [menuPostId, setMenuPostId] = useState(null);
  const [menuBusy, setMenuBusy] = useState(false);
  const menuRequest = useRef(false);
  const { data: viewer } = useProfileQuery();

  const postId = useMemo(() => (id ? String(id) : ""), [id]);
  const ownsPost = Boolean(viewer?.id && post && String(post.id) === postId &&
    String(post.user_id || post.user?.id || "") === String(viewer.id));
  const closePostMenu = () => { if (!menuRequest.current) setMenuPostId(null); };


  useEffect(() => {
    let active = true;
    const loadPost = async () => {
      if (!postId) {
        setPost(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setPost(null);
      setLoadError("");
      try {
        const { data } = await apiClient.get(`/posts/${postId}`);
        const found = unwrapPostResponse(data, postId);
        if (!found) throw new Error("Invalid post response");
        if (active) {
          setPost(found);
        }
      } catch (error) {
        if (active) {
          setPost(null);
          setLoadError([403, 404].includes(error?.response?.status)
            ? "Gönderi silinmiş veya artık erişilemiyor."
            : "Gönderi yüklenemedi. Lütfen tekrar dene.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadPost();
    return () => {
      active = false;
    };
  }, [postId, loadAttempt]);

  const commentsClosed = [true, 1, "1"].includes(post?.comments_closed);

  const togglePostAction = async (action) => {
    if (!post?.id || pendingActions.current.has(action)) return;
    const actionPostId = post.id;
    pendingActions.current.add(action);
    try {
      const { data } = await apiClient.post(`/posts/${actionPostId}/${action}`);
      setPost(prev => {
        if (!prev || String(prev.id) !== String(actionPostId)) return prev;
        return action === "like"
          ? { ...prev, liked_by_me: data.liked, likes_count: data.likes_count }
          : { ...prev, saved_by_me: !!data.saved, saves_count: data.saves_count ?? prev.saves_count };
      });
    } catch {
      Alert.alert("Hata", "İşlem tamamlanamadı. Lütfen tekrar dene.");
    } finally {
      pendingActions.current.delete(action);
    }
  };

  const runPostMenuAction = async (target, action, settings) => {
    if (!ownsPost || String(target.id) !== postId || menuRequest.current) return;
    menuRequest.current = true;
    setMenuBusy(true);
    const path = `/posts/${target.id}`;
    try {
      if (action === "settings") {
        const { data } = await apiClient.patch(`${path}/settings`, settings);
        if (settings.book_status && !data?.caption) throw new Error("book_status");
        publishPostChange(target.id, { ...settings, ...(data || {}) });
      } else {
        if (action === "archive") {
          const { data } = await apiClient.post(`${path}/archive`);
          if (!data?.archived) throw new Error("Gönderi arşive alınamadı.");
          await saveArchivedPost(target).catch(() => {});
        } else {
          await apiClient.delete(path);
        }
        publishPostChange(target.id, {}, { unavailable: true });
      }
      setMenuPostId(null);
    } catch {
      Alert.alert("Hata", "İşlem tamamlanamadı. Lütfen tekrar dene.");
    } finally {
      menuRequest.current = false;
      setMenuBusy(false);
    }
  };

  const confirmDeletePost = target => {
    Alert.alert("Gönderi silinsin mi?", "Bu işlem geri alınamaz.", [
      { text: "Vazgeç", style: "cancel" },
      { text: "Sil", style: "destructive", onPress: () => runPostMenuAction(target, "delete") },
    ]);
  };

  const openLikesSheet = () => {
    setLikesOpen(true);
  };

  const scrollToComments = () => {
    if (!post?.id || commentsClosed) return;
    setCommentsFocus(value => value + 1);
  };

  const handleCommentCountChange = (delta = 1) => {
    if (!delta) return;
    setPost((prev) =>
      prev
        ? { ...prev, comments_count: Math.max(0, Number(prev?.comments_count || 0) + delta) }
        : prev
    );
  };

  const openCommentUserProfile = (profileUser) => {
    if (!profileUser?.id) return;
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(profileUser.id),
        role: String(profileUser.role || "user"),
        name: String(profileUser.name || ""),
        profile_image: String(profileUser.profile_image || profileUser.avatar || ""),
        avatar_url: String(profileUser.avatar_url || profileUser.avatar || ""),
      },
    });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
    <SafeAreaView style={styles.safe} edges={["top","left","right"]}>
      <AppHeader
        title="Gönderi"
        showBack
        onBackPress={() => router.canGoBack() ? router.back() : router.replace("/")}
        rightContent={ownsPost ? <AppHeader.IconButton
          icon="ellipsis-horizontal"
          accessibilityLabel="Gönderi seçenekleri"
          onPress={() => setMenuPostId(postId)}
        /> : null}
      />

      {loading || (post && String(post.id) !== postId) ? (
        <View style={styles.loadingCard}>
          <SnakeLoader />
          <Text style={styles.loadingText}>Gönderi yükleniyor...</Text>
        </View>
      ) : !post ? (
        <View>
          <Text style={styles.empty}>{loadError || "Gönderi bulunamadı."}</Text>
          <TouchableOpacity onPress={() => setLoadAttempt((value) => value + 1)}>
            <Text style={[styles.empty, { color: PRIMARY }]}>Tekrar dene</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <CommentsSheet
          key={postId}
          inline
          visible
          postId={postId}
          targetCommentId={comment_id ? String(comment_id) : null}
          focusComments={commentsFocus + (open_comments === "1" || comment_id ? 1 : 0)}
          commentsClosed={commentsClosed}
          onClose={() => {}}
          onCommentCountChange={handleCommentCountChange}
          onOpenUserProfile={openCommentUserProfile}
          header={
            <FeedPostCard
              key={postId}
              post={post}
              currentUserId={viewer?.id}
              detail
              initialMedia={media} initialMediaIndex={media_index}
              onMediaCommentCountChange={(_, delta) => handleCommentCountChange(delta)}
              onProfilePress={() => openCommentUserProfile(post.user)}
              onLikePress={() => togglePostAction("like")}
              onSavePress={() => togglePostAction("save")}
              onOpenLikers={openLikesSheet}
              onCommentsPress={scrollToComments}
            />
          }
        />
      )}

      {ownsPost && menuPostId === postId && <MenuBottomSheet visible onClose={closePostMenu} title="Gönderi Seçenekleri" showCancel>
        <PostOwnerMenuItems
          post={post}
          ownerId={viewer.id}
          busy={menuBusy}
          onDelete={confirmDeletePost}
          onArchive={target => runPostMenuAction(target, "archive")}
          onUpdate={(target, settings) => runPostMenuAction(target, "settings", settings)}
          itemStyle={styles.postMenuItem}
          textStyle={styles.postMenuText}
          dangerTextStyle={styles.postMenuDanger}
        />
      </MenuBottomSheet>}

      <PostLikersSheet
        visible={likesOpen}
        postId={postId}
        onClose={() => setLikesOpen(false)}
      />

    </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  postMenuItem: { minHeight: 48, paddingHorizontal: 14, justifyContent: "center" },
  postMenuText: { fontSize: 15, fontWeight: "600", color: "#1F2937" },
  postMenuDanger: { color: "#B42318" },
  topBar: {
    height: 54,
    paddingHorizontal: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#f1e7e3",
    backgroundColor: "#fff",
  },
  backBtn: { ...HEADER_BUTTON_SHAPE,
    },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937",
  },
  loadingCard: { margin: 14, padding: 32, borderRadius: 18, backgroundColor: "#fff", alignItems: "center", gap: 12 },
  loadingText: { color: "#8E756E", fontSize: 14 },
  empty: { marginTop: 24, textAlign: "center", color: "#6b7280", fontSize: 14 , ...EMPTY_DESCRIPTION },
});
