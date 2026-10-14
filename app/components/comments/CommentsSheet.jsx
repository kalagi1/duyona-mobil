import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import apiClient from "../../src/lib/apiClient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppAlert from "../AppAlert";
import AppHeader from "../AppHeader";
import CommentInput from "./CommentInput";
import CommentItem from "./CommentItem";
import usePostComments, { postCommentsQueryOptions } from "../../src/hooks/comments/usePostComments";
import useCommentMenuActions from "../../src/hooks/comments/useCommentMenuActions";
import useCreateComment from "../../src/hooks/comments/useCreateComment";
import useToggleCommentLike from "../../src/hooks/comments/useToggleCommentLike";
import { useProfileQuery } from "../../src/hooks/useAppQueries";
import { resolveUserId, resolveUserUsername } from "../../src/services/commentsService";

const PRIMARY = "#A34A38";
const SHEET_HEIGHT = Math.round(Dimensions.get("window").height * 0.84);
const resolveCommentUsername = (comment) => resolveUserUsername(comment?.user || comment);

const buildReplyMention = (comment) => {
  const rawHandle = resolveCommentUsername(comment);
  const normalizedHandle = String(rawHandle)
    .trim()
    .replace(/^@+/, "")
    .replace(/\s+/g, "_")
    .replace(/[^\p{L}\p{N}_.]/gu, "");
  return normalizedHandle ? `@${normalizedHandle} ` : "";
};

export default function CommentsSheet({
  visible,
  postId,
  onClose,
  currentUser,
  onCommentCountChange,
  onOpenUserProfile,
  title = "Yorumlar",
}) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [expandedReplyIds, setExpandedReplyIds] = useState({});
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [feedbackAlert, setFeedbackAlert] = useState({
    visible: false,
    title: "",
    message: "",
    buttonText: "Tamam",
  });
  const [actionSheet, setActionSheet] = useState({
    visible: false,
    title: "",
    actions: [],
  });

  const openFeedbackAlert = useCallback((title, message, buttonText = "Tamam") => {
    setFeedbackAlert({
      visible: true,
      title,
      message,
      buttonText,
    });
  }, []);

  const closeFeedbackAlert = useCallback(() => {
    setFeedbackAlert((prev) => ({ ...prev, visible: false }));
  }, []);

  const closeActionSheet = useCallback(() => {
    setActionSheet((prev) => ({ ...prev, visible: false }));
  }, []);

  const { data: profileData } = useProfileQuery({
    enabled: visible && !currentUser,
  });
  const resolvedCurrentUser = currentUser || profileData || null;

  const commentsQuery = usePostComments(postId, {
    enabled: visible && Boolean(postId),
  });

  const createComment = useCreateComment(postId, {
    onCommentCountChange,
    onSuccess: (createdComment, variables) => {
      if (variables?.parentId) {
        setExpandedReplyIds((prev) => ({ ...prev, [String(variables.parentId)]: true }));
      }
    },
    onError: (error) => {
      openFeedbackAlert("Hata", error?.response?.data?.message || "Yorum gönderilemedi.");
    },
  });

  const toggleCommentLike = useToggleCommentLike(postId, {
    onError: (error) => {
      openFeedbackAlert("Hata", error?.response?.data?.message || "Yorum beğenilemedi.");
    },
  });
  const commentMenuActions = useCommentMenuActions(postId, {
    onCommentCountChange,
    onDeleteSuccess: () => {
      openFeedbackAlert("Tamam", "Yorum silindi.");
    },
    onDeleteError: (error) => {
      openFeedbackAlert("Hata", error?.response?.data?.message || "Yorum silinemedi.");
    },
    onReportSuccess: () => {
      openFeedbackAlert("Tamam", "Yorum şikayet edildi.");
    },
    onReportError: (error) => {
      openFeedbackAlert("Hata", error?.response?.data?.message || "Yorum şikayet edilemedi.");
    },
    onBlockSuccess: () => {
      openFeedbackAlert("Tamam", "Kullanıcı engellendi.");
    },
    onBlockError: (error) => {
      openFeedbackAlert("Hata", error?.response?.data?.message || "Kullanıcı engellenemedi.");
    },
  });

  useEffect(() => {
    if (!visible || !postId) return;
    queryClient.prefetchQuery(postCommentsQueryOptions(postId)).catch(() => {});
  }, [postId, queryClient, visible]);

  useEffect(() => {
    if (visible) return;
    setCommentText("");
    setReplyTo(null);
    setKeyboardHeight(0);
    closeActionSheet();
    closeFeedbackAlert();
  }, [closeActionSheet, closeFeedbackAlert, visible]);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event?.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const clearReplyMention = useCallback((text, comment) => {
    const mention = buildReplyMention(comment);
    if (mention && String(text || "").startsWith(mention)) {
      return String(text || "").slice(mention.length).trimStart();
    }
    return text;
  }, []);

  const comments = commentsQuery.data || [];
  const currentUserId = resolveUserId(resolvedCurrentUser);

  const handleSubmit = useCallback(async () => {
    const body = String(commentText || "").trim();
    if (!body || !postId || createComment.isPending) return;
    await createComment.mutateAsync({
      body,
      parentId: replyTo?.id || null,
    });
    setCommentText("");
    setReplyTo(null);
  }, [commentText, createComment, postId, replyTo?.id]);

  const handleToggleReplies = useCallback((commentId) => {
    setExpandedReplyIds((prev) => ({
      ...prev,
      [String(commentId)]: !prev[String(commentId)],
    }));
  }, []);

  const handleReply = useCallback((comment) => {
    const mention = buildReplyMention(comment);
    setReplyTo(comment);
    setExpandedReplyIds((prev) => ({ ...prev, [String(comment.id)]: true }));
    setCommentText((prev) => {
      const withoutPreviousMention = replyTo ? clearReplyMention(prev, replyTo) : String(prev || "").trimStart();
      return `${mention}${withoutPreviousMention}`.trim();
    });
  }, [clearReplyMention, replyTo]);

  const handleCancelReply = useCallback(() => {
    setReplyTo(null);
  }, []);

  const handleToggleLike = useCallback((comment) => {
    if (comment?.like_pending) return;
    toggleCommentLike.mutate({
      commentId: comment?.id,
      liked: comment?.is_liked_by_me,
      likesCount: comment?.likes_count,
    });
  }, [toggleCommentLike]);

  const handleOpenActions = useCallback((comment, isMine) => {
    if (isMine) {
      setActionSheet({
        visible: true,
        title: "Yorum Seçenekleri",
        actions: [
          {
            key: "delete",
            label: "Sil",
            destructive: true,
            onPress: () => commentMenuActions.deleteComment.mutate({ commentId: comment?.id }),
          },
        ],
      });
      return;
    }

    setActionSheet({
      visible: true,
      title: "Yorum Seçenekleri",
      actions: [
        {
          key: "report",
          label: "Şikayet Et",
          onPress: () => commentMenuActions.reportComment.mutate({ commentId: comment?.id }),
        },
        {
          key: "block",
          label: "Kullanıcıyı Engelle",
          destructive: true,
          onPress: () => {
            const targetUserId = comment?.user?.id || comment?.user_id;
            if (!targetUserId) {
              openFeedbackAlert("Hata", "Kullanıcı bilgisi bulunamadı.");
              return;
            }
            commentMenuActions.blockUser.mutate({ userId: targetUserId });
          },
        },
      ],
    });
  }, [commentMenuActions.blockUser, commentMenuActions.deleteComment, commentMenuActions.reportComment, openFeedbackAlert]);

  const handleMentionPress = useCallback(async (segment) => {
    const username = String(segment || "").trim().replace(/^@+/, "");
    if (!username) return;
    try {
      const { data } = await apiClient.get("/users/search", {
        params: { q: username },
      });
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.data)
            ? data.data
            : [];
      const match =
        list
          .map((item) => item?.user || item)
          .find(
            (user) =>
              String(user?.username || "").toLowerCase() ===
              username.toLowerCase(),
          ) || null;
      if (!match?.id) {
        openFeedbackAlert("Bilgi", `${segment} kullanıcısı bulunamadı.`);
        return;
      }
      router.push({
        pathname: "/appointment/detail",
        params: {
          id: String(match.id),
          role: String(match?.role || "user"),
          name: String(match?.name || match?.full_name || ""),
          username: String(match?.username || username),
          profile_image: String(match?.profile_image || match?.avatar_url || ""),
          avatar_url: String(match?.avatar_url || match?.profile_image || ""),
        },
      });
    } catch {
      openFeedbackAlert("Bilgi", `${segment} profili şu anda açılamadı.`);
    }
  }, [openFeedbackAlert]);

  const handleHashtagPress = useCallback((segment) => {
    const hashtag = String(segment || "").trim().replace(/^#+/, "");
    if (!hashtag) return;
    router.push({
      pathname: "/discover",
      params: { hashtag },
    });
  }, []);

  const renderItem = useCallback(
    ({ item }) => (
      <CommentItem
        comment={item}
        currentUserId={currentUserId}
        onReply={handleReply}
        onToggleLike={handleToggleLike}
        onOpenUserProfile={onOpenUserProfile}
        onMentionPress={handleMentionPress}
        onHashtagPress={handleHashtagPress}
        onOpenActions={handleOpenActions}
        repliesExpanded={Boolean(expandedReplyIds[String(item.id)])}
        onToggleReplies={handleToggleReplies}
      />
    ),
    [currentUserId, expandedReplyIds, handleHashtagPress, handleMentionPress, handleOpenActions, handleReply, handleToggleLike, handleToggleReplies, onOpenUserProfile]
  );

  const keyExtractor = useCallback((item) => String(item.id), []);

  const emptyState = useMemo(() => {
    if (commentsQuery.isLoading) {
      return <ActivityIndicator color={PRIMARY} style={styles.loader} />;
    }
    return (
      <View style={styles.emptyWrap}>
        <Text style={styles.emptyTitle}>Henüz yorum yok.</Text>
        <Text style={styles.emptyText}>İlk yorumu yazarak konuşmayı başlatabilirsin.</Text>
      </View>
    );
  }, [commentsQuery.isLoading]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { height: SHEET_HEIGHT, paddingBottom: keyboardHeight }]}>
          <View style={styles.handle} />
          <AppHeader
            title={title}
            bordered
            leftContent={<View style={styles.headerPlaceholder} />}
            rightContentPill={false}
            rightContent={
              <AppHeader.IconButton
                icon="close"
                onPress={onClose}
                style={styles.closeButton}
              />
            }
          />

          <FlatList
            data={comments}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            style={styles.list}
            contentContainerStyle={comments.length ? styles.listContent : styles.listEmptyContent}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={8}
            showsVerticalScrollIndicator={false}
            removeClippedSubviews={Platform.OS === "android"}
            ListEmptyComponent={emptyState}
          />

          <CommentInput
            value={commentText}
            onChangeText={setCommentText}
            onSubmit={handleSubmit}
            currentUser={resolvedCurrentUser}
            replyTarget={replyTo}
            onCancelReply={handleCancelReply}
            isSubmitting={createComment.isPending}
          />
        </View>

        <Modal
          visible={actionSheet.visible}
          transparent
          animationType="fade"
          onRequestClose={closeActionSheet}
        >
          <View style={styles.actionSheetOverlay}>
            <Pressable style={styles.actionSheetBackdrop} onPress={closeActionSheet} />
            <View style={[styles.actionSheetCard, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
              <Text style={styles.actionSheetTitle}>{actionSheet.title}</Text>
              {actionSheet.actions.map((action) => (
                <Pressable
                  key={action.key}
                  onPress={() => {
                    closeActionSheet();
                    action.onPress?.();
                  }}
                  style={({ pressed }) => [
                    styles.actionSheetButton,
                    pressed ? styles.actionSheetButtonPressed : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.actionSheetButtonText,
                      action.destructive ? styles.actionSheetButtonTextDestructive : null,
                    ]}
                  >
                    {action.label}
                  </Text>
                </Pressable>
              ))}
              <Pressable onPress={closeActionSheet} style={({ pressed }) => [
                styles.actionSheetCancel,
                pressed ? styles.actionSheetButtonPressed : null,
              ]}>
                <Text style={styles.actionSheetCancelText}>Vazgeç</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        <AppAlert
          visible={feedbackAlert.visible}
          title={feedbackAlert.title}
          message={feedbackAlert.message}
          buttonText={feedbackAlert.buttonText}
          onClose={closeFeedbackAlert}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.16)",
  },
  backdrop: {
    flex: 1,
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 999,
    backgroundColor: "#D7DCE5",
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 2,
  },
  headerPlaceholder: {
    width: 40,
    height: 40,
  },
  closeButton: {
    borderWidth: 0,
    backgroundColor: "#F8FAFC",
  },
  list: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
  },
  listEmptyContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  emptyWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
  },
  emptyText: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    color: "#8A93A3",
  },
  loader: {
    marginTop: 28,
  },
  actionSheetOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.18)",
  },
  actionSheetBackdrop: {
    flex: 1,
  },
  actionSheetCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 24,
  },
  actionSheetTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 10,
  },
  actionSheetButton: {
    minHeight: 48,
    borderRadius: 16,
    paddingHorizontal: 14,
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    marginTop: 8,
  },
  actionSheetButtonPressed: {
    opacity: 0.78,
  },
  actionSheetButtonText: {
    fontSize: 14.5,
    fontWeight: "600",
    color: "#1F2937",
  },
  actionSheetButtonTextDestructive: {
    color: "#DC2626",
  },
  actionSheetCancel: {
    minHeight: 48,
    borderRadius: 16,
    paddingHorizontal: 14,
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  actionSheetCancelText: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#4B5563",
    textAlign: "center",
  },
});
