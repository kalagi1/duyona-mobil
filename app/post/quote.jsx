import { useLocalSearchParams, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AvatarWithFallback from "../components/AvatarWithFallback";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import { mediaUrl } from "../src/lib/feedMediaUrl";
import QuotedPostCard from "../components/QuotedPostCard";
import apiClient from "../src/lib/apiClient";
import { quotePost } from "../src/services/reposts";
import { unwrapPostResponse } from "../src/lib/postNotification";

export default function QuotePostScreen() {
  const { id } = useLocalSearchParams();
  const { data: profile } = useProfileQuery();
  const { fontScale } = useWindowDimensions();
  const [lineCount, setLineCount] = useState(1);
  const lineHeight = 24 * fontScale;
  const inputHeight = Math.max(1, Math.min(5, lineCount)) * lineHeight + 8;
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  useEffect(() => {
    let mounted = true;
    apiClient.get(`/posts/${encodeURIComponent(String(id || ""))}`)
      .then(({ data }) => { if (mounted) setPost(unwrapPostResponse(data, id)); })
      .catch(() => { if (mounted) setError("Bu gönderi artık alıntılanamıyor."); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [id]);
  const submit = async () => {
    if (!post || post.can_repost === false || !caption.trim() || lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const created = await quotePost(post.id, caption.trim());
      router.replace({ pathname: "/post/detail", params: { id: String(created.id) } });
    } catch (e) {
      setError(e?.response?.data?.message || "Alıntı paylaşılamadı. Tekrar dene.");
    } finally { lock.current = false; setBusy(false); }
  };
  const canSubmit = !loading && !!post && !!caption.trim() && !busy && post.can_repost !== false;
  return <SafeAreaView style={styles.screen}>
    <AppHeader title="Alıntıla" showBack backDisabled={busy} onBackPress={() => router.back()} rightSlotWidth={94} rightContentPill={false}
      rightContent={
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Alıntıyı gönder" accessibilityState={{ disabled: !canSubmit, busy }} disabled={!canSubmit} onPress={submit} activeOpacity={0.8} style={[styles.sendButton, !canSubmit && styles.sendDisabled]}>
          {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.sendLabel}>Gönder</Text>}
        </TouchableOpacity>
      }
    />
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={styles.content}>
        {loading ? <SnakeLoader style={styles.loader} /> : <>
          <View style={styles.composerRow}>
            <AvatarWithFallback uri={mediaUrl(profile?.profile_image || profile?.avatar_url || profile?.profile_photo)} label={profile?.name || profile?.username || "Sen"} style={styles.avatar} />
            <View style={styles.composerBody}>
              <Text numberOfLines={1} style={styles.author}>{profile?.name || profile?.username || "Sen"}</Text>
              <View style={styles.inputWrap}>
                <Text pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" allowFontScaling={false}
                  style={[styles.inputTypography, styles.measureText, { fontSize: 16 * fontScale, lineHeight }]}
                  onTextLayout={event => { const count = Math.max(1, event.nativeEvent.lines.length); setLineCount(previous => previous === count ? previous : count); }}
                >{caption + "\u200b"}</Text>
                <TextInput accessibilityLabel="Alıntı metni" autoFocus multiline editable={!busy} maxLength={2000} value={caption} onChangeText={setCaption}
                  placeholder="Düşünceni ekle…" placeholderTextColor="#9A9DA5" textAlignVertical="top" returnKeyType="default" blurOnSubmit={false}
                  scrollEnabled={lineCount > 5} allowFontScaling={false}
                  style={[styles.inputTypography, styles.input, { fontSize: 16 * fontScale, lineHeight, height: inputHeight }]} />
              </View>
              {caption.length > 0 && <Text style={[styles.counter, caption.length >= 1900 && styles.counterNearLimit]}>{caption.length}/2000</Text>}
            </View>
          </View>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {post ? (
            <View pointerEvents="none" style={styles.postPreview}>
              <QuotedPostCard post={post} disabled />
            </View>
          ) : null}
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { paddingTop: 16, paddingBottom: 24 },
  loader: { marginTop: 32 },
  sendButton: { minWidth: 84, minHeight: 36, paddingHorizontal: 18, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#A34A38" },
  sendDisabled: { opacity: 0.4 },
  sendLabel: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  composerRow: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingBottom: 18 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#F6F1ED" },
  composerBody: { flex: 1, minWidth: 0 },
  author: { color: "#202531", fontSize: 14, fontWeight: "700", marginBottom: 3 },
  inputWrap: { position: "relative", overflow: "hidden" },
  inputTypography: { color: "#202531", fontWeight: "400", includeFontPadding: false, letterSpacing: 0 },
  measureText: { position: "absolute", left: 0, right: 0, top: 0, opacity: 0, paddingHorizontal: 0 },
  input: { paddingHorizontal: 0, paddingVertical: 4, margin: 0 },
  counter: { textAlign: "right", color: "#9A9DA5", fontSize: 11, marginTop: 6 },
  counterNearLimit: { color: "#A34A38" },
  postPreview: { marginHorizontal: 16 },
  error: { color: "#DC2626", fontSize: 13, lineHeight: 19, marginHorizontal: 16, marginBottom: 16 },
});
