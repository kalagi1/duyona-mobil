import { subscribeReposts } from "../src/services/reposts";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation } from "../src/lib/safeNavigation";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import {
  Alert,
  ActivityIndicator,
  Animated,
  Easing,
  Dimensions,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import AppHeader from "./AppHeader";
import FeedPostCard from "./FeedPostCard";
import ProfileActionMenu from "./ProfileActionMenu";
import StoryViewerModal from "./StoryViewerModal";
import VideoPlayer from "../components/psychologistProfile/videoPlayer";
import UserProfileScreen from "../components/UserProfileScreen";
import { EmptyState } from "../profile/_settingsShared";
import {
  useEducationsQuery,
  useProfileCertificatesQuery,
  useProfileQuery,
  useServiceAreasQuery,
  useStoriesQuery,
  useUserBlocksQuery,
} from "../src/hooks/useAppQueries";
import { API_CONFIG } from "../src/config/api";
import ProfileCoverFallback from "./ProfileCoverFallback";
import apiClient from "../src/lib/apiClient";
import { fileToBase64DataUri, postWithMediaFallback } from "../src/lib/mediaUpload";
import { optimizeImageForUpload } from "../src/lib/optimizeImageUpload";
import { queryClient } from "../src/lib/queryClient";
import {
  addCloseFriend,
  fetchCloseFriends,
  removeCloseFriend,
} from "../src/services/closeFriends";
import { saveArchivedPost } from "../src/services/archivedPosts";
import { queryKeys } from "../src/services/queryOptions";
import { isThoughtStylePost } from "../src/lib/postClassification";
import {
  filterBlockedPosts,
  isUserBlockedByList,
  mergeBlockedUserIntoList,
  removeBlockedUserFromList,
} from "../src/lib/blockedUsers";
import { mergePsychologistSettingsIntoProfile } from "../src/lib/psychologistAvailability";

const MAIN_COLOR = "#A34A38";
const FOLLOWING_GREEN = "#2E7D32";
const TEXT_DARK = "#1F2937";
const TEXT_MUTED = "#6B7280";
const SOFT_BG = "#F8F8F8";
const WINDOW_WIDTH = Dimensions.get("window").width;
const DEFAULT_PSYCH_AREAS = [
  "Anksiyete",
  "Depresyon",
  "Stres Yönetimi",
  "İlişki Sorunları",
];
const PROFILE_STORY_IMAGE_DURATION_MS = 5500;
const PROFILE_STORY_VIDEO_DURATION_MS = 9000;
const STORY_META_MARKER = "__DUYONA_STORY_META__=";
const PENDING_TAB_KEY = "@duyona_pending_tab_redirect";
const EMPTY_LIST = [];
const MAX_INTRO_VIDEO_DURATION_MS = 60 * 1000;
const MAX_INTRO_VIDEO_SIZE_BYTES = 100 * 1024 * 1024;

const VIDEO_MIME_BY_EXTENSION = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};

const getFileExtension = (value) => {
  const safe = String(value || "").trim();
  const lastDot = safe.lastIndexOf(".");
  if (lastDot < 0) return "";
  return safe.slice(lastDot + 1).toLowerCase();
};

const normalizeIntroVideoAsset = (asset) => {
  const rawName = String(asset?.fileName || asset?.name || "").trim();
  const rawType = String(asset?.mimeType || asset?.type || "")
    .trim()
    .toLowerCase();
  let extension = getFileExtension(rawName);

  if (!extension) {
    if (rawType.includes("quicktime")) extension = "mov";
    else if (rawType.includes("webm")) extension = "webm";
    else extension = "mp4";
  }

  const normalizedType =
    VIDEO_MIME_BY_EXTENSION[extension] || rawType || "video/mp4";
  const normalizedName = rawName || `intro-${Date.now()}.${extension}`;

  return {
    uri: asset?.uri,
    name: normalizedName,
    type: normalizedType,
  };
};

const getApiErrorMessage = (error, fallbackMessage) => {
  const data = error?.response?.data;
  if (typeof data?.message === "string" && data.message.trim()) {
    return data.message.trim();
  }
  const validationErrors = data?.errors;
  if (validationErrors && typeof validationErrors === "object") {
    const firstError = Object.values(validationErrors).flat().find(Boolean);
    if (typeof firstError === "string" && firstError.trim()) {
      return firstError.trim();
    }
  }
  return fallbackMessage;
};

function MoodQuickIcon({ color = MAIN_COLOR }) {
  return <MaterialIcons name="self-improvement" size={22} color={color} />;
}


const DUYONA_LOGO = require("../../assets/images/duyona-logo.png");

// duyona.com acilis ekraniyla birebir ayni: krem zemin, kiremit logo karosu
// (yaylanarak gelir), serif "Duyona" + "Yalniz degilsin." (asagidan belirir),
// ince cizgi 0'dan 120'ye uzar.
function ProfileLoadingScreen({ insets }) {
  const enter = useRef(new Animated.Value(0)).current;
  const textIn = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(enter, {
      toValue: 1,
      stiffness: 150,
      damping: 12,
      mass: 1,
      useNativeDriver: true,
    }).start();
    Animated.timing(textIn, {
      toValue: 1,
      duration: 500,
      delay: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    Animated.timing(bar, {
      toValue: 120,
      duration: 1800,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: false,
    }).start();
  }, [enter, textIn, bar]);

  const logoScale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  const logoRotate = enter.interpolate({ inputRange: [0, 1], outputRange: ["-10deg", "0deg"] });
  const textY = textIn.interpolate({ inputRange: [0, 1], outputRange: [20, 0] });

  return (
    <View
      style={[
        styles.profileLoadingWrap,
        { paddingTop: insets?.top || 0, paddingBottom: insets?.bottom || 0 },
      ]}
    >
      <Animated.View
        style={[
          styles.profileLoadingTile,
          { opacity: enter, transform: [{ scale: logoScale }, { rotate: logoRotate }] },
        ]}
      >
        <Image source={DUYONA_LOGO} resizeMode="contain" style={styles.profileLoadingLogo} />
      </Animated.View>

      <Animated.View
        style={[styles.profileLoadingTextWrap, { opacity: textIn, transform: [{ translateY: textY }] }]}
      >
        <Text style={styles.profileLoadingTitle}>Duyona</Text>
        <Text style={styles.profileLoadingSub}>Yalnız değilsin.</Text>
      </Animated.View>

      <Animated.View style={[styles.profileLoadingBar, { width: bar }]} />
    </View>
  );
}

const isThoughtTabPost = (post) => isThoughtStylePost(post);
const getProfileInitials = (value) => {
  const safe = String(value || "").trim();
  if (!safe) return "PS";
  const parts = safe.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
};

const isSafeLocalImageUri = (uri) => {
  const value = String(uri || "")
    .trim()
    .toLowerCase();
  return (
    value.startsWith("file://") ||
    value.startsWith("http://") ||
    value.startsWith("https://")
  );
};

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

const isCloseFriendsStoryItem = (item) => {
  if (
    item?.close_friends_only === true ||
    item?.close_friends_only === 1 ||
    item?.close_friends_only === "1"
  ) {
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
  if (
    raw.includes("close_friends") ||
    raw.includes("close-friends") ||
    raw.includes("closefriends") ||
    raw.includes("yakin") ||
    raw.includes("yakın")
  ) {
    return true;
  }
  const parsed = parseStoryCaption(item?.caption);
  return String(parsed?.audience || "").toLowerCase() === "close_friends";
};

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

export default function PsychologistDetailScreen({
  profileId,
  profileRole,
  initialProfile,
  forceOwnProfile = false,
} = {}) {
  // Bu ekran hem Tabs.tsx'in klasik react-navigation Tab.Navigator'i icinde
  // (kendi profilin), hem de duz bir expo-router route'u olarak
  // (/appointment/detail -> baska bir kullanicinin profili) kullaniliyor.
  // Ikinci durumda NavigationIndependentTree disinda kaldigi icin
  // useNavigation() context bulamayip throw ediyor - try/catch ile koruyoruz.
  let navigation = null;
  try {
    navigation = useNavigation();
  } catch {
    navigation = null;
  }
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState(null);
  const [initialSkeletonVisible, setInitialSkeletonVisible] =
    useState(!!profileId);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState("about");
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewFilter, setReviewFilter] = useState(0);
  const initialExternalRole = String(
    profileRole || initialProfile?.role || "",
  ).toLowerCase();
  const [activeOwnTab, setActiveOwnTab] = useState(
    profileId &&
      (initialExternalRole === "psychologist" || initialExternalRole === "psy")
      ? "psychologist"
      : "thoughts",
  );
  const [storedRole, setStoredRole] = useState(null);
  const [userPosts, setUserPosts] = useState([]);
  useEffect(() => subscribeReposts((event) => {
    if (!event.data) return;
    setUserPosts((prev) => prev.map((item) => String(item.id) === String(event.postId) ? { ...item, ...event.data } : item));
  }), []);
  const [postsLocked, setPostsLocked] = useState(false);
  const [postsLockedMessage, setPostsLockedMessage] = useState("");
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [isCloseFriend, setIsCloseFriend] = useState(false);
  const [closeFriendBusy, setCloseFriendBusy] = useState(false);
  const [closeFriendCelebrationOpen, setCloseFriendCelebrationOpen] =
    useState(false);
  const [followState, setFollowState] = useState(
    initialProfile?.follow_status || "none",
  );
  const [followBusy, setFollowBusy] = useState(false);
  const [serviceAreaOptions, setServiceAreaOptions] = useState([]);
  const [ownEducations, setOwnEducations] = useState([]);
  const [ownCertificates, setOwnCertificates] = useState([]);
  const [editBio, setEditBio] = useState(false);
  const [editBioText, setEditBioText] = useState("");
  const [editAreas, setEditAreas] = useState(false);
  const [draftAreaIds, setDraftAreaIds] = useState([]);
  const [editEducation, setEditEducation] = useState(false);
  const [newEducationSchool, setNewEducationSchool] = useState("");
  const [newEducationField, setNewEducationField] = useState("");
  const [newEducationYear, setNewEducationYear] = useState("");
  const [newEducationFile, setNewEducationFile] = useState(null);
  const [editCertificate, setEditCertificate] = useState(false);
  const [newCertificateTitle, setNewCertificateTitle] = useState("");
  const [newCertificateOrg, setNewCertificateOrg] = useState("");
  const [newCertificateYear, setNewCertificateYear] = useState("");
  const [newCertificateFile, setNewCertificateFile] = useState(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [coverUploadBusy, setCoverUploadBusy] = useState(false);
  const [postMenuOpen, setPostMenuOpen] = useState(false);
  const [postMenuPost, setPostMenuPost] = useState(null);
  const [postMenuBusy, setPostMenuBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportPost, setReportPost] = useState(null);
  const [reportText, setReportText] = useState("");
  const [localCoverPreviewUri, setLocalCoverPreviewUri] = useState("");
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [profileStoryGroup, setProfileStoryGroup] = useState(null);
  const [profileStoryOpen, setProfileStoryOpen] = useState(false);
  const [profileStoryIndex, setProfileStoryIndex] = useState(0);
  const [profileStoryProgress, setProfileStoryProgress] = useState(0);
  const ownTabLineX = useRef(new Animated.Value(0)).current;
  const pendingCoverUploadRef = useRef(null);
  const initialProfileLoadedRef = useRef(!profileId);
  const initialPostsLoadedRef = useRef(!profileId);
  const externalRole =
    !forceOwnProfile && profileId
      ? String(profileRole || initialProfile?.role || "").toLowerCase()
      : "";
  const isExternalPsychologist =
    !forceOwnProfile && profileId
      ? externalRole === "psychologist" || externalRole === "psy"
      : false;
  const isOwnProfileRequest = forceOwnProfile || !profileId;
  const { data: ownProfileData, refetch: refetchOwnProfile } = useProfileQuery({
    enabled: isOwnProfileRequest,
  });
  const { data: serviceAreaOptionsQueryData } = useServiceAreasQuery({
    enabled: isOwnProfileRequest,
  });
  const { data: ownEducationsQueryData } = useEducationsQuery({
    enabled: isOwnProfileRequest,
  });
  const { data: ownCertificatesQueryData } = useProfileCertificatesQuery({
    enabled: isOwnProfileRequest,
  });
  const { data: blockedUsersQueryData } = useUserBlocksQuery({
    enabled: !isOwnProfileRequest,
  });
  const { data: storyGroupsQueryData } = useStoriesQuery({
    enabled: Boolean(profile?.id),
  });
  const serviceAreaOptionsData = serviceAreaOptionsQueryData ?? EMPTY_LIST;
  const ownEducationsData = ownEducationsQueryData ?? EMPTY_LIST;
  const ownCertificatesData = ownCertificatesQueryData ?? EMPTY_LIST;
  const blockedUsers = blockedUsersQueryData ?? EMPTY_LIST;
  const storyGroups = storyGroupsQueryData ?? EMPTY_LIST;

  useEffect(() => {
    setUserPosts((prev) => filterBlockedPosts(prev, blockedUsers));
  }, [blockedUsers]);

  useEffect(() => {
    initialProfileLoadedRef.current = !profileId;
    initialPostsLoadedRef.current = !profileId;
    setInitialSkeletonVisible(!!profileId);
  }, [profileId]);

  const loadProfile = useCallback(async () => {
    if (isOwnProfileRequest) {
      const result = await refetchOwnProfile();
      const nextProfile = result?.data || ownProfileData || null;
      setProfile(nextProfile);
      if (nextProfile?.role) {
        setStoredRole(nextProfile.role);
      }
      return;
    }

    try {
      let endpoint = "/profile";
      if (!forceOwnProfile && profileId && !isExternalPsychologist) {
        endpoint = `/users/${profileId}/profile`;
      } else if (!forceOwnProfile && profileId && isExternalPsychologist) {
        endpoint = `/psychologists/${profileId}`;
      }
      const { data } = await apiClient.get(endpoint);
      let mergedProfile = data || initialProfile || null;

      if (!forceOwnProfile && profileId && isExternalPsychologist) {
        try {
          const relationRes = await apiClient.get(
            `/users/${profileId}/profile`,
          );
          const relationData = relationRes?.data || {};
          mergedProfile = {
            ...(data || {}),
            follow_status: relationData?.follow_status || "none",
            is_private_account:
              relationData?.is_private_account ?? data?.is_private_account,
            can_view_posts:
              relationData?.can_view_posts ?? data?.can_view_posts,
            stats: {
              ...(data?.stats || {}),
              ...(relationData?.stats || {}),
            },
            followers:
              relationData?.followers ??
              data?.followers ??
              data?.stats?.followers,
            following:
              relationData?.following ??
              data?.following ??
              data?.stats?.following,
          };
        } catch {
          mergedProfile = {
            ...(data || {}),
            follow_status: data?.follow_status || "none",
          };
        }
      }

      if (!isOwnProfileRequest && isExternalPsychologist) {
        mergedProfile =
          await mergePsychologistSettingsIntoProfile(mergedProfile);
      }

      setProfile(mergedProfile);
      if (data && !profileId) {
        try {
          const raw = await AsyncStorage.getItem("user");
          const existing = raw ? JSON.parse(raw) : {};
          await AsyncStorage.setItem(
            "user",
            JSON.stringify({ ...existing, ...data }),
          );
        } catch {
          // ignore
        }
      }
    } catch (_err) {
      if (!forceOwnProfile && profileId && !isExternalPsychologist) {
        setProfile(initialProfile || null);
        return;
      }
      try {
        const raw = await AsyncStorage.getItem("user");
        const existing = raw ? JSON.parse(raw) : null;
        setProfile(existing || null);
      } catch {
        setProfile(null);
      }
    } finally {
      if (profileId) {
        initialProfileLoadedRef.current = true;
        if (initialPostsLoadedRef.current) {
          setInitialSkeletonVisible(false);
        }
      }
    }
  }, [
    forceOwnProfile,
    initialProfile,
    isExternalPsychologist,
    isOwnProfileRequest,
    ownProfileData,
    profileId,
    refetchOwnProfile,
  ]);

  const loadUserPosts = useCallback(
    async (targetUserId) => {
      if (!targetUserId) {
        setUserPosts([]);
        setPostsLocked(false);
        setPostsLockedMessage("");
        if (profileId) {
          initialPostsLoadedRef.current = true;
          if (initialProfileLoadedRef.current) {
            setInitialSkeletonVisible(false);
          }
        }
        return;
      }
      try {
        const { data } = await apiClient.get(`/users/${targetUserId}/posts`);
        setUserPosts(
          Array.isArray(data?.items) ? data.items.map(normalizeFeedPost) : [],
        );
        if (isExternalPsychologist) {
          setPostsLocked(false);
          setPostsLockedMessage("");
        } else {
          setPostsLocked(!!data?.locked);
          setPostsLockedMessage(data?.message || "");
        }
      } catch {
        setUserPosts([]);
        setPostsLocked(false);
        setPostsLockedMessage("");
      } finally {
        if (profileId) {
          initialPostsLoadedRef.current = true;
          if (initialProfileLoadedRef.current) {
            setInitialSkeletonVisible(false);
          }
        }
      }
    },
    [isExternalPsychologist, profileId],
  );

  useEffect(() => subscribeReposts((event) => {
    if (event.data) loadUserPosts(profile?.id || profileId || initialProfile?.id);
  }), [loadUserPosts, profile?.id, profileId, initialProfile?.id]);

  const loadReviews = useCallback(async (targetPsychologistId) => {
    if (!targetPsychologistId) {
      setReviews([]);
      return;
    }
    setReviewsLoading(true);
    try {
      const { data } = await apiClient.get(
        `/psychologists/${targetPsychologistId}/reviews`,
      );
      setReviews(Array.isArray(data) ? data : []);
    } catch {
      setReviews([]);
    } finally {
      setReviewsLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem("user");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (!profileId) {
            setProfile(parsed || null);
          }
          if (parsed?.role) {
            setStoredRole(parsed.role);
          }
        }
      } catch {
        // ignore
      }
      await loadProfile();
    })();
  }, [loadProfile, profileId, profileRole]);

  const handleProfileFocus = useCallback(() => {
    if (isOwnProfileRequest) {
      (async () => {
        try {
          const pendingTab = await AsyncStorage.getItem(PENDING_TAB_KEY);
          if (!pendingTab) return;
          await AsyncStorage.removeItem(PENDING_TAB_KEY);
          requestAnimationFrame(() => {
            navigation?.navigate?.(String(pendingTab));
          });
        } catch {
          // ignore
        }
      })();
      return;
    }
    loadProfile();
  }, [isOwnProfileRequest, loadProfile, navigation]);

  // navigation yoksa (bkz. yukaridaki not) react-navigation'in useFocusEffect'i
  // de ayni sebeple throw eder - sadece navigation gercekten mevcutsa 'focus'
  // olayina abone oluyoruz, aksi halde normal mount effect'i yeterli.
  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    handleProfileFocus();
    return navigation.addListener("focus", handleProfileFocus);
  }, [navigation, handleProfileFocus]);

  useEffect(() => {
    if (!isOwnProfileRequest) return;
    if (!ownProfileData) return;
    setProfile(ownProfileData);
    if (ownProfileData?.role) {
      setStoredRole(ownProfileData.role);
    }
  }, [isOwnProfileRequest, ownProfileData]);

  const getMediaUrl = useCallback((raw) => {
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
  }, []);

  const profileImageUrl = useMemo(() => {
    const raw = profile?.profile_image || profile?.avatar_url;
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    return `${API_CONFIG.FRONT_URL}${raw.replace(/^\/?/, "")}`;
  }, [profile]);

  const coverImageUrl = useMemo(() => {
    const raw =
      profile?.cover_image ||
      profile?.cover_profile ||
      profile?.background_image ||
      profile?.cover_url ||
      null;
    if (!raw) return null;
    const version =
      profile?.cover_image_version ||
      profile?.cover_version ||
      profile?.updated_at ||
      "";
    const resolved = getMediaUrl(raw);
    if (!resolved) return null;
    return version
      ? `${resolved}${resolved.includes("?") ? "&" : "?"}v=${encodeURIComponent(version)}`
      : resolved;
  }, [
    getMediaUrl,
    profile?.cover_image,
    profile?.cover_profile,
    profile?.background_image,
    profile?.cover_url,
    profile?.cover_image_version,
    profile?.cover_version,
    profile?.updated_at,
  ]);
  const displayedCoverImageUrl = localCoverPreviewUri || coverImageUrl || null;
  const hasCustomCoverImage = Boolean(displayedCoverImageUrl);

  const introVideoUrl = useMemo(() => {
    const raw =
      profile?.intro_video ||
      profile?.intro_video_url ||
      profile?.intro_video_path;
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    if (raw.startsWith("file://")) return raw;
    return `${API_CONFIG.FRONT_URL}${raw.replace(/^\/?/, "")}`;
  }, [profile]);

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [profileImageUrl]);

  useEffect(() => {
    const pending = pendingCoverUploadRef.current;
    if (!pending) return;

    const previousRemoteUrl = pending.previousRemoteUrl || "";
    if (!coverImageUrl) return;
    if (coverImageUrl === previousRemoteUrl) return;

    pendingCoverUploadRef.current = null;
    setLocalCoverPreviewUri("");
  }, [coverImageUrl]);

  const effectiveRole =
    !forceOwnProfile && profileId
      ? profile?.role ||
        (isExternalPsychologist
          ? "psychologist"
          : profileRole || initialProfile?.role || "user")
      : profile?.role || storedRole;
  const isOwnProfile = forceOwnProfile || !profileId;
  const currentUserRole = storedRole || (isOwnProfile ? profile?.role : null);
  // iOS'ta randevu/harici ödeme CTA'sı gösterilmez (App Store 3.1.1).
  const canBookAppointment =
    Platform.OS !== "ios" &&
    !isOwnProfile &&
    currentUserRole !== "psychologist";
  const showInitialSkeleton = !!profileId && initialSkeletonVisible;

  // Sunucu yanit vermezse yukleme ekraninda sonsuza dek kalma: bir sure sonra
  // elimizdeki temel bilgiyle (initialProfile) profili ac.
  useEffect(() => {
    if (!profileId || profile) return undefined;
    const timer = setTimeout(() => {
      setProfile((prev) => prev || initialProfile || { id: Number(profileId) });
      setInitialSkeletonVisible(false);
    }, 8000);
    return () => clearTimeout(timer);
  }, [profileId, profile, initialProfile]);

  const shareProfile = useCallback(async () => {
    const displayName = profile?.full_name || profile?.name || "Duyona Profili";
    const username = profile?.username ? `@${profile.username}` : "";
    const profileUrl = profile?.username
      ? `${API_CONFIG.FRONT_URL.replace(/\/$/, "")}/u/${profile.username}`
      : API_CONFIG.FRONT_URL;

    try {
      await Share.share({
        message: `${displayName} ${username}\n${profileUrl}`.trim(),
        url: profileUrl,
        title: `${displayName} profilini paylaş`,
      });
    } catch {}
  }, [profile]);

  useEffect(() => {
    setFollowState(profile?.follow_status || (isOwnProfile ? "self" : "none"));
  }, [isOwnProfile, profile?.follow_status]);

  useEffect(() => {
    const targetId = profile?.id || profileId || initialProfile?.id;
    loadUserPosts(targetId);
  }, [
    effectiveRole,
    initialProfile?.id,
    isOwnProfile,
    loadUserPosts,
    profile?.id,
    profileId,
  ]);

  useEffect(() => {
    if (effectiveRole !== "psychologist") {
      setReviews([]);
      return;
    }
    const targetId = profile?.id || profileId || initialProfile?.id;
    loadReviews(targetId);
  }, [effectiveRole, initialProfile?.id, loadReviews, profile?.id, profileId]);

  useEffect(() => {
    if (!isOwnProfile || effectiveRole !== "psychologist") {
      setServiceAreaOptions([]);
      setOwnEducations([]);
      setOwnCertificates([]);
      return;
    }

    setServiceAreaOptions(serviceAreaOptionsData);
    setOwnEducations(ownEducationsData);
    setOwnCertificates(ownCertificatesData);
  }, [
    effectiveRole,
    isOwnProfile,
    ownCertificatesData,
    ownEducationsData,
    serviceAreaOptionsData,
  ]);

  useEffect(() => {
    if (isOwnProfile) {
      setIsBlocked(false);
      return;
    }
    const targetId = profile?.id || profileId || initialProfile?.id;
    if (!targetId) {
      setIsBlocked(false);
      return;
    }
    const blocked = isUserBlockedByList(targetId, blockedUsers);
    setIsBlocked(blocked);
  }, [blockedUsers, initialProfile?.id, isOwnProfile, profile?.id, profileId]);

  useEffect(() => {
    let active = true;

    const loadCloseFriendState = async () => {
      if (isOwnProfile) {
        if (active) setIsCloseFriend(false);
        return;
      }
      const targetId = profile?.id || profileId || initialProfile?.id;
      if (!targetId) {
        if (active) setIsCloseFriend(false);
        return;
      }
      const items = await fetchCloseFriends();
      const exists = items.some(
        (item) => String(item?.id) === String(targetId),
      );
      if (active) setIsCloseFriend(exists);
    };

    loadCloseFriendState();

    return () => {
      active = false;
    };
  }, [initialProfile?.id, isOwnProfile, profile?.id, profileId]);

  const serviceAreas = profile?.service_areas || [];
  const educations = profile?.educations || [];
  const certificates = profile?.certificates || [];
  const score = Number(
    profile?.rating ??
      profile?.avg_rating ??
      profile?.stats?.rating ??
      profile?.stats?.avg_rating ??
      0,
  );
  const reviewCount = Number(
    profile?.review_count ??
      profile?.reviews_count ??
      profile?.stats?.review_count ??
      profile?.stats?.reviews_count ??
      profile?.stats?.comments_count ??
      0,
  );
  const successfulSessions = Number(
    profile?.completed_sessions ??
      profile?.completedSessions ??
      profile?.appointments_count ??
      profile?.session_count ??
      profile?.sessions_count ??
      profile?.stats?.completed_sessions ??
      profile?.stats?.completedSessions ??
      profile?.stats?.appointments_count ??
      profile?.stats?.session_count ??
      profile?.stats?.sessions_count ??
      0,
  );
  const followButtonText = useMemo(() => {
    if (followState === "following") return "Takiptesin";
    if (followState === "requested") return "İstek Gönderildi";
    return "Takip Et";
  }, [followState]);
  const isFollowRequested = followState === "requested";
  const isFollowing = followState === "following";
  const displayRole =
    profile?.title || profile?.profession || "Klinik Psikolog";
  const mergedServiceAreas = serviceAreas;
  const mergedEducations = isOwnProfile ? ownEducations : educations;
  const mergedCertificates = isOwnProfile ? ownCertificates : certificates;
  const displaySpecialty =
    mergedServiceAreas?.[0]?.title ||
    profile?.specialty ||
    profile?.expertise ||
    "Yetişkin Terapisti";
  const isPremiumActive =
    Boolean(profile?.is_premium) &&
    (!profile?.premium_until ||
      new Date(profile.premium_until).getTime() > Date.now());
  const profileUsername =
    profile?.username || (profile?.id ? `user${profile.id}` : "psikolog");
  const headerUsername = profileUsername;
  const aboutText =
    profile?.bio || "Bu uzman henüz bir tanıtım yazısı eklememiş.";
  const sessionPrice = Number(
    profile?.appointment_fee ??
      profile?.session_fee ??
      profile?.session_price ??
      profile?.price ??
      850,
  );
  const formatPrice = sessionPrice.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const visibleUserPosts = useMemo(() => {
    if (isBlocked && !isOwnProfile) return [];
    return filterBlockedPosts(userPosts, blockedUsers);
  }, [blockedUsers, isBlocked, isOwnProfile, userPosts]);
  const thoughtPosts = Array.isArray(visibleUserPosts)
    ? visibleUserPosts.filter((post) => isThoughtTabPost(post))
    : [];
  const mediaPosts = Array.isArray(visibleUserPosts)
    ? visibleUserPosts.filter((post) => !isThoughtTabPost(post))
    : [];
  const psychologistTabs = useMemo(
    () =>
      isOwnProfile
        ? [
            { key: "thoughts", label: "Düşüncelerim" },
            { key: "posts", label: "Gönderilerim" },
            { key: "psychologist", label: "Psikolog Sayfam" },
          ]
        : [
            { key: "thoughts", label: "Düşünceler" },
            { key: "posts", label: "Gönderiler" },
            { key: "psychologist", label: "Psikolog Sayfası" },
          ],
    [isOwnProfile],
  );

  useEffect(() => {
    if (!profile?.id) {
      setProfileStoryGroup(null);
      return;
    }

    const nextGroup =
      storyGroups.find(
        (group) => Number(group?.user?.id) === Number(profile.id),
      ) || null;
    setProfileStoryGroup(nextGroup);
    setProfileStoryIndex(0);
  }, [profile?.id, storyGroups]);

  const profileStoryItems = useMemo(
    () =>
      Array.isArray(profileStoryGroup?.items) ? profileStoryGroup.items : [],
    [profileStoryGroup?.items],
  );
  const hasProfileStory = profileStoryItems.length > 0;
  const currentProfileStoryItem = profileStoryItems[profileStoryIndex] || null;
  const currentProfileStoryMediaUrl = getMediaUrl(
    currentProfileStoryItem?.media_path ||
      currentProfileStoryItem?.path ||
      currentProfileStoryItem?.media_url ||
      currentProfileStoryItem?.url,
  );
  const parsedProfileStoryCaption = useMemo(
    () => parseStoryCaption(currentProfileStoryItem?.caption),
    [currentProfileStoryItem?.caption],
  );
  const currentProfileStoryVisibleCaption = parsedProfileStoryCaption.text;
  const currentProfileStoryOverlayTexts = Array.isArray(
    parsedProfileStoryCaption?.overlays,
  )
    ? parsedProfileStoryCaption.overlays
    : [];
  const currentProfileStoryTimeText = currentProfileStoryItem?.created_at
    ? formatStoryRelativeTime(currentProfileStoryItem.created_at)
    : "";
  const currentProfileStoryIsCloseFriends =
    isCloseFriendsStoryItem(currentProfileStoryItem) ||
    String(parsedProfileStoryCaption?.audience || "").toLowerCase() ===
      "close_friends";
  const psychologistQuickActions = [
    {
      key: "games",
      label: "Oyunlar",
      icon: "game-controller",
      route: "/games",
      color: "#7C3AED",
    },
    {
      key: "mood",
      label: "Ruh Hali",
      icon: "flower",
      route: "/profile/mood-history",
      color: MAIN_COLOR,
    },
    {
      key: "saved",
      label: "Kaydedilenler",
      icon: "bookmark-outline",
      route: "/profile/saved-posts",
      color: "#2F855A",
    },
    {
      key: "friends",
      label: "Yakın",
      icon: "heart-outline",
      route: "/profile/close-friends",
      color: "#F97316",
    },
  ];
  const relationStats = profile?.stats || {};
  const postCount = Number(
    relationStats?.posts ?? relationStats?.post_count ?? userPosts.length ?? 0,
  );
  const followerCount = Number(
    relationStats?.followers ??
      profile?.followers ??
      profile?.followers_count ??
      0,
  );
  const followingCount = Number(
    relationStats?.following ??
      profile?.following ??
      profile?.following_count ??
      0,
  );
  const reviewDistribution = useMemo(() => {
    const total = Math.max(reviews.length, 1);
    return [5, 4, 3, 2, 1].map((star) => {
      const count = reviews.filter(
        (item) => Number(item?.rating || 0) === star,
      ).length;
      return {
        star,
        percent: Math.round((count / total) * 100),
      };
    });
  }, [reviews]);
  const sortedReviews = useMemo(() => {
    const copy = [...reviews];
    if (reviewFilter === 1) {
      return copy.sort(
        (a, b) => Number(b?.rating || 0) - Number(a?.rating || 0),
      );
    }
    if (reviewFilter === 2) {
      return copy.sort(
        (a, b) => Number(a?.rating || 0) - Number(b?.rating || 0),
      );
    }
    return copy.sort(
      (a, b) =>
        new Date(b?.created_at || 0).getTime() -
        new Date(a?.created_at || 0).getTime(),
    );
  }, [reviewFilter, reviews]);
  const reviewFilters = ["En Yeni", "En Yüksek", "En Düşük"];
  const formatReviewDate = (value) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const diffMs = Date.now() - date.getTime();
    const diffDays = Math.max(0, Math.floor(diffMs / 86400000));
    if (diffDays === 0) return "Bugün";
    if (diffDays === 1) return "1 gün önce";
    if (diffDays < 30) return `${diffDays} gün önce`;
    return date.toLocaleDateString("tr-TR");
  };
  const reviewAvatarUrl = (item) => {
    const raw = item?.user?.profile_image || item?.user?.avatar_url;
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    return `${API_CONFIG.FRONT_URL}${raw.replace(/^\/?/, "")}`;
  };

  useEffect(() => {
    const index = psychologistTabs.findIndex(
      (item) => item.key === activeOwnTab,
    );
    ownTabLineX.setValue(Math.max(0, index) * ((WINDOW_WIDTH - 32) / 3));
  }, [activeOwnTab, ownTabLineX, psychologistTabs]);

  const openProfileStoryComposer = useCallback(() => {
    router.push("/post/story-camera");
  }, []);

  const handleProfileAvatarPress = useCallback(() => {
    if (isOwnProfile) {
      if (!hasProfileStory) {
        openProfileStoryComposer();
        return;
      }

      Alert.alert(
        "Hikayen",
        "Hikayeni görüntüleyebilir ya da yeni bir hikaye ekleyebilirsin.",
        [
          { text: "Vazgeç", style: "cancel" },
          {
            text: "Hikayeyi Gör",
            onPress: () => {
              setProfileStoryIndex(0);
              setProfileStoryOpen(true);
            },
          },
          { text: "Yeni Ekle", onPress: openProfileStoryComposer },
        ],
      );
      return;
    }

    if (hasProfileStory) {
      setProfileStoryIndex(0);
      setProfileStoryOpen(true);
    }
  }, [hasProfileStory, isOwnProfile, openProfileStoryComposer]);

  const closeProfileStory = useCallback(() => {
    setProfileStoryOpen(false);
    setProfileStoryIndex(0);
    setProfileStoryProgress(0);
  }, []);

  const showPrevProfileStory = useCallback(() => {
    setProfileStoryIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const showNextProfileStory = useCallback(() => {
    setProfileStoryIndex((prev) => {
      if (prev + 1 >= profileStoryItems.length) {
        setProfileStoryOpen(false);
        setProfileStoryProgress(0);
        return 0;
      }
      return prev + 1;
    });
  }, [profileStoryItems.length]);

  useEffect(() => {
    if (!profileStoryOpen || !currentProfileStoryItem?.id) return;

    const durationMs =
      currentProfileStoryItem?.media_type === "video"
        ? PROFILE_STORY_VIDEO_DURATION_MS
        : PROFILE_STORY_IMAGE_DURATION_MS;

    setProfileStoryProgress(0);
    const startedAt = Date.now();

    const timer = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const nextProgress = Math.min(elapsed / durationMs, 1);
      setProfileStoryProgress(nextProgress);
      if (nextProgress >= 1) {
        clearInterval(timer);
        showNextProfileStory();
      }
    }, 80);

    return () => clearInterval(timer);
  }, [
    currentProfileStoryItem?.id,
    currentProfileStoryItem?.media_type,
    profileStoryOpen,
    showNextProfileStory,
  ]);

  const openPostDetail = (post) => {
    if (!post?.id) return;
    router.push({
      pathname: "/post/detail",
      params: { id: String(post.id) },
    });
  };

  const renderEmptyPostsCard = (type) => (
    <View style={styles.emptyPostsCard}>
      <EmptyState
        icon={type === "thoughts" ? "auto-awesome" : "perm-media"}
        title={
          type === "thoughts"
            ? "Henüz düşünce paylaşmamış"
            : "Henüz gönderi paylaşmamış"
        }
        text={
          type === "thoughts"
            ? "Bu profilde şu an görüntülenecek bir düşünce paylaşımı bulunmuyor."
            : "Bu profilde şu an görüntülenecek bir gönderi paylaşımı bulunmuyor."
        }
        containerStyle={styles.emptyPostsState}
        iconWrapStyle={styles.emptyPostsStateIcon}
        titleStyle={styles.emptyPostsStateTitle}
        textStyle={styles.emptyPostsStateText}
      />
    </View>
  );

  const toggleLikePost = async (postId) => {
    if (!postId) return;
    try {
      const { data } = await apiClient.post(`/posts/${postId}/like`);
      setUserPosts((prev) =>
        prev.map((item) =>
          item.id === postId
            ? {
                ...item,
                liked_by_me: data?.liked,
                likes_count: data?.likes_count,
              }
            : item,
        ),
      );
    } catch {
      // ignore
    }
  };

  const toggleSavePost = async (postId) => {
    if (!postId) return;
    try {
      const { data } = await apiClient.post(`/posts/${postId}/save`);
      setUserPosts((prev) =>
        prev.map((item) =>
          item.id === postId ? { ...item, saved_by_me: !!data?.saved, saves_count: Number(data?.saves_count ?? item.saves_count ?? 0) } : item,
        ),
      );
    } catch {
      // ignore
    }
  };

  const removePostLocally = (postId) => {
    if (!postId) return;
    setUserPosts((prev) =>
      prev.filter((item) => Number(item?.id) !== Number(postId)),
    );
  };

  const updateProfilePostLocally = (postId, patch) => {
    if (!postId) return;
    setUserPosts((prev) =>
      prev.map((item) => {
        if (Number(item?.id) !== Number(postId)) return item;
        const nextPatch = typeof patch === "function" ? patch(item) : patch;
        return nextPatch ? { ...item, ...nextPatch } : item;
      }),
    );
  };

  const closePostMenu = () => {
    if (postMenuBusy) return;
    setPostMenuOpen(false);
    setPostMenuPost(null);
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
    setReportText("");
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
      updateProfilePostLocally(post.id, {
        hide_likes: !!data?.hide_likes,
        comments_closed: !!data?.comments_closed,
      });
      setPostMenuOpen(false);
      setPostMenuPost(null);
    } catch {
      Alert.alert("Hata", "Gönderi ayarı güncellenemedi.");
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
      Alert.alert("Tamam", "Gönderi arşive alındı.");
    } catch {
      Alert.alert("Hata", "Gönderi arşive alınamadı.");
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
      Alert.alert("Tamam", "Gönderi silindi.");
    } catch {
      Alert.alert("Hata", "Gönderi silinemedi.");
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

  const hidePostLocally = (post) => {
    if (!post?.id) return;
    removePostLocally(post.id);
    setPostMenuOpen(false);
    setPostMenuPost(null);
  };

  const submitReport = async () => {
    const reason = reportText.trim();
    if (!reason || !reportPost?.id) return;

    try {
      await apiClient.post(`/posts/${reportPost.id}/report`, { reason });
      setReportOpen(false);
      setReportPost(null);
      setReportText("");
      Alert.alert("Teşekkürler", "Şikayetiniz alındı.");
    } catch {
      Alert.alert("Hata", "Şikayet gönderilemedi.");
    }
  };

  const switchOwnTab = (key) => {
    const index = psychologistTabs.findIndex((item) => item.key === key);
    if (index < 0) return;
    setActiveOwnTab(key);
    Animated.spring(ownTabLineX, {
      toValue: index * ((WINDOW_WIDTH - 32) / 3),
      useNativeDriver: false,
      friction: 8,
    }).start();
  };

  const reportProfile = async (reason) => {
    const targetId = profile?.id || profileId || initialProfile?.id;
    if (!targetId) return false;
    try {
      await apiClient.post(`/users/${targetId}/report`, { reason });
      Alert.alert("Gönderildi", "Şikayetin alınmıştır.");
      return true;
    } catch {
      Alert.alert("Hata", "Şikayet gönderilemedi.");
      return false;
    }
  };

  const blockProfile = async () => {
    const targetId = profile?.id || profileId || initialProfile?.id;
    if (!targetId) return false;
    try {
      if (isBlocked) {
        await apiClient.delete(`/users/${targetId}/block`);
        queryClient.setQueryData(queryKeys.userBlocks(), (previous) =>
          removeBlockedUserFromList(previous, targetId),
        );
        Alert.alert("Kaldırıldı", "Kullanıcının engeli kaldırıldı.");
        setIsBlocked(false);
      } else {
        await apiClient.post(`/users/${targetId}/block`);
        queryClient.setQueryData(queryKeys.userBlocks(), (previous) =>
          mergeBlockedUserIntoList(previous, {
            id: targetId,
            blocked_user_id: targetId,
            user_id: targetId,
            name: profile?.name || initialProfile?.name || "",
            username: profile?.username || initialProfile?.username || "",
            profile_image:
              profile?.profile_image ||
              profile?.avatar_url ||
              initialProfile?.profile_image ||
              "",
          }),
        );
        Alert.alert("Engellendi", "Kullanıcı engellendi.");
        setIsBlocked(true);
      }
      return true;
    } catch {
      Alert.alert(
        "Hata",
        isBlocked ? "Engel kaldırılamadı." : "Kullanıcı engellenemedi.",
      );
      return false;
    }
  };

  const toggleCloseFriend = async () => {
    const targetId = profile?.id || profileId || initialProfile?.id;
    if (!targetId || closeFriendBusy) return;
    setCloseFriendBusy(true);
    const addingToCloseFriends = !isCloseFriend;
    const ok = isCloseFriend
      ? await removeCloseFriend(targetId)
      : await addCloseFriend(targetId);
    if (ok) {
      setIsCloseFriend((prev) => !prev);
      if (addingToCloseFriends) {
        setCloseFriendCelebrationOpen(true);
        setTimeout(() => {
          setCloseFriendCelebrationOpen(false);
        }, 2200);
      }
    } else {
      Alert.alert(
        "Hata",
        isCloseFriend
          ? "Yakın arkadaşlardan çıkarılamadı."
          : "Yakın arkadaşlara eklenemedi.",
      );
    }
    setCloseFriendBusy(false);
  };

  const handleToggleFollow = async () => {
    const targetId = profile?.id || profileId || initialProfile?.id;
    if (isOwnProfile || !targetId || followBusy) return;
    setFollowBusy(true);
    try {
      const { data } = await apiClient.post(`/users/${targetId}/follow`);
      const nextState = data?.follow_status || "none";
      setFollowState(nextState);
      setProfile((prev) => ({
        ...(prev || {}),
        follow_status: nextState,
        can_view_posts: data?.can_view_posts ?? prev?.can_view_posts,
        is_private_account:
          data?.is_private_account ?? prev?.is_private_account,
        stats: {
          ...(prev?.stats || {}),
          ...(data?.stats || {}),
        },
      }));
    } catch {
      Alert.alert("Hata", "Takip işlemi şu anda tamamlanamadı.");
    } finally {
      setFollowBusy(false);
    }
  };

  const openDirectMessage = async () => {
    const targetId = profile?.id || profileId || initialProfile?.id;
    if (!targetId) return;
    const targetName = String(
      profile?.full_name || profile?.name || "Kullanıcı",
    );
    const targetAvatar = String(
      profile?.profile_image || profile?.avatar_url || "",
    );

    router.push({
      pathname: "/messages/chat",
      params: {
        conversationId: "",
        targetUserId: String(targetId),
        targetName,
        targetAvatar,
        myUserId: "",
        targetOnline: profile?.is_online || profile?.isOnline ? "1" : "0",
      },
    });
  };

  const updateOwnProfile = useCallback(
    async (payload, isForm = false, options = {}) => {
      const shouldReloadProfile = options?.reload !== false;
      try {
        let data;
        if (isForm) {
          const res = await postWithMediaFallback({
            path: "/profile",
            form: payload,
            // Multipart reddedilirse FormData parcalarini base64 JSON'a cevir
            jsonFallback: async () => {
              const body = {};
              const parts = Array.isArray(payload?._parts) ? payload._parts : [];
              for (const [key, value] of parts) {
                if (value && typeof value === "object" && value.uri) {
                  body[`${key}_base64`] = await fileToBase64DataUri(
                    value.uri,
                    value.name,
                    value.type,
                  );
                } else {
                  body[key] = value;
                }
              }
              return body;
            },
          });
          data = res?.data;
        } else {
          const res = await apiClient.post("/profile", payload);
          data = res?.data;
        }
        setProfile((prev) => {
          const nextProfile = { ...(prev || {}), ...(data || {}) };
          queryClient.setQueryData(queryKeys.profile(), nextProfile);
          return nextProfile;
        });
        if (shouldReloadProfile) {
          await queryClient.invalidateQueries({
            queryKey: queryKeys.profile(),
          });
          await loadProfile();
        }
        return data;
      } catch (error) {
        Alert.alert(
          "Hata",
          getApiErrorMessage(error, "Profil güncellenemedi."),
        );
        return null;
      }
    },
    [loadProfile],
  );

  const uploadCoverImage = useCallback(
    async (asset) => {
      if (!asset?.uri || coverUploadBusy) return;
      const previousRemoteUrl = coverImageUrl || "";
      setCoverUploadBusy(true);
      pendingCoverUploadRef.current = {
        previousRemoteUrl,
      };
      try {
        let optimizedImage;
        try {
          optimizedImage = await optimizeImageForUpload(asset, "cover");
          if (isSafeLocalImageUri(optimizedImage?.uri)) {
            setLocalCoverPreviewUri(optimizedImage.uri);
          }
        } catch {
          optimizedImage = {
            uri: asset.uri,
            name: asset.fileName || asset.name || `cover-${Date.now()}.jpg`,
            type: asset.mimeType || asset.type || "image/jpeg",
          };
          if (isSafeLocalImageUri(optimizedImage?.uri)) {
            setLocalCoverPreviewUri(optimizedImage.uri);
          }
        }

        setProfile((prev) => ({
          ...(prev || {}),
          cover_image_version: Date.now(),
        }));

        const formData = new FormData();
        formData.append("cover_image", optimizedImage);
        const data = await updateOwnProfile(formData, true, { reload: false });
        if (
          !data?.cover_image &&
          !data?.cover_profile &&
          !data?.background_image &&
          !data?.cover_url
        ) {
          setLocalCoverPreviewUri(
            isSafeLocalImageUri(optimizedImage?.uri)
              ? optimizedImage.uri
              : isSafeLocalImageUri(asset?.uri)
                ? asset.uri
                : "",
          );
        }
      } catch {
        pendingCoverUploadRef.current = null;
        setLocalCoverPreviewUri("");
      } finally {
        setCoverUploadBusy(false);
      }
    },
    [coverImageUrl, coverUploadBusy, updateOwnProfile],
  );

  const pickCoverImage = useCallback(async () => {
    if (!isOwnProfile || coverUploadBusy) return;

    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission?.granted) {
        Alert.alert(
          "İzin Gerekli",
          "Arka plan resmi seçmek için galeri izni vermelisin.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.9,
      });

      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.uri) return;

      Alert.alert(
        "Arka Plan Güncellensin Mi?",
        "Seçtiğin görsel profil arka planına uygulanacak.",
        [
          {
            text: "Tekrar Seç",
            onPress: () => {
              pickCoverImage();
            },
          },
          {
            text: "Evet",
            onPress: () => {
              uploadCoverImage(asset);
            },
          },
        ],
      );
    } catch {
      Alert.alert("Hata", "Galeri açılamadı.");
    }
  }, [coverUploadBusy, isOwnProfile, uploadCoverImage]);

  // Profil (ve gonderileri) yuklenene kadar markali yukleme ekrani goster -
  // yoksa varsayilan/placeholder degerlerle ("@kullanici", ornek bio) sahte
  // bir profil goruntusu olusuyordu.
  if (showInitialSkeleton && !profile) {
    return <ProfileLoadingScreen insets={insets} />;
  }

  // Psikolog yonetim sayfasi (Psikolog Sayfam / uzmanlik / tanitim videosu vb.)
  // yalnizca psikologun KENDI profilinde. Baskasi bir psikologun profiline
  // girdiginde normal kullanici profili gibi gorunsun - randevu/terapi web'e
  // tasindi, burada satis odakli gorunum gerekmiyor.
  if (effectiveRole !== "psychologist" || !isOwnProfile) {
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: SOFT_BG }}
        edges={
          isOwnProfile
            ? ["left", "right", "bottom"]
            : ["top", "left", "right", "bottom"]
        }
      >
        <UserProfileScreen
          profile={profile}
          profileImageUrl={profileImageUrl}
          posts={userPosts}
          isOwnProfile={isOwnProfile}
          viewedAsPsychologist={
            effectiveRole === "psychologist" && !isOwnProfile
          }
          postsLocked={postsLocked}
          postsLockedMessage={postsLockedMessage}
          refreshing={refreshing}
          onProfilePatch={(patch) =>
            setProfile((prev) => {
              const currentStats = prev?.stats || {};
              const nextStats = patch?.stats || {};
              return {
                ...(prev || {}),
                ...(patch || {}),
                stats: { ...currentStats, ...nextStats },
              };
            })
          }
          onRefresh={async () => {
            setRefreshing(true);
            await loadProfile();
            const targetId = profile?.id || profileId || initialProfile?.id;
            await loadUserPosts(targetId);
            setRefreshing(false);
          }}
        />
      </SafeAreaView>
    );
  }

  const renderOwnPsychologistPage = () => (
    <View style={styles.ownPsychologistPage}>
      <View style={styles.ownSectionIntro}>
        <Text style={styles.ownSectionTitle}>Psikolog Sayfam</Text>
        <Text style={styles.ownSectionText}>
          Profilini, uzmanlık alanlarını ve tanıtım videonu buradan
          düzenleyebilirsin. Danışanlar bu bilgileri duyona.com üzerinden
          görebilir.
        </Text>
      </View>

      <View style={styles.ownMetricsRow}>
        {[
          { label: "Puan", value: `${score ? score.toFixed(1) : "0.0"}★` },
          { label: "Yorum", value: `${reviewCount}` },
          { label: "Seans", value: `${successfulSessions}` },
        ].map((item) => (
          <View key={item.label} style={styles.ownMetricCard}>
            <Text style={styles.ownMetricValue}>{item.value}</Text>
            <Text style={styles.ownMetricLabel}>{item.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.ownPsychCard}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.cardSectionEyebrow}>Uzmanlık Haritası</Text>
            <Text style={styles.contentTitle}>Çalışma Alanları</Text>
          </View>
          {isOwnProfile ? (
            <TouchableOpacity
              style={styles.cardEditButton}
              onPress={() => {
                setDraftAreaIds(
                  mergedServiceAreas.length
                    ? mergedServiceAreas
                        .map((item) => Number(item?.id))
                        .filter(Boolean)
                    : serviceAreaOptions
                        .filter((item) =>
                          DEFAULT_PSYCH_AREAS.includes(item?.title),
                        )
                        .map((item) => Number(item?.id)),
                );
                setEditAreas(true);
              }}
            >
              <MaterialIcons name="edit" size={18} color={MAIN_COLOR} />
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={styles.chips}>
          {mergedServiceAreas.length ? (
            mergedServiceAreas.map((area) => (
              <View key={area?.id || area?.title} style={styles.expertiseChip}>
                <View style={styles.expertiseDot} />
                <Text style={styles.expertiseChipText}>
                  {area?.title || "Alan"}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.empty}>Uzmanlık alanı eklenmemiş.</Text>
          )}
        </View>
      </View>

      <View style={styles.ownPsychCard}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.cardSectionEyebrow}>Profesyonel Özet</Text>
            <Text style={styles.contentTitle}>Hakkımda</Text>
          </View>
          {isOwnProfile ? (
            <TouchableOpacity
              style={styles.cardEditButton}
              onPress={() => {
                setEditBioText(
                  aboutText ===
                    "Bu uzman henüz bir tanıtım yazısı eklememiş."
                    ? ""
                    : aboutText,
                );
                setEditBio(true);
              }}
            >
              <MaterialIcons name="edit" size={18} color={MAIN_COLOR} />
            </TouchableOpacity>
          ) : null}
        </View>
        <Text style={styles.aboutText}>{aboutText}</Text>
      </View>

      <View style={styles.ownPsychCard}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.cardSectionEyebrow}>Akademik Geçmiş</Text>
            <Text style={styles.contentTitle}>Eğitim</Text>
          </View>
          {isOwnProfile ? (
            <TouchableOpacity
              style={styles.cardEditButton}
              onPress={() => setEditEducation(true)}
            >
              <MaterialIcons name="edit" size={18} color={MAIN_COLOR} />
            </TouchableOpacity>
          ) : null}
        </View>
        {mergedEducations.length ? (
          mergedEducations.map((item) => (
            <View key={item?.id || item?.school} style={styles.educationCard}>
              <View style={styles.educationCardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.listTitle}>
                    {item?.school || "Okul bilgisi yok"}
                  </Text>
                  <Text style={styles.listSub}>
                    {[item?.degree, item?.field].filter(Boolean).join(" • ") ||
                      "Bölüm bilgisi yok"}
                  </Text>
                </View>
                {isOwnProfile && item?.is_approved === false ? (
                  <View style={styles.pendingBadge}>
                    <Text style={styles.pendingBadgeText}>
                      Yönetici onayı bekliyor
                    </Text>
                  </View>
                ) : (
                  <View style={styles.educationBadge}>
                    <Text style={styles.educationBadgeText}>
                      {item?.degree || "Eğitim"}
                    </Text>
                  </View>
                )}
              </View>
              {item?.start_year || item?.end_year ? (
                <View style={styles.educationMetaRow}>
                  <MaterialIcons
                    name="calendar-today"
                    size={13}
                    color="#94A3B8"
                  />
                  <Text style={styles.educationMetaText}>
                    {[item?.start_year, item?.end_year]
                      .filter(Boolean)
                      .join(" - ")}
                  </Text>
                </View>
              ) : null}
            </View>
          ))
        ) : (
          <Text style={styles.empty}>Eğitim bilgisi eklenmemiş.</Text>
        )}
      </View>

      <View style={styles.ownPsychCard}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.cardSectionEyebrow}>Güven Unsurları</Text>
            <Text style={styles.contentTitle}>Sertifikalar</Text>
          </View>
          {isOwnProfile ? (
            <TouchableOpacity
              style={styles.cardEditButton}
              onPress={() => setEditCertificate(true)}
            >
              <MaterialIcons name="edit" size={18} color={MAIN_COLOR} />
            </TouchableOpacity>
          ) : null}
        </View>
        {mergedCertificates.length ? (
          mergedCertificates.map((item) => (
            <View key={item?.id || item?.title} style={styles.certificateRow}>
              <View style={styles.certificateIconWrap}>
                <MaterialIcons
                  name="workspace-premium"
                  size={22}
                  color="#10B981"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.listTitle}>
                  {item?.title || "Sertifika"}
                </Text>
                <Text style={styles.listSub}>
                  {[item?.organization || item?.institution, item?.year]
                    .filter(Boolean)
                    .join(" • ") || "Belge bilgisi eklenmedi"}
                </Text>
                {isOwnProfile && item?.is_approved === false ? (
                  <View style={styles.pendingInlineWrap}>
                    <Text style={styles.pendingInlineText}>
                      Yönetici onayı bekliyor
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          ))
        ) : (
          <Text style={styles.empty}>Sertifika bilgisi eklenmemiş.</Text>
        )}
      </View>

      <View style={styles.ownPsychCard}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.cardSectionEyebrow}>İlk İzlenim</Text>
            <Text style={styles.contentTitle}>Tanıtım Videosu</Text>
          </View>
          {isOwnProfile ? (
            <TouchableOpacity
              style={styles.cardEditButton}
              onPress={async () => {
                try {
                  setVideoUploading(true);
                  const result = await ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ImagePicker.MediaTypeOptions.Videos,
                    quality: 1,
                  });
                  if (!result.canceled && result.assets?.[0]) {
                    const asset = result.assets[0];
                    const durationMs = Number(asset?.duration || 0);
                    const fileSize = Number(asset?.fileSize || 0);

                    if (durationMs > MAX_INTRO_VIDEO_DURATION_MS) {
                      Alert.alert(
                        "Video Çok Uzun",
                        "Tanıtım videosu en fazla 1 dakika olabilir.",
                      );
                      return;
                    }

                    if (fileSize > MAX_INTRO_VIDEO_SIZE_BYTES) {
                      Alert.alert(
                        "Video Çok Büyük",
                        "Tanıtım videosu en fazla 100 MB olabilir.",
                      );
                      return;
                    }

                    const formData = new FormData();
                    formData.append(
                      "intro_video",
                      normalizeIntroVideoAsset(asset),
                    );
                    await updateOwnProfile(formData, true);
                  }
                } catch (error) {
                  Alert.alert(
                    "Hata",
                    getApiErrorMessage(error, "Video seçilemedi."),
                  );
                } finally {
                  setVideoUploading(false);
                }
              }}
            >
              <MaterialIcons name="edit" size={18} color={MAIN_COLOR} />
            </TouchableOpacity>
          ) : null}
        </View>
        {videoUploading ? (
          <View style={styles.videoLoadingCard}>
            <ActivityIndicator color={MAIN_COLOR} />
            <Text style={styles.videoLoadingText}>Video yükleniyor...</Text>
          </View>
        ) : introVideoUrl ? (
          <View style={styles.videoShowcase}>
            <VideoPlayer videoUrl={introVideoUrl} />
            <View style={styles.videoCaption}>
              <Text style={styles.videoCaptionText}>
                {(profile?.full_name || profile?.name || "Uzman")
                  .split(" ")
                  .slice(-2)
                  .join(" ")}{" "}
                ile Tanışın
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.videoPlaceholder}>
            <View style={styles.videoPlaceholderPlay}>
              <MaterialIcons name="play-arrow" size={34} color="#fff" />
            </View>
            <View style={styles.videoCaption}>
              <Text style={styles.videoCaptionText}>
                {(profile?.full_name || profile?.name || "Uzman")
                  .split(" ")
                  .slice(-2)
                  .join(" ")}{" "}
                ile Tanışın
              </Text>
            </View>
          </View>
        )}
        {isOwnProfile && introVideoUrl ? (
          <TouchableOpacity
            style={styles.removeVideoButton}
            onPress={async () => {
              await updateOwnProfile({ intro_video: null });
              setProfile((prev) => ({
                ...(prev || {}),
                intro_video: null,
                intro_video_path: null,
              }));
            }}
          >
            <MaterialIcons name="delete-outline" size={16} color="#EF4444" />
            <Text style={styles.removeVideoText}>Videoyu Kaldır</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <Modal
        visible={isOwnProfile && editBio}
        transparent
        animationType="fade"
        onRequestClose={() => setEditBio(false)}
      >
        <View style={styles.editorOverlay}>
          <View style={styles.editorModal}>
            <Text style={styles.editorTitle}>Hakkımda</Text>
            <TextInput
              value={editBioText}
              onChangeText={setEditBioText}
              placeholder="Kendinizi tanıtın..."
              placeholderTextColor="#94A3B8"
              multiline
              textAlignVertical="top"
              style={styles.editorTextArea}
            />
            <Text style={styles.editorHint}>{editBioText.length} karakter</Text>
            <View style={styles.editorActionRow}>
              <TouchableOpacity
                style={styles.editorCancelBtn}
                onPress={() => setEditBio(false)}
              >
                <Text style={styles.editorCancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.editorSaveBtn}
                onPress={async () => {
                  await updateOwnProfile({ bio: editBioText.trim() || "" });
                  setEditBio(false);
                }}
              >
                <Text style={styles.editorSaveText}>Kaydet</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={isOwnProfile && editAreas}
        transparent
        animationType="fade"
        onRequestClose={() => setEditAreas(false)}
      >
        <View style={styles.editorOverlay}>
          <View style={[styles.editorModal, styles.editorTallModal]}>
            <Text style={styles.editorTitle}>Uzmanlık Alanları</Text>
            <Text style={styles.editorSubtext}>
              Birden fazla seçebilirsiniz
            </Text>
            <ScrollView
              style={{ maxHeight: 280 }}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.areaWrap}>
                {serviceAreaOptions.map((area) => {
                  const selected = draftAreaIds.includes(Number(area?.id));
                  return (
                    <TouchableOpacity
                      key={String(area?.id || area?.title)}
                      style={[
                        styles.areaChip,
                        selected && styles.areaChipActive,
                      ]}
                      onPress={() =>
                        setDraftAreaIds((prev) =>
                          selected
                            ? prev.filter((item) => item !== Number(area?.id))
                            : [...prev, Number(area?.id)],
                        )
                      }
                    >
                      <Text
                        style={[
                          styles.areaChipText,
                          selected && styles.areaChipTextActive,
                        ]}
                      >
                        {area?.title}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
            <View style={styles.editorActionRow}>
              <TouchableOpacity
                style={styles.editorCancelBtn}
                onPress={() => setEditAreas(false)}
              >
                <Text style={styles.editorCancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.editorSaveBtn}
                onPress={async () => {
                  try {
                    const payload = { service_area_ids: draftAreaIds };
                    const { data } = await apiClient.put("/profile", payload);
                    const nextAreas = serviceAreaOptions.filter((item) =>
                      draftAreaIds.includes(Number(item?.id)),
                    );
                    setProfile((prev) => ({
                      ...(prev || {}),
                      ...(data || {}),
                      service_areas: nextAreas,
                    }));
                    setEditAreas(false);
                    await loadProfile();
                  } catch {
                    Alert.alert("Hata", "Uzmanlık alanları güncellenemedi.");
                  }
                }}
              >
                <Text style={styles.editorSaveText}>Kaydet</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={isOwnProfile && editEducation}
        transparent
        animationType="fade"
        onRequestClose={() => setEditEducation(false)}
      >
        <View style={styles.editorOverlay}>
          <View style={styles.editorModal}>
            <Text style={styles.editorTitle}>Eğitim Ekle</Text>
            <View style={styles.inputStack}>
              <TextInput
                value={newEducationSchool}
                onChangeText={setNewEducationSchool}
                placeholder="Üniversite / Okul adı"
                placeholderTextColor="#94A3B8"
                style={styles.editorInput}
              />
              <TextInput
                value={newEducationField}
                onChangeText={setNewEducationField}
                placeholder="Bölüm"
                placeholderTextColor="#94A3B8"
                style={styles.editorInput}
              />
              <TextInput
                value={newEducationYear}
                onChangeText={setNewEducationYear}
                placeholder="Mezuniyet yılı"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                maxLength={4}
                style={styles.editorInput}
              />
            </View>
            <TouchableOpacity
              style={[
                styles.filePickerRow,
                newEducationFile && styles.filePickerRowActive,
              ]}
              onPress={async () => {
                try {
                  const result = await DocumentPicker.getDocumentAsync({
                    type: "application/pdf",
                    copyToCacheDirectory: true,
                  });
                  if (!result.canceled && result.assets?.[0]) {
                    setNewEducationFile({
                      uri: result.assets[0].uri,
                      name: result.assets[0].name || "belge.pdf",
                    });
                  }
                } catch {
                  Alert.alert("Hata", "Belge seçilemedi.");
                }
              }}
            >
              <MaterialIcons
                name={newEducationFile ? "picture-as-pdf" : "upload-file"}
                size={22}
                color={newEducationFile ? "#EF4444" : "#94A3B8"}
              />
              <Text style={styles.filePickerText}>
                {newEducationFile
                  ? newEducationFile.name
                  : "Diploma / Belge Yükle (PDF)"}
              </Text>
            </TouchableOpacity>
            <View style={styles.editorActionRow}>
              <TouchableOpacity
                style={styles.editorCancelBtn}
                onPress={() => {
                  setEditEducation(false);
                  setNewEducationSchool("");
                  setNewEducationField("");
                  setNewEducationYear("");
                  setNewEducationFile(null);
                }}
              >
                <Text style={styles.editorCancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.editorSaveBtn,
                  (!newEducationSchool.trim() || !newEducationField.trim()) &&
                    styles.editorSaveBtnDisabled,
                ]}
                disabled={
                  !newEducationSchool.trim() || !newEducationField.trim()
                }
                onPress={async () => {
                  try {
                    const formData = new FormData();
                    formData.append("school", newEducationSchool.trim());
                    formData.append("degree", newEducationField.trim());
                    formData.append("field", newEducationField.trim());
                    if (newEducationYear.trim()) {
                      formData.append("end_year", newEducationYear.trim());
                    }
                    if (newEducationFile?.uri) {
                      formData.append("diploma", {
                        uri: newEducationFile.uri,
                        type: "application/pdf",
                        name:
                          newEducationFile.name || `diploma-${Date.now()}.pdf`,
                      });
                    }
                    const { data } = await apiClient.post(
                      "/educations",
                      formData,
                      {
                        headers: { "Content-Type": "multipart/form-data" },
                      },
                    );
                    setOwnEducations((prev) => [data, ...prev]);
                    setEditEducation(false);
                    setNewEducationSchool("");
                    setNewEducationField("");
                    setNewEducationYear("");
                    setNewEducationFile(null);
                  } catch {
                    Alert.alert("Hata", "Eğitim eklenemedi.");
                  }
                }}
              >
                <Text style={styles.editorSaveText}>Ekle</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={isOwnProfile && editCertificate}
        transparent
        animationType="fade"
        onRequestClose={() => setEditCertificate(false)}
      >
        <View style={styles.editorOverlay}>
          <View style={styles.editorModal}>
            <Text style={styles.editorTitle}>Sertifika Ekle</Text>
            <View style={styles.inputStack}>
              <TextInput
                value={newCertificateTitle}
                onChangeText={setNewCertificateTitle}
                placeholder="Sertifika adı"
                placeholderTextColor="#94A3B8"
                style={styles.editorInput}
              />
              <TextInput
                value={newCertificateOrg}
                onChangeText={setNewCertificateOrg}
                placeholder="Veren kurum"
                placeholderTextColor="#94A3B8"
                style={styles.editorInput}
              />
              <TextInput
                value={newCertificateYear}
                onChangeText={setNewCertificateYear}
                placeholder="Alınma yılı"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                maxLength={4}
                style={styles.editorInput}
              />
            </View>
            <TouchableOpacity
              style={[
                styles.filePickerRow,
                newCertificateFile && styles.filePickerRowActive,
              ]}
              onPress={async () => {
                try {
                  const result = await DocumentPicker.getDocumentAsync({
                    type: "application/pdf",
                    copyToCacheDirectory: true,
                  });
                  if (!result.canceled && result.assets?.[0]) {
                    setNewCertificateFile({
                      uri: result.assets[0].uri,
                      name: result.assets[0].name || "belge.pdf",
                    });
                  }
                } catch {
                  Alert.alert("Hata", "Belge seçilemedi.");
                }
              }}
            >
              <MaterialIcons
                name={newCertificateFile ? "picture-as-pdf" : "upload-file"}
                size={22}
                color={newCertificateFile ? "#EF4444" : "#94A3B8"}
              />
              <Text style={styles.filePickerText}>
                {newCertificateFile
                  ? newCertificateFile.name
                  : "Sertifika Belgesi Yükle (PDF)"}
              </Text>
            </TouchableOpacity>
            <View style={styles.editorActionRow}>
              <TouchableOpacity
                style={styles.editorCancelBtn}
                onPress={() => {
                  setEditCertificate(false);
                  setNewCertificateTitle("");
                  setNewCertificateOrg("");
                  setNewCertificateYear("");
                  setNewCertificateFile(null);
                }}
              >
                <Text style={styles.editorCancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.editorSaveBtn,
                  (!newCertificateTitle.trim() ||
                    !newCertificateOrg.trim() ||
                    !newCertificateFile?.uri) &&
                    styles.editorSaveBtnDisabled,
                ]}
                disabled={
                  !newCertificateTitle.trim() ||
                  !newCertificateOrg.trim() ||
                  !newCertificateFile?.uri
                }
                onPress={async () => {
                  try {
                    const formData = new FormData();
                    formData.append("title", newCertificateTitle.trim());
                    formData.append("organization", newCertificateOrg.trim());
                    formData.append(
                      "year",
                      newCertificateYear.trim() ||
                        new Date().getFullYear().toString(),
                    );
                    formData.append("file", {
                      uri: newCertificateFile.uri,
                      type: "application/pdf",
                      name:
                        newCertificateFile.name ||
                        `sertifika-${Date.now()}.pdf`,
                    });
                    const { data } = await apiClient.post(
                      "/profile/certificates",
                      formData,
                      {
                        headers: { "Content-Type": "multipart/form-data" },
                      },
                    );
                    setOwnCertificates((prev) => [
                      { ...data, is_approved: false },
                      ...prev,
                    ]);
                    setEditCertificate(false);
                    setNewCertificateTitle("");
                    setNewCertificateOrg("");
                    setNewCertificateYear("");
                    setNewCertificateFile(null);
                  } catch (error) {
                    Alert.alert(
                      "Hata",
                      error?.response?.data?.message ||
                        Object.values(error?.response?.data?.errors || {})
                          .flat()
                          .join("\n") ||
                        "Sertifika eklenemedi.",
                    );
                  }
                }}
              >
                <Text style={styles.editorSaveText}>Ekle</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );

  if (showInitialSkeleton) {
    return (
      <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
        <ScrollView
          style={styles.safe}
          contentContainerStyle={styles.psychScrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.ownHeader}>
            <View style={styles.headerIconBtn} />
            <View style={styles.skeletonHeaderTitle} />
            <View style={styles.headerIconBtn} />
          </View>

          <View style={styles.skeletonHero}>
            <View style={styles.skeletonAvatar} />
            <View style={styles.skeletonLineLarge} />
            <View style={styles.skeletonLineMedium} />
            <View style={styles.skeletonPill} />
          </View>

          <View style={styles.skeletonStatsRow}>
            {[0, 1, 2].map((item) => (
              <View key={item} style={styles.skeletonStatCard} />
            ))}
          </View>

          <View style={styles.skeletonCard} />
          <View style={styles.skeletonCard} />
          <View style={[styles.skeletonCard, styles.skeletonCardTall]} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (effectiveRole === "psychologist" && isOwnProfile) {
    return (
      <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
        <View style={styles.profileHeaderShell}>
          <AppHeader
            contentStyle={styles.profileHeaderCompact}
            leftSlotStyle={styles.profileHeaderCompact}
            rightSlotStyle={styles.profileHeaderCompact}
            title={`@${headerUsername}`}
            centerTitle={false}
            leftSlotWidth={0}
            rightContent={
              <View style={styles.profileHeaderActions}>
                <AppHeader.IconButton
                  icon="settings-outline"
                  size={18}
                  onPress={() => router.push("/profile/menu")}
                  style={[styles.profileHeaderIconButton, styles.profileHeaderSettingsButton]}
                  chromeless
                />
              </View>
            }
          />
        </View>
        <ScrollView
          style={styles.safe}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await loadProfile();
                await loadUserPosts(
                  profile?.id || profileId || initialProfile?.id,
                );
                setRefreshing(false);
              }}
              tintColor={MAIN_COLOR}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.profileHeroBand, !hasCustomCoverImage && styles.profileHeroBandEmpty]}>
            {hasCustomCoverImage ? (
              <Image
                source={{ uri: displayedCoverImageUrl }}
                style={styles.profileHeroImage}
                resizeMode="cover"
              />
            ) : null}
            {hasCustomCoverImage ? (
              <View
                style={[
                  styles.profileHeroOverlay,
                  styles.profileHeroOverlaySoft,
                ]}
              />
            ) : (
              <ProfileCoverFallback />
            )}
            <TouchableOpacity
              style={styles.profileHeroEditButton}
              activeOpacity={0.9}
              onPress={pickCoverImage}
              disabled={coverUploadBusy}
            >
              {coverUploadBusy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="create-outline" size={18} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>

          <View style={[styles.profileMainCard, styles.profileMainCardFlat]}>
            <View style={styles.profileTopRow}>
              <TouchableOpacity
                style={[
                  styles.profileAvatarShell,
                  styles.profileAvatarShellFlat,
                  hasProfileStory && styles.profileAvatarShellStory,
                ]}
                activeOpacity={0.9}
                onPress={handleProfileAvatarPress}
              >
                {profileImageUrl && !avatarLoadFailed ? (
                  <Image
                    source={{ uri: profileImageUrl }}
                    style={styles.profileAvatarImage}
                    onError={() => setAvatarLoadFailed(true)}
                  />
                ) : (
                  <View
                    style={[
                      styles.profileAvatarImage,
                      styles.profileAvatarFallback,
                    ]}
                  >
                    <Text style={styles.profileAvatarFallbackText}>
                      {getProfileInitials(
                        profile?.full_name || profile?.name || "Psikolog",
                      )}
                    </Text>
                  </View>
                )}
                <TouchableOpacity
                  style={styles.profileAvatarEditBadge}
                  activeOpacity={0.88}
                  onPress={() => router.push("/profile/edit")}
                >
                  <Ionicons name="pencil-outline" size={14} color="#FFFFFF" />
                </TouchableOpacity>
              </TouchableOpacity>

              <View style={styles.profileTopInfoBlock}>
                <View style={styles.profileIdentityBlockCompact}>
                  <View style={styles.profileNameRow}>
                    <Text style={styles.profileDisplayName}>
                      {profile?.full_name || profile?.name || "Psikolog"}
                    </Text>
                    {isPremiumActive ? (
                      <View style={styles.profilePremiumBadge}>
                        <MaterialIcons
                          name="diamond"
                          size={12}
                          color="#FFFFFF"
                        />
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.profileMetaRow}>
                    <Text style={styles.profileRoleMini}>{displayRole}</Text>
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.profileStatsCard}>
              <StatCard label="Gönderi" value={postCount} />
              <View style={styles.profileStatsDivider} />
              <StatCard
                label="Takipçi"
                value={followerCount}
                onPress={() => router.push("/profile/followers")}
              />
              <View style={styles.profileStatsDivider} />
              <StatCard
                label="Takip"
                value={followingCount}
                onPress={() => router.push("/profile/following")}
              />
            </View>

            <View style={styles.profileQuickSection}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.profileQuickRow}
              >
                {psychologistQuickActions.map((item) => (
                  <TouchableOpacity
                    key={item.key}
                    style={styles.profileQuickItem}
                    activeOpacity={0.9}
                    onPress={() => router.push(item.route)}
                  >
                    {item.key === "mood" ? (
                      <MoodQuickIcon color={item.color} />
                    ) : (
                      <Ionicons name={item.icon} size={22} color={item.color} />
                    )}
                    <Text style={styles.profileQuickItemText}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </View>

          <View style={[styles.ownTopTabs, styles.ownTopTabsStandalone]}>
            {psychologistTabs.map((tab) => {
              const active = activeOwnTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[
                    styles.ownTopTabItem,
                    active && styles.ownTopTabItemActive,
                  ]}
                  onPress={() => switchOwnTab(tab.key)}
                >
                  <Text
                    style={[
                      styles.ownTopTabText,
                      active && styles.ownTopTabTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeOwnTab === "thoughts" ? (
            <View style={styles.ownTabContent}>
              {thoughtPosts.length
                ? thoughtPosts.map((post) => (
                    <FeedPostCard
                      key={`psych-thought-${post?.id}`}
                      post={post}
                      onPress={() => openPostDetail(post)}
                      onProfilePress={() => {}}
                      onLikePress={toggleLikePost}
                      onCommentsPress={() => openPostDetail(post)}
                      onOpenLikers={() => openPostDetail(post)}
                      onSavePress={toggleSavePost}
                      onMorePress={() => openPostMenu(post)}
                    />
                  ))
                : renderEmptyPostsCard("thoughts")}
            </View>
          ) : null}

          {activeOwnTab === "posts" ? (
            <View style={styles.ownTabContent}>
              {mediaPosts.length
                ? mediaPosts.map((post) => (
                    <FeedPostCard
                      key={`psych-post-${post?.id}`}
                      post={post}
                      onPress={() => openPostDetail(post)}
                      onProfilePress={() => {}}
                      onLikePress={toggleLikePost}
                      onCommentsPress={() => openPostDetail(post)}
                      onOpenLikers={() => openPostDetail(post)}
                      onSavePress={toggleSavePost}
                      onMorePress={() => openPostMenu(post)}
                    />
                  ))
                : renderEmptyPostsCard("posts")}
            </View>
          ) : null}

          {activeOwnTab === "psychologist" ? renderOwnPsychologistPage() : null}
        </ScrollView>

        {canBookAppointment ? (
          <View
            style={[
              styles.bottomBar,
              styles.bottomBarCompact,
              { paddingBottom: 8 + insets.bottom },
            ]}
          >
            {isBlocked ? (
              <View style={[styles.blockedBar, styles.blockedBarCompact]}>
                <Text style={styles.blockedBarText}>Engellendi</Text>
              </View>
            ) : (
              <>
                <View style={styles.feeStackCompact}>
                  <Text style={styles.feeLabel}>Seans Ücreti</Text>
                  <Text style={styles.feeValue}>₺{formatPrice}</Text>
                </View>
                <TouchableOpacity
                  style={[styles.ctaButton, styles.ctaButtonCompact]}
                  onPress={() => {
                    Linking.openURL("https://duyona.com").catch(() => {});
                  }}
                >
                  <Ionicons name="calendar-outline" size={22} color="#fff" />
                  <Text style={styles.ctaText}>duyona.com'dan Randevu Al</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        ) : null}
        {!isOwnProfile ? (
          <ProfileActionMenu
            visible={actionMenuOpen}
            onClose={() => setActionMenuOpen(false)}
            onReport={reportProfile}
            onBlock={blockProfile}
            blockLabel={isBlocked ? "Engeli Kaldır" : "Engelle"}
          />
        ) : null}
        <Modal
          transparent
          animationType="fade"
          visible={postMenuOpen}
          onRequestClose={closePostMenu}
        >
          <Pressable style={styles.postMenuOverlay} onPress={closePostMenu}>
            <Pressable
              style={[
                styles.postMenuCard,
                { paddingBottom: Math.max(insets.bottom, 8) },
              ]}
              onPress={() => {}}
            >
              {postMenuPost ? (
                <>
                  <Text style={styles.postMenuTitle}>Gönderi Seçenekleri</Text>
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
                placeholder="Orn: Uygunsuz icerik"
                placeholderTextColor="#9CA3AF"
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
        <StoryViewerModal
          visible={profileStoryOpen}
          onRequestClose={closeProfileStory}
          insets={insets}
          progressItems={profileStoryItems}
          currentIndex={profileStoryIndex}
          progress={profileStoryProgress}
          progressToken={`${profile?.id || "psych"}-${profileStoryIndex}-${currentProfileStoryItem?.id || "story"}`}
          currentItem={currentProfileStoryItem}
          currentMediaUrl={currentProfileStoryMediaUrl}
          overlayTexts={currentProfileStoryOverlayTexts}
          visibleCaption={currentProfileStoryVisibleCaption}
          profileImageUri={profileImageUrl}
          profileLabel={profile?.full_name || profile?.name || "Psikolog"}
          timeText={currentProfileStoryTimeText || `@${headerUsername}`}
          isCloseFriends={currentProfileStoryIsCloseFriends}
          isOwnStory={isOwnProfile}
          onTap={(event) => {
            const x = Number(event?.nativeEvent?.locationX || 0);
            const width = Number(event?.nativeEvent?.layout?.width || 1);
            if (x < width / 2) {
              showPrevProfileStory();
              return;
            }
            showNextProfileStory();
          }}
        />
      </SafeAreaView>
    );
  }

  const renderTabContent = () => {
    if (activeTab === "about") {
      return (
        <>
          <View style={styles.contentSection}>
            <Text style={styles.contentTitle}>Hakkında</Text>
            <Text style={styles.aboutText}>{aboutText}</Text>
          </View>
          <View style={styles.contentSection}>
            <Text style={styles.contentTitle}>Tanıtım Videosu</Text>
            {introVideoUrl ? (
              <View style={styles.videoShowcase}>
                <VideoPlayer videoUrl={introVideoUrl} />
                <View style={styles.videoCaption}>
                  <Text style={styles.videoCaptionText}>
                    {(profile?.full_name || profile?.name || "Uzman")
                      .split(" ")
                      .slice(-2)
                      .join(" ")}{" "}
                    ile Tanışın
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.videoPlaceholder}>
                <View style={styles.videoPlaceholderPlay}>
                  <MaterialIcons name="play-arrow" size={34} color="#fff" />
                </View>
                <View style={styles.videoCaption}>
                  <Text style={styles.videoCaptionText}>
                    {(profile?.full_name || profile?.name || "Uzman")
                      .split(" ")
                      .slice(-2)
                      .join(" ")}{" "}
                    ile Tanışın
                  </Text>
                </View>
              </View>
            )}
          </View>
        </>
      );
    }

    if (activeTab === "expertise") {
      return (
        <View style={styles.contentSection}>
          <Text style={styles.contentTitle}>Uzmanlık</Text>
          <View style={styles.chips}>
            {serviceAreas.length ? (
              serviceAreas.map((area) => (
                <View
                  key={area?.id || area?.title}
                  style={styles.expertiseChip}
                >
                  <View style={styles.expertiseDot} />
                  <Text style={styles.expertiseChipText}>
                    {area?.title || "Alan"}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.empty}>Uzmanlık alanı eklenmemiş.</Text>
            )}
          </View>
        </View>
      );
    }

    if (activeTab === "education") {
      return (
        <View style={styles.contentSection}>
          <Text style={styles.contentTitle}>Eğitim</Text>
          {educations.length ? (
            educations.map((item) => (
              <View key={item?.id || item?.school} style={styles.educationCard}>
                <View style={styles.educationCardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listTitle}>
                      {item?.school || "Okul bilgisi yok"}
                    </Text>
                    <Text style={styles.listSub}>
                      {[item?.degree, item?.field]
                        .filter(Boolean)
                        .join(" • ") || "Bölüm bilgisi yok"}
                    </Text>
                  </View>
                  <View style={styles.educationBadge}>
                    <Text style={styles.educationBadgeText}>
                      {item?.degree || "Eğitim"}
                    </Text>
                  </View>
                </View>
                {item?.start_year || item?.end_year ? (
                  <View style={styles.educationMetaRow}>
                    <MaterialIcons
                      name="calendar-today"
                      size={13}
                      color="#94A3B8"
                    />
                    <Text style={styles.educationMetaText}>
                      {[item?.start_year, item?.end_year]
                        .filter(Boolean)
                        .join(" - ")}
                    </Text>
                  </View>
                ) : null}
              </View>
            ))
          ) : (
            <Text style={styles.empty}>Eğitim bilgisi eklenmemiş.</Text>
          )}
        </View>
      );
    }

    if (activeTab === "reviews") {
      return (
        <View style={styles.contentSection}>
          <Text style={styles.contentTitle}>Yorumlar</Text>
          <View style={styles.reviewsSummaryCard}>
            <View style={styles.reviewsSummaryHead}>
              <View style={styles.reviewsSummaryScore}>
                <Text style={styles.reviewsSummaryScoreValue}>
                  {score ? score.toFixed(1) : "0.0"}
                </Text>
                <Text style={styles.reviewsSummaryScoreStar}>★</Text>
              </View>
              <View style={styles.reviewsSummaryMeta}>
                <Text style={styles.reviewsSummaryTitle}>
                  {reviewCount} değerlendirme
                </Text>
                <Text style={styles.reviewsSummaryText}>
                  Danışan geri bildirimlerini ve puan dağılımını burada
                  inceleyebilirsin.
                </Text>
              </View>
            </View>
            <View style={styles.reviewsDistributionWrap}>
              {reviewDistribution.map((item) => (
                <View
                  key={`dist-${item.star}`}
                  style={styles.reviewsDistributionRow}
                >
                  <Text style={styles.reviewsDistributionStar}>
                    {item.star}
                  </Text>
                  <View style={styles.reviewsDistributionTrack}>
                    <View
                      style={[
                        styles.reviewsDistributionFill,
                        { width: `${item.percent}%` },
                      ]}
                    />
                  </View>
                  <Text style={styles.reviewsDistributionPercent}>
                    {item.percent}%
                  </Text>
                </View>
              ))}
            </View>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.reviewFilterRow}
          >
            {reviewFilters.map((item, index) => (
              <TouchableOpacity
                key={item}
                onPress={() => setReviewFilter(index)}
                style={[
                  styles.reviewFilterChip,
                  reviewFilter === index && styles.reviewFilterChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.reviewFilterChipText,
                    reviewFilter === index && styles.reviewFilterChipTextActive,
                  ]}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <View style={styles.reviewStack}>
            {reviewsLoading ? (
              <ActivityIndicator style={{ marginTop: 12 }} color={MAIN_COLOR} />
            ) : null}
            {!reviewsLoading && sortedReviews.length === 0 ? (
              <Text style={styles.emptyText}>
                {profile?.full_name || profile?.name || "Uzman"} için henüz
                değerlendirme yok.
              </Text>
            ) : null}
            {sortedReviews.map((item) => {
              const uri = reviewAvatarUrl(item);
              const initials = getProfileInitials(item?.user?.name || "A");
              return (
                <View key={item.id} style={styles.reviewCard}>
                  <View style={styles.reviewHeaderRow}>
                    <View style={styles.reviewUserRow}>
                      {uri ? (
                        <Image source={{ uri }} style={styles.reviewAvatar} />
                      ) : (
                        <View
                          style={[
                            styles.reviewAvatarFallback,
                            item?.anonymous && styles.reviewAvatarAnon,
                          ]}
                        >
                          <Text style={styles.reviewAvatarInitial}>
                            {initials}
                          </Text>
                        </View>
                      )}
                      <View>
                        <Text style={styles.reviewName}>
                          {item?.user?.name || "Kullanıcı"}
                        </Text>
                        <Text style={styles.reviewDate}>
                          {formatReviewDate(item?.created_at)}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.reviewStars}>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <MaterialIcons
                          key={`${item.id}-${i}`}
                          name={
                            i <= Number(item?.rating || 0)
                              ? "star"
                              : "star-border"
                          }
                          size={16}
                          color={MAIN_COLOR}
                        />
                      ))}
                    </View>
                  </View>

                  {item?.note ? (
                    <Text style={styles.reviewBody}>{item.note}</Text>
                  ) : null}

                  {Array.isArray(item?.tags) && item.tags.length > 0 ? (
                    <View style={styles.tagsRow}>
                      {item.tags.map((tag) => (
                        <View key={`${item.id}-${tag}`} style={styles.tagChip}>
                          <Text style={styles.tagChipText}>{tag}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      );
    }

    return (
      <View style={styles.contentSection}>
        <Text style={styles.contentTitle}>Sertifikalar</Text>
        {certificates.length ? (
          certificates.map((item) => (
            <View key={item?.id || item?.title} style={styles.certificateRow}>
              <View style={styles.certificateIconWrap}>
                <MaterialIcons
                  name="workspace-premium"
                  size={22}
                  color="#10B981"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.listTitle}>
                  {item?.title || "Sertifika"}
                </Text>
                {item?.year ? (
                  <Text style={styles.listSub}>{item.year}</Text>
                ) : null}
              </View>
            </View>
          ))
        ) : (
          <Text style={styles.empty}>Sertifika bilgisi eklenmemiş.</Text>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView
      style={styles.screen}
      edges={isOwnProfile ? ["left", "right"] : ["top", "left", "right"]}
    >
      <View style={styles.profileHeaderShell}>
        <AppHeader
          contentStyle={styles.profileHeaderCompact}
          leftSlotStyle={styles.profileHeaderCompact}
          rightSlotStyle={styles.profileHeaderCompact}
          title={`@${profileUsername}`}
          subtitle={displayRole}
          showBack
          onBackPress={() => router.back()}
          rightContent={
            <View style={styles.profileHeaderActions}>
              <AppHeader.IconButton
                icon={isCloseFriend ? "star" : "star-outline"}
                color={isCloseFriend ? FOLLOWING_GREEN : "#5E6472"}
                onPress={toggleCloseFriend}
                style={styles.profileHeaderIconButton}
                chromeless
              />
              <AppHeader.IconButton
                icon="ellipsis-horizontal"
                onPress={() => setActionMenuOpen(true)}
                style={styles.profileHeaderIconButton}
                chromeless
              />
            </View>
          }
        />
      </View>

      <ScrollView
        style={styles.safe}
        contentContainerStyle={styles.psychScrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadProfile();
              await loadReviews(profile?.id || profileId || initialProfile?.id);
              setRefreshing(false);
            }}
            tintColor={MAIN_COLOR}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.profileMainCard, styles.profileMainCardFlat]}>
          <View style={styles.profileTopRow}>
            <TouchableOpacity
              style={[
                styles.profileAvatarShell,
                styles.profileAvatarShellFlat,
                hasProfileStory && styles.profileAvatarShellStory,
              ]}
              activeOpacity={0.9}
              onPress={handleProfileAvatarPress}
            >
              {profileImageUrl && !avatarLoadFailed ? (
                <Image
                  source={{ uri: profileImageUrl }}
                  style={styles.profileAvatarImage}
                  onError={() => setAvatarLoadFailed(true)}
                />
              ) : (
                <View
                  style={[
                    styles.profileAvatarImage,
                    styles.profileAvatarFallback,
                  ]}
                >
                  <Text style={styles.profileAvatarFallbackText}>
                    {getProfileInitials(
                      profile?.full_name || profile?.name || "Psikolog",
                    )}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.profileTopInfoBlock}>
              <View style={styles.profileIdentityBlockCompact}>
                <View style={styles.profileNameRow}>
                  <Text style={styles.profileDisplayName}>
                    {profile?.full_name || profile?.name || "Psikolog"}
                  </Text>
                  {isPremiumActive ? (
                    <View style={styles.profilePremiumBadge}>
                      <MaterialIcons name="diamond" size={12} color="#FFFFFF" />
                    </View>
                  ) : null}
                </View>

                <View style={styles.profileMetaRow}>
                  <Text style={styles.profileHandle}>@{profileUsername}</Text>
                  <View style={styles.profileMemberChip}>
                    <Text style={styles.profileMemberChipText}>
                      {displaySpecialty}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.profileStatsCard}>
            <StatCard label="Puan" value={score.toFixed(1)} />
            <View style={styles.profileStatsDivider} />
            <StatCard label="Ücret" value={`₺${Math.round(sessionPrice)}`} />
            <View style={styles.profileStatsDivider} />
            <StatCard label="Seans" value={`${successfulSessions}+`} />
          </View>
        </View>

        {!isOwnProfile ? (
          isBlocked ? (
            <View style={styles.profileActionsRow}>
              <View style={styles.profileBlockedBanner}>
                <Text style={styles.profileBlockedBannerText}>Engellendi</Text>
              </View>
            </View>
          ) : (
            <View style={styles.profileActionsRow}>
              <TouchableOpacity
                style={[
                  styles.profilePrimaryBtn,
                  isFollowRequested && styles.profilePendingBtn,
                  isFollowing && styles.profileFollowingBtn,
                ]}
                onPress={handleToggleFollow}
                disabled={followBusy}
              >
                {followBusy ? (
                  <ActivityIndicator
                    size="small"
                    color={
                      followState === "none"
                        ? "#fff"
                        : isFollowing
                          ? FOLLOWING_GREEN
                          : MAIN_COLOR
                    }
                  />
                ) : (
                  <Text
                    style={[
                      styles.profilePrimaryText,
                      isFollowRequested && styles.profilePendingText,
                      isFollowing && styles.profileFollowingText,
                    ]}
                  >
                    {followButtonText}
                  </Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.profileSecondaryBtn}
                onPress={openDirectMessage}
              >
                <Text style={styles.profileSecondaryText}>Mesaj Gönder</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.profileAppointmentBtn}
                onPress={() => {
                  Linking.openURL("https://duyona.com").catch(() => {});
                }}
              >
                <Text style={styles.profileAppointmentText}>
                  duyona.com'dan Randevu Al
                </Text>
              </TouchableOpacity>
            </View>
          )
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.profileTabsScrollContent}
          style={styles.profileTabsScroll}
        >
          <View style={styles.ownTopTabs}>
            <TabItem
              title="Hakkında"
              tabKey="about"
              activeTab={activeTab}
              onPress={setActiveTab}
            />
            <TabItem
              title="Yorumlar"
              tabKey="reviews"
              activeTab={activeTab}
              onPress={setActiveTab}
            />
            <TabItem
              title="Uzmanlık"
              tabKey="expertise"
              activeTab={activeTab}
              onPress={setActiveTab}
            />
            <TabItem
              title="Eğitim"
              tabKey="education"
              activeTab={activeTab}
              onPress={setActiveTab}
            />
            <TabItem
              title="Sertifikalar"
              tabKey="certificates"
              activeTab={activeTab}
              onPress={setActiveTab}
            />
          </View>
        </ScrollView>

        {renderTabContent()}
      </ScrollView>

      <ProfileActionMenu
        visible={actionMenuOpen}
        onClose={() => setActionMenuOpen(false)}
        onReport={reportProfile}
        onBlock={blockProfile}
        blockLabel={isBlocked ? "Engeli Kaldır" : "Engelle"}
      />
      <StoryViewerModal
        visible={profileStoryOpen}
        onRequestClose={closeProfileStory}
        insets={insets}
        progressItems={profileStoryItems}
        currentIndex={profileStoryIndex}
        progress={profileStoryProgress}
        progressToken={`${profile?.id || "psych"}-${profileStoryIndex}-${currentProfileStoryItem?.id || "story"}`}
        currentItem={currentProfileStoryItem}
        currentMediaUrl={currentProfileStoryMediaUrl}
        overlayTexts={currentProfileStoryOverlayTexts}
        visibleCaption={currentProfileStoryVisibleCaption}
        profileImageUri={profileImageUrl}
        profileLabel={profile?.full_name || profile?.name || "Psikolog"}
        timeText={currentProfileStoryTimeText || `@${profileUsername}`}
        isCloseFriends={currentProfileStoryIsCloseFriends}
        isOwnStory={isOwnProfile}
        onTap={(event) => {
          const x = Number(event?.nativeEvent?.locationX || 0);
          const width = Number(event?.nativeEvent?.layout?.width || 1);
          if (x < width / 2) {
            showPrevProfileStory();
            return;
          }
          showNextProfileStory();
        }}
      />
      <Modal
        visible={closeFriendCelebrationOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCloseFriendCelebrationOpen(false)}
      >
        <View style={styles.closeFriendCelebrationOverlay}>
          <View style={styles.closeFriendCelebrationCard}>
            <View style={styles.closeFriendSparkRow}>
              <Text style={styles.closeFriendSpark}>✦</Text>
              <Text style={styles.closeFriendSparkCenter}>★</Text>
              <Text style={styles.closeFriendSpark}>✦</Text>
            </View>
            <View style={styles.closeFriendCelebrationIcon}>
              <Ionicons name="star" size={28} color="#FFFFFF" />
            </View>
            <Text style={styles.closeFriendCelebrationTitle}>
              Yakın arkadaşlara eklendi
            </Text>
            <Text style={styles.closeFriendCelebrationText}>
              Bu profil artık sana daha yakın. Özel paylaşımlarını
              kaçırmayacaksın.
            </Text>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const TabItem = ({ title, tabKey, activeTab, onPress }) => (
  <TouchableOpacity
    style={[styles.tabItem, activeTab === tabKey && styles.tabItemActive]}
    onPress={() => onPress(tabKey)}
  >
    <Text
      style={[styles.tabText, activeTab === tabKey && styles.tabTextActive]}
    >
      {title}
    </Text>
  </TouchableOpacity>
);

const StatCard = ({ label, value, onPress }) => {
  const Wrapper = onPress ? TouchableOpacity : View;
  const wrapperProps = onPress ? { onPress } : {};
  return (
    <Wrapper style={styles.profileStatItem} {...wrapperProps}>
      <Text style={styles.profileStatValue}>{value}</Text>
      <Text style={styles.profileStatLabel}>{label}</Text>
    </Wrapper>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  profileLoadingWrap: {
    flex: 1,
    backgroundColor: "#FDF8F4",
    alignItems: "center",
    justifyContent: "center",
  },
  profileLoadingTile: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: "#B55340",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#B55340",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 10,
  },
  profileLoadingLogo: {
    width: 56,
    height: 56,
  },
  profileLoadingTextWrap: {
    marginTop: 24,
    alignItems: "center",
  },
  profileLoadingTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#111827",
    fontFamily: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }),
  },
  profileLoadingSub: {
    marginTop: 4,
    fontSize: 14,
    color: "#9CA3AF",
  },
  profileLoadingBar: {
    height: 2,
    borderRadius: 1,
    marginTop: 32,
    backgroundColor: "#B55340",
  },
  scrollContent: { paddingBottom: 126, backgroundColor: "#FFFFFF" },
  psychScrollContent: { paddingBottom: 132, backgroundColor: "#FFFFFF" },
  profileHeaderShell: {
    paddingTop: 2,
    paddingBottom: 0,
    backgroundColor: "#FFFFFF",
  },
  profileHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  profileHeaderIdentity: {
    flexDirection: "row",
    alignItems: "center",
  },
  profileHeaderPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderColor: "#D8DDE7",
  },
  profileHeaderCompact: {
    minHeight: 44,
  },
  profileHeaderIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  profileHeaderSettingsButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  profileBackButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E4E6EC",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  profileHeaderLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  profileHeaderCopy: {
    flex: 1,
  },
  profileHeaderTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#121826",
  },
  profileHeaderSubtitle: {
    marginTop: 2,
    fontSize: 11,
    color: "#98A0AE",
  },
  profileMainCard: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 18,
    paddingTop: 0,
    paddingBottom: 8,
  },
  profileMainCardFlat: {
    paddingTop: 12,
  },
  profileHeroBand: {
    height: 138,
    overflow: "hidden",
    position: "relative",
    backgroundColor: "#EADFD7",
  },
  profileHeroBandEmpty: {
    height: 92,
  },
  profileHeroImage: {
    ...StyleSheet.absoluteFill,
  },
  profileHeroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(15,23,42,0.18)",
  },
  profileHeroOverlaySoft: {
    backgroundColor: "rgba(15,23,42,0.08)",
  },
  profileHeroGradientLeft: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: "45%",
    backgroundColor: "#B89AE9",
  },
  profileHeroGradientRight: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: "72%",
    backgroundColor: "#E8AC59",
  },
  profileHeroPattern: {
    position: "absolute",
    inset: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "flex-start",
    paddingHorizontal: 8,
    paddingTop: 8,
  },
  profileHeroPatternDot: {
    width: "8.33%",
    height: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  profileHeroPatternDotInner: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.42)",
  },
  profileHeroEditButton: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(15,23,42,0.42)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5,
  },
  profileTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  profileTopInfoBlock: {
    flex: 1,
    minWidth: 0,
    paddingTop: 2,
    justifyContent: "center",
  },
  profileAvatarShell: {
    marginTop: -44,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#EEF1F4",
  },
  profileAvatarShellFlat: {
    marginTop: 0,
  },
  profileAvatarShellStory: {
    borderColor: MAIN_COLOR,
    borderWidth: 3,
  },
  profileAvatarImage: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#F2F4F7",
  },
  profileAvatarFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  profileAvatarFallbackText: {
    fontSize: 24,
    fontWeight: "900",
    color: MAIN_COLOR,
    letterSpacing: -0.5,
  },
  profileAvatarEditBadge: {
    position: "absolute",
    right: -2,
    bottom: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  profileEditButton: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#DDE3EA",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  profileEditButtonText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#202531",
  },
  profileIdentityBlock: {
    marginTop: 14,
  },
  profileIdentityBlockCompact: {
    flex: 1,
  },
  profileNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  profileDisplayName: {
    flexShrink: 1,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "800",
    color: "#202531",
  },
  profileVerifiedBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
    justifyContent: "center",
  },
  profilePremiumBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: MAIN_COLOR,
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  profileMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
    flexWrap: "wrap",
  },
  profileHandle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#7A8190",
  },
  profileMemberChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#FFF0E8",
  },
  profileMemberChipText: {
    fontSize: 12,
    fontWeight: "800",
    color: MAIN_COLOR,
  },
  profileRoleMini: {
    fontSize: 12,
    fontWeight: "700",
    color: "#7A8190",
  },
  profileBioText: {
    marginTop: 14,
    fontSize: 14,
    lineHeight: 23,
    color: "#5F6777",
  },
  profileBioTextCompact: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
    color: "#5F6777",
  },
  profileInlineButton: {
    alignSelf: "flex-start",
    marginTop: 12,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DDE3EA",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  profileInlineButtonText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#202531",
  },
  profileStatsCard: {
    flexDirection: "row",
    alignItems: "stretch",
    marginTop: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E9EDF2",
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  profileStatItem: {
    flex: 1,
    minHeight: 78,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  profileStatValue: {
    fontSize: 16,
    fontWeight: "900",
    color: "#202531",
  },
  profileStatLabel: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: "500",
    color: "#7A8190",
  },
  profileStatsDivider: {
    width: 1,
    backgroundColor: "#E9EDF2",
  },
  profileQuickSection: {
    marginTop: 8,
    // profileMainCard'in yatay dolgusunu (18) asip cizgiler kenardan kenara uzansin
    marginHorizontal: -18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#EEF1F4",
    backgroundColor: "#FFFFFF",
  },
  profileQuickRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 20,
    paddingHorizontal: 18,
  },
  profileQuickItem: {
    width: 94,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 2,
  },
  profileQuickItemText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#202531",
    textAlign: "center",
  },
  moodQuickIcon: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  moodQuickGlow: {
    position: "absolute",
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  moodQuickAura: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  moodQuickFace: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  moodQuickEyesRow: {
    flexDirection: "row",
    gap: 2.5,
    marginTop: 1,
    marginBottom: 2,
  },
  moodQuickEye: {
    width: 2.4,
    height: 2.4,
    borderRadius: 999,
  },
  moodQuickSmile: {
    width: 5.5,
    height: 3.2,
    borderBottomWidth: 1.3,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopWidth: 0,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
  },
  moodQuickSpark: {
    position: "absolute",
    width: 3,
    height: 3,
    borderRadius: 999,
  },
  moodQuickSparkTop: {
    top: 1,
    right: 1,
  },
  moodQuickSparkBottom: {
    left: 1,
    bottom: 2,
  },
  header: {
    height: 72,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: `${MAIN_COLOR}18`,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  skeletonHeaderTitle: {
    width: 148,
    height: 18,
    borderRadius: 8,
    backgroundColor: "#E7EBF0",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  closeFriendBtn: {
    backgroundColor: "#DCFCE7",
  },
  closeFriendBtnActive: {
    backgroundColor: "#166534",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: TEXT_DARK,
  },
  ownHeader: {
    height: 72,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: `${MAIN_COLOR}18`,
  },
  ownHeaderTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: TEXT_DARK,
  },
  skeletonHero: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    paddingVertical: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#EDF1F5",
  },
  skeletonAvatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: "#E7EBF0",
  },
  skeletonLineLarge: {
    width: 180,
    height: 18,
    borderRadius: 8,
    backgroundColor: "#E7EBF0",
    marginTop: 18,
  },
  skeletonLineMedium: {
    width: 120,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#EEF2F6",
    marginTop: 10,
  },
  skeletonPill: {
    width: 170,
    height: 34,
    borderRadius: 999,
    backgroundColor: "#F2F5F8",
    marginTop: 16,
  },
  profileHeroCard: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 16,
    borderRadius: 30,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EBEEF4",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.06,
    shadowRadius: 24,
    elevation: 4,
  },
  profileHeroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  profileHeroTitleBlock: {
    flex: 1,
    minWidth: 0,
  },
  skeletonStatsRow: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  skeletonStatCard: {
    flex: 1,
    height: 78,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EDF1F5",
  },
  skeletonCard: {
    height: 120,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EDF1F5",
    marginHorizontal: 16,
    marginTop: 16,
  },
  skeletonCardTall: {
    height: 220,
  },
  ownProfileHero: {
    alignItems: "center",
    paddingTop: 28,
    paddingHorizontal: 20,
    paddingBottom: 18,
  },
  ownUsername: {
    marginTop: 4,
    fontSize: 13,
    color: "#64748B",
    fontWeight: "600",
    textAlign: "left",
  },
  ownBioText: {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 22,
    color: "#64748B",
    textAlign: "left",
    maxWidth: "100%",
  },
  profileHeroMiniPill: {
    alignSelf: "flex-start",
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FFF4ED",
    borderWidth: 1,
    borderColor: "#F6DFD2",
  },
  profileHeroMiniPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#A95B35",
  },
  ownTopTabs: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderRadius: 20,
    backgroundColor: "#F7F8FA",
  },
  ownTopTabsStandalone: {
    marginHorizontal: 12,
    marginBottom: 14,
  },
  profileTabsScroll: {
    marginHorizontal: 12,
    marginBottom: 14,
  },
  profileTabsScrollContent: {
    paddingRight: 12,
  },
  ownTopTabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 42,
    borderRadius: 16,
    paddingHorizontal: 10,
  },
  ownTopTabItemActive: {
    backgroundColor: "#000000",
  },
  ownTopTabText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#81889A",
    textAlign: "center",
  },
  ownTopTabTextActive: {
    color: "#FFFFFF",
  },
  ownTabContent: {
    paddingHorizontal: 0,
    paddingBottom: 10,
  },
  emptyPostsText: {
    width: "100%",
    paddingVertical: 20,
    color: "#9b9b9b",
    textAlign: "center",
  },
  emptyPostsCard: {
    marginTop: 18,
    marginHorizontal: 12,
    alignSelf: "stretch",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EEF1F4",
  },
  emptyPostsState: {
    paddingHorizontal: 20,
    paddingVertical: 22,
  },
  emptyPostsStateIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#FFF3EC",
    marginBottom: 10,
  },
  emptyPostsStateTitle: {
    marginTop: 0,
    fontSize: 15,
    fontWeight: "700",
    color: "#1F2937",
  },
  emptyPostsStateText: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
    color: "#8A94A6",
  },
  ownPsychologistPage: {
    paddingHorizontal: 16,
    paddingBottom: 22,
    gap: 16,
  },
  ownPsychCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#EBEEF4",
  },
  ownSectionIntro: {
    marginBottom: 10,
    paddingHorizontal: 16,
  },
  ownSectionTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1E293B",
  },
  ownSectionText: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    color: "#64748B",
  },
  ownMetricsRow: {
    flexDirection: "row",
    gap: 10,
  },
  ownMetricCard: {
    flex: 1,
    minHeight: 70,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EBEEF4",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  ownMetricValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#182338",
  },
  ownMetricLabel: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: "#97A2B3",
  },
  profileSpotlightCard: {
    borderRadius: 28,
    padding: 18,
    backgroundColor: "#FFF7F2",
    borderWidth: 1,
    borderColor: "#F4DED2",
    shadowColor: "#A34A38",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 22,
    elevation: 3,
  },
  profileDetailShowcaseCard: {
    marginHorizontal: 16,
    marginBottom: 18,
  },
  profileSpotlightHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  profileSpotlightIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 16,
    backgroundColor: "#FFE6D9",
    alignItems: "center",
    justifyContent: "center",
  },
  profileSpotlightEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: "#C96B3A",
  },
  profileSpotlightTitle: {
    marginTop: 3,
    fontSize: 18,
    fontWeight: "800",
    color: "#182338",
  },
  profileSpotlightFeePill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F1D7C8",
  },
  profileSpotlightFeeText: {
    fontSize: 13,
    fontWeight: "800",
    color: MAIN_COLOR,
  },
  profileSpotlightBody: {
    marginTop: 14,
    fontSize: 14,
    lineHeight: 22,
    color: "#5B6678",
  },
  profileSpotlightStats: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  profileSpotlightStatCard: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F2E6DE",
    alignItems: "center",
  },
  profileSpotlightStatValue: {
    fontSize: 17,
    fontWeight: "800",
    color: "#182338",
  },
  profileSpotlightStatLabel: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "#97A2B3",
  },
  profileDetailMetricRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  profileDetailMetricCard: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F2E6DE",
    alignItems: "center",
  },
  profileDetailMetricValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#182338",
  },
  profileDetailMetricLabel: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    color: "#9BA6B5",
    letterSpacing: 0.5,
  },
  profileDetailSpecialtyWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 16,
  },
  profileDetailSpecialtyChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F2E6DE",
  },
  profileDetailSpecialtyChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#7A4A33",
  },
  profileActionsRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  profilePrimaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 14,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  profilePendingBtn: {
    backgroundColor: `${MAIN_COLOR}12`,
    borderWidth: 1,
    borderColor: `${MAIN_COLOR}25`,
  },
  profileFollowingBtn: {
    backgroundColor: `${FOLLOWING_GREEN}12`,
    borderWidth: 1,
    borderColor: `${FOLLOWING_GREEN}2E`,
  },
  profilePrimaryText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#fff",
  },
  profilePendingText: {
    color: MAIN_COLOR,
  },
  profileFollowingText: {
    color: FOLLOWING_GREEN,
  },
  profileSecondaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: `${MAIN_COLOR}22`,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  profileSecondaryText: {
    fontSize: 12,
    fontWeight: "800",
    color: MAIN_COLOR,
  },
  profileAppointmentBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: `${MAIN_COLOR}22`,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  profileAppointmentText: {
    fontSize: 12,
    fontWeight: "800",
    color: MAIN_COLOR,
  },
  profileBlockedBanner: {
    flex: 1,
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
  },
  profileBlockedBannerText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#fff",
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 12,
  },
  cardSectionEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: "#A3ACBA",
    marginBottom: 4,
  },
  cardEditButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: `${MAIN_COLOR}12`,
  },
  hero: {
    alignItems: "center",
    paddingTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#EBEEF4",
    minHeight: 104,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.05,
    shadowRadius: 22,
    elevation: 3,
  },
  statValue: { fontSize: 22, color: "#0F172A", fontWeight: "800" },
  star: { color: "#F59E0B" },
  statLabel: {
    marginTop: 6,
    fontSize: 10,
    color: "#94A3B8",
    fontWeight: "600",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  avatarOuter: {
    position: "relative",
    marginBottom: 14,
  },
  avatarWrap: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 4,
    borderColor: "#fff",
    backgroundColor: "#F0E2D9",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  avatar: { width: "100%", height: "100%" },
  badgeDot: {
    position: "absolute",
    right: -2,
    bottom: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  name: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1E293B",
    textAlign: "center",
  },
  title: {
    fontSize: 13,
    fontWeight: "600",
    color: MAIN_COLOR,
    marginTop: 6,
    textAlign: "center",
  },
  tabsScroll: {
    borderBottomWidth: 1,
    borderBottomColor: `${MAIN_COLOR}18`,
    marginBottom: 24,
  },
  tabsRow: {
    flexDirection: "row",
    paddingHorizontal: 12,
  },
  tabItem: {
    minHeight: 42,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  tabItemActive: {
    backgroundColor: "#000000",
  },
  tabText: { fontSize: 11, color: "#81889A", fontWeight: "800" },
  tabTextActive: { color: "#FFFFFF", fontWeight: "800" },
  tabIndicator: {
    display: "none",
  },
  contentSection: {
    paddingHorizontal: 20,
    paddingTop: 0,
    marginBottom: 24,
  },
  contentTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1E293B",
    marginBottom: 12,
  },
  reviewsSummaryCard: {
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EBEEF4",
  },
  reviewsSummaryHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  reviewsSummaryScore: {
    width: 74,
    height: 74,
    borderRadius: 22,
    backgroundColor: "#FFF5EF",
    alignItems: "center",
    justifyContent: "center",
  },
  reviewsSummaryScoreValue: {
    fontSize: 24,
    fontWeight: "900",
    color: "#202531",
    lineHeight: 28,
  },
  reviewsSummaryScoreStar: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: "800",
    color: "#F59E0B",
  },
  reviewsSummaryMeta: {
    flex: 1,
  },
  reviewsSummaryTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#202531",
  },
  reviewsSummaryText: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 20,
    color: "#6B7280",
  },
  reviewsDistributionWrap: {
    marginTop: 14,
    gap: 8,
  },
  reviewsDistributionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  reviewsDistributionStar: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    width: 10,
  },
  reviewsDistributionTrack: {
    flex: 1,
    height: 6,
    borderRadius: 4,
    backgroundColor: `${MAIN_COLOR}18`,
    overflow: "hidden",
  },
  reviewsDistributionFill: {
    height: "100%",
    backgroundColor: MAIN_COLOR,
    borderRadius: 4,
  },
  reviewsDistributionPercent: {
    fontSize: 11,
    color: "#94A3B8",
    width: 28,
    textAlign: "right",
  },
  reviewFilterRow: {
    paddingTop: 14,
    paddingBottom: 12,
    gap: 10,
  },
  reviewFilterChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: `${MAIN_COLOR}18`,
  },
  reviewFilterChipActive: {
    backgroundColor: "#000000",
    borderColor: "#000000",
  },
  reviewFilterChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  reviewFilterChipTextActive: {
    color: "#fff",
  },
  reviewStack: {
    gap: 14,
  },
  reviewCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: `${MAIN_COLOR}08`,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  reviewHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  reviewUserRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    marginRight: 12,
  },
  reviewAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  reviewAvatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: `${MAIN_COLOR}22`,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: `${MAIN_COLOR}18`,
  },
  reviewAvatarAnon: {
    backgroundColor: "#F1F5F9",
  },
  reviewAvatarInitial: {
    fontSize: 16,
    fontWeight: "800",
    color: MAIN_COLOR,
  },
  reviewName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
  },
  reviewDate: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 2,
  },
  reviewStars: {
    flexDirection: "row",
    gap: 1,
  },
  reviewBody: {
    fontSize: 14,
    color: "#475569",
    lineHeight: 22,
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  tagChip: {
    backgroundColor: `${MAIN_COLOR}10`,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: MAIN_COLOR,
  },
  aboutText: {
    color: "#64748B",
    fontSize: 14,
    lineHeight: 24,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  expertiseChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#fff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  expertiseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: MAIN_COLOR,
  },
  expertiseChipText: { fontSize: 13, color: "#334155", fontWeight: "600" },
  empty: { fontSize: 14, color: TEXT_MUTED },
  listTitle: { fontSize: 15, fontWeight: "700", color: TEXT_DARK },
  listSub: { fontSize: 13, color: TEXT_MUTED, marginTop: 4 },
  educationCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
    marginBottom: 14,
  },
  educationCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  educationBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: `${MAIN_COLOR}12`,
    borderRadius: 8,
  },
  educationBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: MAIN_COLOR,
  },
  pendingBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "#FEF3C7",
    borderRadius: 8,
  },
  pendingBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#92400E",
  },
  educationMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  educationMetaText: {
    fontSize: 12,
    color: "#94A3B8",
    fontWeight: "500",
  },
  certificateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 16,
  },
  certificateIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F0FDF4",
    alignItems: "center",
    justifyContent: "center",
  },
  pendingInlineWrap: {
    marginTop: 6,
    alignSelf: "flex-start",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pendingInlineText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#92400E",
  },
  videoShowcase: {
    borderRadius: 20,
    overflow: "visible",
    backgroundColor: `${MAIN_COLOR}18`,
    minHeight: 248,
  },
  videoPlaceholder: {
    aspectRatio: 16 / 9,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: `${MAIN_COLOR}22`,
    overflow: "hidden",
  },
  videoPlaceholderPlay: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: MAIN_COLOR,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  videoPlaceholderText: {
    color: "#8b6f66",
  },
  videoCaption: {
    position: "absolute",
    bottom: 14,
    left: 14,
    backgroundColor: "rgba(0,0,0,0.45)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  videoCaptionText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "500",
  },
  videoLoadingCard: {
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    aspectRatio: 16 / 9,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  videoLoadingText: {
    fontSize: 12,
    color: "#94A3B8",
    fontWeight: "600",
  },
  removeVideoButton: {
    marginTop: 10,
    borderRadius: 12,
    backgroundColor: "#FEF2F2",
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  removeVideoText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#EF4444",
  },
  editorOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 24,
  },
  editorModal: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 24,
  },
  editorTallModal: {
    maxHeight: "80%",
  },
  editorTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1E293B",
    marginBottom: 16,
  },
  editorSubtext: {
    fontSize: 12,
    color: "#94A3B8",
    marginBottom: 16,
  },
  editorTextArea: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    padding: 14,
    fontSize: 14,
    color: "#1E293B",
    minHeight: 140,
    lineHeight: 22,
  },
  editorHint: {
    fontSize: 11,
    color: "#94A3B8",
    textAlign: "right",
    marginTop: 4,
  },
  editorActionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  editorCancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
  },
  editorCancelText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
  },
  editorSaveBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
  },
  editorSaveBtnDisabled: {
    backgroundColor: "#CBD5E1",
  },
  editorSaveText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
  areaWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  areaChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  areaChipActive: {
    backgroundColor: MAIN_COLOR,
    borderColor: MAIN_COLOR,
  },
  areaChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  areaChipTextActive: {
    color: "#fff",
  },
  inputStack: {
    gap: 12,
  },
  editorInput: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 14,
    fontSize: 14,
    color: "#1E293B",
  },
  filePickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderStyle: "dashed",
    borderRadius: 14,
    padding: 14,
    backgroundColor: "#FAFAFA",
  },
  filePickerRowActive: {
    borderColor: "#10B981",
    backgroundColor: "#F0FDF4",
  },
  filePickerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#1E293B",
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderTopColor: `${MAIN_COLOR}18`,
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
  },
  bottomBarCompact: {
    marginHorizontal: 14,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: "#EEF1F4",
    borderTopWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 12,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 4,
  },
  feeStackCompact: {
    justifyContent: "center",
    alignItems: "center",
    minWidth: 92,
  },
  feeLabel: {
    fontSize: 10,
    color: "#94A3B8",
    fontWeight: "600",
    lineHeight: 12,
  },
  feeValue: {
    color: "#0F172A",
    fontSize: 17,
    fontWeight: "800",
    marginTop: 0,
    lineHeight: 20,
  },
  ctaButton: {
    flex: 1,
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    borderRadius: 18,
    backgroundColor: MAIN_COLOR,
    gap: 8,
    shadowColor: MAIN_COLOR,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  ctaButtonCompact: {
    height: 56,
    borderRadius: 16,
  },
  ctaText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  blockedBar: {
    width: "100%",
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E5E7EB",
  },
  blockedBarCompact: {
    height: 44,
    borderRadius: 16,
  },
  blockedBarText: {
    color: "#6B7280",
    fontSize: 15,
    fontWeight: "800",
  },
  closeFriendCelebrationOverlay: {
    flex: 1,
    backgroundColor: "rgba(14,18,26,0.34)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  closeFriendCelebrationCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 28,
    backgroundColor: "#F3FFF7",
    borderWidth: 1,
    borderColor: "#B9E9C9",
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 24,
    alignItems: "center",
    shadowColor: "#16A34A",
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
  closeFriendSparkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  closeFriendSpark: {
    fontSize: 16,
    color: "#4ADE80",
    opacity: 0.92,
  },
  closeFriendSparkCenter: {
    fontSize: 22,
    color: "#16A34A",
  },
  closeFriendCelebrationIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  closeFriendCelebrationTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#202531",
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  closeFriendCelebrationText: {
    fontSize: 14,
    lineHeight: 21,
    color: "#6B7280",
    textAlign: "center",
  },
  reportOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  reportCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 18,
  },
  reportTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
  },
  reportHint: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: "#6B7280",
  },
  reportInput: {
    marginTop: 14,
    minHeight: 110,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#111827",
    textAlignVertical: "top",
    backgroundColor: "#F9FAFB",
  },
  reportActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  reportCancel: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F3F4F6",
  },
  reportCancelText: {
    color: "#4B5563",
    fontSize: 14,
    fontWeight: "700",
  },
  reportSend: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: MAIN_COLOR,
  },
  reportSendText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  postMenuOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  postMenuCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
  },
  postMenuTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 10,
  },
  postMenuItem: {
    minHeight: 48,
    justifyContent: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  postMenuItemText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
  },
  postMenuDangerText: {
    color: "#DC2626",
  },
  postMenuCancel: {
    borderBottomWidth: 0,
    marginTop: 6,
  },
  postMenuCancelText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#6B7280",
  },
});
