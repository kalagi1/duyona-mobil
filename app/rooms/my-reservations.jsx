import { backToSettings } from "../src/lib/settingsNavigation";
import { SETTINGS } from "../src/theme/settings";
import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const BORDER = SETTINGS.border;
const TEXT = SETTINGS.text;
const TEXT_MUTED = SETTINGS.textSoft;

const formatWhen = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleString("tr-TR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return d.toString();
  }
};

export default function MyReservationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const res = await apiClient.get("/rooms/reservations");
      setItems(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(
        err?.response?.status === 404
          ? "Bu özellik henüz sunucuda aktif değil."
          : err?.response?.data?.message || "Rezervasyonlar yüklenemedi."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const cancel = (item) => {
    Alert.alert("Yer ayırtmayı iptal et", `"${item.room_title}" için ayırdığın yer boşaltılacak.`, [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "İptal Et",
        style: "destructive",
        onPress: async () => {
          setBusyId(item.room_id);
          try {
            await apiClient.delete(`/rooms/${item.room_id}/reservation`);
            setItems((prev) => prev.filter((r) => r.room_id !== item.room_id));
          } catch (err) {
            Alert.alert("Hata", err?.response?.data?.message || "İptal edilemedi.");
          } finally {
            setBusyId("");
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader
        title="Rezervasyonlarım"
        subtitle="Yer ayırttığın odalar"
        showBack
        onBackPress={backToSettings}
        centerTitle={false}
        backgroundColor="#FFFFFF"
      />

      {loading ? (
        <View style={styles.center}>
          <SnakeLoader />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={36} color="#94A3B8" />
          <Text style={styles.emptyText}>{error}</Text>
        </View>
      ) : (
        <FlatList
          contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
          data={items}
          keyExtractor={(item) => String(item.room_id)}
          contentContainerStyle={[SETTINGS.content, { paddingBottom: insets.bottom + 24 }]}
          refreshControl={
            <SnakeRefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={PRIMARY}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="bookmark-outline" size={40} color="#94A3B8" />
              <Text style={styles.emptyText}>Henüz yer ayırttığın bir oda yok.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.88}
              style={styles.card}
              onPress={() => router.push(`/rooms/${item.room_id}`)}
            >
              <Text style={styles.title} numberOfLines={2}>
                {item.room_title}
              </Text>
              {item.creator_name ? <Text style={styles.meta}>{item.creator_name}</Text> : null}
              <View style={styles.row}>
                <Ionicons name="calendar-outline" size={15} color={PRIMARY} />
                <Text style={styles.when}>{formatWhen(item.scheduled_at)}</Text>
              </View>
              <TouchableOpacity
                style={styles.cancelBtn}
                disabled={busyId === item.room_id}
                onPress={event => { event.stopPropagation(); cancel(item); }}
              >
                <Text style={styles.cancelText}>Yer Ayırtmayı İptal Et</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  center: { alignItems: "center", justifyContent: "center", paddingVertical: 64, paddingHorizontal: 24, gap: 12 },
  emptyText: { fontSize: 14, color: TEXT_MUTED, textAlign: "center" , ...EMPTY_DESCRIPTION },
  card: { ...SETTINGS.card, marginBottom: 12 },
  title: { fontSize: 17, lineHeight: 24, fontWeight: "600", color: TEXT },
  meta: { fontSize: 12, color: TEXT_MUTED, marginTop: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: SETTINGS.surface },
  when: { flex: 1, fontSize: 12, lineHeight: 18, fontWeight: "500", color: TEXT },
  cancelBtn: { minHeight: 44, marginTop: 12, alignItems: "center", justifyContent: "center", paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: BORDER, backgroundColor: "#FFFFFF" },
  cancelText: { fontSize: 13, fontWeight: "700", color: "#EF4444" },
});
