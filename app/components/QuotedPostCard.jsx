import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { mediaUrl } from "../src/lib/feedMediaUrl";
import { useFeedStyles } from "../src/theme/feedAppearance";
import { parseTextPostCaption } from "../src/lib/textPostLayout";
import QuotedPostMedia from "./QuotedPostMedia";
import useQuotedPostPreview from "../src/hooks/useQuotedPostPreview";

export default function QuotedPostCard({ post: preview, disabled = false, fullWidthVideo = false }) {
  const { post, pending, failed, retry } = useQuotedPostPreview(preview);
  const styles = useFeedStyles(baseStyles);
  const caption = parseTextPostCaption(post?.caption).text;
  const avatar = post?.user?.profile_image || post?.user?.avatar_url;
  const isQuote = Boolean(post?.is_quote || post?.quoted_post_id);
  const source = post?.quoted_post;
  const hasEarlier = source && (source.is_quote || source.quoted_post_id ||
    !Object.prototype.hasOwnProperty.call(source, "quoted_post_id"));
  const sourceText = parseTextPostCaption(source?.caption).text ||
    (source?.music_path || source?.audio_path ? "Sesli gönderi" : "");
  const openPost = (event, id) => {
    event.stopPropagation();
    router.push({ pathname: "/post/detail", params: { id: String(id) } });
  };
  return (
    <View style={styles.card}>
    <TouchableOpacity
      activeOpacity={0.85} disabled={disabled || !post?.id} style={styles.body}
      accessibilityRole="button" accessibilityLabel={post ? "Alıntılanan gönderiyi aç" : "Alıntılanan gönderi kullanılamıyor"}
      onPress={event => openPost(event, post.id)}
    >
      {post ? <>
        <View style={styles.header}>
          {avatar ? <Image source={{ uri: mediaUrl(avatar) }} style={styles.avatar} /> : <Ionicons name="person-circle-outline" size={22} color="#8A909C" />}
          <Text numberOfLines={1} style={styles.name}>{post.user?.name || "Kullanıcı"}</Text>
          {post.user?.username ? <Text numberOfLines={1} style={styles.username}>@{post.user.username}</Text> : null}
          <View style={styles.quoteBadge}>
            <Ionicons name="chatbox-ellipses-outline" size={11} color="#64748B" />
            <Text style={styles.quoteBadgeText}>Alıntı</Text>
          </View>
        </View>
        {caption ? <Text numberOfLines={4} style={styles.caption}>{caption}</Text> : null}
        {post.music_path || post.audio_path ? <View style={styles.mediaLabel}>
          <Ionicons name="mic-outline" size={18} color="#7A8190" />
          <Text style={styles.username}>Sesli gönderi</Text>
        </View> : null}
      </> : <Text style={styles.unavailable}>Bu gönderi artık görüntülenemiyor.</Text>}
    </TouchableOpacity>
    {post ? <QuotedPostMedia style={styles.mediaWrap} post={post} disabled={disabled} fullWidthVideo={fullWidthVideo} onOpen={event => openPost(event, post.id)} /> : null}
    {isQuote ? source?.id ? (
      <View style={styles.sourceSection}>
        <TouchableOpacity disabled={disabled} hitSlop={6} activeOpacity={0.75} style={styles.sourceRow}
          accessibilityRole="button" accessibilityLabel="Alıntının kaynak gönderisini aç"
          onPress={event => openPost(event, source.id)}>
          <Ionicons name="return-down-forward-outline" size={17} color="#A34A38" />
          <View style={styles.sourceCopy}>
            <Text numberOfLines={1} style={styles.sourceLabel}>{source.user?.name || "Kullanıcı"} kişisinden alıntı</Text>
            {sourceText ? <Text numberOfLines={2} style={styles.sourceCaption}>{sourceText}</Text> : null}
          </View>
          <Ionicons name="chevron-forward" size={15} color="#8A909C" />
        </TouchableOpacity>
        <QuotedPostMedia post={source} disabled={disabled} fullWidthVideo={fullWidthVideo} onOpen={event => openPost(event, source.id)} />
        {hasEarlier ? <TouchableOpacity disabled={disabled} activeOpacity={0.75} style={styles.chainLink}
          accessibilityRole="button" accessibilityLabel="Önceki alıntıları gör"
          onPress={event => openPost(event, source.id)}>
          <Text style={styles.chainLinkText}>Önceki alıntıları gör</Text>
          <Ionicons name="arrow-forward" size={14} color="#A34A38" />
        </TouchableOpacity> : null}
      </View>
    ) : pending ? null : <View style={styles.sourceSection}><Text style={styles.unavailable}>Alıntılanan kaynak artık görüntülenemiyor.</Text></View> : null}
    {pending ? <Text style={styles.loading}>Alıntı bağlantısı yükleniyor…</Text> : null}
    {failed ? <TouchableOpacity disabled={disabled} style={styles.chainLink} accessibilityRole="button" accessibilityLabel="Alıntı bağlantısını tekrar yükle"
      onPress={event => { event.stopPropagation(); retry(); }}>
      <Text style={styles.chainLinkText}>Alıntı bağlantısını tekrar yükle</Text>
    </TouchableOpacity> : null}
    </View>
  );
}
const baseStyles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 14, marginVertical: 4, paddingHorizontal: 10, paddingVertical: 8, gap: 4, overflow: "hidden" },
  body: { gap: 4 },
  sourceSection: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E5E7EB", paddingTop: 6, gap: 4 },
  sourceRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  sourceCopy: { flex: 1, minWidth: 0 },
  sourceLabel: { color: "#64748B", fontSize: 11, lineHeight: 16, marginBottom: 2 },
  sourceCaption: { color: "#334155", fontSize: 12, lineHeight: 18 },
  chainLink: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32, paddingVertical: 6 },
  chainLinkText: { color: "#A34A38", fontSize: 12, fontWeight: "600" },
  loading: { color: "#64748B", fontSize: 11, lineHeight: 16, paddingVertical: 2 },
  header: { flexDirection: "row", alignItems: "center", gap: 6 },
  quoteBadge: { marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 3 },
  quoteBadgeText: { color: "#64748B", fontSize: 10, lineHeight: 14 },
  avatar: { width: 22, height: 22, borderRadius: 11 },
  name: { fontSize: 12, fontWeight: "700", color: "#111827", flexShrink: 1 },
  username: { fontSize: 11, color: "#7A8190", flexShrink: 1 },
  caption: { fontSize: 13, lineHeight: 19, color: "#343A46" },
  mediaWrap: { marginTop: 0 },
  mediaLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  unavailable: { color: "#7A8190", fontSize: 13, paddingVertical: 4 },
});
