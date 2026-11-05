import { Ionicons } from "@expo/vector-icons";
import React, { memo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import AvatarWithFallback from "../AvatarWithFallback";
import {
  formatCommentRelativeTime,
  mediaUrl,
  resolveUserUsername,
} from "../../src/services/commentsService";

const PRIMARY = "#A34A38";

function CommentItemComponent({
  comment,
  targetCommentId,
  onTargetRef,
  onOpenImage,
  currentUserId,
  onReply,
  onToggleLike,
  onOpenUserProfile,
  onMentionPress,
  onHashtagPress,
  onOpenActions,
  repliesExpanded = false,
  onToggleReplies,
  level = 0,
}) {
  const avatarUri = mediaUrl(comment?.user?.avatar);
  const authorId = Number(comment?.user_id || comment?.user?.id || 0);
  const isMine = authorId > 0 && authorId === Number(currentUserId || 0);
  const hasReplies = Number(comment?.replies_count || comment?.replies?.length || 0) > 0;
  const replyCount = Number(comment?.replies_count || comment?.replies?.length || 0);
  const likesCount = Number(comment?.likes_count || 0);
  const timeLabel = formatCommentRelativeTime(comment?.created_at);
  const username = resolveUserUsername(comment?.user || comment);
  const userLabel = username ? `@${username}` : "kullanici";
  const segments = String(comment?.body || "").split(/([@#][\p{L}\p{N}_.]+)/gu);

  return (
    <View
      ref={String(comment?.id) === String(targetCommentId) ? onTargetRef : undefined}
      collapsable={false}
      style={[styles.outer, level > 0 ? styles.replyOuter : null,
        String(comment?.id) === String(targetCommentId) ? styles.targetComment : null]}
    >
      <View style={styles.row}>
        <Pressable onPress={() => onOpenUserProfile?.(comment?.user)} style={styles.avatarPress}>
          <AvatarWithFallback
            uri={avatarUri}
            label={userLabel}
            style={[styles.avatar, level > 0 ? styles.replyAvatar : null]}
            textStyle={level > 0 ? styles.replyAvatarText : styles.avatarText}
          />
        </Pressable>

        <View style={styles.content}>
          <View style={styles.headerRow}>
            <View style={styles.nameWrap}>
              <Pressable onPress={() => onOpenUserProfile?.(comment?.user)} style={styles.namePress}>
                <Text style={styles.name} numberOfLines={1}>
                  {userLabel}
                </Text>
              </Pressable>
              {timeLabel ? <Text style={styles.meta}>{timeLabel}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Yorum seçenekleri" onPress={() => onOpenActions?.(comment, isMine)} hitSlop={8} style={styles.menuButton}>
              <Ionicons name="ellipsis-horizontal" size={16} color="#9CA3AF" />
            </Pressable>
          </View>

          {comment?.body ? <Text style={styles.body}>
            {segments.map((segment, index) => {
              const isMention = /^@/.test(segment);
              const isHashtag = /^#/.test(segment);
              if (!isMention && !isHashtag) {
                return <Text key={`seg-${comment?.id}-${index}`}>{segment}</Text>;
              }

              return (
                <Text
                  key={`seg-${comment?.id}-${index}`}
                  style={styles.highlightText}
                  onPress={() => {
                    if (isMention) {
                      onMentionPress?.(segment);
                      return;
                    }
                    onHashtagPress?.(segment);
                  }}
                >
                  {segment}
                </Text>
              );
            })}
          </Text> : null}

          {comment?.image_url ? (
            <Pressable onPress={() => onOpenImage?.(comment.image_url)} accessibilityRole="button" accessibilityLabel="Yorum fotoğrafını büyüt"
              style={[styles.photoWrap, level > 0 ? styles.replyPhotoWrap : null]}>
              <Image source={{ uri: comment.image_url }} style={styles.photo} resizeMode="cover" />
              <View style={styles.photoExpand}><Ionicons name="expand-outline" size={13} color="#FFFFFF" /></View>
            </Pressable>
          ) : null}

          <View style={styles.actionsRow}>
            <Pressable
              onPress={() =>
                !comment?.like_pending
                  ? onToggleLike?.(comment)
                  : null
              }
              hitSlop={8}
              accessibilityRole="button" accessibilityLabel={comment?.is_liked_by_me ? "Yorum beğenisini geri al" : "Yorumu beğen"}
              style={({ pressed }) => [styles.actionButton, pressed ? styles.actionPressed : null]}
            >
              <Ionicons
                name={comment?.is_liked_by_me ? "heart" : "heart-outline"}
                size={15}
                color={comment?.is_liked_by_me ? "#E05666" : "#7B8190"}
              />
              <Text style={[styles.actionText, comment?.is_liked_by_me ? styles.actionTextActive : null]}>
                {likesCount}
              </Text>
            </Pressable>

            <View style={styles.actionStatic}>
              <Ionicons name="chatbubble-outline" size={14} color="#7B8190" />
              <Text style={styles.actionText}>{replyCount}</Text>
            </View>

            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => onReply?.(comment)} style={({ pressed }) => [styles.replyAction, pressed ? styles.actionPressed : null]}>
              <Text style={styles.replyActionText}>Yanıtla</Text>
            </Pressable>
          </View>

          {hasReplies && level === 0 ? (
            <Pressable onPress={() => onToggleReplies?.(comment?.id)} style={styles.replyToggle}>
              <View style={styles.replyToggleLine} />
              <Text style={styles.replyToggleText}>
                {repliesExpanded ? "Yanıtları gizle" : `${replyCount} yanıtı gör`}
              </Text>
            </Pressable>
          ) : null}

          {hasReplies && repliesExpanded && Array.isArray(comment?.replies) ? (
            <View style={styles.repliesWrap}>
              {comment.replies.map((reply) => (
                <CommentItem
                  key={`reply-${reply.id}`}
                  comment={reply}
                  onOpenImage={onOpenImage}
                  targetCommentId={targetCommentId}
                  onTargetRef={onTargetRef}
                  currentUserId={currentUserId}
                  onReply={onReply}
                  onToggleLike={onToggleLike}
                  onOpenUserProfile={onOpenUserProfile}
                  onMentionPress={onMentionPress}
                  onHashtagPress={onHashtagPress}
                  onOpenActions={onOpenActions}
                  level={level + 1}
                />
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const CommentItem = memo(CommentItemComponent, (prev, next) => {
  if (prev.targetCommentId !== next.targetCommentId || prev.onTargetRef !== next.onTargetRef) return false;
  if (prev.onOpenImage !== next.onOpenImage) return false;
  if (prev.repliesExpanded !== next.repliesExpanded) return false;
  if (prev.currentUserId !== next.currentUserId) return false;
  if (prev.level !== next.level) return false;
  return prev.comment === next.comment;
});

export default CommentItem;

const styles = StyleSheet.create({
  targetComment: { backgroundColor: "#F7ECE8", borderRadius: 12 },
  photoWrap: { width: 112, height: 112, borderRadius: 14, overflow: "hidden", marginTop: 8, backgroundColor: "#F3F0ED", borderWidth: 1, borderColor: "#E8E2DD" },
  replyPhotoWrap: { width: 88, height: 88, borderRadius: 12 },
  photo: { width: "100%", height: "100%" },
  photoExpand: { position: "absolute", right: 5, bottom: 5, width: 22, height: 22, borderRadius: 7, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" },
  outer: {
    paddingVertical: 8,
  },
  replyOuter: {
    paddingVertical: 6,
  },
  row: {
    flexDirection: "row",
    gap: 8,
  },
  avatarPress: {
    alignSelf: "flex-start",
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F7ECE8",
  },
  replyAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  avatarText: {
    fontSize: 12,
  },
  replyAvatarText: {
    fontSize: 10,
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  nameWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  namePress: { flexShrink: 1, minWidth: 0 },
  name: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: "#111827",
  },
  meta: {
    flexShrink: 0,
    fontSize: 11,
    color: "#8A93A3",
  },
  body: {
    marginTop: 1,
    fontSize: 14,
    lineHeight: 20,
    color: "#374151",
  },
  highlightText: {
    fontWeight: "700",
    color: "#1D4ED8",
  },
  menuButton: {
    width: 24,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginTop: 2,
    minHeight: 28,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  actionStatic: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  actionText: {
    fontSize: 12.5,
    color: "#7B8190",
    fontWeight: "600",
  },
  actionTextActive: {
    color: "#E05666",
  },
  actionPressed: {
    opacity: 0.72,
  },
  replyAction: {
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  replyActionText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: PRIMARY,
  },
  replyToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
    minHeight: 28,
  },
  replyToggleLine: {
    width: 22,
    height: 1,
    backgroundColor: "#D7DCE5",
  },
  replyToggleText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#6B7280",
  },
  repliesWrap: {
    marginTop: 2,
    marginLeft: 0,
    paddingLeft: 8,
    borderLeftWidth: 1,
    borderLeftColor: "#EEF2F6",
  },
});
