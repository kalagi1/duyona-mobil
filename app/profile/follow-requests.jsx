import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { router } from "expo-router";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AvatarWithFallback from "../components/AvatarWithFallback";
import { API_CONFIG } from "../src/config/api";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";

function toMediaUrl(raw) {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const cleaned = raw.replace(/^\/+/, "");
  return `${API_CONFIG.FRONT_URL}${cleaned.startsWith("storage/") ? cleaned : `storage/${cleaned}`}`;
}

export default function FollowRequestsScreen() {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);

  const fetchItems = async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get("/follows/incoming");
      setItems(Array.isArray(data) ? data : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchItems();
    }, [])
  );

  const act = async (id, action) => {
    try {
      await apiClient.post(`/follows/${id}/${action}`);
      await fetchItems();
    } catch (error) {
      Alert.alert(
        "Takip isteği",
        error?.response?.data?.message ||
          "Takip isteği güncellenemedi. Lütfen tekrar deneyin."
      );
    }
  };

  const renderItem = ({ item }) => {
    const avatar = toMediaUrl(item?.follower?.profile_image || item?.follower?.avatar_url);
    return (
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.userRow}
          onPress={() =>
            router.push({
              pathname: "/appointment/detail",
              params: {
                id: String(item?.follower?.id || ""),
                role: String(item?.follower?.role || "user"),
              },
            })
          }
        >
          <AvatarWithFallback uri={avatar} label={item?.follower?.name || "Kullanıcı"} style={styles.avatar} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{item?.follower?.name || "Kullanıcı"}</Text>
            <Text style={styles.sub}>Takip isteği gönderdi</Text>
          </View>
        </TouchableOpacity>
        <View style={styles.actions}>
          <TouchableOpacity style={styles.rejectBtn} onPress={() => act(item.id, "reject")}>
            <Text style={styles.rejectText}>Reddet</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.acceptBtn} onPress={() => act(item.id, "accept")}>
            <Text style={styles.acceptText}>Kabul Et</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
      <AppHeader title="Takip İstekleri" showBack onBackPress={() => router.back()} backgroundColor="#F6F7F9" />

      {loading ? (
        <SnakeLoader style={{ marginTop: 20 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          ListEmptyComponent={<Text style={styles.empty}>Bekleyen takip isteği yok.</Text>}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F6F7F9" },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#EDEDED",
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F3F4F6",
  },
  title: { fontSize: 16, fontWeight: "700", color: "#1F2937" },
  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#EDEDED",
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  userRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#f1e7e3" },
  name: { fontSize: 14, fontWeight: "700", color: "#1f2937" },
  sub: { marginTop: 2, color: "#6b7280", fontSize: 12 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  rejectBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
  },
  rejectText: { color: "#4b5563", fontWeight: "700", fontSize: 12 },
  acceptBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: PRIMARY,
  },
  acceptText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  empty: { textAlign: "center", color: "#9CA3AF", marginTop: 40 , ...EMPTY_DESCRIPTION },
});
