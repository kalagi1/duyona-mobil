import { unwrapPostResponse } from "../src/lib/postNotification";
import { subscribeReposts } from "../src/services/reposts";
import RepostAction, { RepostBanner } from "../components/RepostAction";
import { Ionicons } from "@expo/vector-icons";
import PostVideo from "../components/PostVideo";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AvatarWithFallback from "../components/AvatarWithFallback";
import CommentsSheet from "../components/comments/CommentsSheet";
import HashtagText from "../components/HashtagText";
import PostLikersSheet from "../components/PostLikersSheet";
import { API_CONFIG } from "../src/config/api";
import apiClient from "../src/lib/apiClient";
import { formatQuotedThoughtText, resolvePostContentType } from "../src/lib/postClassification";
import { buildTextPostLayoutAppearance, parseTextPostCaption } from "../src/lib/textPostLayout";
import { withAlpha as withInk } from "../src/lib/poemDecor";
import { parseBookMeta } from "../src/lib/bookNote";
import BookNoteCard from "../components/BookNoteCard";

const PRIMARY = "#A34A38";
const POST_IMAGE_WIDTH = Dimensions.get("window").width - 36;
const POST_MIN_ASPECT = 0.8;
const POST_MAX_ASPECT = 1.45;
const POST_DEFAULT_ASPECT = 1.25;
const BOOK_COVER_DEFAULT_ASPECT = 1.5;
const BOOK_COVER_MIN_ASPECT = 1.05;
const BOOK_COVER_MAX_ASPECT = 1.95;

const resolveDisplayCaption = (post) => {
  const parsedCaption = parseTextPostCaption(post?.caption);
  const rawCaption = String(parsedCaption?.text || "").trim();
  if (!rawCaption) return "";
  return rawCaption
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^\[[^\]]+\]$/.test(line))
    .join("\n\n")
    .trim();
};

const extractTrailingHashtagInfo = (captionText = "") => {
  const rawText = String(captionText || "").trim();
  if (!rawText) return { body: "", tags: [] };

  const trailingMatch = rawText.match(/(?:\n|\s)+(#[\p{L}\p{N}_]+(?:\s+#[\p{L}\p{N}_]+)*)\s*$/u);
  if (!trailingMatch) return { body: rawText, tags: [] };

  const trailingBlock = String(trailingMatch[1] || "").trim();
  const tags = trailingBlock.split(/\s+/).filter((item) => /^#[\p{L}\p{N}_]+$/u.test(item));
  if (!tags.length) return { body: rawText, tags: [] };

  return {
    body: rawText.slice(0, trailingMatch.index).trim(),
    tags,
  };
};

const extractSpecialPostParts = (post, fallbackCaption) => {
  const title = String(post?.title || "").trim();
  const contentType = resolvePostContentType(post);
  const lines = String(fallbackCaption || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const sourceLine = lines.find((line) => line.toLowerCase().startsWith("kaynak:"));
  const source = sourceLine ? sourceLine.replace(/^kaynak:\s*/i, "").trim() : "";
  const titleFallback = title || lines[0] || "";
  const contentLines = lines.filter((line, index) => {
    const normalizedLine = String(line || "").trim().toLowerCase();
    const normalizedSource = String(source || "").trim().toLowerCase();
    if (line === sourceLine) return false;
    if (index === 0 && titleFallback && normalizedLine === titleFallback.toLowerCase()) return false;
    if (normalizedSource && normalizedLine === normalizedSource) return false;
    return true;
  });

  if (title) {
    return {
      title,
      source,
      body: contentLines.join("\n").trim(),
    };
  }

  if (contentType === "book") {
    return {
      title: "",
      source,
      body: contentLines.join("\n").trim(),
    };
  }

  return {
    title: contentLines[0] || "",
    source,
    body: contentLines.slice(1).join("\n").trim(),
  };
};

export default function PostDetailScreen() {
  const { id, open_comments, comment_id } = useLocalSearchParams();
  const [post, setPost] = useState(null);
  useEffect(() => subscribeReposts((event) => {
    if (!event.data) return;
    setPost((prev) => prev && String(prev.id) === String(event.postId) ? { ...prev, ...event.data } : prev);
  }), []);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const soundRef = useRef(null);
  const [soundOn, setSoundOn] = useState(false);
  const [likesOpen, setLikesOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);

  const postId = useMemo(() => (id ? String(id) : ""), [id]);

  const mediaUrl = (raw) => {
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    const cleaned = raw.replace(/^\/+/, "");
    const baseFront =
      API_CONFIG.FRONT_URL ||
      (API_CONFIG.BASE_URL ? API_CONFIG.BASE_URL.replace(/\/api\/?$/, "/") : "");
    if (cleaned.startsWith("storage/")) return `${baseFront}${cleaned}`;
    return `${baseFront}storage/${cleaned}`;
  };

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

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: "duckOthers",
      shouldRouteThroughEarpiece: false,
    }).catch(() => {});

    return () => {
      if (soundRef.current) {
        try { soundRef.current.remove(); } catch {}
        soundRef.current = null;
      }
    };
  }, []);

  const mediaList = Array.isArray(post?.media) ? post.media : [];
  const firstMedia = mediaList[0];
  const displayCaption = resolveDisplayCaption(post);
  const parsedTextPostCaption = useMemo(() => parseTextPostCaption(post?.caption), [post?.caption]);
  const textPostLayoutAppearance = useMemo(
    () => (parsedTextPostCaption?.layout ? buildTextPostLayoutAppearance(parsedTextPostCaption.layout) : null),
    [parsedTextPostCaption?.layout]
  );
  const trailingHashtagInfo = extractTrailingHashtagInfo(displayCaption || post?.caption || "");
  const hashtags = trailingHashtagInfo.tags;
  const cleanDisplayCaption = trailingHashtagInfo.body;
  const handleHashtagPress = (hashtag) => {
    const normalized = String(hashtag || "").trim().replace(/^#+/, "");
    if (!normalized) return;
    router.push({
      pathname: "/discover",
      params: { hashtag: normalized },
    });
  };
  const resolvedPostType = resolvePostContentType(post);
  const specialPostType =
    resolvedPostType === "poem" || resolvedPostType === "book" ? resolvedPostType : null;
  const specialPostLabel = specialPostType === "poem" ? "Şiir" : specialPostType === "book" ? "Kitap Notu" : "";
  const specialPostParts = extractSpecialPostParts(post, cleanDisplayCaption);
  const specialBookCoverUrl =
    specialPostType === "book" && firstMedia ? mediaUrl(firstMedia?.path || firstMedia?.url) : null;
  const isSpecialBookPost = specialPostType === "book";
  const hasSpecialBookCover = Boolean(specialBookCoverUrl);
  const specialBg =
    textPostLayoutAppearance?.cardStyle?.backgroundColor || "#F4ECD8";
  const specialBgIsDark = (() => {
    const clean = String(specialBg || "").replace("#", "");
    if (clean.length < 6) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return 0.299 * r + 0.587 * g + 0.114 * b < 140;
  })();
  const resolveInk = (fallbackLight, fallbackDark) => {
    if (specialBgIsDark)
      return textPostLayoutAppearance?.textStyle?.color || fallbackLight;
    const c = String(
      textPostLayoutAppearance?.textStyle?.color || "",
    ).replace("#", "");
    if (!c || /^(f{3}|f{6})$/i.test(c)) return fallbackDark;
    return `#${c}`;
  };
  const bookInk = resolveInk("#EFE6D8", "#3D3226");
  const bookMeta = parseBookMeta(textPostLayoutAppearance?.layout);
  const poemTextAlign = textPostLayoutAppearance?.layout?.align || "left";
  const userName = post?.user?.name || "Kullanıcı";
  const avatar = mediaUrl(post?.user?.profile_image || post?.user?.avatar_url);
  const commentsClosed =
    post?.comments_closed === true ||
    post?.comments_closed === 1 ||
    post?.comments_closed === "1";
  const rawMusicUrl = mediaUrl(post?.music_path);
  const musicUrl = rawMusicUrl ? encodeURI(rawMusicUrl) : null;
  const getPostHeight = (media) => {
    const width = Number(media?.width || 0);
    const height = Number(media?.height || 0);
    if (width <= 0 || height <= 0) {
      return Math.round(POST_IMAGE_WIDTH * POST_DEFAULT_ASPECT);
    }
    const aspect = height / width;
    const clampedAspect = Math.min(POST_MAX_ASPECT, Math.max(POST_MIN_ASPECT, aspect));
    return Math.round(POST_IMAGE_WIDTH * clampedAspect);
  };
  const postImageHeight = getPostHeight(firstMedia);
  const specialBookCoverHeight = (() => {
    if (!hasSpecialBookCover) return 0;
    const inlineWidth = Number(firstMedia?.width || 0);
    const inlineHeight = Number(firstMedia?.height || 0);
    const inlineAspect = inlineWidth > 0 && inlineHeight > 0 ? inlineHeight / inlineWidth : null;
    const rawAspect = inlineAspect || BOOK_COVER_DEFAULT_ASPECT;
    const clampedAspect = Math.max(BOOK_COVER_MIN_ASPECT, Math.min(BOOK_COVER_MAX_ASPECT, rawAspect));
    return Math.round(POST_IMAGE_WIDTH * clampedAspect);
  })();

  useEffect(() => {
    setActiveMediaIndex(0);
  }, [postId, mediaList.length]);

  const toggleSound = async () => {
    if (!musicUrl) return;
    try {
      if (soundOn && soundRef.current) {
        try { soundRef.current.remove(); } catch {}
        soundRef.current = null;
        setSoundOn(false);
        return;
      }
      if (soundRef.current) {
        try { soundRef.current.remove(); } catch {}
        soundRef.current = null;
      }
      const player = createAudioPlayer({ uri: musicUrl });
      player.loop = true;
      player.volume = 1;
      player.muted = false;
      await player.seekTo(0);
      player.play();
      soundRef.current = player;
      setSoundOn(true);
    } catch (err) {
      Alert.alert("Hata", err?.message || err?.toString?.() || "Müzik çalınamadı.");
      setSoundOn(false);
    }
  };

  const openLikesSheet = () => {
    setLikesOpen(true);
  };

  const openCommentsSheet = () => {
    if (!post?.id || commentsClosed) return;
    setCommentsOpen(true);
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
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#1f2937" />
        </TouchableOpacity>
        <Text style={styles.title}>Gönderi</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={PRIMARY} />
      ) : !post ? (
        <View>
          <Text style={styles.empty}>{loadError || "Gönderi bulunamadı."}</Text>
          <TouchableOpacity onPress={() => setLoadAttempt((value) => value + 1)}>
            <Text style={[styles.empty, { color: PRIMARY }]}>Tekrar dene</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.postCard}>
            <RepostBanner post={post} />
        <View style={styles.postHeader}>
              <View style={styles.postUserRow}>
                <View style={styles.postAvatar}>
                  <AvatarWithFallback uri={avatar} label={userName} style={styles.postAvatarImg} />
                </View>
                <View>
                  <Text style={styles.postName}>{userName}</Text>
                </View>
              </View>
            </View>

            {post?.video_path ? (
              <PostVideo
                uri={mediaUrl(String(post.video_path))}
                durationSeconds={post?.video_duration_seconds}
              />
            ) : null}
            {mediaList.length > 0 && !isSpecialBookPost ? (
              <View style={[styles.postImageFrame, { height: postImageHeight }]}>
                <ScrollView
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={(event) => {
                    const pageWidth = Number(event?.nativeEvent?.layoutMeasurement?.width || POST_IMAGE_WIDTH) || POST_IMAGE_WIDTH;
                    const nextIndex = Math.max(
                      0,
                      Math.min(
                        mediaList.length - 1,
                        Math.round(Number(event?.nativeEvent?.contentOffset?.x || 0) / pageWidth)
                      )
                    );
                    setActiveMediaIndex(nextIndex);
                  }}
                  style={styles.postImagePager}
                  contentContainerStyle={styles.postImagePagerContent}
                >
                  {mediaList.map((m, index) => {
                    const url = mediaUrl(m?.path || m?.url);
                    return (
                      <Image
                        key={`detail-media-${m?.id || index}`}
                        source={url ? { uri: url } : require("../assets/images/logo.png")}
                        style={[styles.postImage, { height: postImageHeight }]}
                        resizeMode="cover"
                      />
                    );
                  })}
                </ScrollView>
                {mediaList.length > 1 ? (
                  <View pointerEvents="none" style={styles.postImageDotsWrap}>
                    {mediaList.map((m, index) => (
                      <View
                        key={String(m?.id || `detail-dot-${index}`)}
                        style={[
                          styles.postImageDot,
                          index === activeMediaIndex ? styles.postImageDotActive : null,
                        ]}
                      />
                    ))}
                  </View>
                ) : null}
                {musicUrl ? (
                  <TouchableOpacity style={styles.postSoundBtn} onPress={toggleSound}>
                    <Ionicons name={soundOn ? "volume-high" : "volume-mute"} size={16} color="#fff" />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {(mediaList.length === 0 || isSpecialBookPost) && cleanDisplayCaption ? (
              specialPostType === "poem" && !hasSpecialBookCover ? (
                <View style={styles.poemPlain}>
                  {specialPostParts.title ? (
                    <Text
                      style={[
                        styles.poemPlainTitle,
                        { textAlign: poemTextAlign },
                      ]}
                      numberOfLines={2}
                    >
                      {specialPostParts.title}
                    </Text>
                  ) : null}
                  {specialPostParts.body ? (
                    <HashtagText
                      text={specialPostParts.body}
                      style={[
                        styles.postText,
                        styles.poemPlainBody,
                        { textAlign: poemTextAlign },
                      ]}
                    />
                  ) : null}
                  {specialPostParts.source || userName ? (
                    <Text
                      style={[
                        styles.poemPlainAuthor,
                        { textAlign: poemTextAlign },
                      ]}
                      numberOfLines={1}
                    >
                      — {specialPostParts.source || userName}
                    </Text>
                  ) : null}
                </View>
              ) : specialPostType === "book" && !hasSpecialBookCover ? (
                <BookNoteCard
                  meta={bookMeta}
                  bg={specialBg}
                  ink={bookInk}
                  title={specialPostParts.title}
                  author={specialPostParts.source || bookMeta?.author}
                  body={specialPostParts.body}
                  textStyle={textPostLayoutAppearance?.textStyle}
                  expanded
                  truncated={false}
                />
              ) : specialPostType ? (
                <View style={[styles.specialPostWrap, textPostLayoutAppearance?.cardStyle]}>
                  {!hasSpecialBookCover ? (
                    <View style={styles.specialPostMetaRow}>
                      <View style={styles.specialPostBadge}>
                        <Text style={styles.specialPostBadgeText}>{specialPostLabel}</Text>
                      </View>
                      <View style={styles.specialPostBadge}>
                        <Text style={styles.specialPostBadgeText} numberOfLines={1}>
                          {specialPostParts.source || userName}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                  {specialBookCoverUrl ? (
                    <View style={styles.specialBookCoverWrap}>
                      <Image
                        source={{ uri: specialBookCoverUrl }}
                        style={[styles.specialBookCover, { height: specialBookCoverHeight }]}
                        resizeMode="contain"
                      />
                      <View style={styles.specialBookCoverOverlayTop}>
                        <View style={styles.specialBookCoverBadge}>
                          <Text style={styles.specialBookCoverBadgeText}>Kitap Notu</Text>
                        </View>
                      </View>
                      {specialPostParts.title ? (
                        <View style={styles.specialBookCoverOverlayBottom}>
                          <Text style={styles.specialBookCoverTitle} numberOfLines={2}>
                            {specialPostParts.title}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                  {specialPostParts.title && !hasSpecialBookCover ? (
                    <Text style={styles.specialPostTitle}>{specialPostParts.title}</Text>
                  ) : null}
                  {hasSpecialBookCover ? (
                    <View style={styles.specialBookStatsRow}>
                      <TouchableOpacity onPress={openLikesSheet} style={styles.specialBookStatItem}>
                        <Ionicons
                          name={post?.liked_by_me ? "heart" : "heart-outline"}
                          size={15}
                          color={post?.liked_by_me ? PRIMARY : "#64748b"}
                        />
                        <Text style={styles.specialBookStatText}>{post?.likes_count || 0} beğeni</Text>
                      </TouchableOpacity>
                      {!commentsClosed ? (
                        <TouchableOpacity onPress={openCommentsSheet} style={styles.specialBookStatItem}>
                          <Ionicons name="chatbubble-outline" size={15} color="#64748b" />
                          <Text style={styles.specialBookStatText}>{post?.comments_count || 0} yorum</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : null}
                  {specialPostParts.body ? (
                    <View style={textPostLayoutAppearance?.bubbleStyle}>
                      <Text style={[styles.postText, styles.specialPostBody, textPostLayoutAppearance?.textStyle]}>
                        {specialPostParts.body}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : resolvedPostType === "thought" ? (
                <View
                  style={[
                    styles.thoughtCard,
                    textPostLayoutAppearance?.cardStyle,
                    textPostLayoutAppearance?.layout?.mode === "plain" ? styles.thoughtCardPlainMode : null,
                  ]}
                >
                  <Image
                    source={require("../../quote.png")}
                    style={styles.thoughtCardQuote}
                    resizeMode="contain"
                  />
                  <View style={textPostLayoutAppearance?.bubbleStyle}>
                    <Text style={[styles.postText, styles.thoughtCardText, textPostLayoutAppearance?.textStyle]}>
                      {formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType).replace(/^“|”$/g, "")}
                    </Text>
                  </View>
                </View>
              ) : (
                <View
                  style={
                    textPostLayoutAppearance?.cardStyle
                      ? [styles.textPostLayoutWrap, textPostLayoutAppearance.cardStyle]
                      : styles.textPostLayoutWrap
                  }
                >
                  <View style={textPostLayoutAppearance?.bubbleStyle}>
                    <Text style={[styles.postText, styles.postTextTop, textPostLayoutAppearance?.textStyle]}>
                      {formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType)}
                    </Text>
                  </View>
                </View>
              )
            ) : null}

            <View style={styles.postActions}>
              <View style={styles.postActionsLeft}>
                <Ionicons
                  name={post?.liked_by_me ? "heart" : "heart-outline"}
                  size={20}
                  color={post?.liked_by_me ? PRIMARY : "#111827"}
                />
                {!hasSpecialBookCover ? (
                  <TouchableOpacity onPress={openLikesSheet}>
                    <Text style={styles.likeCountInline}>{post?.likes_count || 0}</Text>
                  </TouchableOpacity>
                ) : null}
                {!commentsClosed && !hasSpecialBookCover ? (
                  <>
                    <Ionicons name="chatbubble-outline" size={20} color="#111827" />
                    <TouchableOpacity onPress={openCommentsSheet}>
                      <Text style={styles.likeCountInline}>{post?.comments_count || 0}</Text>
                    </TouchableOpacity>
                  </>
                ) : null}
                <RepostAction post={post} countStyle={styles.likeCountInline} iconSize={20} iconColor="#111827" />
              </View>
              <Ionicons name="bookmark-outline" size={20} color="#111827" />
            </View>

            {mediaList.length > 0 && !isSpecialBookPost && cleanDisplayCaption ? (
              <View
                style={
                  textPostLayoutAppearance?.cardStyle
                    ? [styles.textPostLayoutWrap, textPostLayoutAppearance.cardStyle]
                    : styles.textPostLayoutWrap
                }
              >
                <View style={textPostLayoutAppearance?.bubbleStyle}>
                  <HashtagText
                    text={formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType)}
                    style={[styles.postText, textPostLayoutAppearance?.textStyle]}
                    hashtagStyle={styles.postHashtagInline}
                    onHashtagPress={handleHashtagPress}
                  />
                </View>
              </View>
            ) : null}
            {hashtags.length ? (
              <HashtagText
                text={hashtags.join(" ")}
                style={styles.postHashtagText}
                hashtagStyle={styles.postHashtagText}
                onHashtagPress={handleHashtagPress}
              />
            ) : null}
          </View>
        </ScrollView>
      )}

      <PostLikersSheet
        visible={likesOpen}
        postId={postId}
        onClose={() => setLikesOpen(false)}
      />
      <CommentsSheet
        key={`${postId}:${comment_id || ""}`}
        visible={commentsOpen}
        postId={postId}
        targetCommentId={comment_id ? String(comment_id) : null}
        onClose={() => setCommentsOpen(false)}
        onCommentCountChange={handleCommentCountChange}
        onOpenUserProfile={openCommentUserProfile}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F7F9" },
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
  backBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937",
  },
  content: {
    paddingHorizontal: 14,
    paddingBottom: 20,
  },
  postCard: {
    marginTop: 16,
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 14,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  postHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  postUserRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  postAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: "hidden",
    backgroundColor: "#f2e6e1",
  },
  postAvatarImg: { width: "100%", height: "100%" },
  postName: { fontWeight: "700", color: "#1f2937" },
  postImage: {
    width: POST_IMAGE_WIDTH,
    backgroundColor: "#f1e7e3",
  },
  postImagePager: {
    width: POST_IMAGE_WIDTH,
  },
  postImagePagerContent: {
    alignItems: "center",
  },
  postImageFrame: {
    width: "100%",
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#f1e7e3",
    marginBottom: 12,
  },
  postImageDotsWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 12,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    zIndex: 5,
  },
  postImageDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.45)",
  },
  postImageDotActive: {
    width: 18,
    backgroundColor: "#ffffff",
  },
  postSoundBtn: {
    position: "absolute",
    right: 10,
    bottom: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
    elevation: 10,
  },
  postActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  postActionsLeft: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  likeCountInline: {
    fontSize: 13,
    color: "#6b7280",
    marginRight: 4,
    fontWeight: "600",
  },
  postText: {
    color: "#374151",
    lineHeight: 20,
  },
  postTextTop: {
    marginBottom: 10,
  },
  specialPostWrap: {
    borderRadius: 24,
    paddingHorizontal: 10,
    paddingVertical: 10,
    marginBottom: 10,
  },
  textPostLayoutWrap: {
    borderRadius: 24,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  thoughtCard: {
    backgroundColor: "#FEF5EE",
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 18,
    marginBottom: 10,
    alignItems: "center",
  },
  thoughtCardPlainMode: {
    backgroundColor: "transparent",
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 10,
  },
  thoughtCardQuote: {
    width: 34,
    height: 34,
    marginBottom: 12,
    tintColor: PRIMARY,
    opacity: 0.7,
  },
  thoughtCardText: {
    fontSize: 19,
    lineHeight: 29,
    color: "#2B170B",
    textAlign: "center",
    fontWeight: "600",
  },
  specialPostMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 8,
  },
  specialPostBadge: {
    backgroundColor: "rgba(181,82,57,0.12)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: "48%",
  },
  specialPostBadgeText: {
    color: PRIMARY,
    fontSize: 11,
    fontWeight: "700",
  },
  specialBookCoverWrap: {
    position: "relative",
    marginBottom: 10,
  },
  specialBookCover: {
    width: "100%",
    height: 210,
    borderRadius: 16,
    backgroundColor: "#f1e7e3",
  },
  specialBookCoverOverlayTop: {
    position: "absolute",
    top: 12,
    left: 12,
  },
  specialBookCoverOverlayBottom: {
    position: "absolute",
    right: 12,
    bottom: 12,
    maxWidth: "72%",
    backgroundColor: "rgba(15,23,42,0.52)",
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  specialBookCoverBadge: {
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  specialBookCoverBadgeText: {
    color: PRIMARY,
    fontSize: 11,
    fontWeight: "800",
  },
  specialBookCoverTitle: {
    color: "#fff",
    fontSize: 14,
    lineHeight: 18,
    textAlign: "right",
    fontWeight: "800",
  },
  specialBookStatsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
  },
  specialBookStatItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  specialBookStatText: {
    color: "#64748b",
    fontSize: 12,
    fontWeight: "700",
  },
  specialPostTitle: {
    color: "#1f2937",
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 6,
  },
  specialPostBody: {
    lineHeight: 22,
  },
  poemPlain: {
    marginBottom: 8,
  },
  poemPlainTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#6B7280",
    letterSpacing: 0.3,
    marginBottom: 8,
  },
  poemPlainBody: {
    marginBottom: 0,
    fontSize: 16,
    lineHeight: 27,
    color: "#2A2A2E",
  },
  poemPlainAuthor: {
    marginTop: 10,
    fontSize: 13,
    fontStyle: "italic",
    color: "#8A8F9C",
  },
  bookQuoteCard: {
    marginBottom: 10,
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    paddingTop: 14,
    paddingBottom: 14,
    paddingLeft: 22,
    paddingRight: 18,
  },
  bookQuoteSpine: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
  },
  bookQuoteMark: {
    fontSize: 44,
    lineHeight: 40,
    fontWeight: "800",
    marginBottom: -6,
  },
  bookQuoteBody: {
    marginBottom: 0,
    fontSize: 15,
    lineHeight: 24,
    fontStyle: "italic",
  },
  bookQuoteFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  bookQuoteCite: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  postHashtagText: {
    marginTop: 10,
    color: PRIMARY,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
  },
  postHashtagInline: {
    color: PRIMARY,
    fontWeight: "700",
  },
  empty: {
    marginTop: 24,
    textAlign: "center",
    color: "#6b7280",
    fontSize: 14,
  },
});
