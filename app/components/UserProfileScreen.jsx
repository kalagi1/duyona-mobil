import ProfileStoryAvatar from "../../modules/stories/navigation/ProfileStoryAvatar";
import ProfileStoryControls from "../../modules/stories/navigation/ProfileStoryControls";
import { CLOSE_FRIENDS } from "../src/theme/closeFriends";
import ProfileShortcuts from "./ProfileShortcuts";
import { EMPTY_DESCRIPTION, EMPTY_LAYOUT, EMPTY_TITLE } from "../src/theme/emptyState";
import ProfileBio from "./ProfileBio";
import MenuBottomSheet from "./MenuBottomSheet";
import ProfilePhotoViewer from "./ProfilePhotoViewer";
import { openReportPage } from "../src/lib/reportNavigation";
import ProfilePostTabs from "./ProfilePostTabs";
import { filterProfilePosts } from "../src/lib/profilePostTabs";
import ProfileCoverActions from "./ProfileCoverActions";
import { showProfilePhotoOptions } from "../src/lib/profilePhotoOptions";
import CoverCropModal from "./CoverCropModal";
import PremiumBadge from "./PremiumBadge";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Image, Linking, Platform, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "./AppModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppButton from "./AppButton";
import CommentsSheet from "./comments/CommentsSheet";
import FeedPostCard from "./FeedPostCard";
import PostLikersSheet from "./PostLikersSheet";
import ProfileActionMenu from "./ProfileActionMenu";
import { EmptyState, SearchField } from "../profile/_settingsShared";
import { useProfileQuery, useUserBlocksQuery } from "../src/hooks/useAppQueries";
import { API_CONFIG } from "../src/config/api";
import { getAvatarInitials } from "../src/lib/avatar";
import { filterBlockedPosts, isUserBlockedByList, mergeBlockedUserIntoList, removeBlockedUserFromList } from "../src/lib/blockedUsers";
import ProfileCoverFallback from "./ProfileCoverFallback";
import apiClient from "../src/lib/apiClient";
import { fileToBase64DataUri, postWithMediaFallback } from "../src/lib/mediaUpload";
import { optimizeImageForUpload } from "../src/lib/optimizeImageUpload";
import { queryClient } from "../src/lib/queryClient";
import { addCloseFriend, fetchCloseFriends, removeCloseFriend } from "../src/services/closeFriends";
import { saveArchivedPost } from "../src/services/archivedPosts";
import { queryKeys } from "../src/services/queryOptions";
const PRIMARY = "#A34A38";
const DUYONA_LOGO = require("../../assets/images/duyona-logo.png");
const CLOSE_FRIEND_ACTIVE = CLOSE_FRIENDS.primary;
const EMPTY_LIST = [];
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
  viewedAsPsychologist = false
}) {
  const insets = useSafeAreaInsets();
  const [profileHeaderHeight, setProfileHeaderHeight] = useState(0);
  const [tabsPinned, setTabsPinned] = useState(false);
  const coverHeight = 138 + insets.top;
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
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [blockOverride, setBlockOverride] = useState(null);
  const [isCloseFriend, setIsCloseFriend] = useState(false);
  const [closeFriendBusy, setCloseFriendBusy] = useState(false);
  const [previewPhotoUri, setPreviewPhotoUri] = useState(null);
  const [closeFriendCelebrationOpen, setCloseFriendCelebrationOpen] = useState(false);
  const [coverUploadBusy, setCoverUploadBusy] = useState(false);
  const [coverCropAsset, setCoverCropAsset] = useState(null);
  const [coverFrameWidth, setCoverFrameWidth] = useState(390);
  const [localCoverPreviewUri, setLocalCoverPreviewUri] = useState("");
  const {
    data: currentUserProfile
  } = useProfileQuery();
  const {
    data: blockedUsersQueryData
  } = useUserBlocksQuery({
    enabled: !isOwnProfile && Boolean(profile?.id)
  });
  const blockedUsers = blockedUsersQueryData ?? EMPTY_LIST;
  useEffect(() => {
    setFollowState(profile?.follow_status || (isOwnProfile ? "self" : "none"));
  }, [profile?.follow_status, isOwnProfile]);
  useEffect(() => {
    setProfilePosts(Array.isArray(posts) ? posts.map(normalizeFeedPost) : []);
  }, [posts]);
  const derivedIsBlocked = useMemo(() => {
    if (isOwnProfile || !profile?.id) return false;
    return isUserBlockedByList(profile?.id, blockedUsers);
  }, [blockedUsers, isOwnProfile, profile?.id]);
  useEffect(() => {
    setBlockOverride(null);
  }, [derivedIsBlocked, isOwnProfile, profile?.id]);
  const isBlocked = blockOverride ?? derivedIsBlocked;
  useEffect(() => {
    setProfilePosts(prev => filterBlockedPosts(prev, blockedUsers));
  }, [blockedUsers]);
  useEffect(() => {
    let active = true;
    const loadCloseFriendState = async () => {
      if (isOwnProfile || !profile?.id) {
        if (active) setIsCloseFriend(false);
        return;
      }
      const items = await fetchCloseFriends();
      const exists = items.some(item => String(item?.id) === String(profile?.id));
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
    const normalized = String(baseName).trim().toLowerCase().replace(/\s+/g, "").replace(/[^a-z0-9_.-]/g, "");
    if (normalized) return normalized;
    return profile?.id ? `user${profile.id}` : "kullanici";
  }, [profile]);
  const ensureProfilePostUsername = useCallback(post => {
    if (!post) return post;
    const existingUsername = post?.user?.username || post?.user?.user_name || post?.user?.userName || post?.username || post?.user_name || post?.userName || "";
    if (String(existingUsername).trim()) return post;
    return {
      ...post,
      username: headerUsername,
      user: {
        ...(post?.user || {}),
        username: headerUsername
      }
    };
  }, [headerUsername]);
  const stats = useMemo(() => {
    const data = profile?.stats || {};
    return {
      posts: Number(data.posts || profilePosts.length || 0),
      followers: Number(data.followers || 0),
      following: Number(data.following || 0)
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
  const isViewedPsychologist = Platform.OS !== "ios" && !isOwnProfile && (viewedAsPsychologist || ["psychologist", "psikolog"].includes(String(profile?.role || "").toLowerCase()) || profile?.is_psychologist === true || profile?.is_psychologist_approved === true || Boolean(profile?.psychologist_settings));
  const handleGetSession = () => {
    Alert.alert("Seans Al", "www.duyona.com'da kendi bilgilerinle giriş yaparak bu psikologdan seans alabilirsin.\n\nAyrıca ödev takibi, testler ve kendine en uygun psikolog için teklif oluşturma da web üzerinden yürür.", [{
      text: "Vazgeç",
      style: "cancel"
    }, {
      text: "Devam Et",
      onPress: () => Linking.openURL("https://www.duyona.com").catch(() => {})
    }], {
      icon: "logo"
    });
  };
  const handleToggleFollow = async () => {
    if (isOwnProfile || !profile?.id || followBusy) return;
    setFollowBusy(true);
    try {
      const {
        data
      } = await apiClient.post(`/users/${profile.id}/follow`);
      const nextState = data?.follow_status || "none";
      setFollowState(nextState);
      onProfilePatch?.({
        follow_status: nextState,
        can_view_posts: data?.can_view_posts,
        is_private_account: data?.is_private_account,
        stats: data?.stats || {}
      });
    } catch {
      // ignore
    } finally {
      setFollowBusy(false);
    }
  };
  const getMediaUrl = raw => {
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    const cleaned = raw.replace(/^\/+/, "");
    const baseFront = API_CONFIG.FRONT_URL || (API_CONFIG.BASE_URL ? API_CONFIG.BASE_URL.replace(/\/api\/?$/, "/") : "");
    if (cleaned.startsWith("storage/")) return `${baseFront}${cleaned}`;
    return `${baseFront}storage/${cleaned}`;
  };
  const coverImageRawUrl = getMediaUrl(profile?.cover_image || profile?.cover_profile || profile?.background_image || profile?.cover_url || null);
  const coverImageUrl = coverImageRawUrl ? `${coverImageRawUrl}${coverImageRawUrl.includes("?") ? "&" : "?"}v=${encodeURIComponent(profile?.cover_image_version || profile?.cover_version || profile?.updated_at || "cover")}` : null;
  const displayedCoverImageUrl = localCoverPreviewUri || coverImageUrl || null;
  const hasCustomCoverImage = Boolean(displayedCoverImageUrl);
  useEffect(() => {
    if (coverImageUrl) {
      setLocalCoverPreviewUri("");
    }
  }, [coverImageUrl]);
  const openRelationsModal = async type => {
    const profileId = profile?.id;
    if (!profileId) return;
    setRelationsType(type);
    setRelationsQuery("");
    setRelationsOpen(true);
    setRelationsLoading(true);
    try {
      const {
        data
      } = await apiClient.get(`/users/${profileId}/${type}`);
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
    return relations.filter(item => {
      const haystacks = [item?.full_name, item?.name, item?.username].filter(Boolean).map(value => String(value).toLowerCase());
      return haystacks.some(value => value.includes(query));
    });
  }, [relations, relationsQuery]);
  const removeRelation = async targetUserId => {
    const profileId = profile?.id;
    if (!isOwnProfile || !profileId || !targetUserId || relationActionBusyId) return;
    setRelationActionBusyId(targetUserId);
    try {
      if (relationsType === "followers") {
        await apiClient.delete(`/users/${profileId}/followers/${targetUserId}`);
      } else {
        await apiClient.delete(`/users/${profileId}/following/${targetUserId}`);
      }
      setRelations(prev => prev.filter(x => String(x.id) !== String(targetUserId)));
      onProfilePatch?.({
        stats: {
          followers: relationsType === "followers" ? Math.max(0, Number(stats.followers) - 1) : Number(stats.followers),
          following: relationsType === "following" ? Math.max(0, Number(stats.following) - 1) : Number(stats.following)
        }
      });
    } catch {
      // ignore
    } finally {
      setRelationActionBusyId(null);
    }
  };
  const filteredPosts = useMemo(() => isBlocked ? [] : filterProfilePosts(profilePosts, activePostTab), [profilePosts, activePostTab, isBlocked]);
  const openPostUserProfile = post => {
    const postUserId = post?.user?.id || post?.user_id;
    if (!postUserId) return;
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(postUserId),
        role: String(post?.user?.role || "user"),
        name: String(post?.user?.name || ""),
        profile_image: String(post?.user?.profile_image || ""),
        avatar_url: String(post?.user?.avatar_url || "")
      }
    });
  };
  const renderEmptyPostsCard = type => <View style={styles.emptyPostsCard}>
      <EmptyState icon={type === "thoughts" ? "auto-awesome" : "perm-media"} title={type === "thoughts" ? "Henüz düşünce paylaşmamış" : "Henüz gönderi paylaşmamış"} text={type === "thoughts" ? "Bu profilde şu an görüntülenecek bir düşünce paylaşımı bulunmuyor." : "Bu profilde şu an görüntülenecek bir gönderi paylaşımı bulunmuyor."} containerStyle={styles.emptyPostsState} iconWrapStyle={styles.emptyPostsStateIcon} titleStyle={styles.emptyPostsStateTitle} textStyle={styles.emptyPostsStateText} />
    </View>;
  const toggleLikePost = async postId => {
    if (!postId) return;
    try {
      const {
        data
      } = await apiClient.post(`/posts/${postId}/like`);
      setProfilePosts(prev => prev.map(item => item.id === postId ? {
        ...item,
        liked_by_me: data?.liked,
        likes_count: data?.likes_count
      } : item));
    } catch {
      // ignore
    }
  };
  const toggleSavePost = async postId => {
    if (!postId) return;
    try {
      const {
        data
      } = await apiClient.post(`/posts/${postId}/save`);
      setProfilePosts(prev => prev.map(item => item.id === postId ? {
        ...item,
        saved_by_me: !!data?.saved
      } : item));
    } catch {
      // ignore
    }
  };
  const openPostComments = useCallback(post => {
    if (!post?.id) return;
    setActiveCommentsPost(post);
    setCommentsOpen(true);
  }, []);
  const closePostComments = useCallback(() => {
    setCommentsOpen(false);
    setActiveCommentsPost(null);
  }, []);
  const openPostLikers = useCallback(post => {
    if (!post?.id) return;
    setLikesPostId(String(post.id));
    setLikesOpen(true);
  }, []);
  const handleProfilePostCommentCountChange = useCallback((postId, delta = 1) => {
    if (!postId || !delta) return;
    setProfilePosts(prev => prev.map(item => Number(item?.id || 0) === Number(postId) ? {
      ...item,
      comments_count: Math.max(0, Number(item?.comments_count || 0) + delta)
    } : item));
    setActiveCommentsPost(prev => prev && Number(prev?.id || 0) === Number(postId) ? {
      ...prev,
      comments_count: Math.max(0, Number(prev?.comments_count || 0) + delta)
    } : prev);
  }, []);
  const blockProfile = async () => {
    if (!profile?.id) return false;
    try {
      if (isBlocked) {
        await apiClient.delete(`/users/${profile.id}/block`);
        queryClient.setQueryData(queryKeys.userBlocks(), previous => removeBlockedUserFromList(previous, profile.id));
        Alert.alert("Kaldırıldı", "Kullanıcının engeli kaldırıldı.");
        setBlockOverride(false);
      } else {
        await apiClient.post(`/users/${profile.id}/block`);
        queryClient.setQueryData(queryKeys.userBlocks(), previous => mergeBlockedUserIntoList(previous, {
          id: profile.id,
          blocked_user_id: profile.id,
          user_id: profile.id,
          name: profile?.name || "",
          username: profile?.username || "",
          profile_image: profile?.profile_image || profile?.avatar_url || ""
        }));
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
    const ok = isCloseFriend ? await removeCloseFriend(profile.id) : await addCloseFriend(profile.id);
    if (ok) {
      setIsCloseFriend(prev => !prev);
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
  const removePostLocally = useCallback(postId => {
    if (!postId) return;
    setProfilePosts(prev => prev.filter(item => Number(item?.id) !== Number(postId)));
    if (Number(activeCommentsPost?.id || 0) === Number(postId)) {
      setCommentsOpen(false);
      setActiveCommentsPost(null);
    }
  }, [activeCommentsPost?.id]);
  const updateProfilePostLocally = useCallback((postId, patch) => {
    if (!postId) return;
    setProfilePosts(prev => prev.map(item => Number(item?.id) === Number(postId) ? {
      ...item,
      ...(typeof patch === "function" ? patch(item) : patch)
    } : item));
  }, []);
  const closePostMenu = useCallback(() => {
    if (postMenuBusy) return;
    setPostMenuOpen(false);
    setPostMenuPost(null);
  }, [postMenuBusy]);
  const openPostMenu = useCallback(post => {
    if (!post) return;
    setPostMenuPost(post);
    setPostMenuOpen(true);
  }, []);
  const openReportForPost = useCallback(post => {
    setPostMenuOpen(false);
    setPostMenuPost(null);
    openReportPage("post", post?.id);
  }, []);
  const updatePostSettings = useCallback(async (post, payload) => {
    if (!post?.id) return;
    setPostMenuBusy(true);
    try {
      const {
        data
      } = await apiClient.patch(`/posts/${post.id}/settings`, payload);
      updateProfilePostLocally(post.id, {
        hide_likes: !!data?.hide_likes,
        comments_closed: !!data?.comments_closed
      });
      closePostMenu();
    } catch {
      Alert.alert("Hata", "Gönderi ayarı güncellenemedi.");
    } finally {
      setPostMenuBusy(false);
    }
  }, [closePostMenu, updateProfilePostLocally]);
  const archivePost = useCallback(async post => {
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
  const deletePost = useCallback(async post => {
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
  const confirmDeletePost = useCallback(post => {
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
  }, [deletePost]);
  const hidePostLocally = useCallback(async post => {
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
  const renderProfilePost = post => <FeedPostCard onMediaCommentCountChange={handleProfilePostCommentCountChange} mediaPosts={isBlocked ? [] : profilePosts} key={`profile-post-${post?.id}`} post={ensureProfilePostUsername(post)} onProfilePress={() => openPostUserProfile(post)} onLikePress={toggleLikePost} onCommentsPress={() => openPostComments(post)} onOpenLikers={() => openPostLikers(post)} onSavePress={toggleSavePost} onMorePress={openPostMenu} currentUserId={currentUserProfile?.id} />;
  const switchOwnTab = key => {
    setActivePostTab(key);
  };
  const uploadCoverImage = useCallback(async asset => {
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
          type: asset.mimeType || asset.type || "image/jpeg"
        };
      }
      const formData = new FormData();
      formData.append("cover_image", optimizedImage);
      const {
        data
      } = await postWithMediaFallback({
        path: "/profile",
        form: formData,
        jsonFallback: async () => ({
          cover_image_base64: await fileToBase64DataUri(optimizedImage.uri, optimizedImage.name, optimizedImage.type)
        })
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.profile()
      });
      onProfilePatch?.({
        cover_image: data?.cover_image || profile?.cover_image || null,
        cover_profile: data?.cover_profile || profile?.cover_profile || null,
        background_image: data?.background_image || profile?.background_image || null,
        cover_url: data?.cover_url || profile?.cover_url || null,
        cover_image_version: Date.now(),
        updated_at: data?.updated_at || new Date().toISOString()
      });
    } catch {
      setLocalCoverPreviewUri("");
      Alert.alert("Hata", "Arka plan resmi güncellenemedi.");
    } finally {
      setCoverUploadBusy(false);
    }
  }, [coverUploadBusy, onProfilePatch, profile?.background_image, profile?.cover_image, profile?.cover_profile, profile?.cover_url]);
  const pickCoverImage = useCallback(() => {
    if (!isOwnProfile || coverUploadBusy) return;
    showProfilePhotoOptions({
      title: "Kapak fotoğrafı",
      crop: false,
      onSelect: setCoverCropAsset,
      onRemove: async () => {
        setCoverUploadBusy(true);
        try {
          const {
            data
          } = await apiClient.post("/profile", {
            remove_cover_image: true
          });
          setLocalCoverPreviewUri("");
          setCoverCropAsset(null);
          onProfilePatch?.({
            cover_image: null,
            cover_profile: null,
            background_image: null,
            cover_url: null,
            updated_at: data?.updated_at
          });
          queryClient.setQueryData(queryKeys.profile(), prev => ({
            ...prev,
            ...data,
            cover_image: null
          }));
          await queryClient.invalidateQueries({
            queryKey: queryKeys.profile()
          });
        } finally {
          setCoverUploadBusy(false);
        }
      }
    });
  }, [coverUploadBusy, isOwnProfile, onProfilePatch]);
  return <View style={styles.ownContainer}>
      <ScrollView style={styles.ownScroll} stickyHeaderIndices={[1]} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} scrollEventThrottle={16} onScroll={event => setTabsPinned(event.nativeEvent.contentOffset.y >= profileHeaderHeight - insets.top)} contentContainerStyle={styles.ownContent} refreshControl={<RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />} showsVerticalScrollIndicator={false}>
        <View onLayout={event => setProfileHeaderHeight(event.nativeEvent.layout.height)}>
        {coverCropAsset && <CoverCropModal asset={coverCropAsset} aspectRatio={coverFrameWidth / coverHeight} onClose={() => setCoverCropAsset(null)} onConfirm={uploadCoverImage} />}
          <View onLayout={event => setCoverFrameWidth(event.nativeEvent.layout.width)} style={[styles.profileHeroBand, {
          height: coverHeight,
          minHeight: coverHeight,
          maxHeight: coverHeight
        }]}>
          {hasCustomCoverImage ? <Image source={{
            uri: displayedCoverImageUrl
          }} style={styles.profileHeroImage} resizeMode="cover" /> : null}
          {hasCustomCoverImage ? <View style={[styles.profileHeroOverlay, styles.profileHeroOverlaySoft]} /> : <ProfileCoverFallback />}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Kapak fotoğrafını büyüt" disabled={!hasCustomCoverImage} onPress={() => setPreviewPhotoUri(displayedCoverImageUrl)} style={StyleSheet.absoluteFill} activeOpacity={0.95} />
          <ProfileCoverActions top={insets.top} isOwnProfile={isOwnProfile} isCloseFriend={isCloseFriend} onCloseFriend={toggleCloseFriend} onMore={() => setActionMenuOpen(true)} />
        </View>

        <View style={styles.profileMainCard}>
          <View style={styles.profileTopRow}>
            <ProfileStoryAvatar userId={Number(profile?.id)} style={[styles.profileAvatarShell]} onPress={() => profileImageUrl && setPreviewPhotoUri(profileImageUrl)}>
              {profileImageUrl ? <Image source={{
                uri: profileImageUrl
              }} style={styles.profileAvatarImage} /> : <View style={[styles.profileAvatarImage, styles.profileAvatarFallback]}>
                  <Text style={styles.profileAvatarFallbackText}>
                    {getAvatarInitials(profile?.full_name || profile?.name || "Kullanıcı")}
                  </Text>
                </View>}

            </ProfileStoryAvatar>

            {isOwnProfile ? <TouchableOpacity style={styles.profileEditButton} hitSlop={8} onPress={() => router.push("/profile/edit")} activeOpacity={0.88}>
                <Text style={styles.profileEditButtonText}>Profili Düzenle</Text>
              </TouchableOpacity> : null}
          </View>

          <View style={styles.profileIdentityBlock}>
            <View style={styles.profileNameRow}>
              <Text style={styles.profileDisplayName}>{profile?.full_name || profile?.name || "Kullanıcı"}</Text>
              <PremiumBadge user={profile} variant="profile" />
            </View>

            <View style={styles.profileMetaRow}>
              <Text style={styles.profileHandle}>@{headerUsername}</Text>
            </View>

            {!isOwnProfile && !isBlocked && <ProfileStoryControls userId={Number(profile?.id)} />}
            <ProfileBio text={profile?.bio || "Kendini keşfetme yolculuğunda küçük adımlar, büyük değişimler getirir."} />
          </View>

          <View style={styles.profileStatsCard}>
            <StatCard label="Gönderi" value={stats.posts} />
            <StatCard label="Takipçi" value={stats.followers} onPress={() => openRelationsModal("followers")} />
            <StatCard label="Takip" value={stats.following} onPress={() => openRelationsModal("following")} />
          </View>
        </View>

        {!isOwnProfile ? isBlocked ? <View style={styles.actionsRow}>
              <View style={styles.blockedBanner}>
                <Text style={styles.blockedBannerText}>Engellendi</Text>
              </View>
            </View> : <View style={styles.actionsRow}>
              <AppButton title={followButtonText} variant={isFollowing || isFollowRequested ? "outline" : "soft"} size="sm" loading={followBusy} style={styles.actionButton} onPress={handleToggleFollow} />
              <AppButton title="Mesaj Gönder" variant="outline" size="sm" style={styles.actionButton} onPress={() => router.push({
            pathname: "/messages/chat",
            params: {
              conversationId: "",
              targetUserId: String(profile?.id || ""),
              targetName: String(profile?.full_name || profile?.name || ""),
              targetAvatar: String(profile?.profile_image || profile?.avatar_url || ""),
              myUserId: "",
              targetOnline: profile?.is_online || profile?.isOnline ? "1" : "0"
            }
          })} />
            </View> : null}

        {isViewedPsychologist && !isBlocked ? <View style={styles.sessionCtaWrap}>
            <TouchableOpacity style={styles.sessionCtaBtn} activeOpacity={0.9} onPress={handleGetSession}>
              <Image source={DUYONA_LOGO} resizeMode="contain" style={styles.sessionCtaLogo} />
              <Text style={styles.sessionCtaText}>Bu Psikologdan Seans Al</Text>
            </TouchableOpacity>
            <Text style={styles.sessionCtaHint}>
              Randevu, test ve ödev takibi duyona.com üzerinden
            </Text>
          </View> : null}

        {isOwnProfile ? <ProfileShortcuts /> : null}

        </View>
        <View style={[styles.stickyFilterHeader, {
        paddingTop: tabsPinned ? insets.top : 0
      }]}>
          <ProfilePostTabs activeTab={activePostTab} onChange={switchOwnTab} />
        </View>
        {!isOwnProfile && postsLocked ? <View style={styles.privateProfileWrap}>
            <View style={styles.lockedCard}>
              <Ionicons name="lock-closed" size={24} color={PRIMARY} />
              <Text style={styles.lockedTitle}>Gizli Profil</Text>
              <Text style={styles.lockedDesc}>
                {postsLockedMessage || "Bu hesabın içeriklerini görmek için takip isteğinizin kabul edilmesi gerekiyor."}
              </Text>
            </View>
          </View> : <View style={styles.profilePostList}>
            {filteredPosts.length === 0 ? renderEmptyPostsCard(activePostTab === "all" ? "posts" : activePostTab === "thoughts" ? "thoughts" : "posts") : filteredPosts.map(renderProfilePost)}
          </View>}
      </ScrollView>

      <ProfilePhotoViewer uri={previewPhotoUri} onClose={() => setPreviewPhotoUri(null)} />

      <CommentsSheet visible={commentsOpen} postId={activeCommentsPost?.id} onClose={closePostComments} currentUser={currentUserProfile} onCommentCountChange={(delta, createdComment) => handleProfilePostCommentCountChange(Number(createdComment?.post_id || activeCommentsPost?.id || 0), delta)} onOpenUserProfile={profileUser => {
      closePostComments();
      if (!profileUser?.id) return;
      router.push({
        pathname: "/appointment/detail",
        params: {
          id: String(profileUser.id),
          role: String(profileUser.role || "user"),
          name: String(profileUser.name || ""),
          profile_image: String(profileUser.profile_image || profileUser.avatar || ""),
          avatar_url: String(profileUser.avatar_url || profileUser.avatar || "")
        }
      });
    }} />
      <PostLikersSheet visible={likesOpen} postId={likesPostId} onClose={() => {
      setLikesOpen(false);
      setLikesPostId(null);
    }} />

      <MenuBottomSheet visible={postMenuOpen} onClose={closePostMenu}>
            {postMenuPost ? <>
                <Text style={styles.postMenuTitle}>Gönderi Seçenekleri</Text>
                {isOwnProfile ? <>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => confirmDeletePost(postMenuPost)}>
                      <Text style={[styles.postMenuItemText, styles.postMenuDangerText]}>Sil</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => archivePost(postMenuPost)}>
                      <Text style={styles.postMenuItemText}>Arşive Al</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => updatePostSettings(postMenuPost, {
            hide_likes: !postMenuPost?.hide_likes
          })}>
                      <Text style={styles.postMenuItemText}>
                        {postMenuPost?.hide_likes ? "Beğenileri Göster" : "Beğenileri Gizle"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => updatePostSettings(postMenuPost, {
            comments_closed: !postMenuPost?.comments_closed
          })}>
                      <Text style={styles.postMenuItemText}>
                        {postMenuPost?.comments_closed ? "Yorumları Aç" : "Yorum Yapmayı Engelle"}
                      </Text>
                    </TouchableOpacity>
                  </> : <>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => openReportForPost(postMenuPost)}>
                      <Text style={styles.postMenuItemText}>Bildir</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.postMenuItem} disabled={postMenuBusy} onPress={() => hidePostLocally(postMenuPost)}>
                      <Text style={styles.postMenuItemText}>Gizle</Text>
                    </TouchableOpacity>
                  </>}
                <TouchableOpacity style={[styles.postMenuItem, styles.postMenuCancel]} disabled={postMenuBusy} onPress={closePostMenu}>
                  <Text style={styles.postMenuCancelText}>{postMenuBusy ? "İşleniyor..." : "Vazgeç"}</Text>
                </TouchableOpacity>
              </> : null}
          </MenuBottomSheet>

      <Modal visible={closeFriendCelebrationOpen} transparent animationType="slide" onRequestClose={() => setCloseFriendCelebrationOpen(false)}>
        <View style={styles.closeFriendCelebrationOverlay}>
          <View style={styles.closeFriendCelebrationCard}>
          <View accessible={false} style={{
            alignSelf: "center",
            width: 36,
            height: 4,
            borderRadius: 2,
            backgroundColor: "#DADDE3",
            marginBottom: 16
          }} />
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

    <Modal transparent visible={relationsOpen} animationType="slide" onRequestClose={() => {
      setRelationsOpen(false);
      setRelationsQuery("");
    }}>
      <View style={styles.modalOverlay}>
        <TouchableOpacity style={styles.modalBackdrop} onPress={() => {
          setRelationsOpen(false);
          setRelationsQuery("");
        }} />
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
          <SearchField value={relationsQuery} onChangeText={setRelationsQuery} placeholder="İsim veya kullanıcı adı ara..." />

          {relationsLoading ? <ActivityIndicator style={{
            marginTop: 16
          }} color={PRIMARY} /> : <FlatList data={filteredRelations} keyExtractor={item => String(item.id)} contentContainerStyle={{
            paddingBottom: 18
          }} ListEmptyComponent={<EmptyState icon="group" title={relationsQuery ? "Sonuç bulunamadı" : "Henüz bağlantı yok"} text={relationsQuery ? "Farklı bir isim veya kullanıcı adı deneyebilirsin." : relationsType === "followers" ? "Henüz takipçin yok." : "Henüz kimseyi takip etmiyorsun."} />} renderItem={({
            item
          }) => {
            const avatar = getMediaUrl(item?.profile_image || item?.avatar_url);
            const removing = relationActionBusyId && String(relationActionBusyId) === String(item?.id);
            const relationName = item?.full_name || item?.name || item?.username || "Kullanıcı";
            return <View style={styles.relationRow}>
                    <TouchableOpacity style={styles.relationUser} onPress={() => {
                setRelationsOpen(false);
                router.push({
                  pathname: "/appointment/detail",
                  params: {
                    id: String(item?.id || ""),
                    role: String(item?.role || "user")
                  }
                });
              }}>
                      {avatar ? <Image source={{
                  uri: avatar
                }} style={styles.relationAvatar} /> : <View style={styles.relationAvatarFallback}>
                          <Text style={styles.relationAvatarFallbackText}>
                            {getAvatarInitials(relationName, "?")}
                          </Text>
                        </View>}
                      <View style={{
                  flex: 1
                }}>
                        <Text style={styles.relationName}>{relationName}</Text>
                        <Text style={styles.relationUsername}>@{item?.username || "kullanici"}</Text>
                      </View>
                    </TouchableOpacity>
                    {isOwnProfile ? <TouchableOpacity style={styles.relationRemoveBtn} onPress={() => removeRelation(item?.id)} disabled={!!removing}>
                        <Text style={styles.relationRemoveText}>
                          {removing ? "..." : relationsType === "followers" ? "Takipçiden Çıkar" : "Takibi Bırak"}
                        </Text>
                      </TouchableOpacity> : null}
                  </View>;
          }} />}
        </View>
      </View>
    </Modal>
    <ProfileActionMenu visible={actionMenuOpen} onClose={() => setActionMenuOpen(false)} reportUserId={profile?.id} onBlock={blockProfile} blockLabel={isBlocked ? "Engeli Kaldır" : "Engelle"} />
    </View>;
}
function StatCard({
  label,
  value,
  onPress
}) {
  const Wrapper = onPress ? TouchableOpacity : View;
  const wrapperProps = onPress ? {
    onPress
  } : {};
  return <Wrapper style={styles.profileStatItem} {...wrapperProps}>
      <Text style={styles.profileStatValue}>{value}</Text>
      <Text style={styles.profileStatLabel}>{label}</Text>
    </Wrapper>;
}
const styles = StyleSheet.create({
  ownContainer: {
    flex: 1,
    backgroundColor: "#FFFFFF"
  },
  ownScroll: {
    flex: 1,
    backgroundColor: "#FFFFFF"
  },
  ownContent: {
    paddingBottom: 116,
    backgroundColor: "#FFFFFF"
  },
  profileHeaderShell: {
    paddingTop: 0,
    paddingBottom: 0,
    backgroundColor: "#FFFFFF"
  },
  profileHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  profileHeaderIdentity: {
    flexDirection: "row",
    alignItems: "center"
  },
  profileHeaderPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderColor: "#D8DDE7"
  },
  profileHeaderCompact: {
    minHeight: 44
  },
  profileHeaderIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18
  },
  profileHeaderSettingsButton: {
    width: 32,
    height: 32,
    borderRadius: 16
  },
  profileBackButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E4E6EC",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  profileHeaderLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  profileHeaderCopy: {
    flex: 1
  },
  profileHeaderTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#121826"
  },
  profileHeaderSubtitle: {
    marginTop: 2,
    fontSize: 11,
    color: "#98A0AE"
  },
  profileMainCard: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 18,
    paddingTop: 0,
    paddingBottom: 8
  },
  profileHeroBand: {
    flexShrink: 0,
    overflow: "hidden",
    position: "relative",
    backgroundColor: "#EADFD7"
  },
  profileHeroImage: {
    ...StyleSheet.absoluteFill
  },
  profileHeroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(15,23,42,0.18)"
  },
  profileHeroOverlaySoft: {
    backgroundColor: "rgba(15,23,42,0.08)"
  },
  profileHeroGradientLeft: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: "45%",
    backgroundColor: "#B89AE9"
  },
  profileHeroGradientRight: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: "72%",
    backgroundColor: "#E8AC59"
  },
  profileHeroPattern: {
    position: "absolute",
    inset: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "flex-start",
    paddingHorizontal: 8,
    paddingTop: 8
  },
  profileHeroPatternDot: {
    width: "8.33%",
    height: 16,
    alignItems: "center",
    justifyContent: "center"
  },
  profileHeroPatternDotInner: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.42)"
  },
  profileHeroEditButton: {
    position: "absolute",
    bottom: 12,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(15,23,42,0.42)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5
  },
  profileTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  profileAvatarShell: {
    marginTop: -34,
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#EEF1F4"
  },
  profileAvatarImage: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: "#F2F4F7"
  },
  profileAvatarFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F2E6E1"
  },
  profileAvatarFallbackText: {
    fontSize: 28,
    fontWeight: "900",
    color: PRIMARY,
    letterSpacing: -0.5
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
    borderColor: "#FFFFFF"
  },
  profileEditButton: {
    minHeight: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#D5D9E0",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  profileEditButtonText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
    letterSpacing: -0.15,
    color: "#343A46"
  },
  profileIdentityBlock: {
    marginTop: 8
  },
  profileNameRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8
  },
  profileDisplayName: {
    flexShrink: 1,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "800",
    color: "#202531"
  },
  profileVerifiedBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center"
  },
  profileMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 3,
    flexWrap: "wrap"
  },
  profileHandle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#7A8190"
  },
  profileMemberChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#FFF0E8"
  },
  profileMemberChipText: {
    fontSize: 12,
    fontWeight: "800",
    color: PRIMARY
  },
  profileBioText: {
    marginTop: 7,
    fontSize: 13,
    lineHeight: 19,
    color: "#5F6777"
  },
  profileStatsCard: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "flex-start",
    columnGap: 16,
    rowGap: 6,
    marginTop: 10
  },
  profileStatItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4
  },
  profileStatValue: {
    fontSize: 13,
    fontWeight: "800",
    color: "#202531"
  },
  profileStatLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#596070"
  },
  profileStatsDivider: {
    width: 1,
    backgroundColor: "#E9EDF2"
  },
  profileQuickSection: {
    marginTop: 8,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#EEF1F4",
    backgroundColor: "#FFFFFF"
  },
  profileQuickRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 20,
    paddingHorizontal: 18
  },
  profileQuickItem: {
    width: 94,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 2
  },
  profileQuickItemText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#202531",
    textAlign: "center"
  },
  moodQuickIcon: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center"
  },
  moodQuickGlow: {
    position: "absolute",
    width: 22,
    height: 22,
    borderRadius: 11
  },
  moodQuickAura: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative"
  },
  moodQuickFace: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center"
  },
  moodQuickEyesRow: {
    flexDirection: "row",
    gap: 2.5,
    marginTop: 1,
    marginBottom: 2
  },
  moodQuickEye: {
    width: 2.4,
    height: 2.4,
    borderRadius: 999
  },
  moodQuickSmile: {
    width: 5.5,
    height: 3.2,
    borderBottomWidth: 1.3,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopWidth: 0,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5
  },
  moodQuickSpark: {
    position: "absolute",
    width: 3,
    height: 3,
    borderRadius: 999
  },
  moodQuickSparkTop: {
    top: 1,
    right: 1
  },
  moodQuickSparkBottom: {
    left: 1,
    bottom: 2
  },
  stickyFilterHeader: {
    backgroundColor: "#FFFFFF",
    paddingTop: 0,
    paddingBottom: 0,
    zIndex: 10
  },
  profileFilterShell: {
    marginTop: 0,
    marginHorizontal: 16,
    marginBottom: 2,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: "#F7F8FA"
  },
  profileFilterWrap: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 4,
    paddingVertical: 0
  },
  profileFilterButton: {
    minWidth: 102,
    minHeight: 42,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    backgroundColor: "transparent"
  },
  profileFilterButtonActive: {
    backgroundColor: "#000000"
  },
  profileFilterText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#81889A"
  },
  profileFilterTextActive: {
    color: "#FFFFFF"
  },
  ownHeader: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 5
  },
  ownHeaderTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1F2937"
  },
  ownHeaderButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(17,24,39,0.05)"
  },
  heroBackdrop: {
    height: 190,
    marginTop: -12,
    backgroundColor: "#101514",
    overflow: "hidden"
  },
  heroGlowPrimary: {
    position: "absolute",
    top: 28,
    left: -24,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "rgba(31,53,45,0.42)"
  },
  heroGlowSecondary: {
    position: "absolute",
    right: -48,
    top: 18,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "rgba(94,59,38,0.22)"
  },
  profileCardShell: {
    marginTop: -44,
    marginHorizontal: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: "#FCFBFA",
    paddingBottom: 10,
    shadowColor: "#0F172A",
    shadowOffset: {
      width: 0,
      height: -2
    },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  closeFriendButton: {
    backgroundColor: CLOSE_FRIENDS.soft
  },
  closeFriendButtonActive: {
    backgroundColor: CLOSE_FRIENDS.dark
  },
  ownAvatarSection: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 0,
    paddingBottom: 14
  },
  ownAvatarWrap: {
    marginTop: -72,
    width: 118,
    height: 118,
    borderRadius: 59,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14
  },
  ownAvatar: {
    width: 118,
    height: 118,
    borderRadius: 59,
    backgroundColor: "#F3F4F6",
    borderWidth: 5,
    borderColor: "#FFFFFF"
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
    borderColor: "#fff"
  },
  ownProfileName: {
    fontSize: 22,
    fontWeight: "900",
    color: "#0F172A",
    textAlign: "center"
  },
  ownProfileUsername: {
    fontSize: 14,
    fontWeight: "700",
    color: "#98A2B3",
    marginTop: 4
  },
  ownProfileBio: {
    marginTop: 18,
    marginHorizontal: 28,
    fontSize: 14,
    lineHeight: 23,
    color: "#475569",
    textAlign: "center"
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
    shadowOffset: {
      width: 0,
      height: 8
    },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4
  },
  quickActionRow: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    marginTop: 22,
    marginBottom: 10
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
    shadowOffset: {
      width: 0,
      height: 8
    },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
    paddingHorizontal: 10
  },
  quickActionIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14
  },
  quickActionLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "800",
    color: "#334155",
    textAlign: "center"
  },
  statsDivider: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: "#E9EDF2"
  },
  ownTabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: `${PRIMARY}1A`,
    marginTop: 18,
    marginHorizontal: 20,
    position: "relative"
  },
  ownTabItem: {
    flex: 1,
    alignItems: "center",
    paddingBottom: 12,
    position: "relative"
  },
  ownTabText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#94A3B8"
  },
  ownTabTextActive: {
    color: PRIMARY
  },
  ownTabLine: {
    position: "absolute",
    bottom: 0,
    height: 2,
    borderRadius: 99,
    backgroundColor: PRIMARY
  },
  thoughtList: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 14
  },
  thoughtCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: `${PRIMARY}0D`,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2
    },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2
  },
  thoughtCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10
  },
  thoughtCardType: {
    fontSize: 10,
    fontWeight: "700",
    color: PRIMARY,
    letterSpacing: 1,
    marginBottom: 2
  },
  thoughtCardDate: {
    fontSize: 11,
    color: "#94A3B8"
  },
  thoughtBody: {
    fontSize: 14,
    lineHeight: 22,
    color: "#475569"
  },
  thoughtCardTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1E293B",
    marginBottom: 8,
    lineHeight: 24
  },
  thoughtCardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9"
  },
  thoughtCardActions: {
    flexDirection: "row",
    gap: 16
  },
  thoughtActionItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  thoughtActionText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#94A3B8"
  },
  thoughtCategoryBadge: {
    backgroundColor: `${PRIMARY}0D`,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999
  },
  thoughtCategoryText: {
    fontSize: 11,
    fontWeight: "700",
    color: `${PRIMARY}CC`
  },
  container: {
    flex: 1,
    backgroundColor: "#F6F7F9"
  },
  mainContent: {
    paddingBottom: 116
  },
  topBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#f1e7e3"
  },
  topLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  topUsername: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937"
  },
  topRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 18
  },
  avatar: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 3,
    borderColor: PRIMARY
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    flex: 1,
    marginLeft: 16
  },
  statCard: {
    alignItems: "center",
    minWidth: 70
  },
  statValue: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1f1f1f"
  },
  statLabel: {
    marginTop: 4,
    color: "#777",
    fontSize: 12
  },
  bioBlock: {
    marginTop: 12,
    paddingHorizontal: 16
  },
  name: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f1f1f"
  },
  bioLine: {
    marginTop: 6,
    color: "#444"
  },
  bioText: {
    marginTop: 6,
    color: "#444",
    fontWeight: "600"
  },
  bioMuted: {
    marginTop: 6,
    color: "#9b9b9b"
  },
  actionsRow: {
    flexDirection: "row",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 2,
    alignItems: "center"
  },
  actionButton: {
    flex: 1
  },
  sessionCtaWrap: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 2
  },
  sessionCtaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: PRIMARY,
    borderRadius: 16,
    paddingVertical: 13
  },
  sessionCtaLogo: {
    width: 26,
    height: 17,
    tintColor: "#FFFFFF"
  },
  sessionCtaText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "800"
  },
  sessionCtaHint: {
    textAlign: "center",
    color: "#9AA1AC",
    fontSize: 11.5,
    marginTop: 6
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: PRIMARY,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: "center"
  },
  primaryText: {
    color: "#fff",
    fontWeight: "700"
  },
  altPrimaryText: {
    color: PRIMARY
  },
  pendingText: {
    color: PRIMARY
  },
  pendingBtn: {
    backgroundColor: "#FAEFEA",
    borderWidth: 1,
    borderColor: "#F0D5CC"
  },
  followingText: {
    color: "#2E7D32"
  },
  followingBtn: {
    backgroundColor: "#EFF7F0",
    borderWidth: 1,
    borderColor: "#B8D8BF"
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: "#f1e7e3",
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: "center"
  },
  secondaryText: {
    color: PRIMARY,
    fontWeight: "700"
  },
  blockedBanner: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E5E7EB"
  },
  blockedBannerText: {
    color: "#6B7280",
    fontWeight: "800"
  },
  profileImageModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(10,14,20,0.96)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20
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
    zIndex: 4
  },
  profileImageModalStage: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center"
  },
  profileImageModalImage: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "#101418",
    borderWidth: 4,
    borderColor: "rgba(255,255,255,0.82)"
  },
  profileImageModalFallback: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "#F2E6E1",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: "rgba(255,255,255,0.82)"
  },
  profileImageModalFallbackText: {
    fontSize: 56,
    fontWeight: "900",
    color: PRIMARY,
    letterSpacing: -1
  },
  profileImageModalFollowButton: {
    marginTop: 22,
    minWidth: 164,
    height: 46,
    borderRadius: 23,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18
  },
  profileImageModalFollowButtonPending: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E8EF"
  },
  profileImageModalFollowButtonFollowing: {
    backgroundColor: "#EFF7F0",
    borderWidth: 1,
    borderColor: "#B8D8BF"
  },
  profileImageModalFollowButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800"
  },
  profileImageModalFollowButtonTextPending: {
    color: PRIMARY
  },
  profileImageModalFollowButtonTextFollowing: {
    color: "#2E7D32"
  },
  closeFriendCelebrationOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,
    padding: 0,
    paddingBottom: 0
  },
  closeFriendCelebrationCard: {
    width: "100%",
    maxWidth: 560,
    borderRadius: 0,
    backgroundColor: "#F3FFF7",
    borderWidth: 1,
    borderColor: "#B9E9C9",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
    alignItems: "center",
    shadowColor: CLOSE_FRIENDS.primary,
    shadowOpacity: 0,
    shadowRadius: 24,
    shadowOffset: {
      width: 0,
      height: 14
    },
    elevation: 0,
    maxHeight: "88%",
    alignSelf: "center",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginBottom: 0
  },
  closeFriendSparkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12
  },
  closeFriendSpark: {
    fontSize: 16,
    color: CLOSE_FRIENDS.ring[0],
    opacity: 0.92
  },
  closeFriendSparkCenter: {
    fontSize: 22,
    color: CLOSE_FRIENDS.primary
  },
  closeFriendCelebrationIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: CLOSE_FRIENDS.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16
  },
  closeFriendCelebrationTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#202531",
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: -0.3
  },
  closeFriendCelebrationText: {
    fontSize: 14,
    lineHeight: 21,
    color: "#6B7280",
    textAlign: "center"
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#f1e7e3",
    alignItems: "center",
    justifyContent: "center"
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
    gap: 18
  },
  gridTabBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10
  },
  gridTabBtnActive: {
    backgroundColor: "#F8ECE8"
  },
  gridTabText: {
    fontSize: 13,
    color: "#9ca3af",
    fontWeight: "600"
  },
  gridTabTextActive: {
    color: PRIMARY
  },
  profilePostList: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 160,
    backgroundColor: "#FFFFFF"
  },
  privateProfileWrap: {
    paddingHorizontal: 16,
    paddingBottom: 24
  },
  postGrid: {
    flexDirection: "row",
    flexWrap: "wrap"
  },
  postTile: {
    width: "33.33%",
    aspectRatio: 1,
    backgroundColor: "#e9e1dd",
    borderWidth: 1,
    borderColor: "#fff"
  },
  postTileImage: {
    width: "100%",
    height: "100%"
  },
  postTileFallback: {
    flex: 1,
    padding: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#e9e1dd"
  },
  postTileFallbackText: {
    color: "#6b7280",
    fontSize: 11,
    textAlign: "center"
  },
  emptyPostsText: {
    width: "100%",
    paddingVertical: 20,
    color: "#9b9b9b",
    textAlign: "center",
    ...EMPTY_DESCRIPTION
  },
  emptyPostsCard: {
    marginTop: 18,
    marginHorizontal: 12,
    alignSelf: "stretch",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EEF1F4",
    ...EMPTY_LAYOUT
  },
  emptyPostsState: {
    paddingHorizontal: 20,
    paddingVertical: 36,
    ...EMPTY_LAYOUT
  },
  emptyPostsStateIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#FFF3EC",
    marginBottom: 10,
    ...EMPTY_LAYOUT
  },
  emptyPostsStateTitle: {
    marginTop: 0,
    fontSize: 15,
    fontWeight: "700",
    color: "#1F2937",
    ...EMPTY_TITLE
  },
  emptyPostsStateText: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
    color: "#8A94A6",
    ...EMPTY_DESCRIPTION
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
    borderRadius: 14
  },
  lockedTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: "700",
    color: "#1F2937"
  },
  lockedDesc: {
    marginTop: 6,
    color: "#6B7280",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end"
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)"
  },
  modalSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    minHeight: "55%",
    maxHeight: "85%"
  },
  modalHandle: {
    width: 44,
    height: 4,
    borderRadius: 4,
    backgroundColor: "#E5E7EB",
    alignSelf: "center",
    marginBottom: 10
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937"
  },
  modalEmpty: {
    textAlign: "center",
    marginTop: 28,
    color: "#9CA3AF",
    ...EMPTY_DESCRIPTION
  },
  relationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
    gap: 8
  },
  relationUser: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1
  },
  relationAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#f1e7e3"
  },
  relationAvatarFallback: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: "#F3C3AE",
    backgroundColor: "#FFF4EE",
    alignItems: "center",
    justifyContent: "center"
  },
  relationAvatarFallbackText: {
    color: PRIMARY,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.2
  },
  relationName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827"
  },
  relationUsername: {
    marginTop: 2,
    fontSize: 12,
    color: "#6b7280"
  },
  relationRemoveBtn: {
    backgroundColor: "#F8ECE8",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  relationRemoveText: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "700"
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
  reportCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 0,
    padding: 18,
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
    fontSize: 18,
    fontWeight: "800",
    color: "#111827"
  },
  reportHint: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: "#6B7280"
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
    backgroundColor: "#F9FAFB"
  },
  reportActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16
  },
  reportCancel: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F3F4F6"
  },
  reportCancelText: {
    color: "#4B5563",
    fontSize: 14,
    fontWeight: "700"
  },
  reportSend: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY
  },
  reportSendText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800"
  },
  postMenuOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end"
  },
  postMenuCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18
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
    color: "#DC2626"
  },
  postMenuCancel: {
    minHeight: 48,
    justifyContent: "center",
    marginTop: 6
  },
  postMenuCancelText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#6B7280"
  }
});
