import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { toAbsoluteMedia } from "../src/services/directMessages";
import { router } from "expo-router";
import { isRepostPending, setReposted, subscribeReposts } from "../src/services/reposts";

export function RepostBanner({ post }) {
  const person = post?.reposted_by;
  if (!person) return null;
  return (
    <TouchableOpacity style={[styles.banner, {paddingVertical:12}]} onPress={() => router.push({pathname:"/appointment/detail",params:{id:String(person.id),name:person.name || ""}})}>
      {person.profile_image || person.avatar_url ? <Image source={{uri:toAbsoluteMedia(person.profile_image || person.avatar_url)}} style={{width:36,height:36,borderRadius:18,marginRight:8}} /> : <Ionicons name="person-circle" size={36} color="#64748B" />}
      <Ionicons name="repeat-outline" size={16} color="#64748B" />
      <Text numberOfLines={1} style={styles.bannerText}>
        {person.name || person.username || "Bir kullanıcı"} yeniden paylaştı
      </Text>
    </TouchableOpacity>
  );
}

export default function RepostAction({ post, countStyle, iconSize = 24, iconColor = "#98A0AE" }) {
  const [state, setState] = useState({ reposted_by_me: post?.reposted_by_me, reposts_count: post?.reposts_count });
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
    try { await setReposted(post.id, !active); }
    catch (error) {
      const message = error?.response?.status === 403
        ? "Bu gönderi artık yeniden paylaşılamıyor. Gizlilik ayarları değişmiş olabilir."
        : "İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.";
      Alert.alert("Yeniden paylaşım", message);
    }
  };
  return (
    <TouchableOpacity
      accessibilityRole="button" accessibilityLabel={`${label}, ${Number(state.reposts_count || 0)} yeniden paylaşım`}
      accessibilityState={{ selected: active, disabled: busy }}
      disabled={busy} hitSlop={8} style={styles.action}
      onPress={() => Alert.alert(label, active ? "Bu gönderi profilindeki yeniden paylaşımlardan kaldırılacak." : "Orijinal gönderi profilinde ve takipçilerinin akışında görünecek.", [
        { text: "Vazgeç", style: "cancel" }, { text: label, onPress: perform },
      ])}
    >
      <View style={{ width: iconSize === 24 ? 28 : iconSize, height: iconSize === 24 ? 28 : iconSize, alignItems: "center", justifyContent: "center" }}>
        {busy ? <ActivityIndicator size="small" color="#278566" /> : <Ionicons name="repeat-outline" size={iconSize} color={active ? "#278566" : iconColor} />}
      </View>
      <Text style={[styles.count, countStyle]}>{Number(state.reposts_count || 0)}</Text>
    </TouchableOpacity>
  );
}
const styles = StyleSheet.create({
  action: { flexDirection: "row", alignItems: "center", gap: 6 },
  count: { fontSize: 10, color: "#98A0AE", marginRight: 4, fontWeight: "500" },
  banner: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 },
  bannerText: { color: "#64748B", fontSize: 12, fontWeight: "600", flexShrink: 1 },
});
