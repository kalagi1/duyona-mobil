import { backToSettings } from "../src/lib/settingsNavigation";
import { SETTINGS } from "../src/theme/settings";
import { CLOSE_FRIENDS } from "../src/theme/closeFriends";
import { COLORS } from "../src/theme/colors";
import AvatarWithFallback from "../components/AvatarWithFallback";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import SearchInput from "../components/SearchInput";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { StatusBar } from "expo-status-bar";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { fetchCloseFriends, removeCloseFriend, addCloseFriend } from "../src/services/closeFriends";

import { useFollowingUsersQuery, useProfileQuery } from "../src/hooks/useAppQueries";

const PRIMARY = COLORS.primary;

export default function CloseFriendsScreen() {
  const insets = useSafeAreaInsets();
  const { data: me } = useProfileQuery();
  const { data: following = [] } = useFollowingUsersQuery(me?.id);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [items, setItems] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [error,setError]=useState("");

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const data = await fetchCloseFriends();
      setItems(Array.isArray(data) ? data : []);
    } catch {setError("Yakın arkadaşların yüklenemedi. Yeniden deneyebilirsin.");} finally {
      if (silent) setRefreshing(false);
      else setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("tr-TR");
    const ids = new Set(items.map(u => String(u.id)));
    const combined = [...items.map(u => ({...u, close:true})), ...following.filter(u => !ids.has(String(u.id))).map(u => ({...u, close:false}))];
    if (!term) return combined;
    return combined.filter((item) => {
      const name = String(item?.name || "").toLocaleLowerCase("tr-TR");
      const username = String(item?.username || "").toLocaleLowerCase("tr-TR");
      return name.includes(term) || username.includes(term);
    });
  }, [items, following, query]);

  const removeItem = async (targetId, close = true) => {
    if (!targetId || busyId) return;
    setBusyId(targetId);
    const ok = await (close ? removeCloseFriend(targetId) : addCloseFriend(targetId));
    if (ok) {
      setItems((prev) => close ? prev.filter((item) => String(item.id) !== String(targetId)) : [...prev, following.find(u => String(u.id) === String(targetId))].filter(Boolean));
    } else {
      Alert.alert("Hata", "Yakın arkadaşlardan çıkarılamadı.");
    }
    setBusyId(null);
  };

  const openProfile = (item) => {
    if (!item?.id) return;
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(item.id),
        role: String(item.role || "user"),
        name: String(item.name || ""),
        profile_image: String(item.profile_image || ""),
        avatar_url: String(item.avatar_url || ""),
      },
    });
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <StatusBar style="dark" backgroundColor={COLORS.background} translucent={false} />
      <AppHeader title="Yakın Arkadaşlar" variant="standard" showBack onBackPress={backToSettings} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}
        refreshControl={<SnakeRefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={PRIMARY} />}
      >
        <View style={styles.infoCard}>
          <View style={styles.infoIcon}><Ionicons name="star-outline" size={21} color={CLOSE_FRIENDS.primary} /></View>
          <View style={styles.infoCopy}>
            <Text style={styles.infoTitle}>Bazı anlar size özel.</Text>
            <Text style={styles.infoText}>Yakın arkadaş listeni buradan yönet.</Text>
          </View>
          {!loading && !error && <View style={styles.countBadge} accessibilityLabel={`${items.length} yakın arkadaş`}>
            <Text style={styles.countValue}>{items.length}</Text>
            <Text style={styles.countLabel}>kişi</Text>
          </View>}
        </View>

        <SearchInput fieldStyle={SETTINGS.searchField} value={query} onChangeText={setQuery} placeholder="İsim veya kullanıcı adı ara" containerStyle={styles.search} />

        {error ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="cloud-offline-outline" size={28} color={PRIMARY} />
            <Text accessibilityRole="alert" style={styles.emptyText}>{error}</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => load()} style={styles.retryButton}><Text style={styles.retryText}>Yeniden dene</Text></TouchableOpacity>
          </View>
        ) : loading ? (
          <SnakeLoader style={styles.loader} />
        ) : filtered.length === 0 ? (
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIcon}><Ionicons name="star-outline" size={25} color={CLOSE_FRIENDS.primary} /></View>
            <Text style={styles.emptyTitle}>{query ? "Eşleşme bulunamadı" : "Yakın arkadaş yok"}</Text>
            <Text style={styles.emptyText}>{query ? "Farklı bir isim ya da kullanıcı adı deneyebilirsin." : "Takip ettiğin kişileri buradan yakın arkadaşlarına ekleyebilirsin."}</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((item, index) => {
              const avatar = resolveMediaUrl(item?.profile_image || item?.avatar_url);
              const busy = busyId === item.id;
              return (
                <View key={String(item.id)}>
                  {(index === 0 || item.close !== filtered[index - 1]?.close) && (
                    <View style={styles.groupHeading}>
                      <View style={styles.groupHeadingCopy}>
                        <Ionicons name={item.close ? "star" : "people-outline"} size={14} color={item.close ? CLOSE_FRIENDS.primary : COLORS.muted} />
                        <Text style={styles.groupTitle}>{item.close ? "Yakın arkadaşlarım" : "Takip ettiklerim"}</Text>
                      </View>
                      <Text style={styles.groupCount}>{filtered.filter(person => person.close === item.close).length}</Text>
                    </View>
                  )}
                  <View style={styles.userRow}>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${item.name || item.username || "Kullanıcı"} profilini aç`} style={styles.profileButton} onPress={() => openProfile(item)} activeOpacity={0.8}>
                      <AvatarWithFallback uri={avatar} label={item.name || item.username} style={styles.avatar} fallbackStyle={{ backgroundColor: COLORS.surfaceMuted }} />
                      <View style={styles.userCopy}>
                        <Text style={styles.name} numberOfLines={1}>{item?.name || "Kullanıcı"}</Text>
                        <Text style={styles.meta} numberOfLines={1}>@{item?.username || `user${item?.id}`}</Text>
                        {item?.role === "psychologist" && <Text style={styles.roleText}>Psikolog</Text>}
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`${item.name || item.username || "Kullanıcı"} ${item.close ? "yakın arkadaşlardan çıkar" : "yakın arkadaşlara ekle"}`}
                      disabled={busy}
                      style={[styles.actionButton, !item.close && styles.actionButtonAdd, busy && styles.actionBusy]}
                      onPress={() => removeItem(item.id, item.close)}
                      activeOpacity={0.8}
                    >
                      {busy ? <ActivityIndicator size="small" color={PRIMARY} /> : <>
                        <Ionicons name={item.close ? "star" : "add"} size={14} color={item.close ? CLOSE_FRIENDS.primary : PRIMARY} />
                        <Text style={[styles.actionText, item.close && styles.actionTextRemove]}>{item.close ? "Çıkar" : "Ekle"}</Text>
                      </>}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { ...SETTINGS.content, paddingTop: 12 },
  infoCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: SETTINGS.radius, backgroundColor: SETTINGS.surface, marginBottom: 12 },
  infoIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: COLORS.white, alignItems: "center", justifyContent: "center" },
  infoCopy: { flex: 1, minWidth: 0 },
  infoTitle: { color: COLORS.text, fontSize: 14, lineHeight: 21, fontWeight: "600", letterSpacing: -0.3 },
  infoText: { color: COLORS.textSoft, fontSize: 11, lineHeight: 17, marginTop: 4 },
  countBadge: { alignItems: "center", paddingLeft: 12, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: COLORS.border },
  countValue: { fontSize: 18, lineHeight: 24, fontWeight: "600", color: COLORS.text },
  countLabel: { color: COLORS.muted, fontSize: 10, lineHeight: 15 },
  search: { marginBottom: 8 },
  loader: { marginTop: 30 },
  groupHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 14, paddingBottom: 10, paddingHorizontal: 2 },
  groupHeadingCopy: { flexDirection: "row", alignItems: "center", gap: 6 },
  groupTitle: { color: COLORS.text, fontSize: 12, lineHeight: 19, fontWeight: "600" },
  groupCount: { color: COLORS.muted, fontSize: 11, lineHeight: 18 },
  list: { gap: 8 },
  userRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: "#EAE3DD", backgroundColor: "#FFFFFF" },
  profileButton: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 11 },
  avatar: { width: 42, height: 42, borderRadius: 21, flexShrink: 0 },
  userCopy: { flex: 1, minWidth: 0 },
  name: { color: COLORS.text, fontSize: 14, lineHeight: 20, fontWeight: "600" },
  meta: { color: COLORS.muted, fontSize: 11, lineHeight: 17, marginTop: 2 },
  roleText: { color: COLORS.muted, fontSize: 10, lineHeight: 15, marginTop: 2 },
  actionButton: { minWidth: 72, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white },
  actionButtonAdd: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primarySoft },
  actionBusy: { opacity: 0.6 },
  actionText: { color: PRIMARY, fontSize: 11, fontWeight: "600" },
  actionTextRemove: { color: COLORS.textSoft },
  emptyWrap: { ...EMPTY_LAYOUT, paddingHorizontal: 18, paddingVertical: 40, gap: 12 },
  emptyIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: COLORS.surfaceMuted, alignItems: "center", justifyContent: "center" },
  emptyTitle: EMPTY_TITLE,
  emptyText: EMPTY_DESCRIPTION,
  retryButton: { minHeight: 44, paddingHorizontal: 18, borderRadius: 13, backgroundColor: COLORS.primarySoft, justifyContent: "center" },
  retryText: { color: PRIMARY, fontSize: 12, fontWeight: "600" },
});
