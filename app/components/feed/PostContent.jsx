import QuotedPostCard from "../QuotedPostCard";
import { useFeedStyles } from "../../src/theme/feedAppearance";
import { Image, Text, TouchableOpacity, View, ScrollView } from "react-native";
import { Image as ExpoImage } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import HashtagText from "../HashtagText";
import ExpandablePostText from "../ExpandablePostText";
import BookNoteCard from "../BookNoteCard";
import PoemPaper from "./PoemPaper";
import PostVideo from "../PostVideo";
import { AudioSeekWave } from "./AudioSeekWave";
import { formatQuotedThoughtText } from "../../src/lib/postClassification";
import { mediaUrl } from "../../src/lib/feedMediaUrl";
import { formatAudioClock } from "../../src/lib/feedPresentation";
import { styles as baseStyles } from "./styles";
import { FEED } from "../../src/theme/feed";
export default function PostContent({
  postDisplayName,
  singleImageAspect,
  getImageAspect,
  audioControl,
  isTextOnlyPost,
  cleanDisplayCaption,
  resolvedPostType,
  handleHashtagPress,
  postVideoUrl,
  videoFrameStyle,
  normalizedPost,
  mediaList,
  hasSpecialBookCover,
  openPostMedia,
  mediaUrls,
  post,
  POST_MEDIA_THUMB_WIDTH,
  setActiveMediaIndex,
  mediaPageCount,
  activeMediaPageIndex,
  hasPostAudio,
  togglePostSound,
  playing,
  audioProgress,
  setSeekPreviewSec,
  currentElapsed,
  totalDuration,
  seekPostSound,
  soundRef,
  displayCaption,
  specialPostType,
  textPostLayoutAppearance,
  specialPostParts,
  specialBookCoverUrl,
  bookMeta,
  spoilerRevealed,
  setSpoilerRevealed,
  hashtags
}) {
  const styles = useFeedStyles(baseStyles);
  const { fontFamily, fontSize, lineHeight, fontStyle, fontWeight, letterSpacing, textAlign } = textPostLayoutAppearance?.textStyle || {};
  const textTypography = { fontFamily, fontSize, lineHeight, fontStyle, fontWeight, letterSpacing, textAlign };
  const poemAppearance = specialPostType === "poem" ? textPostLayoutAppearance : null;
  // Dizeler satir ortasinda bolunmesin diye akista siir yazisi en fazla 17.
  const poemTextStyle = poemAppearance?.textStyle && {
    ...poemAppearance.textStyle,
    fontSize: Math.min(poemAppearance.textStyle.fontSize || 17, 17),
    lineHeight: Math.min(poemAppearance.textStyle.lineHeight || 28, 28),
  };
  const poemHeadingStyle = poemTextStyle
    ? { textAlign: poemTextStyle.textAlign, color: poemTextStyle.color }
    : { textAlign: "left" };
  const poemAccent = poemTextStyle && { color: poemTextStyle.color };
  if (post?.is_quote || post?.quoted_post_id) {
    return <View>
      {post.caption?.trim() ? <HashtagText text={post.caption} style={styles.postText} hashtagStyle={styles.postHashtagInline} onHashtagPress={handleHashtagPress} /> : null}
      <QuotedPostCard post={post.quoted_post} fullWidthVideo />
    </View>;
  }
  const formattedCaption = formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType);
  return (<>
      {!isTextOnlyPost && cleanDisplayCaption ? (
        <HashtagText
          text={formattedCaption}
          style={[styles.postText, styles.postMediaTopCaption, postVideoUrl && { marginBottom: 6 }]}
          hashtagStyle={styles.postHashtagInline}
          onHashtagPress={handleHashtagPress}
        />
      ) : null}

      {postVideoUrl ? (
        <PostVideo
          style={[
            { alignSelf: "flex-start" },
            videoFrameStyle,
            !isTextOnlyPost && cleanDisplayCaption ? { marginTop: 0 } : null,
          ]}
          inlineOnly
          uri={postVideoUrl}
          width={normalizedPost?.video_width}
          height={normalizedPost?.video_height}
          durationSeconds={normalizedPost?.video_duration_seconds}
        />
      ) : null}

      {mediaList.length > 0 && !hasSpecialBookCover ? (
          <View style={styles.postMediaGrid}>
            {mediaList.length === 1 ? (
              <TouchableOpacity activeOpacity={0.95} onPress={event => { event.stopPropagation(); openPostMedia(0, event.currentTarget || event.nativeEvent?.target); }} accessibilityRole="button" accessibilityLabel="Görseli aç" style={[styles.postMediaSingleCard, { width: POST_MEDIA_THUMB_WIDTH, aspectRatio: singleImageAspect }]}>
                <ExpoImage
                  source={{ uri: mediaUrls[0] }}
                  style={styles.postMediaSingleImage}
                  contentFit="contain"
                  cachePolicy="memory-disk" recyclingKey={mediaUrls[0]} transition={120}
                />
              </TouchableOpacity>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.postMediaSliderRow}
                decelerationRate="fast"
                snapToAlignment="start"
                snapToInterval={POST_MEDIA_THUMB_WIDTH + FEED.space.xs}
                onMomentumScrollEnd={(event) => {
                  const offsetX = Number(event?.nativeEvent?.contentOffset?.x || 0);
                  const maxOffset = Math.max(0, event.nativeEvent.contentSize.width - event.nativeEvent.layoutMeasurement.width);
                  const nextIndex = maxOffset > 0 && offsetX >= maxOffset - 2 ? mediaPageCount - 1 : Math.round(offsetX / (POST_MEDIA_THUMB_WIDTH + FEED.space.xs));
                  setActiveMediaIndex(nextIndex);
                }}
              >
                {mediaList.map((item, index) => {
                  const url = mediaUrl(typeof item === "string" ? item : item?.path || item?.url);
                  return (
                    <TouchableOpacity
                      key={String(item?.id || `${post?.id}-media-${index}`)}
                      accessibilityRole="button" accessibilityLabel={`Görsel ${index + 1}`} style={[styles.postMediaSliderCard, { width: POST_MEDIA_THUMB_WIDTH, aspectRatio: getImageAspect(item) }]}
                      activeOpacity={0.95}
                      onPress={event => { event.stopPropagation(); openPostMedia(index, event.currentTarget || event.nativeEvent?.target); }}
                    >
                      <ExpoImage source={{ uri: url }} style={styles.postMediaGridImage} contentFit="contain" cachePolicy="memory-disk" recyclingKey={url} transition={120} />
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
            {mediaList.length >= 2 ? (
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
              accessibilityRole="button" accessibilityLabel={(audioControl?.playing ?? playing) ? "Sesi duraklat" : "Sesi oynat"}
              onPress={audioControl?.onToggle || togglePostSound}
              activeOpacity={0.92}
            >
              <Ionicons
                name={(audioControl?.playing ?? playing) ? "pause" : "play"}
                size={24}
                color="#fff"
                style={{ marginLeft: playing ? 0 : 2 }}
              />
            </TouchableOpacity>
            <AudioSeekWave
              playing={playing}
              progress={audioControl?.progress ?? audioProgress}
              onSeekStart={audioControl?.onSeekStart || (() => setSeekPreviewSec(currentElapsed))}
              onSeekPreview={audioControl?.onSeekPreview || ((ratio) => {
                setSeekPreviewSec(Math.round(totalDuration * ratio));
              })}
              onSeekCommit={audioControl?.onSeek || seekPostSound}
              onSeekEnd={audioControl?.onSeekEnd || (() => {
                if (!soundRef.current) {
                  setSeekPreviewSec(null);
                }
              })}
            />
            <Text style={styles.postAudioElapsed}>
              {`${formatAudioClock(audioControl?.elapsed ?? currentElapsed)} / ${formatAudioClock(audioControl?.duration ?? totalDuration)}`}
            </Text>
          </View>
        </View>
      ) : null}

      {isTextOnlyPost && (displayCaption || specialPostType === "book") ? (
        specialPostType === "poem" ? (
          <View style={styles.specialPostWrap}>
            <PoemPaper
              background={poemAppearance?.cardStyle?.backgroundColor}
              color={poemTextStyle?.color}
              heading={specialPostParts.title ? (
                <Text style={[styles.poemPlainTitle, poemHeadingStyle, { textAlign: "center" }]} numberOfLines={2}>
                  {specialPostParts.title}
                </Text>
              ) : null}
            >
              <ExpandablePostText
                key={specialPostParts.body}
                text={specialPostParts.body}
                textStyle={[styles.postText, styles.poemPlainBody, poemTextStyle || poemHeadingStyle]}
                hashtagStyle={[styles.postHashtagInline, poemAccent]}
                onHashtagPress={handleHashtagPress}
                collapsedLines={10}
                toggleStyle={styles.poemReadMoreButton}
                toggleTextStyle={[styles.readMoreText, poemAccent]}
              >
                {specialPostParts.source || postDisplayName ? (
                  <Text style={[styles.poemPlainAuthor, poemHeadingStyle]} numberOfLines={1}>
                    — {specialPostParts.source || postDisplayName}
                  </Text>
                ) : null}
              </ExpandablePostText>
            </PoemPaper>
          </View>
        ) : specialPostType === "book" ? (
          <View style={styles.specialPostWrap}>
            <BookNoteCard
              meta={{ ...bookMeta, cover: specialBookCoverUrl || bookMeta?.cover }}
              onCoverPress={specialBookCoverUrl ? () => openPostMedia(0) : undefined}
              title={specialPostParts.title}
              author={specialPostParts.source || bookMeta?.author}
              body={specialPostParts.body}
              textStyle={textTypography}
              theme={textPostLayoutAppearance?.layout}
              spoilerRevealed={spoilerRevealed}
              onRevealSpoiler={() => setSpoilerRevealed(true)}
              onHashtagPress={handleHashtagPress}
              hashtagStyle={styles.postHashtagInline}
              postTextStyle={styles.postText}
            />
          </View>
        ) : resolvedPostType === "thought" ? (
          <View style={styles.thoughtCard}>
            <Image source={require("../../../quote.png")} style={styles.thoughtCardQuote} resizeMode="contain" />
            <ExpandablePostText
              key={formattedCaption}
              style={styles.thoughtTextWrap}
              text={formattedCaption.replace(/^“|”$/g, "")}
              textStyle={[styles.postText, styles.thoughtCardText]}
              hashtagStyle={styles.postHashtagInline}
              onHashtagPress={handleHashtagPress}
              collapsedLines={4}
              moreLabel="Tümünü gör"
              toggleTextStyle={styles.readMoreText}
            />
          </View>
        ) : (
          <ExpandablePostText
            key={formattedCaption}
            style={textPostLayoutAppearance?.cardStyle ? [styles.textPostLayoutWrap, textPostLayoutAppearance.cardStyle] : null}
            textContainerStyle={textPostLayoutAppearance?.bubbleStyle}
            text={formattedCaption}
            textStyle={[styles.postText, styles.postTextTop, textPostLayoutAppearance?.textStyle]}
            hashtagStyle={styles.postHashtagInline}
            onHashtagPress={handleHashtagPress}
            collapsedLines={5}
            moreLabel="Tümünü gör"
            toggleTextStyle={styles.readMoreText}
          />
        )
      ) : null}

      {hashtags.length ? (
        <HashtagText
          text={hashtags.join(" ")}
          style={styles.postHashtagText}
          hashtagStyle={styles.postHashtagText}
          onHashtagPress={handleHashtagPress}
        />
      ) : null}

</>); }
