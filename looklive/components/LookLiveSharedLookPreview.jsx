import React, { memo, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import LinearGradient from "react-native-linear-gradient";

import { getSafeImage } from "../../../api/client";
import { useTheme } from "../../../contexts/ThemeContext";
import AppImage from "../../../components/ui/AppImage";
import { BRAND_LOGOS } from "../../../assets/brandAssets";
import { buildShareFrameSpec } from "../../../services/share/sharePayloadFactory";

export const LOOK_LIVE_SHARE_CANVAS_WIDTH = 320;
export const LOOK_LIVE_SHARE_CANVAS_HEIGHT = 568;
export const LOOK_LIVE_SHARE_TARGET_FRAME = Object.freeze({
  x: 0.5,
  y: 0.5,
  width: 0.98,
  height: 0.92,
});
export const LOOK_LIVE_SHARE_COMPACT_TARGET_FRAME = Object.freeze({
  x: 0.5,
  y: 0.5,
  width: 0.98,
  height: 0.76,
});
const SHARE_CARD_WIDTH = Math.round(LOOK_LIVE_SHARE_CANVAS_WIDTH * 0.9);
const SHARE_COMPACT_MEDIA_HEIGHT = Math.round(LOOK_LIVE_SHARE_CANVAS_HEIGHT * 0.58);
const SHARE_TALL_MEDIA_HEIGHT = Math.round(LOOK_LIVE_SHARE_CANVAS_HEIGHT * 0.72);
const SHARE_CANVAS_HORIZONTAL_PADDING = 14;
const SHARE_CANVAS_TOP_PADDING = 46;
const SHARE_CANVAS_BOTTOM_PADDING = 12;

const getPostId = (post) =>
  Number(
    post?.id ??
      post?.post_id ??
      post?.postId ??
      post?.postID ??
      post?._id ??
      0
  ) || null;

const resolveShareMediaUri = (post) => {
  const postType = String(post?.post_type || post?.type || "").toLowerCase();
  const firstMedia = Array.isArray(post?.media) ? post.media[0] : null;
  const candidates =
    postType === "lookplay"
      ? [
          firstMedia?.thumbnail_url,
          firstMedia?.preview_url,
          firstMedia?.webp_url,
          post?.cover_url,
          post?.cover?.url,
          post?.cover,
          post?.thumbnail_url,
          post?.preview_url,
          post?.media_url,
          post?.image_url,
          firstMedia?.url,
          firstMedia?.original_url,
        ]
      : [
          post?.cover_url,
          post?.cover?.url,
          post?.cover,
          post?.image_url,
          post?.media_url,
          post?.thumbnail_url,
          post?.preview_url,
          firstMedia?.preview_url,
          firstMedia?.webp_url,
          firstMedia?.thumbnail_url,
          firstMedia?.url,
          firstMedia?.original_url,
        ];

  for (const candidate of candidates) {
    const resolved = getSafeImage(candidate || null);
    if (resolved) return resolved;
  }
  return null;
};

const resolveSharerMeta = (post) => {
  const user = post?.user || {};
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim();
  const primaryLabel =
    user?.username
      ? `@${user.username}`
      : fullName || post?.author_name || "Looklaa";
  const avatarUri = getSafeImage(
    user?.avatar_url ||
      user?.avatar?.url ||
      user?.avatar ||
      user?.business?.cover_url ||
      post?.business?.cover_url ||
      post?.avatar_url ||
      null
  );

  return {
    primaryLabel,
    avatarUri,
  };
};

const resolveLocation = (post) => {
  const tags = Array.isArray(post?.tags) ? post.tags : [];
  const targetTag = tags.find((tag) =>
    ["mall", "brand", "restaurant", "food", "place"].includes(
      String(tag?.type || "").toLowerCase()
    )
  );

  return (
    targetTag?.taggable?.business_name ||
    targetTag?.taggable?.name ||
    post?.business?.business_name ||
    post?.mall?.business_name ||
    post?.mall_name ||
    post?.location?.title ||
    post?.location_sticker?.title ||
    ""
  );
};

const resolveCaption = (post) => {
  const raw = String(
    post?.caption ||
      post?.content ||
      post?.description ||
      ""
  ).trim();
  return raw || null;
};

const isPickedPost = (post) =>
  post?.is_pick === true ||
  Number(post?.is_pick) === 1 ||
  post?.picked === true ||
  Number(post?.picked) === 1 ||
  post?.is_picked === true ||
  Number(post?.is_picked) === 1 ||
  post?.picked_by != null ||
  post?.pickedBy != null ||
  post?.picked_by_business_id != null ||
  post?.pickedByBusinessId != null ||
  post?.picked_at != null ||
  post?.pickedAt != null ||
  post?.pick_type != null ||
  post?.pickType != null;

const resolvePickBusinessName = (post) =>
  post?.picked_by_business_name ||
  post?.picked_by?.business_name ||
  post?.pickedByBusinessName ||
  post?.pick_business_name ||
  post?.pickBusinessName ||
  resolveLocation(post) ||
  "Marka";

const getMediaCount = (post) => (Array.isArray(post?.media) ? post.media.length : 0);

const isVideoPost = (post) => {
  const postType = String(post?.post_type || post?.type || "").toLowerCase();
  if (postType === "lookplay") return true;
  return Array.isArray(post?.media)
    ? post.media.some((entry) => String(entry?.type || "").toLowerCase() === "video")
    : false;
};

export function getLookLiveSharedPreviewSize(post) {
  const isVideo = isVideoPost(post);
  const frameSpec = buildShareFrameSpec(post);
  const headerHeight = isVideo ? 112 : frameSpec.fitMode === "contain" ? 106 : 108;
  return {
    width: SHARE_CARD_WIDTH,
    height: headerHeight + (isVideo ? SHARE_TALL_MEDIA_HEIGHT : SHARE_COMPACT_MEDIA_HEIGHT),
  };
}

export function buildLookLiveSharedPostMeta(post) {
  const postId = getPostId(post);
  if (!postId) return null;

  const postType =
    String(post?.post_type || post?.type || "lookshot").toLowerCase() || "lookshot";
  const isLookPlay = postType === "lookplay";

  return {
    post_id: postId,
    post_type: postType,
    frame: isLookPlay ? LOOK_LIVE_SHARE_TARGET_FRAME : LOOK_LIVE_SHARE_COMPACT_TARGET_FRAME,
  };
}

function LookLiveSharedLookPreview({ post }) {
  const theme = useTheme();
  const mediaUri = useMemo(() => resolveShareMediaUri(post), [post]);
  const sharer = useMemo(() => resolveSharerMeta(post), [post]);
  const location = useMemo(() => resolveLocation(post), [post]);
  const caption = useMemo(() => resolveCaption(post), [post]);
  const picked = useMemo(() => isPickedPost(post), [post]);
  const pickLabel = useMemo(() => `${resolvePickBusinessName(post)} Seçti`, [post]);
  const mediaCount = useMemo(() => getMediaCount(post), [post]);
  const isVideo = useMemo(() => isVideoPost(post), [post]);
  const frameSpec = useMemo(() => buildShareFrameSpec(post), [post]);
  const previewSize = useMemo(() => getLookLiveSharedPreviewSize(post), [post]);
  const cardWidth = useMemo(
    () => Math.max(1, previewSize.width - SHARE_CANVAS_HORIZONTAL_PADDING * 2),
    [previewSize.width]
  );
  const cardHeight = useMemo(
    () =>
      Math.max(
        1,
        previewSize.height - SHARE_CANVAS_TOP_PADDING - SHARE_CANVAS_BOTTOM_PADDING
      ),
    [previewSize.height]
  );
  const infoPanelHeight = useMemo(
    () => (caption ? (isVideo ? 138 : 116) : isVideo ? 100 : 82),
    [caption, isVideo]
  );
  const mediaWrapHeight = useMemo(
    () =>
      Math.min(
        Math.max(120, cardHeight - infoPanelHeight),
        Math.round(cardWidth / Math.max(frameSpec.aspectRatio || 1, 0.01))
      ),
    [cardHeight, cardWidth, frameSpec.aspectRatio, infoPanelHeight]
  );
  const resolvedCardHeight = useMemo(
    () => Math.max(1, mediaWrapHeight + infoPanelHeight),
    [infoPanelHeight, mediaWrapHeight]
  );

  return (
    <View
      style={[
        styles.canvas,
        { width: previewSize.width, height: previewSize.height },
      ]}
    >
      <LinearGradient
        colors={["#2B1149", "#1B1539", "#100E24"]}
        start={{ x: 0.12, y: 0 }}
        end={{ x: 0.88, y: 1 }}
        style={styles.canvasBackground}
      />
      <AppImage source={BRAND_LOGOS.dark} style={styles.topLogo} resizeMode="contain" />
      <View
        style={[
          styles.card,
          {
            width: cardWidth,
            height: resolvedCardHeight,
            marginTop: SHARE_CANVAS_TOP_PADDING,
          },
        ]}
      >
        <View style={[styles.mediaWrap, { height: mediaWrapHeight }]}>
          {picked ? (
            <View
              style={[
                styles.pickBadge,
                {
                  backgroundColor:
                    theme.colors.goldGradientMid || theme.colors.goldTextStrong || "#E9C46A",
                },
              ]}
            >
              <Ionicons name="star" size={10} color="#FFFFFF" />
              <Text
                numberOfLines={1}
                style={[styles.pickBadgeText, { color: "#FFFFFF" }]}
              >
                {pickLabel}
              </Text>
            </View>
          ) : null}

          {isVideo ? (
            <View style={styles.playBadge}>
              <Ionicons name="play" size={12} color="#FFFFFF" />
            </View>
          ) : null}

          <View style={styles.mediaViewport}>
            {mediaUri ? (
              <View style={styles.mediaFrame}>
                <AppImage
                  source={{ uri: mediaUri }}
                  style={styles.media}
                  resizeMode={frameSpec.resizeMode === "contain" ? "contain" : "cover"}
                />
              </View>
            ) : (
              <View style={styles.mediaFrame}>
                <View style={styles.mediaFallback}>
                  <Ionicons name="image-outline" size={34} color="rgba(255,255,255,0.84)" />
                </View>
              </View>
            )}
          </View>

          {mediaCount > 1 ? (
            <View style={styles.dotsRow}>
              {Array.from({ length: Math.min(mediaCount, 5) }).map((_, index) => (
                <View
                  key={`dot-${index}`}
                  style={[styles.dot, index === 0 ? styles.dotActive : null]}
                />
              ))}
            </View>
            ) : null}
        </View>

        <View style={[styles.infoPanel, { minHeight: infoPanelHeight }]}>
          <View style={styles.header}>
            {sharer.avatarUri ? (
              <AppImage source={{ uri: sharer.avatarUri }} style={styles.avatar} resizeMode="cover" />
            ) : (
              <View style={styles.avatarFallback}>
                <Ionicons name="person-outline" size={14} color="#64748B" />
              </View>
            )}

            <View style={styles.headerCopy}>
              <Text numberOfLines={1} style={styles.username}>
                {sharer.primaryLabel}
              </Text>
              {location ? (
                <Text numberOfLines={1} style={styles.headerMeta}>
                  {location}
                </Text>
              ) : null}
              {caption ? (
                <View style={styles.captionWrap}>
                  <Text numberOfLines={2} ellipsizeMode="tail" style={styles.caption}>
                    {caption}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    backgroundColor: "#170F2E",
    alignItems: "center",
    justifyContent: "flex-start",
    overflow: "hidden",
  },
  canvasBackground: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 24,
  },
  card: {
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(224,185,76,0.22)",
    shadowColor: "#0F172A",
    shadowOpacity: 0.15,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 9,
  },
  header: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#FFFFFF",
    width: "100%",
  },
  infoPanel: {
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    width: "100%",
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 999,
  },
  avatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: "#F1F5F9",
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 2,
  },
  username: {
    color: "#0F172A",
    fontSize: 13.5,
    fontWeight: "700",
    width: "100%",
    flexShrink: 1,
  },
  headerMeta: {
    marginTop: 2,
    color: "#64748B",
    fontSize: 11.5,
    fontWeight: "600",
    width: "100%",
    flexShrink: 1,
  },
  caption: {
    marginTop: 4,
    color: "#334155",
    fontSize: 12,
    lineHeight: 15,
    fontWeight: "500",
    marginBottom: 0,
    width: "100%",
    flexShrink: 1,
  },
  captionWrap: {
    alignSelf: "stretch",
    overflow: "hidden",
    minHeight: 0,
    paddingTop: 4,
    paddingLeft: 0,
    paddingRight: 0,
    paddingBottom: 0,
  },
  mediaWrap: {
    position: "relative",
    backgroundColor: "#201736",
    alignItems: "stretch",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: "hidden",
    width: "100%",
  },
  mediaViewport: {
    backgroundColor: "#201736",
    overflow: "hidden",
    flex: 1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    width: "100%",
  },
  mediaFrame: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#201736",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  media: {
    width: "100%",
    height: "100%",
    backgroundColor: "#201736",
  },
  mediaFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#D7DEE8",
  },
  topLogo: {
    position: "absolute",
    top: 12,
    left: 16,
    width: 104,
    height: 26,
    opacity: 0.94,
    zIndex: 3,
  },
  playBadge: {
    position: "absolute",
    right: 10,
    top: 10,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.52)",
    zIndex: 2,
  },
  pickBadge: {
    position: "absolute",
    left: 10,
    top: 10,
    maxWidth: "86%",
    minHeight: 24,
    borderRadius: 999,
    backgroundColor: "#EF9F08",
    borderWidth: 1,
    borderColor: "rgba(155,110,31,0.44)",
    paddingHorizontal: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    zIndex: 2,
  },
  pickBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    flexShrink: 1,
  },
  dotsRow: {
    position: "absolute",
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    zIndex: 2,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.42)",
  },
  dotActive: {
    width: 14,
    backgroundColor: "#FFFFFF",
  },
});

export default memo(LookLiveSharedLookPreview);
