import PremiumBadge from "./PremiumBadge";
import RepostAction, { RepostBanner } from "./RepostAction";
import { Ionicons } from "@expo/vector-icons";
import { createAudioPlayer } from "expo-audio";
import { onPlaybackStatus } from "../src/lib/audioCompat";
import { router, usePathname } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { State as GestureState, PinchGestureHandler } from "react-native-gesture-handler";
import AvatarQuickActionsModal from "./AvatarQuickActionsModal";
import HashtagText from "./HashtagText";
import { getAvatarInitials } from "../src/lib/avatar";
import { API_CONFIG } from "../src/config/api";
import { formatQuotedThoughtText, resolvePostContentType } from "../src/lib/postClassification";
import { buildTextPostLayoutAppearance, parseTextPostCaption } from "../src/lib/textPostLayout";
import { parseBookMeta } from "../src/lib/bookNote";
import BookNoteCard from "./BookNoteCard";
import PostVideo from "./PostVideo";

const PRIMARY = "#A34A38";

// Bir renge alpha ekle (#RRGGBB -> #RRGGBBAA). Siir musing/oval tonlari icin.
const withInk = (hex, alpha) => {
  const clean = String(hex || "#3A2A24").replace("#", "");
  const full =
    clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${full}${a}`;
};
const SCREEN_WIDTH = Dimensions.get("window").width;
const POST_IMAGE_WIDTH = SCREEN_WIDTH - 36;
const POST_MEDIA_THUMB_WIDTH = Math.floor((SCREEN_WIDTH - 38) / 3);
const BOOK_COVER_DEFAULT_ASPECT = 1.5;
const BOOK_COVER_MIN_ASPECT = 1.05;
const BOOK_COVER_MAX_ASPECT = 1.95;
const AUDIO_WAVE_BARS = [10, 18, 24, 15, 32, 20, 26, 12, 30, 22, 14, 28, 17, 12, 21, 35, 18, 14, 26, 31, 19, 11, 22, 28, 17, 13, 33, 20, 12, 26, 19, 29, 17, 23, 14, 20];
const SHADOW_GHOST_ICON = require("../../assets/images/icon-profile.png");

const formatAudioClock = (value) => {
  const total = Math.max(0, Math.floor(Number(value || 0) || 0));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min}:${String(sec).padStart(2, "0")}`;
};

const formatPostRelativeTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.max(1, Math.floor(diffMs / 60000));
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa önce`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} gün önce`;
  return date.toLocaleDateString("tr-TR", { day: "2-digit", month: "short" });
};

const mediaUrl = (raw) => {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const cleaned = String(raw).replace(/^\/+/, "");
  const baseFront =
    API_CONFIG.FRONT_URL || (API_CONFIG.BASE_URL ? API_CONFIG.BASE_URL.replace(/\/api\/?$/, "/") : "");
  if (cleaned.startsWith("storage/")) return `${baseFront}${cleaned}`;
  return `${baseFront}storage/${cleaned}`;
};

const resolvePostAudioTitle = (post) => {
  const directCandidates = [
    post?.title,
    post?.audio_title,
    post?.music_title,
    post?.voice_title,
    post?.sound_title,
    post?.music?.title,
    post?.audio?.title,
  ];
  const direct = directCandidates.find((value) => String(value || "").trim().length > 0);
  if (direct) return String(direct).trim();

  const captionLines = String(post?.caption || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (!captionLines.length) return "Sesli gönderi";

  const first = captionLines[0];
  const second = captionLines[1];
  if (/^\[[^\]]+\]$/.test(first) && second) return second;
  if (first.toLowerCase() === "ses kaydı paylaşıldı." && second) return second;
  return first;
};

const resolveDisplayCaption = (post, hasPostAudio, audioTitle) => {
  const parsedCaption = parseTextPostCaption(post?.caption);
  const rawCaption = String(parsedCaption?.text || "").trim();
  if (!rawCaption) return "";

  // Siir/kitap notu: satir kirilimlari ve kitalar arasi bosluklar ANLAMLI -
  // her satiri paragraf yapip cift bosluk vermiyoruz, orijinal yapi korunuyor.
  const contentType = resolvePostContentType(post);
  if ((contentType === "poem" || contentType === "book") && !hasPostAudio) {
    return rawCaption
      .split("\n")
      .filter((line) => !/^\s*\[[^\]]+\]\s*$/.test(line))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  const lines = rawCaption
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^\[[^\]]+\]$/.test(line))
  if (!hasPostAudio) return lines.join("\n\n").trim();

  const normalizedTitle = String(audioTitle || "").trim().toLowerCase();
  return lines
    .filter((line) => line.toLowerCase() !== "ses kaydı paylaşıldı.")
    .filter((line) => line.toLowerCase() !== "ses kaydi paylasildi.")
    .filter((line) => (normalizedTitle ? line.toLowerCase() !== normalizedTitle : true))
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
  const preserveBlankLines = contentType === "poem" || contentType === "book";
  // Siir/kitap notunda bos satirlari KORU (kita boslugu anlamli).
  const lines = String(fallbackCaption || "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line, idx, arr) =>
      preserveBlankLines ? !(line === "" && arr[idx - 1] === "") : Boolean(line)
    );

  const sourceLine = lines.find((line) => line.toLowerCase().startsWith("kaynak:"));
  const source = sourceLine ? sourceLine.replace(/^kaynak:\s*/i, "").trim() : "";
  const titleFallback =
    title || (contentType === "poem" || contentType === "book" ? "" : lines[0] || "");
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

  if (contentType === "poem") {
    return {
      title: title || "",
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

const resolvePostAudioUrl = (post) => {
  if (!post) return null;
  const directCandidates = [
    post?.music_path,
    post?.music_url,
    post?.audio_path,
    post?.audio_url,
    post?.voice_path,
    post?.voice_url,
    post?.sound_path,
    post?.sound_url,
    post?.voice_note_path,
    post?.voice_note_url,
    post?.music?.path,
    post?.music?.url,
    post?.audio?.path,
    post?.audio?.url,
  ];
  const direct = directCandidates.find(Boolean);
  if (direct) return mediaUrl(String(direct));

  const mediaList = Array.isArray(post?.media) ? post.media : [];
  const audioMedia = mediaList.find((item) => {
    const type = String(item?.type || item?.mime_type || item?.content_type || "").toLowerCase();
    const path = String(item?.path || item?.url || "").toLowerCase();
    return (
      type.startsWith("audio") ||
      path.endsWith(".mp3") ||
      path.endsWith(".m4a") ||
      path.endsWith(".wav") ||
      path.endsWith(".aac") ||
      path.endsWith(".ogg") ||
      path.endsWith(".webm")
    );
  });
  return audioMedia?.path || audioMedia?.url ? mediaUrl(audioMedia.path || audioMedia.url) : null;
};

const resolvePostAudioDurationSec = (post) => {
  const parseDurationValue = (value) => {
    if (typeof value === "number") {
      return value > 1 ? value : 0;
    }
    const raw = String(value || "").trim();
    if (!raw) return 0;
    const numeric = Number(raw);
    if (Number.isFinite(numeric) && numeric > 1) return numeric;
    if (!raw.includes(":")) return 0;
    const parts = raw
      .split(":")
      .map((item) => Number(String(item || "").trim()))
      .filter((item) => Number.isFinite(item) && item >= 0);
    if (parts.length < 2) return 0;
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return 0;
  };

  const mediaList = Array.isArray(post?.media) ? post.media : [];
  const mediaAudio = mediaList.find((item) => {
    const type = String(item?.type || item?.mime_type || item?.content_type || "").toLowerCase();
    const path = String(item?.path || item?.url || "").toLowerCase();
    return (
      type.startsWith("audio") ||
      path.endsWith(".mp3") ||
      path.endsWith(".m4a") ||
      path.endsWith(".wav") ||
      path.endsWith(".aac") ||
      path.endsWith(".ogg") ||
      path.endsWith(".webm")
    );
  });
  const candidates = [
    post?.music_duration,
    post?.music_duration_seconds,
    post?.audio_duration,
    post?.audio_duration_seconds,
    post?.voice_duration,
    post?.music?.duration,
    post?.audio?.duration,
    mediaAudio?.duration,
    mediaAudio?.duration_seconds,
    mediaAudio?.audio_duration,
    mediaAudio?.audio_duration_seconds,
    Number(mediaAudio?.durationMillis || 0) > 0 ? Number(mediaAudio?.durationMillis) / 1000 : 0,
    Number(mediaAudio?.duration_ms || 0) > 0 ? Number(mediaAudio?.duration_ms) / 1000 : 0,
  ];
  const found = candidates.find((value) => parseDurationValue(value) > 0);
  const seconds = parseDurationValue(found);
  return seconds > 1 ? seconds : 0;
};

function AvatarFallback({ uri, label, style, imageStyle, textStyle }) {
  if (uri) {
    return <Image source={{ uri }} style={[style, imageStyle]} />;
  }

  return (
    <View style={[style, styles.avatarFallbackBase]}>
      <Text style={[styles.avatarFallbackTextBase, textStyle]}>{getAvatarInitials(label)}</Text>
    </View>
  );
}

function GalleryZoomPage({ uri, active, onZoomStateChange }) {
  const baseScale = useRef(new Animated.Value(1)).current;
  const pinchScale = useRef(new Animated.Value(1)).current;
  const lastScaleRef = useRef(1);
  const scale = Animated.multiply(baseScale, pinchScale);

  const resetZoom = useCallback(() => {
    lastScaleRef.current = 1;
    baseScale.setValue(1);
    pinchScale.setValue(1);
    onZoomStateChange?.(false, false);
  }, [baseScale, onZoomStateChange, pinchScale]);

  useEffect(() => {
    if (!active) {
      resetZoom();
    }
  }, [active, resetZoom]);

  const pinchEvent = useMemo(
    () =>
      Animated.event([{ nativeEvent: { scale: pinchScale } }], {
        useNativeDriver: true,
      }),
    [pinchScale]
  );

  const handlePinchStateChange = useCallback(
    (event) => {
      const { state, oldState, scale: nativeScale } = event.nativeEvent || {};

      if (state === GestureState.BEGAN || state === GestureState.ACTIVE) {
        onZoomStateChange?.(lastScaleRef.current > 1.02, true);
      }

      if (oldState === GestureState.ACTIVE) {
        const nextScale = Math.max(1, Math.min(4, lastScaleRef.current * Number(nativeScale || 1)));
        lastScaleRef.current = nextScale;
        baseScale.setValue(nextScale);
        pinchScale.setValue(1);
        onZoomStateChange?.(nextScale > 1.02, false);
        return;
      }

      if (
        state === GestureState.END ||
        state === GestureState.CANCELLED ||
        state === GestureState.FAILED
      ) {
        onZoomStateChange?.(lastScaleRef.current > 1.02, false);
      }
    },
    [baseScale, onZoomStateChange, pinchScale]
  );

  return (
    <PinchGestureHandler onGestureEvent={pinchEvent} onHandlerStateChange={handlePinchStateChange}>
      <Animated.View style={styles.galleryPinchWrap}>
        <Animated.Image
          source={{ uri }}
          style={[styles.galleryImage, { transform: [{ scale: active ? scale : 1 }] }]}
          resizeMode="contain"
        />
      </Animated.View>
    </PinchGestureHandler>
  );
}

function AudioWaveform({ playing = false }) {
  const bars = AUDIO_WAVE_BARS.slice(0, 30);
  const animsRef = useRef(bars.map(() => new Animated.Value(1)));

  useEffect(() => {
    const anims = animsRef.current;
    const loops = [];

    if (playing) {
      anims.forEach((anim, index) => {
        const target = 0.55 + ((index % 5) * 0.12);
        const loop = Animated.loop(
          Animated.sequence([
            Animated.timing(anim, {
              toValue: target,
              duration: 260 + (index % 4) * 40,
              useNativeDriver: true,
            }),
            Animated.timing(anim, {
              toValue: 1,
              duration: 220 + (index % 3) * 35,
              useNativeDriver: true,
            }),
          ])
        );
        loops.push(loop);
        loop.start();
      });
    } else {
      anims.forEach((anim) => {
        anim.stopAnimation();
        Animated.timing(anim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }).start();
      });
    }

    return () => {
      loops.forEach((loop) => loop.stop());
      anims.forEach((anim) => anim.stopAnimation());
    };
  }, [playing]);

  return (
    <View style={styles.postAudioWaveWrap}>
      {bars.map((height, index) => (
        <Animated.View
          key={`audio-wave-${index}`}
          style={[
            styles.postAudioWaveBar,
            {
              height,
              opacity: index % 4 === 1 ? 0.34 : index % 3 === 0 ? 0.88 : 0.58,
              transform: [{ scaleY: animsRef.current[index] }],
            },
          ]}
        />
      ))}
    </View>
  );
}

function AudioSeekWave({
  playing = false,
  progress = 0,
  onSeekPreview,
  onSeekCommit,
  onSeekStart,
  onSeekEnd,
}) {
  const trackWidthRef = useRef(0);
  const clampRatio = (value) => Math.max(0, Math.min(1, Number(value) || 0));

  const emitSeek = useCallback((locationX, commit = false) => {
    const width = trackWidthRef.current || 0;
    if (!width) return;
    const ratio = clampRatio(locationX / width);
    if (commit) {
      onSeekCommit?.(ratio);
    } else {
      onSeekPreview?.(ratio);
    }
  }, [onSeekCommit, onSeekPreview]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: (_, gestureState) =>
          Math.abs(Number(gestureState?.dx || 0)) >= Math.abs(Number(gestureState?.dy || 0)),
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (event) => {
          onSeekStart?.();
          emitSeek(event?.nativeEvent?.locationX, false);
        },
        onPanResponderMove: (event) => {
          emitSeek(event?.nativeEvent?.locationX, false);
        },
        onPanResponderRelease: (event) => {
          emitSeek(event?.nativeEvent?.locationX, true);
          onSeekEnd?.();
        },
        onPanResponderTerminate: (event) => {
          emitSeek(event?.nativeEvent?.locationX, true);
          onSeekEnd?.();
        },
      }),
    [emitSeek, onSeekEnd, onSeekStart]
  );

  return (
    <View
      style={styles.postAudioSeekWrap}
      onLayout={(event) => {
        trackWidthRef.current = Number(event?.nativeEvent?.layout?.width || 0);
      }}
      {...panResponder.panHandlers}
    >
      <AudioWaveform playing={playing} />
      <View style={styles.postAudioProgressTrack}>
        <View style={[styles.postAudioProgressFill, { width: `${clampRatio(progress) * 100}%` }]} />
      </View>
    </View>
  );
}

export default function FeedPostCard({
  post,
  onProfilePress,
  onLikePress,
  onCommentsPress,
  onOpenLikers,
  onSavePress,
  onMorePress,
  currentUserId,
}) {
  const handleHashtagPress = useCallback((hashtag) => {
    const normalized = String(hashtag || "").trim().replace(/^#+/, "");
    if (!normalized) return;
    router.push({
      pathname: "/discover",
      params: { hashtag: normalized },
    });
  }, []);

  const soundRef = useRef(null);
  const galleryScrollRef = useRef(null);
  const requestedAspectRef = useRef({});
  const playStartPathnameRef = useRef(null);
  const activePathname = usePathname();

  // Sesli gonderi calarken baska bir ekrana gecince ses arka planda calmaya
  // devam ediyordu. Calmaya basladigimiz route degisirse durdur.
  useEffect(() => {
    if (!playing) return;
    if (
      playStartPathnameRef.current &&
      activePathname !== playStartPathnameRef.current
    ) {
      if (soundRef.current) {
        try {
          soundRef.current.remove();
        } catch {}
        soundRef.current = null;
      }
      setPlaying(false);
      setElapsedSec(0);
      setDurationSec(0);
      setSeekPreviewSec(null);
    }
  }, [activePathname, playing]);
  const [mediaAspectByKey, setMediaAspectByKey] = useState({});
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [galleryZoomed, setGalleryZoomed] = useState(false);
  const [galleryPinching, setGalleryPinching] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [seekPreviewSec, setSeekPreviewSec] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [avatarActionsOpen, setAvatarActionsOpen] = useState(false);
  const normalizedPost = useMemo(
    () => ({
      ...post,
      caption: String(post?.caption ?? post?.content ?? "").trim(),
      likes_count: Number(post?.likes_count ?? post?.like_count ?? 0),
      comments_count: Number(
        post?.comments_count ??
          post?.comment_count ??
          post?.commentsCount ??
          post?.commentCount ??
          (Array.isArray(post?.comments) ? post.comments.length : undefined) ??
          (Array.isArray(post?.comments?.data) ? post.comments.data.length : undefined) ??
          0
      ),
      saves_count: Number(post?.saves_count ?? post?.save_count ?? 0),
      liked_by_me: Boolean(post?.liked_by_me ?? post?.liked ?? false),
      saved_by_me: Boolean(post?.saved_by_me ?? post?.saved ?? false),
      created_at: post?.created_at || post?.post_time || post?.updated_at || null,
      updated_at: post?.updated_at || post?.created_at || post?.post_time || null,
      media: Array.isArray(post?.media) ? post.media : Array.isArray(post?.images) ? post.images : [],
    }),
    [post]
  );
  post = normalizedPost;

  const mediaList = Array.isArray(normalizedPost?.media) ? normalizedPost.media : [];
  const firstMedia = mediaList[0];
  const postVideoUrl = normalizedPost?.video_path ? mediaUrl(String(normalizedPost.video_path)) : null;
  const postAudioUrl = resolvePostAudioUrl(normalizedPost);
  const hasPostAudio = Boolean(postAudioUrl);
  const audioTitle = resolvePostAudioTitle(normalizedPost);
  const displayCaption = resolveDisplayCaption(normalizedPost, hasPostAudio, audioTitle);
  const parsedTextPostCaption = useMemo(() => parseTextPostCaption(normalizedPost?.caption), [normalizedPost?.caption]);
  const textPostLayoutAppearance = useMemo(
    () => (parsedTextPostCaption?.layout ? buildTextPostLayoutAppearance(parsedTextPostCaption.layout) : null),
    [parsedTextPostCaption?.layout]
  );
  const trailingHashtagInfo = extractTrailingHashtagInfo(displayCaption || normalizedPost?.caption || "");
  const hashtags = trailingHashtagInfo.tags;
  const cleanDisplayCaption = trailingHashtagInfo.body;
  const resolvedPostType = resolvePostContentType(normalizedPost);
  const specialPostType =
    resolvedPostType === "poem" || resolvedPostType === "book" ? resolvedPostType : null;
  const specialPostParts = extractSpecialPostParts(normalizedPost, cleanDisplayCaption);
  const specialBookCoverUrl =
    specialPostType === "book" && firstMedia ? mediaUrl(firstMedia?.path || firstMedia?.url) : null;
  const hasSpecialBookCover = Boolean(specialBookCoverUrl);
  const poemTextAlign = textPostLayoutAppearance?.layout?.align || "left";
  const poemAlignSelf =
    poemTextAlign === "right" ? "flex-end" : poemTextAlign === "center" ? "center" : "flex-start";
  // Kitap notu karti: kendi temasindan zemin + murekkep
  const bookBg =
    textPostLayoutAppearance?.cardStyle?.backgroundColor || "#F3EBDA";
  const bookBgIsDark = (() => {
    const clean = String(bookBg || "").replace("#", "");
    if (clean.length < 6) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return 0.299 * r + 0.587 * g + 0.114 * b < 140;
  })();
  const bookInk = bookBgIsDark
    ? textPostLayoutAppearance?.textStyle?.color || "#EFE6D8"
    : (() => {
        const c = String(
          textPostLayoutAppearance?.textStyle?.color || "",
        ).replace("#", "");
        if (!c || /^(f{3}|f{6})$/i.test(c)) return "#3D3226";
        return `#${c}`;
      })();
  const bookMeta = useMemo(
    () => parseBookMeta(textPostLayoutAppearance?.layout),
    [textPostLayoutAppearance?.layout],
  );
  const primaryTextBody = String(
    specialPostParts?.body ||
      (resolvedPostType === "thought"
        ? formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType).replace(/^“|”$/g, "")
        : formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType)) ||
      ""
  );
  const collapsedLineLimit = resolvedPostType === "thought" ? 4 : 5;
  const forceShowReadMore =
    primaryTextBody.split(/\r?\n/).filter((line) => line.trim().length > 0).length > collapsedLineLimit ||
    primaryTextBody.length > 220;
  const poemForceShowReadMore =
    specialPostType === "poem" &&
    (primaryTextBody.length > 120 || primaryTextBody.split(/\r?\n/).filter((line) => line.trim().length > 0).length > 4);
  const isTextOnlyPost = (mediaList.length === 0 && !postVideoUrl) || hasSpecialBookCover;
  const shouldShowReadMore =
    specialPostType === "poem"
      ? poemForceShowReadMore || truncated || forceShowReadMore
      : truncated || forceShowReadMore;
  const commentsClosed =
    normalizedPost?.comments_closed === true ||
    normalizedPost?.comments_closed === 1 ||
    normalizedPost?.comments_closed === "1";
  const isAnonymousPost =
    normalizedPost?.is_anonymous === true ||
    normalizedPost?.is_anonymous === 1 ||
    normalizedPost?.is_anonymous === "1" ||
    normalizedPost?.anonymous === true;
  const isOwnPost = Number(normalizedPost?.user?.id || normalizedPost?.user_id || 0) === Number(currentUserId || 0);
  const likesHidden = !!normalizedPost?.hide_likes && !isOwnPost;
  const postUserAvatar = mediaUrl(normalizedPost?.user?.profile_image || normalizedPost?.user?.avatar_url);
  const postUsername = String(
    normalizedPost?.user?.username ||
    normalizedPost?.user?.user_name ||
    normalizedPost?.user?.userName ||
    normalizedPost?.username ||
    normalizedPost?.user_name ||
    normalizedPost?.userName ||
    ""
  ).trim().replace(/^@+/, "");
  const postMetaLabel =
    resolvedPostType === "audio"
      ? "Ses Kaydı"
      : resolvedPostType === "poem"
        ? "Şiir"
        : resolvedPostType === "book"
          ? "Kitap Notu"
          : resolvedPostType === "thought"
            ? "Düşünce"
            : mediaList.length > 0
              ? "Fotoğraf"
              : "Gönderi";
  const postRelativeTime = formatPostRelativeTime(normalizedPost?.created_at || normalizedPost?.updated_at);
  const postDisplayName = isAnonymousPost ? "Rumuz" : post?.user?.name || "Kullanıcı";
  const mediaUrls = mediaList
    .map((item) => mediaUrl(item?.path || item?.url))
    .filter(Boolean);
  const mediaPreviewItems = mediaList.slice(0, 4);
  const mediaPageCount = mediaList.length >= 3 ? Math.max(1, mediaList.length - 2) : mediaList.length;
  const activeMediaPageIndex = Math.min(activeMediaIndex, Math.max(mediaPageCount - 1, 0));
  const avatarProfile = useMemo(
    () => ({
      id: post?.user?.id || post?.user_id || null,
      name: isAnonymousPost ? "Rumuz" : normalizedPost?.user?.name || "Kullanıcı",
      username: postUsername,
      profile_image: normalizedPost?.user?.profile_image || "",
      avatar_url: normalizedPost?.user?.avatar_url || "",
      follow_status: normalizedPost?.user?.follow_status || "none",
    }),
    [
      normalizedPost?.user?.avatar_url,
      normalizedPost?.user?.follow_status,
      normalizedPost?.user?.name,
      normalizedPost?.user?.profile_image,
      isAnonymousPost,
      post?.user?.id,
      post?.user_id,
      postUsername,
    ]
  );

  useEffect(() => {
    return () => {
      if (soundRef.current) {
        try { soundRef.current.remove(); } catch {}
        soundRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setActiveMediaIndex(0);
  }, [post?.id, mediaList.length]);

  useEffect(() => {
    setExpanded(false);
    setTruncated(false);
    setSpoilerRevealed(false);
  }, [post?.id]);

  const resetGalleryZoom = useCallback(() => {
    setGalleryZoomed(false);
    setGalleryPinching(false);
  }, []);

  const setGalleryPagerScrollEnabled = (enabled) => {
    galleryScrollRef.current?.setNativeProps?.({ scrollEnabled: enabled });
  };

  const handleGalleryZoomStateChange = useCallback((zoomed, pinching) => {
    const nextZoomed = Boolean(zoomed);
    const nextPinching = Boolean(pinching);
    setGalleryZoomed(nextZoomed);
    setGalleryPinching(nextPinching);
    setGalleryPagerScrollEnabled(!(nextZoomed || nextPinching));
  }, []);

  useEffect(() => {
    if (!galleryOpen || !galleryScrollRef.current) return;
    const id = requestAnimationFrame(() => {
      galleryScrollRef.current?.scrollTo?.({
        x: galleryIndex * SCREEN_WIDTH,
        animated: false,
      });
    });
    return () => cancelAnimationFrame(id);
  }, [galleryIndex, galleryOpen]);

  useEffect(() => {
    if (!galleryOpen) {
      setGalleryPagerScrollEnabled(true);
      resetGalleryZoom();
    }
  }, [galleryOpen, resetGalleryZoom]);

  useEffect(() => {
    if (!firstMedia) return;
    const key = String(firstMedia?.id || firstMedia?.path || "");
    if (!key || requestedAspectRef.current[key]) return;
    const url = mediaUrl(firstMedia?.path || firstMedia?.url);
    if (!url) return;
    requestedAspectRef.current[key] = true;
    Image.getSize(
      url,
      (width, height) => {
        if (!width || !height) return;
        const aspect = height / width;
        setMediaAspectByKey((prev) => (prev[key] ? prev : { ...prev, [key]: aspect }));
      },
      () => {}
    );
  }, [firstMedia]);

  const specialBookCoverHeight = useMemo(() => {
    if (!hasSpecialBookCover) return 0;
    const inlineWidth = Number(firstMedia?.width || 0);
    const inlineHeight = Number(firstMedia?.height || 0);
    const inlineAspect = inlineWidth > 0 && inlineHeight > 0 ? inlineHeight / inlineWidth : null;
    const key = String(firstMedia?.id || firstMedia?.path || "");
    const cachedAspect = key ? mediaAspectByKey[key] : null;
    const rawAspect = inlineAspect || cachedAspect || BOOK_COVER_DEFAULT_ASPECT;
    const clampedAspect = Math.max(BOOK_COVER_MIN_ASPECT, Math.min(BOOK_COVER_MAX_ASPECT, rawAspect));
    return Math.round(POST_IMAGE_WIDTH * clampedAspect);
  }, [firstMedia, hasSpecialBookCover, mediaAspectByKey]);

  const totalDuration = playing
    ? Math.max(resolvePostAudioDurationSec(post), durationSec)
    : resolvePostAudioDurationSec(post);
  const currentElapsed = seekPreviewSec ?? Math.min(totalDuration, elapsedSec);
  const audioProgress = totalDuration > 0 ? currentElapsed / totalDuration : 0;

  const togglePostSound = async () => {
    const musicUrl = postAudioUrl ? encodeURI(postAudioUrl) : null;
    if (!musicUrl) return;

    try {
      if (playing && soundRef.current) {
        try { soundRef.current.remove(); } catch {}
        soundRef.current = null;
        setPlaying(false);
        setElapsedSec(0);
        setDurationSec(0);
        setSeekPreviewSec(null);
        return;
      }

      if (soundRef.current) {
        try { soundRef.current.remove(); } catch {}
        soundRef.current = null;
      }

      const player = createAudioPlayer({ uri: musicUrl });
      player.loop = false;
      player.volume = 1;
      player.muted = false;

      const fallbackDuration = resolvePostAudioDurationSec(post);
      setDurationSec(fallbackDuration);

      onPlaybackStatus(player, (playbackStatus) => {
        if (!playbackStatus?.isLoaded) return;
        const nextElapsed = Math.floor(playbackStatus.currentTime || 0);
        const nextDuration = Math.floor(playbackStatus.duration || 0);
        setElapsedSec(nextElapsed);
        if (nextDuration > 0) setDurationSec(nextDuration);
        if (playbackStatus.didJustFinish) {
          setPlaying(false);
          setElapsedSec(0);
          setDurationSec(0);
          setSeekPreviewSec(null);
          if (soundRef.current === player) {
            try { player.remove(); } catch {}
            soundRef.current = null;
          }
        }
      });

      soundRef.current = player;
      playStartPathnameRef.current = activePathname;
      player.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
      setElapsedSec(0);
      setDurationSec(0);
      setSeekPreviewSec(null);
    }
  };

  const seekPostSound = useCallback(async (ratio) => {
    if (!soundRef.current) return;
    const total = Math.max(resolvePostAudioDurationSec(post), durationSec);
    if (total <= 0) return;
    const nextElapsed = Math.max(0, Math.min(total, Math.round(total * ratio)));
    setElapsedSec(nextElapsed);
    setSeekPreviewSec(nextElapsed);
    try {
      soundRef.current.pause();
      await soundRef.current.seekTo(nextElapsed);
      if (playing) {
        soundRef.current.play();
      }
    } catch {
      // ignore seek errors
    } finally {
      setSeekPreviewSec(null);
    }
  }, [durationSec, playing, post]);

  const openGalleryAt = (index) => {
    if (!mediaUrls.length) return;
    resetGalleryZoom();
    setGalleryPagerScrollEnabled(true);
    setGalleryIndex(Math.max(0, Math.min(index, mediaUrls.length - 1)));
    setGalleryOpen(true);
  };

  const updateTruncatedState = useCallback((lineCount, limit) => {
    setTruncated((prev) => {
      if (lineCount > limit) return true;
      return prev;
    });
  }, []);

  return (
    <>
    <View style={styles.postCard}>
      <RepostBanner post={post} />
      <View style={post?.reposted_by ? {marginHorizontal:14,padding:10,borderWidth:1,borderColor:"#E2E8F0",borderRadius:16,backgroundColor:"#FAFAFA"} : undefined}>
        <View style={styles.postHeader}>
        <View style={styles.postUserRow}>
          <TouchableOpacity
            style={styles.postAvatar}
            onPress={isAnonymousPost ? undefined : onProfilePress}
            onLongPress={isAnonymousPost ? undefined : () => setAvatarActionsOpen(true)}
            delayLongPress={220}
            activeOpacity={isAnonymousPost ? 1 : 0.7}
          >
            {isAnonymousPost ? (
              <View style={styles.postAnonymousAvatarWrap}>
                <View style={styles.postAnonymousAvatarHalo} />
                <Image
                  source={SHADOW_GHOST_ICON}
                  style={styles.postAnonymousAvatarIcon}
                  resizeMode="contain"
                />
              </View>
            ) : (
              <AvatarFallback
                uri={postUserAvatar}
                label={post?.user?.name || "Kullanıcı"}
                style={styles.postAvatarImg}
                textStyle={styles.postAvatarText}
              />
            )}
          </TouchableOpacity>
          <View style={styles.postMetaWrap}>
            <TouchableOpacity
              onPress={isAnonymousPost ? undefined : onProfilePress}
              style={styles.postNameRow}
              activeOpacity={isAnonymousPost ? 1 : 0.7}
            >
              <Text style={styles.postName} numberOfLines={1} ellipsizeMode="tail">
                {postDisplayName}
              </Text>
              {!isAnonymousPost && <PremiumBadge user={post?.user} />}
            </TouchableOpacity>
            <View style={styles.postMetaLine}>
              {!isAnonymousPost && postUsername ? (
                <Text style={styles.postUsername} numberOfLines={1}>
                  @{postUsername}
                </Text>
              ) : null}
              {!isAnonymousPost && postUsername ? <Text style={styles.postMetaDot}>·</Text> : null}
              <View style={styles.postTypeWrap}>
                {hasPostAudio ? (
                  <Ionicons name="headset-outline" size={12} color={PRIMARY} />
                ) : null}
                <Text style={styles.postTypeText}>{postMetaLabel}</Text>
              </View>
              {postRelativeTime ? (
                <>
                  <Text style={styles.postMetaDot}>·</Text>
                  <Text style={styles.postTimeText}>{postRelativeTime}</Text>
                </>
              ) : null}
            </View>
          </View>
        </View>
        {onMorePress ? (
          <TouchableOpacity onPress={() => onMorePress?.(post)}>
            <Ionicons name="ellipsis-horizontal" size={18} color="#94a3b8" />
          </TouchableOpacity>
        ) : (
          <View style={styles.postHeaderRightSpacer} />
        )}
      </View>

      {!isTextOnlyPost && cleanDisplayCaption ? (
        <HashtagText
          text={formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType)}
          style={[styles.postText, styles.postMediaTopCaption]}
          hashtagStyle={styles.postHashtagInline}
          onHashtagPress={handleHashtagPress}
        />
      ) : null}

      {postVideoUrl ? (
        <PostVideo uri={postVideoUrl} durationSeconds={normalizedPost?.video_duration_seconds} />
      ) : null}

      {mediaList.length && !hasSpecialBookCover ? (
          <View style={styles.postMediaGrid}>
            {mediaList.length === 1 ? (
              <TouchableOpacity activeOpacity={0.95} onPress={() => openGalleryAt(0)} style={styles.postMediaSingleCard}>
                <Image
                  source={{ uri: mediaUrls[0] }}
                  style={styles.postMediaSingleImage}
                  resizeMode="cover"
                />
              </TouchableOpacity>
            ) : mediaList.length < 3 ? (
              <View style={styles.postMediaFourInlineRow}>
                {mediaPreviewItems.map((m, index) => {
                  const url = mediaUrl(m?.path || m?.url);
                  return (
                    <TouchableOpacity
                      key={String(m?.id || `${post?.id}-media-${index}`)}
                      style={styles.postMediaFourInlineCard}
                      activeOpacity={0.95}
                      onPress={() => openGalleryAt(index)}
                    >
                      <Image source={{ uri: url }} style={styles.postMediaGridImage} resizeMode="cover" />
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.postMediaSliderRow}
                decelerationRate="fast"
                snapToAlignment="start"
                snapToInterval={POST_MEDIA_THUMB_WIDTH + 2}
                onMomentumScrollEnd={(event) => {
                  const offsetX = Number(event?.nativeEvent?.contentOffset?.x || 0);
                  const nextIndex = Math.round(offsetX / (POST_MEDIA_THUMB_WIDTH + 2));
                  setActiveMediaIndex(nextIndex);
                }}
              >
                {mediaList.map((item, index) => {
                  const url = mediaUrl(item?.path || item?.url);
                  return (
                    <TouchableOpacity
                      key={String(item?.id || `${post?.id}-media-${index}`)}
                      style={styles.postMediaSliderCard}
                      activeOpacity={0.95}
                      onPress={() => openGalleryAt(index)}
                    >
                      <Image source={{ uri: url }} style={styles.postMediaGridImage} resizeMode="cover" />
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
            {mediaList.length >= 3 ? (
              <View style={styles.postMediaDotsRow}>
                {Array.from({ length: mediaPageCount }).map((_, index) => (
                  <View
                    key={String(`${post?.id}-dot-${index}`)}
                    style={[
                      styles.postMediaDot,
                      index === activeMediaPageIndex ? styles.postMediaDotActive : null,
                    ]}
                  />
                ))}
              </View>
            ) : null}
          </View>
      ) : null}

      {hasPostAudio ? (
        <View style={styles.postAudioCard}>
          <View style={styles.postAudioBottom}>
            <TouchableOpacity
              style={styles.postAudioPlayBtn}
              onPress={togglePostSound}
              activeOpacity={0.92}
            >
              <Ionicons
                name={playing ? "pause" : "play"}
                size={24}
                color="#fff"
                style={{ marginLeft: playing ? 0 : 2 }}
              />
            </TouchableOpacity>
            <AudioSeekWave
              playing={playing}
              progress={audioProgress}
              onSeekStart={() => setSeekPreviewSec(currentElapsed)}
              onSeekPreview={(ratio) => {
                setSeekPreviewSec(Math.round(totalDuration * ratio));
              }}
              onSeekCommit={(ratio) => seekPostSound(ratio)}
              onSeekEnd={() => {
                if (!soundRef.current) {
                  setSeekPreviewSec(null);
                }
              }}
            />
            <Text style={styles.postAudioElapsed}>
              {`${formatAudioClock(currentElapsed)} / ${formatAudioClock(totalDuration)}`}
            </Text>
          </View>
        </View>
      ) : null}

      {isTextOnlyPost && displayCaption ? (
        <>
          {specialPostType ? (
              <View
                style={[
                  styles.specialPostWrap,
                  specialPostType !== "poem" &&
                    !(specialPostType === "book" && !hasSpecialBookCover) &&
                    textPostLayoutAppearance?.cardStyle,
                ]}
              >
                {!hasSpecialBookCover && specialPostType !== "poem" && specialPostType !== "book" ? (
                  <View style={styles.specialPostMetaRow}>
                    <View style={styles.specialPostBadge}>
                      <Text style={styles.specialPostBadgeText} numberOfLines={1}>
                        {specialPostParts.source || post?.user?.name || "Kullanıcı"}
                      </Text>
                    </View>
                  </View>
                ) : null}
                {specialPostType === "book" && specialBookCoverUrl ? (
                  <TouchableOpacity style={styles.bookNoteCard} activeOpacity={0.95} onPress={() => openGalleryAt(0)}>
                    <View style={styles.bookNoteCoverCard}>
                      <Image
                        source={{ uri: specialBookCoverUrl }}
                        style={styles.bookNoteCover}
                        resizeMode="cover"
                      />
                    </View>
                    <View style={styles.bookNoteMeta}>
                      {specialPostParts.title ? (
                        <Text style={styles.bookNoteTitle} numberOfLines={2}>
                          {specialPostParts.title}
                        </Text>
                      ) : null}
                      {(specialPostParts.source || post?.user?.name) ? (
                        <Text style={styles.bookNoteAuthor} numberOfLines={1}>
                          {specialPostParts.source || post?.user?.name}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                ) : null}
                {specialPostType !== "book" && specialBookCoverUrl ? (
                  <TouchableOpacity style={styles.specialBookCoverWrap} activeOpacity={0.95} onPress={() => openGalleryAt(0)}>
                    <Image
                      source={{ uri: specialBookCoverUrl }}
                      style={[styles.specialBookCover, { height: specialBookCoverHeight }]}
                      resizeMode="cover"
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
                  </TouchableOpacity>
                ) : null}
                {specialPostType === "poem" && !hasSpecialBookCover ? (
                  <View style={styles.poemPlain}>
                    {specialPostParts.title ? (
                      <Text
                        style={[styles.poemPlainTitle, { textAlign: poemTextAlign }]}
                        numberOfLines={2}
                      >
                        {specialPostParts.title}
                      </Text>
                    ) : null}
                    {specialPostParts.body ? (
                      <HashtagText
                        key={`poem-body-${post?.id || "post"}-${expanded ? "expanded" : "collapsed"}`}
                        text={specialPostParts.body}
                        style={[
                          styles.postText,
                          styles.poemPlainBody,
                          { textAlign: poemTextAlign },
                        ]}
                        hashtagStyle={styles.postHashtagInline}
                        onHashtagPress={handleHashtagPress}
                        numberOfLines={expanded ? undefined : 10}
                        onTextLayout={
                          expanded
                            ? undefined
                            : (event) => {
                                const lineCount = event?.nativeEvent?.lines?.length || 0;
                                updateTruncatedState(lineCount, 10);
                              }
                        }
                      />
                    ) : null}
                    {specialPostParts.source || post?.user?.name ? (
                      <Text
                        style={[styles.poemPlainAuthor, { textAlign: poemTextAlign }]}
                        numberOfLines={1}
                      >
                        — {specialPostParts.source || post?.user?.name}
                      </Text>
                    ) : null}
                    {shouldShowReadMore ? (
                      <TouchableOpacity
                        onPress={() => setExpanded((prev) => !prev)}
                        style={styles.poemReadMoreButton}
                      >
                        <Text style={styles.readMoreText}>
                          {expanded ? "Daha az gör" : "Devamını gör"}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : specialPostType === "book" && !hasSpecialBookCover ? (
                  <BookNoteCard
                    meta={bookMeta}
                    bg={bookBg}
                    ink={bookInk}
                    title={specialPostParts.title}
                    author={specialPostParts.source || bookMeta?.author}
                    body={specialPostParts.body}
                    textStyle={textPostLayoutAppearance?.textStyle}
                    expanded={expanded}
                    truncated={truncated}
                    spoilerRevealed={spoilerRevealed}
                    onRevealSpoiler={() => setSpoilerRevealed(true)}
                    onToggleExpand={() => setExpanded((prev) => !prev)}
                    onTextLayout={(event) => {
                      const lineCount = event?.nativeEvent?.lines?.length || 0;
                      updateTruncatedState(lineCount, 6);
                    }}
                    onHashtagPress={handleHashtagPress}
                    hashtagStyle={styles.postHashtagInline}
                    postTextStyle={styles.postText}
                  />
                ) : (
                  <>
                    {specialPostParts.title && !hasSpecialBookCover ? (
                      <Text style={styles.specialPostTitle}>{specialPostParts.title}</Text>
                    ) : null}
                    {specialPostParts.body ? (
                      <View style={textPostLayoutAppearance?.bubbleStyle}>
                        <HashtagText
                          text={specialPostParts.body}
                          style={[
                            styles.postText,
                            styles.specialPostBody,
                            textPostLayoutAppearance?.textStyle,
                          ]}
                          hashtagStyle={styles.postHashtagInline}
                          onHashtagPress={handleHashtagPress}
                          numberOfLines={expanded || !truncated ? undefined : 5}
                          onTextLayout={(event) => {
                            const lineCount = event?.nativeEvent?.lines?.length || 0;
                            updateTruncatedState(lineCount, 5);
                          }}
                        />
                      </View>
                    ) : null}
                  </>
                )}
              </View>
          ) : resolvedPostType === "thought" ? (
              <View style={styles.thoughtCard}>
                <Image
                  source={require("../../quote.png")}
                  style={styles.thoughtCardQuote}
                  resizeMode="contain"
                />
                <HashtagText
                  text={formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType).replace(/^“|”$/g, "")}
                  style={[
                    styles.postText,
                    styles.thoughtCardText,
                  ]}
                  hashtagStyle={styles.postHashtagInline}
                  onHashtagPress={handleHashtagPress}
                  numberOfLines={expanded || !truncated ? undefined : 4}
                  onTextLayout={(event) => {
                    const lineCount = event?.nativeEvent?.lines?.length || 0;
                    updateTruncatedState(lineCount, 4);
                  }}
                />
              </View>
          ) : (
              <View style={textPostLayoutAppearance?.cardStyle ? [styles.textPostLayoutWrap, textPostLayoutAppearance.cardStyle] : null}>
                <View style={textPostLayoutAppearance?.bubbleStyle}>
                  <HashtagText
                    text={formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType)}
                    style={[
                      styles.postText,
                      styles.postTextTop,
                      textPostLayoutAppearance?.textStyle,
                    ]}
                    hashtagStyle={styles.postHashtagInline}
                    onHashtagPress={handleHashtagPress}
                    numberOfLines={expanded || !truncated ? undefined : 5}
                    onTextLayout={(event) => {
                      const lineCount = event?.nativeEvent?.lines?.length || 0;
                      updateTruncatedState(lineCount, 5);
                    }}
                  />
                </View>
              </View>
          )}
          {shouldShowReadMore && specialPostType !== "poem" ? (
            <TouchableOpacity
              onPress={() => setExpanded((prev) => !prev)}
              style={specialPostType === "poem" ? styles.poemReadMoreButton : null}
            >
              <Text style={styles.readMoreText}>
                {expanded ? "Daha az gör" : "Tümünü gör"}
              </Text>
            </TouchableOpacity>
          ) : null}
        </>
      ) : null}

      {hashtags.length ? (
        <HashtagText
          text={hashtags.join(" ")}
          style={styles.postHashtagText}
          hashtagStyle={styles.postHashtagText}
          onHashtagPress={handleHashtagPress}
        />
      ) : null}
      <View style={styles.postContentSeparator} />
      <View style={styles.postActions}>
        <View style={styles.postActionsLeft}>
          {!hasSpecialBookCover ? (
            <>
              <TouchableOpacity
                style={styles.postActionButton}
                onPress={() => onLikePress?.(post?.id)}
                disabled={!onLikePress}
              >
                <Ionicons
                  name={post?.liked_by_me ? "heart" : "heart-outline"}
                  size={24}
                  color={post?.liked_by_me ? "#F04438" : "#98A0AE"}
                />
              </TouchableOpacity>
              {!likesHidden ? (
                <TouchableOpacity onPress={() => onOpenLikers?.(post)}>
                  <Text style={styles.likeCountInline}>{post?.likes_count || 0}</Text>
                </TouchableOpacity>
              ) : null}
              {!commentsClosed ? (
                <>
                  <TouchableOpacity style={styles.postActionButton} onPress={() => onCommentsPress?.(post)}>
                    <Ionicons name="chatbubble-outline" size={24} color="#98A0AE" />
                  </TouchableOpacity>
                  <Text style={styles.likeCountInline}>{post?.comments_count || 0}</Text>
                </>
              ) : null}
            </>
          ) : null}
          <RepostAction post={post} countStyle={styles.likeCountInline} />
        </View>
        <View style={styles.saveActionWrap}>
          <TouchableOpacity style={styles.postActionButton} onPress={() => onSavePress?.(post?.id)} disabled={!onSavePress}>
            <Ionicons
              name={post?.saved_by_me ? "bookmark" : "bookmark-outline"}
              size={24}
              color={post?.saved_by_me ? "#111111" : "#98A0AE"}
            />
          </TouchableOpacity>
          <Text style={[styles.likeCountInline, post?.saved_by_me ? styles.likeCountInlineActive : null]}>
            {Number(post?.saves_count || 0)}
          </Text>
        </View>
      </View>
      </View>
      <View style={styles.postSeparator} />
    </View>

    <Modal
      visible={galleryOpen}
      transparent
      animationType="fade"
      onRequestClose={() => setGalleryOpen(false)}
    >
      <View style={styles.galleryOverlay}>
        <TouchableOpacity style={styles.galleryCloseButton} onPress={() => setGalleryOpen(false)} activeOpacity={0.86}>
          <Ionicons name="close" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <ScrollView
          ref={galleryScrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEnabled={!galleryZoomed && !galleryPinching}
          style={styles.galleryPager}
          contentContainerStyle={styles.galleryPagerContent}
          onMomentumScrollEnd={(event) => {
            const pageWidth = Number(event?.nativeEvent?.layoutMeasurement?.width || SCREEN_WIDTH) || SCREEN_WIDTH;
            const nextIndex = Math.max(
              0,
              Math.min(mediaUrls.length - 1, Math.round(Number(event?.nativeEvent?.contentOffset?.x || 0) / pageWidth))
            );
            setGalleryIndex(nextIndex);
            setGalleryPagerScrollEnabled(true);
            resetGalleryZoom();
          }}
        >
          {mediaUrls.map((url, index) => (
            <View key={`${post?.id || "post"}-gallery-${index}`} style={styles.galleryPage}>
              <GalleryZoomPage
                uri={url}
                active={index === galleryIndex}
                onZoomStateChange={handleGalleryZoomStateChange}
              />
            </View>
          ))}
        </ScrollView>
        {mediaUrls.length > 1 ? (
          <View style={styles.galleryDotsRow}>
            {mediaUrls.map((_, index) => (
              <View
                key={`${post?.id || "post"}-gallery-dot-${index}`}
                style={[styles.galleryDot, index === galleryIndex ? styles.galleryDotActive : null]}
              />
            ))}
          </View>
        ) : null}
      </View>
    </Modal>
    <AvatarQuickActionsModal
      visible={avatarActionsOpen}
      onClose={() => setAvatarActionsOpen(false)}
      profile={avatarProfile}
      currentUserId={currentUserId}
      onOpenProfile={onProfilePress}
    />
    </>
  );
}

const styles = StyleSheet.create({
  postCard: {
    marginTop: 0,
    backgroundColor: "#FFFFFF",
    borderRadius: 0,
    marginHorizontal: 16,
    paddingHorizontal: 2,
    paddingTop: 14,
    paddingBottom: 0,
  },
  postHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 10,
  },
  postHeaderRightSpacer: {
    width: 28,
    height: 28,
  },
  postUserRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  postAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "#F2E6E1",
    borderWidth: 1,
    borderColor: "#E8EAEE",
  },
  postAvatarImg: {
    width: "100%",
    height: "100%",
  },
  postAnonymousAvatarWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#160F2A",
  },
  postAnonymousAvatarHalo: {
    position: "absolute",
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(140,114,232,0.22)",
  },
  postAnonymousAvatarIcon: {
    width: 26,
    height: 26,
  },
  postName: {
    fontWeight: "800",
    color: "#111827",
    fontSize: 14,
    lineHeight: 17,
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  postMetaWrap: {
    minWidth: 0,
    flex: 1,
    paddingTop: 1,
    paddingRight: 4,
    justifyContent: "center",
  },
  postNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
    minWidth: 0,
    alignSelf: "flex-start",
  },
  postMetaLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
    flexWrap: "nowrap",
  },
  postUsername: {
    fontSize: 10,
    lineHeight: 13,
    color: "#8891A2",
    fontWeight: "500",
    flexShrink: 1,
  },
  postMetaDot: {
    fontSize: 10,
    lineHeight: 13,
    color: "#B0B6C2",
    fontWeight: "500",
  },
  postTypeWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 0,
  },
  postTypeText: {
    fontSize: 10,
    lineHeight: 13,
    color: PRIMARY,
    fontWeight: "700",
  },
  postTimeText: {
    fontSize: 10,
    lineHeight: 13,
    color: "#8891A2",
    fontWeight: "500",
    flexShrink: 0,
  },
  postVerifiedBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  postMediaGrid: {
    width: "100%",
    borderRadius: 0,
    overflow: "hidden",
    backgroundColor: "transparent",
    marginBottom: 12,
    position: "relative",
  },
  postMediaSingleCard: {
    width: POST_MEDIA_THUMB_WIDTH,
    height: 108,
    overflow: "hidden",
    position: "relative",
    borderRadius: 10,
  },
  postMediaSingleImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "transparent",
  },
  postMediaSliderRow: {
    paddingRight: 10,
    gap: 2,
  },
  postMediaSliderCard: {
    width: POST_MEDIA_THUMB_WIDTH,
    height: 108,
    overflow: "hidden",
    position: "relative",
    borderRadius: 10,
  },
  postMediaTopCaption: {
    marginTop: 2,
    marginBottom: 12,
  },
  postMediaFourInlineRow: {
    width: "100%",
    flexDirection: "row",
    gap: 2,
    justifyContent: "flex-start",
  },
  postMediaFourInlineCard: {
    width: POST_MEDIA_THUMB_WIDTH,
    height: 108,
    overflow: "hidden",
    position: "relative",
    borderRadius: 10,
  },
  postMediaDotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: 8,
  },
  postMediaDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: "#D5D9E1",
  },
  postMediaDotActive: {
    width: 14,
    backgroundColor: PRIMARY,
  },
  postMediaGridImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "transparent",
  },
  postAudioCard: {
    marginTop: 8,
    marginBottom: 4,
    backgroundColor: "#F7F7F9",
    borderRadius: 22,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "#E6E7EC",
    overflow: "hidden",
  },
  postAudioBottom: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  postAudioPlayBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  postAudioWaveWrap: {
    flex: 1,
    height: 24,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 3,
    paddingRight: 0,
    overflow: "hidden",
  },
  postAudioSeekWrap: {
    flex: 1,
    justifyContent: "center",
  },
  postAudioProgressTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: -2,
    height: 3,
    borderRadius: 999,
    backgroundColor: "rgba(231,121,54,0.14)",
    overflow: "hidden",
  },
  postAudioProgressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: PRIMARY,
  },
  postAudioWaveBar: {
    width: 4,
    borderRadius: 999,
    backgroundColor: PRIMARY,
  },
  postAudioElapsed: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: -0.2,
    minWidth: 42,
    textAlign: "right",
  },
  postActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 0,
    marginTop: 2,
    paddingTop: 2,
    paddingBottom: 12,
  },
  postActionsLeft: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  postActionButton: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  postLikeButtonInner: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  postLikeBurst: {
    position: "absolute",
    width: 24,
    height: 24,
    borderRadius: 999,
    backgroundColor: "rgba(240,68,56,0.18)",
  },
  saveActionWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  likeCountInline: {
    fontSize: 10,
    color: "#98A0AE",
    marginRight: 4,
    fontWeight: "500",
  },
  likeCountInlineActive: {
    color: "#111111",
    fontWeight: "700",
  },
  postText: {
    color: "#222631",
    lineHeight: 25,
    fontSize: 16,
    fontWeight: "400",
    letterSpacing: -0.25,
  },
  postTextTop: {
    marginBottom: 10,
  },
  postHashtagText: {
    color: PRIMARY,
    fontSize: 11,
    lineHeight: 18,
    fontWeight: "500",
    marginBottom: 4,
  },
  postHashtagInline: {
    color: PRIMARY,
    fontWeight: "700",
  },
  specialPostWrap: {
    marginBottom: 8,
  },
  textPostLayoutWrap: {
    marginBottom: 2,
  },
  thoughtCard: {
    minHeight: 0,
    paddingHorizontal: 2,
    paddingVertical: 2,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 0,
  },
  thoughtCardQuote: {
    width: 18,
    height: 18,
    marginTop: 2,
    tintColor: PRIMARY,
  },
  thoughtCardText: {
    flex: 1,
    marginBottom: 0,
    fontSize: 15,
    lineHeight: 22,
    fontStyle: "italic",
    color: "#596070",
  },
  postContentSeparator: {
    height: 1,
    backgroundColor: "#E9EBEF",
    marginTop: 4,
    marginBottom: 2,
  },
  postSeparator: {
    height: 1,
    backgroundColor: "#E9EBEF",
    marginHorizontal: -18,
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
  specialPostTitle: {
    color: "#1f2937",
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 4,
  },
  poemCard: {
    paddingHorizontal: 5,
    paddingTop: 5,
    paddingBottom: 5,
    alignItems: "flex-start",
  },
  poemCardExpanded: {
    width: "100%",
  },
  poemCardCenter: {
    alignItems: "center",
  },
  poemCardRight: {
    alignItems: "flex-end",
  },
  poemCardTitle: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 8,
    textAlign: "left",
  },
  poemCardBody: {
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 8,
    textAlign: "left",
    color: "#FFFFFF",
  },
  poemCardAuthor: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 12,
    textAlign: "left",
  },
  poemPlain: {
    marginBottom: 4,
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
    marginBottom: 6,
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
  bookNoteCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 10,
  },
  bookNoteCoverCard: {
    width: 88,
    height: 88,
    borderRadius: 20,
    overflow: "hidden",
  },
  bookNoteCover: {
    width: "100%",
    height: "100%",
  },
  bookNoteMeta: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  bookNoteTitle: {
    color: "#20242C",
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "800",
    marginBottom: 6,
  },
  bookNoteAuthor: {
    color: "#8A8F9C",
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 4,
  },
  specialBookCoverWrap: {
    position: "relative",
    marginBottom: 10,
  },
  specialBookCover: {
    width: "100%",
    height: 196,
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
  specialPostBody: {
    marginBottom: 0,
    lineHeight: 21,
  },
  readMoreText: {
    color: PRIMARY,
    fontWeight: "700",
    marginBottom: 10,
  },
  poemReadMoreText: {
    color: "#FFFFFF",
  },
  poemReadMoreButton: {
    alignSelf: "flex-end",
    marginTop: -2,
    marginBottom: 6,
  },
  galleryOverlay: {
    flex: 1,
    backgroundColor: "rgba(8,10,16,0.96)",
  },
  galleryCloseButton: {
    position: "absolute",
    top: 54,
    right: 20,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    zIndex: 4,
  },
  galleryPager: {
    flex: 1,
  },
  galleryPagerContent: {
    alignItems: "center",
  },
  galleryPage: {
    width: SCREEN_WIDTH,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  galleryPinchWrap: {
    width: SCREEN_WIDTH,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  galleryImage: {
    width: SCREEN_WIDTH,
    height: "84%",
  },
  galleryDotsRow: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 38,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  galleryDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  galleryDotActive: {
    width: 20,
    backgroundColor: "#FFFFFF",
  },
  avatarFallbackBase: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F2E6E1",
  },
  avatarFallbackTextBase: {
    color: PRIMARY,
    fontWeight: "800",
    fontSize: 13,
  },
});
