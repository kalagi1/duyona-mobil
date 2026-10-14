import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppButton from "./AppButton";
import AppHeader from "./AppHeader";
import CommentsSheet from "./comments/CommentsSheet";
import FeedPostCard from "./FeedPostCard";
import PostLikersSheet from "./PostLikersSheet";
import ProfileActionMenu from "./ProfileActionMenu";
import StoryViewerModal from "./StoryViewerModal";
import { EmptyState, SearchField } from "../profile/_settingsShared";
import {
  useProfileQuery,
  useStoriesQuery,
  useUserBlocksQuery,
} from "../src/hooks/useAppQueries";
import { API_CONFIG } from "../src/config/api";
import { getAvatarInitials } from "../src/lib/avatar";
import {
  filterBlockedPosts,
  isUserBlockedByList,
  mergeBlockedUserIntoList,
  removeBlockedUserFromList,
} from "../src/lib/blockedUsers";
import ProfileCoverFallback from "./ProfileCoverFallback";
import apiClient from "../src/lib/apiClient";
import { fileToBase64DataUri, postWithMediaFallback } from "../src/lib/mediaUpload";
import { optimizeImageForUpload } from "../src/lib/optimizeImageUpload";
import { queryClient } from "../src/lib/queryClient";
import { addCloseFriend, fetchCloseFriends, removeCloseFriend } from "../src/services/closeFriends";
import { saveArchivedPost } from "../src/services/archivedPosts";
import { queryKeys } from "../src/services/queryOptions";
import { resolvePostContentType } from "../src/lib/postClassification";

const PRIMARY = "#A34A38";
const DUYONA_LOGO = require("../../assets/images/duyona-logo.png");
const CLOSE_FRIEND_ACTIVE = "#16A34A";
const PROFILE_STORY_IMAGE_DURATION_MS = 5500;
const PROFILE_STORY_VIDEO_DURATION_MS = 9000;
const STORY_META_MARKER = "__DUYONA_STORY_META__=";
const EMPTY_LIST = [];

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
      (Array.isArray(post?.comments?.data) ? post.comments.data.length : undefined) ??
      0
  ),
  saves_count: Number(post?.saves_count ?? post?.save_count ?? 0),
  liked_by_me: Boolean(post?.liked_by_me ?? post?.liked ?? false),
  saved_by_me: Boolean(post?.saved_by_me ?? post?.saved ?? false),
  created_at: post?.created_at || post?.post_time || post?.updated_at || null,
  updated_at: post?.updated_at || post?.created_at || post?.post_time || null,
  images: Array.isArray(post?.images) ? post.images : [],
});

function MoodQuickIcon({ color = PRIMARY }) {
  return <MaterialIcons name="self-improvement" size={22} color={color} />;
}

const parseStoryCaption = (rawCaption) => {
  const caption = String(rawCaption || "");
  const markerIndex = caption.indexOf(STORY_META_MARKER);
  if (markerIndex < 0) return { text: caption.trim(), overlays: [], audience: null };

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
  if (diffSec < 86400) return `${Math.max(1, Math.floor(diffSec / 3600))} sa önce`;
  return date.toLocaleDateString("tr-TR", { day: "2-digit", month: "short" });
};

const isCloseFriendsStoryItem = (item) => {
  if (item?.close_friends_only === true || item?.close_friends_only === 1 || item?.close_friends_only === "1") {
    return true;
  }
  if (item?.is_close_friends === true || item?.is_close_friends === 1 || item?.is_close_friends === "1") {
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
      ""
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

export default function UserProfileScreen({
  profile,
  profileImageUrl,
  posts = [],
  isOwnProfile = true,
  postsLocked = false,
  postsLockedMessage = "",
  refreshing,
  onRefresh,
  onProfilePatch,
  viewedAsPsychologist = false,
}) {
  const insets = useSafeAreaInsets();
  const [followState, setFollowState] = useState(profile?.follow_status || "none");
  const [followBusy, setFollowBusy] = useState(false);
  const [relationsOpen, setRelationsOpen] = useState(false);
  const [relationsType, setRelationsType] = useState("followers");
  const [relationsLoading, setRelationsLoading] = useState(false);
  const [relations, setRelations] = useState([]);
  const [relationsQuery, setRelationsQuery] = useState("");
  const [profilePosts, setProfilePosts] = useState(Array.isArray(posts) ? posts : []);
  const [relationActionBusyId, setRelationActionBusyId] = useState(null);
  const [activePostTab, setActivePostTab] = useState("all");
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [activeCommentsPost, setActiveCommentsPost] = useState(null);
  const [likesOpen, setLikesOpen] = useState(false);
  const [likesPostId, setLikesPostId] = useState(null);
  const [postMenuOpen, setPostMenuOpen] = useState(false);
  const [postMenuPost, setPostMenuPost] = useState(null);
  const [postMenuBusy, setPostMenuBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportPost, setReportPost] = useState(null);
  const [reportText, setReportText] = useState("");
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [blockOverride, setBlockOverride] = useState(null);
  const [isCloseFriend, setIsCloseFriend] = useState(false);
  const [closeFriendBusy, setCloseFriendBusy] = useState(false);
  const [profileImageOpen, setProfileImageOpen] = useState(false);
  const [closeFriendCelebrationOpen, setCloseFriendCelebrationOpen] = useState(false);
  const [profileStoryGroup, setProfileStoryGroup] = useState(null);
  const [profileStoryOpen, setProfileStoryOpen] = useState(false);
  const [profileStoryIndex, setProfileStoryIndex] = useState(0);
  const [profileStoryProgress, setProfileStoryProgress] = useState(0);
  const [profileStoryMenuOpen, setProfileStoryMenuOpen] = useState(false);
  const [profileStoryMenuBusy, setProfileStoryMenuBusy] = useState(false);
  const [profileStoryInsightsOpen, setProfileStoryInsightsOpen] = useState(false);
  const [profileStoryInsightsTab, setProfileStoryInsightsTab] = useState("viewers");
  const [profileStoryViewers, setProfileStoryViewers] = useState([]);
  const [profileStoryComments, setProfileStoryComments] = useState([]);
  const [profileStoryViewersLoading, setProfileStoryViewersLoading] = useState(false);
  const [profileStoryCommentsLoading, setProfileStoryCommentsLoading] = useState(false);
  const [profileStoryCommentText, setProfileStoryCommentText] = useState("");
  const [profileStoryLikeBusy, setProfileStoryLikeBusy] = useState(false);
  const [coverUploadBusy, setCoverUploadBusy] = useState(false);
  const [localCoverPreviewUri, setLocalCoverPreviewUri] = useState("");
  const { data: currentUserProfile } = useProfileQuery();
  const { data: storyGroupsQueryData } = useStoriesQuery({
    enabled: Boolean(profile?.id),
  });
  const { data: blockedUsersQueryData } = useUserBlocksQuery({
    enabled: !isOwnProfile && Boolean(profile?.id),
  });
  const storyGroups = storyGroupsQueryData ?? EMPTY_LIST;
  const blockedUsers = blockedUsersQueryData ?? EMPTY_LIST;

  useEffect(() => {
    setFollowState(profile?.follow_status || (isOwnProfile ? "self" : "none"));
  }, [profile?.follow_status, isOwnProfile]);

  useEffect(() => {
    setProfilePosts(Array.isArray(posts) ? posts.map(normalizeFeedPost) : []);
  }, [posts]);

  useEffect(() => {
    if (!profile?.id) {
      setProfileStoryGroup(null);
      return;
    }

    const nextGroup =
      storyGroups.find((group) => Number(group?.user?.id) === Number(profile.id)) || null;
    setProfileStoryGroup(nextGroup);
    setProfileStoryIndex(0);
  }, [profile?.id, storyGroups]);

  const derivedIsBlocked = useMemo(() => {
    if (isOwnProfile || !profile?.id) return false;
    return isUserBlockedByList(profile?.id, blockedUsers);
  }, [blockedUsers, isOwnProfile, profile?.id]);

  useEffect(() => {
    setBlockOverride(null);
  }, [derivedIsBlocked, isOwnProfile, profile?.id]);

  const isBlocked = blockOverride ?? derivedIsBlocked;

  useEffect(() => {
    setProfilePosts((prev) => filterBlockedPosts(prev, blockedUsers));
  }, [blockedUsers]);

  useEffect(() => {
    let active = true;

    const loadCloseFriendState = async () => {
      if (isOwnProfile || !profile?.id) {
        if (active) setIsCloseFriend(false);
        return;
      }

      const items = await fetchCloseFriends();
      const exists = items.some((item) => String(item?.id) === String(profile?.id));
      if (active) setIsCloseFriend(exists);
    };

    loadCloseFriendState();

    return () => {
      active = false;
    };
  }, [isOwnProfile, profile?.id]);

  const headerUsername = useMemo(() => {
    if (profile?.username) return profile.username;
    const baseName = profile?.name || profile?.full_name || "";
    const normalized = String(baseName)
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/[^a-z0-9_.-]/g, "");
    if (normalized) return normalized;
    return profile?.id ? `user${profile.id}` : "kullanici";
  }, [profile]);

  const ensureProfilePostUsername = useCallback((post) => {
    if (!post) return post;
    const existingUsername =
      post?.user?.username ||
      post?.user?.user_name ||
      post?.user?.userName ||
      post?.username ||
      post?.user_name ||
      post?.userName ||
      "";

    if (String(existingUsername).trim()) return post;

    return {
      ...post,
      username: headerUsername,
      user: {
        ...(post?.user || {}),
        username: headerUsername,
      },
    };
  }, [headerUsername]);

  const stats = useMemo(() => {
    const data = profile?.stats || {};
    return {
      posts: Number(data.posts || profilePosts.length || 0),
      followers: Number(data.followers || 0),
      following: Number(data.following || 0),
    };
  }, [profile, profilePosts.length]);

  const followButtonText = useMemo(() => {
    if (followState === "following") return "Takiptesin";
    if (followState === "requested") return "İstek Gönderildi";
    return "Takip Et";
  }, [followState]);
  const isFollowRequested = followState === "requested";
  const isFollowing = followState === "following";

  // Rumuz/psikolog tespiti: ProfileScreen'den gelen prop veya profil alanlari.
  // App Store 3.1.1 (anti-steering) riski nedeniyle "Seans Al" butonu
  // yalnizca Android'de. iOS'ta psikolog profili tamamen normal profil gibi.
  const isViewedPsychologist =
    Platform.OS !== "ios" &&
    !isOwnProfile &&
    (viewedAsPsychologist ||
      ["psychologist", "psikolog"].includes(
        String(profile?.role || "").toLowerCase(),
      ) ||
      profile?.is_psychologist === true ||
      profile?.is_psychologist_approved === true ||
      Boolean(profile?.psychologist_settings));

  const handleGetSession = () => {
    Alert.alert(
      "Seans Al",
      "www.duyona.com'da kendi bilgilerinle giriş yaparak bu psikologdan seans alabilirsin.\n\nAyrıca ödev takibi, testler ve kendine en uygun psikolog için teklif oluşturma da web üzerinden yürür.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Devam Et",
          onPress: () =>
            Linking.openURL("https://www.duyona.com").catch(() => {}),
        },
      ],
      { icon: "logo" },
    );
  };

  const handleToggleFollow = async () => {
    if (isOwnProfile || !profile?.id || followBusy) return;
    setFollowBusy(true);
    try {
      const { data } = await apiClient.post(`/users/${profile.id}/follow`);
      const nextState = data?.follow_status || "none";
      setFollowState(nextState);
      onProfilePatch?.({
        follow_status: nextState,
        can_view_posts: data?.can_view_posts,
        is_private_account: data?.is_private_account,
        stats: data?.stats || {},
      });
    } catch {
      // ignore
    } finally {
      setFollowBusy(false);
    }
  };

  const getMediaUrl = (raw) => {
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    const cleaned = raw.replace(/^\/+/, "");
    const baseFront =
      API_CONFIG.FRONT_URL ||
      (API_CONFIG.BASE_URL ? API_CONFIG.BASE_URL.replace(/\/api\/?$/, "/") : "");
    if (cleaned.startsWith("storage/")) return `${baseFront}${cleaned}`;
    return `${baseFront}storage/${cleaned}`;
  };
  const coverImageRawUrl = getMediaUrl(
    profile?.cover_image ||
      profile?.cover_profile ||
      profile?.background_image ||
      profile?.cover_url ||
      null
  );
  const coverImageUrl = coverImageRawUrl
    ? `${coverImageRawUrl}${coverImageRawUrl.includes("?") ? "&" : "?"}v=${encodeURIComponent(
        profile?.cover_image_version ||
          profile?.cover_version ||
          profile?.updated_at ||
          "cover"
      )}`
    : null;
  const displayedCoverImageUrl = localCoverPreviewUri || coverImageUrl || null;
  const hasCustomCoverImage = Boolean(displayedCoverImageUrl);

  useEffect(() => {
    if (coverImageUrl) {
      setLocalCoverPreviewUri("");
    }
  }, [coverImageUrl]);

  const profileStoryItems = useMemo(
    () => (Array.isArray(profileStoryGroup?.items) ? profileStoryGroup.items : []),
    [profileStoryGroup?.items]
  );
  const hasProfileStory = profileStoryItems.length > 0;
  const currentProfileStoryItem = profileStoryItems[profileStoryIndex] || null;
  const currentProfileStoryMediaUrl = getMediaUrl(currentProfileStoryItem?.media_path);
  const currentProfileStoryLikesCount = Number(currentProfileStoryItem?.likes_count || 0);
  const currentProfileStoryCommentsCount = Number(currentProfileStoryItem?.comments_count || 0);
  const parsedProfileStoryCaption = useMemo(
    () => parseStoryCaption(currentProfileStoryItem?.caption),
    [currentProfileStoryItem?.caption]
  );
  const currentProfileStoryVisibleCaption = parsedProfileStoryCaption.text;
  const currentProfileStoryOverlayTexts = Array.isArray(parsedProfileStoryCaption?.overlays)
    ? parsedProfileStoryCaption.overlays
    : [];
  const currentProfileStoryTimeText = currentProfileStoryItem?.created_at
    ? formatStoryRelativeTime(currentProfileStoryItem.created_at)
    : "";
  const currentProfileStoryIsCloseFriends =
    isCloseFriendsStoryItem(currentProfileStoryItem) ||
    String(parsedProfileStoryCaption?.audience || "").toLowerCase() === "close_friends";
  const openProfileStoryComposer = useCallback(() => {
    router.push("/post/story-camera");
  }, []);

  const handleProfileAvatarPress = () => {
    if (isOwnProfile) {
      if (!hasProfileStory) {
        openProfileStoryComposer();
        return;
      }

      Alert.alert("Hikayen", "Hikayeni görüntüleyebilir ya da yeni bir hikaye ekleyebilirsin.", [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Hikayeyi Gör",
          onPress: () => {
            setProfileStoryIndex(0);
            setProfileStoryOpen(true);
          },
        },
        { text: "Yeni Ekle", onPress: openProfileStoryComposer },
      ]);
      return;
    }

    if (hasProfileStory) {
      setProfileStoryIndex(0);
      setProfileStoryOpen(true);
    }
  };

  const closeProfileStory = useCallback(() => {
    setProfileStoryOpen(false);
    setProfileStoryMenuOpen(false);
    setProfileStoryInsightsOpen(false);
    setProfileStoryInsightsTab("viewers");
    setProfileStoryViewers([]);
    setProfileStoryComments([]);
    setProfileStoryCommentText("");
    setProfileStoryIndex(0);
    setProfileStoryProgress(0);
  }, []);

  const showPrevProfileStory = useCallback(() => {
    setProfileStoryMenuOpen(false);
    setProfileStoryIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const showNextProfileStory = useCallback(() => {
    setProfileStoryMenuOpen(false);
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
    if (!profileStoryOpen || profileStoryInsightsOpen || profileStoryMenuOpen || !currentProfileStoryItem?.id) return;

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
    profileStoryMenuOpen,
    profileStoryInsightsOpen,
    profileStoryOpen,
    showNextProfileStory,
  ]);

  const closeProfileStoryMenu = useCallback(() => {
    if (profileStoryMenuBusy) return;
    setProfileStoryMenuOpen(false);
  }, [profileStoryMenuBusy]);

  const openProfileStoryMenu = useCallback(() => {
    setProfileStoryMenuOpen(true);
  }, []);

  const reportCurrentProfileStory = useCallback(async () => {
    if (!currentProfileStoryItem?.id || profileStoryMenuBusy) return;
    setProfileStoryMenuBusy(true);
    try {
      await apiClient.post(`/stories/${currentProfileStoryItem.id}/report`, { reason: "Uygunsuz içerik" });
      Alert.alert("Gönderildi", "Şikayetin alınmıştır.");
      setProfileStoryMenuOpen(false);
    } catch {
      Alert.alert("Hata", "Şikayet gönderilemedi.");
    } finally {
      setProfileStoryMenuBusy(false);
    }
  }, [currentProfileStoryItem?.id, profileStoryMenuBusy]);

  const deleteCurrentProfileStory = useCallback(async () => {
    if (!currentProfileStoryItem?.id || profileStoryMenuBusy) return;
    setProfileStoryMenuBusy(true);
    try {
      await apiClient.delete(`/stories/${currentProfileStoryItem.id}`);
      await queryClient.invalidateQueries({ queryKey: queryKeys.stories() });
      setProfileStoryMenuOpen(false);
      closeProfileStory();
    } catch {
      Alert.alert("Hata", "Hikaye silinemedi.");
    } finally {
      setProfileStoryMenuBusy(false);
    }
  }, [closeProfileStory, currentProfileStoryItem?.id, profileStoryMenuBusy]);

  const fetchProfileStoryComments = useCallback(async (storyId) => {
    setProfileStoryCommentsLoading(true);
    try {
      const { data } = await apiClient.get(`/stories/${storyId}/comments`);
      setProfileStoryComments(Array.isArray(data) ? data : []);
    } catch {
      setProfileStoryComments([]);
    } finally {
      setProfileStoryCommentsLoading(false);
    }
  }, []);

  const fetchProfileStoryViewers = useCallback(async (storyId) => {
    setProfileStoryViewersLoading(true);
    try {
      const { data } = await apiClient.get(`/stories/${storyId}/viewers`);
      setProfileStoryViewers(Array.isArray(data?.data) ? data.data : []);
    } catch {
      setProfileStoryViewers([]);
    } finally {
      setProfileStoryViewersLoading(false);
    }
  }, []);

  const closeProfileStoryInsights = useCallback(() => {
    setProfileStoryInsightsOpen(false);
    setProfileStoryCommentText("");
  }, []);

  const openProfileStoryInsights = useCallback(async (initialTab = "viewers") => {
    if (!currentProfileStoryItem?.id) return;
    const ownStory = Boolean(isOwnProfile);
    setProfileStoryInsightsOpen(true);
    setProfileStoryInsightsTab(ownStory ? initialTab : "comments");

    if (ownStory && initialTab === "viewers") {
      await Promise.all([
        fetchProfileStoryViewers(currentProfileStoryItem.id),
        fetchProfileStoryComments(currentProfileStoryItem.id),
      ]);
      return;
    }

    await fetchProfileStoryComments(currentProfileStoryItem.id);
    if (ownStory) {
      fetchProfileStoryViewers(currentProfileStoryItem.id).catch(() => {});
    }
  }, [
    currentProfileStoryItem?.id,
    fetchProfileStoryComments,
    fetchProfileStoryViewers,
    isOwnProfile,
  ]);

  const toggleProfileStoryLike = useCallback(async () => {
    if (!currentProfileStoryItem?.id || isOwnProfile || profileStoryLikeBusy) return;

    const storyId = currentProfileStoryItem.id;
    const nextLiked = !Boolean(currentProfileStoryItem?.liked_by_me);
    const nextLikesCount = Math.max(0, Number(currentProfileStoryItem?.likes_count || 0) + (nextLiked ? 1 : -1));

    setProfileStoryLikeBusy(true);
    setProfileStoryGroup((prev) => {
      if (!prev?.items) return prev;
      return {
        ...prev,
        items: prev.items.map((item, index) =>
          index === profileStoryIndex
            ? { ...item, liked_by_me: nextLiked, likes_count: nextLikesCount }
            : item
        ),
      };
    });

    try {
      const { data } = await apiClient.post(`/stories/${storyId}/like`);
      setProfileStoryGroup((prev) => {
        if (!prev?.items) return prev;
        return {
          ...prev,
          items: prev.items.map((item, index) =>
            index === profileStoryIndex
              ? {
                  ...item,
                  liked_by_me: Boolean(data?.liked),
                  likes_count: Number(data?.likes_count || 0),
                }
              : item
          ),
        };
      });
    } catch {
      setProfileStoryGroup((prev) => {
        if (!prev?.items) return prev;
        return {
          ...prev,
          items: prev.items.map((item, index) =>
            index === profileStoryIndex
              ? {
                  ...item,
                  liked_by_me: Boolean(currentProfileStoryItem?.liked_by_me),
                  likes_count: Number(currentProfileStoryItem?.likes_count || 0),
                }
              : item
          ),
        };
      });
    } finally {
      setProfileStoryLikeBusy(false);
    }
  }, [currentProfileStoryItem, isOwnProfile, profileStoryIndex, profileStoryLikeBusy]);

  const sendProfileStoryComment = useCallback(async () => {
    const storyId = currentProfileStoryItem?.id;
    const body = String(profileStoryCommentText || "").trim();
    if (!storyId || !body) return;

    try {
      const { data } = await apiClient.post(`/stories/${storyId}/comments`, { body });
      setProfileStoryCommentText("");
      setProfileStoryComments((prev) => [data, ...prev]);
      setProfileStoryGroup((prev) => {
        if (!prev?.items) return prev;
        return {
          ...prev,
          items: prev.items.map((item, index) =>
            index === profileStoryIndex
              ? { ...item, comments_count: Number(item?.comments_count || 0) + 1 }
              : item
          ),
        };
      });
    } catch {
      // ignore
    }
  }, [currentProfileStoryItem?.id, profileStoryCommentText, profileStoryIndex]);

  const openProfileStoryPerson = useCallback((person) => {
    const profileId = person?.id;
    if (!profileId) return;
    closeProfileStoryInsights();
    closeProfileStory();
    requestAnimationFrame(() => {
      if (Number(profileId) === Number(currentUserProfile?.id || 0)) {
        router.push("/profile");
        return;
      }
      router.push({
        pathname: "/appointment/detail",
        params: {
          id: String(profileId),
          role: String(person?.role || "user"),
        },
      });
    });
  }, [closeProfileStory, closeProfileStoryInsights, currentUserProfile?.id]);

  const profileStoryCommentAvatarUrl = getMediaUrl(
    currentUserProfile?.profile_image ||
      currentUserProfile?.avatar_url ||
      currentUserProfile?.profile_photo
  );

  const renderProfileStoryViewerItem = ({ item }) => {
    const profileUser = item?.user || null;
    const avatar = getMediaUrl(profileUser?.profile_image || profileUser?.avatar_url || profileUser?.profile_photo);
    const avatarLabel =
      profileUser?.full_name || profileUser?.name || profileUser?.username || "Kullanıcı";

    return (
      <TouchableOpacity
        style={styles.profileStoryViewerListItem}
        activeOpacity={0.9}
        onPress={() => openProfileStoryPerson(profileUser)}
      >
        <View style={styles.profileStoryViewerAvatarWrap}>
          {avatar ? (
            <Image source={{ uri: avatar }} style={styles.profileStoryViewerListAvatar} />
          ) : (
            <View style={[styles.profileStoryViewerListAvatar, styles.profileStoryViewerListAvatarFallback]}>
              <Text style={styles.profileStoryViewerListAvatarText}>{getAvatarInitials(avatarLabel, "?")}</Text>
            </View>
          )}
          {item?.liked ? (
            <View style={styles.profileStoryViewerLikedBadge}>
              <Ionicons name="heart" size={10} color="#fff" />
            </View>
          ) : null}
        </View>
        <View style={styles.profileStoryViewerListCopy}>
          <Text style={styles.profileStoryViewerListName}>{profileUser?.name || "Kullanıcı"}</Text>
          <Text style={styles.profileStoryViewerListMeta}>@{profileUser?.username || "kullanici"}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
      </TouchableOpacity>
    );
  };

  const renderProfileStoryCommentItem = ({ item }) => {
    const profileUser = item?.user || null;
    const avatar = getMediaUrl(profileUser?.profile_image || profileUser?.avatar_url || profileUser?.profile_photo);
    const avatarLabel =
      profileUser?.full_name || profileUser?.name || profileUser?.username || "Kullanıcı";

    return (
      <View style={styles.profileStoryCommentItem}>
        <TouchableOpacity onPress={() => openProfileStoryPerson(profileUser)}>
          {avatar ? (
            <Image source={{ uri: avatar }} style={styles.profileStoryCommentAvatar} />
          ) : (
            <View style={[styles.profileStoryCommentAvatar, styles.profileStoryCommentAvatarFallback]}>
              <Text style={styles.profileStoryCommentAvatarText}>{getAvatarInitials(avatarLabel, "?")}</Text>
            </View>
          )}
        </TouchableOpacity>
        <View style={styles.profileStoryCommentContent}>
          <TouchableOpacity onPress={() => openProfileStoryPerson(profileUser)}>
            <Text style={styles.profileStoryCommentName}>{profileUser?.name || "Kullanıcı"}</Text>
          </TouchableOpacity>
          <Text style={styles.profileStoryCommentBody}>{item?.body || ""}</Text>
        </View>
      </View>
    );
  };

  const openRelationsModal = async (type) => {
    const profileId = profile?.id;
    if (!profileId) return;
    setRelationsType(type);
    setRelationsQuery("");
    setRelationsOpen(true);
    setRelationsLoading(true);
    try {
      const { data } = await apiClient.get(`/users/${profileId}/${type}`);
      setRelations(Array.isArray(data) ? data : []);
    } catch {
      setRelations([]);
    } finally {
      setRelationsLoading(false);
    }
  };

  const filteredRelations = useMemo(() => {
    const query = String(relationsQuery || "").trim().toLowerCase();
    if (!query) return relations;

    return relations.filter((item) => {
      const haystacks = [
        item?.full_name,
        item?.name,
        item?.username,
      ]
        .filter(Boolean)
        .map((value) => String(value).toLowerCase());

      return haystacks.some((value) => value.includes(query));
    });
  }, [relations, relationsQuery]);

  const removeRelation = async (targetUserId) => {
    const profileId = profile?.id;
    if (!isOwnProfile || !profileId || !targetUserId || relationActionBusyId) return;
    setRelationActionBusyId(targetUserId);
    try {
      if (relationsType === "followers") {
        await apiClient.delete(`/users/${profileId}/followers/${targetUserId}`);
      } else {
        await apiClient.delete(`/users/${profileId}/following/${targetUserId}`);
      }
      setRelations((prev) => prev.filter((x) => String(x.id) !== String(targetUserId)));
      onProfilePatch?.({
        stats: {
          followers:
            relationsType === "followers"
              ? Math.max(0, Number(stats.followers) - 1)
              : Number(stats.followers),
          following:
            relationsType === "following"
              ? Math.max(0, Number(stats.following) - 1)
              : Number(stats.following),
        },
      });
    } catch {
      // ignore
    } finally {
      setRelationActionBusyId(null);
    }
  };

  const filteredPosts = useMemo(() => {
    if (!Array.isArray(profilePosts)) return [];
    if (isBlocked) return [];
    if (activePostTab === "all") return profilePosts;
    if (activePostTab === "thoughts") {
      return profilePosts.filter((post) => {
        const type = resolvePostContentType(post);
        return type === "thought" || type === "poem";
      });
    }
    if (activePostTab === "books") {
      return profilePosts.filter((post) => resolvePostContentType(post) === "book");
    }
    if (activePostTab === "audio") {
      return profilePosts.filter((post) => resolvePostContentType(post) === "audio");
    }
    return profilePosts;
  }, [profilePosts, activePostTab, isBlocked]);

  const openPostUserProfile = (post) => {
    const postUserId = post?.user?.id || post?.user_id;
    if (!postUserId) return;
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(postUserId),
        role: String(post?.user?.role || "user"),
        name: String(post?.user?.name || ""),
        profile_image: String(post?.user?.profile_image || ""),
        avatar_url: String(post?.user?.avatar_url || ""),
      },
    });
  };

  const renderEmptyPostsCard = (type) => (
    <View style={styles.emptyPostsCard}>
      <EmptyState
        icon={type === "thoughts" ? "auto-awesome" : "perm-media"}
        title={type === "thoughts" ? "Henüz düşünce paylaşmamış" : "Henüz gönderi paylaşmamış"}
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
      setProfilePosts((prev) =>
        prev.map((item) =>
          item.id === postId
            ? { ...item, liked_by_me: data?.liked, likes_count: data?.likes_count }
            : item
        )
      );
    } catch {
      // ignore
    }
  };

  const toggleSavePost = async (postId) => {
    if (!postId) return;
    try {
      const { data } = await apiClient.post(`/posts/${postId}/save`);
      setProfilePosts((prev) =>
        prev.map((item) =>
          item.id === postId
            ? { ...item, saved_by_me: !!data?.saved }
            : item
        )
      );
    } catch {
      // ignore
    }
  };

  const openPostComments = useCallback((post) => {
    if (!post?.id) return;
    setActiveCommentsPost(post);
    setCommentsOpen(true);
  }, []);

  const closePostComments = useCallback(() => {
    setCommentsOpen(false);
    setActiveCommentsPost(null);
  }, []);

  const openPostLikers = useCallback((post) => {
    if (!post?.id) return;
    setLikesPostId(String(post.id));
    setLikesOpen(true);
  }, []);

  const handleProfilePostCommentCountChange = useCallback((postId, delta = 1) => {
    if (!postId || !delta) return;
    setProfilePosts((prev) =>
      prev.map((item) =>
        Number(item?.id || 0) === Number(postId)
          ? { ...item, comments_count: Math.max(0, Number(item?.comments_count || 0) + delta) }
          : item
      )
    );
    setActiveCommentsPost((prev) =>
      prev && Number(prev?.id || 0) === Number(postId)
        ? { ...prev, comments_count: Math.max(0, Number(prev?.comments_count || 0) + delta) }
        : prev
    );
  }, []);

  const reportProfile = async (reason) => {
    if (!profile?.id) return false;
    try {
      await apiClient.post(`/users/${profile.id}/report`, { reason });
      Alert.alert("Gönderildi", "Şikayetin alınmıştır.");
      return true;
    } catch {
      Alert.alert("Hata", "Şikayet gönderilemedi.");
      return false;
    }
  };

  const blockProfile = async () => {
    if (!profile?.id) return false;
    try {
      if (isBlocked) {
        await apiClient.delete(`/users/${profile.id}/block`);
        queryClient.setQueryData(queryKeys.userBlocks(), (previous) =>
          removeBlockedUserFromList(previous, profile.id),
        );
        Alert.alert("Kaldırıldı", "Kullanıcının engeli kaldırıldı.");
        setBlockOverride(false);
      } else {
        await apiClient.post(`/users/${profile.id}/block`);
        queryClient.setQueryData(queryKeys.userBlocks(), (previous) =>
          mergeBlockedUserIntoList(previous, {
            id: profile.id,
            blocked_user_id: profile.id,
            user_id: profile.id,
            name: profile?.name || "",
            username: profile?.username || "",
            profile_image: profile?.profile_image || profile?.avatar_url || "",
          }),
        );
        Alert.alert("Engellendi", "Kullanıcı engellendi.");
        setBlockOverride(true);
        setFollowState("none");
      }
      return true;
    } catch {
      Alert.alert("Hata", isBlocked ? "Engel kaldırılamadı." : "Kullanıcı engellenemedi.");
      return false;
    }
  };

  const toggleCloseFriend = async () => {
    if (!profile?.id || closeFriendBusy) return;
    setCloseFriendBusy(true);
    const addingToCloseFriends = !isCloseFriend;
    const ok = isCloseFriend
      ? await removeCloseFriend(profile.id)
      : await addCloseFriend(profile.id);
    if (ok) {
      setIsCloseFriend((prev) => !prev);
      if (addingToCloseFriends) {
        setCloseFriendCelebrationOpen(true);
        setTimeout(() => {
          setCloseFriendCelebrationOpen(false);
        }, 2200);
      }
    } else {
      Alert.alert("Hata", isCloseFriend ? "Yakın arkadaşlardan çıkarılamadı." : "Yakın arkadaşlara eklenemedi.");
    }
    setCloseFriendBusy(false);
  };

  const removePostLocally = useCallback((postId) => {
    if (!postId) return;
    setProfilePosts((prev) => prev.filter((item) => Number(item?.id) !== Number(postId)));
    if (Number(activeCommentsPost?.id || 0) === Number(postId)) {
      setCommentsOpen(false);
      setActiveCommentsPost(null);
    }
  }, [activeCommentsPost?.id]);

  const updateProfilePostLocally = useCallback((postId, patch) => {
    if (!postId) return;
    setProfilePosts((prev) =>
      prev.map((item) =>
        Number(item?.id) === Number(postId)
          ? { ...item, ...(typeof patch === "function" ? patch(item) : patch) }
          : item
      )
    );
  }, []);

  const closePostMenu = useCallback(() => {
    if (postMenuBusy) return;
    setPostMenuOpen(false);
    setPostMenuPost(null);
  }, [postMenuBusy]);

  const openPostMenu = useCallback((post) => {
    if (!post) return;
    setPostMenuPost(post);
    setPostMenuOpen(true);
  }, []);

  const openReportForPost = useCallback((post) => {
    setPostMenuOpen(false);
    setPostMenuPost(null);
    setReportPost(post);
    setReportText("");
    setReportOpen(true);
  }, []);

  const updatePostSettings = useCallback(async (post, payload) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      const { data } = await apiClient.patch(`/posts/${post.id}/settings`, payload);
      updateProfilePostLocally(post.id, {
        hide_likes: !!data?.hide_likes,
        comments_closed: !!data?.comments_closed,
      });
      closePostMenu();
    } catch {
      Alert.alert("Hata", "Gönderi ayarı güncellenemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  }, [closePostMenu, updateProfilePostLocally]);

  const archivePost = useCallback(async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.post(`/posts/${post.id}/archive`);
      await saveArchivedPost(post);
      removePostLocally(post.id);
      closePostMenu();
      Alert.alert("Tamam", "Gönderi arşive alındı.");
    } catch {
      Alert.alert("Hata", "Gönderi arşive alınamadı.");
    } finally {
      setPostMenuBusy(false);
    }
  }, [closePostMenu, removePostLocally]);

  const deletePost = useCallback(async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.delete(`/posts/${post.id}`);
      removePostLocally(post.id);
      closePostMenu();
      Alert.alert("Tamam", "Gönderi silindi.");
    } catch {
      Alert.alert("Hata", "Gönderi silinemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  }, [closePostMenu, removePostLocally]);

  const confirmDeletePost = useCallback((post) => {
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
  }, [deletePost]);

  const hidePostLocally = useCallback(async (post) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      await apiClient.post(`/posts/${post.id}/hide`);
      removePostLocally(post.id);
      closePostMenu();
      Alert.alert("Tamam", "Gönderi gizlendi.");
    } catch {
      Alert.alert("Hata", "Gönderi gizlenemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  }, [closePostMenu, removePostLocally]);

  const submitReport = useCallback(async () => {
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
  }, [reportPost?.id, reportText]);

  const renderProfilePost = (post) => (
    <FeedPostCard
      key={`profile-post-${post?.id}`}
      post={ensureProfilePostUsername(post)}
      onProfilePress={() => openPostUserProfile(post)}
      onLikePress={toggleLikePost}
      onCommentsPress={() => openPostComments(post)}
      onOpenLikers={() => openPostLikers(post)}
      onSavePress={toggleSavePost}
      onMorePress={() => openPostMenu(post)}
      currentUserId={currentUserProfile?.id}
    />
  );

  const switchOwnTab = (key) => {
    setActivePostTab(key);
  };

  const quickActions = [
    { key: "games", label: "Oyunlar", icon: "game-controller", route: "/games", color: "#7C3AED" },
    // "Randevularim" (-> /appointment/list) kaldirildi: randevu akisi mobilde
    // kapali, _layout o ekrani ana sayfaya yonlendiriyordu (olu buton).
    { key: "mood", label: "Ruh Hali", icon: "flower", route: "/profile/mood-history", color: PRIMARY },
    { key: "saved", label: "Kaydedilenler", icon: "bookmark-outline", route: "/profile/saved-posts", color: "#2F855A" },
    { key: "friends", label: "Yakın", icon: "heart-outline", route: "/profile/close-friends", color: "#F97316" },
  ];

  const uploadCoverImage = useCallback(async (asset) => {
    if (!asset?.uri || coverUploadBusy) return;
    setCoverUploadBusy(true);
    setLocalCoverPreviewUri(asset.uri);
    try {
      let optimizedImage;
      try {
        optimizedImage = await optimizeImageForUpload(asset, "cover");
        if (optimizedImage?.uri) {
          setLocalCoverPreviewUri(optimizedImage.uri);
        }
      } catch {
        optimizedImage = {
          uri: asset.uri,
          name: asset.fileName || asset.name || `cover-${Date.now()}.jpg`,
          type: asset.mimeType || asset.type || "image/jpeg",
        };
      }
      const formData = new FormData();
      formData.append("cover_image", optimizedImage);

      const { data } = await postWithMediaFallback({
        path: "/profile",
        form: formData,
        jsonFallback: async () => ({
          cover_image_base64: await fileToBase64DataUri(
            optimizedImage.uri,
            optimizedImage.name,
            optimizedImage.type,
          ),
        }),
      });

      await queryClient.invalidateQueries({ queryKey: queryKeys.profile() });
      onProfilePatch?.({
        cover_image: data?.cover_image || profile?.cover_image || null,
        cover_profile: data?.cover_profile || profile?.cover_profile || null,
        background_image: data?.background_image || profile?.background_image || null,
        cover_url: data?.cover_url || profile?.cover_url || null,
        cover_image_version: Date.now(),
        updated_at: data?.updated_at || new Date().toISOString(),
      });
    } catch {
      setLocalCoverPreviewUri("");
      Alert.alert("Hata", "Arka plan resmi güncellenemedi.");
    } finally {
      setCoverUploadBusy(false);
    }
  }, [
    coverUploadBusy,
    onProfilePatch,
    profile?.background_image,
    profile?.cover_image,
    profile?.cover_profile,
    profile?.cover_url,
  ]);

  const pickCoverImage = useCallback(async () => {
    if (!isOwnProfile || coverUploadBusy) return;

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission?.granted) {
        Alert.alert("İzin Gerekli", "Arka plan resmi seçmek için galeri izni vermelisin.");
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
        ]
      );
    } catch {
      Alert.alert("Hata", "Galeri açılamadı.");
    }
  }, [coverUploadBusy, isOwnProfile, uploadCoverImage]);

  return (
    <View style={styles.ownContainer}>
      <View style={styles.profileHeaderShell}>
        <AppHeader
          contentStyle={styles.profileHeaderCompact}
          leftSlotStyle={styles.profileHeaderCompact}
          rightSlotStyle={styles.profileHeaderCompact}
          title={`@${headerUsername}`}
          subtitle={isOwnProfile ? "Profilin" : "Duyona Profili"}
          showBack={!isOwnProfile}
          onBackPress={() => router.back()}
          centerTitle={false}
          leftSlotWidth={isOwnProfile ? 0 : undefined}
          rightContent={
            <View style={styles.profileHeaderActions}>
              {isOwnProfile ? (
                <>
                  <AppHeader.IconButton
                    icon="create-outline"
                    onPress={() => router.push("/profile/edit")}
                    style={styles.profileHeaderIconButton}
                    chromeless
                  />
                  <AppHeader.IconButton
                    icon="settings-outline"
                    size={18}
                    onPress={() => router.push("/profile/menu")}
                    style={[styles.profileHeaderIconButton, styles.profileHeaderSettingsButton]}
                    chromeless
                  />
                </>
              ) : (
                <>
                  <AppHeader.IconButton
                    icon={isCloseFriend ? "star" : "star-outline"}
                    color={isCloseFriend ? CLOSE_FRIEND_ACTIVE : "#5E6472"}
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
                </>
              )}
            </View>
          }
        />
      </View>

      <ScrollView
        style={styles.ownScroll}
        contentContainerStyle={styles.ownContent}
        refreshControl={
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={onRefresh}
            tintColor={PRIMARY}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.profileHeroBand, !hasCustomCoverImage && styles.profileHeroBandEmpty]}>
          {hasCustomCoverImage ? (
            <Image source={{ uri: displayedCoverImageUrl }} style={styles.profileHeroImage} resizeMode="cover" />
          ) : null}
          {hasCustomCoverImage ? (
            <View style={[styles.profileHeroOverlay, styles.profileHeroOverlaySoft]} />
          ) : (
            <ProfileCoverFallback />
          )}
          {isOwnProfile ? (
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
          ) : null}
        </View>

        <View style={styles.profileMainCard}>
          <View style={styles.profileTopRow}>
            <TouchableOpacity
              style={[styles.profileAvatarShell, hasProfileStory && styles.profileAvatarShellStory]}
              activeOpacity={0.86}
              onPress={handleProfileAvatarPress}
              onLongPress={() => setProfileImageOpen(true)}
              delayLongPress={180}
            >
              {profileImageUrl ? (
                <Image
                  source={{ uri: profileImageUrl }}
                  style={styles.profileAvatarImage}
                />
              ) : (
                <View style={[styles.profileAvatarImage, styles.profileAvatarFallback]}>
                  <Text style={styles.profileAvatarFallbackText}>
                    {getAvatarInitials(profile?.full_name || profile?.name || "Kullanıcı")}
                  </Text>
                </View>
              )}
              {isOwnProfile ? (
                <TouchableOpacity
                  style={styles.profileAvatarEditBadge}
                  activeOpacity={0.88}
                  onPress={() => router.push("/profile/edit")}
                >
                  <Ionicons name="pencil-outline" size={14} color="#FFFFFF" />
                </TouchableOpacity>
              ) : null}
            </TouchableOpacity>

            {isOwnProfile ? (
              <TouchableOpacity
                style={styles.profileEditButton}
                onPress={() => router.push("/profile/edit")}
                activeOpacity={0.88}
              >
                <Text style={styles.profileEditButtonText}>Profili Düzenle</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.profileIdentityBlock}>
            <View style={styles.profileNameRow}>
              <Text style={styles.profileDisplayName}>{profile?.full_name || profile?.name || "Kullanıcı"}</Text>
            </View>

            <View style={styles.profileMetaRow}>
              <Text style={styles.profileHandle}>@{headerUsername}</Text>
            </View>

            <Text style={styles.profileBioText}>
              {profile?.bio || "Kendini keşfetme yolculuğunda küçük adımlar, büyük değişimler getirir."}
            </Text>
          </View>

          <View style={styles.profileStatsCard}>
            <StatCard label="Gönderi" value={stats.posts} />
            <View style={styles.profileStatsDivider} />
            <StatCard label="Takipçi" value={stats.followers} onPress={() => openRelationsModal("followers")} />
            <View style={styles.profileStatsDivider} />
            <StatCard label="Takip" value={stats.following} onPress={() => openRelationsModal("following")} />
          </View>
        </View>

        {!isOwnProfile ? (
          isBlocked ? (
            <View style={styles.actionsRow}>
              <View style={styles.blockedBanner}>
                <Text style={styles.blockedBannerText}>Engellendi</Text>
              </View>
            </View>
          ) : (
            <View style={styles.actionsRow}>
              <AppButton
                title={followButtonText}
                variant={isFollowing || isFollowRequested ? "outline" : "soft"}
                size="sm"
                loading={followBusy}
                style={styles.actionButton}
                onPress={handleToggleFollow}
              />
              <AppButton
                title="Mesaj Gönder"
                variant="outline"
                size="sm"
                style={styles.actionButton}
                onPress={() =>
                  router.push({
                    pathname: "/messages/chat",
                    params: {
                      conversationId: "",
                      targetUserId: String(profile?.id || ""),
                      targetName: String(profile?.full_name || profile?.name || ""),
                      targetAvatar: String(profile?.profile_image || profile?.avatar_url || ""),
                      myUserId: "",
                      targetOnline: profile?.is_online || profile?.isOnline ? "1" : "0",
                    },
                  })
                }
              />
            </View>
          )
        ) : null}

        {isViewedPsychologist && !isBlocked ? (
          <View style={styles.sessionCtaWrap}>
            <TouchableOpacity
              style={styles.sessionCtaBtn}
              activeOpacity={0.9}
              onPress={handleGetSession}
            >
              <Image
                source={DUYONA_LOGO}
                resizeMode="contain"
                style={styles.sessionCtaLogo}
              />
              <Text style={styles.sessionCtaText}>Bu Psikologdan Seans Al</Text>
            </TouchableOpacity>
            <Text style={styles.sessionCtaHint}>
              Randevu, test ve ödev takibi duyona.com üzerinden
            </Text>
          </View>
        ) : null}

        {isOwnProfile ? (
          <View style={styles.profileQuickSection}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.profileQuickRow}
            >
              {quickActions.map((item) => (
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
                  <Text style={styles.profileQuickItemText}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.profileFilterShell}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.profileFilterWrap}
          >
            {[
              { key: "all", label: "Tümü" },
              { key: "thoughts", label: "Düşünceler" },
              { key: "books", label: "Kitap Notları" },
              { key: "audio", label: "Sesler" },
            ].map((tabItem) => {
              const active = activePostTab === tabItem.key;
              return (
                <TouchableOpacity
                  key={tabItem.key}
                  style={[styles.profileFilterButton, active && styles.profileFilterButtonActive]}
                  onPress={() => switchOwnTab(tabItem.key)}
                  activeOpacity={0.88}
                >
                  <Text style={[styles.profileFilterText, active && styles.profileFilterTextActive]}>
                    {tabItem.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {!isOwnProfile && postsLocked ? (
          <View style={styles.privateProfileWrap}>
            <View style={styles.lockedCard}>
              <Ionicons name="lock-closed" size={24} color={PRIMARY} />
              <Text style={styles.lockedTitle}>Gizli Profil</Text>
              <Text style={styles.lockedDesc}>
                {postsLockedMessage || "Bu hesabın içeriklerini görmek için takip isteğinizin kabul edilmesi gerekiyor."}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.profilePostList}>
            {filteredPosts.length === 0 ? (
              renderEmptyPostsCard(activePostTab === "all" ? "posts" : activePostTab === "thoughts" ? "thoughts" : "posts")
            ) : (
              filteredPosts.map(renderProfilePost)
            )}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={profileImageOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileImageOpen(false)}
      >
        <View style={styles.profileImageModalOverlay}>
          <TouchableOpacity
            style={styles.profileImageModalClose}
            activeOpacity={0.86}
            onPress={() => setProfileImageOpen(false)}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => setProfileImageOpen(false)}
            style={styles.profileImageModalStage}
          >
            {profileImageUrl ? (
              <Image source={{ uri: profileImageUrl }} style={styles.profileImageModalImage} resizeMode="cover" />
            ) : (
              <View style={styles.profileImageModalFallback}>
                <Text style={styles.profileImageModalFallbackText}>
                  {getAvatarInitials(profile?.full_name || profile?.name || "Kullanıcı")}
                </Text>
              </View>
            )}
            {!isOwnProfile && !isBlocked ? (
              <AppButton
                title={followButtonText}
                variant={isFollowing || isFollowRequested ? "outline" : "soft"}
                size="sm"
                loading={followBusy}
                style={styles.profileImageModalFollowButton}
                onPress={handleToggleFollow}
              />
            ) : null}
          </TouchableOpacity>
        </View>
      </Modal>

      <StoryViewerModal
        visible={profileStoryOpen}
        onRequestClose={closeProfileStory}
        insets={insets}
        progressItems={profileStoryItems}
        currentIndex={profileStoryIndex}
        progress={profileStoryProgress}
        currentItem={currentProfileStoryItem}
        currentMediaUrl={currentProfileStoryMediaUrl}
        overlayTexts={currentProfileStoryOverlayTexts}
        visibleCaption={currentProfileStoryVisibleCaption}
        profileImageUri={profileImageUrl}
        profileLabel={profile?.full_name || profile?.name || "Kullanıcı"}
        timeText={currentProfileStoryTimeText || `@${headerUsername}`}
        isCloseFriends={currentProfileStoryIsCloseFriends}
        menuOpen={profileStoryMenuOpen}
        menuBusy={profileStoryMenuBusy}
        onOpenMenu={openProfileStoryMenu}
        onCloseMenu={closeProfileStoryMenu}
        onDelete={deleteCurrentProfileStory}
        onReport={reportCurrentProfileStory}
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
        onOpenInsights={(tab) => {
          if (tab === "highlight") {
            Alert.alert("Yakında", "Öne çıkar özelliği yakında eklenecek.");
            return;
          }
          openProfileStoryInsights(tab);
        }}
        onToggleLike={toggleProfileStoryLike}
        likesCount={currentProfileStoryLikesCount}
        commentsCount={currentProfileStoryCommentsCount}
        insightsVisible={profileStoryInsightsOpen}
        onCloseInsights={closeProfileStoryInsights}
        insightsTab={profileStoryInsightsTab}
        onChangeInsightsTab={setProfileStoryInsightsTab}
        viewers={profileStoryViewers}
        comments={profileStoryComments}
        viewersLoading={profileStoryViewersLoading}
        commentsLoading={profileStoryCommentsLoading}
        renderViewerItem={renderProfileStoryViewerItem}
        renderCommentItem={renderProfileStoryCommentItem}
        commentAvatarUri={profileStoryCommentAvatarUrl}
        commentAvatarLabel={
          currentUserProfile?.full_name ||
          currentUserProfile?.name ||
          currentUserProfile?.username ||
          "Sen"
        }
        commentText={profileStoryCommentText}
        onChangeCommentText={setProfileStoryCommentText}
        onSendComment={sendProfileStoryComment}
      />
      <CommentsSheet
        visible={commentsOpen}
        postId={activeCommentsPost?.id}
        onClose={closePostComments}
        currentUser={currentUserProfile}
        onCommentCountChange={(delta, createdComment) =>
          handleProfilePostCommentCountChange(
            Number(createdComment?.post_id || activeCommentsPost?.id || 0),
            delta
          )
        }
        onOpenUserProfile={(profileUser) => {
          closePostComments();
          if (!profileUser?.id) return;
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
        }}
      />
      <PostLikersSheet
        visible={likesOpen}
        postId={likesPostId}
        onClose={() => {
          setLikesOpen(false);
          setLikesPostId(null);
        }}
      />

      <Modal
        transparent
        animationType="fade"
        visible={postMenuOpen}
        onRequestClose={closePostMenu}
      >
        <TouchableOpacity style={styles.postMenuOverlay} activeOpacity={1} onPress={closePostMenu}>
          <TouchableOpacity
            style={[
              styles.postMenuCard,
              { paddingBottom: Math.max(insets.bottom, 8) },
            ]}
            activeOpacity={1}
            onPress={() => {}}
          >
            {postMenuPost ? (
              <>
                <Text style={styles.postMenuTitle}>Gönderi Seçenekleri</Text>
                {isOwnProfile ? (
                  <>
                    <TouchableOpacity
                      style={styles.postMenuItem}
                      disabled={postMenuBusy}
                      onPress={() => confirmDeletePost(postMenuPost)}
                    >
                      <Text style={[styles.postMenuItemText, styles.postMenuDangerText]}>Sil</Text>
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
                        {postMenuPost?.hide_likes ? "Beğenileri Göster" : "Beğenileri Gizle"}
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
                        {postMenuPost?.comments_closed ? "Yorumları Aç" : "Yorum Yapmayı Engelle"}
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
                      onPress={() => hidePostLocally(postMenuPost)}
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
                  <Text style={styles.postMenuCancelText}>{postMenuBusy ? "İşleniyor..." : "Vazgeç"}</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </TouchableOpacity>
        </TouchableOpacity>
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
              <TouchableOpacity style={styles.reportSend} onPress={submitReport}>
                <Text style={styles.reportSendText}>Gönder</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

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
            <Text style={styles.closeFriendCelebrationTitle}>Yakın arkadaşlara eklendi</Text>
            <Text style={styles.closeFriendCelebrationText}>
              Bu profil artık sana daha yakın. Özel paylaşımlarını kaçırmayacaksın.
            </Text>
          </View>
        </View>
      </Modal>

    <Modal
      transparent
      visible={relationsOpen}
      animationType="slide"
      onRequestClose={() => {
        setRelationsOpen(false);
        setRelationsQuery("");
      }}
    >
      <View style={styles.modalOverlay}>
        <TouchableOpacity
          style={styles.modalBackdrop}
          onPress={() => {
            setRelationsOpen(false);
            setRelationsQuery("");
          }}
        />
        <View style={styles.modalSheet}>
          <View style={styles.modalHandle} />
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {relationsType === "followers" ? "Takipçiler" : "Takip Edilenler"}
            </Text>
            <TouchableOpacity onPress={() => setRelationsOpen(false)}>
              <Ionicons name="close" size={20} color="#6b7280" />
            </TouchableOpacity>
          </View>
          <SearchField
            value={relationsQuery}
            onChangeText={setRelationsQuery}
            placeholder="İsim veya kullanıcı adı ara..."
          />

          {relationsLoading ? (
            <ActivityIndicator style={{ marginTop: 16 }} color={PRIMARY} />
          ) : (
            <FlatList
              data={filteredRelations}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{ paddingBottom: 18 }}
              ListEmptyComponent={
                <EmptyState
                  icon="group"
                  title={relationsQuery ? "Sonuç bulunamadı" : "Henüz bağlantı yok"}
                  text={
                    relationsQuery
                      ? "Farklı bir isim veya kullanıcı adı deneyebilirsin."
                      : relationsType === "followers"
                        ? "Henüz takipçin yok."
                        : "Henüz kimseyi takip etmiyorsun."
                  }
                />
              }
              renderItem={({ item }) => {
                const avatar = getMediaUrl(item?.profile_image || item?.avatar_url);
                const removing = relationActionBusyId && String(relationActionBusyId) === String(item?.id);
                const relationName = item?.full_name || item?.name || item?.username || "Kullanıcı";
                return (
                  <View style={styles.relationRow}>
                    <TouchableOpacity
                      style={styles.relationUser}
                      onPress={() => {
                        setRelationsOpen(false);
                        router.push({
                          pathname: "/appointment/detail",
                          params: {
                            id: String(item?.id || ""),
                            role: String(item?.role || "user"),
                          },
                        });
                      }}
                    >
                      {avatar ? (
                        <Image source={{ uri: avatar }} style={styles.relationAvatar} />
                      ) : (
                        <View style={styles.relationAvatarFallback}>
                          <Text style={styles.relationAvatarFallbackText}>
                            {getAvatarInitials(relationName, "?")}
                          </Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.relationName}>{relationName}</Text>
                        <Text style={styles.relationUsername}>@{item?.username || "kullanici"}</Text>
                      </View>
                    </TouchableOpacity>
                    {isOwnProfile ? (
                      <TouchableOpacity
                        style={styles.relationRemoveBtn}
                        onPress={() => removeRelation(item?.id)}
                        disabled={!!removing}
                      >
                        <Text style={styles.relationRemoveText}>
                          {removing
                            ? "..."
                            : relationsType === "followers"
                              ? "Takipçiden Çıkar"
                              : "Takibi Bırak"}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
    <ProfileActionMenu
      visible={actionMenuOpen}
      onClose={() => setActionMenuOpen(false)}
      onReport={reportProfile}
      onBlock={blockProfile}
      blockLabel={isBlocked ? "Engeli Kaldır" : "Engelle"}
    />
    </View>
  );
}

function StatCard({ label, value, onPress }) {
  const Wrapper = onPress ? TouchableOpacity : View;
  const wrapperProps = onPress ? { onPress } : {};
  return (
    <Wrapper style={styles.profileStatItem} {...wrapperProps}>
      <Text style={styles.profileStatValue}>{value}</Text>
      <Text style={styles.profileStatLabel}>{label}</Text>
    </Wrapper>
  );
}

const styles = StyleSheet.create({
  ownContainer: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  ownScroll: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  ownContent: {
    paddingBottom: 116,
    backgroundColor: "#FFFFFF",
  },
  profileHeaderShell: {
    paddingTop: 0,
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
    alignItems: "center",
    justifyContent: "space-between",
  },
  profileAvatarShell: {
    marginTop: -44,
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#EEF1F4",
  },
  profileAvatarShellStory: {
    borderColor: PRIMARY,
    borderWidth: 3,
  },
  profileAvatarImage: {
    width: 102,
    height: 102,
    borderRadius: 51,
    backgroundColor: "#F2F4F7",
  },
  profileAvatarFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F2E6E1",
  },
  profileAvatarFallbackText: {
    fontSize: 28,
    fontWeight: "900",
    color: PRIMARY,
    letterSpacing: -0.5,
  },
  profileAvatarEditBadge: {
    position: "absolute",
    right: -2,
    bottom: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: PRIMARY,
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
  profileNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  profileDisplayName: {
    flexShrink: 1,
    fontSize: 21,
    lineHeight: 28,
    fontWeight: "900",
    color: "#202531",
  },
  profileVerifiedBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  profileMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 8,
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
    color: PRIMARY,
  },
  profileBioText: {
    marginTop: 14,
    fontSize: 14,
    lineHeight: 23,
    color: "#5F6777",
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
  profileFilterShell: {
    marginTop: 18,
    marginHorizontal: 16,
    marginBottom: 2,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: "#F7F8FA",
  },
  profileFilterWrap: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 4,
    paddingVertical: 0,
  },
  profileFilterButton: {
    minWidth: 102,
    minHeight: 42,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    backgroundColor: "transparent",
  },
  profileFilterButtonActive: {
    backgroundColor: "#000000",
  },
  profileFilterText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#81889A",
  },
  profileFilterTextActive: {
    color: "#FFFFFF",
  },
  ownHeader: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 5,
  },
  ownHeaderTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1F2937",
  },
  ownHeaderButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(17,24,39,0.05)",
  },
  heroBackdrop: {
    height: 190,
    marginTop: -12,
    backgroundColor: "#101514",
    overflow: "hidden",
  },
  heroGlowPrimary: {
    position: "absolute",
    top: 28,
    left: -24,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "rgba(31,53,45,0.42)",
  },
  heroGlowSecondary: {
    position: "absolute",
    right: -48,
    top: 18,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "rgba(94,59,38,0.22)",
  },
  profileCardShell: {
    marginTop: -44,
    marginHorizontal: 0,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    backgroundColor: "#FCFBFA",
    paddingBottom: 10,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  closeFriendButton: {
    backgroundColor: "#DCFCE7",
  },
  closeFriendButtonActive: {
    backgroundColor: "#166534",
  },
  ownAvatarSection: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 0,
    paddingBottom: 14,
  },
  ownAvatarWrap: {
    marginTop: -72,
    width: 118,
    height: 118,
    borderRadius: 59,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  ownAvatar: {
    width: 118,
    height: 118,
    borderRadius: 59,
    backgroundColor: "#F3F4F6",
    borderWidth: 5,
    borderColor: "#FFFFFF",
  },
  ownEditBadge: {
    position: "absolute",
    right: 4,
    bottom: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  ownProfileName: {
    fontSize: 22,
    fontWeight: "900",
    color: "#0F172A",
    textAlign: "center",
  },
  ownProfileUsername: {
    fontSize: 14,
    fontWeight: "700",
    color: "#98A2B3",
    marginTop: 4,
  },
  ownProfileBio: {
    marginTop: 18,
    marginHorizontal: 28,
    fontSize: 14,
    lineHeight: 23,
    color: "#475569",
    textAlign: "center",
  },
  unifiedStatsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginHorizontal: 24,
    marginTop: 8,
    marginBottom: 0,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "#EEF1F4",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  quickActionRow: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    marginTop: 22,
    marginBottom: 10,
  },
  quickActionCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    minHeight: 128,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#EEF1F4",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
    paddingHorizontal: 10,
  },
  quickActionIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  quickActionLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "800",
    color: "#334155",
    textAlign: "center",
  },
  statsDivider: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: "#E9EDF2",
  },
  ownTabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: `${PRIMARY}1A`,
    marginTop: 18,
    marginHorizontal: 20,
    position: "relative",
  },
  ownTabItem: {
    flex: 1,
    alignItems: "center",
    paddingBottom: 12,
    position: "relative",
  },
  ownTabText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#94A3B8",
  },
  ownTabTextActive: {
    color: PRIMARY,
  },
  ownTabLine: {
    position: "absolute",
    bottom: 0,
    height: 2,
    borderRadius: 99,
    backgroundColor: PRIMARY,
  },
  thoughtList: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 14,
  },
  thoughtCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: `${PRIMARY}0D`,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  thoughtCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  thoughtCardType: {
    fontSize: 10,
    fontWeight: "700",
    color: PRIMARY,
    letterSpacing: 1,
    marginBottom: 2,
  },
  thoughtCardDate: {
    fontSize: 11,
    color: "#94A3B8",
  },
  thoughtBody: {
    fontSize: 14,
    lineHeight: 22,
    color: "#475569",
  },
  thoughtCardTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1E293B",
    marginBottom: 8,
    lineHeight: 24,
  },
  thoughtCardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  thoughtCardActions: {
    flexDirection: "row",
    gap: 16,
  },
  thoughtActionItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  thoughtActionText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#94A3B8",
  },
  thoughtCategoryBadge: {
    backgroundColor: `${PRIMARY}0D`,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  thoughtCategoryText: {
    fontSize: 11,
    fontWeight: "700",
    color: `${PRIMARY}CC`,
  },
  container: {
    flex: 1,
    backgroundColor: "#F6F7F9",
  },
  mainContent: {
    paddingBottom: 116,
  },
  topBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#f1e7e3",
  },
  topLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  topUsername: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937",
  },
  topRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 18,
  },
  avatar: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 3,
    borderColor: PRIMARY,
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    flex: 1,
    marginLeft: 16,
  },
  statCard: {
    alignItems: "center",
    minWidth: 70,
  },
  statValue: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1f1f1f",
  },
  statLabel: {
    marginTop: 4,
    color: "#777",
    fontSize: 12,
  },
  bioBlock: {
    marginTop: 12,
    paddingHorizontal: 16,
  },
  name: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f1f1f",
  },
  bioLine: {
    marginTop: 6,
    color: "#444",
  },
  bioText: {
    marginTop: 6,
    color: "#444",
    fontWeight: "600",
  },
  bioMuted: {
    marginTop: 6,
    color: "#9b9b9b",
  },
  actionsRow: {
    flexDirection: "row",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 2,
    alignItems: "center",
  },
  actionButton: {
    flex: 1,
  },
  sessionCtaWrap: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 2,
  },
  sessionCtaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: PRIMARY,
    borderRadius: 16,
    paddingVertical: 13,
  },
  sessionCtaLogo: {
    width: 26,
    height: 17,
    tintColor: "#FFFFFF",
  },
  sessionCtaText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "800",
  },
  sessionCtaHint: {
    textAlign: "center",
    color: "#9AA1AC",
    fontSize: 11.5,
    marginTop: 6,
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: PRIMARY,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryText: {
    color: "#fff",
    fontWeight: "700",
  },
  altPrimaryText: {
    color: PRIMARY,
  },
  pendingText: {
    color: PRIMARY,
  },
  pendingBtn: {
    backgroundColor: "#FAEFEA",
    borderWidth: 1,
    borderColor: "#F0D5CC",
  },
  followingText: {
    color: "#2E7D32",
  },
  followingBtn: {
    backgroundColor: "#EFF7F0",
    borderWidth: 1,
    borderColor: "#B8D8BF",
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: "#f1e7e3",
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryText: {
    color: PRIMARY,
    fontWeight: "700",
  },
  blockedBanner: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E5E7EB",
  },
  blockedBannerText: {
    color: "#6B7280",
    fontWeight: "800",
  },
  profileImageModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(10,14,20,0.96)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  profileImageModalClose: {
    position: "absolute",
    top: 54,
    right: 20,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 4,
  },
  profileImageModalStage: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  profileImageModalImage: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "#101418",
    borderWidth: 4,
    borderColor: "rgba(255,255,255,0.82)",
  },
  profileImageModalFallback: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "#F2E6E1",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: "rgba(255,255,255,0.82)",
  },
  profileImageModalFallbackText: {
    fontSize: 56,
    fontWeight: "900",
    color: PRIMARY,
    letterSpacing: -1,
  },
  profileImageModalFollowButton: {
    marginTop: 22,
    minWidth: 164,
    height: 46,
    borderRadius: 23,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  profileImageModalFollowButtonPending: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E8EF",
  },
  profileImageModalFollowButtonFollowing: {
    backgroundColor: "#EFF7F0",
    borderWidth: 1,
    borderColor: "#B8D8BF",
  },
  profileImageModalFollowButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  profileImageModalFollowButtonTextPending: {
    color: PRIMARY,
  },
  profileImageModalFollowButtonTextFollowing: {
    color: "#2E7D32",
  },
  profileStoryViewerRoot: {
    flex: 1,
    backgroundColor: "#000",
  },
  profileStoryViewerStage: {
    flex: 1,
    paddingHorizontal: 6,
  },
  profileStoryViewerFrame: {
    flex: 1,
    position: "relative",
    overflow: "hidden",
    borderRadius: 28,
    backgroundColor: "#0A0F18",
  },
  profileStoryTopSafe: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  profileStoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  profileStoryProgressRow: {
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
  },
  profileStoryProgressTrack: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.35)",
    overflow: "hidden",
  },
  profileStoryProgressFill: {
    width: "0%",
    height: "100%",
    backgroundColor: "#FFFFFF",
  },
  profileStoryProgressFillDone: {
    width: "100%",
  },
  profileStoryCloseButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  profileStoryMenuButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 2,
  },
  profileStoryUserRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 8,
  },
  profileStoryAvatarFrame: {
    width: 34,
    height: 34,
    borderRadius: 17,
    overflow: "hidden",
  },
  profileStoryAvatarImage: {
    width: "100%",
    height: "100%",
    borderRadius: 17,
  },
  profileStoryAvatarFallback: {
    backgroundColor: "#FFF5EF",
    borderWidth: 2,
    borderColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  profileStoryAvatarFallbackText: {
    fontSize: 11,
    fontWeight: "800",
    color: PRIMARY,
  },
  profileStoryIdentity: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  profileStoryMetaRow: {
    marginTop: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  profileStoryName: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
  profileStoryHandle: {
    marginTop: 2,
    color: "rgba(255,255,255,0.72)",
    fontSize: 12,
    fontWeight: "500",
  },
  profileStoryAudienceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  profileStoryAudienceText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  profileStoryMediaWrap: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
    borderRadius: 28,
    backgroundColor: "#000000",
  },
  profileStoryMedia: {
    width: "100%",
    height: "100%",
  },
  profileStoryMediaFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF5EF",
  },
  profileStoryTouchRow: {
    position: "absolute",
    top: 92,
    bottom: 74,
    left: 0,
    right: 0,
    flexDirection: "row",
    zIndex: 15,
  },
  profileStoryTouchZone: {
    flex: 1,
  },
  profileStoryMenuOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 28,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.22)",
    paddingHorizontal: 24,
  },
  profileStoryMenuCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    paddingVertical: 8,
  },
  profileStoryMenuItem: {
    minHeight: 52,
    paddingHorizontal: 18,
    justifyContent: "center",
  },
  profileStoryMenuItemText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  profileStoryMenuDangerText: {
    color: "#DC2626",
  },
  profileStoryMenuCancel: {
    borderTopWidth: 1,
    borderTopColor: "#EEF2F7",
    marginTop: 4,
  },
  profileStoryMenuCancelText: {
    color: "#6B7280",
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
  profileStoryCaptionWrap: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 20,
    backgroundColor: "rgba(0,0,0,0.35)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  profileStoryCaption: {
    color: "#fff",
    fontSize: 14,
    lineHeight: 20,
  },
  profileStoryBottomBar: {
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
  profileStoryBottomChip: {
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
  profileStoryBottomChipWide: {
    flex: 1.45,
  },
  profileStoryBottomText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  profileStoryInsightsOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 40,
    justifyContent: "flex-end",
  },
  profileStoryInsightsBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.32)",
  },
  profileStoryInsightsSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 18,
    height: 430,
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  profileStoryInsightsDragArea: {
    paddingTop: 2,
    paddingBottom: 4,
  },
  profileStoryInsightsHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#e5e7eb",
    alignSelf: "center",
    marginBottom: 8,
  },
  profileStoryInsightsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 8,
  },
  profileStoryInsightsTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937",
  },
  profileStoryInsightsCountText: {
    fontSize: 13,
    color: "#6B7280",
    paddingBottom: 8,
  },
  profileStoryInsightsListView: {
    flex: 1,
  },
  profileStoryInsightsList: {
    paddingTop: 8,
    paddingBottom: 24,
  },
  profileStoryInsightTabs: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#F3F4F6",
    borderRadius: 999,
    padding: 4,
    marginBottom: 10,
  },
  profileStoryInsightTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  profileStoryInsightTabActive: {
    backgroundColor: "#20242C",
  },
  profileStoryInsightTabText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#6B7280",
    letterSpacing: -0.2,
  },
  profileStoryInsightTabTextActive: {
    color: "#FFFFFF",
  },
  profileStoryInsightsEmpty: {
    textAlign: "center",
    color: "#6B7280",
    paddingTop: 28,
    fontSize: 14,
    fontWeight: "600",
  },
  profileStoryViewerListItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  profileStoryViewerListAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#f1e7e3",
  },
  profileStoryViewerListAvatarFallback: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F3C3AE",
    backgroundColor: "#FFF4EE",
  },
  profileStoryViewerAvatarWrap: {
    width: 42,
    height: 42,
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  profileStoryViewerLikedBadge: {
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
  profileStoryViewerListAvatarText: {
    fontSize: 12,
    color: PRIMARY,
    fontWeight: "800",
  },
  profileStoryViewerListCopy: {
    flex: 1,
    minWidth: 0,
  },
  profileStoryViewerListName: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "700",
  },
  profileStoryViewerListMeta: {
    marginTop: 2,
    color: "#6B7280",
    fontSize: 12,
  },
  profileStoryCommentItem: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 8,
  },
  profileStoryCommentAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#f1e7e3",
  },
  profileStoryCommentAvatarFallback: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F3C3AE",
    backgroundColor: "#FFF4EE",
  },
  profileStoryCommentAvatarText: {
    fontSize: 10,
    color: PRIMARY,
    fontWeight: "800",
  },
  profileStoryCommentContent: {
    flex: 1,
  },
  profileStoryCommentName: {
    fontWeight: "700",
    color: "#1f2937",
    marginBottom: 2,
  },
  profileStoryCommentBody: {
    color: "#374151",
    lineHeight: 18,
  },
  profileStoryComposerWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#EEF0F3",
    backgroundColor: "#FFFFFF",
  },
  profileStoryCommentInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  profileStoryCommentInputAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#f1e7e3",
    alignItems: "center",
    justifyContent: "center",
  },
  profileStoryCommentInputAvatarText: {
    fontSize: 10,
    color: PRIMARY,
    fontWeight: "800",
  },
  profileStoryCommentInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#ead9d3",
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#111827",
    backgroundColor: "#fff",
  },
  profileStoryCommentSend: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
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
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#f1e7e3",
    alignItems: "center",
    justifyContent: "center",
  },
  storyRow: {
    marginTop: 16,
    paddingHorizontal: 16,
  },
  storyItem: {
    alignItems: "center",
    marginRight: 14,
  },
  storyCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  storyImg: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  storyLabel: {
    marginTop: 6,
    fontSize: 12,
    color: "#444",
  },
  gridTabs: {
    marginTop: 16,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "#f1e7e3",
    borderBottomWidth: 1,
    borderBottomColor: "#f1e7e3",
    flexDirection: "row",
    justifyContent: "center",
    gap: 18,
  },
  gridTabBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  gridTabBtnActive: {
    backgroundColor: "#F8ECE8",
  },
  gridTabText: {
    fontSize: 13,
    color: "#9ca3af",
    fontWeight: "600",
  },
  gridTabTextActive: {
    color: PRIMARY,
  },
  profilePostList: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 160,
    backgroundColor: "#FFFFFF",
  },
  privateProfileWrap: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  postGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  postTile: {
    width: "33.33%",
    aspectRatio: 1,
    backgroundColor: "#e9e1dd",
    borderWidth: 1,
    borderColor: "#fff",
  },
  postTileImage: {
    width: "100%",
    height: "100%",
  },
  postTileFallback: {
    flex: 1,
    padding: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#e9e1dd",
  },
  postTileFallbackText: {
    color: "#6b7280",
    fontSize: 11,
    textAlign: "center",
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
  lockedCard: {
    width: "100%",
    marginTop: 12,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#EAD7D1",
    borderRadius: 14,
  },
  lockedTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: "700",
    color: "#1F2937",
  },
  lockedDesc: {
    marginTop: 6,
    color: "#6B7280",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  modalSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    minHeight: "55%",
    maxHeight: "85%",
  },
  modalHandle: {
    width: 44,
    height: 4,
    borderRadius: 4,
    backgroundColor: "#E5E7EB",
    alignSelf: "center",
    marginBottom: 10,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937",
  },
  modalEmpty: {
    textAlign: "center",
    marginTop: 28,
    color: "#9CA3AF",
  },
  relationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
    gap: 8,
  },
  relationUser: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  relationAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#f1e7e3",
  },
  relationAvatarFallback: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: "#F3C3AE",
    backgroundColor: "#FFF4EE",
    alignItems: "center",
    justifyContent: "center",
  },
  relationAvatarFallbackText: {
    color: PRIMARY,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  relationName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  relationUsername: {
    marginTop: 2,
    fontSize: 12,
    color: "#6b7280",
  },
  relationRemoveBtn: {
    backgroundColor: "#F8ECE8",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  relationRemoveText: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "700",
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
    backgroundColor: PRIMARY,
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
