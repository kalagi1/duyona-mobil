import QuotedPostCard from "../QuotedPostCard";
import { useFeedStyles } from "../../src/theme/feedAppearance";
import { Image, Text, TouchableOpacity, View, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import HashtagText from "../HashtagText";
import BookNoteCard from "../BookNoteCard";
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
  poemTextAlign,
  expanded,
  updateTruncatedState,
  shouldShowReadMore,
  setExpanded,
  bookMeta,
  truncated,
  spoilerRevealed,
  setSpoilerRevealed,
  hashtags
}) {
  const styles = useFeedStyles(baseStyles);
  const { fontFamily, fontSize, lineHeight, fontStyle, fontWeight, letterSpacing, textAlign } = textPostLayoutAppearance?.textStyle || {};
  const textTypography = { fontFamily, fontSize, lineHeight, fontStyle, fontWeight, letterSpacing, textAlign };
  if (post?.is_quote || post?.quoted_post_id) {
    return <View>
      {post.caption?.trim() ? <HashtagText text={post.caption} style={styles.postText} hashtagStyle={styles.postHashtagInline} onHashtagPress={handleHashtagPress} /> : null}
      <QuotedPostCard post={post.quoted_post} />
    </View>;
  }
  return (<>
      {!isTextOnlyPost && cleanDisplayCaption ? (
        <HashtagText
          text={formatQuotedThoughtText(cleanDisplayCaption, resolvedPostType)}
          style={[styles.postText, styles.postMediaTopCaption, postVideoUrl && { marginBottom: 6 }]}
          hashtagStyle={styles.postHashtagInline}
          onHashtagPress={handleHashtagPress}
        />
      ) : null}

      {postVideoUrl ? (
        <PostVideo style={{ width: POST_MEDIA_THUMB_WIDTH, alignSelf: "flex-start", ...(!isTextOnlyPost && cleanDisplayCaption ? { marginTop: 0 } : {}) }} onOpenMedia={target => openPostMedia("video", target)} uri={postVideoUrl} width={normalizedPost?.video_width} height={normalizedPost?.video_height} durationSeconds={normalizedPost?.video_duration_seconds} />
      ) : null}

      {mediaList.length > 0 && !hasSpecialBookCover ? (
          <View style={styles.postMediaGrid}>
            {mediaList.length === 1 ? (
              <TouchableOpacity activeOpacity={0.95} onPress={event => { event.stopPropagation(); openPostMedia(0, event.currentTarget || event.nativeEvent?.target); }} accessibilityRole="button" accessibilityLabel="Görseli aç" style={[styles.postMediaSingleCard, { width: POST_MEDIA_THUMB_WIDTH, aspectRatio: singleImageAspect }]}>
                <Image
                  source={{ uri: mediaUrls[0] }}
                  style={styles.postMediaSingleImage}
                  resizeMode="contain"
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
                      <Image source={{ uri: url }} style={styles.postMediaGridImage} resizeMode="contain" />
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
        <>
          {specialPostType ? (
              <View
                style={[
                  styles.specialPostWrap,
                  specialPostType !== "poem" && specialPostType !== "book" &&
                    textPostLayoutAppearance?.cardStyle,
                ]}
              >
                {!hasSpecialBookCover && specialPostType !== "poem" && specialPostType !== "book" ? (
                  <View style={styles.specialPostMetaRow}>
                    <View style={styles.specialPostBadge}>
                      <Text style={styles.specialPostBadgeText} numberOfLines={1}>
                        {specialPostParts.source || postDisplayName || "Kullanıcı"}
                      </Text>
                    </View>
                  </View>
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
                          textTypography,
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
                    {specialPostParts.source || postDisplayName ? (
                      <Text
                        style={[styles.poemPlainAuthor, { textAlign: poemTextAlign }]}
                        numberOfLines={1}
                      >
                        — {specialPostParts.source || postDisplayName}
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
                ) : specialPostType === "book" ? (
                  <BookNoteCard
                    meta={{ ...bookMeta, cover: specialBookCoverUrl || bookMeta?.cover }}
                    onCoverPress={specialBookCoverUrl ? () => openPostMedia(0) : undefined}
                    title={specialPostParts.title}
                    author={specialPostParts.source || bookMeta?.author}
                    body={specialPostParts.body}
                    textStyle={textTypography}
                    expanded={expanded}
                    truncated={shouldShowReadMore}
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
                  source={require("../../../quote.png")}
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
          {shouldShowReadMore && specialPostType !== "poem" && specialPostType !== "book" ? (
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

</>); }
