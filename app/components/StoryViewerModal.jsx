import { Ionicons } from "@expo/vector-icons";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { PinchGestureHandler } from "react-native-gesture-handler";
import { getAvatarInitials } from "../src/lib/avatar";

const PRIMARY = "#A34A38";
const SCREEN = Dimensions.get("window");
const COMMENT_SHEET_HEIGHT = SCREEN.height * 0.72;
const STORY_OVERLAY_MAX_WIDTH_RATIO = 0.78;
const STORY_FONT_STYLES = {
  classic: {},
  modern: { fontStyle: "italic" },
  neon: { fontWeight: "700", letterSpacing: 1.2 },
  daktilo: { fontFamily: "Courier" },
};

function StoryVideoPlayer({ uri, paused }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.muted = false;
  });

  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused, player]);

  return (
    <VideoView player={player} style={styles.storyViewerMedia} contentFit="cover" nativeControls={false} />
  );
}

function AvatarFallback({ uri, label, style, imageStyle, textStyle, fallbackStyle }) {
  if (uri) {
    return <Image source={{ uri }} style={[style, imageStyle]} />;
  }

  return (
    <View style={[style, styles.avatarFallbackBase, fallbackStyle]}>
      <Text style={[styles.avatarFallbackTextBase, textStyle]}>{getAvatarInitials(label)}</Text>
    </View>
  );
}

export default function StoryViewerModal({
  visible,
  onRequestClose,
  insets,
  translateY,
  panHandlers,
  progressItems = [],
  currentIndex = 0,
  progressToken = "",
  progressDurationMs = 5000,
  currentItem,
  currentMediaUrl,
  paused = false,
  zoomScale,
  pinchEnabled = false,
  onPinchGestureEvent,
  onPinchStateChange,
  overlayTexts = [],
  visibleCaption = "",
  onOpenProfile,
  profileImageUri,
  profileLabel = "Kullanıcı",
  timeText = "",
  isCloseFriends = false,
  menuOpen = false,
  menuBusy = false,
  onOpenMenu,
  onCloseMenu,
  onDelete,
  onReport,
  isOwnStory = false,
  touchDisabled = false,
  onPressIn,
  onPressOut,
  onTap,
  bottomPanHandlers,
  onOpenInsights,
  onToggleLike,
  likesCount = 0,
  commentsCount = 0,
  insightsVisible = false,
  onCloseInsights,
  insightsTab = "viewers",
  onChangeInsightsTab,
  viewers = [],
  comments = [],
  viewersLoading = false,
  commentsLoading = false,
  renderViewerItem,
  renderCommentItem,
  commentAvatarUri,
  commentAvatarLabel = "Sen",
  commentText = "",
  onChangeCommentText,
  onSendComment,
}) {
  const mediaScale = zoomScale || 1;
  const stageTranslateY = translateY || 0;
  const activeProgressAnim = useRef(new Animated.Value(0)).current;
  const pausedProgressRef = useRef(0);
  const [progressTrackWidth, setProgressTrackWidth] = useState(0);
  const activeInsightsLoading = insightsTab === "viewers" ? viewersLoading : commentsLoading;
  const activeInsightsData = insightsTab === "viewers" ? viewers : comments;
  const activeInsightsRenderer = insightsTab === "viewers" ? renderViewerItem : renderCommentItem;
  const profilePressDisabled = !onOpenProfile;

  const mediaNode = useMemo(() => {
    if (currentItem?.media_type === "video") {
      return (
        <StoryVideoPlayer
          key={`story-video-${currentItem?.id || "current"}`}
          uri={encodeURI(currentMediaUrl || "")}
          paused={paused}
        />
      );
    }

    return (
      <Image
        source={
          currentMediaUrl
            ? { uri: currentMediaUrl }
            : require("../assets/images/logo.png")
        }
        style={styles.storyViewerMedia}
        resizeMode="cover"
      />
    );
  }, [currentItem?.id, currentItem?.media_type, currentMediaUrl, paused]);

  const mediaContent = (
    <Animated.View style={[styles.storyZoomSurface, { transform: [{ scale: mediaScale }] }]}>
      {mediaNode}
      {overlayTexts.length > 0 ? (
        <View pointerEvents="none" style={styles.storyOverlayLayer}>
          {overlayTexts.map((item, index) => {
            const left =
              Math.max(0, Math.min(1 - STORY_OVERLAY_MAX_WIDTH_RATIO, Number(item?.x || 0))) * 100;
            const top = Math.max(0, Math.min(0.86, Number(item?.y || 0))) * 100;
            return (
              <View
                key={`story-overlay-${index}-${item?.text?.slice(0, 8) || "txt"}`}
                style={[
                  styles.storyOverlayTextWrap,
                  {
                    left: `${left}%`,
                    top: `${top}%`,
                    transform: [{ scale: Math.max(0.6, Math.min(2.4, Number(item?.scale || 1))) }],
                  },
                ]}
              >
                <Text
                  style={[
                    styles.storyOverlayText,
                    { color: item?.color || "#fff" },
                    STORY_FONT_STYLES[item?.fontPreset] || STORY_FONT_STYLES.classic,
                  ]}
                >
                  {item?.text}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </Animated.View>
  );

  useEffect(() => {
    activeProgressAnim.stopAnimation();
    pausedProgressRef.current = 0;
    activeProgressAnim.setValue(0);
  }, [activeProgressAnim, progressToken, visible]);

  useEffect(() => {
    if (!visible) return;

    if (paused) {
      activeProgressAnim.stopAnimation((value) => {
        pausedProgressRef.current = value || 0;
      });
      return;
    }

    const remaining = Math.max(0, 1 - pausedProgressRef.current);
    if (!remaining || !progressDurationMs) return;

    activeProgressAnim.setValue(pausedProgressRef.current);
    Animated.timing(activeProgressAnim, {
      toValue: 1,
      duration: Math.max(16, Math.round(progressDurationMs * remaining)),
      useNativeDriver: false,
    }).start();
  }, [activeProgressAnim, paused, progressDurationMs, visible]);

  return (
    <Modal visible={visible} transparent={false} animationType="none" onRequestClose={onRequestClose}>
      <View style={styles.storyViewerRoot}>
        <Animated.View
          style={[styles.storyViewerContent, { transform: [{ translateY: stageTranslateY }] }]}
          {...(panHandlers || {})}
        >
          <View style={styles.storyViewerStage}>
            <View
              style={[
                styles.storyViewerFrame,
                {
                  marginTop: Math.max((insets?.top || 0) + 6, 18),
                  marginBottom: Math.max((insets?.bottom || 0) + 18, 18),
                },
              ]}
            >
              <View style={styles.storyViewerMediaWrap}>
                {pinchEnabled ? (
                  <PinchGestureHandler
                    enabled={pinchEnabled}
                    onGestureEvent={onPinchGestureEvent}
                    onHandlerStateChange={onPinchStateChange}
                  >
                    {mediaContent}
                  </PinchGestureHandler>
                ) : (
                  mediaContent
                )}
                {visibleCaption ? (
                  <View style={styles.storyViewerCaptionWrap}>
                    <Text style={styles.storyViewerCaption}>{visibleCaption}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.storyViewerTopSafe}>
                <View style={styles.storyProgressRow}>
                  {progressItems.map((item, index) => {
                    const isDone = index < currentIndex;
                    const isActive = index === currentIndex;
                    return (
                      <View key={`story-progress-${item?.id || index}`} style={styles.storyProgressTrack}>
                        <View
                          onLayout={(event) => {
                            if (!progressTrackWidth) {
                              setProgressTrackWidth(event.nativeEvent.layout.width || 0);
                            }
                          }}
                          style={styles.storyProgressFillMeasure}
                        />
                        {isActive ? (
                          <Animated.View
                            style={[
                              styles.storyProgressFill,
                              progressTrackWidth > 0
                                ? {
                                    width: activeProgressAnim.interpolate({
                                      inputRange: [0, 1],
                                      outputRange: [0, progressTrackWidth],
                                    }),
                                  }
                                : null,
                            ]}
                          />
                        ) : (
                          <View
                            style={[
                              styles.storyProgressFill,
                              isDone && styles.storyProgressFillDone,
                            ]}
                          />
                        )}
                      </View>
                    );
                  })}
                </View>

                <View style={styles.storyViewerHeader}>
                  <TouchableOpacity
                    style={styles.storyViewerUserRow}
                    activeOpacity={0.85}
                    onPress={onOpenProfile}
                    disabled={profilePressDisabled}
                  >
                    <AvatarFallback
                      uri={profileImageUri}
                      label={profileLabel}
                      style={styles.storyViewerAvatar}
                      fallbackStyle={styles.storyViewerAvatarFallback}
                      textStyle={styles.storyViewerAvatarText}
                    />
                    <View style={styles.storyViewerIdentityCopy}>
                      <View style={styles.storyViewerNameRow}>
                        <Text style={styles.storyViewerName}>{profileLabel}</Text>
                        {isCloseFriends ? (
                          <View style={styles.storyViewerCloseFriendsBadge}>
                            <Ionicons name="star" size={11} color="#fff" />
                          </View>
                        ) : null}
                      </View>
                      {timeText ? <Text style={styles.storyViewerMetaText}>{timeText}</Text> : null}
                    </View>
                  </TouchableOpacity>
                  <View style={styles.storyViewerHeaderActions}>
                    <TouchableOpacity style={styles.storyViewerMenuButton} onPress={onOpenMenu}>
                      <Ionicons name="ellipsis-horizontal" size={20} color="#fff" />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.storyViewerClose} onPress={onRequestClose}>
                      <Ionicons name="close" size={24} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              <Pressable
                style={styles.storyViewerTouchRow}
                pointerEvents={menuOpen || touchDisabled ? "none" : "auto"}
                onPressIn={onPressIn}
                onPressOut={onPressOut}
                onPress={onTap}
              >
                <View style={styles.storyViewerTouchZone} />
                <View style={styles.storyViewerTouchZone} />
              </Pressable>

              {menuOpen ? (
                <View style={styles.storyMenuOverlay}>
                  <Pressable style={styles.storyMenuBackdrop} onPress={onCloseMenu} />
                  <View style={styles.storyMenuCard}>
                    {isOwnStory ? (
                      <TouchableOpacity style={styles.storyMenuItem} disabled={menuBusy} onPress={onDelete}>
                        <Text style={[styles.storyMenuItemText, styles.storyMenuDangerText]}>
                          {menuBusy ? "Siliniyor..." : "Hikayeyi Sil"}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity style={styles.storyMenuItem} disabled={menuBusy} onPress={onReport}>
                        <Text style={styles.storyMenuItemText}>Şikayet Et</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={[styles.storyMenuItem, styles.storyMenuCancel]}
                      disabled={menuBusy}
                      onPress={onCloseMenu}
                    >
                      <Text style={styles.storyMenuCancelText}>Vazgeç</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </View>

            <View
              style={[styles.storyViewerBottomBar, { paddingBottom: Math.max(insets?.bottom || 0, 8) }]}
              {...(bottomPanHandlers || {})}
              pointerEvents="auto"
            >
              {isOwnStory ? (
                <TouchableOpacity
                  style={[styles.storyViewerBottomChip, styles.storyViewerBottomChipWide]}
                  activeOpacity={0.9}
                  onPress={() => onOpenInsights?.("viewers")}
                >
                  <Ionicons name="chevron-up" size={18} color="#fff" />
                  <Text style={styles.storyViewerBottomText}>Görüntüleyenler</Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.storyViewerBottomChip}
                    activeOpacity={0.9}
                    onPress={() => onOpenInsights?.("comments")}
                  >
                    <Ionicons name="chatbubble-outline" size={18} color="#fff" />
                    <Text style={styles.storyViewerBottomText}>{commentsCount}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.storyViewerBottomChip} activeOpacity={0.9} onPress={onToggleLike}>
                    <Ionicons
                      name={currentItem?.liked_by_me ? "heart" : "heart-outline"}
                      size={18}
                      color={currentItem?.liked_by_me ? "#FFCDD2" : "#fff"}
                    />
                    <Text style={styles.storyViewerBottomText}>{likesCount}</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>

            <Modal transparent animationType="fade" visible={insightsVisible} onRequestClose={onCloseInsights}>
              <View style={styles.storyViewersOverlay}>
                <TouchableOpacity style={styles.storyViewersBackdrop} activeOpacity={1} onPress={onCloseInsights} />
                <View style={styles.storyViewersSheet}>
                  <View style={styles.commentDragArea}>
                    <View style={styles.commentHandle} />
                    <View style={styles.commentHeader}>
                      <Text style={styles.commentTitle}>
                        {insightsTab === "comments" ? "Yorumlar" : "Görüntüleyenler"}
                      </Text>
                      <TouchableOpacity onPress={onCloseInsights}>
                        <Ionicons name="close" size={20} color="#6b7280" />
                      </TouchableOpacity>
                    </View>
                    {isOwnStory ? (
                      <View style={styles.storyInsightTabs}>
                        <TouchableOpacity
                          style={[styles.storyInsightTab, insightsTab === "comments" && styles.storyInsightTabActive]}
                          onPress={() => onChangeInsightsTab?.("comments")}
                        >
                          <Text
                            style={[
                              styles.storyInsightTabText,
                              insightsTab === "comments" && styles.storyInsightTabTextActive,
                            ]}
                          >
                            Yorumlar
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.storyInsightTab, insightsTab === "viewers" && styles.storyInsightTabActive]}
                          onPress={() => onChangeInsightsTab?.("viewers")}
                        >
                          <Text
                            style={[
                              styles.storyInsightTabText,
                              insightsTab === "viewers" && styles.storyInsightTabTextActive,
                            ]}
                          >
                            Görüntüleyenler
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                    <Text style={styles.storyViewersCountText}>
                      {insightsTab === "comments"
                        ? `${comments.length} yorum`
                        : `${viewers.length} kişi görüntüledi`}
                    </Text>
                  </View>
                  {activeInsightsLoading ? (
                    <ActivityIndicator style={{ marginTop: 16 }} color={PRIMARY} />
                  ) : (
                    <>
                      <FlatList
                        data={activeInsightsData}
                        keyExtractor={(item, index) => String(item?.id || item?.user?.id || `story-item-${index}`)}
                        renderItem={activeInsightsRenderer}
                        style={styles.commentListView}
                        contentContainerStyle={styles.storyViewersList}
                        keyboardShouldPersistTaps="handled"
                        ListEmptyComponent={
                          <Text style={styles.storyViewersEmpty}>
                            {insightsTab === "viewers" ? "Henüz görüntüleyen yok." : "Henüz yorum yok."}
                          </Text>
                        }
                      />
                      {insightsTab === "comments" ? (
                        <View
                          style={[
                            styles.commentComposerWrap,
                            styles.storyComposerWrap,
                            { bottom: Math.max(insets?.bottom || 0, 18) },
                          ]}
                        >
                          <View style={styles.commentInputRow}>
                            <AvatarFallback
                              uri={commentAvatarUri}
                              label={commentAvatarLabel}
                              style={styles.commentInputAvatar}
                              textStyle={styles.commentInputAvatarText}
                            />
                            <TextInput
                              style={styles.commentInput}
                              placeholder="Hikaye yorumun..."
                              placeholderTextColor="#9ca3af"
                              value={commentText}
                              onChangeText={onChangeCommentText}
                            />
                            <TouchableOpacity style={styles.commentSend} onPress={onSendComment}>
                              <Ionicons name="send" size={16} color="#fff" />
                            </TouchableOpacity>
                          </View>
                        </View>
                      ) : null}
                    </>
                  )}
                </View>
              </View>
            </Modal>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  avatarFallbackBase: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f1e7e3",
  },
  avatarFallbackTextBase: {
    fontSize: 12,
    fontWeight: "800",
    color: PRIMARY,
  },
  storyViewerRoot: {
    flex: 1,
    backgroundColor: "#000",
  },
  storyViewerContent: {
    flex: 1,
    justifyContent: "flex-start",
  },
  storyViewerStage: {
    flex: 1,
    paddingHorizontal: 6,
  },
  storyViewerFrame: {
    flex: 1,
    position: "relative",
    overflow: "hidden",
    borderRadius: 28,
    backgroundColor: "#0a0f18",
  },
  storyViewerTopSafe: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  storyProgressRow: {
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
  },
  storyProgressTrack: {
    flex: 1,
    height: 3,
    backgroundColor: "rgba(255,255,255,0.35)",
    borderRadius: 2,
    overflow: "hidden",
  },
  storyProgressFill: {
    width: 0,
    height: "100%",
    backgroundColor: "#fff",
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
  },
  storyProgressFillDone: {
    width: "100%",
  },
  storyProgressFillMeasure: {
    ...StyleSheet.absoluteFill,
    opacity: 0,
  },
  storyViewerHeader: {
    paddingHorizontal: 12,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  storyViewerHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  storyViewerUserRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  storyViewerIdentityCopy: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  storyViewerNameRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  storyViewerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    overflow: "hidden",
  },
  storyViewerAvatarFallback: {
    backgroundColor: "#FFF5EF",
    borderWidth: 2,
    borderColor: PRIMARY,
  },
  storyViewerAvatarText: {
    fontSize: 11,
    color: PRIMARY,
  },
  storyViewerName: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
  storyViewerMetaText: {
    marginTop: 2,
    color: "rgba(255,255,255,0.72)",
    fontSize: 12,
    fontWeight: "500",
  },
  storyViewerCloseFriendsBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    marginLeft: 6,
    backgroundColor: "#22c55e",
    alignItems: "center",
    justifyContent: "center",
  },
  storyViewerClose: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  storyViewerMenuButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  storyMenuOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  storyMenuBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.34)",
  },
  storyMenuCard: {
    width: "100%",
    maxWidth: 280,
    backgroundColor: "#fff",
    borderRadius: 22,
    paddingTop: 10,
    paddingBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
    elevation: 10,
  },
  storyMenuItem: {
    minHeight: 54,
    paddingHorizontal: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  storyMenuItemText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  storyMenuDangerText: {
    color: "#dc2626",
  },
  storyMenuCancel: {
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    marginTop: 6,
    paddingTop: 14,
  },
  storyMenuCancelText: {
    fontSize: 15,
    fontWeight: "700",
    color: PRIMARY,
  },
  storyViewerMediaWrap: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
    borderRadius: 28,
    backgroundColor: "#000000",
  },
  storyZoomSurface: {
    flex: 1,
  },
  storyViewerMedia: {
    width: "100%",
    height: "100%",
  },
  storyOverlayLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 8,
  },
  storyOverlayTextWrap: {
    position: "absolute",
    maxWidth: `${STORY_OVERLAY_MAX_WIDTH_RATIO * 100}%`,
  },
  storyOverlayText: {
    fontSize: 34,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.24)",
    textShadowRadius: 7,
    textShadowOffset: { width: 0, height: 2 },
  },
  storyViewerCaptionWrap: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 20,
    backgroundColor: "rgba(0,0,0,0.35)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  storyViewerCaption: {
    color: "#fff",
    fontSize: 14,
    lineHeight: 20,
  },
  storyViewerTouchRow: {
    position: "absolute",
    top: 92,
    bottom: 74,
    left: 0,
    right: 0,
    flexDirection: "row",
  },
  storyViewerTouchZone: {
    flex: 1,
  },
  storyViewerBottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 18,
    paddingHorizontal: 12,
    paddingTop: 6,
    backgroundColor: "#000000",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  storyViewerBottomChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: "rgba(7,12,18,0.78)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  storyViewerBottomChipWide: {
    flex: 1.45,
  },
  storyViewerBottomText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  commentHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#e5e7eb",
    alignSelf: "center",
    marginBottom: 8,
  },
  commentDragArea: {
    paddingTop: 2,
    paddingBottom: 4,
  },
  commentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 8,
  },
  commentTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937",
  },
  storyViewersCountText: {
    fontSize: 13,
    color: "#6B7280",
    paddingBottom: 8,
  },
  storyViewersOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 40,
    justifyContent: "flex-end",
  },
  storyViewersBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.32)",
  },
  storyViewersSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 18,
    height: COMMENT_SHEET_HEIGHT,
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  commentListView: {
    flex: 1,
  },
  storyViewersList: {
    paddingTop: 8,
    paddingBottom: 24,
  },
  storyInsightTabs: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#F3F4F6",
    borderRadius: 999,
    padding: 4,
    marginBottom: 10,
  },
  storyInsightTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  storyInsightTabActive: {
    backgroundColor: "#20242C",
  },
  storyInsightTabText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#6B7280",
    letterSpacing: -0.2,
  },
  storyInsightTabTextActive: {
    color: "#FFFFFF",
  },
  storyViewersEmpty: {
    textAlign: "center",
    color: "#6B7280",
    paddingTop: 28,
    fontSize: 14,
    fontWeight: "600",
  },
  commentComposerWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#EEF0F3",
    backgroundColor: "#FFFFFF",
  },
  storyComposerWrap: {},
  commentInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  commentInputAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#f1e7e3",
  },
  commentInputAvatarText: {
    fontSize: 10,
    color: PRIMARY,
    fontWeight: "800",
  },
  commentInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#ead9d3",
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#111827",
    backgroundColor: "#fff",
  },
  commentSend: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
});
