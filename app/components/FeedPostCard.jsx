import { useMediaSelection } from "../src/hooks/useMediaSelection";
import { getPostMediaEntries } from "../src/lib/postMediaFeed";
import { runPostAction } from "../src/lib/postActionLock";
import PostMediaViewer from "./feed/PostMediaViewer";
import { useFeedStyles } from "../src/theme/feedAppearance";
import { mediaUrl } from "../src/lib/feedMediaUrl";
import { resolvePostAudioTitle, resolveDisplayCaption, extractTrailingHashtagInfo, extractSpecialPostParts } from "../src/lib/feedPresentation";
import { styles as baseStyles } from "./feed/styles";
import { FEED, feedGeometry, imageAspect } from "../src/theme/feed";
import PostShell from "./feed/PostShell";
import PostActions from "./feed/PostActions";
import PostContent from "./feed/PostContent";
import PostHeader from "./feed/PostHeader";

import  { RepostBanner } from "./RepostAction";
import { createAudioPlayer } from "expo-audio";
import { onPlaybackStatus } from "../src/lib/audioCompat";
import { router, usePathname } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,


  useWindowDimensions,
  View,
} from "react-native";
import AvatarQuickActionsModal from "./AvatarQuickActionsModal";


import { formatQuotedThoughtText, resolvePostContentType } from "../src/lib/postClassification";
import { buildTextPostLayoutAppearance, parseTextPostCaption } from "../src/lib/textPostLayout";
import { parseBookMeta } from "../src/lib/bookNote";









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

export default function FeedPostCard(props) {
  return <FeedPostState key={props.post?.id ?? "empty"} {...props} />;
}

function FeedPostState({
  post: inputPost,
  onProfilePress,
  onLikePress,
  onCommentsPress,
  onOpenLikers,
  onSavePress,
  onMorePress,
  currentUserId,
  detail = false,
  audioControl,
  onLayout,
  mediaPosts,
  onLoadMoreMedia,
  mediaHasMore = false,
  onBeforeOpenMedia,
  onMediaCommentCountChange,
  initialMedia,
  initialMediaIndex = 0,
}) {
  const styles = useFeedStyles(baseStyles);
  const { width: viewportWidth } = useWindowDimensions();
  const [rowWidth, setRowWidth] = useState(Math.min(viewportWidth, FEED.maxWidth));
  const geometry = feedGeometry(Math.min(viewportWidth, rowWidth));
  const POST_MEDIA_THUMB_WIDTH = Math.min(viewportWidth / 2, geometry.content);
  const handleHashtagPress = useCallback((hashtag) => {
    const normalized = String(hashtag || "").trim().replace(/^#+/, "");
    if (!normalized) return;
    router.push({
      pathname: "/discover",
      params: { hashtag: normalized },
    });
  }, []);

  const soundRef = useRef(null);
  const requestedAspectRef = useRef({});
  const playStartPathnameRef = useRef(null);
  const activePathname = usePathname();

  const [mediaAspectByKey, setMediaAspectByKey] = useState({});
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [mediaSelection, openMedia, closeMedia] = useMediaSelection(inputPost?.id, () => {
    if (!initialMedia) return null;
    const entries = getPostMediaEntries([inputPost]);
    const item = entries[Number(initialMediaIndex)] || entries.find(entry => entry.kind === initialMedia);
    return item ? { postId: inputPost.id, path: item.path, kind: item.kind } : null;
  });
  const likePost = onLikePress ? id => runPostAction(id, "like", () => onLikePress(id)) : undefined;
  const savePost = onSavePress ? id => runPostAction(id, "save", () => onSavePress(id)) : undefined;
  const [playing, setPlaying] = useState(false);
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [seekPreviewSec, setSeekPreviewSec] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [avatarActionsOpen, setAvatarActionsOpen] = useState(false);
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
  const normalizedPost = useMemo(
    () => ({
      ...inputPost,
      caption: String(inputPost?.caption ?? inputPost?.content ?? "").trim(),
      likes_count: Number(inputPost?.likes_count ?? inputPost?.like_count ?? 0),
      comments_count: Number(
        inputPost?.comments_count ??
          inputPost?.comment_count ??
          inputPost?.commentsCount ??
          inputPost?.commentCount ??
          (Array.isArray(inputPost?.comments) ? inputPost.comments.length : undefined) ??
          (Array.isArray(inputPost?.comments?.data) ? inputPost.comments.data.length : undefined) ??
          0
      ),
      saves_count: Number(inputPost?.saves_count ?? inputPost?.save_count ?? 0),
      liked_by_me: Boolean(inputPost?.liked_by_me ?? inputPost?.liked ?? false),
      saved_by_me: Boolean(inputPost?.saved_by_me ?? inputPost?.saved ?? false),
      created_at: inputPost?.created_at || inputPost?.post_time || inputPost?.updated_at || null,
      updated_at: inputPost?.updated_at || inputPost?.created_at || inputPost?.post_time || null,
      media: Array.isArray(inputPost?.media) ? inputPost.media : Array.isArray(inputPost?.images) ? inputPost.images : [],
    }),
    [inputPost]
  );
  const post = normalizedPost;

  const mediaList = Array.isArray(normalizedPost?.media) ? normalizedPost.media : [];
  const firstMedia = mediaList[0];
  const postVideoPath = normalizedPost?.video_path || normalizedPost?.video_url;
  const postVideoUrl = postVideoPath ? mediaUrl(String(postVideoPath)) : null;
  const postAudioUrl = resolvePostAudioUrl(normalizedPost);
  const hasPostAudio = Boolean(postAudioUrl);
  const audioTitle = resolvePostAudioTitle(normalizedPost);
  const displayCaption = resolveDisplayCaption(normalizedPost, hasPostAudio, audioTitle);
  const parsedTextPostCaption = useMemo(() => parseTextPostCaption(normalizedPost?.caption), [normalizedPost?.caption]);
  const textPostLayoutAppearance = useMemo(
    () => (parsedTextPostCaption?.layout ? buildTextPostLayoutAppearance(parsedTextPostCaption.layout) : null),
    [parsedTextPostCaption]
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
  const mediaPageCount = mediaList.length;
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
    for (const item of mediaList) {
      const key = String(item?.id || item?.path || item?.url || "");
      if (!key || requestedAspectRef.current[key]) continue;
      const url = mediaUrl(item?.path || item?.url);
      if (!url) continue;
      requestedAspectRef.current[key] = true;
      Image.getSize(url, (width, height) => {
        if (!(width > 0 && height > 0)) return;
        setMediaAspectByKey(prev => ({ ...prev, [key]: height / width }));
      }, () => {});
    }
  }, [mediaList]);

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

  const openPostDetail = () => {
    router.push({ pathname: "/post/detail", params: { id: String(post.id) } });
  };

  const openPostMedia = (index, target) => {
    const item = mediaList[index];
    const path = index === "video" ? post.video_path || post.video_url : typeof item === "string" ? item : item?.path || item?.url;
    if (!path) return;
    onBeforeOpenMedia?.();
    if (soundRef.current) {
      try { soundRef.current.remove(); } catch {}
      soundRef.current = null;
      setPlaying(false);
    }
    openMedia({ postId: post.id, path, kind: index === "video" ? "video" : undefined }, target);
  };

  const updateTruncatedState = useCallback((lineCount, limit) => {
    setTruncated((prev) => {
      if (lineCount > limit) return true;
      return prev;
    });
  }, []);

  return (
    <>
    <PostShell onPress={detail ? undefined : openPostDetail} inset={geometry.inset}
      onLayout={event => { setRowWidth(event.nativeEvent.layout.width); onLayout?.(event); }}>
      <RepostBanner post={post} />
      <View style={styles.postBody}>
      <PostHeader
        onOpenDetail={detail ? undefined : openPostDetail}
        isAnonymousPost={isAnonymousPost}
        onProfilePress={onProfilePress}
        setAvatarActionsOpen={setAvatarActionsOpen}
        postUserAvatar={postUserAvatar}
        post={post}
        postDisplayName={postDisplayName}
        postUsername={postUsername}
        hasPostAudio={hasPostAudio}
        postMetaLabel={postMetaLabel}
        postRelativeTime={postRelativeTime}
        onMorePress={onMorePress}
      />
      <PostContent
        postDisplayName={postDisplayName}
        getImageAspect={item => imageAspect(item, mediaAspectByKey[String(item?.id || item?.path || item?.url || "")])}
        singleImageAspect={imageAspect(firstMedia, mediaAspectByKey[String(firstMedia?.id || firstMedia?.path || firstMedia?.url || "")])}
        audioControl={audioControl}
        isTextOnlyPost={isTextOnlyPost}
        cleanDisplayCaption={cleanDisplayCaption}
        resolvedPostType={resolvedPostType}
        handleHashtagPress={handleHashtagPress}
        postVideoUrl={postVideoUrl}
        normalizedPost={normalizedPost}
        mediaList={mediaList}
        hasSpecialBookCover={hasSpecialBookCover}
        openPostMedia={openPostMedia}
        mediaUrls={mediaUrls}
        mediaPreviewItems={mediaPreviewItems}
        post={post}
        POST_MEDIA_THUMB_WIDTH={POST_MEDIA_THUMB_WIDTH}
        setActiveMediaIndex={setActiveMediaIndex}
        mediaPageCount={mediaPageCount}
        activeMediaPageIndex={activeMediaPageIndex}
        hasPostAudio={hasPostAudio}
        togglePostSound={togglePostSound}
        playing={playing}
        audioProgress={audioProgress}
        setSeekPreviewSec={setSeekPreviewSec}
        currentElapsed={currentElapsed}
        totalDuration={totalDuration}
        seekPostSound={seekPostSound}
        soundRef={soundRef}
        displayCaption={displayCaption}
        specialPostType={specialPostType}
        textPostLayoutAppearance={textPostLayoutAppearance}
        specialPostParts={specialPostParts}
        specialBookCoverUrl={specialBookCoverUrl}
        poemTextAlign={poemTextAlign}
        expanded={expanded}
        updateTruncatedState={updateTruncatedState}
        shouldShowReadMore={shouldShowReadMore}
        setExpanded={setExpanded}
        bookMeta={bookMeta}
        truncated={truncated}
        spoilerRevealed={spoilerRevealed}
        setSpoilerRevealed={setSpoilerRevealed}
        hashtags={hashtags}
      />
      <PostActions post={post} likesHidden={likesHidden} commentsClosed={commentsClosed}
        onLikePress={likePost} onSavePress={savePost} onOpenLikers={onOpenLikers}
        onCommentsPress={() => onCommentsPress ? onCommentsPress(post) : router.push({ pathname: "/post/detail", params: { id: String(post.id), open_comments: "1" } })} />
      </View>
      <View style={[styles.postSeparator, { marginLeft: -geometry.inset, marginRight: -geometry.inset }]} />
    </PostShell>

    {mediaSelection && <PostMediaViewer
      posts={mediaPosts || [post]}
      selection={mediaSelection}
      onLike={likePost} onSave={savePost} onMore={onMorePress}
      currentUserId={currentUserId}
      onCommentCountChange={onMediaCommentCountChange}
      onClose={closeMedia}
      onLoadMore={onLoadMoreMedia}
      hasMore={mediaHasMore}
      onOpenPost={selectedPost => {
        closeMedia();
        if (!detail || String(selectedPost.id) !== String(post.id)) {
          setTimeout(() => router.push({ pathname: "/post/detail", params: { id: String(selectedPost.id) } }), 350);
        }
      }}
    />}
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

