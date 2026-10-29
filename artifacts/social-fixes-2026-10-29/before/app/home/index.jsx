import { subscribeReposts } from "../src/services/reposts";
import RepostAction, { RepostBanner } from "../components/RepostAction";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useNavigation } from "../src/lib/safeNavigation";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { onPlaybackStatus } from "../src/lib/audioCompat";
import { withAlpha as withInk } from "../src/lib/poemDecor";
import { parseBookMeta } from "../src/lib/bookNote";
import BookNoteCard from "../components/BookNoteCard";
import { router, useLocalSearchParams, usePathname } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  State as GestureState,
  PinchGestureHandler,
} from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, {
  Defs,
  Rect,
  Stop,
  LinearGradient as SvgLinearGradient,
} from "react-native-svg";
import AppAlert from "../components/AppAlert";
import AppPageHeader from "../components/AppPageHeader";
import AvatarQuickActionsModal from "../components/AvatarQuickActionsModal";
import CommentsSheet from "../components/comments/CommentsSheet";
import HashtagText from "../components/HashtagText";
import PostLikersSheet from "../components/PostLikersSheet";
import StoryViewerModal from "../components/StoryViewerModal";
import { postCommentsQueryOptions } from "../src/hooks/comments/usePostComments";
import { API_CONFIG } from "../src/config/api";
import { getAvatarInitials } from "../src/lib/avatar";
import apiClient from "../src/lib/apiClient";
import { queryClient } from "../src/lib/queryClient";
import {
  fetchConversationRequests,
  fetchConversations,
  fetchCurrentUser,
} from "../src/services/directMessages";
import { saveArchivedPost } from "../src/services/archivedPosts";
import {
  formatQuotedThoughtText,
  resolvePostContentType,
} from "../src/lib/postClassification";
import {
  buildTextPostLayoutAppearance,
  parseTextPostCaption,
} from "../src/lib/textPostLayout";
import {
  appointmentsMyQueryOptions,
  followingQueryOptions,
  profileQueryOptions,
  storiesQueryOptions,
} from "../src/services/queryOptions";
import { useUserBlocksQuery } from "../src/hooks/useAppQueries";
import { DEFAULT_HEART_MESSAGES } from "../src/constants/heartMessages";
import {
  getAppointmentStart,
  isAppointmentCancelled,
  isAppointmentCompleted,
} from "../src/lib/appointmentDateTime";
import PostVideo from "../components/PostVideo";
import { filterBlockedPosts } from "../src/lib/blockedUsers";
import { fetchAgendas } from "../src/services/appData";

const PRIMARY = "#A34A38";
const IOS_MARKETPLACE_DISABLED = Platform.OS === "ios";
const SCREEN = Dimensions.get("window");
const POST_IMAGE_WIDTH = SCREEN.width - 36;
const POST_MEDIA_THUMB_WIDTH = (POST_IMAGE_WIDTH - 4) / 3;
const BOOK_COVER_DEFAULT_ASPECT = 1.5;
const BOOK_COVER_MIN_ASPECT = 1.05;
const BOOK_COVER_MAX_ASPECT = 1.95;
const COMMENT_SHEET_HEIGHT = SCREEN.height * 0.72;
const STORY_IMAGE_DURATION_MS = 5500;
const STORY_VIDEO_DURATION_MS = 9000;
const STORY_TAP_THRESHOLD_MS = 220;
const POSTS_PAGE_SIZE = 10;
const STORY_META_MARKER = "__DUYONA_STORY_META__=";
const STORY_OVERLAY_MAX_WIDTH_RATIO = 0.78;
const NOTIFICATIONS_UNREAD_KEY = "duyona.notifications.unread.v1";
const AUDIO_WAVE_BARS = [
  10, 18, 24, 15, 32, 20, 26, 12, 30, 22, 14, 28, 17, 12, 21, 35, 18, 14, 26,
  31, 19, 11, 22, 28, 17, 13, 33, 20, 12, 26, 19, 29, 17, 23, 14, 20,
];

const resolveUsernameValue = (entity) =>
  String(
    entity?.username ||
      entity?.user_name ||
      entity?.userName ||
      entity?.screen_name ||
      entity?.handle ||
      entity?.nick_name ||
      entity?.nickname ||
      "",
  )
    .trim()
    .replace(/^@+/, "");

const parseStoryCaption = (rawCaption) => {
  const caption = String(rawCaption || "");
  const markerIndex = caption.indexOf(STORY_META_MARKER);
  if (markerIndex < 0)
    return { text: caption.trim(), overlays: [], audience: null };

  const visible = caption.slice(0, markerIndex).trim();
  const encoded = caption.slice(markerIndex + STORY_META_MARKER.length).trim();
  if (!encoded) return { text: visible, overlays: [], audience: null };

  try {
    const parsed = JSON.parse(decodeURIComponent(encoded));
    const rawOverlays = Array.isArray(parsed?.overlays)
      ? parsed.overlays
      : Array.isArray(parsed?.o)
        ? parsed.o
        : [];
    const overlays = rawOverlays
      .map((item) => ({
        text: String(item?.text || item?.t || "").trim(),
        color: item?.color || item?.c || "#FFFFFF",
        fontPreset: item?.fontPreset || item?.f || "classic",
        scale: Number(item?.scale || item?.s || 1),
        x: Number(item?.x ?? 0),
        y: Number(item?.y ?? 0),
      }))
      .filter((item) => item.text.length > 0);
    const audienceRaw = parsed?.audience || parsed?.a || "";
    const audience =
      String(audienceRaw || "").toLowerCase() === "c"
        ? "close_friends"
        : String(audienceRaw || "").toLowerCase() === "p"
          ? "public"
          : String(audienceRaw || "").toLowerCase() || null;
    return { text: visible, overlays, audience };
  } catch {
    return { text: visible, overlays: [], audience: null };
  }
};

const formatAudioClock = (value) => {
  const n = Number(value || 0);
  const total = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min}:${String(sec).padStart(2, "0")}`;
};

const formatStoryRelativeTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 45) return "Şimdi";
  if (diffSec < 3600) return `${Math.max(1, Math.floor(diffSec / 60))} dk önce`;
  if (diffSec < 86400)
    return `${Math.max(1, Math.floor(diffSec / 3600))} sa önce`;
  return date.toLocaleDateString("tr-TR", { day: "2-digit", month: "short" });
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
  const direct = directCandidates.find(
    (v) => String(v || "").trim().length > 0,
  );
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

  // Siir/kitap notu: satir kirilimi + kita boslugu anlamli, orijinali koru.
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
    .filter((line) => !/^\[[^\]]+\]$/.test(line));

  if (!hasPostAudio) {
    return lines.join("\n\n").trim();
  }

  const normalizedTitle = String(audioTitle || "")
    .trim()
    .toLowerCase();
  const cleanedLines = lines
    .filter((line) => line.toLowerCase() !== "ses kaydı paylaşıldı.")
    .filter((line) => line.toLowerCase() !== "ses kaydi paylasildi.")
    .filter((line) =>
      normalizedTitle ? line.toLowerCase() !== normalizedTitle : true,
    );

  return cleanedLines.join("\n\n").trim();
};

const extractSpecialPostParts = (post, fallbackCaption) => {
  const title = String(post?.title || "").trim();
  const contentType = resolvePostContentType(post);
  const preserveBlankLines = contentType === "poem" || contentType === "book";
  const lines = String(fallbackCaption || "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line, idx, arr) =>
      preserveBlankLines ? !(line === "" && arr[idx - 1] === "") : Boolean(line)
    );
  const sourceLine = lines.find((line) =>
    line.toLowerCase().startsWith("kaynak:"),
  );
  const source = sourceLine
    ? sourceLine.replace(/^kaynak:\s*/i, "").trim()
    : "";
  const titleFallback =
    title ||
    (contentType === "poem" || contentType === "book" ? "" : lines[0] || "");
  const contentLines = lines.filter((line, index) => {
    const normalizedLine = String(line || "")
      .trim()
      .toLowerCase();
    const normalizedSource = String(source || "")
      .trim()
      .toLowerCase();
    if (line === sourceLine) return false;
    if (
      index === 0 &&
      titleFallback &&
      normalizedLine === titleFallback.toLowerCase()
    )
      return false;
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

const isCloseFriendsStoryItem = (item) => {
  if (
    item?.close_friends_only === true ||
    item?.close_friends_only === 1 ||
    item?.close_friends_only === "1"
  ) {
    return true;
  }
  if (
    item?.is_close_friends === true ||
    item?.is_close_friends === 1 ||
    item?.is_close_friends === "1"
  ) {
    return true;
  }
  if (item?.closeFriendsOnly === true || item?.only_close_friends === true) {
    return true;
  }
  const raw = String(
    item?.audience ||
      item?.audience_type ||
      item?.visibility ||
      item?.privacy ||
      item?.scope ||
      item?.target ||
      "",
  ).toLowerCase();
  if (!raw) return false;
  const byField =
    raw.includes("close_friends") ||
    raw.includes("close-friends") ||
    raw.includes("closefriends") ||
    raw.includes("yakin") ||
    raw.includes("yakın");
  if (byField) return true;

  const parsed = parseStoryCaption(item?.caption);
  return String(parsed?.audience || "").toLowerCase() === "close_friends";
};

const formatDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getUpcomingAppointment = (appointments = []) => {
  const now = new Date();
  return (
    [...appointments]
      .filter((item) => {
        if (
          !item ||
          isAppointmentCancelled(item) ||
          isAppointmentCompleted(item)
        )
          return false;
        const start = getAppointmentStart(item);
        if (!start) return false;
        const diffMinutes = Math.floor(
          (start.getTime() - now.getTime()) / 60000,
        );
        return diffMinutes >= -30;
      })
      .sort((a, b) => {
        const aTime = new Date(`${a.date}T${a.start_time}`).getTime();
        const bTime = new Date(`${b.date}T${b.start_time}`).getTime();
        return aTime - bTime;
      })[0] || null
  );
};

function SkeletonBlock({ style, animatedStyle }) {
  return <Animated.View style={[styles.skeletonBlock, animatedStyle, style]} />;
}

const HOME_ACTIONS = [
  {
    key: "search",
    icon: "search-outline",
    label: "Ara",
    accent: "#475467",
    onPress: () => router.push("/discover"),
  },
  {
    key: "notifications",
    icon: "notifications-outline",
    label: "Bildirimler",
    accent: "#2563EB",
    onPress: () => router.push("/notifications"),
  },
  {
    key: "messages",
    icon: "paper-plane-outline",
    label: "Mesajlar",
    accent: "#0F766E",
    onPress: () => router.push("/messages"),
  },
];

const FAB_MENU_ITEMS = [
  {
    icon: "share",
    image: require("../../assets/images/fab-story.png"),
    label: "Hikaye Paylaş",
    subtitle: "Anını paylaş",
    route: "/post/hikaye",
    color: "#B22011",
  },
  {
    icon: "add-box",
    image: require("../../assets/images/fab-post.png"),
    label: "Gönderi Oluştur",
    subtitle: "Fikrini paylaş",
    route: "/post/gonderi",
    color: "#7356C8",
  },
  {
    icon: "chat-bubble",
    image: require("../../assets/images/fab-thought.png"),
    label: "Düşünce Paylaş",
    subtitle: "İçinden geçenleri yaz",
    route: "/post/dusunce",
    color: "#66B9F1",
  },
  {
    icon: "mic",
    image: require("../../assets/images/fab-audio.png"),
    label: "Ses Paylaş",
    subtitle: "Sesinle anlat",
    route: "/post/ses",
    color: "#61D4D0",
  },
  {
    icon: "videocam",
    image: require("../../assets/images/fab-story.png"),
    label: "Video Paylaş",
    subtitle: "Kısa bir video yükle",
    route: "/post/video",
    color: "#E11D48",
  },
  {
    icon: "auto-stories",
    image: require("../../assets/images/fab-poem.png"),
    label: "Şiir Paylaş",
    subtitle: "Duygularını dizelere dök",
    route: "/post/siir",
    color: "#F0B43C",
  },
  {
    icon: "library-books",
    image: require("../../assets/images/fab-book.png"),
    label: "Kitap Notu",
    subtitle: "Okuduklarını paylaş",
    route: "/post/kitap",
    color: "#CB2C1C",
  },
];
const HEADER_LOGO = require("../../image.png");

function getTimeGreeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return "Günaydın";
  if (h >= 12 && h < 17) return "İyi günler";
  if (h >= 17 && h < 21) return "İyi akşamlar";
  return "İyi geceler";
}

// Ust bar: cogu zaman logo + "Duyona", belli araliklarla kisa sureligine
// "Gunaydin, Berk" gibi kisisel bir selamlamaya doner.
function CyclingBrandGreeting({ firstName, logoStyle, brandTextStyle, rowStyle }) {
  const [showGreeting, setShowGreeting] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!firstName) return undefined;
    let cancelled = false;
    let timer = null;

    const swap = (toGreeting) =>
      new Promise((resolve) => {
        Animated.timing(fade, {
          toValue: 0,
          duration: 350,
          useNativeDriver: true,
        }).start(() => {
          if (cancelled) return;
          setShowGreeting(toGreeting);
          Animated.timing(fade, {
            toValue: 1,
            duration: 350,
            useNativeDriver: true,
          }).start(resolve);
        });
      });

    const loop = async () => {
      timer = setTimeout(async () => {
        if (cancelled) return;
        await swap(true);
        if (cancelled) return;
        timer = setTimeout(async () => {
          if (cancelled) return;
          await swap(false);
          if (!cancelled) loop();
        }, 3800);
      }, 12000);
    };

    loop();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [fade, firstName]);

  return (
    <Animated.View style={[rowStyle, { opacity: fade, flexShrink: 1 }]}>
      {showGreeting && firstName ? (
        <Text
          style={[
            brandTextStyle,
            { color: "#1F2937", fontSize: 16, flexShrink: 1 },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {getTimeGreeting()}, <Text style={{ color: PRIMARY }}>{firstName}</Text>
        </Text>
      ) : (
        <>
          <Image source={HEADER_LOGO} style={logoStyle} resizeMode="contain" />
          <Text style={brandTextStyle} numberOfLines={1} allowFontScaling={false}>
            Duyona
          </Text>
        </>
      )}
    </Animated.View>
  );
}

function AvatarFallback({
  uri,
  label,
  style,
  imageStyle,
  textStyle,
  fallbackStyle,
}) {
  if (uri) {
    return <Image source={{ uri }} style={[style, imageStyle]} />;
  }

  return (
    <View style={[style, styles.avatarFallbackBase, fallbackStyle]}>
      <Text style={[styles.avatarFallbackTextBase, textStyle]}>
        {getAvatarInitials(label)}
      </Text>
    </View>
  );
}

function StoryGradientFrame({ children, muted = false }) {
  const gradientId = muted ? "storyFrameGradientMuted" : "storyFrameGradient";
  return (
    <View style={styles.storyGradientShell}>
      <Svg
        pointerEvents="none"
        width="100%"
        height="100%"
        viewBox="0 0 80 80"
        style={styles.storyGradientSvg}
      >
        <Defs>
          <SvgLinearGradient
            id="storyFrameGradient"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <Stop offset="0%" stopColor="#FFD08C" />
            <Stop offset="18%" stopColor="#FFAA58" />
            <Stop offset="52%" stopColor="#F07A3A" />
            <Stop offset="78%" stopColor="#A34A38" />
            <Stop offset="100%" stopColor="#C94F1C" />
          </SvgLinearGradient>
          <SvgLinearGradient
            id="storyFrameGradientMuted"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <Stop offset="0%" stopColor="#D4D8E0" />
            <Stop offset="100%" stopColor="#BFC5CF" />
          </SvgLinearGradient>
        </Defs>
        <Rect
          x="0"
          y="0"
          width="80"
          height="80"
          rx="40"
          fill={`url(#${gradientId})`}
        />
      </Svg>
      <View style={styles.storyGradientInner}>{children}</View>
    </View>
  );
}

const isStoryGroupSeenAll = (group) => {
  if (!group) return true;
  if (typeof group?.seen_all === "boolean") return group.seen_all;
  const items = Array.isArray(group?.items) ? group.items : [];
  if (!items.length) return true;
  return items.every((item) => Boolean(item?.seen));
};

const getStoryGroupLatestTimestamp = (group) => {
  const items = Array.isArray(group?.items) ? group.items : [];
  return items.reduce((latest, item) => {
    const value = new Date(item?.created_at || item?.updated_at || 0).getTime();
    return Number.isFinite(value) ? Math.max(latest, value) : latest;
  }, 0);
};

const isPinnedStoryGroup = (group) =>
  String(group?.user?.username || "")
    .trim()
    .toLowerCase() === "duyona";

const normalizeStoryGroups = (groups) =>
  (Array.isArray(groups) ? groups : []).map((group) => {
    const items = Array.isArray(group?.items)
      ? group.items.map((item) => ({
          ...item,
          seen: Boolean(
            item?.seen ?? item?.is_seen ?? item?.seen_by_me ?? false,
          ),
        }))
      : [];

    return {
      ...group,
      items,
      seen_all:
        typeof group?.seen_all === "boolean"
          ? group.seen_all
          : items.length
            ? items.every((item) => item?.seen)
            : true,
    };
  });

const normalizeFeedPost = (post) => ({
  ...post,
  caption: String(post?.caption ?? post?.content ?? "").trim(),
  likes_count: Number(post?.likes_count ?? post?.like_count ?? 0),
  comments_count: Number(
    post?.comments_count ??
      post?.comment_count ??
      post?.commentsCount ??
      post?.commentCount ??
      (Array.isArray(post?.comments) ? post.comments.length : undefined) ??
      (Array.isArray(post?.comments?.data)
        ? post.comments.data.length
        : undefined) ??
      0,
  ),
  saves_count: Number(post?.saves_count ?? post?.save_count ?? 0),
  liked_by_me: Boolean(post?.liked_by_me ?? post?.liked ?? false),
  saved_by_me: Boolean(post?.saved_by_me ?? post?.saved ?? false),
  created_at: post?.created_at || post?.post_time || post?.updated_at || null,
  updated_at: post?.updated_at || post?.created_at || post?.post_time || null,
  images: Array.isArray(post?.images) ? post.images : [],
});

const sortStoryGroupsBySeenState = (groups = []) =>
  [...groups].sort((a, b) => {
    const aPinned = isPinnedStoryGroup(a);
    const bPinned = isPinnedStoryGroup(b);
    if (aPinned !== bPinned) {
      return aPinned ? -1 : 1;
    }
    const aSeenAll = isStoryGroupSeenAll(a);
    const bSeenAll = isStoryGroupSeenAll(b);
    if (aSeenAll !== bSeenAll) {
      return aSeenAll ? 1 : -1;
    }
    return getStoryGroupLatestTimestamp(b) - getStoryGroupLatestTimestamp(a);
  });

function AudioWaveform({ playing = false }) {
  const bars = AUDIO_WAVE_BARS.slice(0, 30);
  const animsRef = useRef(bars.map(() => new Animated.Value(1)));

  useEffect(() => {
    const anims = animsRef.current;
    const loops = [];

    if (playing) {
      anims.forEach((anim, index) => {
        const target = 0.55 + (index % 5) * 0.12;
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
          ]),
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

  const emitSeek = useCallback(
    (locationX, commit = false) => {
      const width = trackWidthRef.current || 0;
      if (!width) return;
      const ratio = clampRatio(locationX / width);
      if (commit) {
        onSeekCommit?.(ratio);
      } else {
        onSeekPreview?.(ratio);
      }
    },
    [onSeekCommit, onSeekPreview],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: (_, gestureState) =>
          Math.abs(Number(gestureState?.dx || 0)) > 3,
        onMoveShouldSetPanResponderCapture: (_, gestureState) =>
          Math.abs(Number(gestureState?.dx || 0)) > 3 &&
          Math.abs(Number(gestureState?.dx || 0)) >=
            Math.abs(Number(gestureState?.dy || 0)),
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
    [emitSeek, onSeekEnd, onSeekStart],
  );

  return (
    <View
      style={styles.postAudioSeekWrap}
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
      onLayout={(event) => {
        trackWidthRef.current = Number(event?.nativeEvent?.layout?.width || 0);
      }}
      {...panResponder.panHandlers}
    >
      <AudioWaveform playing={playing} />
      <View style={styles.postAudioProgressTrack}>
        <View
          style={[
            styles.postAudioProgressFill,
            { width: `${clampRatio(progress) * 100}%` },
          ]}
        />
      </View>
    </View>
  );
}

const formatPostRelativeTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.max(1, Math.floor(diffMs / 60000));
  if (diffMin < 60) return `${diffMin} dk`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} g`;
  return date.toLocaleDateString("tr-TR", { day: "2-digit", month: "short" });
};

const extractTrailingHashtagInfo = (captionText = "") => {
  const rawText = String(captionText || "").trim();
  if (!rawText) {
    return { body: "", tags: [] };
  }

  const trailingMatch = rawText.match(
    /(?:\n|\s)+(#[\p{L}\p{N}_]+(?:\s+#[\p{L}\p{N}_]+)*)\s*$/u,
  );
  if (!trailingMatch) {
    return { body: rawText, tags: [] };
  }

  const trailingBlock = String(trailingMatch[1] || "").trim();
  const tags = trailingBlock
    .split(/\s+/)
    .filter((item) => /^#[\p{L}\p{N}_]+$/u.test(item));
  if (!tags.length) {
    return { body: rawText, tags: [] };
  }

  const body = rawText.slice(0, trailingMatch.index).trim();
  return { body, tags };
};

export default function HomeTasksScreen() {
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [activeTab, setActiveTab] = useState("daily");
  const [homeTab, setHomeTab] = useState("discover");
  const [user, setUser] = useState(null);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [loading, setLoading] = useState(false);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [offers, setOffers] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [posts, setPosts] = useState([]);
  useEffect(() => subscribeReposts((event) => {
    if (!event.data) return;
    setPosts((prev) => prev.map((item) => String(item.id) === String(event.postId) ? { ...item, ...event.data } : item));
  }), []);
  const [postsPage, setPostsPage] = useState(1);
  const [postsHasMore, setPostsHasMore] = useState(true);
  const [postsLoadingMore, setPostsLoadingMore] = useState(false);
  const [stories, setStories] = useState([]);
  const [storiesLoading, setStoriesLoading] = useState(false);
  const [agendas, setAgendas] = useState([]);
  const [agendasLoading, setAgendasLoading] = useState(false);
  const [followingStoryUserIds, setFollowingStoryUserIds] = useState([]);
  const [notificationHasUnread, setNotificationHasUnread] = useState(false);
  const [messageHasUnread, setMessageHasUnread] = useState(false);
  const [upcomingAppointment, setUpcomingAppointment] = useState(null);
  const [storyViewerOpen, setStoryViewerOpen] = useState(false);
  const [storyGroupIndex, setStoryGroupIndex] = useState(0);
  const [storyItemIndex, setStoryItemIndex] = useState(0);
  const [storyPaused, setStoryPaused] = useState(false);
  const [storyZoomed, setStoryZoomed] = useState(false);
  const [offerForms, setOfferForms] = useState({});
  const [highlightTaskId, setHighlightTaskId] = useState(null);
  const [alert, setAlert] = useState({
    visible: false,
    title: "",
    message: "",
  });
  const [ownStoryActionVisible, setOwnStoryActionVisible] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [activePost, setActivePost] = useState(null);
  const [storyViewersOpen, setStoryViewersOpen] = useState(false);
  const [storyViewers, setStoryViewers] = useState([]);
  const [storyViewersLoading, setStoryViewersLoading] = useState(false);
  const [storyInsightsTab, setStoryInsightsTab] = useState("viewers");
  const [storyComments, setStoryComments] = useState([]);
  const [storyCommentsLoading, setStoryCommentsLoading] = useState(false);
  const [storyCommentText, setStoryCommentText] = useState("");
  const [storyLikeBusy, setStoryLikeBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportPost, setReportPost] = useState(null);
  const [reportStory, setReportStory] = useState(null);
  const [reportText, setReportText] = useState("");
  const [storyMenuOpen, setStoryMenuOpen] = useState(false);
  const [storyMenuBusy, setStoryMenuBusy] = useState(false);
  const [postMenuOpen, setPostMenuOpen] = useState(false);
  const [postMenuPost, setPostMenuPost] = useState(null);
  const [postMenuBusy, setPostMenuBusy] = useState(false);
  const [feedFilter, setFeedFilter] = useState("for_you");
  const { data: blockedUsersQueryData } = useUserBlocksQuery();
  const blockedUsers = blockedUsersQueryData ?? [];

  useEffect(() => {
    setPosts((prev) => filterBlockedPosts(prev, blockedUsers));
  }, [blockedUsers]);
  const [likesOpen, setLikesOpen] = useState(false);
  const [likesPostId, setLikesPostId] = useState(null);
  const [fabMenuMounted, setFabMenuMounted] = useState(false);
  const [heartModalOpen, setHeartModalOpen] = useState(false);
  const [heartModalPhase, setHeartModalPhase] = useState("loading");
  const [heartMessages, setHeartMessages] = useState(DEFAULT_HEART_MESSAGES);
  const [activeHeartMessage, setActiveHeartMessage] = useState(
    DEFAULT_HEART_MESSAGES[0] || null,
  );
  const [avatarQuickActionsProfile, setAvatarQuickActionsProfile] =
    useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedThoughtPosts, setExpandedThoughtPosts] = useState({});
  const [truncatedThoughtPosts, setTruncatedThoughtPosts] = useState({});
  const [postMediaIndexById, setPostMediaIndexById] = useState({});
  const [mediaAspectByKey, setMediaAspectByKey] = useState({});
  const [imageViewer, setImageViewer] = useState({
    visible: false,
    urls: [],
    index: 0,
  });
  const [imageViewerZoomed, setImageViewerZoomed] = useState(false);
  const [imageViewerPinching, setImageViewerPinching] = useState(false);
  const mediaAspectRequestedRef = useRef({});
  const imageViewerScrollRef = useRef(null);
  const imageViewerBaseScale = useRef(new Animated.Value(1)).current;
  const imageViewerPinchScale = useRef(new Animated.Value(1)).current;
  const imageViewerLastScaleRef = useRef(1);
  const imageViewerTranslateY = useRef(new Animated.Value(0)).current;
  const imageViewerSwipeActiveRef = useRef(false);
  const imageViewerLastTapRef = useRef(0);
  const postLikeScaleMapRef = useRef({});
  const postLikeBurstMapRef = useRef({});
  const soundRef = useRef(null);
  const appStateRef = useRef(AppState.currentState);
  const handledNotificationStoryKeyRef = useRef("");
  const storyAdvanceTimerRef = useRef(null);
  const storyProgressElapsedRef = useRef(0);
  const storyProgressStartRef = useRef(0);
  const storyPressStartRef = useRef(0);
  const storyPausedRef = useRef(false);
  const storyBaseScale = useRef(new Animated.Value(1)).current;
  const storyPinchScale = useRef(new Animated.Value(1)).current;
  const storyLastScaleRef = useRef(1);
  const seenStoryIdsRef = useRef(new Set());
  const seenStoryInFlightRef = useRef(new Set());
  const [playingPostId, setPlayingPostId] = useState(null);
  const [playingPostElapsedSec, setPlayingPostElapsedSec] = useState(0);
  const [playingPostDurationSec, setPlayingPostDurationSec] = useState(0);
  const [audioSeekPreview, setAudioSeekPreview] = useState({
    postId: null,
    elapsedSec: 0,
  });
  const audioPostLayoutsRef = useRef({});
  const postsViewportHeightRef = useRef(0);
  const currentUserIdRef = useRef(null);
  const lastHeartMessageTextRef = useRef(DEFAULT_HEART_MESSAGES[0]?.text || "");
  const storyViewerTranslateY = useRef(new Animated.Value(0)).current;
  const storyViewerPanActiveRef = useRef(false);
  const storyInsightsSwipeActiveRef = useRef(false);
  const fabRotate = useRef(new Animated.Value(0)).current;
  const fabOverlayOpacity = useRef(new Animated.Value(0)).current;
  const fabItemAnims = useRef(
    FAB_MENU_ITEMS.map(() => new Animated.Value(0)),
  ).current;
  const discoverScrollRef = useRef(null);
  const psychologistDiscoverScrollRef = useRef(null);
  const offersScrollRef = useRef(null);
  const tasksScrollRef = useRef(null);
  const skeletonPulse = useRef(new Animated.Value(0.55)).current;
  const heartAuraScale = useRef(new Animated.Value(1)).current;
  const heartAuraOpacity = useRef(new Animated.Value(0.22)).current;
  const heartCardFloat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(skeletonPulse, {
          toValue: 1,
          duration: 850,
          useNativeDriver: true,
        }),
        Animated.timing(skeletonPulse, {
          toValue: 0.55,
          duration: 850,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [skeletonPulse]);

  const skeletonAnimatedStyle = useMemo(
    () => ({
      opacity: skeletonPulse,
    }),
    [skeletonPulse],
  );
  const heartDotAnims = useRef([
    new Animated.Value(0.35),
    new Animated.Value(0.35),
    new Animated.Value(0.35),
  ]).current;
  const imageViewerScale = Animated.multiply(
    imageViewerBaseScale,
    imageViewerPinchScale,
  );
  const storyZoomScale = Animated.multiply(storyBaseScale, storyPinchScale);
  const imageViewerPinchEvent = useMemo(
    () =>
      Animated.event([{ nativeEvent: { scale: imageViewerPinchScale } }], {
        useNativeDriver: true,
      }),
    [imageViewerPinchScale],
  );
  const storyPinchEvent = useMemo(
    () =>
      Animated.event([{ nativeEvent: { scale: storyPinchScale } }], {
        useNativeDriver: true,
      }),
    [storyPinchScale],
  );

  const showAlert = (title, message) =>
    setAlert({ visible: true, title, message });
  const pickRandomHeartMessage = useCallback(
    (items = heartMessages) => {
      const pool = Array.isArray(items)
        ? items.filter((item) => String(item?.text || "").trim().length > 0)
        : [];

      if (!pool.length) {
        return DEFAULT_HEART_MESSAGES[0] || null;
      }

      const previousText = lastHeartMessageTextRef.current;
      const nextPool =
        pool.length > 1
          ? pool.filter((item) => item.text !== previousText)
          : pool;
      const source = nextPool.length ? nextPool : pool;
      const nextItem =
        source[Math.floor(Math.random() * source.length)] || pool[0];
      lastHeartMessageTextRef.current = nextItem?.text || "";
      return nextItem;
    },
    [heartMessages],
  );

  useEffect(() => {
    let cancelled = false;

    const loadHeartMessages = async () => {
      try {
        const { data } = await apiClient.get("/site-content");
        const incoming = Array.isArray(data?.content?.kalp_icerikleri)
          ? data.content.kalp_icerikleri
              .map((item) => ({
                category: String(item?.category || "").trim(),
                text: String(item?.text || "").trim(),
              }))
              .filter((item) => item.text.length > 0)
          : [];

        if (!cancelled && incoming.length) {
          setHeartMessages(incoming);
          const initialMessage =
            incoming[Math.floor(Math.random() * incoming.length)] ||
            incoming[0];
          lastHeartMessageTextRef.current = initialMessage?.text || "";
          setActiveHeartMessage(initialMessage);
        }
      } catch {
        // varsayilan havuzla devam et
      }
    };

    loadHeartMessages();

    return () => {
      cancelled = true;
    };
  }, []);
  const refreshNotificationDot = useCallback(async () => {
    try {
      const cached = await AsyncStorage.getItem(NOTIFICATIONS_UNREAD_KEY);
      if (cached != null) {
        setNotificationHasUnread(cached === "1");
      }
    } catch {
      // sessiz
    }

    try {
      const { data } = await apiClient.get("/notifications?limit=20");
      const items = Array.isArray(data) ? data : [];
      const hasUnread = items.some((item) => !item?.is_read);
      setNotificationHasUnread(hasUnread);
      await AsyncStorage.setItem(
        NOTIFICATIONS_UNREAD_KEY,
        hasUnread ? "1" : "0",
      );
    } catch {
      // sessiz
    }
  }, []);
  const refreshMessageUnread = useCallback(async () => {
    try {
      let activeUserId = Number(user?.id || currentUserIdRef.current || 0);
      if (!activeUserId) {
        const currentUser = await fetchCurrentUser();
        activeUserId = Number(currentUser?.id || 0);
        if (activeUserId) {
          currentUserIdRef.current = activeUserId;
        }
      }

      if (!activeUserId) {
        setMessageHasUnread(false);
        return;
      }

      const [conversations, requests] = await Promise.all([
        fetchConversations(activeUserId),
        fetchConversationRequests(activeUserId),
      ]);

      const hasUnread = [...conversations, ...requests].some(
        (item) => Number(item?.unreadCount || 0) > 0,
      );
      setMessageHasUnread(hasUnread);
    } catch {
      // sessiz
    }
  }, [user?.id]);
  const resetImageViewerZoom = useCallback(() => {
    imageViewerLastScaleRef.current = 1;
    imageViewerBaseScale.setValue(1);
    imageViewerPinchScale.setValue(1);
    imageViewerTranslateY.setValue(0);
    setImageViewerZoomed(false);
    setImageViewerPinching(false);
  }, [imageViewerBaseScale, imageViewerPinchScale, imageViewerTranslateY]);
  const setImageViewerPagerScrollEnabled = useCallback((enabled) => {
    imageViewerScrollRef.current?.setNativeProps?.({ scrollEnabled: enabled });
  }, []);
  const resetStoryZoom = useCallback(() => {
    storyLastScaleRef.current = 1;
    storyBaseScale.setValue(1);
    storyPinchScale.setValue(1);
    setStoryZoomed(false);
  }, [storyBaseScale, storyPinchScale]);

  const scrollCurrentHomeToTop = useCallback(() => {
    if (user?.role === "psychologist") {
      psychologistDiscoverScrollRef.current?.scrollTo?.({
        y: 0,
        animated: true,
      });
      return;
    }

    if (homeTab === "discover") {
      discoverScrollRef.current?.scrollTo?.({ y: 0, animated: true });
      return;
    }

    if (homeTab === "offers") {
      offersScrollRef.current?.scrollTo?.({ y: 0, animated: true });
      return;
    }

    tasksScrollRef.current?.scrollTo?.({ y: 0, animated: true });
  }, [homeTab, user?.role]);

  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    const unsubscribe = navigation.addListener("tabPress", () => {
      if (!navigation?.isFocused?.()) return;
      requestAnimationFrame(() => {
        scrollCurrentHomeToTop();
      });
    });

    return unsubscribe;
  }, [navigation, scrollCurrentHomeToTop]);

  const closeImageViewer = useCallback(
    (options = {}) => {
      setImageViewer((prev) => ({ ...prev, visible: false }));
      setImageViewerPagerScrollEnabled(true);
      if (options?.preserveTranslate) {
        setTimeout(() => {
          resetImageViewerZoom();
        }, 280);
        return;
      }
      resetImageViewerZoom();
    },
    [resetImageViewerZoom, setImageViewerPagerScrollEnabled],
  );

  const openImageViewer = useCallback(
    (urls, index = 0) => {
      const cleanedUrls = (Array.isArray(urls) ? urls : []).filter(Boolean);
      if (!cleanedUrls.length) return;
      resetImageViewerZoom();
      setImageViewerPagerScrollEnabled(true);
      setImageViewer({
        visible: true,
        urls: cleanedUrls,
        index: Math.max(
          0,
          Math.min(cleanedUrls.length - 1, Number(index) || 0),
        ),
      });
    },
    [resetImageViewerZoom, setImageViewerPagerScrollEnabled],
  );

  const handleImageViewerPinchStateChange = useCallback(
    (event) => {
      const { state, oldState, scale } = event.nativeEvent || {};

      if (state === GestureState.BEGAN || state === GestureState.ACTIVE) {
        setImageViewerPinching(true);
        setImageViewerPagerScrollEnabled(false);
      }

      if (oldState === GestureState.ACTIVE) {
        const nextScale = Math.max(
          1,
          Math.min(4, imageViewerLastScaleRef.current * Number(scale || 1)),
        );
        imageViewerLastScaleRef.current = nextScale;
        imageViewerBaseScale.setValue(nextScale);
        imageViewerPinchScale.setValue(1);
        setImageViewerPinching(false);
        setImageViewerZoomed(nextScale > 1.02);
        setImageViewerPagerScrollEnabled(nextScale <= 1.02);
        return;
      }

      if (
        state === GestureState.END ||
        state === GestureState.CANCELLED ||
        state === GestureState.FAILED
      ) {
        setImageViewerPinching(false);
        if (!imageViewerZoomed) {
          setImageViewerPagerScrollEnabled(true);
        }
      }
    },
    [
      imageViewerBaseScale,
      imageViewerPinchScale,
      imageViewerZoomed,
      setImageViewerPagerScrollEnabled,
    ],
  );

  const handleImageViewerDoubleTap = useCallback(() => {
    if (imageViewerPinching) return;
    const now = Date.now();
    const delta = now - Number(imageViewerLastTapRef.current || 0);
    imageViewerLastTapRef.current = now;
    if (delta > 260) return;

    if (imageViewerZoomed || imageViewerLastScaleRef.current > 1.02) {
      resetImageViewerZoom();
      setImageViewerPagerScrollEnabled(true);
      return;
    }

    imageViewerLastScaleRef.current = 2;
    imageViewerBaseScale.setValue(2);
    imageViewerPinchScale.setValue(1);
    setImageViewerZoomed(true);
    setImageViewerPinching(false);
    setImageViewerPagerScrollEnabled(false);
  }, [
    imageViewerBaseScale,
    imageViewerPinchScale,
    imageViewerPinching,
    imageViewerZoomed,
    resetImageViewerZoom,
    setImageViewerPagerScrollEnabled,
  ]);
  const handleStoryPinchStateChange = useCallback(
    (event) => {
      const { oldState, scale } = event.nativeEvent || {};
      if (oldState === GestureState.ACTIVE) {
        const nextScale = Math.max(
          1,
          Math.min(4, storyLastScaleRef.current * Number(scale || 1)),
        );
        storyLastScaleRef.current = nextScale;
        storyBaseScale.setValue(nextScale);
        storyPinchScale.setValue(1);
        const isZoomed = nextScale > 1.02;
        setStoryZoomed(isZoomed);
        if (!isZoomed && !storyMenuOpen && !storyViewerPanActiveRef.current) {
          resumeStory();
        }
      } else {
        pauseStory();
      }
    },
    [pauseStory, resumeStory, storyBaseScale, storyMenuOpen, storyPinchScale],
  );

  const handleImageViewerScrollEnd = useCallback(
    (event) => {
      const layoutWidth =
        Number(event?.nativeEvent?.layoutMeasurement?.width || SCREEN.width) ||
        SCREEN.width;
      const nextIndex = Math.max(
        0,
        Math.min(
          Math.max(imageViewer.urls.length - 1, 0),
          Math.round(
            Number(event?.nativeEvent?.contentOffset?.x || 0) / layoutWidth,
          ),
        ),
      );
      setImageViewer((prev) =>
        prev.index === nextIndex ? prev : { ...prev, index: nextIndex },
      );
      setImageViewerPagerScrollEnabled(true);
      resetImageViewerZoom();
    },
    [
      imageViewer.urls.length,
      resetImageViewerZoom,
      setImageViewerPagerScrollEnabled,
    ],
  );
  const imageViewerPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: (_, gestureState) => {
          if (imageViewerZoomed || imageViewerPinching) return false;
          const absDx = Math.abs(gestureState.dx || 0);
          const absDy = Math.abs(gestureState.dy || 0);
          return Number(gestureState.dy || 0) > 6 && absDy > absDx;
        },
        onMoveShouldSetPanResponderCapture: (_, gestureState) => {
          if (imageViewerZoomed || imageViewerPinching) return false;
          const absDx = Math.abs(gestureState.dx || 0);
          const absDy = Math.abs(gestureState.dy || 0);
          return Number(gestureState.dy || 0) > 6 && absDy > absDx;
        },
        onPanResponderGrant: () => {
          imageViewerSwipeActiveRef.current = true;
        },
        onPanResponderMove: (_, gestureState) => {
          const nextY = Math.max(0, Number(gestureState.dy || 0));
          imageViewerTranslateY.setValue(nextY);
        },
        onPanResponderRelease: (_, gestureState) => {
          imageViewerSwipeActiveRef.current = false;
          const shouldClose =
            Number(gestureState.dy || 0) > 120 ||
            Number(gestureState.vy || 0) > 1.1;
          if (shouldClose) {
            Animated.timing(imageViewerTranslateY, {
              toValue: SCREEN.height + 180,
              duration: 210,
              useNativeDriver: true,
            }).start(({ finished }) => {
              if (finished) {
                closeImageViewer({ preserveTranslate: true });
              }
            });
            return;
          }
          Animated.spring(imageViewerTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 6,
          }).start();
        },
        onPanResponderTerminate: () => {
          imageViewerSwipeActiveRef.current = false;
          Animated.spring(imageViewerTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 6,
          }).start();
        },
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
      }),
    [
      closeImageViewer,
      imageViewerPinching,
      imageViewerTranslateY,
      imageViewerZoomed,
    ],
  );

  const closePostMenu = useCallback(() => {
    if (postMenuBusy) return;
    setPostMenuOpen(false);
    setPostMenuPost(null);
  }, [postMenuBusy]);

  const updatePostLocally = useCallback((postId, updater) => {
    if (!postId || typeof updater !== "function") return;
    setPosts((prev) =>
      prev.map((item) =>
        item.id === postId ? { ...item, ...updater(item) } : item,
      ),
    );
    setActivePost((prev) => {
      if (!prev || prev.id !== postId) return prev;
      return { ...prev, ...updater(prev) };
    });
  }, []);

  const ensurePostLikeAnimValues = useCallback((postId) => {
    const key = String(postId || "");
    if (!key) {
      return {
        scale: new Animated.Value(1),
        burst: new Animated.Value(0),
      };
    }

    if (!postLikeScaleMapRef.current[key]) {
      postLikeScaleMapRef.current[key] = new Animated.Value(1);
    }
    if (!postLikeBurstMapRef.current[key]) {
      postLikeBurstMapRef.current[key] = new Animated.Value(0);
    }

    return {
      scale: postLikeScaleMapRef.current[key],
      burst: postLikeBurstMapRef.current[key],
    };
  }, []);

  const animatePostLike = useCallback(
    (postId) => {
      const { scale, burst } = ensurePostLikeAnimValues(postId);
      scale.stopAnimation();
      burst.stopAnimation();
      scale.setValue(0.86);
      burst.setValue(0);

      Animated.parallel([
        Animated.sequence([
          Animated.spring(scale, {
            toValue: 1.24,
            friction: 4,
            tension: 180,
            useNativeDriver: true,
          }),
          Animated.spring(scale, {
            toValue: 1,
            friction: 5,
            tension: 150,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(burst, {
            toValue: 1,
            duration: 140,
            useNativeDriver: true,
          }),
          Animated.timing(burst, {
            toValue: 0,
            duration: 220,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    },
    [ensurePostLikeAnimValues],
  );

  const removePostLocally = useCallback(
    (postId) => {
      if (!postId) return;
      setPosts((prev) => prev.filter((item) => item.id !== postId));
      setLikesOpen((prev) =>
        prev && String(likesPostId || "") === String(postId) ? false : prev,
      );
      if (String(likesPostId || "") === String(postId)) setLikesPostId(null);
      setActivePost((prev) => (prev?.id === postId ? null : prev));
      setCommentsOpen((prev) => (activePost?.id === postId ? false : prev));
    },
    [activePost?.id, likesPostId],
  );
  const closeCommentsModal = useCallback(() => {
    setCommentsOpen(false);
    setActivePost(null);
  }, []);
  const closeStoryViewersModal = useCallback(() => {
    setStoryViewersOpen(false);
    setStoryViewers([]);
    setStoryComments([]);
    setStoryInsightsTab("viewers");
    setStoryCommentText("");
    if (
      storyViewerOpen &&
      !storyMenuOpen &&
      !storyViewerPanActiveRef.current &&
      !storyZoomed
    ) {
      resumeStory();
    }
  }, [resumeStory, storyMenuOpen, storyViewerOpen, storyZoomed]);
  const openFabMenu = useCallback(() => {
    setFabMenuMounted(true);
    fabItemAnims.forEach((anim) => anim.setValue(0));
    Animated.parallel([
      Animated.timing(fabOverlayOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(fabRotate, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.stagger(
        36,
        fabItemAnims.map((anim) =>
          Animated.spring(anim, {
            toValue: 1,
            friction: 7,
            tension: 90,
            useNativeDriver: true,
          }),
        ),
      ),
    ]).start();
  }, [fabItemAnims, fabOverlayOpacity, fabRotate]);

  const openHeartModal = useCallback(() => {
    setActiveHeartMessage(pickRandomHeartMessage());
    setHeartModalOpen(true);
  }, [pickRandomHeartMessage]);

  const closeHeartModal = useCallback(() => {
    setHeartModalOpen(false);
  }, []);

  // "Seninleyiz" bildirimine basinca ayni mesaj kalp penceresinde acilir.
  useEffect(() => {
    if (String(params?.open_heart || "") !== "1") return;
    const text = String(params?.heart_text || "").trim();
    setActiveHeartMessage(text ? { text } : pickRandomHeartMessage());
    setHeartModalOpen(true);
    router.setParams({ open_heart: undefined, heart_text: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.open_heart, params?.heart_text]);

  const closeFabMenu = useCallback(
    (afterClose) => {
      Animated.parallel([
        Animated.timing(fabOverlayOpacity, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(fabRotate, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
        ...fabItemAnims.map((anim) =>
          Animated.timing(anim, {
            toValue: 0,
            duration: 120,
            useNativeDriver: true,
          }),
        ),
      ]).start(({ finished }) => {
        if (finished) {
          setFabMenuMounted(false);
          if (typeof afterClose === "function") afterClose();
        }
      });
    },
    [fabItemAnims, fabOverlayOpacity, fabRotate],
  );

  const closedFabOpacity = fabOverlayOpacity.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const closedFabScale = fabOverlayOpacity.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.9],
  });
  const heartFabTranslateY = fabOverlayOpacity.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 10],
  });
  const mainFabTranslateY = fabOverlayOpacity.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 6],
  });

  const dateKey = useMemo(() => formatDateKey(selectedDate), [selectedDate]);

  const weekRangeLabel = useMemo(() => {
    if (activeTab !== "weekly") return null;
    const d = new Date(selectedDate);
    const day = d.getDay() || 7; // Sunday=7
    const monday = new Date(d);
    monday.setDate(d.getDate() - (day - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const format = (x) =>
      x.toLocaleDateString("tr-TR", { day: "2-digit", month: "long" });
    return `${format(monday)} - ${format(sunday)}`;
  }, [activeTab, selectedDate]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      appStateRef.current = nextState;
      if (nextState !== "active" && soundRef.current) {
        try { soundRef.current.remove(); } catch {}
        soundRef.current = null;
        setPlayingPostId(null);
        setPlayingPostElapsedSec(0);
        setPlayingPostDurationSec(0);
      }
    });

    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: "duckOthers",
      shouldRouteThroughEarpiece: false,
    }).catch(() => {});

    return () => {
      if (storyAdvanceTimerRef.current) {
        clearInterval(storyAdvanceTimerRef.current);
        storyAdvanceTimerRef.current = null;
      }
      if (soundRef.current) {
        try { soundRef.current.remove(); } catch {}
        soundRef.current = null;
      }
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!imageViewer.visible) return;
    const timer = setTimeout(() => {
      imageViewerScrollRef.current?.scrollTo?.({
        x: SCREEN.width * imageViewer.index,
        animated: false,
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [imageViewer.visible, imageViewer.index]);

  useEffect(() => {
    (async () => {
      try {
        const storedUser = await AsyncStorage.getItem("user");
        if (storedUser) {
          const parsedUser = JSON.parse(storedUser);
          if (parsedUser?.id) {
            currentUserIdRef.current = Number(parsedUser.id);
            try {
              const followList = await queryClient.fetchQuery(
                followingQueryOptions(parsedUser.id),
              );
              setFollowingStoryUserIds(
                followList
                  .map((item) =>
                    Number(item?.id || item?.user_id || item?.followed_id || 0),
                  )
                  .filter((id) => Number.isFinite(id) && id > 0),
              );
            } catch {
              setFollowingStoryUserIds([]);
            }
          }
        }
      } catch {
        // ignore
      }

      try {
        const profileData = await queryClient.fetchQuery(profileQueryOptions());
        if (profileData) {
          setUser(profileData);
          if (profileData?.id) {
            currentUserIdRef.current = Number(profileData.id);
            try {
              const followList = await queryClient.fetchQuery(
                followingQueryOptions(profileData.id),
              );
              setFollowingStoryUserIds(
                followList
                  .map((item) =>
                    Number(item?.id || item?.user_id || item?.followed_id || 0),
                  )
                  .filter((id) => Number.isFinite(id) && id > 0),
              );
            } catch {
              setFollowingStoryUserIds([]);
            }
          }
        }
      } catch {
        // ignore
      }
    })();
  }, []);

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get("/tasks", {
        params: { frequency: activeTab, date: dateKey },
      });
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Ödevler yüklenemedi.");
    } finally {
      setLoading(false);
    }
  };

  const fetchOffers = async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get("/complaints/my");
      const list = Array.isArray(data) ? data : [];
      setComplaints(list);
      const mapped = list.flatMap((c) =>
        (c.offers || []).map((o) => ({
          ...o,
          complaint_title: c.title,
          complaint_id: c.id,
          status: o.status,
          psychologist: o.psychologist,
        })),
      );
      setOffers(mapped);
    } catch (err) {
      showAlert(
        "Hata",
        err?.response?.data?.message || "Teklifler yüklenemedi.",
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchComplaintsForPsychologist = async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get("/complaints");
      setComplaints(Array.isArray(data) ? data : []);
    } catch (err) {
      showAlert(
        "Hata",
        err?.response?.data?.message || "Şikayetler yüklenemedi.",
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchPosts = async ({ page = 1, append = false } = {}) => {
    if (feedFilter === "agenda") return;
    if (append && (postsLoadingMore || !postsHasMore)) return;
    if (append) {
      setPostsLoadingMore(true);
    } else {
      setFeedLoading(true);
      setFeedError(false);
    }
    try {
      const { data } = await apiClient.get("/posts", {
        params: {
          page,
          per_page: POSTS_PAGE_SIZE,
          feed_scope: feedFilter,
        },
      });
      const rawItems = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.feeds)
            ? data.feeds
            : [];
      const incoming = filterBlockedPosts(
        rawItems.map(normalizeFeedPost),
        blockedUsers,
      );
      const hasMore = Array.isArray(data)
        ? false
        : Boolean(data?.meta?.has_more);

      setPosts((prev) => {
        if (!append) return incoming;
        const merged = [...prev, ...incoming];
        const seen = new Set();
        return merged.filter((post) => {
          const key = String(post?.id || "");
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      });
      setPostsPage(page);
      setPostsHasMore(hasMore);
    } catch {
      if (!append) {
        setPosts([]);
        setFeedError(true);
      }
    } finally {
      if (append) {
        setPostsLoadingMore(false);
      } else {
        setFeedLoading(false);
      }
    }
  };

  const loadMorePosts = () => {
    if (postsLoadingMore || feedLoading || !postsHasMore) return;
    if (user?.role !== "psychologist" && homeTab !== "discover") {
      return;
    }
    fetchPosts({ page: postsPage + 1, append: true });
  };

  const handlePostsScroll = (event) => {
    const { layoutMeasurement, contentOffset, contentSize } =
      event?.nativeEvent || {};
    if (!layoutMeasurement || !contentOffset || !contentSize) return;
    postsViewportHeightRef.current = Number(layoutMeasurement.height || 0);
    maybeStopHiddenPostAudio(contentOffset.y, layoutMeasurement.height).catch(
      () => {},
    );
    const reachedBottom =
      layoutMeasurement.height + contentOffset.y >= contentSize.height - 320;
    if (reachedBottom) {
      loadMorePosts();
    }
  };

  const fetchStories = async () => {
    setStoriesLoading(true);
    try {
      const viewerUserId = Number(user?.id || currentUserIdRef.current || 0);
      const followingSet = new Set(
        (Array.isArray(followingStoryUserIds) ? followingStoryUserIds : []).map(
          Number,
        ),
      );
      const data = await queryClient.fetchQuery(storiesQueryOptions());
      const normalized = normalizeStoryGroups(Array.isArray(data) ? data : []);
      const filtered = normalized.filter((group) => {
        const ownerId = Number(group?.user?.id || group?.user_id || 0);
        if (!ownerId) return false;
        if (ownerId === viewerUserId) return true;
        if (isPinnedStoryGroup(group)) return true;
        return followingSet.has(ownerId);
      });
      seenStoryIdsRef.current.clear();
      seenStoryInFlightRef.current.clear();
      const sortedGroups = sortStoryGroupsBySeenState(filtered);
      setStories(sortedGroups);
      sortedGroups.slice(0, 6).forEach((group) => {
        const items = Array.isArray(group?.items) ? group.items : [];
        items.slice(0, 3).forEach((item) => {
          const path =
            item?.media_path || item?.path || item?.media_url || item?.url;
          const type = String(
            item?.media_type || item?.type || "",
          ).toLowerCase();
          const url = mediaUrl(path);
          if (url && type !== "video") {
            Image.prefetch(url).catch(() => {});
          }
        });
      });
    } catch {
      setStories([]);
    } finally {
      setStoriesLoading(false);
    }
  };

  const fetchUpcomingAppointment = async () => {
    // Randevu akisi mobilde kapali - "Yaklasan Randevu" karti kaldirildi,
    // bu yuzden /appointments/my cagrisina da gerek yok.
  };

  const loadAgendas = async () => {
    setAgendasLoading(true);
    try {
      const data = await fetchAgendas();
      setAgendas(Array.isArray(data) ? data : []);
    } catch {
      setAgendas([]);
    } finally {
      setAgendasLoading(false);
    }
  };

  const refreshCurrentTab = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      if (feedFilter === "agenda") {
        await Promise.all([
          loadAgendas(),
          fetchStories(),
          fetchUpcomingAppointment(),
        ]);
        return;
      }
      if (user?.role === "psychologist") {
        await Promise.all([
          fetchPosts(),
          fetchStories(),
          fetchUpcomingAppointment(),
        ]);
      } else {
        await Promise.all([
          fetchPosts(),
          fetchStories(),
          fetchUpcomingAppointment(),
        ]);
      }
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (feedFilter === "agenda") {
      loadAgendas();
      return;
    }
    fetchPosts();
  }, [feedFilter]);

  const renderAgendaCards = () => {
    if (agendasLoading) {
      return <ActivityIndicator color={PRIMARY} style={{ marginTop: 24 }} />;
    }

    if (!agendas.length) {
      return <Text style={styles.emptyText}>Henüz eklenmiş gündem yok.</Text>;
    }

    return agendas.map((agenda) => (
      <TouchableOpacity
        key={agenda.id}
        activeOpacity={0.92}
        style={styles.agendaCard}
        onPress={() =>
          router.push({
            pathname: "/agenda/[id]",
            params: {
              id: String(agenda.id),
              title: String(agenda.title || "Gündem"),
              description: String(agenda.description || ""),
              badge: String(agenda.badge || "Gündem"),
            },
          })
        }
      >
        <View style={styles.agendaCardTop}>
          <Text style={styles.agendaCardBadge}>{agenda.badge || "Gündem"}</Text>
          <Text style={styles.agendaCardCount}>
            {Number(agenda.post_count || 0)} paylaşım
          </Text>
        </View>
        <Text style={styles.agendaCardTitle}>{agenda.title}</Text>
        <Text style={styles.agendaCardDescription}>
          {agenda.description ||
            "Bu gündemle ilgili paylaşımları görmek için dokun."}
        </Text>
        <View style={styles.agendaCardFooter}>
          <Text style={styles.agendaCardFooterText}>Gündemi aç</Text>
          <Ionicons name="arrow-forward" size={18} color={PRIMARY} />
        </View>
      </TouchableOpacity>
    ));
  };

  useFocusEffect(
    useCallback(() => {
      refreshNotificationDot();
      refreshMessageUnread();
      // Profil (isim/foto vs.) baska ekranda degistirilmis olabilir - focus'ta
      // guncel cache'ten tazele ki ust bar selamlamasi da guncellensin.
      try {
        const cachedProfile = queryClient.getQueryData(
          profileQueryOptions().queryKey,
        );
        if (cachedProfile) setUser((prev) => ({ ...(prev || {}), ...cachedProfile }));
      } catch {
        // ignore
      }
      if (user?.role === "psychologist") {
        fetchStories();
        fetchUpcomingAppointment();
      } else {
        fetchStories();
        fetchUpcomingAppointment();
      }
    }, [
      activeTab,
      dateKey,
      followingStoryUserIds,
      refreshMessageUnread,
      refreshNotificationDot,
      user?.role,
    ]),
  );

  useEffect(() => {
    const incomingId = params?.task_id ? String(params.task_id) : null;
    const incomingFreq = params?.frequency ? String(params.frequency) : null;
    setHomeTab("discover");
    if (incomingFreq) {
      setActiveTab(incomingFreq === "weekly" ? "weekly" : "daily");
    }
    if (incomingId) {
      setHighlightTaskId(incomingId);
      const timer = setTimeout(() => setHighlightTaskId(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [params?.task_id, params?.frequency]);

  const shiftDate = (dir) => {
    const next = new Date(selectedDate);
    if (activeTab === "weekly") {
      next.setDate(next.getDate() + dir * 7);
    } else {
      next.setDate(next.getDate() + dir);
    }
    setSelectedDate(next);
  };

  const toggleTask = async (task) => {
    const todayKey = formatDateKey(new Date());
    if (dateKey !== todayKey) {
      showAlert("Uyarı", "Geçmiş günler için ödev işaretlenemez.");
      return;
    }
    try {
      await apiClient.post(`/tasks/${task.id}/complete`, {
        date: dateKey,
        completed: !task.completed,
      });
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id ? { ...t, completed: !t.completed } : t,
        ),
      );
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Ödev güncellenemedi.");
    }
  };

  const submitOffer = async (complaintId) => {
    const form = offerForms[complaintId] || {};
    if (!form.price) return;
    try {
      const { data } = await apiClient.post(
        `/complaints/${complaintId}/offers`,
        {
          price: Number(form.price),
          message: form.message || null,
        },
      );
      setComplaints((prev) =>
        prev.map((c) =>
          c.id === complaintId
            ? { ...c, offers: [data, ...(c.offers || [])], status: "offered" }
            : c,
        ),
      );
      setOfferForms((prev) => ({
        ...prev,
        [complaintId]: { price: "", message: "" },
      }));
    } catch (err) {
      showAlert(
        "Hata",
        err?.response?.data?.message || "Teklif gönderilemedi.",
      );
    }
  };

  const mediaUrl = (raw) => {
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    const cleaned = raw.replace(/^\/+/, "");
    const baseFront =
      API_CONFIG.FRONT_URL ||
      (API_CONFIG.BASE_URL
        ? API_CONFIG.BASE_URL.replace(/\/api\/?$/, "/")
        : "");
    if (cleaned.startsWith("storage/")) return `${baseFront}${cleaned}`;
    return `${baseFront}storage/${cleaned}`;
  };

  const currentStoryGroup = stories[storyGroupIndex] || null;
  const currentStoryItems = Array.isArray(currentStoryGroup?.items)
    ? currentStoryGroup.items
    : [];
  const currentStoryItem = currentStoryItems[storyItemIndex] || null;
  const ownStoryGroupIndex = useMemo(
    () =>
      stories.findIndex(
        (group) =>
          Number(group?.user?.id) ===
          Number(user?.id || currentUserIdRef.current || 0),
      ),
    [stories, user?.id],
  );
  const ownStoryGroup =
    ownStoryGroupIndex >= 0 ? stories[ownStoryGroupIndex] : null;
  const visibleStoryGroups = useMemo(
    () =>
      sortStoryGroupsBySeenState(
        stories.filter((group, idx) => idx !== ownStoryGroupIndex),
      ),
    [ownStoryGroupIndex, stories],
  );
  const pinnedStoryGroups = useMemo(
    () => visibleStoryGroups.filter((group) => isPinnedStoryGroup(group)),
    [visibleStoryGroups],
  );
  const regularStoryGroups = useMemo(
    () => visibleStoryGroups.filter((group) => !isPinnedStoryGroup(group)),
    [visibleStoryGroups],
  );
  const parsedStoryCaption = useMemo(
    () => parseStoryCaption(currentStoryItem?.caption),
    [currentStoryItem?.caption],
  );
  const currentStoryVisibleCaption = parsedStoryCaption.text;
  const currentStoryOverlayTexts = parsedStoryCaption.overlays;
  const currentStoryIsCloseFriends =
    isCloseFriendsStoryItem(currentStoryItem) ||
    String(parsedStoryCaption?.audience || "").toLowerCase() ===
      "close_friends";
  const currentStoryOwnerId = Number(
    currentStoryGroup?.user?.id || currentStoryItem?.user_id || 0,
  );
  const isOwnCurrentStory =
    currentStoryOwnerId === Number(user?.id || currentUserIdRef.current || 0);
  const currentStoryTimeText = currentStoryItem?.created_at
    ? formatStoryRelativeTime(currentStoryItem.created_at)
    : "";
  const currentStoryLikesCount = Number(currentStoryItem?.likes_count || 0);
  const currentStoryCommentsCount = Number(
    currentStoryItem?.comments_count || 0,
  );

  const markStorySeen = useCallback(async (storyId) => {
    if (!storyId) return;
    const storyKey = String(storyId);
    if (seenStoryIdsRef.current.has(storyKey)) return;
    if (seenStoryInFlightRef.current.has(storyKey)) return;

    setStories((prev) => {
      let changed = false;
      const next = prev.map((group) => {
        if (!Array.isArray(group?.items)) return group;
        const hasStory = group.items.some((item) => item?.id === storyId);
        if (!hasStory) return group;

        const target = group.items.find((item) => item?.id === storyId);
        if (target?.seen) return group;

        changed = true;
        const updatedItems = group.items.map((item) =>
          item?.id === storyId ? { ...item, seen: true } : item,
        );
        const seenAll = updatedItems.every((item) => item?.seen);
        return { ...group, items: updatedItems, seen_all: seenAll };
      });
      return changed ? next : prev;
    });

    seenStoryInFlightRef.current.add(storyKey);
    try {
      await apiClient.post(`/stories/${storyId}/seen`);
      seenStoryIdsRef.current.add(storyKey);
    } catch {
      // ignore
    } finally {
      seenStoryInFlightRef.current.delete(storyKey);
    }
  }, []);

  const closeStoryViewer = useCallback(() => {
    if (storyAdvanceTimerRef.current) {
      clearInterval(storyAdvanceTimerRef.current);
      storyAdvanceTimerRef.current = null;
    }
    storyProgressElapsedRef.current = 0;
    storyProgressStartRef.current = 0;
    storyPausedRef.current = false;
    storyViewerPanActiveRef.current = false;
    storyViewerTranslateY.setValue(0);
    resetStoryZoom();
    setStoryPaused(false);
    setStoryMenuBusy(false);
    setStoryViewerOpen(false);
    setStoryMenuOpen(false);
    setStoryGroupIndex(0);
    setStoryItemIndex(0);
  }, [resetStoryZoom, storyViewerTranslateY]);

  const goToNextStory = useCallback(() => {
    setStoryItemIndex((prevItemIdx) => {
      const group = stories[storyGroupIndex];
      const items = Array.isArray(group?.items) ? group.items : [];
      if (prevItemIdx + 1 < items.length) {
        return prevItemIdx + 1;
      }
      if (storyGroupIndex + 1 < stories.length) {
        setStoryGroupIndex((prevGroupIdx) => prevGroupIdx + 1);
        return 0;
      }
      closeStoryViewer();
      return 0;
    });
  }, [closeStoryViewer, stories, storyGroupIndex]);

  const goToPrevStory = useCallback(() => {
    if (storyItemIndex > 0) {
      setStoryItemIndex((prev) => Math.max(0, prev - 1));
      return;
    }
    if (storyGroupIndex > 0) {
      const prevGroup = stories[storyGroupIndex - 1];
      const prevItems = Array.isArray(prevGroup?.items) ? prevGroup.items : [];
      setStoryGroupIndex((prev) => prev - 1);
      setStoryItemIndex(Math.max(0, prevItems.length - 1));
    }
  }, [stories, storyGroupIndex, storyItemIndex]);

  const openStoryGroup = (groupIndex) => {
    const safeGroupIndex = Math.max(0, Number(groupIndex) || 0);
    const group = stories[safeGroupIndex];
    if (!group || !Array.isArray(group?.items) || !group.items.length) return;

    if (soundRef.current) {
      try { soundRef.current.remove(); } catch {}
      soundRef.current = null;
      setPlayingPostId(null);
      setPlayingPostElapsedSec(0);
      setPlayingPostDurationSec(0);
    }

    const firstUnseenIndex = group.items.findIndex((item) => !item?.seen);
    group.items.slice(0, 4).forEach((item) => {
      const path =
        item?.media_path || item?.path || item?.media_url || item?.url;
      const type = String(item?.media_type || item?.type || "").toLowerCase();
      const url = mediaUrl(path);
      if (url && type !== "video") {
        Image.prefetch(url).catch(() => {});
      }
    });
    seenStoryIdsRef.current.clear();
    seenStoryInFlightRef.current.clear();
    storyProgressElapsedRef.current = 0;
    storyProgressStartRef.current = 0;
    storyPausedRef.current = false;
    resetStoryZoom();
    setStoryPaused(false);
    setStoryGroupIndex(safeGroupIndex);
    setStoryItemIndex(firstUnseenIndex >= 0 ? firstUnseenIndex : 0);
    setStoryViewerOpen(true);
  };

  const openStoryTarget = useCallback(
    (storyId, storyUserId = null) => {
      const targetStoryId = String(storyId || "");
      const targetUserId = storyUserId ? String(storyUserId) : "";
      if (!targetStoryId || !Array.isArray(stories) || stories.length === 0)
        return false;

      let targetGroupIndex = stories.findIndex(
        (group) =>
          Array.isArray(group?.items) &&
          group.items.some((item) => String(item?.id || "") === targetStoryId),
      );

      if (targetGroupIndex < 0 && targetUserId) {
        targetGroupIndex = stories.findIndex(
          (group) => String(group?.user?.id || "") === targetUserId,
        );
      }

      if (targetGroupIndex < 0) return false;

      const group = stories[targetGroupIndex];
      const targetItemIndex = Math.max(
        0,
        Array.isArray(group?.items)
          ? group.items.findIndex(
              (item) => String(item?.id || "") === targetStoryId,
            )
          : -1,
      );

      if (soundRef.current) {
        try { soundRef.current.remove(); } catch {}
        soundRef.current = null;
        setPlayingPostId(null);
        setPlayingPostElapsedSec(0);
        setPlayingPostDurationSec(0);
      }

      seenStoryIdsRef.current.clear();
      seenStoryInFlightRef.current.clear();
      storyProgressElapsedRef.current = 0;
      storyProgressStartRef.current = 0;
      storyPausedRef.current = false;
      resetStoryZoom();
      setStoryPaused(false);
      setStoryGroupIndex(targetGroupIndex);
      setStoryItemIndex(targetItemIndex);
      setStoryViewerOpen(true);
      return true;
    },
    [resetStoryZoom, stories],
  );

  useEffect(() => {
    const incomingStoryId = params?.story_id ? String(params.story_id) : "";
    const incomingStoryUserId = params?.story_user_id
      ? String(params.story_user_id)
      : "";
    if (!incomingStoryId || !stories.length) return;

    const requestKey = `${incomingStoryId}:${incomingStoryUserId}`;
    if (handledNotificationStoryKeyRef.current === requestKey) return;

    const opened = openStoryTarget(incomingStoryId, incomingStoryUserId);
    if (!opened) return;

    handledNotificationStoryKeyRef.current = requestKey;
    requestAnimationFrame(() => {
      router.replace("/home");
    });
  }, [
    openStoryTarget,
    params?.story_id,
    params?.story_user_id,
    stories.length,
  ]);

  const openStoryComposer = useCallback(() => {
    router.push("/post/story-camera");
  }, []);

  const openOwnStoryActions = () => {
    if (!ownStoryGroup) {
      openStoryComposer();
      return;
    }

    setOwnStoryActionVisible(true);
  };

  const pauseStory = useCallback(() => {
    if (storyPausedRef.current) return;
    if (storyProgressStartRef.current > 0) {
      storyProgressElapsedRef.current +=
        Date.now() - storyProgressStartRef.current;
      storyProgressStartRef.current = 0;
    }
    storyPausedRef.current = true;
    setStoryPaused(true);
  }, []);

  const resumeStory = useCallback(() => {
    if (!storyPausedRef.current) return;
    storyProgressStartRef.current = Date.now();
    storyPausedRef.current = false;
    setStoryPaused(false);
  }, []);

  useEffect(() => {
    const pending = [];

    posts.forEach((post) => {
      const mediaList = Array.isArray(post?.media) ? post.media : [];
      const firstMedia = mediaList[0];
      if (!firstMedia) return;

      const key = String(firstMedia?.id || firstMedia?.path || "");
      if (!key || mediaAspectRequestedRef.current[key]) return;

      const url = mediaUrl(firstMedia?.path);
      if (!url) return;
      mediaAspectRequestedRef.current[key] = true;
      pending.push({ key, url });
    });

    if (!pending.length) return;

    pending.forEach(({ key, url }) => {
      Image.getSize(
        url,
        (width, height) => {
          if (!width || !height) return;
          const aspect = height / width;
          setMediaAspectByKey((prev) => {
            if (prev[key]) return prev;
            return { ...prev, [key]: aspect };
          });
        },
        () => {},
      );
    });
  }, [posts]);

  useEffect(() => {
    if (!storyViewerOpen || !currentStoryItem?.id) return;

    markStorySeen(currentStoryItem.id);

    if (storyAdvanceTimerRef.current) {
      clearInterval(storyAdvanceTimerRef.current);
      storyAdvanceTimerRef.current = null;
    }

    const durationMs =
      currentStoryItem?.media_type === "video"
        ? STORY_VIDEO_DURATION_MS
        : STORY_IMAGE_DURATION_MS;
    setStoryPaused(false);
    storyPausedRef.current = false;
    storyProgressElapsedRef.current = 0;
    storyProgressStartRef.current = Date.now();

    storyAdvanceTimerRef.current = setInterval(() => {
      if (storyPausedRef.current) return;
      const elapsed =
        storyProgressElapsedRef.current +
        (Date.now() - storyProgressStartRef.current);
      const nextProgress = Math.min(elapsed / durationMs, 1);
      if (nextProgress >= 1) {
        goToNextStory();
      }
    }, 80);

    return () => {
      if (storyAdvanceTimerRef.current) {
        clearInterval(storyAdvanceTimerRef.current);
        storyAdvanceTimerRef.current = null;
      }
    };
  }, [
    currentStoryItem?.id,
    currentStoryItem?.media_type,
    goToNextStory,
    markStorySeen,
    storyViewerOpen,
  ]);

  const getBookCoverHeight = (media) => {
    const inlineWidth = Number(media?.width || 0);
    const inlineHeight = Number(media?.height || 0);
    const inlineAspect =
      inlineWidth > 0 && inlineHeight > 0 ? inlineHeight / inlineWidth : null;
    const key = String(media?.id || media?.path || "");
    const cachedAspect = key ? mediaAspectByKey[key] : null;
    const rawAspect = inlineAspect || cachedAspect || BOOK_COVER_DEFAULT_ASPECT;
    const clampedAspect = Math.max(
      BOOK_COVER_MIN_ASPECT,
      Math.min(BOOK_COVER_MAX_ASPECT, rawAspect),
    );
    return Math.round(POST_IMAGE_WIDTH * clampedAspect);
  };

  const stopPlayingPostAudio = useCallback(async () => {
    if (!soundRef.current) return;
    try {
      soundRef.current.remove();
    } catch {
      // ignore unload errors
    } finally {
      soundRef.current = null;
      setPlayingPostId(null);
      setPlayingPostElapsedSec(0);
      setPlayingPostDurationSec(0);
      setAudioSeekPreview({ postId: null, elapsedSec: 0 });
    }
  }, []);

  // Sesli gonderi calarken baska ekrana gidince (expo-router push ile /post/detail,
  // /profile vb.) veya baska sekmeye gecince ses arka planda calmaya devam
  // ediyordu. Asagidaki iki efekt bunu durduruyor.
  const routerPathname = usePathname();
  useEffect(() => {
    if (routerPathname && routerPathname !== "/" && soundRef.current) {
      stopPlayingPostAudio();
    }
  }, [routerPathname, stopPlayingPostAudio]);

  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    const unsub = navigation.addListener("blur", () => {
      if (soundRef.current) stopPlayingPostAudio();
    });
    return unsub;
  }, [navigation, stopPlayingPostAudio]);

  const maybeStopHiddenPostAudio = useCallback(
    async (scrollY, viewportHeight) => {
      const currentPostId = Number(playingPostId || 0);
      if (!currentPostId || viewportHeight <= 0) return;
      const layout = audioPostLayoutsRef.current[currentPostId];
      if (!layout) return;
      const top = Number(layout.y || 0);
      const height = Number(layout.height || 0);
      const bottom = top + height;
      const viewportTop = Math.max(0, Number(scrollY || 0));
      const viewportBottom = viewportTop + Number(viewportHeight || 0);
      const isVisible = bottom > viewportTop + 24 && top < viewportBottom - 24;
      if (!isVisible) {
        await stopPlayingPostAudio();
      }
    },
    [playingPostId, stopPlayingPostAudio],
  );

  const togglePostSound = async (post) => {
    const postId = post?.id;
    const rawUrl = resolvePostAudioUrl(post);
    const musicUrl = rawUrl ? encodeURI(rawUrl) : null;
    if (!postId || !musicUrl) return;

    try {
      if (playingPostId === postId && soundRef.current) {
        await stopPlayingPostAudio();
        return;
      }

      if (soundRef.current) {
        await stopPlayingPostAudio();
      }

      const player = createAudioPlayer({ uri: musicUrl });
      player.loop = false;
      player.volume = 1;
      player.muted = false;

      const fallbackDuration = resolvePostAudioDurationSec(post);
      setPlayingPostElapsedSec(0);
      setPlayingPostDurationSec(fallbackDuration);

      onPlaybackStatus(player, (playbackStatus) => {
        if (!playbackStatus?.isLoaded) return;
        const nextElapsed = Math.floor(playbackStatus.currentTime || 0);
        const nextDuration = Math.floor(playbackStatus.duration || 0);
        setPlayingPostElapsedSec(nextElapsed);
        if (nextDuration > 0) setPlayingPostDurationSec(nextDuration);
        if (playbackStatus.didJustFinish) {
          setPlayingPostId(null);
          setPlayingPostElapsedSec(0);
          setPlayingPostDurationSec(0);
          setAudioSeekPreview({ postId: null, elapsedSec: 0 });
          if (soundRef.current === player) {
            try { player.remove(); } catch {}
            soundRef.current = null;
          }
        }
      });
      soundRef.current = player;
      player.play();
      setPlayingPostId(postId);
    } catch (err) {
      const rawMsg = err?.message || err?.toString?.() || "";
      const msg = String(rawMsg).toLowerCase().includes("audiofocusnotacquired")
        ? appStateRef.current === "active"
          ? "Ses odağı alınamadı. Tekrar dener misin?"
          : "Uygulama arka plandayken ses açılamaz."
        : rawMsg || "Müzik çalınamadı.";
      showAlert("Hata", msg);
      setPlayingPostId(null);
      setPlayingPostElapsedSec(0);
      setPlayingPostDurationSec(0);
      setAudioSeekPreview({ postId: null, elapsedSec: 0 });
    }
  };

  const seekPostAudio = useCallback(
    async (post, ratio) => {
      if (!soundRef.current || playingPostId !== post?.id) return;
      const total = Math.max(
        resolvePostAudioDurationSec(post),
        playingPostDurationSec,
      );
      if (total <= 0) return;
      const nextElapsed = Math.max(
        0,
        Math.min(total, Math.round(total * ratio)),
      );
      setPlayingPostElapsedSec(nextElapsed);
      setAudioSeekPreview({ postId: post?.id, elapsedSec: nextElapsed });
      try {
        soundRef.current.pause();
        await soundRef.current.seekTo(nextElapsed);
        soundRef.current.play();
      } catch {
        // ignore seek errors
      } finally {
        setAudioSeekPreview((prev) =>
          prev.postId === post?.id ? { postId: null, elapsedSec: 0 } : prev,
        );
      }
    },
    [playingPostDurationSec, playingPostId],
  );

  const updateThoughtTruncatedState = useCallback(
    (postIdKey, lineCount, limit) => {
      setTruncatedThoughtPosts((prev) => {
        if (lineCount > limit) {
          if (prev[postIdKey]) return prev;
          return { ...prev, [postIdKey]: true };
        }
        return prev;
      });
    },
    [],
  );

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
    const direct = directCandidates.find((x) => !!x);
    if (direct) return mediaUrl(String(direct));

    const mediaList = Array.isArray(post?.media) ? post.media : [];
    const byMedia = mediaList.find((m) => {
      const type = String(
        m?.type || m?.mime_type || m?.content_type || "",
      ).toLowerCase();
      const path = String(m?.path || m?.url || "").toLowerCase();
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
    if (byMedia?.path || byMedia?.url)
      return mediaUrl(byMedia.path || byMedia.url);
    return null;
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
    const mediaAudio = mediaList.find((m) => {
      const type = String(
        m?.type || m?.mime_type || m?.content_type || "",
      ).toLowerCase();
      const path = String(m?.path || m?.url || "").toLowerCase();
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
      Number(mediaAudio?.durationMillis || 0) > 0
        ? Number(mediaAudio?.durationMillis) / 1000
        : 0,
      Number(mediaAudio?.duration_ms || 0) > 0
        ? Number(mediaAudio?.duration_ms) / 1000
        : 0,
    ];
    const found = candidates.find((v) => parseDurationValue(v) > 0);
    const seconds = parseDurationValue(found);
    return seconds > 1 ? seconds : 0;
  };

  const openUserProfile = useCallback(
    (profileUser) => {
      const profileId = profileUser?.id;
      if (!profileId) return;

      const activeUserId = Number(user?.id || currentUserIdRef.current || 0);
      if (activeUserId > 0 && Number(profileId) === activeUserId) {
        navigation.navigate("Profile");
        return;
      }

      router.push({
        pathname: "/appointment/detail",
        params: {
          id: String(profileId),
          role: String(profileUser?.role || "user"),
          name: String(profileUser?.name || ""),
          profile_image: String(
            profileUser?.profile_image || profileUser?.profile_photo || "",
          ),
          avatar_url: String(profileUser?.avatar_url || ""),
        },
      });
    },
    [navigation, user?.id],
  );

  const openCurrentStoryProfile = useCallback(() => {
    const profileUser = currentStoryGroup?.user;
    if (!profileUser?.id) return;
    closeStoryViewer();
    requestAnimationFrame(() => {
      openUserProfile(profileUser);
    });
  }, [closeStoryViewer, currentStoryGroup, openUserProfile]);

  const toggleLikePost = async (postId) => {
    const targetPost = posts.find((p) => p.id === postId);
    const nextLiked = !Boolean(targetPost?.liked_by_me);
    const nextLikesCount = Math.max(
      0,
      Number(targetPost?.likes_count || 0) + (nextLiked ? 1 : -1),
    );

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, liked_by_me: nextLiked, likes_count: nextLikesCount }
          : p,
      ),
    );

    if (activePost?.id === postId) {
      setActivePost((prev) =>
        prev
          ? { ...prev, liked_by_me: nextLiked, likes_count: nextLikesCount }
          : prev,
      );
    }

    if (nextLiked) {
      animatePostLike(postId);
    }

    try {
      const { data } = await apiClient.post(`/posts/${postId}/like`);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, liked_by_me: data.liked, likes_count: data.likes_count }
            : p,
        ),
      );
      if (activePost?.id === postId) {
        setActivePost((prev) =>
          prev
            ? {
                ...prev,
                liked_by_me: data.liked,
                likes_count: data.likes_count,
              }
            : prev,
        );
      }
    } catch {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                liked_by_me: Boolean(targetPost?.liked_by_me),
                likes_count: Number(targetPost?.likes_count || 0),
              }
            : p,
        ),
      );
      if (activePost?.id === postId) {
        setActivePost((prev) =>
          prev
            ? {
                ...prev,
                liked_by_me: Boolean(targetPost?.liked_by_me),
                likes_count: Number(targetPost?.likes_count || 0),
              }
            : prev,
        );
      }
    }
  };

  const toggleSavePost = async (postId) => {
    if (!postId) return;
    const targetPost = posts.find((p) => p.id === postId);
    const nextSaved = !Boolean(targetPost?.saved_by_me);
    const nextSavesCount = Math.max(
      0,
      Number(targetPost?.saves_count || 0) + (nextSaved ? 1 : -1),
    );

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, saved_by_me: nextSaved, saves_count: nextSavesCount }
          : p,
      ),
    );
    if (activePost?.id === postId) {
      setActivePost((prev) =>
        prev
          ? { ...prev, saved_by_me: nextSaved, saves_count: nextSavesCount }
          : prev,
      );
    }

    try {
      const { data } = await apiClient.post(`/posts/${postId}/save`);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, saved_by_me: !!data?.saved } : p,
        ),
      );
      if (activePost?.id === postId) {
        setActivePost((prev) =>
          prev
            ? {
                ...prev,
                saved_by_me: !!data?.saved,
                saves_count:
                  typeof data?.saves_count === "number"
                    ? data.saves_count
                    : prev.saves_count,
              }
            : prev,
        );
      }
      if (typeof data?.saves_count === "number") {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId ? { ...p, saves_count: data.saves_count } : p,
          ),
        );
      }
    } catch {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                saved_by_me: Boolean(targetPost?.saved_by_me),
                saves_count: Number(targetPost?.saves_count || 0),
              }
            : p,
        ),
      );
      if (activePost?.id === postId) {
        setActivePost((prev) =>
          prev
            ? {
                ...prev,
                saved_by_me: Boolean(targetPost?.saved_by_me),
                saves_count: Number(targetPost?.saves_count || 0),
              }
            : prev,
        );
      }
    }
  };

  const openComments = async (post) => {
    setActivePost(post);
    setCommentsOpen(true);
    queryClient
      .prefetchQuery(postCommentsQueryOptions(post?.id))
      .catch(() => {});
  };

  const fetchStoryComments = useCallback(
    async (storyId) => {
      setStoryCommentsLoading(true);
      try {
        const { data } = await apiClient.get(`/stories/${storyId}/comments`);
        setStoryComments(Array.isArray(data) ? data : []);
      } catch {
        setStoryComments([]);
        showAlert("Hata", "Story yorumları alınamadı.");
      } finally {
        setStoryCommentsLoading(false);
      }
    },
    [showAlert],
  );

  const fetchStoryViewers = useCallback(
    async (storyId) => {
      setStoryViewersLoading(true);
      try {
        const { data } = await apiClient.get(`/stories/${storyId}/viewers`);
        const items = Array.isArray(data?.data) ? data.data : [];
        setStoryViewers(items);
      } catch {
        setStoryViewers([]);
        showAlert("Hata", "Story görüntüleyenleri alınamadı.");
      } finally {
        setStoryViewersLoading(false);
      }
    },
    [showAlert],
  );

  const openStoryInsights = useCallback(
    async (initialTab = "viewers") => {
      if (!currentStoryItem?.id) return;
      pauseStory();
      setStoryViewersOpen(true);
      setStoryInsightsTab(isOwnCurrentStory ? initialTab : "comments");
      if (isOwnCurrentStory && initialTab === "viewers") {
        await Promise.all([
          fetchStoryViewers(currentStoryItem.id),
          fetchStoryComments(currentStoryItem.id),
        ]);
      } else {
        await fetchStoryComments(currentStoryItem.id);
        if (isOwnCurrentStory) {
          fetchStoryViewers(currentStoryItem.id).catch(() => {});
        }
      }
    },
    [
      currentStoryItem?.id,
      fetchStoryComments,
      fetchStoryViewers,
      isOwnCurrentStory,
      pauseStory,
    ],
  );

  const toggleLikeStory = async () => {
    if (!currentStoryItem?.id || isOwnCurrentStory || storyLikeBusy) return;
    const storyId = currentStoryItem.id;
    const nextLiked = !Boolean(currentStoryItem?.liked_by_me);
    const nextLikesCount = Math.max(
      0,
      Number(currentStoryItem?.likes_count || 0) + (nextLiked ? 1 : -1),
    );

    setStoryLikeBusy(true);
    setStories((prev) =>
      prev.map((group, gIdx) =>
        gIdx !== storyGroupIndex
          ? group
          : {
              ...group,
              items: group.items.map((item, iIdx) =>
                iIdx !== storyItemIndex
                  ? item
                  : {
                      ...item,
                      liked_by_me: nextLiked,
                      likes_count: nextLikesCount,
                    },
              ),
            },
      ),
    );

    try {
      const { data } = await apiClient.post(`/stories/${storyId}/like`);
      setStories((prev) =>
        prev.map((group, gIdx) =>
          gIdx !== storyGroupIndex
            ? group
            : {
                ...group,
                items: group.items.map((item, iIdx) =>
                  iIdx !== storyItemIndex
                    ? item
                    : {
                        ...item,
                        liked_by_me: !!data?.liked,
                        likes_count: Number(data?.likes_count || 0),
                      },
                ),
              },
        ),
      );
    } catch {
      setStories((prev) =>
        prev.map((group, gIdx) =>
          gIdx !== storyGroupIndex
            ? group
            : {
                ...group,
                items: group.items.map((item, iIdx) =>
                  iIdx !== storyItemIndex
                    ? item
                    : {
                        ...item,
                        liked_by_me: Boolean(currentStoryItem?.liked_by_me),
                        likes_count: Number(currentStoryItem?.likes_count || 0),
                      },
                ),
              },
        ),
      );
      showAlert("Hata", "Story beğenilemedi.");
    } finally {
      setStoryLikeBusy(false);
    }
  };

  const sendStoryComment = async () => {
    const body = storyCommentText.trim();
    if (!body || !currentStoryItem?.id) return;

    try {
      const { data } = await apiClient.post(
        `/stories/${currentStoryItem.id}/comments`,
        { body },
      );
      setStoryComments((prev) => [...prev, data]);
      setStoryCommentText("");
      setStories((prev) =>
        prev.map((group, gIdx) =>
          gIdx !== storyGroupIndex
            ? group
            : {
                ...group,
                items: group.items.map((item, iIdx) =>
                  iIdx !== storyItemIndex
                    ? item
                    : {
                        ...item,
                        comments_count: (Number(item?.comments_count) || 0) + 1,
                      },
                ),
              },
        ),
      );
    } catch {
      showAlert("Hata", "Story yorumu gönderilemedi.");
    }
  };

  const handlePostCommentCountChange = useCallback((postId, delta = 1) => {
    if (!postId || !delta) return;
    setPosts((prev) =>
      prev.map((item) =>
        item.id === postId
          ? {
              ...item,
              comments_count: Math.max(
                0,
                Number(item?.comments_count || 0) + delta,
              ),
            }
          : item,
      ),
    );
    setActivePost((prev) =>
      prev && prev.id === postId
        ? {
            ...prev,
            comments_count: Math.max(
              0,
              Number(prev?.comments_count || 0) + delta,
            ),
          }
        : prev,
    );
  }, []);

  const submitReport = async () => {
    const reason = reportText.trim();
    if (!reason || (!reportPost && !reportStory)) return;
    try {
      if (reportStory?.id) {
        await apiClient.post(`/stories/${reportStory.id}/report`, { reason });
      } else if (reportPost?.id) {
        await apiClient.post(`/posts/${reportPost.id}/report`, { reason });
      } else {
        return;
      }
      setReportOpen(false);
      setReportPost(null);
      setReportStory(null);
      setReportText("");
      showAlert("Teşekkürler", "Şikayetiniz alındı.");
    } catch {
      showAlert("Hata", "Şikayet gönderilemedi.");
    }
  };

  const openStoryReport = (story) => {
    if (!story?.id) return;
    closeStoryMenu();
    setReportPost(null);
    setReportStory(story);
    setReportOpen(true);
  };

  const deleteCurrentStory = async () => {
    if (!currentStoryItem?.id) return;
    setStoryMenuBusy(true);
    try {
      await apiClient.delete(`/stories/${currentStoryItem.id}`);
      setStories((prev) => {
        const nextGroups = prev
          .map((group) => {
            if (!Array.isArray(group?.items)) return group;
            if (Number(group?.user?.id || 0) !== currentStoryOwnerId)
              return group;
            const nextItems = group.items.filter(
              (item) => item?.id !== currentStoryItem.id,
            );
            if (!nextItems.length) return null;
            return {
              ...group,
              items: nextItems,
              seen_all: nextItems.every((item) => item?.seen),
            };
          })
          .filter(Boolean);
        return nextGroups;
      });
      setStoryMenuOpen(false);
      if (currentStoryItems.length <= 1) {
        closeStoryViewer();
      } else if (storyItemIndex >= currentStoryItems.length - 1) {
        setStoryItemIndex((prev) => Math.max(0, prev - 1));
      }
      showAlert("Tamam", "Story silindi.");
    } catch {
      showAlert("Hata", "Story silinemedi.");
    } finally {
      setStoryMenuBusy(false);
    }
  };

  const openPostMenu = (post) => {
    if (!post) return;
    setPostMenuPost(post);
    setPostMenuOpen(true);
  };

  const openReportForPost = (post) => {
    setPostMenuOpen(false);
    setPostMenuPost(null);
    setReportPost(post);
    setReportOpen(true);
  };

  const updatePostSettings = async (post, payload) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      const { data } = await apiClient.patch(
        `/posts/${post.id}/settings`,
        payload,
      );
      updatePostLocally(post.id, () => ({
        hide_likes: !!data?.hide_likes,
        comments_closed: !!data?.comments_closed,
      }));
      setPostMenuOpen(false);
      setPostMenuPost(null);
    } catch {
      showAlert("Hata", "Gönderi ayarı güncellenemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  };

  const archivePost = async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.post(`/posts/${post.id}/archive`);
      await saveArchivedPost(post);
      removePostLocally(post.id);
      setPostMenuOpen(false);
      setPostMenuPost(null);
      showAlert("Tamam", "Gönderi arşive alındı.");
    } catch {
      showAlert("Hata", "Gönderi arşive alınamadı.");
    } finally {
      setPostMenuBusy(false);
    }
  };

  const deletePost = async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.delete(`/posts/${post.id}`);
      removePostLocally(post.id);
      setPostMenuOpen(false);
      setPostMenuPost(null);
      showAlert("Tamam", "Gönderi silindi.");
    } catch {
      showAlert("Hata", "Gönderi silinemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  };

  const confirmDeletePost = (post) => {
    Alert.alert("Gönderi Silinsin Mi?", "Bu işlem geri alınamaz.", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: () => {
          deletePost(post);
        },
      },
    ]);
  };

  const hidePostFromFeed = async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.post(`/posts/${post.id}/hide`);
      removePostLocally(post.id);
      if (activePost && Number(activePost?.id || 0) === Number(post.id || 0)) {
        setCommentsOpen(false);
        setActivePost(null);
      }
      setPostMenuOpen(false);
      setPostMenuPost(null);
      showAlert("Tamam", "Gönderi gizlendi.");
    } catch {
      showAlert("Hata", "Gönderi gizlenemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  };

  const renderPost = (post) => {
    const mediaList = Array.isArray(post?.media) ? post.media : [];
    const firstMedia = mediaList[0];
    const postAudioUrl = resolvePostAudioUrl(post);
    const hasPostAudio = Boolean(postAudioUrl);
    const postAudioDuration = resolvePostAudioDurationSec(post);
    const isPostPlaying = playingPostId === post.id;
    const postAudioTotal = isPostPlaying
      ? Math.max(postAudioDuration, playingPostDurationSec)
      : postAudioDuration;
    const postAudioElapsed =
      audioSeekPreview.postId === post.id
        ? audioSeekPreview.elapsedSec
        : isPostPlaying
          ? Math.min(postAudioTotal, playingPostElapsedSec)
          : 0;
    const postAudioProgress =
      postAudioTotal > 0 ? postAudioElapsed / postAudioTotal : 0;
    const audioTitle = resolvePostAudioTitle(post);
    const displayCaption = resolveDisplayCaption(
      post,
      hasPostAudio,
      audioTitle,
    );
    const parsedTextPostCaption = parseTextPostCaption(post?.caption);
    const textPostLayoutAppearance = parsedTextPostCaption?.layout
      ? buildTextPostLayoutAppearance(parsedTextPostCaption.layout)
      : null;
    const trailingHashtagInfo = extractTrailingHashtagInfo(
      displayCaption || post?.caption || "",
    );
    const hashtags = trailingHashtagInfo.tags;
    const cleanDisplayCaption = trailingHashtagInfo.body;
    const resolvedPostType = resolvePostContentType(post);
    const specialPostType =
      resolvedPostType === "poem" || resolvedPostType === "book"
        ? resolvedPostType
        : null;
    const specialPostParts = extractSpecialPostParts(post, cleanDisplayCaption);
    const specialBookCoverUrl =
      specialPostType === "book" && firstMedia
        ? mediaUrl(firstMedia?.path || firstMedia?.url)
        : null;
    const hasSpecialBookCover = Boolean(specialBookCoverUrl);
    const poemTextAlign = textPostLayoutAppearance?.layout?.align || "left";
    const poemAlignSelf =
      poemTextAlign === "right"
        ? "flex-end"
        : poemTextAlign === "center"
          ? "center"
          : "flex-start";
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
    const bookBg = specialBg;
    const bookInk = resolveInk("#EFE6D8", "#3D3226");
    const bookMeta = parseBookMeta(textPostLayoutAppearance?.layout);
    const primaryTextBody = String(
      specialPostParts?.body ||
        (resolvedPostType === "thought"
          ? formatQuotedThoughtText(
              cleanDisplayCaption,
              resolvedPostType,
            ).replace(/^“|”$/g, "")
          : formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType)) ||
        "",
    );
    const collapsedLineLimit = resolvedPostType === "thought" ? 4 : 5;
    const forceShowReadMore =
      primaryTextBody.split(/\r?\n/).filter((line) => line.trim().length > 0)
        .length > collapsedLineLimit || primaryTextBody.length > 220;
    const postIdKey = String(post?.id || "");
    const isExpandedThought = !!expandedThoughtPosts[postIdKey];
    const isTruncatedThought = !!truncatedThoughtPosts[postIdKey];
    const poemForceShowReadMore =
      specialPostType === "poem" &&
      (primaryTextBody.length > 120 ||
        primaryTextBody.split(/\r?\n/).filter((line) => line.trim().length > 0)
          .length > 4);
    const shouldShowReadMore =
      specialPostType === "poem"
        ? poemForceShowReadMore || isTruncatedThought || forceShowReadMore
        : isTruncatedThought || forceShowReadMore;
    const postVideoUrl = post?.video_path ? mediaUrl(String(post.video_path)) : null;
    const isTextOnlyPost = (mediaList.length === 0 && !postVideoUrl) || hasSpecialBookCover;
    const specialBookCoverHeight = hasSpecialBookCover
      ? getBookCoverHeight(firstMedia)
      : 0;
    const commentsClosed =
      post?.comments_closed === true ||
      post?.comments_closed === 1 ||
      post?.comments_closed === "1";
    const name = post?.user?.name || "Kullanıcı";
    const postUserId = post?.user?.id || post?.user_id || null;
    const isOwnPost =
      Number(postUserId || 0) ===
      Number(user?.id || currentUserIdRef.current || 0);
    const likesHidden = !!post?.hide_likes && !isOwnPost;
    const postUserAvatar = mediaUrl(
      post?.user?.profile_image || post?.user?.avatar_url,
    );
    const usernameRaw =
      resolveUsernameValue(post?.user) ||
      resolveUsernameValue(post) ||
      (isOwnPost ? resolveUsernameValue(user) : "");
    const usernameLabel = usernameRaw ? `@${usernameRaw}` : null;
    const relativeTime = formatPostRelativeTime(
      post?.created_at || post?.updated_at,
    );
    const contentTypeLabel =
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
    const mediaUrls = mediaList
      .map((item) => mediaUrl(item?.path || item?.url))
      .filter(Boolean);
    const mediaPreviewItems = mediaList.slice(0, 4);
    const currentMediaIndex = Math.min(
      Number(postMediaIndexById[postIdKey] || 0),
      Math.max(mediaList.length - 1, 0),
    );
    const mediaPageCount =
      mediaList.length >= 3
        ? Math.max(1, mediaList.length - 2)
        : mediaList.length;
    const activeMediaPageIndex = Math.min(
      currentMediaIndex,
      Math.max(mediaPageCount - 1, 0),
    );
    const { scale: likeScaleAnim, burst: likeBurstAnim } =
      ensurePostLikeAnimValues(post.id);
    const openPostUserProfile = () => {
      if (!postUserId) return;
      openUserProfile(post?.user || { id: postUserId });
    };
    const openPostAvatarActions = () => {
      if (!postUserId) return;
      setAvatarQuickActionsProfile({
        id: postUserId,
        name,
        username: usernameRaw,
        profile_image: String(post?.user?.profile_image || ""),
        avatar_url: String(post?.user?.avatar_url || ""),
        follow_status: String(post?.user?.follow_status || "none"),
      });
    };
    const openLikers = () => {
      setLikesPostId(post?.id ? String(post.id) : null);
      setLikesOpen(true);
    };
    const openHashtag = (hashtag) => {
      const normalized = String(hashtag || "")
        .trim()
        .replace(/^#+/, "");
      if (!normalized) return;
      router.push({
        pathname: "/discover",
        params: { hashtag: normalized },
      });
    };
    return (
      <View key={`post-${post.id}`} style={styles.postCard}>
        <RepostBanner post={post} />
        <View style={styles.postHeader}>
          <View style={styles.postUserRow}>
            <TouchableOpacity
              style={styles.postAvatar}
              onPress={openPostUserProfile}
              onLongPress={openPostAvatarActions}
              delayLongPress={220}
              disabled={!postUserId}
            >
              <AvatarFallback
                uri={postUserAvatar}
                label={name}
                style={styles.postAvatarImg}
                textStyle={styles.postAvatarText}
              />
            </TouchableOpacity>
            <View style={styles.postMetaWrap}>
              <TouchableOpacity
                style={styles.postNameRow}
                onPress={openPostUserProfile}
                disabled={!postUserId}
              >
                <Text
                  style={styles.postName}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {name}
                </Text>
              </TouchableOpacity>
              <View style={styles.postMetaLine}>
                {usernameLabel ? (
                  <Text style={styles.postUsername} numberOfLines={1}>
                    {usernameLabel}
                  </Text>
                ) : null}
                <Text style={styles.postMetaDot}>·</Text>
                <View style={styles.postTypeWrap}>
                  {hasPostAudio ? (
                    <Ionicons
                      name="headset-outline"
                      size={12}
                      color={PRIMARY}
                    />
                  ) : null}
                  <Text style={styles.postTypeText}>{contentTypeLabel}</Text>
                </View>
                {relativeTime ? (
                  <>
                    <Text style={styles.postMetaDot}>·</Text>
                    <Text style={styles.postTimeText}>{relativeTime} önce</Text>
                  </>
                ) : null}
              </View>
            </View>
          </View>
          <TouchableOpacity onPress={() => openPostMenu(post)}>
            <Ionicons name="ellipsis-horizontal" size={18} color="#94a3b8" />
          </TouchableOpacity>
        </View>
        {!isTextOnlyPost && cleanDisplayCaption ? (
          <HashtagText
            text={formatQuotedThoughtText(
              cleanDisplayCaption,
              resolvedPostType,
            )}
            style={[styles.postText, styles.postMediaTopCaption]}
            hashtagStyle={styles.postHashtagInline}
            onHashtagPress={openHashtag}
          />
        ) : null}
        {postVideoUrl ? (
          <PostVideo uri={postVideoUrl} durationSeconds={post?.video_duration_seconds} />
        ) : null}
        {mediaList.length && !hasSpecialBookCover ? (
          <View style={styles.postMediaGrid}>
            {mediaList.length === 1 ? (
              <TouchableOpacity
                activeOpacity={0.96}
                onPress={() => openImageViewer(mediaUrls, 0)}
                style={styles.postMediaSingleCard}
              >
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
                      key={String(m?.id || `${postIdKey}-media-${index}`)}
                      activeOpacity={0.96}
                      onPress={() => openImageViewer(mediaUrls, index)}
                      style={styles.postMediaFourInlineCard}
                    >
                      <Image
                        source={{ uri: url }}
                        style={styles.postMediaGridImage}
                        resizeMode="cover"
                      />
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
                  const offsetX = Number(
                    event?.nativeEvent?.contentOffset?.x || 0,
                  );
                  const nextIndex = Math.round(
                    offsetX / (POST_MEDIA_THUMB_WIDTH + 2),
                  );
                  setPostMediaIndexById((prev) =>
                    prev[postIdKey] === nextIndex
                      ? prev
                      : { ...prev, [postIdKey]: nextIndex },
                  );
                }}
              >
                {mediaList.map((m, index) => {
                  const url = mediaUrl(m?.path || m?.url);
                  return (
                    <TouchableOpacity
                      key={String(m?.id || `${postIdKey}-media-${index}`)}
                      activeOpacity={0.96}
                      onPress={() => openImageViewer(mediaUrls, index)}
                      style={styles.postMediaSliderCard}
                    >
                      <Image
                        source={{ uri: url }}
                        style={styles.postMediaGridImage}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
            {mediaList.length >= 3 ? (
              <View style={styles.postMediaDotsRow}>
                {Array.from({ length: mediaPageCount }).map((_, index) => (
                  <View
                    key={`media-dot-${postIdKey}-${index}`}
                    style={[
                      styles.postMediaDot,
                      index === activeMediaPageIndex &&
                        styles.postMediaDotActive,
                    ]}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
        {hasPostAudio ? (
          <View
            style={styles.postAudioCard}
            onLayout={(event) => {
              const layout = event?.nativeEvent?.layout;
              if (!post?.id || !layout) return;
              audioPostLayoutsRef.current[Number(post.id)] = {
                y: Number(layout.y || 0),
                height: Number(layout.height || 0),
              };
            }}
          >
            <View style={styles.postAudioBottom}>
              <TouchableOpacity
                style={styles.postAudioPlayBtn}
                onPress={() => togglePostSound(post)}
              >
                <Ionicons
                  name={isPostPlaying ? "pause" : "play"}
                  size={26}
                  color="#fff"
                  style={{ marginLeft: isPostPlaying ? 0 : 2 }}
                />
              </TouchableOpacity>
              <AudioSeekWave
                playing={isPostPlaying}
                progress={postAudioProgress}
                onSeekStart={() => {
                  if (playingPostId === post.id) {
                    setAudioSeekPreview({
                      postId: post.id,
                      elapsedSec: postAudioElapsed,
                    });
                  }
                }}
                onSeekPreview={(ratio) => {
                  if (playingPostId !== post.id) return;
                  setAudioSeekPreview({
                    postId: post.id,
                    elapsedSec: Math.round(postAudioTotal * ratio),
                  });
                }}
                onSeekCommit={(ratio) => {
                  seekPostAudio(post, ratio);
                }}
                onSeekEnd={() => {
                  if (playingPostId !== post.id) {
                    setAudioSeekPreview({ postId: null, elapsedSec: 0 });
                  }
                }}
              />
              <Text style={styles.postAudioElapsed}>
                {`${formatAudioClock(postAudioElapsed)} / ${formatAudioClock(postAudioTotal)}`}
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
                {!hasSpecialBookCover &&
                specialPostType !== "poem" &&
                specialPostType !== "book" ? (
                  <View style={styles.specialPostMetaRow}>
                    <View style={styles.specialPostBadge}>
                      <Text
                        style={styles.specialPostBadgeText}
                        numberOfLines={1}
                      >
                        {specialPostParts.source || name}
                      </Text>
                    </View>
                  </View>
                ) : null}
                {specialPostType === "book" && specialBookCoverUrl ? (
                  <View style={styles.bookNoteCard}>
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
                      {specialPostParts.source || name ? (
                        <Text style={styles.bookNoteAuthor} numberOfLines={1}>
                          {specialPostParts.source || name}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ) : null}
                {specialPostType !== "book" && specialBookCoverUrl ? (
                  <View style={styles.specialBookCoverWrap}>
                    <Image
                      source={{ uri: specialBookCoverUrl }}
                      style={[
                        styles.specialBookCover,
                        { height: specialBookCoverHeight },
                      ]}
                      resizeMode="cover"
                    />
                    <View style={styles.specialBookCoverOverlayTop}>
                      <View style={styles.specialBookCoverBadge}>
                        <Text style={styles.specialBookCoverBadgeText}>
                          Kitap Notu
                        </Text>
                      </View>
                    </View>
                    {specialPostParts.title ? (
                      <View style={styles.specialBookCoverOverlayBottom}>
                        <Text
                          style={styles.specialBookCoverTitle}
                          numberOfLines={2}
                        >
                          {specialPostParts.title}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
                {specialPostType === "poem" && !hasSpecialBookCover ? (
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
                        key={`poem-body-${postIdKey}-${isExpandedThought ? "expanded" : "collapsed"}`}
                        text={specialPostParts.body}
                        style={[
                          styles.postText,
                          styles.poemPlainBody,
                          { textAlign: poemTextAlign },
                        ]}
                        hashtagStyle={styles.postHashtagInline}
                        onHashtagPress={openHashtag}
                        numberOfLines={isExpandedThought ? undefined : 10}
                        onTextLayout={
                          isExpandedThought
                            ? undefined
                            : (e) => {
                                const lineCount =
                                  e?.nativeEvent?.lines?.length || 0;
                                updateThoughtTruncatedState(
                                  postIdKey,
                                  lineCount,
                                  5,
                                );
                              }
                        }
                      />
                    ) : null}
                    {specialPostParts.source || name ? (
                      <Text
                        style={[
                          styles.poemPlainAuthor,
                          { textAlign: poemTextAlign },
                        ]}
                        numberOfLines={1}
                      >
                        — {specialPostParts.source || name}
                      </Text>
                    ) : null}
                    {shouldShowReadMore ? (
                      <TouchableOpacity
                        style={styles.poemReadMoreButton}
                        onPress={() =>
                          setExpandedThoughtPosts((prev) => ({
                            ...prev,
                            [postIdKey]: !prev[postIdKey],
                          }))
                        }
                      >
                        <Text style={styles.readMoreText}>
                          {isExpandedThought ? "Daha az gör" : "Devamını gör"}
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
                    expanded={isExpandedThought}
                    truncated={isTruncatedThought}
                    onToggleExpand={() =>
                      setExpandedThoughtPosts((prev) => ({
                        ...prev,
                        [postIdKey]: !prev[postIdKey],
                      }))
                    }
                    onTextLayout={(e) => {
                      const lineCount = e?.nativeEvent?.lines?.length || 0;
                      updateThoughtTruncatedState(postIdKey, lineCount, 6);
                    }}
                    onHashtagPress={openHashtag}
                    hashtagStyle={styles.postHashtagInline}
                    postTextStyle={styles.postText}
                  />
                ) : (
                  <>
                    {specialPostParts.title && !hasSpecialBookCover ? (
                      <Text style={styles.specialPostTitle}>
                        {specialPostParts.title}
                      </Text>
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
                          onHashtagPress={openHashtag}
                          numberOfLines={
                            isExpandedThought || !isTruncatedThought
                              ? undefined
                              : 5
                          }
                          onTextLayout={(e) => {
                            const lineCount =
                              e?.nativeEvent?.lines?.length || 0;
                            updateThoughtTruncatedState(
                              postIdKey,
                              lineCount,
                              5,
                            );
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
                  text={formatQuotedThoughtText(
                    cleanDisplayCaption,
                    resolvedPostType,
                  ).replace(/^“|”$/g, "")}
                  style={[styles.postText, styles.thoughtCardText]}
                  hashtagStyle={styles.postHashtagInline}
                  onHashtagPress={openHashtag}
                  numberOfLines={
                    isExpandedThought || !isTruncatedThought ? undefined : 4
                  }
                  onTextLayout={(e) => {
                    const lineCount = e?.nativeEvent?.lines?.length || 0;
                    updateThoughtTruncatedState(postIdKey, lineCount, 4);
                  }}
                />
              </View>
            ) : (
              <HashtagText
                text={formatQuotedThoughtText(
                  cleanDisplayCaption,
                  resolvedPostType,
                )}
                style={[styles.postText, styles.postTextTop]}
                hashtagStyle={styles.postHashtagInline}
                onHashtagPress={openHashtag}
                numberOfLines={
                  isExpandedThought || !isTruncatedThought ? undefined : 5
                }
                onTextLayout={(e) => {
                  const lineCount = e?.nativeEvent?.lines?.length || 0;
                  updateThoughtTruncatedState(postIdKey, lineCount, 5);
                }}
              />
            )}
            {shouldShowReadMore && specialPostType !== "poem" ? (
              <TouchableOpacity
                style={
                  specialPostType === "poem" ? styles.poemReadMoreButton : null
                }
                onPress={() =>
                  setExpandedThoughtPosts((prev) => ({
                    ...prev,
                    [postIdKey]: !prev[postIdKey],
                  }))
                }
              >
                <Text style={styles.readMoreText}>
                  {isExpandedThought ? "Daha az gör" : "Tümünü gör"}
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
            onHashtagPress={openHashtag}
          />
        ) : null}
        <View style={styles.postContentSeparator} />
        <View style={styles.postActions}>
          <View style={styles.postActionsLeft}>
            <>
              <TouchableOpacity
                style={styles.postActionButton}
                onPress={() => toggleLikePost(post.id)}
              >
                <View style={styles.postLikeButtonInner}>
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.postLikeBurst,
                      {
                        opacity: likeBurstAnim,
                        transform: [
                          {
                            scale: likeBurstAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.35, 1.45],
                            }),
                          },
                        ],
                      },
                    ]}
                  />
                  <Animated.View
                    style={{ transform: [{ scale: likeScaleAnim }] }}
                  >
                    <Ionicons
                      name={post.liked_by_me ? "heart" : "heart-outline"}
                      size={25}
                      color={post.liked_by_me ? "#F04438" : "#98A0AE"}
                    />
                  </Animated.View>
                </View>
              </TouchableOpacity>
              {!likesHidden ? (
                <TouchableOpacity onPress={openLikers}>
                  <Text style={styles.likeCountInline}>
                    {post.likes_count || 0}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {!commentsClosed ? (
                <>
                  <TouchableOpacity
                    style={styles.postActionButton}
                    onPress={() => openComments(post)}
                  >
                    <Ionicons
                      name="chatbubble-outline"
                      size={24}
                      color="#98A0AE"
                    />
                  </TouchableOpacity>
                  <Text style={styles.likeCountInline}>
                    {post.comments_count || 0}
                  </Text>
                </>
              ) : null}
            </>
            <RepostAction post={post} countStyle={styles.likeCountInline} />
          </View>
          <View style={styles.saveActionWrap}>
            <TouchableOpacity
              style={styles.postActionButton}
              onPress={() => toggleSavePost(post.id)}
            >
              <Ionicons
                name={post.saved_by_me ? "bookmark" : "bookmark-outline"}
                size={24}
                color={post.saved_by_me ? "#111111" : "#98A0AE"}
              />
            </TouchableOpacity>
            <Text
              style={[
                styles.likeCountInline,
                post.saved_by_me ? styles.likeCountInlineActive : null,
              ]}
            >
              {Number(post.saves_count || 0)}
            </Text>
          </View>
        </View>
        <View style={styles.postSeparator} />
      </View>
    );
  };

  const renderStoryViewerItem = ({ item }) => {
    const profileUser = item?.user || null;
    const avatar = mediaUrl(
      profileUser?.profile_image ||
        profileUser?.avatar_url ||
        profileUser?.profile_photo,
    );
    const viewedAtText = item?.viewed_at
      ? formatStoryRelativeTime(item.viewed_at)
      : "";
    const avatarLabel =
      profileUser?.full_name ||
      profileUser?.name ||
      profileUser?.username ||
      "Kullanıcı";

    const handleOpenViewerProfile = () => {
      closeStoryViewersModal();
      requestAnimationFrame(() => {
        openUserProfile(profileUser);
      });
    };

    return (
      <TouchableOpacity
        style={styles.storyViewerListItem}
        activeOpacity={0.9}
        onPress={handleOpenViewerProfile}
      >
        <View style={styles.storyViewerAvatarWrap}>
          <AvatarFallback
            uri={avatar}
            label={avatarLabel}
            style={styles.storyViewerListAvatar}
            textStyle={styles.storyViewerListAvatarText}
          />
          {item?.liked ? (
            <View style={styles.storyViewerLikedBadge}>
              <Ionicons name="heart" size={10} color="#fff" />
            </View>
          ) : null}
        </View>
        <View style={styles.storyViewerListCopy}>
          <Text style={styles.storyViewerListName}>
            {profileUser?.name || "Kullanıcı"}
          </Text>
          <Text style={styles.storyViewerListMeta}>
            @{profileUser?.username || "kullanici"}
            {viewedAtText ? ` • ${viewedAtText}` : ""}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
      </TouchableOpacity>
    );
  };

  const renderStoryCommentItem = ({ item }) => {
    const profileUser = item?.user || null;
    const avatar = mediaUrl(
      profileUser?.profile_image ||
        profileUser?.avatar_url ||
        profileUser?.profile_photo,
    );
    const createdAtText = item?.created_at
      ? formatStoryRelativeTime(item.created_at)
      : "";
    const avatarLabel =
      profileUser?.full_name ||
      profileUser?.name ||
      profileUser?.username ||
      "Kullanıcı";

    const handleOpenCommentProfile = () => {
      closeStoryViewersModal();
      requestAnimationFrame(() => {
        openUserProfile(profileUser);
      });
    };

    return (
      <View style={styles.commentItem}>
        <TouchableOpacity onPress={handleOpenCommentProfile}>
          <AvatarFallback
            uri={avatar}
            label={avatarLabel}
            style={styles.commentAvatar}
            textStyle={styles.commentAvatarText}
          />
        </TouchableOpacity>
        <View style={styles.commentContent}>
          <TouchableOpacity onPress={handleOpenCommentProfile}>
            <Text style={styles.commentName}>
              {profileUser?.name || "Kullanıcı"}
            </Text>
          </TouchableOpacity>
          <Text style={styles.commentBody}>{item?.body || ""}</Text>
          {createdAtText ? (
            <Text style={styles.storyCommentMeta}>{createdAtText}</Text>
          ) : null}
        </View>
      </View>
    );
  };

  const currentStoryProfileImage = mediaUrl(
    currentStoryGroup?.user?.profile_image ||
      currentStoryGroup?.user?.avatar_url,
  );
  const currentStoryMediaUrl = mediaUrl(currentStoryItem?.media_path);
  const commentInputAvatarUrl = mediaUrl(
    user?.profile_image || user?.avatar_url || user?.profile_photo,
  );
  const closeStoryViewerAnimated = useCallback(() => {
    Animated.timing(storyViewerTranslateY, {
      toValue: SCREEN.height,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      storyViewerTranslateY.setValue(0);
      closeStoryViewer();
    });
  }, [closeStoryViewer, storyViewerTranslateY]);

  const storyViewerPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (_, gestureState) => {
          if (storyMenuOpen || storyZoomed) return false;
          const dy = gestureState.dy || 0;
          const dx = gestureState.dx || 0;
          return dy > 8 && Math.abs(dy) > Math.abs(dx);
        },
        onPanResponderGrant: () => {
          storyViewerPanActiveRef.current = true;
          pauseStory();
        },
        onPanResponderMove: (_, gestureState) => {
          const dy = Math.max(0, gestureState.dy || 0);
          storyViewerTranslateY.setValue(dy);
        },
        onPanResponderRelease: (_, gestureState) => {
          storyViewerPanActiveRef.current = false;
          const dy = Math.max(0, gestureState.dy || 0);
          const vy = gestureState.vy || 0;
          if (dy > 120 || vy > 1.1) {
            closeStoryViewerAnimated();
            return;
          }
          Animated.spring(storyViewerTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start(() => {
            if (!storyMenuOpen) resumeStory();
          });
        },
        onPanResponderTerminate: () => {
          storyViewerPanActiveRef.current = false;
          Animated.spring(storyViewerTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start(() => {
            if (!storyMenuOpen) resumeStory();
          });
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [
      closeStoryViewerAnimated,
      pauseStory,
      resumeStory,
      storyMenuOpen,
      storyViewerTranslateY,
      storyZoomed,
    ],
  );

  const storyInsightsPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (_, gestureState) => {
          if (storyViewersOpen || storyMenuOpen || storyZoomed) return false;
          const dy = gestureState.dy || 0;
          const dx = gestureState.dx || 0;
          return dy < -10 && Math.abs(dy) > Math.abs(dx);
        },
        onPanResponderGrant: () => {
          storyInsightsSwipeActiveRef.current = false;
        },
        onPanResponderMove: (_, gestureState) => {
          if (storyInsightsSwipeActiveRef.current) return;
          const dy = gestureState.dy || 0;
          if (dy < -34) {
            storyInsightsSwipeActiveRef.current = true;
            openStoryInsights(isOwnCurrentStory ? "viewers" : "comments");
          }
        },
        onPanResponderRelease: () => {
          storyInsightsSwipeActiveRef.current = false;
        },
        onPanResponderTerminate: () => {
          storyInsightsSwipeActiveRef.current = false;
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [
      isOwnCurrentStory,
      openStoryInsights,
      storyMenuOpen,
      storyViewersOpen,
      storyZoomed,
    ],
  );

  useEffect(() => {
    if (!storyViewerOpen) {
      storyViewerTranslateY.setValue(0);
      return;
    }
    if (storyMenuOpen) {
      pauseStory();
      return;
    }
    if (!storyViewerPanActiveRef.current && !storyZoomed) {
      resumeStory();
    }
  }, [
    pauseStory,
    resumeStory,
    storyMenuOpen,
    storyViewerOpen,
    storyViewerTranslateY,
    storyZoomed,
  ]);

  useEffect(() => {
    if (!storyViewerOpen) return;
    resetStoryZoom();
  }, [currentStoryItem?.id, resetStoryZoom, storyViewerOpen]);

  const openStoryMenu = useCallback(() => {
    pauseStory();
    setStoryMenuOpen(true);
  }, [pauseStory]);

  const closeStoryMenu = useCallback(() => {
    if (storyMenuBusy) return;
    setStoryMenuOpen(false);
    if (storyViewerOpen && !storyViewerPanActiveRef.current && !storyZoomed) {
      resumeStory();
    }
  }, [resumeStory, storyMenuBusy, storyViewerOpen, storyZoomed]);

  const handleStoryPressIn = () => {
    if (storyMenuOpen || storyZoomed) return;
    storyPressStartRef.current = Date.now();
    pauseStory();
  };
  const handleStoryPressOut = () => {
    if (storyMenuOpen || storyZoomed) return;
    resumeStory();
  };
  const handleStoryTap = (event) => {
    if (storyMenuOpen || storyZoomed) return;
    const heldFor = Date.now() - storyPressStartRef.current;
    if (heldFor > STORY_TAP_THRESHOLD_MS) return;
    const x = Number(event?.nativeEvent?.locationX || 0);
    const width = Number(
      event?.nativeEvent?.layout?.width || Dimensions.get("window").width,
    );
    if (x < width / 2) {
      goToPrevStory();
      return;
    }
    goToNextStory();
  };

  const upcomingAppointmentMeta = useMemo(() => {
    if (!upcomingAppointment) return null;
    const other =
      user?.role === "psychologist"
        ? upcomingAppointment?.client
        : upcomingAppointment?.psychologist;
    const start = new Date(
      `${upcomingAppointment.date}T${upcomingAppointment.start_time}`,
    );
    const diffMinutes = Math.floor((start.getTime() - Date.now()) / 60000);
    const joinable = diffMinutes <= 60 && diffMinutes >= -30;
    return {
      otherName: other?.name || "Randevu",
      otherAvatar: mediaUrl(other?.profile_image || other?.avatar_url),
      dateText: start.toLocaleDateString("tr-TR", {
        day: "2-digit",
        month: "long",
        weekday: "long",
      }),
      timeText: `${String(upcomingAppointment?.start_time || "").slice(0, 5)}`,
      joinable,
    };
  }, [upcomingAppointment, user?.role]);

  const renderUpcomingAppointmentCard = () => {
    // Randevu/seans akisi mobilde kapali (duyona.com'a tasindi) - bu kart
    // tiklaninca acilacak /appointment/appointment-detail ekrani _layout'ta
    // ana sayfaya yonlendiriliyordu (olu buton). Kart tamamen kaldirildi.
    return null;
    // eslint-disable-next-line no-unreachable
    return (
      <TouchableOpacity
        activeOpacity={0.92}
        style={styles.appointmentHighlightCard}
        onPress={() =>
          router.push({
            pathname: "/appointment/appointment-detail",
            params: { id: String(upcomingAppointment.id) },
          })
        }
      >
        <View style={styles.appointmentHighlightTop}>
          <Text style={styles.appointmentHighlightEyebrow}>
            Yaklaşan Randevu
          </Text>
          <MaterialIcons
            name="chevron-right"
            size={20}
            color="rgba(255,255,255,0.82)"
          />
        </View>

        <View style={styles.appointmentHighlightBody}>
          <View style={styles.appointmentHighlightAvatarWrap}>
            {upcomingAppointmentMeta.otherAvatar ? (
              <Image
                source={{ uri: upcomingAppointmentMeta.otherAvatar }}
                style={styles.appointmentHighlightAvatar}
              />
            ) : (
              <AvatarFallback
                label={upcomingAppointmentMeta.otherName || "Randevu"}
                style={styles.appointmentHighlightAvatar}
                textStyle={styles.appointmentHighlightAvatarText}
              />
            )}
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.appointmentHighlightName}>
              {upcomingAppointmentMeta.otherName}
            </Text>
            <Text style={styles.appointmentHighlightDate}>
              {upcomingAppointmentMeta.dateText} ·{" "}
              {upcomingAppointmentMeta.timeText}
            </Text>
            <Text style={styles.appointmentHighlightHint}>
              {upcomingAppointmentMeta.joinable
                ? "Randevu saatin geldi. Detaya gidip seansa katılabilirsin."
                : "Yaklaşan randevu detaylarını görüntülemek için dokun."}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderStoryStripSkeleton = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.storyRow}
      contentContainerStyle={styles.storyRowContent}
    >
      {Array.from({ length: 5 }).map((_, index) => (
        <View key={`story-skeleton-${index}`} style={styles.storyItem}>
          <SkeletonBlock
            animatedStyle={skeletonAnimatedStyle}
            style={styles.storySkeletonCircle}
          />
          <SkeletonBlock
            animatedStyle={skeletonAnimatedStyle}
            style={styles.storySkeletonLabel}
          />
        </View>
      ))}
    </ScrollView>
  );

  const renderFeedEmpty = () =>
    feedError ? (
      <View style={styles.feedErrorWrap}>
        <Ionicons name="cloud-offline-outline" size={40} color="#B8BFCC" />
        <Text style={styles.feedErrorTitle}>İçerik yüklenemedi</Text>
        <Text style={styles.feedErrorText}>
          İnternet bağlantını kontrol edip tekrar dene.
        </Text>
        <TouchableOpacity
          style={styles.feedErrorBtn}
          onPress={() => fetchPosts()}
          activeOpacity={0.85}
        >
          <Ionicons name="refresh" size={16} color="#FFFFFF" />
          <Text style={styles.feedErrorBtnText}>Tekrar Dene</Text>
        </TouchableOpacity>
      </View>
    ) : (
      <Text style={styles.emptyText}>Henüz gönderi yok.</Text>
    );

  const renderFeedSkeleton = () => (
    <View style={styles.feedSkeletonWrap}>
      {Array.from({ length: 3 }).map((_, index) => (
        <View key={`feed-skeleton-${index}`} style={styles.feedSkeletonCard}>
          <View style={styles.feedSkeletonHeader}>
            <SkeletonBlock
              animatedStyle={skeletonAnimatedStyle}
              style={styles.feedSkeletonAvatar}
            />
            <View style={styles.feedSkeletonHeaderText}>
              <SkeletonBlock
                animatedStyle={skeletonAnimatedStyle}
                style={styles.feedSkeletonLineMd}
              />
              <SkeletonBlock
                animatedStyle={skeletonAnimatedStyle}
                style={styles.feedSkeletonLineSm}
              />
            </View>
          </View>
          <SkeletonBlock
            animatedStyle={skeletonAnimatedStyle}
            style={styles.feedSkeletonMedia}
          />
          <View style={styles.feedSkeletonFooter}>
            <SkeletonBlock
              animatedStyle={skeletonAnimatedStyle}
              style={styles.feedSkeletonLineLg}
            />
            <SkeletonBlock
              animatedStyle={skeletonAnimatedStyle}
              style={styles.feedSkeletonLineMd}
            />
          </View>
        </View>
      ))}
    </View>
  );

  const renderTaskSkeleton = () => (
    <View style={styles.list}>
      {Array.from({ length: 4 }).map((_, index) => (
        <View key={`task-skeleton-${index}`} style={styles.taskCard}>
          <View style={styles.taskSkeletonRow}>
            <SkeletonBlock
              animatedStyle={skeletonAnimatedStyle}
              style={styles.taskSkeletonCheck}
            />
            <View style={{ flex: 1 }}>
              <SkeletonBlock
                animatedStyle={skeletonAnimatedStyle}
                style={styles.taskSkeletonTitle}
              />
              <SkeletonBlock
                animatedStyle={skeletonAnimatedStyle}
                style={styles.taskSkeletonText}
              />
            </View>
          </View>
        </View>
      ))}
    </View>
  );

  const renderOfferSkeleton = () => (
    <View style={styles.list}>
      {Array.from({ length: 3 }).map((_, index) => (
        <View key={`offer-skeleton-${index}`} style={styles.taskCard}>
          <SkeletonBlock
            animatedStyle={skeletonAnimatedStyle}
            style={styles.offerSkeletonTitle}
          />
          <SkeletonBlock
            animatedStyle={skeletonAnimatedStyle}
            style={styles.offerSkeletonText}
          />
          <SkeletonBlock
            animatedStyle={skeletonAnimatedStyle}
            style={styles.offerSkeletonTextShort}
          />
        </View>
      ))}
    </View>
  );

  const renderStoryStrip = () =>
    storiesLoading ? (
      renderStoryStripSkeleton()
    ) : (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.storyRow}
        contentContainerStyle={styles.storyRowContent}
      >
        <View style={styles.storyItem}>
          <TouchableOpacity onPress={openOwnStoryActions} activeOpacity={0.9}>
            <StoryGradientFrame muted>
              <View style={[styles.storyAvatar, styles.storyAvatarAdd]}>
                <AvatarFallback
                  uri={mediaUrl(
                    user?.profile_image ||
                      user?.avatar_url ||
                      user?.profile_photo,
                  )}
                  label={user?.name || user?.username || "Sen"}
                  style={styles.storyAvatarImg}
                  textStyle={styles.storyAvatarText}
                />
              </View>
            </StoryGradientFrame>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.storyAddButton}
            onPress={openStoryComposer}
            activeOpacity={0.9}
          >
            <Ionicons name="add" size={20} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.storyName} numberOfLines={1}>
            Hikayen
          </Text>
        </View>

        {pinnedStoryGroups.map((group, idx) => {
          const isSeenAll = isStoryGroupSeenAll(group);
          const profileSrc = mediaUrl(
            group?.user?.profile_image ||
              group?.user?.avatar_url ||
              group?.user?.profile_photo,
          );
          const avatarLabel =
            group?.user?.name ||
            group?.user?.full_name ||
            group?.user?.username ||
            "Kullanıcı";
          const nameText = group?.user?.username
            ? `@${String(group.user.username).replace(/^@+/, "")}`
            : group?.user?.name?.split(" ")?.[0] || "Kullanıcı";
          const storyIndex = stories.findIndex(
            (item) => item?.user?.id === group?.user?.id,
          );
          return (
            <TouchableOpacity
              key={`pinned-story-group-${group?.user?.id || idx}`}
              style={styles.storyItem}
              onPress={() => openStoryGroup(storyIndex)}
            >
              <StoryGradientFrame muted={isSeenAll}>
                <View
                  style={[
                    styles.storyAvatar,
                    isSeenAll && styles.storyAvatarMuted,
                  ]}
                >
                  <AvatarFallback
                    uri={profileSrc}
                    label={avatarLabel}
                    style={styles.storyAvatarImg}
                    textStyle={styles.storyAvatarText}
                  />
                </View>
              </StoryGradientFrame>
              <Text style={styles.storyName} numberOfLines={1}>
                {nameText}
              </Text>
            </TouchableOpacity>
          );
        })}

        {regularStoryGroups.map((group, idx) => {
          const isSeenAll = isStoryGroupSeenAll(group);
          const profileSrc = mediaUrl(
            group?.user?.profile_image ||
              group?.user?.avatar_url ||
              group?.user?.profile_photo,
          );
          const avatarLabel =
            group?.user?.name ||
            group?.user?.full_name ||
            group?.user?.username ||
            "Kullanıcı";
          const nameText = group?.user?.username
            ? `@${String(group.user.username).replace(/^@+/, "")}`
            : group?.user?.name?.split(" ")?.[0] || "Kullanıcı";
          const storyIndex = stories.findIndex(
            (item) => item?.user?.id === group?.user?.id,
          );
          return (
            <TouchableOpacity
              key={`story-group-${group?.user?.id || idx}`}
              style={styles.storyItem}
              onPress={() => openStoryGroup(storyIndex)}
            >
              <StoryGradientFrame muted={isSeenAll}>
                <View
                  style={[
                    styles.storyAvatar,
                    isSeenAll && styles.storyAvatarMuted,
                  ]}
                >
                  <AvatarFallback
                    uri={profileSrc}
                    label={avatarLabel}
                    style={styles.storyAvatarImg}
                    textStyle={styles.storyAvatarText}
                  />
                </View>
              </StoryGradientFrame>
              <Text style={styles.storyName} numberOfLines={1}>
                {nameText}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    );

  const firstName = user?.name ? String(user.name).split(" ")[0] : "";
  const hour = new Date().getHours();
  const greetingPrefix =
    hour >= 22 || hour < 6
      ? "İyi geceler"
      : hour < 12
        ? "Günaydın"
        : hour < 18
          ? "İyi günler"
          : "İyi akşamlar";
  const personalizedGreeting =
    `${greetingPrefix} ${firstName || "Abdurrahman"}`.trim();

  useEffect(() => {
    if (!heartModalOpen) {
      setHeartModalPhase("loading");
      heartAuraScale.stopAnimation();
      heartAuraOpacity.stopAnimation();
      heartCardFloat.stopAnimation();
      heartDotAnims.forEach((anim) => anim.stopAnimation());
      heartAuraScale.setValue(1);
      heartAuraOpacity.setValue(0.22);
      heartCardFloat.setValue(0);
      heartDotAnims.forEach((anim) => anim.setValue(0.35));
      return undefined;
    }

    setHeartModalPhase("loading");
    const phaseTimer = setTimeout(() => {
      setHeartModalPhase("message");
    }, 1800);

    const auraLoop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(heartAuraScale, {
            toValue: 1.16,
            duration: 1800,
            useNativeDriver: true,
          }),
          Animated.timing(heartAuraScale, {
            toValue: 1,
            duration: 1800,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(heartAuraOpacity, {
            toValue: 0.38,
            duration: 1800,
            useNativeDriver: true,
          }),
          Animated.timing(heartAuraOpacity, {
            toValue: 0.2,
            duration: 1800,
            useNativeDriver: true,
          }),
        ]),
      ]),
    );

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(heartCardFloat, {
          toValue: -6,
          duration: 1600,
          useNativeDriver: true,
        }),
        Animated.timing(heartCardFloat, {
          toValue: 0,
          duration: 1600,
          useNativeDriver: true,
        }),
      ]),
    );

    const dotLoops = heartDotAnims.map((anim, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 180),
          Animated.timing(anim, {
            toValue: 1,
            duration: 420,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.35,
            duration: 420,
            useNativeDriver: true,
          }),
          Animated.delay(220),
        ]),
      ),
    );

    auraLoop.start();
    floatLoop.start();
    dotLoops.forEach((loop) => loop.start());

    return () => {
      clearTimeout(phaseTimer);
      auraLoop.stop();
      floatLoop.stop();
      dotLoops.forEach((loop) => loop.stop());
    };
  }, [
    heartAuraOpacity,
    heartAuraScale,
    heartCardFloat,
    heartDotAnims,
    heartModalOpen,
  ]);

  const renderHeaderHero = ({
    includeTabs = false,
    showQuickActions = false,
  } = {}) => (
    <View style={styles.heroCard}>
      <AppPageHeader
        left={
          <CyclingBrandGreeting
            firstName={String(user?.name || user?.full_name || user?.username || "")
              .trim()
              .split(" ")[0]}
            rowStyle={styles.heroIdentityRow}
            logoStyle={styles.heroLogo}
            brandTextStyle={styles.heroBrandText}
          />
        }
        rightActions={HOME_ACTIONS.slice(0, 3).map((item) => ({
          key: item.key,
          icon: item.icon,
          onPress: item.onPress,
          color:
            item.key === "messages" && messageHasUnread
              ? PRIMARY
              : item.key === "notifications" && notificationHasUnread
                ? PRIMARY
                : undefined,
          showDot: item.key === "notifications" && notificationHasUnread,
        }))}
        pillStyle={styles.heroActionPill}
        actionButtonStyle={styles.heroIconButton}
      />

      {includeTabs ? (
        <View style={styles.heroTabsShell}>
          <View style={styles.tabs}>
            <TouchableOpacity
              style={[
                styles.tabButton,
                homeTab === "discover" && styles.tabActive,
              ]}
              onPress={() => setHomeTab("discover")}
            >
              <Text
                style={[
                  styles.tabText,
                  homeTab === "discover" && styles.tabTextActive,
                ]}
              >
                Keşfet
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.tabButton,
                homeTab === "tasks" && styles.tabActive,
              ]}
              onPress={() => setHomeTab("tasks")}
            >
              <Text
                style={[
                  styles.tabText,
                  homeTab === "tasks" && styles.tabTextActive,
                ]}
              >
                Ödevlerim
              </Text>
            </TouchableOpacity>
            {/* "Tekliflerim" (Teklif Al = terapi/randevu funnel'i) mobilde kapali,
                akis duyona.com'da. Hem iOS hem Android'de gizli. */}
          </View>
        </View>
      ) : null}

      {showQuickActions ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickActionRow}
        >
          {HOME_ACTIONS.map((item) => (
            <TouchableOpacity
              key={`quick-${item.key}`}
              style={styles.quickActionChip}
              activeOpacity={0.86}
              onPress={item.onPress}
            >
              <View
                style={[
                  styles.quickActionIconWrap,
                  { backgroundColor: `${item.accent}18` },
                ]}
              >
                <Ionicons name={item.icon} size={17} color={item.accent} />
              </View>
              <Text style={styles.quickActionText}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );

  const renderFeedTabs = () => (
    <View style={styles.feedTabsStickyWrap}>
      <View style={styles.feedTabsWrap}>
        {[
          { key: "for_you", label: "Senin için" },
          { key: "discover", label: "Keşfet" },
          { key: "agenda", label: "Gündem" },
        ].map((item) => (
          <TouchableOpacity
            key={item.key}
            style={[
              styles.feedTabButton,
              feedFilter === item.key && styles.feedTabButtonActive,
            ]}
            onPress={() => setFeedFilter(item.key)}
            activeOpacity={0.88}
          >
            <Text
              style={[
                styles.feedTabText,
                feedFilter === item.key && styles.feedTabTextActive,
              ]}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#FFFFFF"
        translucent={false}
        animated
      />
      {user?.role !== "psychologist" && homeTab === "discover" ? (
        <ScrollView
          ref={discoverScrollRef}
          stickyHeaderIndices={[2]}
          contentContainerStyle={styles.discoverWrap}
          onScroll={handlePostsScroll}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshCurrentTab}
              tintColor={PRIMARY}
            />
          }
        >
          <View style={styles.heroStickyWrap}>{renderHeaderHero()}</View>

          <View style={styles.storySectionCard}>{renderStoryStrip()}</View>

          {renderFeedTabs()}

          {renderUpcomingAppointmentCard()}

          {feedFilter === "agenda" ? (
            renderAgendaCards()
          ) : feedLoading ? (
            renderFeedSkeleton()
          ) : posts.length === 0 ? (
            renderFeedEmpty()
          ) : (
            posts.map(renderPost)
          )}
          {postsLoadingMore ? (
            <ActivityIndicator style={{ marginTop: 16 }} color={PRIMARY} />
          ) : null}
        </ScrollView>
      ) : null}

      {user?.role !== "psychologist" && homeTab !== "discover" ? (
        <View style={styles.tasksHeader}>
          {renderHeaderHero({ includeTabs: true })}
        </View>
      ) : null}

      {user?.role !== "psychologist" && homeTab === "tasks" ? (
        <View style={styles.tasksHeader}>
          <Text style={styles.tasksTitle}>Ödevlerim</Text>
          <View style={styles.taskFrequencyTabs}>
            <TouchableOpacity
              style={[
                styles.taskFreqBtn,
                activeTab === "daily" && styles.taskFreqBtnActive,
              ]}
              onPress={() => setActiveTab("daily")}
            >
              <Text
                style={[
                  styles.taskFreqText,
                  activeTab === "daily" && styles.taskFreqTextActive,
                ]}
              >
                Günlük
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.taskFreqBtn,
                activeTab === "weekly" && styles.taskFreqBtnActive,
              ]}
              onPress={() => setActiveTab("weekly")}
            >
              <Text
                style={[
                  styles.taskFreqText,
                  activeTab === "weekly" && styles.taskFreqTextActive,
                ]}
              >
                Haftalık
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.dayRow}
          >
            {Array.from({ length: 7 }).map((_, idx) => {
              const day = new Date(selectedDate);
              const offset = idx - 3;
              day.setDate(day.getDate() + offset);
              const isActive =
                day.toDateString() === selectedDate.toDateString();
              return (
                <TouchableOpacity
                  key={`day-${idx}`}
                  style={[styles.dayPill, isActive && styles.dayPillActive]}
                  onPress={() => setSelectedDate(day)}
                >
                  <Text
                    style={[styles.dayLabel, isActive && styles.dayLabelActive]}
                  >
                    {day
                      .toLocaleDateString("tr-TR", { weekday: "short" })
                      .toUpperCase()}
                  </Text>
                  <Text
                    style={[
                      styles.dayNumber,
                      isActive && styles.dayNumberActive,
                    ]}
                  >
                    {day.getDate()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.progressCard}>
            <Text style={styles.progressTitle}>Günün İlerlemesi</Text>
            <Text style={styles.progressValue}>
              %
              {Math.round(
                (tasks.filter((t) => t.completed).length /
                  Math.max(tasks.length || 1, 1)) *
                  100,
              )}{" "}
              Tamamlandı
            </Text>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.round(
                      (tasks.filter((t) => t.completed).length /
                        Math.max(tasks.length || 1, 1)) *
                        100,
                    )}%`,
                  },
                ]}
              />
            </View>
            <Text style={styles.progressHint}>
              Harika gidiyorsun! Bugün{" "}
              {Math.max(
                tasks.length - tasks.filter((t) => t.completed).length,
                0,
              )}{" "}
              ödevin kaldı.
            </Text>
          </View>
        </View>
      ) : null}

      {user?.role !== "psychologist" && homeTab === "offers" ? (
        <View style={styles.tasksHeader}>
          <Text style={styles.tasksTitle}>Tekliflerim</Text>
        </View>
      ) : null}

      {user?.role !== "psychologist" &&
      homeTab === "discover" ? null : loading ? (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshCurrentTab}
              tintColor={PRIMARY}
            />
          }
        >
          {homeTab === "offers" ? renderOfferSkeleton() : renderTaskSkeleton()}
        </ScrollView>
      ) : user?.role === "psychologist" ? (
        <ScrollView
          ref={psychologistDiscoverScrollRef}
          stickyHeaderIndices={[2]}
          contentContainerStyle={styles.list}
          onScroll={handlePostsScroll}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshCurrentTab}
              tintColor={PRIMARY}
            />
          }
        >
          <View style={styles.heroStickyWrap}>{renderHeaderHero()}</View>
          <View style={styles.storySectionCard}>{renderStoryStrip()}</View>
          {renderFeedTabs()}
          {renderUpcomingAppointmentCard()}
          {feedFilter === "agenda" ? (
            renderAgendaCards()
          ) : feedLoading ? (
            renderFeedSkeleton()
          ) : posts.length === 0 ? (
            renderFeedEmpty()
          ) : (
            posts.map(renderPost)
          )}
          {postsLoadingMore ? (
            <ActivityIndicator style={{ marginTop: 16 }} color={PRIMARY} />
          ) : null}
        </ScrollView>
      ) : homeTab === "offers" ? (
        complaints.length === 0 ? (
          <Text style={styles.emptyText}>Henüz şikayet yok.</Text>
        ) : (
          <ScrollView
            ref={offersScrollRef}
            contentContainerStyle={styles.list}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refreshCurrentTab}
                tintColor={PRIMARY}
              />
            }
          >
            {complaints.map((c) => (
              <TouchableOpacity
                key={c.id}
                style={styles.taskCard}
                onPress={() =>
                  router.push({
                    pathname: "/complaints/detail",
                    params: { id: String(c.id) },
                  })
                }
              >
                <Text style={styles.taskTitle}>{c.title}</Text>
                <Text style={styles.taskDesc}>{c.description}</Text>
                <Text style={styles.smallMuted}>
                  Teklif sayısı: {(c.offers || []).length}
                </Text>
                <Text style={styles.smallMuted}>
                  Durum: {c.status === "accepted" ? "Kabul edildi" : "Açık"}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )
      ) : tasks.length === 0 ? (
        <Text style={styles.emptyText}>Bu tarihte ödev yok.</Text>
      ) : (
        <ScrollView
          ref={tasksScrollRef}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshCurrentTab}
              tintColor={PRIMARY}
            />
          }
        >
          {tasks.map((task) => (
            <TouchableOpacity
              key={task.id}
              style={[
                styles.taskCard,
                task.completed && styles.taskDone,
                highlightTaskId &&
                  String(task.id) === String(highlightTaskId) &&
                  styles.taskHighlight,
              ]}
              onPress={() => toggleTask(task)}
            >
              <View style={styles.checkbox}>
                {task.completed ? (
                  <Ionicons name="checkmark" size={16} color="#fff" />
                ) : null}
              </View>
              <View style={styles.taskBody}>
                <Text style={styles.taskTitle}>{task.title}</Text>
                {task.description ? (
                  <Text style={styles.taskDesc}>{task.description}</Text>
                ) : null}
                {Array.isArray(task.history) && task.history.length > 0 ? (
                  <View style={styles.historyRow}>
                    {task.history.slice(-7).map((h, idx) => (
                      <View
                        key={`${task.id}-${h.date}-${idx}`}
                        style={[
                          styles.historyPill,
                          h.completed && styles.historyPillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.historyText,
                            h.completed && styles.historyTextActive,
                          ]}
                        >
                          {h.date ? h.date.slice(5) : "-"}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => setAlert({ visible: false, title: "", message: "" })}
      />

      <Modal
        visible={ownStoryActionVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setOwnStoryActionVisible(false)}
      >
        <View style={styles.ownStoryAlertOverlay}>
          <View style={styles.ownStoryAlertCard}>
            <View style={styles.ownStoryAlertIconCircle}>
              <Ionicons name="sparkles" size={20} color="#fff" />
            </View>
            <Text style={styles.ownStoryAlertTitle}>Hikayen</Text>
            <Text style={styles.ownStoryAlertMessage}>
              Hikayeni görüntüleyebilir ya da yeni bir hikaye ekleyebilirsin.
            </Text>

            <TouchableOpacity
              style={styles.ownStoryPrimaryButton}
              onPress={() => {
                setOwnStoryActionVisible(false);
                openStoryGroup(ownStoryGroupIndex);
              }}
              activeOpacity={0.9}
            >
              <Text style={styles.ownStoryPrimaryButtonText}>Hikayeyi Gör</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.ownStorySecondaryButton}
              onPress={() => {
                setOwnStoryActionVisible(false);
                openStoryComposer();
              }}
              activeOpacity={0.9}
            >
              <Text style={styles.ownStorySecondaryButtonText}>Yeni Ekle</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.ownStoryGhostButton}
              onPress={() => setOwnStoryActionVisible(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.ownStoryGhostButtonText}>Vazgeç</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={imageViewer.visible}
        transparent
        animationType="fade"
        onRequestClose={closeImageViewer}
      >
        <Animated.View
          style={[
            styles.imageViewerOverlay,
            {
              opacity: imageViewerTranslateY.interpolate({
                inputRange: [0, SCREEN.height * 0.45, SCREEN.height + 180],
                outputRange: [1, 0.18, 0],
                extrapolate: "clamp",
              }),
              transform: [{ translateY: imageViewerTranslateY }],
            },
          ]}
          {...imageViewerPanResponder.panHandlers}
        >
          <View
            style={[styles.imageViewerHeader, { paddingTop: insets.top + 8 }]}
          >
            <TouchableOpacity
              style={styles.imageViewerCloseBtn}
              onPress={closeImageViewer}
            >
              <Ionicons name="close" size={22} color="#fff" />
            </TouchableOpacity>
            {imageViewer.urls.length > 1 ? (
              <View style={styles.imageViewerCounterPill}>
                <Text style={styles.imageViewerCounterText}>
                  {`${imageViewer.index + 1} / ${imageViewer.urls.length}`}
                </Text>
              </View>
            ) : (
              <View style={styles.imageViewerCounterSpacer} />
            )}
          </View>

          <ScrollView
            ref={imageViewerScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            bounces={false}
            scrollEnabled={!imageViewerZoomed && !imageViewerPinching}
            onMomentumScrollEnd={handleImageViewerScrollEnd}
            style={styles.imageViewerPager}
            contentContainerStyle={styles.imageViewerPagerContent}
          >
            {imageViewer.urls.map((url, index) => (
              <View key={`${url}-${index}`} style={styles.imageViewerPage}>
                <PinchGestureHandler
                  onGestureEvent={imageViewerPinchEvent}
                  onHandlerStateChange={handleImageViewerPinchStateChange}
                >
                  <Animated.View
                    style={styles.imageViewerPinchWrap}
                    {...imageViewerPanResponder.panHandlers}
                  >
                    <Pressable
                      style={styles.imageViewerTapTarget}
                      onPress={handleImageViewerDoubleTap}
                    >
                      <Animated.Image
                        source={{ uri: url }}
                        resizeMode="contain"
                        style={[
                          styles.imageViewerImage,
                          {
                            transform: [{ scale: imageViewerScale }],
                          },
                        ]}
                      />
                    </Pressable>
                  </Animated.View>
                </PinchGestureHandler>
              </View>
            ))}
          </ScrollView>

          {imageViewer.urls.length > 1 ? (
            <View
              pointerEvents="none"
              style={[
                styles.imageViewerDotsWrap,
                { bottom: insets.bottom + 24 },
              ]}
            >
              {imageViewer.urls.map((url, index) => (
                <View
                  key={`${url}-dot-${index}`}
                  style={[
                    styles.imageViewerDot,
                    index === imageViewer.index
                      ? styles.imageViewerDotActive
                      : null,
                  ]}
                />
              ))}
            </View>
          ) : null}
        </Animated.View>
      </Modal>

      <StoryViewerModal
        visible={storyViewerOpen}
        onRequestClose={closeStoryViewer}
        insets={insets}
        translateY={storyViewerTranslateY}
        panHandlers={storyViewerPanResponder.panHandlers}
        progressItems={currentStoryItems}
        currentIndex={storyItemIndex}
        progressToken={`${storyGroupIndex}-${storyItemIndex}-${currentStoryItem?.id || "story"}`}
        progressDurationMs={
          currentStoryItem?.media_type === "video"
            ? STORY_VIDEO_DURATION_MS
            : STORY_IMAGE_DURATION_MS
        }
        currentItem={currentStoryItem}
        currentMediaUrl={currentStoryMediaUrl}
        paused={storyPaused}
        zoomScale={storyZoomScale}
        pinchEnabled={storyViewerOpen}
        onPinchGestureEvent={storyPinchEvent}
        onPinchStateChange={handleStoryPinchStateChange}
        overlayTexts={currentStoryOverlayTexts}
        visibleCaption={currentStoryVisibleCaption}
        onOpenProfile={
          currentStoryGroup?.user?.id ? openCurrentStoryProfile : undefined
        }
        profileImageUri={currentStoryProfileImage}
        profileLabel={
          currentStoryGroup?.user?.name ||
          currentStoryGroup?.user?.username ||
          "Kullanıcı"
        }
        timeText={currentStoryTimeText}
        isCloseFriends={currentStoryIsCloseFriends}
        menuOpen={storyMenuOpen}
        menuBusy={storyMenuBusy}
        onOpenMenu={openStoryMenu}
        onCloseMenu={closeStoryMenu}
        onDelete={deleteCurrentStory}
        onReport={() => openStoryReport(currentStoryItem)}
        isOwnStory={isOwnCurrentStory}
        touchDisabled={storyZoomed}
        onPressIn={handleStoryPressIn}
        onPressOut={handleStoryPressOut}
        onTap={handleStoryTap}
        bottomPanHandlers={storyInsightsPanResponder.panHandlers}
        onOpenInsights={(tab) => {
          if (tab === "highlight") {
            Alert.alert("Yakında", "Öne çıkar özelliği yakında eklenecek.");
            return;
          }
          openStoryInsights(tab);
        }}
        onToggleLike={toggleLikeStory}
        likesCount={currentStoryLikesCount}
        commentsCount={currentStoryCommentsCount}
        insightsVisible={storyViewersOpen}
        onCloseInsights={closeStoryViewersModal}
        insightsTab={storyInsightsTab}
        onChangeInsightsTab={setStoryInsightsTab}
        viewers={storyViewers}
        comments={storyComments}
        viewersLoading={storyViewersLoading}
        commentsLoading={storyCommentsLoading}
        renderViewerItem={renderStoryViewerItem}
        renderCommentItem={renderStoryCommentItem}
        commentAvatarUri={commentInputAvatarUrl}
        commentAvatarLabel={user?.name || "Sen"}
        commentText={storyCommentText}
        onChangeCommentText={setStoryCommentText}
        onSendComment={sendStoryComment}
      />

      <CommentsSheet
        visible={commentsOpen}
        postId={activePost?.id}
        onClose={closeCommentsModal}
        currentUser={user}
        onCommentCountChange={(delta, createdComment) =>
          handlePostCommentCountChange(
            Number(createdComment?.post_id || activePost?.id || 0),
            delta,
          )
        }
        onOpenUserProfile={(profileUser) => {
          closeCommentsModal();
          requestAnimationFrame(() => {
            openUserProfile(profileUser);
          });
        }}
      />

      <Modal
        transparent
        animationType="fade"
        visible={postMenuOpen}
        onRequestClose={closePostMenu}
      >
        <Pressable style={styles.postMenuOverlay} onPress={closePostMenu}>
          <Pressable style={styles.postMenuCard} onPress={() => {}}>
            {postMenuPost ? (
              <>
                <Text style={styles.postMenuTitle}>Gönderi Seçenekleri</Text>
                {Number(
                  postMenuPost?.user?.id || postMenuPost?.user_id || 0,
                ) === Number(user?.id || currentUserIdRef.current || 0) ? (
                  <>
                    <TouchableOpacity
                      style={styles.postMenuItem}
                      disabled={postMenuBusy}
                      onPress={() => confirmDeletePost(postMenuPost)}
                    >
                      <Text
                        style={[
                          styles.postMenuItemText,
                          styles.postMenuDangerText,
                        ]}
                      >
                        Sil
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.postMenuItem}
                      disabled={postMenuBusy}
                      onPress={() => archivePost(postMenuPost)}
                    >
                      <Text style={styles.postMenuItemText}>Arşive Al</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.postMenuItem}
                      disabled={postMenuBusy}
                      onPress={() =>
                        updatePostSettings(postMenuPost, {
                          hide_likes: !postMenuPost?.hide_likes,
                        })
                      }
                    >
                      <Text style={styles.postMenuItemText}>
                        {postMenuPost?.hide_likes
                          ? "Beğenileri Göster"
                          : "Beğenileri Gizle"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.postMenuItem}
                      disabled={postMenuBusy}
                      onPress={() =>
                        updatePostSettings(postMenuPost, {
                          comments_closed: !postMenuPost?.comments_closed,
                        })
                      }
                    >
                      <Text style={styles.postMenuItemText}>
                        {postMenuPost?.comments_closed
                          ? "Yorumları Aç"
                          : "Yorum Yapmayı Engelle"}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <TouchableOpacity
                      style={styles.postMenuItem}
                      disabled={postMenuBusy}
                      onPress={() => openReportForPost(postMenuPost)}
                    >
                      <Text style={styles.postMenuItemText}>Şikayet Et</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.postMenuItem}
                      disabled={postMenuBusy}
                      onPress={() => hidePostFromFeed(postMenuPost)}
                    >
                      <Text style={styles.postMenuItemText}>Gizle</Text>
                    </TouchableOpacity>
                  </>
                )}
                <TouchableOpacity
                  style={[styles.postMenuItem, styles.postMenuCancel]}
                  disabled={postMenuBusy}
                  onPress={closePostMenu}
                >
                  <Text style={styles.postMenuCancelText}>
                    {postMenuBusy ? "İşleniyor..." : "Vazgeç"}
                  </Text>
                </TouchableOpacity>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        transparent
        animationType="fade"
        visible={reportOpen}
        onRequestClose={() => setReportOpen(false)}
      >
        <View style={styles.reportOverlay}>
          <View style={styles.reportCard}>
            <Text style={styles.reportTitle}>Şikayet Et</Text>
            <Text style={styles.reportHint}>
              Lütfen şikayet nedenini kısa bir şekilde yazın.
            </Text>
            <TextInput
              style={styles.reportInput}
              placeholder="Örn: Uygunsuz içerik"
              placeholderTextColor="#9ca3af"
              value={reportText}
              onChangeText={setReportText}
              multiline
            />
            <View style={styles.reportActions}>
              <TouchableOpacity
                style={styles.reportCancel}
                onPress={() => setReportOpen(false)}
              >
                <Text style={styles.reportCancelText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.reportSend}
                onPress={submitReport}
              >
                <Text style={styles.reportSendText}>Gönder</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {fabMenuMounted && (
        <View style={styles.fabMenuRoot} pointerEvents="box-none">
          <Animated.View
            style={[styles.fabMenuBackdrop, { opacity: fabOverlayOpacity }]}
          >
            <TouchableOpacity
              style={{ flex: 1 }}
              activeOpacity={1}
              onPress={() => closeFabMenu()}
            />
          </Animated.View>
          <View
            style={[
              styles.fabOpenCenterWrap,
              { bottom: Math.max(insets.bottom, 20) + 64 },
            ]}
          >
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.fabTouch}
              onPress={() => closeFabMenu()}
            >
              <Animated.View
                style={[
                  styles.fabOpenCenter,
                  {
                    opacity: fabOverlayOpacity,
                    transform: [
                      {
                        rotate: fabRotate.interpolate({
                          inputRange: [0, 1],
                          outputRange: ["0deg", "135deg"],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <MaterialIcons name="add" size={30} color="#fff" />
              </Animated.View>
            </TouchableOpacity>
          </View>
          <View
            style={[
              styles.fabStackWrap,
              { bottom: Math.max(insets.bottom, 20) + 152 },
            ]}
          >
            {FAB_MENU_ITEMS.map((item, index) => {
              const anim = fabItemAnims[index];
              return (
                <Animated.View
                  key={item.label}
                  style={[
                    styles.fabStackItem,
                    {
                      opacity: anim,
                      transform: [
                        {
                          translateY: anim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [18 + index * 6, 0],
                          }),
                        },
                        {
                          scale: anim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.88, 1],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <TouchableOpacity
                    activeOpacity={0.9}
                    style={styles.fabStackButton}
                    onPress={() => closeFabMenu(() => router.push(item.route))}
                  >
                    <View style={styles.fabStackTextBlock}>
                      <Text style={styles.fabStackLabel}>{item.label}</Text>
                      <Text numberOfLines={2} style={styles.fabStackSubtitle}>
                        {item.subtitle}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </Animated.View>
              );
            })}
          </View>
        </View>
      )}

      <PostLikersSheet
        visible={likesOpen}
        postId={likesPostId}
        onClose={() => setLikesOpen(false)}
      />
      <AvatarQuickActionsModal
        visible={!!avatarQuickActionsProfile}
        onClose={() => setAvatarQuickActionsProfile(null)}
        profile={avatarQuickActionsProfile}
        currentUserId={user?.id || currentUserIdRef.current}
        onOpenProfile={() => {
          const target = avatarQuickActionsProfile;
          setAvatarQuickActionsProfile(null);
          if (!target?.id) return;
          openUserProfile(target);
        }}
      />

      <Modal
        visible={heartModalOpen}
        transparent
        animationType="fade"
        onRequestClose={closeHeartModal}
      >
        <View style={styles.heartOverlay}>
          <Pressable
            style={styles.heartOverlayBackdrop}
            onPress={closeHeartModal}
          />
          <View style={styles.heartOverlayContent}>
            <Animated.View
              style={[
                styles.heartAura,
                {
                  opacity: heartAuraOpacity,
                  transform: [{ scale: heartAuraScale }],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.heartModalCard,
                { transform: [{ translateY: heartCardFloat }] },
              ]}
            >
              <View style={styles.heartModalIconWrap}>
                <Ionicons name="heart" size={24} color="#FFFFFF" />
              </View>
              {heartModalPhase === "loading" ? (
                <>
                  <Text style={styles.heartModalTitle}>
                    Senin için hazırlanıyor
                  </Text>
                  <Text style={styles.heartModalText}>
                    {personalizedGreeting}. Sana iyi gelecek, yumuşak ve
                    destekleyici bir alan hazırlıyoruz.
                  </Text>
                  <View style={styles.heartModalDots}>
                    {heartDotAnims.map((anim, index) => (
                      <Animated.View
                        key={`heart-dot-${index}`}
                        style={[
                          styles.heartModalDot,
                          {
                            opacity: anim,
                            transform: [
                              {
                                scale: anim.interpolate({
                                  inputRange: [0.35, 1],
                                  outputRange: [0.9, 1.15],
                                }),
                              },
                            ],
                          },
                        ]}
                      />
                    ))}
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.heartModalTitle}>Seninleyiz</Text>
                  <Text style={styles.heartModalQuote}>
                    {activeHeartMessage?.text ||
                      DEFAULT_HEART_MESSAGES[0]?.text ||
                      ""}
                  </Text>
                </>
              )}
            </Animated.View>
          </View>
        </View>
      </Modal>

      <Animated.View
        pointerEvents={fabMenuMounted ? "none" : "auto"}
        style={[
          styles.fabHeartWrap,
          {
            bottom: Math.max(insets.bottom, 20) + 134,
            opacity: closedFabOpacity,
            transform: [
              { translateY: heartFabTranslateY },
              { scale: closedFabScale },
            ],
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.fabHeartButton}
          onPress={openHeartModal}
        >
          <Ionicons name="heart" size={22} color={PRIMARY} />
        </TouchableOpacity>
      </Animated.View>

      <Animated.View
        pointerEvents={fabMenuMounted ? "none" : "auto"}
        style={[
          styles.fab,
          {
            bottom: Math.max(insets.bottom, 20) + 64,
            opacity: closedFabOpacity,
            transform: [
              { translateY: mainFabTranslateY },
              { scale: closedFabScale },
            ],
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.fabTouch}
          onPress={openFabMenu}
        >
          <Animated.View
            style={{
              transform: [
                {
                  rotate: fabRotate.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0deg", "135deg"],
                  }),
                },
              ],
            }}
          >
            <MaterialIcons name="add" size={30} color="#fff" />
          </Animated.View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#3a1f1a",
  },
  psychHeader: {
    paddingHorizontal: 18,
    paddingTop: 5,
  },
  heroCard: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingTop: 0,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#E8E8EB",
  },
  heroStickyWrap: {
    backgroundColor: "#FFFFFF",
    zIndex: 20,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 2,
    paddingVertical: 7,
  },
  heroIdentityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minWidth: 0,
  },
  heroLogo: {
    width: 48,
    height: 48,
  },
  heroBrandText: {
    fontSize: 19,
    lineHeight: 30,
    includeFontPadding: false,
    color: PRIMARY,
    fontFamily: "TanPearl",
    // Dekoratif fontta (TanPearl) son harfin tasan kismi iOS'ta metin kutusunda kesilebiliyor
    paddingHorizontal: 4,
    paddingVertical: 2,
    flexShrink: 0,
  },
  heroActionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D8DDE7",
  },
  heroIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    position: "relative",
  },
  heroNotifDot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: PRIMARY,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  heroTabsShell: {
    marginTop: 18,
  },
  tabs: {
    flexDirection: "row",
    paddingHorizontal: 5,
    paddingVertical: 5,
    gap: 8,
    backgroundColor: "#EDE3DD",
    borderRadius: 999,
  },
  tabButton: {
    flex: 1,
    backgroundColor: "transparent",
    paddingVertical: 11,
    borderRadius: 999,
    alignItems: "center",
  },
  tabActive: {
    backgroundColor: "#000000",
  },
  tabText: {
    color: "#7A655D",
    fontWeight: "700",
    fontSize: 14,
  },
  tabTextActive: {
    color: "#fff",
  },
  quickActionRow: {
    paddingTop: 16,
    paddingRight: 6,
    gap: 10,
  },
  quickActionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F0E6E0",
  },
  quickActionIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  quickActionText: {
    color: "#2A1D19",
    fontSize: 12,
    fontWeight: "700",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  dateText: {
    color: "#3a1f1a",
    fontWeight: "700",
  },
  list: {
    paddingHorizontal: 0,
    paddingTop: 10,
    gap: 12,
    paddingBottom: 140,
  },
  taskCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 12,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  taskDone: {
    opacity: 0.6,
  },
  taskHighlight: {
    borderWidth: 2,
    borderColor: PRIMARY,
    shadowColor: PRIMARY,
    shadowOpacity: 0.35,
    shadowRadius: 16,
  },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  taskBody: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#3a1f1a",
  },
  taskDesc: {
    marginTop: 4,
    fontSize: 12,
    color: "#7b5b52",
  },
  historyRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  historyPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: "#f2f2f2",
  },
  historyPillActive: {
    backgroundColor: "#000000",
  },
  historyText: {
    fontSize: 10,
    color: "#6b4a3f",
    fontWeight: "700",
  },
  historyTextActive: {
    color: "#fff",
  },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#E3D6D0",
    marginTop: 8,
    fontSize: 14,
    flex: 1,
  },
  primaryButton: {
    marginTop: 10,
    backgroundColor: PRIMARY,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#fff",
    fontWeight: "700",
  },
  smallMuted: {
    marginTop: 6,
    fontSize: 12,
    color: "#8b5b52",
  },
  emptyText: {
    marginTop: 40,
    textAlign: "center",
    color: "#999",
  },
  feedErrorWrap: {
    marginTop: 48,
    alignItems: "center",
    paddingHorizontal: 32,
  },
  feedErrorTitle: {
    marginTop: 12,
    fontSize: 15,
    fontWeight: "800",
    color: "#334155",
  },
  feedErrorText: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: "#94A3B8",
    textAlign: "center",
  },
  feedErrorBtn: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: PRIMARY,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 14,
  },
  feedErrorBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  agendaCard: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "#F0DFDB",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  agendaCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  agendaCardBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#F6E7E3",
    color: PRIMARY,
    fontSize: 11,
    fontWeight: "800",
  },
  agendaCardCount: {
    fontSize: 11,
    color: "#8A94A6",
    fontWeight: "700",
  },
  agendaCardTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 8,
  },
  agendaCardDescription: {
    fontSize: 13,
    lineHeight: 20,
    color: "#6B7280",
  },
  agendaCardFooter: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  agendaCardFooterText: {
    fontSize: 13,
    fontWeight: "800",
    color: PRIMARY,
  },
  skeletonBlock: {
    backgroundColor: "#E9EDF3",
    borderRadius: 12,
  },
  discoverWrap: {
    paddingHorizontal: 0,
    paddingBottom: 160,
    paddingTop: 0,
  },
  avatarFallbackBase: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEF1F5",
  },
  avatarFallbackTextBase: {
    color: "#667085",
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  appointmentHighlightCard: {
    marginHorizontal: 16,
    marginTop: 0,
    marginBottom: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#ECEEF2",
    borderRadius: 24,
    padding: 14,
    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  appointmentHighlightTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  appointmentHighlightEyebrow: {
    color: "#8A94A6",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  appointmentHighlightBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  appointmentHighlightAvatarWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#FFF4ED",
    borderWidth: 1,
    borderColor: "#F3DED2",
  },
  appointmentHighlightAvatar: {
    width: "100%",
    height: "100%",
  },
  appointmentHighlightAvatarText: {
    fontSize: 13,
  },
  appointmentHighlightName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 3,
  },
  appointmentHighlightDate: {
    fontSize: 12,
    fontWeight: "700",
    color: "#A34A38",
    marginBottom: 4,
  },
  appointmentHighlightHint: {
    fontSize: 11,
    lineHeight: 17,
    color: "#667085",
  },
  tasksHeader: {
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  tasksTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1f2937",
    marginBottom: 12,
  },
  taskFrequencyTabs: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: "#f1e7e3",
    padding: 6,
    borderRadius: 18,
  },
  taskFreqBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: "center",
  },
  taskFreqBtnActive: {
    backgroundColor: "#000000",
  },
  taskFreqText: {
    color: "#6b4a3f",
    fontWeight: "700",
    fontSize: 13,
  },
  taskFreqTextActive: {
    color: "#fff",
  },
  dayRow: {
    marginTop: 14,
  },
  dayPill: {
    width: 64,
    height: 86,
    borderRadius: 18,
    backgroundColor: "#f5efec",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  dayPillActive: {
    backgroundColor: "#000000",
  },
  dayLabel: {
    fontSize: 11,
    color: "#7b5b52",
    fontWeight: "700",
    marginBottom: 6,
  },
  dayLabelActive: {
    color: "#fff",
  },
  dayNumber: {
    fontSize: 18,
    color: "#1f2937",
    fontWeight: "800",
  },
  dayNumberActive: {
    color: "#fff",
  },
  progressCard: {
    marginTop: 16,
    backgroundColor: "#FFF7F3",
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: "#EEDFD6",
  },
  progressTitle: {
    color: PRIMARY,
    fontWeight: "800",
    textTransform: "uppercase",
    fontSize: 12,
    marginBottom: 6,
  },
  progressValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#2f1d1a",
    marginBottom: 10,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#f7f3f1",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: PRIMARY,
  },
  progressHint: {
    marginTop: 10,
    color: "#7b5b52",
    fontSize: 12,
  },
  greetingRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  greetingTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#101A35",
    letterSpacing: -0.4,
  },
  greetingRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bellCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#F3ECE9",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#A77462",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  avatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  avatarSmallImg: {
    width: "100%",
    height: "100%",
  },
  psychComplaintsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  psychComplaintsTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1f2937",
  },
  psychBadge: {
    backgroundColor: "#f1e7e3",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  psychBadgeText: {
    color: PRIMARY,
    fontWeight: "700",
    fontSize: 12,
  },
  psychComplaintCard: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 16,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  psychTag: {
    alignSelf: "flex-start",
    backgroundColor: "#f8e7e1",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 8,
  },
  psychTagText: {
    color: PRIMARY,
    fontWeight: "800",
    fontSize: 11,
    letterSpacing: 0.6,
  },
  psychComplaintTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1f2937",
    marginBottom: 8,
  },
  psychMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
  },
  psychMetaText: {
    color: "#9ca3af",
    fontSize: 12,
  },
  psychOfferRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#f7f1ee",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  psychOfferAvatars: {
    flexDirection: "row",
  },
  psychOfferAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#dfe7f2",
    marginRight: -6,
    borderWidth: 1,
    borderColor: "#fff",
  },
  psychOfferText: {
    color: PRIMARY,
    fontWeight: "700",
    flex: 1,
  },
  psychOfferBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 18,
    paddingVertical: 12,
    alignItems: "center",
  },
  psychOfferBtnText: {
    color: "#fff",
    fontWeight: "700",
  },
  storyRow: {
    marginTop: 8,
    marginBottom: 0,
  },
  storyRowContent: {
    paddingRight: 16,
    paddingTop: 0,
  },
  storyItem: {
    marginRight: 9,
    alignItems: "center",
    width: 90,
  },
  storySkeletonCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
  },
  storySkeletonLabel: {
    width: 62,
    height: 10,
    borderRadius: 999,
    marginTop: 8,
  },
  storyGradientShell: {
    width: 90,
    height: 90,
    borderRadius: 45,
    overflow: "hidden",
    position: "relative",
  },
  storyGradientSvg: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  storyGradientInner: {
    position: "absolute",
    top: 4,
    left: 4,
    right: 4,
    bottom: 4,
    borderRadius: 41,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  storyAvatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  storyAvatarAdd: {
    backgroundColor: "#F2F2F2",
  },
  storyAvatarImg: {
    width: "100%",
    height: "100%",
  },
  storyAvatarMuted: {
    opacity: 0.4,
  },
  storyAvatarText: {
    fontSize: 24,
    fontWeight: "900",
    color: PRIMARY,
    letterSpacing: -0.6,
  },
  storyAddButton: {
    position: "absolute",
    right: 8,
    bottom: 26,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    zIndex: 3,
  },
  storyName: {
    marginTop: 6,
    fontSize: 10,
    color: "#50535F",
    fontWeight: "500",
    maxWidth: 84,
    textAlign: "center",
  },
  storySectionCard: {
    marginTop: 0,
    paddingLeft: 16,
    paddingBottom: 2,
    backgroundColor: "#FFFFFF",
  },
  feedTabsStickyWrap: {
    backgroundColor: "#FFFFFF",
    paddingTop: 6,
    paddingBottom: 6,
    zIndex: 25,
  },
  feedTabsWrap: {
    marginHorizontal: 16,
    flexDirection: "row",
    backgroundColor: "#F7F8FA",
    borderRadius: 18,
    padding: 4,
    gap: 4,
  },
  feedTabButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    minHeight: 38,
    paddingHorizontal: 8,
  },
  feedTabButtonActive: {
    backgroundColor: "#000000",
  },
  feedTabText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#7E8797",
  },
  feedTabTextActive: {
    color: "#FFFFFF",
  },
  feedSectionHeader: {
    marginTop: 10,
    marginBottom: 2,
    paddingHorizontal: 32,
  },
  feedSkeletonWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 14,
  },
  feedSkeletonCard: {
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#ECEFF4",
    padding: 14,
  },
  feedSkeletonHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  feedSkeletonAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  feedSkeletonHeaderText: {
    flex: 1,
    gap: 8,
  },
  feedSkeletonMedia: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 18,
  },
  feedSkeletonFooter: {
    marginTop: 14,
    gap: 8,
  },
  feedSkeletonLineLg: {
    width: "82%",
    height: 12,
    borderRadius: 999,
  },
  feedSkeletonLineMd: {
    width: "56%",
    height: 11,
    borderRadius: 999,
  },
  feedSkeletonLineSm: {
    width: "34%",
    height: 10,
    borderRadius: 999,
  },
  feedInlineLoader: {
    marginTop: 18,
    marginBottom: 10,
  },
  taskSkeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    width: "100%",
  },
  taskSkeletonCheck: {
    width: 28,
    height: 28,
    borderRadius: 8,
  },
  taskSkeletonTitle: {
    width: "62%",
    height: 13,
    borderRadius: 999,
    marginBottom: 8,
  },
  taskSkeletonText: {
    width: "88%",
    height: 11,
    borderRadius: 999,
  },
  offerSkeletonTitle: {
    width: "48%",
    height: 14,
    borderRadius: 999,
    marginBottom: 12,
  },
  offerSkeletonText: {
    width: "92%",
    height: 11,
    borderRadius: 999,
    marginBottom: 8,
  },
  offerSkeletonTextShort: {
    width: "58%",
    height: 11,
    borderRadius: 999,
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
    width: "0%",
    height: "100%",
    backgroundColor: "#fff",
  },
  storyProgressFillDone: {
    width: "100%",
  },
  storyProgressFillActive: {
    width: "45%",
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
    backgroundColor: "rgba(0,0,0,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 12,
    paddingBottom: 14,
  },
  storyMenuCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 24,
    paddingTop: 8,
    paddingBottom: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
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
  postAvatarText: {
    fontSize: 13,
  },
  postMetaWrap: {
    flex: 1,
    minWidth: 0,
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
  postName: {
    fontWeight: "800",
    color: "#111827",
    fontSize: 14,
    lineHeight: 17,
    letterSpacing: -0.2,
    flexShrink: 1,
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
  imageViewerOverlay: {
    flex: 1,
    backgroundColor: "rgba(8,10,16,0.96)",
  },
  imageViewerHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 3,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  imageViewerCloseBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  imageViewerCounterPill: {
    minWidth: 62,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  imageViewerCounterSpacer: {
    width: 42,
    height: 42,
  },
  imageViewerCounterText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  imageViewerPager: {
    flex: 1,
  },
  imageViewerPagerContent: {
    alignItems: "center",
  },
  imageViewerPage: {
    width: SCREEN.width,
    height: SCREEN.height,
    alignItems: "center",
    justifyContent: "center",
  },
  imageViewerPinchWrap: {
    width: SCREEN.width,
    height: SCREEN.height,
    alignItems: "center",
    justifyContent: "center",
  },
  imageViewerTapTarget: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  imageViewerImage: {
    width: SCREEN.width,
    height: SCREEN.height * 0.84,
  },
  imageViewerDotsWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  imageViewerDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  imageViewerDotActive: {
    width: 20,
    backgroundColor: "#ffffff",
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
    letterSpacing: 0,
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
  specialPostWrap: {
    marginBottom: 8,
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
  bookNoteKind: {
    color: "#8A8F9C",
    fontSize: 12,
    lineHeight: 17,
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
  fab: {
    position: "absolute",
    right: 16,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 15,
    zIndex: 1001,
  },
  fabHeartWrap: {
    position: "absolute",
    right: 22,
    zIndex: 1001,
  },
  fabHeartButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F3DED3",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  fabTouch: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  fabMenuRoot: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
  },
  fabMenuBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(15,23,42,0.12)",
  },
  fabOpenCenterWrap: {
    position: "absolute",
    right: 16,
    width: 58,
    height: 58,
    zIndex: 1003,
    elevation: 20,
  },
  fabOpenCenter: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 16,
  },
  fabStackWrap: {
    position: "absolute",
    right: 16,
    alignItems: "flex-end",
    zIndex: 1002,
    elevation: 18,
  },
  fabStackItem: {
    marginBottom: 10,
  },
  fabStackButton: {
    width: 188,
    height: 76,
    paddingVertical: 10,
    paddingHorizontal: 9,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#111827",
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  fabStackIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF3EC",
  },
  fabStackIconImage: {
    width: 34,
    height: 34,
  },
  fabStackTextBlock: {
    flex: 1,
    minHeight: 42,
    justifyContent: "center",
    alignItems: "center",
  },
  fabStackLabel: {
    color: "#1F2937",
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  fabStackSubtitle: {
    marginTop: 2,
    color: "#7C8796",
    fontSize: 12,
    lineHeight: 15,
    fontWeight: "500",
    textAlign: "center",
  },
  heartOverlay: {
    flex: 1,
    backgroundColor: "rgba(255,250,247,0.74)",
  },
  heartOverlayBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  heartOverlayContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  heartAura: {
    position: "absolute",
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: "#FDE9DE",
  },
  heartModalCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 28,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F4E2D8",
    paddingHorizontal: 24,
    paddingVertical: 28,
    alignItems: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  heartModalIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  heartModalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1F2937",
    marginBottom: 8,
    textAlign: "center",
  },
  heartModalText: {
    fontSize: 14,
    lineHeight: 22,
    color: "#7A8598",
    textAlign: "center",
  },
  heartModalDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 18,
  },
  heartModalDot: {
    width: 9,
    height: 9,
    borderRadius: 999,
    backgroundColor: PRIMARY,
  },
  heartModalQuote: {
    marginTop: 18,
    fontSize: 13,
    lineHeight: 21,
    color: "#5F6675",
    textAlign: "center",
    fontStyle: "italic",
  },
  commentOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  commentBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  commentSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 18,
    position: "absolute",
    height: COMMENT_SHEET_HEIGHT,
    left: 0,
    right: 0,
    bottom: 0,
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
  commentList: {
    paddingTop: 10,
    paddingBottom: 150,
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
  storyViewerListItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  storyViewerListAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#f1e7e3",
  },
  storyViewerAvatarWrap: {
    width: 42,
    height: 42,
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  storyViewerLikedBadge: {
    position: "absolute",
    right: -1,
    bottom: -1,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: PRIMARY,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  storyViewerListAvatarText: {
    fontSize: 12,
  },
  storyViewerListCopy: {
    flex: 1,
    minWidth: 0,
  },
  storyViewerListName: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "700",
  },
  storyViewerListMeta: {
    marginTop: 2,
    color: "#6B7280",
    fontSize: 12,
  },
  commentItem: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 8,
  },
  commentAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#f1e7e3",
  },
  commentAvatarText: {
    fontSize: 10,
  },
  commentContent: {
    flex: 1,
  },
  commentName: {
    fontWeight: "700",
    color: "#1f2937",
    marginBottom: 2,
  },
  commentBody: {
    color: "#374151",
    lineHeight: 18,
  },
  storyCommentMeta: {
    marginTop: 4,
    color: "#9CA3AF",
    fontSize: 12,
    fontWeight: "500",
  },
  commentReply: {
    marginTop: 8,
    alignSelf: "flex-start",
    color: PRIMARY,
    fontWeight: "700",
    fontSize: 12,
    backgroundColor: "#fff3ee",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  replyList: {
    marginTop: 8,
    gap: 8,
  },
  replyItem: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    padding: 8,
  },
  replyAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#f1e7e3",
  },
  replyAvatarText: {
    fontSize: 9,
  },
  replyContent: {
    flex: 1,
  },
  commentComposerWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    gap: 8,
  },
  storyComposerWrap: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#EEF0F3",
    backgroundColor: "#FFFFFF",
  },
  replyBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f8f1ee",
    borderWidth: 1,
    borderColor: "#f3dfd7",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  replyBannerLeft: {
    flex: 1,
    marginRight: 8,
  },
  replyBannerLabel: {
    color: PRIMARY,
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 2,
  },
  replyBannerText: {
    color: "#6b7280",
    fontSize: 12,
  },
  replyBannerClose: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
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
  ownStoryAlertOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.36)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  ownStoryAlertCard: {
    width: "100%",
    maxWidth: 330,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 18,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 12,
  },
  ownStoryAlertIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  ownStoryAlertTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#2F1B14",
    marginBottom: 8,
    textAlign: "center",
  },
  ownStoryAlertMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: "#6B4A3F",
    textAlign: "center",
    marginBottom: 18,
  },
  ownStoryPrimaryButton: {
    width: "100%",
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  ownStoryPrimaryButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  ownStorySecondaryButton: {
    width: "100%",
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: "#FFF3EE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  ownStorySecondaryButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: PRIMARY,
  },
  ownStoryGhostButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  ownStoryGhostButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#8C6A5B",
  },
  reportOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  postMenuOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  postMenuCard: {
    width: "100%",
    maxWidth: 296,
    backgroundColor: "#fff",
    borderRadius: 24,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#F1E3DA",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 12,
  },
  postMenuTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#6b7280",
    textAlign: "center",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 8,
  },
  postMenuItem: {
    minHeight: 48,
    paddingHorizontal: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  postMenuItemText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
  },
  postMenuDangerText: {
    color: "#dc2626",
  },
  postMenuCancel: {
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    marginTop: 6,
    paddingTop: 14,
  },
  postMenuCancelText: {
    fontSize: 14,
    fontWeight: "700",
    color: PRIMARY,
  },
  reportCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
  },
  reportTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937",
    marginBottom: 6,
  },
  reportHint: {
    color: "#6b7280",
    fontSize: 12,
    marginBottom: 10,
  },
  reportInput: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 12,
    padding: 10,
    color: "#111827",
    marginBottom: 12,
  },
  reportActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  reportCancel: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#f1e7e3",
  },
  reportCancelText: {
    color: PRIMARY,
    fontWeight: "700",
  },
  reportSend: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: PRIMARY,
  },
  reportSendText: {
    color: "#fff",
    fontWeight: "700",
  },
});
