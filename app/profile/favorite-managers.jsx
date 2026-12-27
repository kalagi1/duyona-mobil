import { backToSettings } from "../src/lib/settingsNavigation";
import { SETTINGS } from "../src/theme/settings";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import SearchInput from "../components/SearchInput";
import AvatarWithFallback from "../components/AvatarWithFallback";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import { COLORS } from "../src/theme/colors";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { Alert } from "../src/lib/feedback/store";
import { fetchRoomManagers, setManagerFavorite, subscribeFavoriteManagers } from "../src/services/favoriteManagers";

export default function FavoriteManagersScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const busy = useRef(false);
  const revision = useRef(0);
  const load = useCallback(async (refresh = false) => {
    const ticket = ++revision.current;
    if (refresh) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const data = await fetchRoomManagers();
      if (ticket === revision.current) setItems(data);
    } catch {
      if (ticket === revision.current) setError("Masa yöneticileri yüklenemedi. Tekrar deneyebilirsin.");
    } finally {
      if (ticket === revision.current) { setLoading(false); setRefreshing(false); }
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); return () => { revision.current++; }; }, [load]));
  useEffect(() => subscribeFavoriteManagers(event => setItems(previous => previous.map(user => String(user.id) === String(event.manager_id) ? { ...user, is_favorite: event.is_favorite } : user))), []);
  const favoritesCount = items.filter(user => user.is_favorite).length;
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("tr-TR");
    return items.filter(user => (!onlyFavorites || user.is_favorite) && `${user.name || ""} ${user.username || ""}`.toLocaleLowerCase("tr-TR").includes(term));
  }, [items, query, onlyFavorites]);
  const toggle = async user => {
    if (busy.current || loading || refreshing) return;
    busy.current = true; setBusyId(String(user.id));
    try {
      const result = await setManagerFavorite(user.id, !user.is_favorite);
      setItems(previous => previous.map(item => String(item.id) === String(user.id) ? { ...item, is_favorite: result.is_favorite } : item));
    } catch { Alert.alert("Kaydedilemedi", "Favori tercihin güncellenemedi. Tekrar dene."); }
    finally { busy.current = false; setBusyId(null); }
  };
  return <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
    <AppHeader title="Favori Masa Yöneticileri" showBack onBackPress={backToSettings} />
    <View style={styles.controls}>
      <Text style={styles.description}>Masa yöneticilerini keşfet, takip etmek istediklerini favorilerine ekle.</Text>
      <SearchInput fieldStyle={SETTINGS.searchField} value={query} onChangeText={setQuery} placeholder="İsim veya kullanıcı adı ara" />
      <View style={styles.tabs}>
        {[[false, `Tümü (${items.length})`], [true, `Favoriler (${favoritesCount})`]].map(([selected, label]) => <TouchableOpacity key={String(selected)} hitSlop={SETTINGS.choiceHitSlop} accessibilityRole="tab" accessibilityState={{ selected: onlyFavorites === selected }} onPress={() => setOnlyFavorites(selected)} style={[styles.tab, onlyFavorites === selected && styles.tabActive]}>
          {selected && <Ionicons name="star" size={14} color={onlyFavorites ? COLORS.primary : COLORS.textSoft} />}
          <Text style={[styles.tabLabel, onlyFavorites === selected && styles.tabLabelActive]}>{label}</Text>
        </TouchableOpacity>)}
      </View>
    </View>
    {loading ? <SnakeLoader style={styles.loading} accessibilityLabel="Masa yöneticileri yükleniyor" /> : <FlatList
      data={filtered} keyExtractor={item => String(item.id)}
      refreshControl={<SnakeRefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      contentContainerStyle={[SETTINGS.content, { paddingTop: 0, paddingBottom: Math.max(insets.bottom, 16) + 16 }]}
      ListHeaderComponent={error ? <View style={styles.empty}><Text style={styles.description}>{error}</Text><TouchableOpacity onPress={() => load(true)} style={styles.retry} accessibilityRole="button"><Text style={styles.link}>Tekrar dene</Text></TouchableOpacity></View> : null}
      ListEmptyComponent={!error ? <View style={styles.empty}>
        <Ionicons name={onlyFavorites ? "star-outline" : "people-outline"} size={28} color={COLORS.muted} />
        <Text style={styles.emptyTitle}>{query.trim() ? "Sonuç bulunamadı" : onlyFavorites ? "Henüz favori yöneticin yok" : "Aktif masa yöneticisi bulunamadı"}</Text>
        <Text style={styles.description}>{query.trim() ? "Farklı bir isimle arayabilirsin." : onlyFavorites ? "Tümü bölümünden yöneticileri favorilerine ekleyebilirsin." : "Yöneticiler burada fotoğraf ve isimleriyle listelenir."}</Text>
      </View> : null}
      renderItem={({ item }) => <View style={styles.row}>
        <TouchableOpacity style={styles.person} accessibilityRole="button" accessibilityLabel={`${item.name} profilini aç`} onPress={() => router.push({ pathname: "/appointment/detail", params: { id: String(item.id), name: item.name || "", role: item.role || "user", profile_image: item.profile_image || "", avatar_url: item.avatar_url || "" } })}>
          <AvatarWithFallback uri={resolveMediaUrl(item.profile_image || item.avatar_url)} label={item.name} style={styles.avatar} />
          <View style={styles.copy}><Text style={styles.name}>{item.name}</Text><Text style={styles.meta}>{item.username ? `@${item.username}` : "Masa Yöneticisi"}</Text></View>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: item.is_favorite, disabled: Boolean(busyId) || refreshing }} accessibilityLabel={`${item.name} ${item.is_favorite ? "favorilerden çıkar" : "favorilere ekle"}`} disabled={Boolean(busyId) || refreshing} onPress={() => toggle(item)} style={[styles.favorite, item.is_favorite && styles.favoriteActive]}>
          {busyId === String(item.id) ? <ActivityIndicator size="small" color={COLORS.primary} /> : <Ionicons name={item.is_favorite ? "star" : "add"} size={21} color={item.is_favorite ? COLORS.primary : COLORS.textSoft} />}
        </TouchableOpacity>
      </View>}
    />}
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  controls: { ...SETTINGS.content, paddingTop: 8, paddingBottom: 10, gap: 10 },
  description: { color: COLORS.textSoft, fontSize: 13, lineHeight: 20 },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 6 },
  tab: { ...SETTINGS.chip, flexDirection: "row", gap: 6 },
  tabActive: SETTINGS.chipActive,
  tabLabel: { color: COLORS.textSoft, fontSize: 12, lineHeight: 17, fontWeight: "500" },
  tabLabelActive: { color: SETTINGS.text, fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: SETTINGS.border },
  person: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: COLORS.text, fontSize: 15, lineHeight: 21, fontWeight: "600" },
  meta: { color: COLORS.textSoft, fontSize: 12, lineHeight: 18 },
  favorite: { width: 44, height: 44, borderRadius: 14, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center" },
  favoriteActive: { backgroundColor: COLORS.primarySoft },
  loading: { marginTop: 36 },
  empty: { paddingVertical: 28, gap: 10, alignItems: "center" },
  emptyTitle: { color: COLORS.text, fontSize: 15, lineHeight: 22, fontWeight: "600", textAlign: "center" },
  retry: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  link: { color: COLORS.primary, fontWeight: "600" },
});
