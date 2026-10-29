import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { StatusBar } from "expo-status-bar";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { API_CONFIG } from "../src/config/api";
import { fetchCloseFriends, removeCloseFriend, addCloseFriend } from "../src/services/closeFriends";

import { useFollowingUsersQuery, useProfileQuery } from "../src/hooks/useAppQueries";

const PRIMARY = "#A34A38";
const GREEN = "#16A34A";

function toMediaUrl(raw) {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const cleaned = raw.replace(/^\/+/, "");
  return `${API_CONFIG.FRONT_URL}${cleaned.startsWith("storage/") ? cleaned : `storage/${cleaned}`}`;
}

function getInitials(name = "", username = "") {
  const label = String(name || username || "D").trim();
  const parts = label.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toLocaleUpperCase("tr-TR");
  }
  return String(parts[0]?.slice(0, 1) || "D").toLocaleUpperCase("tr-TR");
}

export default function CloseFriendsScreen() {
  const { data: me } = useProfileQuery();
  const { data: following = [] } = useFollowingUsersQuery(me?.id);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [items, setItems] = useState([]);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await fetchCloseFriends();
      setItems(Array.isArray(data) ? data : []);
    } finally {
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
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <StatusBar style="dark" backgroundColor="#FFFFFF" translucent={false} />
      <View style={styles.headerShell}>
        <AppHeader title="Yakın Arkadaşlar" showBack onBackPress={() => router.back()} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={PRIMARY} />}
      >
        <View style={styles.heroRow}>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>Yakın çevren hep elinin altında</Text>
            <Text style={styles.heroText}>
              En çok önem verdiğin kişileri burada tut, profillerine hızlıca dön ve listenini sadece sana özel kalsın.
            </Text>
          </View>
          <View style={styles.countBadge}>
            <Ionicons name="star" size={14} color={GREEN} />
            <Text style={styles.countBadgeText}>{items.length}</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color="#9AA3B2" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="İsim veya kullanıcı adı ara"
            placeholderTextColor="#9AA3B2"
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery("")} activeOpacity={0.8}>
              <Ionicons name="close" size={17} color="#9AA3B2" />
            </TouchableOpacity>
          ) : null}
        </View>

        {loading ? (
          <ActivityIndicator style={styles.loader} color={PRIMARY} />
        ) : filtered.length === 0 ? (
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIcon}>
              <Ionicons name="star" size={24} color={GREEN} />
            </View>
            <Text style={styles.emptyTitle}>{query ? "Eşleşme bulunamadı" : "Yakın arkadaş yok"}</Text>
            <Text style={styles.emptyText}>
              {query
                ? "Farklı bir isim ya da kullanıcı adı deneyebilirsin."
                : "Yakın arkadaşlarına eklediğin kullanıcılar burada görünecek."}
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((item, index) => {
              const avatar = toMediaUrl(item?.profile_image || item?.avatar_url);
              const busy = busyId === item.id;
              return (
                <View key={String(item.id)} style={styles.itemWrap}>
                  {(index === 0 || item.close !== filtered[index - 1]?.close) && <Text style={{fontSize:14,fontWeight:"700",paddingVertical:12}}>{item.close ? "Yakın arkadaşlarım" : "Takip ettiklerim"}</Text>}
                  <TouchableOpacity style={styles.userRow} onPress={() => openProfile(item)} activeOpacity={0.86}>
                    {avatar ? (
                      <Image source={{ uri: avatar }} style={styles.avatar} />
                    ) : (
                      <View style={styles.avatarFallback}>
                        <Text style={styles.avatarText}>{getInitials(item?.name, item?.username)}</Text>
                      </View>
                    )}

                    <View style={styles.userCopy}>
                      <View style={styles.nameRow}>
                        <Text style={styles.name} numberOfLines={1}>
                          {item?.name || "Kullanıcı"}
                        </Text>
                        {item.close && <View style={styles.friendChip}>
                          <Ionicons name="star" size={11} color={GREEN} />
                          <Text style={styles.friendChipText}>Yakın</Text>
                        </View>}
                      </View>
                      <Text style={styles.meta} numberOfLines={1}>
                        @{item?.username || `user${item?.id}`}
                      </Text>
                      <Text style={styles.roleText}>{item?.role === "psychologist" ? "Psikolog" : "Kullanıcı"}</Text>
                    </View>

                    <TouchableOpacity
                      disabled={busy}
                      style={[styles.removeBtn, busy && styles.removeBtnBusy]}
                      onPress={() => removeItem(item.id, item.close)}
                      activeOpacity={0.86}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={GREEN} />
                      ) : (
                        <Text style={styles.removeText}>{item.close ? "Çıkar" : "Ekle"}</Text>
                      )}
                    </TouchableOpacity>
                  </TouchableOpacity>
                  {index < filtered.length - 1 ? <View style={styles.divider} /> : null}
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
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 0,
    paddingBottom: 0,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D8DDE7",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#121826",
  },
  headerPill: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 16,
  },
  heroCopy: {
    flex: 1,
    gap: 6,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#121826",
  },
  heroText: {
    fontSize: 14,
    lineHeight: 21,
    color: "#6B7280",
  },
  countBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#DCFCE7",
  },
  countBadgeText: {
    fontSize: 13,
    fontWeight: "800",
    color: GREEN,
  },
  searchBox: {
    height: 50,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#121826",
  },
  loader: {
    marginTop: 28,
  },
  emptyWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 46,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: "#F0FDF4",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    marginTop: 14,
    fontSize: 17,
    fontWeight: "800",
    color: "#121826",
  },
  emptyText: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
    color: "#6B7280",
  },
  list: {
    marginTop: 4,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EEF2F7",
    borderRadius: 24,
    overflow: "hidden",
  },
  itemWrap: {
    backgroundColor: "#FFFFFF",
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
  },
  avatarFallback: {
    width: 56,
    height: 56,
    borderRadius: 999,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 18,
    fontWeight: "800",
    color: GREEN,
  },
  userCopy: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  name: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "800",
    color: "#121826",
  },
  friendChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#F0FDF4",
  },
  friendChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: GREEN,
  },
  meta: {
    marginTop: 4,
    fontSize: 13,
    color: "#667085",
  },
  roleText: {
    marginTop: 3,
    fontSize: 12,
    color: "#98A2B3",
  },
  removeBtn: {
    minWidth: 76,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#DCFCE7",
    backgroundColor: "#F0FDF4",
    alignItems: "center",
    justifyContent: "center",
  },
  removeBtnBusy: {
    opacity: 0.85,
  },
  removeText: {
    fontSize: 12,
    fontWeight: "800",
    color: GREEN,
  },
  divider: {
    height: 1,
    marginLeft: 82,
    backgroundColor: "#F3F4F6",
  },
});
