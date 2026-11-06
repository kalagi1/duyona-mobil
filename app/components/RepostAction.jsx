import MenuBottomSheet from "./MenuBottomSheet";
import { useFeedStyles } from "../src/theme/feedAppearance";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { toAbsoluteMedia } from "../src/services/directMessages";
import { router } from "expo-router";
import { isRepostPending, setReposted, subscribeReposts } from "../src/services/reposts";

export function RepostBanner({ post }) {
  const styles = useFeedStyles(baseStyles);
  const person = post?.reposted_by;
  if (!person) return null;
  return (
    <TouchableOpacity style={styles.banner} onPress={() => router.push({pathname:"/appointment/detail",params:{id:String(person.id),name:person.name || ""}})}>
      {person.profile_image || person.avatar_url ? <Image source={{uri:toAbsoluteMedia(person.profile_image || person.avatar_url)}} style={styles.bannerAvatar} /> : <Ionicons name="person-circle" size={18} color="#64748B" />}
      <Ionicons name="repeat-outline" size={16} color="#64748B" />
      <Text numberOfLines={1} style={styles.bannerText}>
        {person.name || person.username || "Bir kullanıcı"} yeniden paylaştı
      </Text>
    </TouchableOpacity>
  );
}

export default function RepostAction({ post, countStyle, iconSize = 24, iconColor = "#98A0AE", style, formatCount, onNavigate }) {
  const styles = useFeedStyles(baseStyles);
  const [state, setState] = useState({ reposted_by_me: post?.reposted_by_me, reposts_count: post?.reposts_count });
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(isRepostPending(post?.id));
  useEffect(() => {
    setState({ reposted_by_me: post?.reposted_by_me, reposts_count: post?.reposts_count });
  }, [post?.id, post?.reposted_by_me, post?.reposts_count]);
  useEffect(() => subscribeReposts((event) => {
    if (String(event.postId) !== String(post?.id)) return;
    setBusy(event.pending);
    if (event.data) setState(event.data);
  }), [post?.id]);

  // An older backend has no repost fields: enable only after its migration/API deploy.
  if (!post?.id || (!post?.can_repost && !state.reposted_by_me)) return null;
  const active = !!state.reposted_by_me;
  const label = active ? "Yeniden paylaşımı geri al" : "Yeniden paylaş";
  const perform = async () => {
    setMenuOpen(false);
    try { await setReposted(post.id, !active); }
    catch (error) {
      const message = error?.response?.status === 403
        ? "Bu gönderi artık yeniden paylaşılamıyor. Gizlilik ayarları değişmiş olabilir."
        : "İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.";
      Alert.alert("Yeniden paylaşım", message);
    }
  };
  return (
    <>
    <TouchableOpacity
      accessibilityRole="button" accessibilityLabel={`${label}, ${Number(state.reposts_count || 0)} yeniden paylaşım`}
      accessibilityState={{ selected: active, disabled: busy }}
      disabled={busy} hitSlop={8} style={[styles.action, style]}
      onPress={event => { event.stopPropagation(); setMenuOpen(true); }}
    >
      <View style={{ width: iconSize === 24 ? 28 : iconSize, height: iconSize === 24 ? 28 : iconSize, alignItems: "center", justifyContent: "center" }}>
        {busy ? <ActivityIndicator size="small" color="#278566" /> : <Ionicons name="repeat-outline" size={iconSize} color={active ? "#278566" : iconColor} />}
      </View>
      <Text style={[styles.count, countStyle]}>{formatCount ? formatCount(state.reposts_count) : Number(state.reposts_count || 0)}</Text>
    </TouchableOpacity>
    <MenuBottomSheet visible={menuOpen} onClose={() => setMenuOpen(false)} title="Yeniden paylaş" showCancel>
      <TouchableOpacity style={styles.menuItem} disabled={busy} onPress={perform}>
        <Ionicons name="repeat-outline" size={23} color="#278566" />
        <Text style={styles.menuText}>{active ? "Yeniden gönderimi geri al" : "Yeniden gönder"}</Text>
      </TouchableOpacity>
      {post.can_repost && <TouchableOpacity style={styles.menuItem} onPress={() => {
        setMenuOpen(false);
        setTimeout(() => (onNavigate || router.push)({ pathname: "/post/quote", params: { id: String(post.id) } }), 350);
      }}>
        <Ionicons name="create-outline" size={23} color="#343A46" />
        <Text style={styles.menuText}>Alıntıla</Text>
      </TouchableOpacity>}
      {Platform.OS === "ios" && post.can_repost && post.story_resharing_available === true && <TouchableOpacity style={styles.menuItem} onPress={() => {
        setMenuOpen(false);
        (onNavigate || router.push)({ pathname: "/story/gallery", params: { reshareKind: "post", reshareId: String(post.id) } });
      }}>
        <Ionicons name="add-circle-outline" size={23} color="#343A46" />
        <Text style={styles.menuText}>Hikâyende paylaş</Text>
      </TouchableOpacity>}
    </MenuBottomSheet>
    </>
  );
}
const baseStyles = StyleSheet.create({
  menuItem: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5E7EB" },
  menuText: { fontSize: 15, fontWeight: "600", color: "#111827" },
  action: { minHeight: 44, minWidth: 44, flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 4 },
  count: { fontSize: 10, color: "#98A0AE", marginRight: 4, fontWeight: "500" },
  banner: { flexDirection: "row", alignItems: "center", gap: 6, marginLeft: 26, paddingVertical: 2, marginBottom: 7 },
  bannerAvatar: { width: 18, height: 18, borderRadius: 9 },
  bannerText: { color: "#64748B", fontSize: 12, fontWeight: "600", flexShrink: 1 },
});
