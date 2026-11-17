import { useEffect, useState } from "react";
import { Image, ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { mediaUrl } from "../src/lib/feedMediaUrl";
import { imageAspect } from "../src/theme/feed";
import PostVideo from "./PostVideo";

function mediaKind(item) {
  const type = String(item?.type || item?.mime_type || "").toLowerCase();
  const path = String(typeof item === "string" ? item : item?.path || item?.url || "");
  if (type.startsWith("video") || /\.(mp4|mov|m4v|webm)(?:[?#]|$)/i.test(path)) return "video";
  if (type.startsWith("audio") || /\.(mp3|m4a|aac|wav|ogg)(?:[?#]|$)/i.test(path)) return "audio";
  return "image";
}

function QuotePhoto({ item, width, onOpen, disabled, index }) {
  const uri = mediaUrl(typeof item === "string" ? item : item?.path || item?.url);
  const [measured, setMeasured] = useState(null);
  useEffect(() => {
    if (!uri || (item?.width > 0 && item?.height > 0)) return;
    let active = true;
    Image.getSize(uri, (w, h) => {
      if (active && w > 0 && h > 0) setMeasured({ uri, ratio: h / w });
    }, () => {});
    return () => { active = false; };
  }, [uri, item?.width, item?.height]);
  if (!uri) return null;
  return (
    <TouchableOpacity disabled={disabled} activeOpacity={0.9} onPress={onOpen}
      accessibilityRole="button" accessibilityLabel={`Alıntıdaki görsel ${index + 1}, gönderiyi aç`}
      style={{ width, aspectRatio: imageAspect(item, measured?.uri === uri ? measured.ratio : undefined) }}>
      <Image source={{ uri }} style={styles.photo} resizeMode="contain" />
    </TouchableOpacity>
  );
}

export default function QuotedPostMedia({ post, disabled, onOpen, style, fullWidthVideo = false }) {
  const { width } = useWindowDimensions();
  const [availableWidth, setAvailableWidth] = useState(width - 56);
  const items = Array.isArray(post?.media) ? post.media : [];
  const videoItem = items.find(item => mediaKind(item) === "video");
  const videoUri = mediaUrl(post?.video_path || post?.video_url ||
    (typeof videoItem === "string" ? videoItem : videoItem?.path || videoItem?.url));
  const photos = items.filter(item => mediaKind(item) === "image");
  const previewWidth = Math.min(width / 2, availableWidth);
  if (!videoUri && !photos.length) return null;
  return (
    <View style={[styles.wrap, style]} onLayout={event => setAvailableWidth(event.nativeEvent.layout.width)}>
      {videoUri ? <View pointerEvents={disabled ? "none" : "auto"}>
        <PostVideo uri={videoUri} width={post?.video_width || videoItem?.width}
          height={post?.video_height || videoItem?.height}
          durationSeconds={post?.video_duration_seconds || videoItem?.duration}
          inlineOnly={fullWidthVideo}
          style={{ width: fullWidthVideo ? "100%" : previewWidth, marginTop: 0, borderRadius: 8 }} />
      </View> : null}
      {photos.length ? <ScrollView horizontal style={styles.photoScroll} showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.photos} nestedScrollEnabled>
        {photos.map((item, index) => <QuotePhoto key={String(item?.id || index)} item={item}
          width={previewWidth} onOpen={onOpen} disabled={disabled} index={index} />)}
      </ScrollView> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  photoScroll: { flexGrow: 0 },
  photos: { gap: 6, alignItems: "flex-start" },
  photo: { width: "100%", height: "100%", borderRadius: 8 },
});
