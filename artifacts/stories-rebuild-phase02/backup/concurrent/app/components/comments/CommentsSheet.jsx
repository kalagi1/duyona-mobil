import { formFieldStyle } from "../../src/theme/formInput";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../../src/theme/emptyState";
import MenuBottomSheet from "../MenuBottomSheet";
import { openReportPage } from "../../src/lib/reportNavigation";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { optimizeImageForUpload } from "../../src/lib/optimizeImageUpload";
import { findCommentTarget } from "../../src/lib/postNotification";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Dimensions, FlatList, Image, Keyboard, KeyboardAvoidingView, TextInput, Platform, Pressable, PanResponder, useWindowDimensions, StyleSheet, Text, View } from "react-native";
import Modal from "../AppModal";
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
  inline = false,
  resizable = false,
  header = null,
  focusComments = 0,
  commentsClosed = false,
  postId,
  targetCommentId,
  onClose,
  currentUser,
  onCommentCountChange,
  onOpenUserProfile,
  title = "Yorumlar",
}) {
  const listRef = useRef(null);
  const { height: windowHeight } = useWindowDimensions();
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const resizeGesture = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => resizable && Math.abs(gesture.dy) > 6,
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy < -30) setSheetExpanded(true);
      else if (gesture.dy > 80 && !sheetExpanded) onClose?.();
      else if (gesture.dy > 30) setSheetExpanded(false);
    },
  }), [resizable, sheetExpanded, onClose]);
  const [headerHeight, setHeaderHeight] = useState(0);
  useEffect(() => {
    if (!inline || !focusComments || !headerHeight || targetCommentId) return;
    listRef.current?.scrollToOffset({ offset: headerHeight, animated: true });
  }, [inline, focusComments, headerHeight, targetCommentId]);
  const targetNodeRef = useRef(null);
  const scrollOffsetRef = useRef(0);
  const registerTarget = useCallback((node) => { targetNodeRef.current = node; }, []);
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [editingComment, setEditingComment] = useState(null);
  const [editText, setEditText] = useState("");
  const [editError, setEditError] = useState("");
  const [commentText, setCommentText] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [isPickingPhoto, setIsPickingPhoto] = useState(false);
  const [viewerImage, setViewerImage] = useState(null);
  const photoPickVersion = useRef(0);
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
    placeholderData: undefined,
    ...(targetCommentId ? { staleTime: 0, refetchOnMount: "always" } : {}),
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
    photoPickVersion.current += 1;
    setAttachment(null);
    setEditingComment(null);
    setViewerImage(null);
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
  const target = findCommentTarget(comments, targetCommentId);
  const isTargetReply = Boolean(target?.isReply);
  const targetRootId = target?.rootId;

  useEffect(() => {
    if (!visible || target?.index == null) return;
    let cancelled = false;
    let finished = false;
    let attempts = 0;
    let timer;
    const focusTarget = () => {
      if (cancelled || finished || attempts++ >= 24) return;
      const node = targetNodeRef.current;
      const scroll = listRef.current?.getNativeScrollRef();
      if (node && scroll) {
        scroll.measureInWindow((x, listY, width, height) => {
          if (cancelled || height <= 0) return;
          node.measureInWindow((targetX, targetY, targetWidth, targetHeight) => {
            if (cancelled || targetHeight <= 0) return;
            listRef.current?.scrollToOffset({
              offset: Math.max(0, scrollOffsetRef.current + targetY - listY - 16),
              animated: false,
            });
            finished = true;
          });
        });
      } else {
        listRef.current?.scrollToIndex({ index: target.index, animated: false, viewPosition: 0 });
      }
      timer = setTimeout(focusTarget, 150);
    };
    // Wait for the modal and expanded reply rows to finish their first layout.
    timer = setTimeout(focusTarget, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [visible, postId, targetCommentId, target?.index]);
  const currentUserId = resolveUserId(resolvedCurrentUser);

  const pickPhoto = async () => {
    if (isPickingPhoto || createComment.isPending) return;
    const version = ++photoPickVersion.current;
    setIsPickingPhoto(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        openFeedbackAlert("İzin gerekli", "Fotoğraf eklemek için galeri erişimine izin ver.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsMultipleSelection: false });
      if (result.canceled || !result.assets?.[0]) return;
      const photo = await optimizeImageForUpload(result.assets[0], "comment");
      if (version !== photoPickVersion.current) return;
      if (photo.size > 5 * 1024 * 1024) throw new Error("Fotoğraf en fazla 5 MB olabilir.");
      setAttachment({ uri: photo.uri, name: photo.name, mimeType: photo.type });
    } catch (error) {
      openFeedbackAlert("Fotoğraf eklenemedi", error?.message || "Lütfen tekrar dene.");
    } finally {
      setIsPickingPhoto(false);
    }
  };

  const handleSubmit = useCallback(async () => {
    const body = String(commentText || "").trim();
    if ((!body && !attachment) || !postId || createComment.isPending || isPickingPhoto) return;
    try {
      await createComment.mutateAsync({ body, parentId: replyTo?.id || null, attachment });
      setCommentText("");
      setAttachment(null);
      setReplyTo(null);
    } catch {
      // The mutation displays the error; keep text and photo available for retry.
    }
  }, [commentText, attachment, isPickingPhoto, createComment, postId, replyTo]);

  const handleToggleReplies = useCallback((commentId) => {
    setExpandedReplyIds((prev) => ({
      ...prev,
      [String(commentId)]: !(prev[String(commentId)] ?? (isTargetReply && String(targetRootId) === String(commentId))),
    }));
  }, [isTargetReply, targetRootId]);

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
            key: "edit",
            label: "Düzenle",
            onPress: () => { setEditText(comment?.body || ""); setEditError(""); setEditingComment(comment); },
          },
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
          label: "Bildir",
          onPress: () => {
            setActionSheet({ visible: false, title: "", actions: [] });
            if (!inline) onClose?.();
            openReportPage("comment", comment?.id);
          },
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
  }, [commentMenuActions.blockUser, commentMenuActions.deleteComment, inline, onClose, openFeedbackAlert]);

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
      <View style={inline ? { paddingHorizontal: 16, paddingVertical: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#EEE6E2" } : undefined}>
      <CommentItem
        comment={item}
        onOpenImage={setViewerImage}
        targetCommentId={targetCommentId}
        onTargetRef={registerTarget}
        currentUserId={currentUserId}
        onReply={handleReply}
        onToggleLike={handleToggleLike}
        onOpenUserProfile={onOpenUserProfile}
        onMentionPress={handleMentionPress}
        onHashtagPress={handleHashtagPress}
        onOpenActions={handleOpenActions}
        repliesExpanded={expandedReplyIds[String(item.id)] ?? Boolean(isTargetReply && String(targetRootId) === String(item.id))}
        onToggleReplies={handleToggleReplies}
      />
      </View>
    ),
    [inline, targetCommentId, isTargetReply, targetRootId, registerTarget, currentUserId, expandedReplyIds, handleHashtagPress, handleMentionPress, handleOpenActions, handleReply, handleToggleLike, handleToggleReplies, onOpenUserProfile]
  );

  const keyExtractor = useCallback((item) => String(item.id), []);

  const emptyState = useMemo(() => {
    if (commentsQuery.isError) {
      return <Pressable onPress={() => commentsQuery.refetch()} style={styles.emptyWrap}>
        <Text style={styles.emptyTitle}>Yorumlar yüklenemedi.</Text>
        <Text style={styles.emptyText}>Tekrar denemek için dokun.</Text>
      </Pressable>;
    }
    if (commentsQuery.isLoading) {
      return <ActivityIndicator color={PRIMARY} style={styles.loader} />;
    }
    return (
      <View style={styles.emptyWrap}>
        <Text style={styles.emptyTitle}>Henüz yorum yok.</Text>
        <Text style={styles.emptyText}>İlk yorumu yazarak konuşmayı başlatabilirsin.</Text>
      </View>
    );
  }, [commentsQuery]);

  const Container = inline ? View : Modal;
  return (
    <Container {...(inline ? { style: { flex: 1 } } : {
      visible, transparent: true, animationType: "fade", onRequestClose: onClose,
      statusBarTranslucent: true,
      onShow: () => { setExpandedReplyIds({}); scrollOffsetRef.current = 0; },
    })}>
      <View style={inline ? { flex: 1, backgroundColor: "#fff" } : styles.overlay}>
        {!inline && <Pressable style={styles.backdrop} onPress={onClose} />}
        <View style={inline ? { flex: 1, backgroundColor: "#fff" } : [styles.sheet, { height: resizable ? Math.round(windowHeight * (sheetExpanded || keyboardHeight > 0 ? 0.94 : 0.68)) : SHEET_HEIGHT, paddingBottom: keyboardHeight }]}>
          {!inline && <><View {...(resizable ? resizeGesture.panHandlers : {})} style={{ minHeight: 32, justifyContent: "center" }}>
            <Pressable accessibilityRole="button" accessibilityLabel={sheetExpanded ? "Yorum panelini küçült" : "Yorum panelini genişlet"} onPress={() => setSheetExpanded(value => !value)}><View style={styles.handle} /></Pressable>
          </View>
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
          /></>}

          <FlatList
            ref={listRef}
            onScroll={(event) => { scrollOffsetRef.current = event.nativeEvent.contentOffset.y; }}
            scrollEventThrottle={16}
            onScrollToIndexFailed={({ index, averageItemLength }) => {
              listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
            }}
            ListHeaderComponent={<>
              {inline && <><View onLayout={event => setHeaderHeight(event.nativeEvent.layout.height)}>{header}</View>
                <Text style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, fontSize: 14, fontWeight: "600", color: "#29252A", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#EEE6E2" }}>Yorumlar</Text></>}
              {targetCommentId && !commentsQuery.isFetching && commentsQuery.isSuccess && !target
                ? <Text style={styles.emptyText}>Bu yorum silinmiş veya artık görüntülenemiyor.</Text> : null}
            </>}
            data={comments}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            style={styles.list}
            contentContainerStyle={inline ? { paddingBottom: 12 } : comments.length ? styles.listContent : styles.listEmptyContent}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={8}
            showsVerticalScrollIndicator={false}
            removeClippedSubviews={!targetCommentId && Platform.OS === "android"}
            ListEmptyComponent={emptyState}
          />

          {commentsClosed ? <Text style={{ padding: 16, color: "#8E756E" }}>Bu gönderi yorumlara kapalı.</Text> : <CommentInput
            attachment={attachment}
            onPickPhoto={pickPhoto}
            onRemovePhoto={() => setAttachment(null)}
            isPickingPhoto={isPickingPhoto}
            value={commentText}
            onChangeText={setCommentText}
            onSubmit={handleSubmit}
            currentUser={resolvedCurrentUser}
            replyTarget={replyTo}
            onCancelReply={handleCancelReply}
            isSubmitting={createComment.isPending}
          />}
        </View>

        <Modal visible={Boolean(editingComment)} transparent animationType="slide" onRequestClose={() => { if (!commentMenuActions.editComment.isPending) setEditingComment(null); }}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.editOverlay}>
            <View style={styles.editCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
              <Text style={styles.actionSheetTitle}>Yorumu düzenle</Text>
              <TextInput autoFocus multiline maxLength={2000} value={editText} onChangeText={setEditText} editable={!commentMenuActions.editComment.isPending} style={formFieldStyle(styles.editInput, true)} placeholder="Yorumun..." />
              {editingComment?.image_url ? <Image source={{ uri: editingComment.image_url }} style={{ width: 64, height: 64, borderRadius: 10 }} /> : null}
              {editError ? <Text style={{ color: "#B42318" }}>{editError}</Text> : null}
              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 20 }}>
                <Pressable disabled={commentMenuActions.editComment.isPending} onPress={() => setEditingComment(null)} style={{ padding: 12 }}><Text>Vazgeç</Text></Pressable>
                <Pressable accessibilityRole="button" disabled={commentMenuActions.editComment.isPending || (!editText.trim() && !editingComment?.image_url)} style={{ padding: 12 }} onPress={async () => {
                  try {
                    setEditError("");
                    await commentMenuActions.editComment.mutateAsync({ commentId: editingComment.id, body: editText.trim() });
                    setEditingComment(null);
                  } catch (error) { setEditError(error?.response?.data?.message || "Yorum güncellenemedi."); }
                }}>
                  {commentMenuActions.editComment.isPending ? <ActivityIndicator color={PRIMARY} /> : <Text style={{ color: PRIMARY, fontWeight: "700" }}>Kaydet</Text>}
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        <Modal visible={Boolean(viewerImage)} transparent animationType="fade" onRequestClose={() => setViewerImage(null)}>
          <View style={styles.imageViewer}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setViewerImage(null)} accessibilityLabel="Fotoğrafı kapat" />
            {viewerImage ? <Image pointerEvents="none" source={{ uri: viewerImage }} style={styles.viewerPhoto} resizeMode="contain" /> : null}
            <Pressable onPress={() => setViewerImage(null)} accessibilityLabel="Kapat" style={[styles.viewerClose, { top: insets.top + 12 }]}>
              <Ionicons name="close" size={26} color="#FFFFFF" />
            </Pressable>
          </View>
        </Modal>

        <MenuBottomSheet visible={actionSheet.visible} onClose={closeActionSheet}>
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
            </MenuBottomSheet>

        <AppAlert
          visible={feedbackAlert.visible}
          title={feedbackAlert.title}
          message={feedbackAlert.message}
          buttonText={feedbackAlert.buttonText}
          onClose={closeFeedbackAlert}
        />
      </View>
    </Container>
  );
}

const styles = StyleSheet.create({
  editOverlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.28)", justifyContent: "flex-end", padding: 0 ,
    paddingHorizontal: 0, paddingBottom: 0, alignItems: "stretch",
  },
  editCard: { backgroundColor: "#fff", borderRadius: 0, padding: 20, gap: 12 ,
    width: "100%", maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  editInput: { minHeight: 100, maxHeight: 220, textAlignVertical: "top", borderWidth: 1, borderColor: "#E8EAF0", borderRadius: 12, padding: 12, fontSize: 15, color: "#111827" },
  imageViewer: { flex: 1, backgroundColor: "rgba(0,0,0,0.96)", justifyContent: "center", alignItems: "center" },
  viewerPhoto: { width: "100%", height: "82%" },
  viewerClose: { position: "absolute", right: 18, width: 42, height: 42, borderRadius: 21, backgroundColor: "#333333", justifyContent: "center", alignItems: "center" },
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
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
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
   ...EMPTY_LAYOUT },
  emptyWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
   ...EMPTY_LAYOUT },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
   ...EMPTY_TITLE },
  emptyText: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    color: "#8A93A3",
   ...EMPTY_DESCRIPTION },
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
  actionSheetTitle: { fontSize: 18, fontWeight: "800", color: "#111827", marginBottom: 10 },
  actionSheetButton: { minHeight: 48, paddingVertical: 12, justifyContent: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#F0F1F4" },
  actionSheetButtonPressed: {
    opacity: 0.78,
  },
  actionSheetButtonText: { fontSize: 15, fontWeight: "600", color: "#111827" },
  actionSheetButtonTextDestructive: {
    color: "#DC2626",
  },
  actionSheetCancel: { minHeight: 48, justifyContent: "center", marginTop: 6 },
  actionSheetCancelText: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#4B5563",
    textAlign: "center",
  },
});
