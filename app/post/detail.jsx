import AppHeader from "../components/AppHeader";
import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { HEADER_BUTTON_SHAPE } from "../src/theme/header";
import { unwrapPostResponse } from "../src/lib/postNotification";
import { subscribeReposts } from "../src/services/reposts";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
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
    setPost((prev) => prev && String(prev.id) === String(event.postId) ? { ...prev, ...event.data } : prev);
  }), []);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pendingActions = useRef(new Set());
  const [likesOpen, setLikesOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsFocus, setCommentsFocus] = useState(0);

  const postId = useMemo(() => (id ? String(id) : ""), [id]);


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
      setCommentsOpen(false);
      try {
        const { data } = await apiClient.get(`/posts/${postId}`);
        const found = unwrapPostResponse(data, postId);
        if (!found) throw new Error("Invalid post response");
        if (active) {
          setPost(found);
          setCommentsOpen(open_comments === "1" || Boolean(comment_id));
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
  }, [postId, loadAttempt, open_comments, comment_id]);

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

  const openLikesSheet = () => {
    setLikesOpen(true);
  };

  const openCommentsSheet = () => {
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
    setCommentsOpen(false);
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
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
    <SafeAreaView style={styles.safe} edges={["top","left","right"]}>
      <AppHeader title="Gönderi" showBack onBackPress={() => router.back()} />

      {loading ? (
        <View style={styles.loadingCard}>
          <ActivityIndicator color={PRIMARY} />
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
          focusComments={commentsFocus + (commentsOpen ? 1 : 0)}
          commentsClosed={commentsClosed}
          onClose={() => {}}
          onCommentCountChange={handleCommentCountChange}
          onOpenUserProfile={openCommentUserProfile}
          header={
            <FeedPostCard
              key={postId}
              post={post}
              detail
              initialMedia={media} initialMediaIndex={media_index}
              onMediaCommentCountChange={(_, delta) => handleCommentCountChange(delta)}
              onProfilePress={() => openCommentUserProfile(post.user)}
              onLikePress={() => togglePostAction("like")}
              onSavePress={() => togglePostAction("save")}
              onOpenLikers={openLikesSheet}
              onCommentsPress={openCommentsSheet}
            />
          }
        />
      )}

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
