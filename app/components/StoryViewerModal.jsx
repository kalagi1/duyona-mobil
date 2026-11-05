import { CLOSE_FRIENDS } from "../src/theme/closeFriends";
import { formFieldStyle } from "../src/theme/formInput";
import { STORY } from '../../modules/stories/theme';
import { StoryDrawingLayers } from "../../modules/stories/components/StoryDrawing";
import PlaybackVideo from "../../modules/stories/components/PlaybackVideo";
import { readStoryComposition } from "../../modules/stories/core/publish";
import { storyFrameLayout } from "../src/lib/storyLayout";
import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import MenuBottomSheet from "./MenuBottomSheet";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWindowDimensions, ActivityIndicator, Animated, AppState, Dimensions, FlatList, Image, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import Modal from "./AppModal";
import { PinchGestureHandler } from "react-native-gesture-handler";
import { getAvatarInitials } from "../src/lib/avatar";

const PRIMARY = STORY.brand;
const SCREEN = Dimensions.get("window");
const COMMENT_SHEET_HEIGHT = SCREEN.height * 0.72;
const STORY_OVERLAY_MAX_WIDTH_RATIO = 0.78;
const STORY_FONT_STYLES = {
  classic: {},
  modern: { fontStyle: "italic" },
  neon: { fontWeight: "700", letterSpacing: 1.2 },
  daktilo: { fontFamily: "Courier" },
};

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
  onAdvance,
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
  const window = useWindowDimensions();
  const [viewport, setViewport] = useState(null);
  const frame = storyFrameLayout(viewport?.width || window.width, viewport?.height || window.height, insets);
  const mediaScale = zoomScale || 1;
  const stageTranslateY = translateY || 0;
  const [activeProgressAnim] = useState(() => new Animated.Value(0));
  const pausedProgressRef = useRef(0);
  const [progressTrackWidth, setProgressTrackWidth] = useState(0);
  const activeInsightsLoading = insightsTab === "viewers" ? viewersLoading : commentsLoading;
  const activeInsightsData = insightsTab === "viewers" ? viewers : comments;
  const activeInsightsRenderer = insightsTab === "viewers" ? renderViewerItem : renderCommentItem;
  const profilePressDisabled = !onOpenProfile;
  const [overviewStoryId,setOverviewStoryId]=useState(null);
  const showOverview=isOwnStory&&overviewStoryId===currentItem?.id;

  const [appActive, setAppActive] = useState(AppState.currentState === "active");
  const [holding, setHolding] = useState(false);
  const [readyId, setReadyId] = useState(null);
  const [failedId, setFailedId] = useState(null);
  const advanceRef = useRef(onAdvance);
  const advancedRef = useRef(false);
  const pressStarted = useRef(0);
  const isVideo = currentItem?.media_type === "video";
  const composition = readStoryComposition(currentItem?.caption);
  const suspended = paused || holding || !appActive || menuOpen || insightsVisible || !visible;
  useEffect(() => { advanceRef.current = onAdvance; }, [onAdvance]);
  const advance = useCallback(() => { if (!advancedRef.current) { advancedRef.current = true; advanceRef.current?.(); } }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', value => setAppActive(value === 'active'));
    return () => subscription.remove();
  }, []);
  const mediaNode = isVideo ? (
    <PlaybackVideo key={currentItem?.id} uri={encodeURI(currentMediaUrl || '')} paused={suspended} muted={composition?.muted}
      onProgress={value => activeProgressAnim.setValue(value)} onEnd={advance} onError={() => setFailedId(currentItem?.id)} />
  ) : (
    <Image key={currentItem?.id} source={currentMediaUrl ? { uri: currentMediaUrl } : require('../assets/images/logo.png')}
      style={styles.storyViewerMedia} resizeMode="contain" onLoad={() => setReadyId(currentItem?.id)} onError={() => setFailedId(currentItem?.id)} />
  );

  const mediaContent = (
    <Animated.View style={[styles.storyZoomSurface, { transform: [{ scale: mediaScale }] }]}>
      {mediaNode}
      <StoryDrawingLayers layers={composition?.layers || []} />
      {composition?.layers?.filter(layer => layer.type === "text").map(layer => <Text key={layer.id} style={{ position: 'absolute', left: (layer.x || 0) / 1080 * frame.width, top: (layer.y || 0) / 1920 * frame.height,
        maxWidth: '84%', color: layer.color || '#fff', fontFamily: layer.fontFamily || undefined, fontWeight: layer.fontFamily ? '400' : '700',
        fontSize: (layer.fontSize || 72) * frame.width / 1080, lineHeight: (layer.fontSize || 72) * 1.3 * frame.width / 1080,
        paddingHorizontal: 24 * frame.width / 1080, paddingVertical: 12 * frame.width / 1080, textAlign: 'center', transform: [{ scale: layer.scale || 1 }, { rotate: `${layer.rotation || 0}rad` }] }}>{layer.text}</Text>)}
      {failedId === currentItem?.id && <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#18151B' }]}><Text style={{ color: '#fff' }}>Medya yüklenemedi. Geçmek için dokun.</Text></View>}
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
    advancedRef.current = false;
    activeProgressAnim.setValue(0);
  }, [activeProgressAnim, currentItem?.id, progressToken, visible]);

  useEffect(() => {
    if (isVideo || readyId !== currentItem?.id || failedId === currentItem?.id) return;
    if (suspended) {
      activeProgressAnim.stopAnimation(value => { pausedProgressRef.current = value || 0; });
      return;
    }
    const remaining = Math.max(0, 1 - pausedProgressRef.current);
    const animation = Animated.timing(activeProgressAnim, { toValue: 1, duration: Math.max(16, Math.round(progressDurationMs * remaining)), useNativeDriver: false });
    animation.start(({ finished }) => { if (finished) advance(); });
    return () => { activeProgressAnim.stopAnimation(value => { pausedProgressRef.current = value || 0; }); };
  }, [activeProgressAnim, suspended, progressDurationMs, readyId, failedId, currentItem?.id, isVideo, advance]);

  return (
    <Modal visible={visible} transparent={false} animationType="none" onRequestClose={menuOpen ? onCloseMenu : onRequestClose}>
      <View style={styles.storyViewerRoot} onLayout={({ nativeEvent: { layout } }) => setViewport(previous => previous?.width === layout.width && previous?.height === layout.height ? previous : layout)}>
        <Animated.View
          style={[styles.storyViewerContent, { transform: [{ translateY: stageTranslateY }] }]}
          {...(panHandlers || {})}
        >
          <View style={styles.storyViewerStage}>
            <View
              style={[
                styles.storyViewerFrame,
                {
                  ...frame,
                  position: "absolute",
                  flex: undefined,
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
                {(composition ? composition.caption : visibleCaption) ? (
                  <View style={styles.storyViewerCaptionWrap}>
                    <Text style={styles.storyViewerCaption}>{composition ? composition.caption : visibleCaption}</Text>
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
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Hikâye seçenekleri" style={styles.storyViewerMenuButton} onPress={onOpenMenu}>
                      <Ionicons name="ellipsis-horizontal" size={20} color="#fff" />
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Hikâyeyi kapat" style={styles.storyViewerClose} onPress={onRequestClose}>
                      <Ionicons name="close" size={24} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              <Pressable
                style={styles.storyViewerTouchRow}
                pointerEvents={menuOpen || touchDisabled ? "none" : "auto"}
                onPressIn={() => { pressStarted.current = Date.now(); setHolding(true); onPressIn?.(); }}
                onPressOut={() => { setHolding(false); onPressOut?.(); }}
                onPress={event => { if (Date.now() - pressStarted.current < 250) onTap?.({ nativeEvent: { ...event.nativeEvent, layout: { width: frame.width } } }); }}
              >
                <View style={styles.storyViewerTouchZone} />
                <View style={styles.storyViewerTouchZone} />
              </Pressable>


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
                    <Text style={styles.storyViewerBottomText}>Yorum yaz…</Text>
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

            <Modal transparent animationType="slide" visible={insightsVisible} onRequestClose={onCloseInsights} avoidKeyboard>
              <View style={styles.storyViewersOverlay}>
                <TouchableOpacity style={styles.storyViewersBackdrop} activeOpacity={1} onPress={onCloseInsights} />
                <View style={[styles.storyViewersSheet,{height:Math.min(COMMENT_SHEET_HEIGHT,window.height-(insets?.top||0)-24)}]}>
                  <View style={styles.commentDragArea}>
                    <View style={styles.commentHandle} />
                    <View style={styles.commentHeader}>
                      <Text style={styles.commentTitle}>
                        {showOverview?"İstatistikler":insightsTab === "comments" ? "Yorumlar" : "Görüntüleyenler"}
                      </Text>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Listeyi kapat" style={{width:44,height:44,alignItems:"center",justifyContent:"center"}} onPress={onCloseInsights}>
                        <Ionicons name="close" size={20} color="#6b7280" />
                      </TouchableOpacity>
                    </View>
                    {isOwnStory ? (
                      <View style={styles.storyInsightTabs}>
                        <TouchableOpacity accessibilityRole="tab" accessibilityLabel="Story istatistikleri" accessibilityState={{selected:showOverview}} style={[styles.storyInsightTab,showOverview&&styles.storyInsightTabActive]} onPress={()=>setOverviewStoryId(currentItem?.id)}><Text style={[styles.storyInsightTabText,showOverview&&styles.storyInsightTabTextActive]}>Özet</Text></TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.storyInsightTab, !showOverview&&insightsTab === "comments" && styles.storyInsightTabActive]}
                          onPress={() => {setOverviewStoryId(null);onChangeInsightsTab?.("comments");}}
                        >
                          <Text
                            style={[
                              styles.storyInsightTabText,
                              !showOverview&&insightsTab === "comments" && styles.storyInsightTabTextActive,
                            ]}
                          >
                            Yorumlar
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.storyInsightTab, !showOverview&&insightsTab === "viewers" && styles.storyInsightTabActive]}
                          onPress={() => {setOverviewStoryId(null);onChangeInsightsTab?.("viewers");}}
                        >
                          <Text
                            style={[
                              styles.storyInsightTabText,
                              !showOverview&&insightsTab === "viewers" && styles.storyInsightTabTextActive,
                            ]}
                          >
                            Görüntüleyenler
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                    <Text style={styles.storyViewersCountText}>
                      {showOverview?'Bu hikâyenin etkileşimleri':
                      <>
                      {insightsTab === "comments"
                        ? `${comments.length} yorum`
                        : `${viewers.length} kişi görüntüledi`}
                      </>}
                    </Text>
                  </View>
                  {showOverview ? <View style={styles.storyOverview}>{[['Görüntüleyenler',currentItem?.viewers_count??viewers.length,'eye-outline'],['Beğeni',likesCount,'heart-outline'],['Yorum',commentsCount,'chatbubble-outline']].map(([label,value,icon])=><View key={label} style={styles.storyOverviewRow}><Ionicons name={icon} size={22} color={STORY.brand}/><Text style={styles.storyOverviewLabel}>{label}</Text><Text style={styles.storyOverviewValue}>{value}</Text></View>)}</View> : activeInsightsLoading ? (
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
                              style={formFieldStyle(styles.commentInput, false)}
                              accessibilityLabel="Hikâye yorumun" placeholder="Bir yorum yaz…"
                              placeholderTextColor="#9ca3af"
                              value={commentText}
                              onChangeText={onChangeCommentText}
                            />
                            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Yorumu gönder" disabled={!commentText.trim()} style={[styles.commentSend,!commentText.trim()&&{opacity:.4}]} onPress={onSendComment}>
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
              <MenuBottomSheet surfaceStyle={{backgroundColor:STORY.panel}} titleStyle={{color:STORY.ink}} handleStyle={{backgroundColor:STORY.line}} inline visible={visible && menuOpen} onClose={onCloseMenu} title="Hikâye Seçenekleri">
                    {isOwnStory ? (
                      <TouchableOpacity style={styles.storyMenuItem} disabled={menuBusy} onPress={onDelete}>
                        <Text style={[styles.storyMenuItemText, styles.storyMenuDangerText]}>
                          {menuBusy ? "Siliniyor..." : "Hikâyeyi sil"}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity style={styles.storyMenuItem} disabled={menuBusy} onPress={onReport}>
                        <Text style={styles.storyMenuItemText}>Bildir</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={[styles.storyMenuItem, styles.storyMenuCancel]}
                      disabled={menuBusy}
                      onPress={onCloseMenu}
                    >
                      <Text style={styles.storyMenuCancelText}>Vazgeç</Text>
                    </TouchableOpacity>
                  </MenuBottomSheet>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  storyOverview:{paddingVertical:12},
  storyOverviewRow:{minHeight:76,flexDirection:'row',alignItems:'center',gap:14,borderBottomWidth:1,borderColor:STORY.line},
  storyOverviewLabel:{flex:1,fontSize:14,color:STORY.muted},
  storyOverviewValue:{fontSize:27,fontWeight:'500',color:STORY.ink},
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
    backgroundColor: STORY.media,
  },
  storyViewerContent: {
    flex: 1,
    justifyContent: "flex-start",
  },
  storyViewerStage: {
    flex: 1,
    paddingHorizontal: 0,
  },
  storyViewerFrame: {
    flex: 1,
    position: "relative",
    overflow: "hidden",
    borderRadius: 0,
    backgroundColor: STORY.media,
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
    fontWeight: "600",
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
    backgroundColor: CLOSE_FRIENDS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  storyViewerClose: {
    width: 44,
    height: 44,
    borderRadius:22,
    backgroundColor:STORY.glass,
    alignItems: "center",
    justifyContent: "center",
  },
  storyViewerMenuButton: {
    width: 44,
    height: 44,
    borderRadius:22,
    backgroundColor:STORY.glass,
    alignItems: "center",
    justifyContent: "center",
  },
  storyMenuOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0, backgroundColor: "rgba(15,23,42,0.28)",
  },
  storyMenuBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.34)",
  },
  storyMenuCard: {
    width: "100%",
    maxWidth: 560,
    backgroundColor: "#fff",
    borderRadius: 0,
    paddingTop: 10,
    paddingBottom: 36,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0,
    shadowRadius: 22,
    elevation: 0,

    maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, marginBottom: 0,
  },
  storyMenuItem: { minHeight: 48, paddingVertical: 12, justifyContent: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: STORY.line },
  storyMenuItemText: { fontSize: 15, fontWeight: "600", color: STORY.ink },
  storyMenuDangerText: {
    color: STORY.danger,
  },
  storyMenuCancel: { minHeight: 48, justifyContent: "center", marginTop: 6 },
  storyMenuCancelText: {
    fontSize: 15,
    fontWeight: "700",
    color: PRIMARY,
  },
  storyViewerMediaWrap: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
    borderRadius: 0,
    backgroundColor: STORY.media,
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
    backgroundColor: STORY.media,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  storyViewerBottomChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: STORY.glass,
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
    backgroundColor: STORY.line,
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
    color: STORY.ink,
  },
  storyViewersCountText: {
    fontSize: 13,
    color: STORY.muted,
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
    backgroundColor: STORY.panel,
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
    paddingBottom: 110,
  },
  storyInsightTabs: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: STORY.soft,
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
    backgroundColor: STORY.brand,
  },
  storyInsightTabText: {
    fontSize: 13,
    fontWeight: "700",
    color: STORY.muted,
    letterSpacing: -0.2,
  },
  storyInsightTabTextActive: {
    color: "#FFFFFF",
  },
  storyViewersEmpty: {
    textAlign: "center",
    color: STORY.muted,
    paddingTop: 28,
    fontSize: 14,
    fontWeight: "600",
   ...EMPTY_DESCRIPTION },
  commentComposerWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#EEF0F3",
    backgroundColor: STORY.panel,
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
    minHeight:44,
    borderWidth: 1,
    borderColor: "#ead9d3",
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: STORY.ink,
    backgroundColor: "#fff",
  },
  commentSend: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
});
