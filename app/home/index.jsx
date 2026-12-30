import { floatingNavigationLayout } from "../src/lib/floatingNavigationLayout";
import MainTabRedirect from "../components/MainTabRedirect";
import PostOwnerMenuItems from "../components/PostOwnerMenuItems";
import { requestFailureMessage } from "../src/lib/requestFailure";
import { agendaCategoryLabel } from "../src/lib/agendaPresentation";
import HomeRoomHighlight from "../components/HomeRoomHighlight";
import StoryEntryButton from "../../modules/stories/navigation/StoryEntryButton";
import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { applyRepostFeedEvent } from "../src/lib/repostFeedUpdate";
import AgendaGazette from "../components/feed/AgendaGazette";
import { setCreateButtonHidden } from "../src/lib/floatingButtons";
import FeedSkeleton from "../components/feed/FeedSkeleton";
import { HEADER_BUTTON_SHAPE } from "../src/theme/header";
import MenuBottomSheet from "../components/MenuBottomSheet";
import { openReportPage } from "../src/lib/reportNavigation";
import FeedPostCard from "../components/FeedPostCard";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { getAblyClient } from "../src/services/ablyClient";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import { subscribeReposts } from "../src/services/reposts";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useNavigation } from "../src/lib/safeNavigation";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { activatePostAudio, onPlaybackStatus, stopAndRemoveAudioPlayer } from "../src/lib/audioCompat";
import { seekPostAudioPlayer } from "../src/lib/seekablePostAudio";
import { router, useLocalSearchParams, usePathname } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Dimensions, Image, PanResponder, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { Image as ExpoImage } from "expo-image";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { State as GestureState, PinchGestureHandler } from "react-native-gesture-handler";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppAlert from "../components/AppAlert";
import ProfilePostTabs from "../components/ProfilePostTabs";
import AvatarQuickActionsModal from "../components/AvatarQuickActionsModal";
import PostLikersSheet from "../components/PostLikersSheet";
import CommentsSheet from "../components/comments/CommentsSheet";
import { getAvatarInitials } from "../src/lib/avatar";
import apiClient from "../src/lib/apiClient";
import { queryClient } from "../src/lib/queryClient";
import { fetchConversationRequests, fetchConversations, fetchCurrentUser, fetchUnreadSummary } from "../src/services/directMessages";
import { saveArchivedPost } from "../src/services/archivedPosts";
import { notificationSnapshot, refreshNotifications, subscribeNotifications } from "../src/services/notificationSync";
import { profileQueryOptions } from "../src/services/queryOptions";
import { useUserBlocksQuery } from "../src/hooks/useAppQueries";
import { DEFAULT_HEART_MESSAGES } from "../src/constants/heartMessages";
import { getAppointmentStart, isAppointmentCancelled, isAppointmentCompleted } from "../src/lib/appointmentDateTime";
import { filterBlockedPosts } from "../src/lib/blockedUsers";
import { blendFollowing, followingCandidates, rememberSeen } from "../src/lib/followingBlend";
import { fetchAgendas } from "../src/services/appData";
const PRIMARY = "#A34A38";
const IOS_MARKETPLACE_DISABLED = Platform.OS === "ios";
const SCREEN = Dimensions.get("window");
const POST_IMAGE_WIDTH = SCREEN.width - 36;
const POST_MEDIA_THUMB_WIDTH = (POST_IMAGE_WIDTH - 4) / 3;
const COMMENT_SHEET_HEIGHT = SCREEN.height * 0.72;
const POSTS_PAGE_SIZE = 10;
const FOLLOWING_PAGE_SIZE = 20;
// Takip edilenler gecikirse Kesfet en cok bu kadar bekler, sonra onlarsiz acilir.
const FOLLOWING_WAIT_MS = 800;
const followingSeenKey = uid => `home_following_seen_v1:${uid}`;
const NOTIFICATIONS_UNREAD_KEY = "duyona.notifications.unread.v1";
const AUDIO_WAVE_BARS = [10, 18, 24, 15, 32, 20, 26, 12, 30, 22, 14, 28, 17, 12, 21, 35, 18, 14, 26, 31, 19, 11, 22, 28, 17, 13, 33, 20, 12, 26, 19, 29, 17, 23, 14, 20];
const resolveUsernameValue = entity => String(entity?.username || entity?.user_name || entity?.userName || entity?.screen_name || entity?.handle || entity?.nick_name || entity?.nickname || "").trim().replace(/^@+/, "");
const formatAudioClock = value => {
  const n = Number(value || 0);
  const total = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min}:${String(sec).padStart(2, "0")}`;
};
const formatDateKey = date => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};
const getUpcomingAppointment = (appointments = []) => {
  const now = new Date();
  return [...appointments].filter(item => {
    if (!item || isAppointmentCancelled(item) || isAppointmentCompleted(item)) return false;
    const start = getAppointmentStart(item);
    if (!start) return false;
    const diffMinutes = Math.floor((start.getTime() - now.getTime()) / 60000);
    return diffMinutes >= -30;
  }).sort((a, b) => {
    const aTime = new Date(`${a.date}T${a.start_time}`).getTime();
    const bTime = new Date(`${b.date}T${b.start_time}`).getTime();
    return aTime - bTime;
  })[0] || null;
};
function SkeletonBlock({
  style,
  animatedStyle
}) {
  return <Animated.View style={[styles.skeletonBlock, animatedStyle, style]} />;
}
const HOME_ACTIONS = [{
  key: "search",
  icon: "search-outline",
  label: "Ara",
  accent: "#475467",
  onPress: () => router.push("/discover")
}, {
  key: "notifications",
  icon: "notifications-outline",
  label: "Bildirimler",
  accent: "#2563EB",
  onPress: () => router.push("/notifications")
}, {
  key: "messages",
  icon: "paper-plane-outline",
  label: "Mesajlar",
  accent: "#0F766E",
  onPress: () => router.push("/messages")
}];
const HEADER_LOGO = require("../../image.png");
function AvatarFallback({
  uri,
  label,
  style,
  imageStyle,
  textStyle,
  fallbackStyle
}) {
  if (uri) {
    return <ExpoImage source={{
      uri
    }} style={[style, imageStyle]} cachePolicy="memory-disk" recyclingKey={uri} transition={120} />;
  }
  return <View style={[style, styles.avatarFallbackBase, fallbackStyle]}>
      <Text style={[styles.avatarFallbackTextBase, textStyle]}>
        {getAvatarInitials(label)}
      </Text>
    </View>;
}
const normalizeFeedPost = post => ({
  ...post,
  caption: String(post?.caption ?? post?.content ?? "").trim(),
  likes_count: Number(post?.likes_count ?? post?.like_count ?? 0),
  comments_count: Number(post?.comments_count ?? post?.comment_count ?? post?.commentsCount ?? post?.commentCount ?? (Array.isArray(post?.comments) ? post.comments.length : undefined) ?? (Array.isArray(post?.comments?.data) ? post.comments.data.length : undefined) ?? 0),
  saves_count: Number(post?.saves_count ?? post?.save_count ?? 0),
  liked_by_me: Boolean(post?.liked_by_me ?? post?.liked ?? false),
  saved_by_me: Boolean(post?.saved_by_me ?? post?.saved ?? false),
  created_at: post?.created_at || post?.post_time || post?.updated_at || null,
  updated_at: post?.updated_at || post?.created_at || post?.post_time || null,
  images: Array.isArray(post?.images) ? post.images : []
});
export default function HomeTasksScreen({ embedded = false } = {}) {
  return embedded ? <HomeTasksScreenContent embedded /> : <MainTabRedirect tab="Grid" />;
}


// Saate gore degisen selamlama sozleri.
const HEADER_GREETINGS = [
  { from: 6, to: 12, texts: ["Günaydın", "Güzel bir sabah", "Güne hoş geldin", "Bugün nasılsın"] },
  { from: 12, to: 18, texts: ["İyi günler", "Günün nasıl", "Merhaba", "Bir nefes al"] },
  { from: 18, to: 22, texts: ["İyi akşamlar", "Günün nasıldı", "Hoş geldin", "Biraz dinlen"] },
  { from: 22, to: 6, texts: ["İyi geceler", "Geç oldu", "Huzurlu geceler", "Uyku tutmadı mı"] },
];
const QUESTIONS = ["Bugün nasılsın", "Günün nasıl", "Günün nasıldı", "Uyku tutmadı mı"];

function pickHeaderGreeting(firstName) {
  const hour = new Date().getHours();
  const slot = HEADER_GREETINGS.find(({ from, to }) => (from < to ? hour >= from && hour < to : hour >= from || hour < to));
  const text = slot.texts[Math.floor(Math.random() * slot.texts.length)];
  const mark = QUESTIONS.includes(text) ? "?" : "";
  return firstName ? `${text}, ${firstName}${mark}` : `${text}${mark}`;
}

function HomeHeaderGreeting({ user }) {
  // Ad kucuk harfle kayitliysa bas harfi buyut (i -> İ).
  const realName = String(user?.full_name || user?.name || "").trim().split(/\s+/, 1)[0];
  const firstName = realName
    ? (realName[0] === "i" ? "İ" : realName[0].toUpperCase()) + realName.slice(1)
    : String(user?.username || "").trim();
  const [greeting, setGreeting] = useState(null);
  const opacity = useRef(new Animated.Value(1)).current;
  const shift = useRef(new Animated.Value(0)).current;

  // Sayfa acilinca selamlama 5 sn gorunur, sonra "Duyona"da kalir.
  useFocusEffect(useCallback(() => {
    let timer = null;
    let reduceMotion = false;
    const animate = (toValue, duration) => Animated.timing(opacity, {
      toValue, duration, useNativeDriver: Platform.OS !== "web", isInteraction: false,
    });
    const slide = (toValue, duration) => Animated.timing(shift, {
      toValue, duration, useNativeDriver: Platform.OS !== "web", isInteraction: false,
    });
    // Selamlama yukari kayip solar, yerine "Duyona" gelir. Hareket azaltma aciksa aninda degisir.
    const showBrand = () => {
      if (reduceMotion) {
        setGreeting(null);
        return;
      }
      Animated.parallel([animate(0, 180), slide(-10, 180)]).start(({ finished }) => {
        if (!finished) return;
        setGreeting(null);
        shift.setValue(10);
        Animated.parallel([animate(1, 260), slide(0, 260)]).start();
      });
    };
    const syncAppState = state => {
      clearTimeout(timer);
      shift.stopAnimation();
      shift.setValue(0);
      opacity.stopAnimation();
      opacity.setValue(1);
      if (state !== "active") return;
      setGreeting(pickHeaderGreeting(firstName));
      timer = setTimeout(showBrand, 5000);
    };
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", value => { reduceMotion = value; });
    AccessibilityInfo.isReduceMotionEnabled().then(value => { reduceMotion = value; }).catch(() => {});
    const appState = AppState.addEventListener("change", syncAppState);
    syncAppState(AppState.currentState || "active");
    return () => {
      clearTimeout(timer);
      opacity.stopAnimation();
      shift.stopAnimation();
      appState.remove();
      motion.remove();
    };
  }, [firstName, opacity, shift]));

  return (
    <Animated.View style={[styles.heroBrandSlot, { opacity, transform: [{ translateY: shift }] }]}>
      <Text style={[styles.heroBrandText, greeting && styles.heroGreetingText]} allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit>
        {greeting || "Duyona"}
      </Text>
    </Animated.View>
  );
}

function HomeTasksScreenContent() {
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const floatingActions = floatingNavigationLayout({width:SCREEN.width,bottomInset:insets.bottom,platform:Platform.OS,hasBottomBar:true});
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
  useEffect(() => subscribeReposts(event => {
    if (event.createdPost) {
      setPosts(prev => [event.createdPost, ...prev.filter(item => String(item.id) !== String(event.createdPost.id))]);
      return;
    }
    if (!event.data) return;
    setPosts(prev => applyRepostFeedEvent(prev, event, currentUserIdRef.current));
  }), []);
  const [postsPage, setPostsPage] = useState(1);
  const [postsHasMore, setPostsHasMore] = useState(true);
  const [postsLoadingMore, setPostsLoadingMore] = useState(false);
  const [agendas, setAgendas] = useState([]);
  const [agendasLoading, setAgendasLoading] = useState(false);
  const [notificationHasUnread, setNotificationHasUnread] = useState(() => notificationSnapshot().unreadCount > 0);
  const [messageHasUnread, setMessageHasUnread] = useState(false);
  const [upcomingAppointment, setUpcomingAppointment] = useState(null);
  const [offerForms, setOfferForms] = useState({});
  const [highlightTaskId, setHighlightTaskId] = useState(null);
  const [alert, setAlert] = useState({
    visible: false,
    title: "",
    message: ""
  });
  const [activePost, setActivePost] = useState(null);
  const [postMenuOpen, setPostMenuOpen] = useState(false);
  const [postMenuPost, setPostMenuPost] = useState(null);
  const [postMenuBusy, setPostMenuBusy] = useState(false);
  const [feedFilter, setFeedFilter] = useState("discover");
  const feedFilterRef = useRef("discover");
  // Kesfet aralarina konan takip edilen gonderileri ve kullanicinin gordukleri.
  const followingRef = useRef({ uid: 0, posts: [], seen: new Set() });
  const feedViewportRef = useRef({ y: 0, height: 0 });
  const {
    data: blockedUsersQueryData
  } = useUserBlocksQuery();
  const blockedUsers = blockedUsersQueryData ?? [];
  useEffect(() => {
    setPosts(prev => filterBlockedPosts(prev, blockedUsers));
  }, [blockedUsers]);
  const [likesOpen, setLikesOpen] = useState(false);
  const [commentPostId, setCommentPostId] = useState(null);
  const closeComments = useCallback(() => setCommentPostId(null), []);
  const [likesPostId, setLikesPostId] = useState(null);
  const [heartModalOpen, setHeartModalOpen] = useState(false);
  const [heartModalPhase, setHeartModalPhase] = useState("loading");
  const [heartMessages, setHeartMessages] = useState(DEFAULT_HEART_MESSAGES);
  const [activeHeartMessage, setActiveHeartMessage] = useState(DEFAULT_HEART_MESSAGES[0] || null);
  const [avatarQuickActionsProfile, setAvatarQuickActionsProfile] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [imageViewer, setImageViewer] = useState({
    visible: false,
    urls: [],
    index: 0
  });
  const [imageViewerZoomed, setImageViewerZoomed] = useState(false);
  const [imageViewerPinching, setImageViewerPinching] = useState(false);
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
  const soundUrlRef = useRef(null);
  const appStateRef = useRef(AppState.currentState);
  const [playingPostId, setPlayingPostId] = useState(null);
  const [playingPostElapsedSec, setPlayingPostElapsedSec] = useState(0);
  const [playingPostDurationSec, setPlayingPostDurationSec] = useState(0);
  const [audioSeekPreview, setAudioSeekPreview] = useState({
    postId: null,
    elapsedSec: 0
  });
  const audioPostLayoutsRef = useRef({});
  const playingPostIdRef = useRef(null);
  const currentUserIdRef = useRef(null);
  const lastHeartMessageTextRef = useRef(DEFAULT_HEART_MESSAGES[0]?.text || "");
  const discoverScrollRef = useRef(null);
  const psychologistDiscoverScrollRef = useRef(null);
  const offersScrollRef = useRef(null);
  const tasksScrollRef = useRef(null);
  const skeletonPulse = useRef(new Animated.Value(0.55)).current;
  const heartAuraScale = useRef(new Animated.Value(1)).current;
  const heartAuraOpacity = useRef(new Animated.Value(0.22)).current;
  const heartCardFloat = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([Animated.timing(skeletonPulse, {
      toValue: 1,
      duration: 850,
      useNativeDriver: true
    }), Animated.timing(skeletonPulse, {
      toValue: 0.55,
      duration: 850,
      useNativeDriver: true
    })]));
    loop.start();
    return () => {
      loop.stop();
    };
  }, [skeletonPulse]);
  const skeletonAnimatedStyle = useMemo(() => ({
    opacity: skeletonPulse
  }), [skeletonPulse]);
  const heartDotAnims = useRef([new Animated.Value(0.35), new Animated.Value(0.35), new Animated.Value(0.35)]).current;
  const imageViewerScale = Animated.multiply(imageViewerBaseScale, imageViewerPinchScale);
  const imageViewerPinchEvent = useMemo(() => Animated.event([{
    nativeEvent: {
      scale: imageViewerPinchScale
    }
  }], {
    useNativeDriver: true
  }), [imageViewerPinchScale]);
  const showAlert = (title, message) => setAlert({
    visible: true,
    title,
    message
  });
  const pickRandomHeartMessage = useCallback((items = heartMessages) => {
    const pool = Array.isArray(items) ? items.filter(item => String(item?.text || "").trim().length > 0) : [];
    if (!pool.length) {
      return DEFAULT_HEART_MESSAGES[0] || null;
    }
    const previousText = lastHeartMessageTextRef.current;
    const nextPool = pool.length > 1 ? pool.filter(item => item.text !== previousText) : pool;
    const source = nextPool.length ? nextPool : pool;
    const nextItem = source[Math.floor(Math.random() * source.length)] || pool[0];
    lastHeartMessageTextRef.current = nextItem?.text || "";
    return nextItem;
  }, [heartMessages]);
  useEffect(() => {
    let cancelled = false;
    const loadHeartMessages = async () => {
      try {
        const {
          data
        } = await apiClient.get("/site-content");
        const incoming = Array.isArray(data?.content?.kalp_icerikleri) ? data.content.kalp_icerikleri.map(item => ({
          category: String(item?.category || "").trim(),
          text: String(item?.text || "").trim()
        })).filter(item => item.text.length > 0) : [];
        if (!cancelled && incoming.length) {
          setHeartMessages(incoming);
          const initialMessage = incoming[Math.floor(Math.random() * incoming.length)] || incoming[0];
          lastHeartMessageTextRef.current = initialMessage?.text || "";
          setActiveHeartMessage(initialMessage);
        }
      } catch {
        // varsayilan havuzla devam et
      }
    };
    // Kalp mesajlari ilk ekrani yarismasin: akistan sonra yukle
    const heartTimer = setTimeout(loadHeartMessages, 2500);
    return () => {
      cancelled = true;
      clearTimeout(heartTimer);
    };
  }, []);
  useEffect(() => subscribeNotifications(() => setNotificationHasUnread(notificationSnapshot().unreadCount > 0)), []);
  const refreshNotificationDot = useCallback(() => refreshNotifications(), []);
  const refreshMessageUnread = useCallback(async () => {
    try {
      // Hafif uc varsa onu kullan; yoksa (eski sunucu) asagidaki liste yontemine dus.
      const quickUnread = await fetchUnreadSummary();
      if (quickUnread !== null) {
        setMessageHasUnread(quickUnread);
        return;
      }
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
      const [conversations, requests] = await Promise.all([fetchConversations(activeUserId), fetchConversationRequests(activeUserId)]);
      const hasUnread = [...conversations, ...requests].some(item => Number(item?.unreadCount || 0) > 0);
      setMessageHasUnread(hasUnread);
    } catch {
      // sessiz
    }
  }, [user?.id]);
  useFocusEffect(useCallback(() => {
    let channel;
    const refresh = () => {
      if (AppState.currentState === "active") refreshMessageUnread();
    };
    const userId = user?.id || currentUserIdRef.current;
    if (userId) {
      try {
        channel = getAblyClient()?.channels.get(`dm:user:${userId}`);
        channel?.subscribe("conversation.updated", refresh).catch(() => {});
      } catch {}
    }
    // Acilista akis once yuklensin: ilk rozet kontrolu gecikmeli. Anlik guncelleme Ably
    // olayindan gelir; yoklama araligi 5 sn -> 10 sn (her tur 2 agir sohbet listesi sorgusu).
    const firstTimer = setTimeout(refresh, 2000);
    const timer = setInterval(refresh, 10000);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") refresh();
    });
    return () => {
      clearTimeout(firstTimer);
      clearInterval(timer);
      subscription.remove();
      channel?.unsubscribe("conversation.updated", refresh);
    };
  }, [refreshMessageUnread, user?.id]));
  const resetImageViewerZoom = useCallback(() => {
    imageViewerLastScaleRef.current = 1;
    imageViewerBaseScale.setValue(1);
    imageViewerPinchScale.setValue(1);
    imageViewerTranslateY.setValue(0);
    setImageViewerZoomed(false);
    setImageViewerPinching(false);
  }, [imageViewerBaseScale, imageViewerPinchScale, imageViewerTranslateY]);
  const setImageViewerPagerScrollEnabled = useCallback(enabled => {
    imageViewerScrollRef.current?.setNativeProps?.({
      scrollEnabled: enabled
    });
  }, []);
  const scrollCurrentHomeToTop = useCallback(() => {
    if (user?.role === "psychologist") {
      psychologistDiscoverScrollRef.current?.scrollTo?.({
        y: 0,
        animated: true
      });
      return;
    }
    if (homeTab === "discover") {
      discoverScrollRef.current?.scrollTo?.({
        y: 0,
        animated: true
      });
      return;
    }
    if (homeTab === "offers") {
      offersScrollRef.current?.scrollTo?.({
        y: 0,
        animated: true
      });
      return;
    }
    tasksScrollRef.current?.scrollTo?.({
      y: 0,
      animated: true
    });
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
  const closeImageViewer = useCallback((options = {}) => {
    setImageViewer(prev => ({
      ...prev,
      visible: false
    }));
    setImageViewerPagerScrollEnabled(true);
    if (options?.preserveTranslate) {
      setTimeout(() => {
        resetImageViewerZoom();
      }, 280);
      return;
    }
    resetImageViewerZoom();
  }, [resetImageViewerZoom, setImageViewerPagerScrollEnabled]);
  const openImageViewer = useCallback((urls, index = 0) => {
    const cleanedUrls = (Array.isArray(urls) ? urls : []).filter(Boolean);
    if (!cleanedUrls.length) return;
    resetImageViewerZoom();
    setImageViewerPagerScrollEnabled(true);
    setImageViewer({
      visible: true,
      urls: cleanedUrls,
      index: Math.max(0, Math.min(cleanedUrls.length - 1, Number(index) || 0))
    });
  }, [resetImageViewerZoom, setImageViewerPagerScrollEnabled]);
  const handleImageViewerPinchStateChange = useCallback(event => {
    const {
      state,
      oldState,
      scale
    } = event.nativeEvent || {};
    if (state === GestureState.BEGAN || state === GestureState.ACTIVE) {
      setImageViewerPinching(true);
      setImageViewerPagerScrollEnabled(false);
    }
    if (oldState === GestureState.ACTIVE) {
      const nextScale = Math.max(1, Math.min(4, imageViewerLastScaleRef.current * Number(scale || 1)));
      imageViewerLastScaleRef.current = nextScale;
      imageViewerBaseScale.setValue(nextScale);
      imageViewerPinchScale.setValue(1);
      setImageViewerPinching(false);
      setImageViewerZoomed(nextScale > 1.02);
      setImageViewerPagerScrollEnabled(nextScale <= 1.02);
      return;
    }
    if (state === GestureState.END || state === GestureState.CANCELLED || state === GestureState.FAILED) {
      setImageViewerPinching(false);
      if (!imageViewerZoomed) {
        setImageViewerPagerScrollEnabled(true);
      }
    }
  }, [imageViewerBaseScale, imageViewerPinchScale, imageViewerZoomed, setImageViewerPagerScrollEnabled]);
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
  }, [imageViewerBaseScale, imageViewerPinchScale, imageViewerPinching, imageViewerZoomed, resetImageViewerZoom, setImageViewerPagerScrollEnabled]);
  const handleImageViewerScrollEnd = useCallback(event => {
    const layoutWidth = Number(event?.nativeEvent?.layoutMeasurement?.width || SCREEN.width) || SCREEN.width;
    const nextIndex = Math.max(0, Math.min(Math.max(imageViewer.urls.length - 1, 0), Math.round(Number(event?.nativeEvent?.contentOffset?.x || 0) / layoutWidth)));
    setImageViewer(prev => prev.index === nextIndex ? prev : {
      ...prev,
      index: nextIndex
    });
    setImageViewerPagerScrollEnabled(true);
    resetImageViewerZoom();
  }, [imageViewer.urls.length, resetImageViewerZoom, setImageViewerPagerScrollEnabled]);
  const imageViewerPanResponder = useMemo(() => PanResponder.create({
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
      const shouldClose = Number(gestureState.dy || 0) > 120 || Number(gestureState.vy || 0) > 1.1;
      if (shouldClose) {
        Animated.timing(imageViewerTranslateY, {
          toValue: SCREEN.height + 180,
          duration: 210,
          useNativeDriver: true
        }).start(({
          finished
        }) => {
          if (finished) {
            closeImageViewer({
              preserveTranslate: true
            });
          }
        });
        return;
      }
      Animated.spring(imageViewerTranslateY, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 6
      }).start();
    },
    onPanResponderTerminate: () => {
      imageViewerSwipeActiveRef.current = false;
      Animated.spring(imageViewerTranslateY, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 6
      }).start();
    },
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true
  }), [closeImageViewer, imageViewerPinching, imageViewerTranslateY, imageViewerZoomed]);
  const closePostMenu = useCallback(() => {
    if (postMenuBusy) return;
    setPostMenuOpen(false);
    setPostMenuPost(null);
  }, [postMenuBusy]);
  const updatePostLocally = useCallback((postId, updater) => {
    if (!postId || typeof updater !== "function") return;
    setPosts(prev => prev.map(item => item.id === postId ? {
      ...item,
      ...updater(item)
    } : item));
    setActivePost(prev => {
      if (!prev || prev.id !== postId) return prev;
      return {
        ...prev,
        ...updater(prev)
      };
    });
  }, []);
  const ensurePostLikeAnimValues = useCallback(postId => {
    const key = String(postId || "");
    if (!key) {
      return {
        scale: new Animated.Value(1),
        burst: new Animated.Value(0)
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
      burst: postLikeBurstMapRef.current[key]
    };
  }, []);
  const animatePostLike = useCallback(postId => {
    const {
      scale,
      burst
    } = ensurePostLikeAnimValues(postId);
    scale.stopAnimation();
    burst.stopAnimation();
    scale.setValue(0.86);
    burst.setValue(0);
    Animated.parallel([Animated.sequence([Animated.spring(scale, {
      toValue: 1.24,
      friction: 4,
      tension: 180,
      useNativeDriver: true
    }), Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      tension: 150,
      useNativeDriver: true
    })]), Animated.sequence([Animated.timing(burst, {
      toValue: 1,
      duration: 140,
      useNativeDriver: true
    }), Animated.timing(burst, {
      toValue: 0,
      duration: 220,
      useNativeDriver: true
    })])]).start();
  }, [ensurePostLikeAnimValues]);
  const removePostLocally = useCallback(postId => {
    if (!postId) return;
    setPosts(prev => prev.filter(item => item.id !== postId));
    setLikesOpen(prev => prev && String(likesPostId || "") === String(postId) ? false : prev);
    if (String(likesPostId || "") === String(postId)) setLikesPostId(null);
    setActivePost(prev => prev?.id === postId ? null : prev);
  }, [likesPostId]);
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
    setActiveHeartMessage(text ? {
      text
    } : pickRandomHeartMessage());
    setHeartModalOpen(true);
    router.setParams({
      open_heart: undefined,
      heart_text: undefined
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.open_heart, params?.heart_text]);
  const dateKey = useMemo(() => formatDateKey(selectedDate), [selectedDate]);
  const weekRangeLabel = useMemo(() => {
    if (activeTab !== "weekly") return null;
    const d = new Date(selectedDate);
    const day = d.getDay() || 7; // Sunday=7
    const monday = new Date(d);
    monday.setDate(d.getDate() - (day - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const format = x => x.toLocaleDateString("tr-TR", {
      day: "2-digit",
      month: "long"
    });
    return `${format(monday)} - ${format(sunday)}`;
  }, [activeTab, selectedDate]);
  const stopPlayingPostAudio = useCallback(() => {
    const player = soundRef.current;
    if (!player) return;
    soundRef.current = null;
    playingPostIdRef.current = null;
    stopAndRemoveAudioPlayer(player);
    setPlayingPostId(null);
    setPlayingPostElapsedSec(0);
    setPlayingPostDurationSec(0);
    setAudioSeekPreview({ postId: null, elapsedSec: 0 });
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", nextState => {
      appStateRef.current = nextState;
      if (nextState !== "active") stopPlayingPostAudio();
    });
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: "duckOthers",
      shouldRouteThroughEarpiece: false
    }).catch(() => {});
    return () => {
      stopPlayingPostAudio();
      sub.remove();
    };
  }, [stopPlayingPostAudio]);
  useEffect(() => {
    if (!imageViewer.visible) return;
    const timer = setTimeout(() => {
      imageViewerScrollRef.current?.scrollTo?.({
        x: SCREEN.width * imageViewer.index,
        animated: false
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
      const {
        data
      } = await apiClient.get("/tasks", {
        params: {
          frequency: activeTab,
          date: dateKey
        }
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
      const {
        data
      } = await apiClient.get("/complaints/my");
      const list = Array.isArray(data) ? data : [];
      setComplaints(list);
      const mapped = list.flatMap(c => (c.offers || []).map(o => ({
        ...o,
        complaint_title: c.title,
        complaint_id: c.id,
        status: o.status,
        psychologist: o.psychologist
      })));
      setOffers(mapped);
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Teklifler yüklenemedi.");
    } finally {
      setLoading(false);
    }
  };
  const fetchComplaintsForPsychologist = async () => {
    setLoading(true);
    try {
      const {
        data
      } = await apiClient.get("/complaints");
      setComplaints(Array.isArray(data) ? data : []);
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Şikayetler yüklenemedi.");
    } finally {
      setLoading(false);
    }
  };
  const readViewerId = async () => {
    if (currentUserIdRef.current) return Number(currentUserIdRef.current);
    try {
      const rawUser = await AsyncStorage.getItem("user");
      return rawUser ? Number(JSON.parse(rawUser)?.id || 0) : 0;
    } catch {
      return 0;
    }
  };
  // Hata verirse Kesfet eskisi gibi, takip edilenler olmadan acilir.
  const loadFollowing = async () => {
    try {
      const uid = await readViewerId();
      if (!uid) return;
      if (followingRef.current.uid !== uid) followingRef.current = { uid, posts: [], seen: new Set() };
      const [response, savedSeen] = await Promise.all([
        apiClient.get("/posts", {
          params: { page: 1, per_page: FOLLOWING_PAGE_SIZE, feed_scope: "for_you" }
        }),
        AsyncStorage.getItem(followingSeenKey(uid)).catch(() => null)
      ]);
      if (followingRef.current.uid !== uid) return;
      const items = Array.isArray(response?.data?.items) ? response.data.items : [];
      let saved = [];
      try {
        saved = JSON.parse(savedSeen || "[]");
      } catch {
        // bozuk kayit yok sayilir
      }
      followingRef.current.posts = items.map(normalizeFeedPost);
      followingRef.current.seen = rememberSeen(new Set(Array.isArray(saved) ? saved : []), [...followingRef.current.seen]);
    } catch {
      // bir sonraki yenilemede tekrar denenir
    }
  };
  const markFollowingSeen = () => {
    const { uid, seen } = followingRef.current;
    const { y, height } = feedViewportRef.current;
    if (!uid || !height || feedFilter === "agenda") return;
    const ids = posts.filter(post => {
      if (!post.from_following && feedFilter !== "for_you") return false;
      if (seen.has(String(post.id))) return false;
      const layout = audioPostLayoutsRef.current[Number(post.id)];
      if (!layout) return false;
      const middle = layout.y + Math.min(layout.height, height) / 2;
      return middle >= y && middle <= y + height;
    }).map(post => String(post.id));
    if (!ids.length) return;
    followingRef.current.seen = rememberSeen(seen, ids);
    AsyncStorage.setItem(followingSeenKey(uid), JSON.stringify([...followingRef.current.seen])).catch(() => {});
  };
  const fetchPosts = async ({
    page = 1,
    append = false
  } = {}) => {
    if (feedFilter === "agenda") return;
    if (append && (postsLoadingMore || !postsHasMore)) return;
    // Akis onbellegi: ilk sayfa icin son gelen akisi hemen goster, arkada yenile.
    let cacheKey = null;
    let servedFromCache = false;
    let networkDone = false;
    const following = feedFilter === "discover" && !append ? loadFollowing() : null;
    if (append) {
      setPostsLoadingMore(true);
    } else {
      setFeedError(false);
      let cachedShown = false;
      if (page === 1) {
        try {
          const uid = await readViewerId();
          if (uid) {
            cacheKey = `home_feed_cache_v1:${uid}:${feedFilter}`;
            const raw = await AsyncStorage.getItem(cacheKey);
            const cached = raw ? JSON.parse(raw) : null;
            if (!networkDone && feedFilterRef.current === feedFilter && Array.isArray(cached?.items) && cached.items.length) {
              servedFromCache = true;
              cachedShown = true;
              setPosts(filterBlockedPosts(cached.items, blockedUsers));
              setPostsHasMore(Boolean(cached.hasMore));
            }
          }
        } catch {
          // onbellek okunamazsa normal yukleme
        }
      }
      if (!cachedShown) setFeedLoading(true);
    }
    try {
      const {
        data
      } = await apiClient.get("/posts", {
        params: {
          page,
          per_page: POSTS_PAGE_SIZE,
          feed_scope: feedFilter
        }
      });
      const rawItems = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : Array.isArray(data?.feeds) ? data.feeds : [];
      const incoming = filterBlockedPosts(rawItems.map(normalizeFeedPost), blockedUsers);
      const hasMore = Array.isArray(data) ? false : Boolean(data?.meta?.has_more);
      networkDone = true;
      if (!append && page === 1 && cacheKey) {
        AsyncStorage.setItem(cacheKey, JSON.stringify({
          items: rawItems.map(normalizeFeedPost).slice(0, POSTS_PAGE_SIZE),
          hasMore,
          at: Date.now()
        })).catch(() => {});
      }
      if (following) await Promise.race([following, new Promise(resolve => setTimeout(resolve, FOLLOWING_WAIT_MS))]);
      // Beklerken baska sekmeye gecildiyse bu cevap o sekmenin listesini ezmesin.
      if (feedFilterRef.current !== feedFilter) return;
      if (feedFilter === "discover") {
        const { uid, posts: followed, seen } = followingRef.current;
        const candidates = uid ? filterBlockedPosts(followingCandidates(followed, { viewerId: uid, seen }), blockedUsers) : [];
        setPosts(prev => blendFollowing(append ? prev : [], incoming, candidates, { ended: !hasMore }));
      } else setPosts(prev => {
        if (!append) return incoming;
        const merged = [...prev, ...incoming];
        const seen = new Set();
        return merged.filter(post => {
          const key = String(post?.id || "");
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      });
      setPostsPage(page);
      setPostsHasMore(hasMore);
    } catch (error) {
      networkDone = true;
      if (!append && !servedFromCache && feedFilterRef.current === feedFilter) {
        setPosts([]);
        setFeedError(requestFailureMessage(error));
      }
    } finally {
      if (append) {
        setPostsLoadingMore(false);
      } else if (feedFilterRef.current === feedFilter) {
        setFeedLoading(false);
      }
    }
  };
  const loadMorePosts = () => {
    if (postsLoadingMore || feedLoading || !postsHasMore) return;
    if (user?.role !== "psychologist" && homeTab !== "discover") {
      return;
    }
    return fetchPosts({
      page: postsPage + 1,
      append: true
    });
  };
  const handlePostsScroll = event => {
    const {
      layoutMeasurement,
      contentOffset,
      contentSize
    } = event?.nativeEvent || {};
    if (!layoutMeasurement || !contentOffset || !contentSize) return;
    maybeStopHiddenPostAudio(contentOffset.y, layoutMeasurement.height);
    feedViewportRef.current = { y: contentOffset.y, height: layoutMeasurement.height };
    markFollowingSeen();
    const reachedBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - 320;
    if (reachedBottom) {
      loadMorePosts();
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
        await Promise.all([loadAgendas(), fetchUpcomingAppointment()]);
        return;
      }
      if (user?.role === "psychologist") {
        await Promise.all([fetchPosts(), fetchUpcomingAppointment()]);
      } else {
        await Promise.all([fetchPosts(), fetchUpcomingAppointment()]);
      }
    } finally {
      setRefreshing(false);
    }
  };
  useEffect(() => {
    feedFilterRef.current = feedFilter;
    feedViewportRef.current.y = 0;
    if (feedFilter === "agenda") {
      loadAgendas();
      return;
    }
    fetchPosts();
  }, [feedFilter]);
  // Gundem gazetesi acikken yuzen kalp ve + butonlari sayfayi kapatmasin.
  const gazetteOpen = feedFilter === "agenda" && (user?.role === "psychologist" || homeTab === "discover");
  const [feedViewportHeight, setFeedViewportHeight] = useState(0);
  const onFeedLayout = event => {
    feedViewportRef.current.height = event.nativeEvent.layout.height;
    setFeedViewportHeight(Math.round(event.nativeEvent.layout.height));
  };
  useEffect(() => {
    setCreateButtonHidden(gazetteOpen);
    return () => setCreateButtonHidden(false);
  }, [gazetteOpen]);
  const renderAgendaCards = () => {
    // Yenilerken eski konular ekranda kalir; ilk acilista yalniz bos kagit gorunur.
    if (agendasLoading && !agendas.length) {
      return <SnakeLoader style={{ marginTop: 48 }} />;
    }
    if (!agendas.length) {
      return <Text style={styles.emptyText}>Henüz eklenmiş gündem yok.</Text>;
    }
    return <AgendaGazette viewportHeight={feedViewportHeight} agendas={agendas} onOpen={agenda => router.push({
      pathname: "/agenda/[id]",
      params: {
        id: String(agenda.id),
        title: String(agenda.title || "Gündem"),
        description: String(agenda.description || ""),
        badge: String(agendaCategoryLabel(agenda)),
        published_at: String(agenda.published_at || agenda.created_at || "")
      }
    })} />;
  };
  useFocusEffect(useCallback(() => {
    refreshNotificationDot();
    refreshMessageUnread();
    // Profil (isim/foto vs.) baska ekranda degistirilmis olabilir - focus'ta
    // guncel cache'ten tazele ki ust bar selamlamasi da guncellensin.
    try {
      const cachedProfile = queryClient.getQueryData(profileQueryOptions().queryKey);
      if (cachedProfile) setUser(prev => ({
        ...(prev || {}),
        ...cachedProfile
      }));
    } catch {
      // ignore
    }
    if (user?.role === "psychologist") {
      fetchUpcomingAppointment();
    } else {
      fetchUpcomingAppointment();
    }
  }, [activeTab, dateKey, refreshMessageUnread, refreshNotificationDot, user?.role]));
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
  const shiftDate = dir => {
    const next = new Date(selectedDate);
    if (activeTab === "weekly") {
      next.setDate(next.getDate() + dir * 7);
    } else {
      next.setDate(next.getDate() + dir);
    }
    setSelectedDate(next);
  };
  const toggleTask = async task => {
    const todayKey = formatDateKey(new Date());
    if (dateKey !== todayKey) {
      showAlert("Uyarı", "Geçmiş günler için ödev işaretlenemez.");
      return;
    }
    try {
      await apiClient.post(`/tasks/${task.id}/complete`, {
        date: dateKey,
        completed: !task.completed
      });
      setTasks(prev => prev.map(t => t.id === task.id ? {
        ...t,
        completed: !t.completed
      } : t));
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Ödev güncellenemedi.");
    }
  };
  const submitOffer = async complaintId => {
    const form = offerForms[complaintId] || {};
    if (!form.price) return;
    try {
      const {
        data
      } = await apiClient.post(`/complaints/${complaintId}/offers`, {
        price: Number(form.price),
        message: form.message || null
      });
      setComplaints(prev => prev.map(c => c.id === complaintId ? {
        ...c,
        offers: [data, ...(c.offers || [])],
        status: "offered"
      } : c));
      setOfferForms(prev => ({
        ...prev,
        [complaintId]: {
          price: "",
          message: ""
        }
      }));
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Teklif gönderilemedi.");
    }
  };
  const mediaUrl = resolveMediaUrl;
  const routerPathname = usePathname();
  useEffect(() => () => stopPlayingPostAudio(), [routerPathname, stopPlayingPostAudio]);
  useFocusEffect(useCallback(() => stopPlayingPostAudio, [stopPlayingPostAudio]));
  useEffect(() => {
    const currentPostId = playingPostIdRef.current;
    if (currentPostId != null && !posts.some(post => post.id === currentPostId)) {
      stopPlayingPostAudio();
    }
  }, [posts, stopPlayingPostAudio]);
  useEffect(() => {
    stopPlayingPostAudio();
  }, [homeTab, feedFilter, stopPlayingPostAudio]);

  const maybeStopHiddenPostAudio = (scrollY, viewportHeight) => {
    const layout = audioPostLayoutsRef.current[playingPostIdRef.current];
    if (!layout || viewportHeight <= 0) return;
    const viewportTop = Math.max(0, scrollY);
    if (layout.y + layout.height <= viewportTop || layout.y >= viewportTop + viewportHeight) {
      stopPlayingPostAudio();
    }
  };
  const togglePostSound = post => {
    const postId = post?.id;
    const rawUrl = resolvePostAudioUrl(post);
    const musicUrl = rawUrl ? encodeURI(rawUrl) : null;
    if (!postId || !musicUrl) return;
    try {
      if (playingPostIdRef.current === postId && soundRef.current) {
        stopPlayingPostAudio();
        return;
      }
      if (soundRef.current) {
        stopPlayingPostAudio();
      }
      const player = createAudioPlayer({
        uri: musicUrl
      });
      soundRef.current = player;
      soundUrlRef.current = musicUrl;
      playingPostIdRef.current = postId;
      player.loop = false;
      player.volume = 1;
      player.muted = false;
      const fallbackDuration = resolvePostAudioDurationSec(post);
      setPlayingPostElapsedSec(0);
      setPlayingPostDurationSec(fallbackDuration);
      onPlaybackStatus(player, playbackStatus => {
        if (soundRef.current !== player || !playbackStatus?.isLoaded) return;
        const nextElapsed = Math.floor(playbackStatus.currentTime || 0);
        const nextDuration = Math.floor(playbackStatus.duration || 0);
        setPlayingPostElapsedSec(nextElapsed);
        if (nextDuration > 0) setPlayingPostDurationSec(nextDuration);
        if (playbackStatus.didJustFinish) stopPlayingPostAudio();
      });
      activatePostAudio(player, stopPlayingPostAudio);
      player.play();
      setPlayingPostId(postId);
    } catch (err) {
      const rawMsg = err?.message || err?.toString?.() || "";
      const msg = String(rawMsg).toLowerCase().includes("audiofocusnotacquired") ? appStateRef.current === "active" ? "Ses odağı alınamadı. Tekrar dener misin?" : "Uygulama arka plandayken ses açılamaz." : rawMsg || "Müzik çalınamadı.";
      showAlert("Hata", msg);
      stopPlayingPostAudio();
    }
  };
  const seekPostAudio = useCallback(async (post, ratio) => {
    const player = soundRef.current;
    if (!player || playingPostIdRef.current !== post?.id) return;
    const total = Math.max(resolvePostAudioDurationSec(post), playingPostDurationSec);
    if (total <= 0) return;
    const nextElapsed = Math.max(0, Math.min(total, Math.round(total * ratio)));
    setPlayingPostElapsedSec(nextElapsed);
    setAudioSeekPreview({
      postId: post?.id,
      elapsedSec: nextElapsed
    });
    try {
      player.pause();
      await seekPostAudioPlayer(player, soundUrlRef.current, nextElapsed, () => soundRef.current === player);
      if (soundRef.current === player) player.play();
    } catch {
      // ignore seek errors
    } finally {
      setAudioSeekPreview(prev => soundRef.current === player && prev.postId === post?.id ? {
        postId: null,
        elapsedSec: 0
      } : prev);
    }
  }, [playingPostDurationSec]);
  const resolvePostAudioUrl = post => {
    if (!post) return null;
    const directCandidates = [post?.music_path, post?.music_url, post?.audio_path, post?.audio_url, post?.voice_path, post?.voice_url, post?.sound_path, post?.sound_url, post?.voice_note_path, post?.voice_note_url, post?.music?.path, post?.music?.url, post?.audio?.path, post?.audio?.url];
    const direct = directCandidates.find(x => !!x);
    if (direct) return mediaUrl(String(direct));
    const mediaList = Array.isArray(post?.media) ? post.media : [];
    const byMedia = mediaList.find(m => {
      const type = String(m?.type || m?.mime_type || m?.content_type || "").toLowerCase();
      const path = String(m?.path || m?.url || "").toLowerCase();
      return type.startsWith("audio") || path.endsWith(".mp3") || path.endsWith(".m4a") || path.endsWith(".wav") || path.endsWith(".aac") || path.endsWith(".ogg") || path.endsWith(".webm");
    });
    if (byMedia?.path || byMedia?.url) return mediaUrl(byMedia.path || byMedia.url);
    return null;
  };
  const resolvePostAudioDurationSec = post => {
    const parseDurationValue = value => {
      if (typeof value === "number") {
        return value > 1 ? value : 0;
      }
      const raw = String(value || "").trim();
      if (!raw) return 0;
      const numeric = Number(raw);
      if (Number.isFinite(numeric) && numeric > 1) return numeric;
      if (!raw.includes(":")) return 0;
      const parts = raw.split(":").map(item => Number(String(item || "").trim())).filter(item => Number.isFinite(item) && item >= 0);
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
    const mediaAudio = mediaList.find(m => {
      const type = String(m?.type || m?.mime_type || m?.content_type || "").toLowerCase();
      const path = String(m?.path || m?.url || "").toLowerCase();
      return type.startsWith("audio") || path.endsWith(".mp3") || path.endsWith(".m4a") || path.endsWith(".wav") || path.endsWith(".aac") || path.endsWith(".ogg") || path.endsWith(".webm");
    });
    const candidates = [post?.music_duration, post?.music_duration_seconds, post?.audio_duration, post?.audio_duration_seconds, post?.voice_duration, post?.music?.duration, post?.audio?.duration, mediaAudio?.duration, mediaAudio?.duration_seconds, mediaAudio?.audio_duration, mediaAudio?.audio_duration_seconds, Number(mediaAudio?.durationMillis || 0) > 0 ? Number(mediaAudio?.durationMillis) / 1000 : 0, Number(mediaAudio?.duration_ms || 0) > 0 ? Number(mediaAudio?.duration_ms) / 1000 : 0];
    const found = candidates.find(v => parseDurationValue(v) > 0);
    const seconds = parseDurationValue(found);
    return seconds > 1 ? seconds : 0;
  };
  const openUserProfile = useCallback(profileUser => {
    const profileId = profileUser?.id;
    if (!profileId) return;
    const activeUserId = Number(user?.id || currentUserIdRef.current || 0);
    if (activeUserId > 0 && Number(profileId) === activeUserId) {
      if (navigation) navigation.navigate("Profile");
      else router.push("/profile");
      return;
    }
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(profileId),
        role: String(profileUser?.role || "user"),
        name: String(profileUser?.name || ""),
        profile_image: String(profileUser?.profile_image || profileUser?.profile_photo || ""),
        avatar_url: String(profileUser?.avatar_url || "")
      }
    });
  }, [navigation, user?.id]);
  const toggleLikePost = async postId => {
    const targetPost = posts.find(p => p.id === postId);
    const nextLiked = !Boolean(targetPost?.liked_by_me);
    const nextLikesCount = Math.max(0, Number(targetPost?.likes_count || 0) + (nextLiked ? 1 : -1));
    setPosts(prev => prev.map(p => p.id === postId ? {
      ...p,
      liked_by_me: nextLiked,
      likes_count: nextLikesCount
    } : p));
    if (activePost?.id === postId) {
      setActivePost(prev => prev ? {
        ...prev,
        liked_by_me: nextLiked,
        likes_count: nextLikesCount
      } : prev);
    }
    if (nextLiked) {
      animatePostLike(postId);
    }
    try {
      const {
        data
      } = await apiClient.post(`/posts/${postId}/like`);
      setPosts(prev => prev.map(p => p.id === postId ? {
        ...p,
        liked_by_me: data.liked,
        likes_count: data.likes_count
      } : p));
      if (activePost?.id === postId) {
        setActivePost(prev => prev ? {
          ...prev,
          liked_by_me: data.liked,
          likes_count: data.likes_count
        } : prev);
      }
    } catch {
      setPosts(prev => prev.map(p => p.id === postId ? {
        ...p,
        liked_by_me: Boolean(targetPost?.liked_by_me),
        likes_count: Number(targetPost?.likes_count || 0)
      } : p));
      if (activePost?.id === postId) {
        setActivePost(prev => prev ? {
          ...prev,
          liked_by_me: Boolean(targetPost?.liked_by_me),
          likes_count: Number(targetPost?.likes_count || 0)
        } : prev);
      }
    }
  };
  const toggleSavePost = async postId => {
    if (!postId) return;
    const targetPost = posts.find(p => p.id === postId);
    const nextSaved = !Boolean(targetPost?.saved_by_me);
    const nextSavesCount = Math.max(0, Number(targetPost?.saves_count || 0) + (nextSaved ? 1 : -1));
    setPosts(prev => prev.map(p => p.id === postId ? {
      ...p,
      saved_by_me: nextSaved,
      saves_count: nextSavesCount
    } : p));
    if (activePost?.id === postId) {
      setActivePost(prev => prev ? {
        ...prev,
        saved_by_me: nextSaved,
        saves_count: nextSavesCount
      } : prev);
    }
    try {
      const {
        data
      } = await apiClient.post(`/posts/${postId}/save`);
      setPosts(prev => prev.map(p => p.id === postId ? {
        ...p,
        saved_by_me: !!data?.saved,
        saves_count: Number(data?.saves_count ?? nextSavesCount)
      } : p));
      if (activePost?.id === postId) {
        setActivePost(prev => prev ? {
          ...prev,
          saved_by_me: !!data?.saved,
          saves_count: typeof data?.saves_count === "number" ? data.saves_count : prev.saves_count
        } : prev);
      }
      if (typeof data?.saves_count === "number") {
        setPosts(prev => prev.map(p => p.id === postId ? {
          ...p,
          saves_count: data.saves_count
        } : p));
      }
    } catch {
      setPosts(prev => prev.map(p => p.id === postId ? {
        ...p,
        saved_by_me: Boolean(targetPost?.saved_by_me),
        saves_count: Number(targetPost?.saves_count || 0)
      } : p));
      if (activePost?.id === postId) {
        setActivePost(prev => prev ? {
          ...prev,
          saved_by_me: Boolean(targetPost?.saved_by_me),
          saves_count: Number(targetPost?.saves_count || 0)
        } : prev);
      }
    }
  };
  const openComments = post => {
    if (post?.id) setCommentPostId(post.id);
  };
  const handlePostCommentCountChange = useCallback((postId, delta = 1) => {
    if (!postId || !delta) return;
    setPosts(prev => prev.map(item => item.id === postId ? {
      ...item,
      comments_count: Math.max(0, Number(item?.comments_count || 0) + delta)
    } : item));
    setActivePost(prev => prev && prev.id === postId ? {
      ...prev,
      comments_count: Math.max(0, Number(prev?.comments_count || 0) + delta)
    } : prev);
  }, []);
  const openPostMenu = post => {
    if (!post) return;
    setPostMenuPost(post);
    setPostMenuOpen(true);
  };
  const openReportForPost = post => {
    setPostMenuOpen(false);
    setPostMenuPost(null);
    openReportPage("post", post?.id);
  };
  const updatePostSettings = async (post, payload) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      const {
        data
      } = await apiClient.patch(`/posts/${post.id}/settings`, payload);
      if (payload.book_status && !data?.caption) throw new Error("book_status");
      updatePostLocally(post.id, () => ({
        ...(data?.caption ? { caption: data.caption } : {}), hide_likes: !!data?.hide_likes,
        comments_closed: !!data?.comments_closed,
        reposts_allowed: data?.reposts_allowed ?? post.reposts_allowed ?? true,
        can_repost: data?.can_repost ?? post.can_repost
      }));
      setPostMenuOpen(false);
      setPostMenuPost(null);
    } catch {
      showAlert("Hata", "Gönderi ayarı güncellenemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  };
  const archivePost = async post => {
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
  const deletePost = async post => {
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
  const confirmDeletePost = post => {
    Alert.alert("Gönderi Silinsin Mi?", "Bu işlem geri alınamaz.", [{
      text: "Vazgeç",
      style: "cancel"
    }, {
      text: "Sil",
      style: "destructive",
      onPress: () => {
        deletePost(post);
      }
    }]);
  };
  const hidePostFromFeed = async post => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.post(`/posts/${post.id}/hide`);
      removePostLocally(post.id);
      setPostMenuOpen(false);
      setPostMenuPost(null);
      showAlert("Tamam", "Gönderi gizlendi.");
    } catch {
      showAlert("Hata", "Gönderi gizlenemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  };
  const renderPost = post => {
    const playing = playingPostId === post.id;
    const duration = playing ? Math.max(resolvePostAudioDurationSec(post), playingPostDurationSec) : resolvePostAudioDurationSec(post);
    const elapsed = audioSeekPreview.postId === post.id ? audioSeekPreview.elapsedSec : playing ? Math.min(duration, playingPostElapsedSec) : 0;
    return <FeedPostCard onMediaCommentCountChange={handlePostCommentCountChange} mediaPosts={posts} onBeforeOpenMedia={stopPlayingPostAudio} onLoadMoreMedia={loadMorePosts} mediaHasMore={postsHasMore} key={`post-${post.id}`} post={post} currentUserId={user?.id || currentUserIdRef.current} onProfilePress={() => openUserProfile(post?.user || {
      id: post?.user_id
    })} onLikePress={toggleLikePost} onSavePress={toggleSavePost} onCommentsPress={openComments} onMorePress={openPostMenu} onOpenLikers={() => {
      setLikesPostId(String(post.id));
      setLikesOpen(true);
    }} audioControl={{
      playing,
      duration,
      elapsed,
      progress: duration > 0 ? elapsed / duration : 0,
      onToggle: () => togglePostSound(post),
      onSeek: ratio => seekPostAudio(post, ratio),
      onSeekStart: () => {
        if (playing) setAudioSeekPreview({
          postId: post.id,
          elapsedSec: elapsed
        });
      },
      onSeekPreview: ratio => {
        if (playing) setAudioSeekPreview({
          postId: post.id,
          elapsedSec: Math.round(duration * ratio)
        });
      },
      onSeekEnd: () => {
        if (!playing) setAudioSeekPreview({
          postId: null,
          elapsedSec: 0
        });
      }
    }} onLayout={event => {
      audioPostLayoutsRef.current[Number(post.id)] = event.nativeEvent.layout;
      markFollowingSeen();
    }} />;
  };
  const commentInputAvatarUrl = mediaUrl(user?.profile_image || user?.avatar_url || user?.profile_photo);
  const upcomingAppointmentMeta = useMemo(() => {
    if (!upcomingAppointment) return null;
    const other = user?.role === "psychologist" ? upcomingAppointment?.client : upcomingAppointment?.psychologist;
    const start = new Date(`${upcomingAppointment.date}T${upcomingAppointment.start_time}`);
    const diffMinutes = Math.floor((start.getTime() - Date.now()) / 60000);
    const joinable = diffMinutes <= 60 && diffMinutes >= -30;
    return {
      otherName: other?.name || "Randevu",
      otherAvatar: mediaUrl(other?.profile_image || other?.avatar_url),
      dateText: start.toLocaleDateString("tr-TR", {
        day: "2-digit",
        month: "long",
        weekday: "long"
      }),
      timeText: `${String(upcomingAppointment?.start_time || "").slice(0, 5)}`,
      joinable
    };
  }, [upcomingAppointment, user?.role]);
  const renderUpcomingAppointmentCard = () => {
    // Randevu/seans akisi mobilde kapali (duyona.com'a tasindi) - bu kart
    // tiklaninca acilacak /appointment/appointment-detail ekrani _layout'ta
    // ana sayfaya yonlendiriliyordu (olu buton). Kart tamamen kaldirildi.
    return null;
    // eslint-disable-next-line no-unreachable
    return <TouchableOpacity activeOpacity={0.92} style={styles.appointmentHighlightCard} onPress={() => router.push({
      pathname: "/appointment/appointment-detail",
      params: {
        id: String(upcomingAppointment.id)
      }
    })}>
        <View style={styles.appointmentHighlightTop}>
          <TurkishUppercaseText style={styles.appointmentHighlightEyebrow}>
            Yaklaşan Randevu
          </TurkishUppercaseText>
          <MaterialIcons name="chevron-right" size={20} color="rgba(255,255,255,0.82)" />
        </View>

        <View style={styles.appointmentHighlightBody}>
          <View style={styles.appointmentHighlightAvatarWrap}>
            {upcomingAppointmentMeta.otherAvatar ? <Image source={{
            uri: upcomingAppointmentMeta.otherAvatar
          }} style={styles.appointmentHighlightAvatar} /> : <AvatarFallback label={upcomingAppointmentMeta.otherName || "Randevu"} style={styles.appointmentHighlightAvatar} textStyle={styles.appointmentHighlightAvatarText} />}
          </View>

          <View style={{
          flex: 1
        }}>
            <Text style={styles.appointmentHighlightName}>
              {upcomingAppointmentMeta.otherName}
            </Text>
            <Text style={styles.appointmentHighlightDate}>
              {upcomingAppointmentMeta.dateText} ·{" "}
              {upcomingAppointmentMeta.timeText}
            </Text>
            <Text style={styles.appointmentHighlightHint}>
              {upcomingAppointmentMeta.joinable ? "Randevu saatin geldi. Detaya gidip seansa katılabilirsin." : "Yaklaşan randevu detaylarını görüntülemek için dokun."}
            </Text>
          </View>
        </View>
      </TouchableOpacity>;
  };
  const renderFeedEmpty = () => feedError ? <View style={styles.feedErrorWrap}>
        <Ionicons name="cloud-offline-outline" size={40} color="#B8BFCC" />
        <Text style={styles.feedErrorTitle}>İçerik yüklenemedi</Text>
        <Text style={styles.feedErrorText}>
          {feedError}
        </Text>
        <TouchableOpacity style={styles.feedErrorBtn} onPress={() => fetchPosts()} activeOpacity={0.85}>
          <Ionicons name="refresh" size={16} color="#FFFFFF" />
          <Text style={styles.feedErrorBtnText}>Tekrar Dene</Text>
        </TouchableOpacity>
      </View> : <Text style={styles.emptyText}>Henüz gönderi yok.</Text>;
  const renderFeedSkeleton = () => <FeedSkeleton animatedStyle={skeletonAnimatedStyle} />;
  const renderTaskSkeleton = () => <View style={styles.list}>
      {Array.from({
      length: 4
    }).map((_, index) => <View key={`task-skeleton-${index}`} style={styles.taskCard}>
          <View style={styles.taskSkeletonRow}>
            <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.taskSkeletonCheck} />
            <View style={{
          flex: 1
        }}>
              <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.taskSkeletonTitle} />
              <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.taskSkeletonText} />
            </View>
          </View>
        </View>)}
    </View>;
  const renderOfferSkeleton = () => <View style={styles.list}>
      {Array.from({
      length: 3
    }).map((_, index) => <View key={`offer-skeleton-${index}`} style={styles.taskCard}>
          <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.offerSkeletonTitle} />
          <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.offerSkeletonText} />
          <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.offerSkeletonTextShort} />
        </View>)}
    </View>;
  const firstName = String(user?.full_name || user?.name || user?.username || "").trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const greetingPrefix = hour >= 22 || hour < 6 ? "İyi geceler" : hour < 12 ? "Günaydın" : hour < 18 ? "İyi günler" : "İyi akşamlar";
  const personalizedGreeting = `${greetingPrefix} ${firstName}`.trim();
  useEffect(() => {
    if (!heartModalOpen) {
      setHeartModalPhase("loading");
      heartAuraScale.stopAnimation();
      heartAuraOpacity.stopAnimation();
      heartCardFloat.stopAnimation();
      heartDotAnims.forEach(anim => anim.stopAnimation());
      heartAuraScale.setValue(1);
      heartAuraOpacity.setValue(0.22);
      heartCardFloat.setValue(0);
      heartDotAnims.forEach(anim => anim.setValue(0.35));
      return undefined;
    }
    setHeartModalPhase("loading");
    const phaseTimer = setTimeout(() => {
      setHeartModalPhase("message");
    }, 1800);
    const auraLoop = Animated.loop(Animated.parallel([Animated.sequence([Animated.timing(heartAuraScale, {
      toValue: 1.16,
      duration: 1800,
      useNativeDriver: true
    }), Animated.timing(heartAuraScale, {
      toValue: 1,
      duration: 1800,
      useNativeDriver: true
    })]), Animated.sequence([Animated.timing(heartAuraOpacity, {
      toValue: 0.38,
      duration: 1800,
      useNativeDriver: true
    }), Animated.timing(heartAuraOpacity, {
      toValue: 0.2,
      duration: 1800,
      useNativeDriver: true
    })])]));
    const floatLoop = Animated.loop(Animated.sequence([Animated.timing(heartCardFloat, {
      toValue: -6,
      duration: 1600,
      useNativeDriver: true
    }), Animated.timing(heartCardFloat, {
      toValue: 0,
      duration: 1600,
      useNativeDriver: true
    })]));
    const dotLoops = heartDotAnims.map((anim, index) => Animated.loop(Animated.sequence([Animated.delay(index * 180), Animated.timing(anim, {
      toValue: 1,
      duration: 420,
      useNativeDriver: true
    }), Animated.timing(anim, {
      toValue: 0.35,
      duration: 420,
      useNativeDriver: true
    }), Animated.delay(220)])));
    auraLoop.start();
    floatLoop.start();
    dotLoops.forEach(loop => loop.start());
    return () => {
      clearTimeout(phaseTimer);
      auraLoop.stop();
      floatLoop.stop();
      dotLoops.forEach(loop => loop.stop());
    };
  }, [heartAuraOpacity, heartAuraScale, heartCardFloat, heartDotAnims, heartModalOpen]);
  const renderHeaderHero = ({
    includeTabs = false,
    showQuickActions = false
  } = {}) => <View style={styles.heroCard}>
      <View style={styles.heroTopRow}>
        <View style={styles.heroIdentityRow}>
          <Image source={HEADER_LOGO} style={styles.heroLogo} resizeMode="contain" />
          <HomeHeaderGreeting user={user} />
        </View>
        <TouchableOpacity onPress={() => router.push("/notifications")} accessibilityRole="button" accessibilityLabel={notificationHasUnread ? "Bildirimler, okunmamış bildirim var" : "Bildirimler"} style={styles.headerNotificationButton}>
          <Ionicons name="notifications-outline" size={24} color={PRIMARY} />
          {notificationHasUnread && <View style={styles.headerNotificationDot} />}
        </TouchableOpacity>
      </View>

      {includeTabs ? <View style={styles.heroTabsShell}>
          <View style={styles.tabs}>
            <TouchableOpacity style={[styles.tabButton, homeTab === "discover" && styles.tabActive]} onPress={() => setHomeTab("discover")}>
              <Text style={[styles.tabText, homeTab === "discover" && styles.tabTextActive]}>
                Keşfet
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.tabButton, homeTab === "tasks" && styles.tabActive]} onPress={() => setHomeTab("tasks")}>
              <Text style={[styles.tabText, homeTab === "tasks" && styles.tabTextActive]}>
                Ödevlerim
              </Text>
            </TouchableOpacity>
            {/* "Tekliflerim" (Teklif Al = terapi/randevu funnel'i) mobilde kapali,
                akis duyona.com'da. Hem iOS hem Android'de gizli. */}
          </View>
        </View> : null}

      {showQuickActions ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickActionRow}>
          {HOME_ACTIONS.map(item => <TouchableOpacity key={`quick-${item.key}`} style={styles.quickActionChip} activeOpacity={0.86} onPress={item.onPress}>
              <View style={[styles.quickActionIconWrap, {
          backgroundColor: `${item.accent}18`
        }]}>
                <Ionicons name={item.icon} size={17} color={item.accent} />
              </View>
              <Text style={styles.quickActionText}>{item.label}</Text>
            </TouchableOpacity>)}
        </ScrollView> : null}
    </View>;
  const renderFeedPosts = () => posts.length > 0 ? posts.map(renderPost) : renderFeedEmpty();
  const renderFeedTabs = () => <ProfilePostTabs hideActiveIcon centered activeTab={feedFilter} onChange={key => {
    if (key === feedFilter) return;
    discoverScrollRef.current?.scrollTo({
      y: 0,
      animated: false
    });
    psychologistDiscoverScrollRef.current?.scrollTo({
      y: 0,
      animated: false
    });
    setFeedFilter(key);
  }} tabs={[{
    key: "discover",
    label: "Keşfet",
    icons: ["compass-outline", "compass"]
  }, {
    key: "for_you",
    label: "Senin İçin",
    icons: ["sparkles-outline", "sparkles"]
  }, {
    key: "agenda",
    label: "Gündem",
    icons: ["newspaper-outline", "newspaper"]
  }]} />;
  return <SafeAreaView edges={["top"]} style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={false} animated />
      {homeTab === "discover" || user?.role === "psychologist" ? <View style={styles.heroStickyWrap}>
          {renderHeaderHero()}
          <View style={styles.primaryFeedTabs}>{renderFeedTabs()}</View>
        </View> : null}
      {user?.role !== "psychologist" && homeTab === "discover" ? <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false} style={styles.feedScroll} ref={discoverScrollRef} onLayout={onFeedLayout} contentContainerStyle={[styles.discoverWrap, gazetteOpen && styles.gazetteWrap]} onScroll={handlePostsScroll} scrollEventThrottle={16} refreshControl={<SnakeRefreshControl refreshing={refreshing} onRefresh={refreshCurrentTab} tintColor={PRIMARY} />}>

          {feedFilter !== "agenda" && <>
            <StoryEntryButton />
            <HomeRoomHighlight />
          </>}
          {renderUpcomingAppointmentCard()}

          {feedFilter === "agenda" ? renderAgendaCards() : feedLoading ? renderFeedSkeleton() : renderFeedPosts()}
          {postsLoadingMore ? <SnakeLoader style={{
        marginTop: 16
      }} /> : null}
        </ScrollView> : null}

      {user?.role !== "psychologist" && homeTab !== "discover" ? <View style={styles.tasksHeader}>
          {renderHeaderHero({
        includeTabs: true
      })}
        </View> : null}

      {user?.role !== "psychologist" && homeTab === "tasks" ? <View style={styles.tasksHeader}>
          <Text style={styles.tasksTitle}>Ödevlerim</Text>
          <View style={styles.taskFrequencyTabs}>
            <TouchableOpacity style={[styles.taskFreqBtn, activeTab === "daily" && styles.taskFreqBtnActive]} onPress={() => setActiveTab("daily")}>
              <Text style={[styles.taskFreqText, activeTab === "daily" && styles.taskFreqTextActive]}>
                Günlük
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.taskFreqBtn, activeTab === "weekly" && styles.taskFreqBtnActive]} onPress={() => setActiveTab("weekly")}>
              <Text style={[styles.taskFreqText, activeTab === "weekly" && styles.taskFreqTextActive]}>
                Haftalık
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dayRow}>
            {Array.from({
          length: 7
        }).map((_, idx) => {
          const day = new Date(selectedDate);
          const offset = idx - 3;
          day.setDate(day.getDate() + offset);
          const isActive = day.toDateString() === selectedDate.toDateString();
          return <TouchableOpacity key={`day-${idx}`} style={[styles.dayPill, isActive && styles.dayPillActive]} onPress={() => setSelectedDate(day)}>
                  <Text style={[styles.dayLabel, isActive && styles.dayLabelActive]}>
                    {day.toLocaleDateString("tr-TR", {
                weekday: "short"
              }).toLocaleUpperCase("tr-TR")}
                  </Text>
                  <Text style={[styles.dayNumber, isActive && styles.dayNumberActive]}>
                    {day.getDate()}
                  </Text>
                </TouchableOpacity>;
        })}
          </ScrollView>

          <View style={styles.progressCard}>
            <TurkishUppercaseText style={styles.progressTitle}>Günün İlerlemesi</TurkishUppercaseText>
            <Text style={styles.progressValue}>
              %
              {Math.round(tasks.filter(t => t.completed).length / Math.max(tasks.length || 1, 1) * 100)}{" "}
              Tamamlandı
            </Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, {
            width: `${Math.round(tasks.filter(t => t.completed).length / Math.max(tasks.length || 1, 1) * 100)}%`
          }]} />
            </View>
            <Text style={styles.progressHint}>
              Harika gidiyorsun! Bugün{" "}
              {Math.max(tasks.length - tasks.filter(t => t.completed).length, 0)}{" "}
              ödevin kaldı.
            </Text>
          </View>
        </View> : null}

      {user?.role !== "psychologist" && homeTab === "offers" ? <View style={styles.tasksHeader}>
          <Text style={styles.tasksTitle}>Tekliflerim</Text>
        </View> : null}

      {user?.role !== "psychologist" && homeTab === "discover" ? null : loading ? <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false} style={styles.feedScroll} contentContainerStyle={styles.list} refreshControl={<SnakeRefreshControl refreshing={refreshing} onRefresh={refreshCurrentTab} tintColor={PRIMARY} />}>
          {homeTab === "offers" ? renderOfferSkeleton() : renderTaskSkeleton()}
        </ScrollView> : user?.role === "psychologist" ? <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false} style={styles.feedScroll} onLayout={onFeedLayout} ref={psychologistDiscoverScrollRef} contentContainerStyle={styles.list} onScroll={handlePostsScroll} scrollEventThrottle={16} refreshControl={<SnakeRefreshControl refreshing={refreshing} onRefresh={refreshCurrentTab} tintColor={PRIMARY} />}>

          {feedFilter !== "agenda" && <>
            <StoryEntryButton />
            <HomeRoomHighlight />
          </>}
          {renderUpcomingAppointmentCard()}
          {feedFilter === "agenda" ? renderAgendaCards() : feedLoading ? renderFeedSkeleton() : renderFeedPosts()}
          {postsLoadingMore ? <SnakeLoader style={{
        marginTop: 16
      }} /> : null}
        </ScrollView> : homeTab === "offers" ? complaints.length === 0 ? <Text style={styles.emptyText}>Henüz şikayet yok.</Text> : <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false} style={styles.feedScroll} ref={offersScrollRef} contentContainerStyle={styles.list} refreshControl={<SnakeRefreshControl refreshing={refreshing} onRefresh={refreshCurrentTab} tintColor={PRIMARY} />}>
            {complaints.map(c => <TouchableOpacity key={c.id} style={styles.taskCard} onPress={() => router.push({
        pathname: "/complaints/detail",
        params: {
          id: String(c.id)
        }
      })}>
                <Text style={styles.taskTitle}>{c.title}</Text>
                <Text style={styles.taskDesc}>{c.description}</Text>
                <Text style={styles.smallMuted}>
                  Teklif sayısı: {(c.offers || []).length}
                </Text>
                <Text style={styles.smallMuted}>
                  Durum: {c.status === "accepted" ? "Kabul edildi" : "Açık"}
                </Text>
              </TouchableOpacity>)}
          </ScrollView> : tasks.length === 0 ? <Text style={styles.emptyText}>Bu tarihte ödev yok.</Text> : <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false} style={styles.feedScroll} ref={tasksScrollRef} contentContainerStyle={styles.list} refreshControl={<SnakeRefreshControl refreshing={refreshing} onRefresh={refreshCurrentTab} tintColor={PRIMARY} />}>
          {tasks.map(task => <TouchableOpacity key={task.id} style={[styles.taskCard, task.completed && styles.taskDone, highlightTaskId && String(task.id) === String(highlightTaskId) && styles.taskHighlight]} onPress={() => toggleTask(task)}>
              <View style={styles.checkbox}>
                {task.completed ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
              </View>
              <View style={styles.taskBody}>
                <Text style={styles.taskTitle}>{task.title}</Text>
                {task.description ? <Text style={styles.taskDesc}>{task.description}</Text> : null}
                {Array.isArray(task.history) && task.history.length > 0 ? <View style={styles.historyRow}>
                    {task.history.slice(-7).map((h, idx) => <View key={`${task.id}-${h.date}-${idx}`} style={[styles.historyPill, h.completed && styles.historyPillActive]}>
                        <Text style={[styles.historyText, h.completed && styles.historyTextActive]}>
                          {h.date ? h.date.slice(5) : "-"}
                        </Text>
                      </View>)}
                  </View> : null}
              </View>
            </TouchableOpacity>)}
        </ScrollView>}

      <AppAlert visible={alert.visible} title={alert.title} message={alert.message} onClose={() => setAlert({
      visible: false,
      title: "",
      message: ""
    })} />

      <Modal visible={imageViewer.visible} transparent animationType="fade" onRequestClose={closeImageViewer}>
        <Animated.View style={[styles.imageViewerOverlay, {
        opacity: imageViewerTranslateY.interpolate({
          inputRange: [0, SCREEN.height * 0.45, SCREEN.height + 180],
          outputRange: [1, 0.18, 0],
          extrapolate: "clamp"
        }),
        transform: [{
          translateY: imageViewerTranslateY
        }]
      }]} {...imageViewerPanResponder.panHandlers}>
          <View style={[styles.imageViewerHeader, {
          paddingTop: insets.top + 8
        }]}>
            <TouchableOpacity style={styles.imageViewerCloseBtn} onPress={closeImageViewer}>
              <Ionicons name="close" size={22} color="#fff" />
            </TouchableOpacity>
            {imageViewer.urls.length > 1 ? <View style={styles.imageViewerCounterPill}>
                <Text style={styles.imageViewerCounterText}>
                  {`${imageViewer.index + 1} / ${imageViewer.urls.length}`}
                </Text>
              </View> : <View style={styles.imageViewerCounterSpacer} />}
          </View>

          <ScrollView ref={imageViewerScrollRef} horizontal pagingEnabled showsHorizontalScrollIndicator={false} bounces={false} scrollEnabled={!imageViewerZoomed && !imageViewerPinching} onMomentumScrollEnd={handleImageViewerScrollEnd} style={styles.imageViewerPager} contentContainerStyle={styles.imageViewerPagerContent}>
            {imageViewer.urls.map((url, index) => <View key={`${url}-${index}`} style={styles.imageViewerPage}>
                <PinchGestureHandler onGestureEvent={imageViewerPinchEvent} onHandlerStateChange={handleImageViewerPinchStateChange}>
                  <Animated.View style={styles.imageViewerPinchWrap} {...imageViewerPanResponder.panHandlers}>
                    <Pressable style={styles.imageViewerTapTarget} onPress={handleImageViewerDoubleTap}>
                      <Animated.Image source={{
                    uri: url
                  }} resizeMode="contain" style={[styles.imageViewerImage, {
                    transform: [{
                      scale: imageViewerScale
                    }]
                  }]} />
                    </Pressable>
                  </Animated.View>
                </PinchGestureHandler>
              </View>)}
          </ScrollView>

          {imageViewer.urls.length > 1 ? <View pointerEvents="none" style={[styles.imageViewerDotsWrap, {
          bottom: insets.bottom + 24
        }]}>
              {imageViewer.urls.map((url, index) => <View key={`${url}-dot-${index}`} style={[styles.imageViewerDot, index === imageViewer.index ? styles.imageViewerDotActive : null]} />)}
            </View> : null}
        </Animated.View>
      </Modal>

      <MenuBottomSheet visible={postMenuOpen} onClose={closePostMenu}>
            {postMenuPost ? <>
                <Text style={styles.postMenuTitle}>Gönderi Seçenekleri</Text>
                {Number(postMenuPost?.user?.id || postMenuPost?.user_id || -1) === Number(user?.id || currentUserIdRef.current || 0) ? <>
                    <PostOwnerMenuItems
                      post={postMenuPost}
                      ownerId={user?.id}
                      busy={postMenuBusy}
                      onDelete={confirmDeletePost}
                      onArchive={archivePost}
                      onUpdate={updatePostSettings}
                      itemStyle={styles.postMenuItem}
                      textStyle={styles.postMenuItemText}
                      dangerTextStyle={styles.postMenuDangerText}
                    />
                  </> : <>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => openReportForPost(postMenuPost)}>
                      <Text style={styles.postMenuItemText}>Şikayet Et</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => hidePostFromFeed(postMenuPost)}>
                      <Text style={styles.postMenuItemText}>Gizle</Text>
                    </TouchableOpacity>
                  </>}
                <TouchableOpacity style={[styles.postMenuItem, styles.postMenuCancel]} disabled={postMenuBusy} onPress={closePostMenu}>
                  <Text style={styles.postMenuCancelText}>
                    {postMenuBusy ? "İşleniyor..." : "Vazgeç"}
                  </Text>
                </TouchableOpacity>
              </> : null}
          </MenuBottomSheet>

      <PostLikersSheet visible={likesOpen} postId={likesPostId} onClose={() => setLikesOpen(false)} />
      {commentPostId != null && <CommentsSheet
        key={commentPostId}
        visible
        postId={commentPostId}
        currentUser={user}
        onClose={closeComments}
        onCommentCountChange={delta => handlePostCommentCountChange(commentPostId, delta)}
        onOpenUserProfile={profile => {
          closeComments();
          openUserProfile(profile);
        }}
      />}
      <AvatarQuickActionsModal visible={!!avatarQuickActionsProfile} onClose={() => setAvatarQuickActionsProfile(null)} profile={avatarQuickActionsProfile} currentUserId={user?.id || currentUserIdRef.current} onOpenProfile={() => {
      const target = avatarQuickActionsProfile;
      setAvatarQuickActionsProfile(null);
      if (!target?.id) return;
      openUserProfile(target);
    }} />

      <Modal visible={heartModalOpen} transparent animationType="fade" onRequestClose={closeHeartModal}>
        <View style={styles.heartOverlay}>
          <Pressable accessibilityRole="button" accessibilityLabel="Kalp mesajını kapat" style={styles.heartOverlayBackdrop} onPress={closeHeartModal} />
          <View pointerEvents="box-none" style={styles.heartOverlayContent}>
            <Animated.View pointerEvents="none" style={[styles.heartAura, {
            opacity: heartAuraOpacity,
            transform: [{
              scale: heartAuraScale
            }]
          }]} />
            <Animated.View style={[styles.heartModalCard, {
            transform: [{
              translateY: heartCardFloat
            }]
          }]}>
              <View style={styles.heartModalIconWrap}>
                <Ionicons name="heart" size={24} color="#FFFFFF" />
              </View>
              {heartModalPhase === "loading" ? <>
                  <Text style={styles.heartModalTitle}>
                    Senin için hazırlanıyor
                  </Text>
                  <Text style={styles.heartModalText}>
                    {personalizedGreeting}. Sana iyi gelecek, yumuşak ve
                    destekleyici bir alan hazırlıyoruz.
                  </Text>
                  <View style={styles.heartModalDots}>
                    {heartDotAnims.map((anim, index) => <Animated.View key={`heart-dot-${index}`} style={[styles.heartModalDot, {
                  opacity: anim,
                  transform: [{
                    scale: anim.interpolate({
                      inputRange: [0.35, 1],
                      outputRange: [0.9, 1.15]
                    })
                  }]
                }]} />)}
                  </View>
                </> : <>
                  <Text style={styles.heartModalTitle}>Seninleyiz</Text>
                  <Text style={styles.heartModalQuote}>
                    {activeHeartMessage?.text || DEFAULT_HEART_MESSAGES[0]?.text || ""}
                  </Text>
                </>}
            </Animated.View>
          </View>
        </View>
      </Modal>

      {gazetteOpen ? null : <View style={[styles.fabHeartWrap, {
      bottom: floatingActions.heartBottom, right:floatingActions.heartRight
    }]}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Kalbine iyi gelecek bir mesaj" hitSlop={4} activeOpacity={0.88} style={styles.fabHeartButton} onPress={openHeartModal}>
          <Ionicons name="heart" size={19} color={PRIMARY} />
        </TouchableOpacity>
      </View>}
    </SafeAreaView>;
}
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF"
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 8
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#3a1f1a"
  },
  psychHeader: {
    paddingHorizontal: 18,
    paddingTop: 5
  },
  heroCard: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingTop: 0,
    paddingBottom: 0,
    borderBottomWidth: 0,
    borderBottomColor: "#E8E8EB"
  },
  heroStickyWrap: {
    backgroundColor: "#FFFFFF",
    flexShrink: 0,
    overflow: "hidden",
    zIndex: 20
  },
  feedScroll: {
    flex: 1,
    overflow: "hidden"
  },
  primaryFeedTabs: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E8E8EB"
  },
  headerNotificationButton: {
    ...HEADER_BUTTON_SHAPE,
    flexShrink: 0
  },
  headerNotificationDot: {
    position: "absolute",
    top: 8,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: PRIMARY,
    borderWidth: 1,
    borderColor: "#FFFFFF"
  },
  heroTopRow: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 2,
    paddingVertical: 0
  },
  heroIdentityRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minWidth: 0
  },
  heroLogo: {
    width: 56,
    height: 56
  },
  heroBrandSlot: {
    flex: 1,
    minWidth: 0
  },
  heroBrandText: {
    fontSize: 17,
    lineHeight: 34,
    includeFontPadding: false,
    color: PRIMARY,
    fontFamily: "TanPearl",
    // TanPearl'in kalin kesimi yok (fontWeight yazi tipini degistirir); ayni renkte
    // ince golge ile harfler kalinlastirilir.
    textShadowColor: PRIMARY,
    textShadowOffset: { width: 0.6, height: 0 },
    textShadowRadius: 0.6,
    // Leave room for the TanPearl wordmark's glyph overhang.
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexShrink: 1
  },
  heroGreetingText: {
    fontFamily: "TanPearl",
    fontSize: 16,
    paddingRight: 8,
    includeFontPadding: false,
    lineHeight: 26,
    fontWeight: "400",
    textShadowColor: "transparent"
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
    borderColor: "#D8DDE7"
  },
  heroIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    position: "relative"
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
    borderColor: "#FFFFFF"
  },
  heroTabsShell: {
    marginTop: 18
  },
  tabs: {
    flexDirection: "row",
    paddingHorizontal: 5,
    paddingVertical: 5,
    gap: 8,
    backgroundColor: "#EDE3DD",
    borderRadius: 999
  },
  tabButton: {
    flex: 1,
    backgroundColor: "transparent",
    paddingVertical: 11,
    borderRadius: 999,
    alignItems: "center"
  },
  tabActive: {
    backgroundColor: "#000000"
  },
  tabText: {
    color: "#7A655D",
    fontWeight: "700",
    fontSize: 14
  },
  tabTextActive: {
    color: "#fff"
  },
  quickActionRow: {
    paddingTop: 16,
    paddingRight: 6,
    gap: 10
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
    borderColor: "#F0E6E0"
  },
  quickActionIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center"
  },
  quickActionText: {
    color: "#2A1D19",
    fontSize: 12,
    fontWeight: "700"
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 6
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center"
  },
  dateText: {
    color: "#3a1f1a",
    fontWeight: "700"
  },
  list: {
    paddingHorizontal: 0,
    paddingTop: 10,
    gap: 12,
    paddingBottom: 140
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
    elevation: 2
  },
  taskDone: {
    opacity: 0.6
  },
  taskHighlight: {
    borderWidth: 2,
    borderColor: PRIMARY,
    shadowColor: PRIMARY,
    shadowOpacity: 0.35,
    shadowRadius: 16
  },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center"
  },
  taskBody: {
    flex: 1
  },
  taskTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#3a1f1a"
  },
  taskDesc: {
    marginTop: 4,
    fontSize: 12,
    color: "#7b5b52"
  },
  historyRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8
  },
  historyPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: "#f2f2f2"
  },
  historyPillActive: {
    backgroundColor: "#000000"
  },
  historyText: {
    fontSize: 10,
    color: "#6b4a3f",
    fontWeight: "700"
  },
  historyTextActive: {
    color: "#fff"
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
    flex: 1
  },
  primaryButton: {
    marginTop: 10,
    backgroundColor: PRIMARY,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center"
  },
  primaryButtonText: {
    color: "#fff",
    fontWeight: "700"
  },
  smallMuted: {
    marginTop: 6,
    fontSize: 12,
    color: "#8b5b52"
  },
  emptyText: {
    marginTop: 40,
    textAlign: "center",
    color: "#999",
    ...EMPTY_DESCRIPTION
  },
  feedErrorWrap: {
    marginTop: 48,
    alignItems: "center",
    paddingHorizontal: 32
  },
  feedErrorTitle: {
    marginTop: 12,
    fontSize: 15,
    fontWeight: "800",
    color: "#334155"
  },
  feedErrorText: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: "#94A3B8",
    textAlign: "center"
  },
  feedErrorBtn: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: PRIMARY,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 14
  },
  feedErrorBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800"
  },
  skeletonBlock: {
    backgroundColor: "#E9EDF3",
    borderRadius: 12
  },
  gazetteWrap: {
    paddingBottom: 0
  },
  discoverWrap: {
    paddingHorizontal: 0,
    paddingBottom: 160,
    paddingTop: 0
  },
  avatarFallbackBase: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEF1F5"
  },
  avatarFallbackTextBase: {
    color: "#667085",
    fontWeight: "800",
    letterSpacing: -0.2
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
    shadowOffset: {
      width: 0,
      height: 8
    },
    elevation: 2
  },
  appointmentHighlightTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12
  },
  appointmentHighlightEyebrow: {
    color: "#8A94A6",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase"
  },
  appointmentHighlightBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14
  },
  appointmentHighlightAvatarWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#FFF4ED",
    borderWidth: 1,
    borderColor: "#F3DED2"
  },
  appointmentHighlightAvatar: {
    width: "100%",
    height: "100%"
  },
  appointmentHighlightAvatarText: {
    fontSize: 13
  },
  appointmentHighlightName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 3
  },
  appointmentHighlightDate: {
    fontSize: 12,
    fontWeight: "700",
    color: "#A34A38",
    marginBottom: 4
  },
  appointmentHighlightHint: {
    fontSize: 11,
    lineHeight: 17,
    color: "#667085"
  },
  tasksHeader: {
    paddingHorizontal: 18,
    paddingTop: 18
  },
  tasksTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1f2937",
    marginBottom: 12
  },
  taskFrequencyTabs: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: "#f1e7e3",
    padding: 6,
    borderRadius: 18
  },
  taskFreqBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: "center"
  },
  taskFreqBtnActive: {
    backgroundColor: "#000000"
  },
  taskFreqText: {
    color: "#6b4a3f",
    fontWeight: "700",
    fontSize: 13
  },
  taskFreqTextActive: {
    color: "#fff"
  },
  dayRow: {
    marginTop: 14
  },
  dayPill: {
    width: 64,
    height: 86,
    borderRadius: 18,
    backgroundColor: "#f5efec",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10
  },
  dayPillActive: {
    backgroundColor: "#000000"
  },
  dayLabel: {
    fontSize: 11,
    color: "#7b5b52",
    fontWeight: "700",
    marginBottom: 6
  },
  dayLabelActive: {
    color: "#fff"
  },
  dayNumber: {
    fontSize: 18,
    color: "#1f2937",
    fontWeight: "800"
  },
  dayNumberActive: {
    color: "#fff"
  },
  progressCard: {
    marginTop: 16,
    backgroundColor: "#FFF7F3",
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: "#EEDFD6"
  },
  progressTitle: {
    color: PRIMARY,
    fontWeight: "800",
    textTransform: "uppercase",
    fontSize: 12,
    marginBottom: 6
  },
  progressValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#2f1d1a",
    marginBottom: 10
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#f7f3f1",
    overflow: "hidden"
  },
  progressFill: {
    height: "100%",
    backgroundColor: PRIMARY
  },
  progressHint: {
    marginTop: 10,
    color: "#7b5b52",
    fontSize: 12
  },
  greetingRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  greetingTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#101A35",
    letterSpacing: -0.4
  },
  greetingRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12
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
    shadowOffset: {
      width: 0,
      height: 4
    },
    elevation: 4
  },
  avatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#fff",
    overflow: "hidden"
  },
  avatarSmallImg: {
    width: "100%",
    height: "100%"
  },
  psychComplaintsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12
  },
  psychComplaintsTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1f2937"
  },
  psychBadge: {
    backgroundColor: "#f1e7e3",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14
  },
  psychBadgeText: {
    color: PRIMARY,
    fontWeight: "700",
    fontSize: 12
  },
  psychComplaintCard: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 16,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2
  },
  psychTag: {
    alignSelf: "flex-start",
    backgroundColor: "#f8e7e1",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 8
  },
  psychTagText: {
    color: PRIMARY,
    fontWeight: "800",
    fontSize: 11,
    letterSpacing: 0.6
  },
  psychComplaintTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1f2937",
    marginBottom: 8
  },
  psychMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12
  },
  psychMetaText: {
    color: "#9ca3af",
    fontSize: 12
  },
  psychOfferRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#f7f1ee",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12
  },
  psychOfferAvatars: {
    flexDirection: "row"
  },
  psychOfferAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#dfe7f2",
    marginRight: -6,
    borderWidth: 1,
    borderColor: "#fff"
  },
  psychOfferText: {
    color: PRIMARY,
    fontWeight: "700",
    flex: 1
  },
  psychOfferBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 18,
    paddingVertical: 12,
    alignItems: "center"
  },
  psychOfferBtnText: {
    color: "#fff",
    fontWeight: "700"
  },
  feedTabsStickyWrap: {
    backgroundColor: "#FFFFFF",
    paddingTop: 6,
    paddingBottom: 6,
    zIndex: 25
  },
  feedTabsWrap: {
    marginHorizontal: 16,
    flexDirection: "row",
    backgroundColor: "#F7F8FA",
    borderRadius: 18,
    padding: 4,
    gap: 4
  },
  feedTabButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    minHeight: 38,
    paddingHorizontal: 8
  },
  feedTabButtonActive: {
    backgroundColor: "#000000"
  },
  feedTabText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#7E8797"
  },
  feedTabTextActive: {
    color: "#FFFFFF"
  },
  feedSectionHeader: {
    marginTop: 10,
    marginBottom: 2,
    paddingHorizontal: 32
  },
  feedInlineLoader: {
    marginTop: 18,
    marginBottom: 10
  },
  taskSkeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    width: "100%"
  },
  taskSkeletonCheck: {
    width: 28,
    height: 28,
    borderRadius: 8
  },
  taskSkeletonTitle: {
    width: "62%",
    height: 13,
    borderRadius: 999,
    marginBottom: 8
  },
  taskSkeletonText: {
    width: "88%",
    height: 11,
    borderRadius: 999
  },
  offerSkeletonTitle: {
    width: "48%",
    height: 14,
    borderRadius: 999,
    marginBottom: 12
  },
  offerSkeletonText: {
    width: "92%",
    height: 11,
    borderRadius: 999,
    marginBottom: 8
  },
  offerSkeletonTextShort: {
    width: "58%",
    height: 11,
    borderRadius: 999
  },
  postCard: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 0
  },
  postBody: {
    paddingLeft: 52
  },
  postHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    minHeight: 40,
    marginBottom: 6,
    gap: 6
  },
  postHeaderRightSpacer: {
    width: 28,
    height: 28
  },
  postUserRow: {
    position: "relative",
    flexDirection: "row",
    alignItems: "flex-start",
    flex: 1,
    minWidth: 0
  },
  postAvatar: {
    position: "absolute",
    left: -52,
    top: 0,
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: "hidden",
    backgroundColor: "#F2E6E1"
  },
  postAvatarImg: {
    width: "100%",
    height: "100%"
  },
  postAvatarText: {
    fontSize: 13
  },
  postMetaWrap: {
    flex: 1,
    minWidth: 0,
    paddingTop: 1,
    paddingRight: 4,
    justifyContent: "center"
  },
  postNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
    minWidth: 0,
    alignSelf: "flex-start"
  },
  postName: {
    fontWeight: "800",
    color: "#111827",
    fontSize: 14,
    lineHeight: 17,
    letterSpacing: -0.2,
    flexShrink: 1
  },
  postMetaLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
    flexWrap: "nowrap"
  },
  postUsername: {
    fontSize: 10,
    lineHeight: 13,
    color: "#8891A2",
    fontWeight: "500",
    flexShrink: 1
  },
  postMetaDot: {
    fontSize: 10,
    lineHeight: 13,
    color: "#B0B6C2",
    fontWeight: "500"
  },
  postTypeWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 0
  },
  postTypeText: {
    fontSize: 10,
    lineHeight: 13,
    color: PRIMARY,
    fontWeight: "700"
  },
  postTimeText: {
    fontSize: 10,
    lineHeight: 13,
    color: "#8891A2",
    fontWeight: "500",
    flexShrink: 0
  },
  postVerifiedBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center"
  },
  postMediaGrid: {
    width: "100%",
    borderRadius: 0,
    overflow: "hidden",
    backgroundColor: "transparent",
    marginBottom: 12,
    position: "relative"
  },
  postMediaSingleCard: {
    width: POST_MEDIA_THUMB_WIDTH,
    height: 108,
    overflow: "hidden",
    position: "relative",
    borderRadius: 10
  },
  postMediaSingleImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "transparent"
  },
  postMediaSliderRow: {
    paddingRight: 10,
    gap: 2
  },
  postMediaSliderCard: {
    width: POST_MEDIA_THUMB_WIDTH,
    height: 108,
    overflow: "hidden",
    position: "relative",
    borderRadius: 10
  },
  postMediaTopCaption: {
    marginTop: 2,
    marginBottom: 12
  },
  postMediaFourInlineRow: {
    width: "100%",
    flexDirection: "row",
    gap: 2,
    justifyContent: "flex-start"
  },
  postMediaFourInlineCard: {
    width: POST_MEDIA_THUMB_WIDTH,
    height: 108,
    overflow: "hidden",
    position: "relative",
    borderRadius: 10
  },
  postMediaDotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: 8
  },
  postMediaDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: "#D5D9E1"
  },
  postMediaDotActive: {
    width: 14,
    backgroundColor: PRIMARY
  },
  postMediaGridImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "transparent"
  },
  imageViewerOverlay: {
    flex: 1,
    backgroundColor: "rgba(8,10,16,0.96)"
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
    justifyContent: "space-between"
  },
  imageViewerCloseBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)"
  },
  imageViewerCounterPill: {
    minWidth: 62,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)"
  },
  imageViewerCounterSpacer: {
    width: 42,
    height: 42
  },
  imageViewerCounterText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700"
  },
  imageViewerPager: {
    flex: 1
  },
  imageViewerPagerContent: {
    alignItems: "center"
  },
  imageViewerPage: {
    width: SCREEN.width,
    height: SCREEN.height,
    alignItems: "center",
    justifyContent: "center"
  },
  imageViewerPinchWrap: {
    width: SCREEN.width,
    height: SCREEN.height,
    alignItems: "center",
    justifyContent: "center"
  },
  imageViewerTapTarget: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center"
  },
  imageViewerImage: {
    width: SCREEN.width,
    height: SCREEN.height * 0.84
  },
  imageViewerDotsWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8
  },
  imageViewerDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.35)"
  },
  imageViewerDotActive: {
    width: 20,
    backgroundColor: "#ffffff"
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
    overflow: "hidden"
  },
  postAudioBottom: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  postAudioPlayBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: {
      width: 0,
      height: 4
    },
    elevation: 3
  },
  postAudioWaveWrap: {
    flex: 1,
    height: 24,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 3,
    paddingRight: 0,
    overflow: "hidden"
  },
  postAudioSeekWrap: {
    flex: 1,
    justifyContent: "center"
  },
  postAudioProgressTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: -2,
    height: 3,
    borderRadius: 999,
    backgroundColor: "rgba(231,121,54,0.14)",
    overflow: "hidden"
  },
  postAudioProgressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: PRIMARY
  },
  postAudioWaveBar: {
    width: 4,
    borderRadius: 999,
    backgroundColor: PRIMARY
  },
  postAudioElapsed: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: -0.2,
    minWidth: 42,
    textAlign: "right"
  },
  postActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
    paddingBottom: 10,
    gap: 4
  },
  postActionsLeft: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center"
  },
  postActionButton: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center"
  },
  postLikeButtonInner: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center"
  },
  postLikeBurst: {
    position: "absolute",
    width: 24,
    height: 24,
    borderRadius: 999,
    backgroundColor: "rgba(240,68,56,0.18)"
  },
  saveActionWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4
  },
  likeCountInline: {
    fontSize: 10,
    color: "#98A0AE",
    marginRight: 4,
    fontWeight: "500",
    letterSpacing: 0
  },
  likeCountInlineActive: {
    color: "#111111",
    fontWeight: "700"
  },
  postText: {
    color: "#222631",
    lineHeight: 25,
    fontSize: 16,
    fontWeight: "400",
    letterSpacing: -0.25
  },
  postTextTop: {
    marginBottom: 10
  },
  postHashtagText: {
    color: PRIMARY,
    fontSize: 11,
    lineHeight: 18,
    fontWeight: "500",
    marginBottom: 4
  },
  postHashtagInline: {
    color: PRIMARY,
    fontWeight: "700"
  },
  postContentSeparator: {
    height: 0,
    marginTop: 6
  },
  postSeparator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#E5E7EB",
    marginHorizontal: -16
  },
  specialPostWrap: {
    marginBottom: 8
  },
  thoughtCard: {
    minHeight: 0,
    paddingHorizontal: 2,
    paddingVertical: 2,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 0
  },
  thoughtCardQuote: {
    width: 18,
    height: 18,
    marginTop: 2,
    tintColor: PRIMARY
  },
  thoughtCardText: {
    flex: 1,
    marginBottom: 0,
    fontSize: 15,
    lineHeight: 22,
    fontStyle: "italic",
    color: "#596070"
  },
  poemCard: {
    paddingHorizontal: 5,
    paddingTop: 5,
    paddingBottom: 5,
    alignItems: "flex-start"
  },
  poemCardExpanded: {
    width: "100%"
  },
  poemCardCenter: {
    alignItems: "center"
  },
  poemCardRight: {
    alignItems: "flex-end"
  },
  poemCardTitle: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 8,
    textAlign: "left"
  },
  poemCardBody: {
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 8,
    textAlign: "left",
    color: "#FFFFFF"
  },
  poemCardAuthor: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 12,
    textAlign: "left"
  },
  poemPlain: {
    marginBottom: 4
  },
  poemPlainTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#6B7280",
    letterSpacing: 0.3,
    marginBottom: 8
  },
  poemPlainBody: {
    marginBottom: 0,
    fontSize: 16,
    lineHeight: 27,
    color: "#2A2A2E"
  },
  poemPlainAuthor: {
    marginTop: 10,
    fontSize: 13,
    fontStyle: "italic",
    color: "#8A8F9C"
  },
  bookQuoteCard: {
    marginBottom: 6,
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    paddingTop: 14,
    paddingBottom: 14,
    paddingLeft: 22,
    paddingRight: 18
  },
  bookQuoteSpine: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 5
  },
  bookQuoteMark: {
    fontSize: 44,
    lineHeight: 40,
    fontWeight: "800",
    marginBottom: -6
  },
  bookQuoteBody: {
    marginBottom: 0,
    fontSize: 15,
    lineHeight: 24,
    fontStyle: "italic"
  },
  bookQuoteFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1
  },
  bookQuoteCite: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.2
  },
  specialPostMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 8
  },
  specialPostBadge: {
    backgroundColor: "rgba(181,82,57,0.12)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: "48%"
  },
  specialPostBadgeText: {
    color: PRIMARY,
    fontSize: 11,
    fontWeight: "700"
  },
  specialPostTitle: {
    color: "#1f2937",
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 4
  },
  bookNoteCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 10
  },
  bookNoteCoverCard: {
    width: 88,
    height: 88,
    borderRadius: 20,
    overflow: "hidden"
  },
  bookNoteCover: {
    width: "100%",
    height: "100%"
  },
  bookNoteMeta: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center"
  },
  bookNoteTitle: {
    color: "#20242C",
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "800",
    marginBottom: 6
  },
  bookNoteAuthor: {
    color: "#8A8F9C",
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 4
  },
  bookNoteKind: {
    color: "#8A8F9C",
    fontSize: 12,
    lineHeight: 17
  },
  specialBookCoverWrap: {
    position: "relative",
    marginBottom: 10
  },
  specialBookCover: {
    width: "100%",
    height: 196,
    borderRadius: 16,
    backgroundColor: "#f1e7e3"
  },
  specialBookCoverOverlayTop: {
    position: "absolute",
    top: 12,
    left: 12
  },
  specialBookCoverOverlayBottom: {
    position: "absolute",
    right: 12,
    bottom: 12,
    maxWidth: "72%",
    backgroundColor: "rgba(15,23,42,0.52)",
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  specialBookCoverBadge: {
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  specialBookCoverBadgeText: {
    color: PRIMARY,
    fontSize: 11,
    fontWeight: "800"
  },
  specialBookCoverTitle: {
    color: "#fff",
    fontSize: 14,
    lineHeight: 18,
    textAlign: "right",
    fontWeight: "800"
  },
  specialPostBody: {
    marginBottom: 0,
    lineHeight: 21
  },
  readMoreText: {
    color: PRIMARY,
    fontWeight: "700",
    marginBottom: 10
  },
  poemReadMoreText: {
    color: "#FFFFFF"
  },
  poemReadMoreButton: {
    alignSelf: "flex-end",
    marginTop: -2,
    marginBottom: 6
  },
  fabHeartWrap: {
    position: "absolute",
    right: 22,
    zIndex: 1001
  },
  fabHeartButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F3DED3",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: {
      width: 0,
      height: 4
    },
    elevation: 6
  },
  heartOverlay: {
    flex: 1,
    backgroundColor: "rgba(255,250,247,0.74)"
  },
  heartOverlayBackdrop: {
    ...StyleSheet.absoluteFill
  },
  heartOverlayContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28
  },
  heartAura: {
    position: "absolute",
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: "#FDE9DE"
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
    shadowOffset: {
      width: 0,
      height: 10
    },
    elevation: 8
  },
  heartModalIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16
  },
  heartModalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1F2937",
    marginBottom: 8,
    textAlign: "center"
  },
  heartModalText: {
    fontSize: 14,
    lineHeight: 22,
    color: "#7A8598",
    textAlign: "center"
  },
  heartModalDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 18
  },
  heartModalDot: {
    width: 9,
    height: 9,
    borderRadius: 999,
    backgroundColor: PRIMARY
  },
  heartModalQuote: {
    marginTop: 18,
    fontSize: 13,
    lineHeight: 21,
    color: "#5F6675",
    textAlign: "center",
    fontStyle: "italic"
  },
  commentOverlay: {
    flex: 1,
    justifyContent: "flex-end"
  },
  commentBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)"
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
    bottom: 0
  },
  commentHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#e5e7eb",
    alignSelf: "center",
    marginBottom: 8
  },
  commentDragArea: {
    paddingTop: 2,
    paddingBottom: 4
  },
  commentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 8
  },
  commentTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937"
  },
  commentListView: {
    flex: 1
  },
  commentList: {
    paddingTop: 10,
    paddingBottom: 150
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
    borderRadius: 999
  },
  replyList: {
    marginTop: 8,
    gap: 8
  },
  replyItem: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    padding: 8
  },
  replyAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#f1e7e3"
  },
  replyAvatarText: {
    fontSize: 9
  },
  replyContent: {
    flex: 1
  },
  commentComposerWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    gap: 8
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
    borderRadius: 12
  },
  replyBannerLeft: {
    flex: 1,
    marginRight: 8
  },
  replyBannerLabel: {
    color: PRIMARY,
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 2
  },
  replyBannerText: {
    color: "#6b7280",
    fontSize: 12
  },
  replyBannerClose: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center"
  },
  commentInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  commentInputAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#f1e7e3"
  },
  commentInputAvatarText: {
    fontSize: 10
  },
  commentInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#ead9d3",
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#111827",
    backgroundColor: "#fff"
  },
  commentSend: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center"
  },
  reportOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,
    padding: 0,
    paddingBottom: 0
  },
  postMenuOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,
    padding: 0,
    paddingBottom: 0
  },
  postMenuCard: {
    width: "100%",
    maxWidth: 560,
    backgroundColor: "#fff",
    borderRadius: 0,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#F1E3DA",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 14
    },
    shadowOpacity: 0,
    shadowRadius: 24,
    elevation: 0,
    maxHeight: "88%",
    alignSelf: "center",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
    marginBottom: 0
  },
  postMenuTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 10
  },
  postMenuItem: {
    minHeight: 48,
    paddingVertical: 12,
    justifyContent: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#F0F1F4"
  },
  postMenuItemText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827"
  },
  postMenuDangerText: {
    color: "#dc2626"
  },
  postMenuCancel: {
    minHeight: 48,
    justifyContent: "center",
    marginTop: 6
  },
  postMenuCancelText: {
    fontSize: 14,
    fontWeight: "700",
    color: PRIMARY
  },
  reportCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 0,
    padding: 16,
    maxWidth: 560,
    maxHeight: "88%",
    alignSelf: "center",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
    marginBottom: 0,
    shadowOpacity: 0,
    elevation: 0
  },
  reportTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937",
    marginBottom: 6
  },
  reportHint: {
    color: "#6b7280",
    fontSize: 12,
    marginBottom: 10
  },
  reportInput: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 12,
    padding: 10,
    color: "#111827",
    marginBottom: 12
  },
  reportActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10
  },
  reportCancel: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#f1e7e3"
  },
  reportCancelText: {
    color: PRIMARY,
    fontWeight: "700"
  },
  reportSend: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: PRIMARY
  },
  reportSendText: {
    color: "#fff",
    fontWeight: "700"
  }
});
