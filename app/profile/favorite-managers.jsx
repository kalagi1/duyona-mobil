import { EMPTY_LAYOUT } from "../src/theme/emptyState";
import { MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { useFocusEffect } from "../src/lib/safeNavigation";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { EmptyState, PRIMARY, SectionCard } from "./_settingsShared";

const FAVORITE_MANAGERS_KEY = "@duyona_favorite_managers";

const getInitials = (name = "") => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "MY";
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase("tr-TR");
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase("tr-TR");
};

const AVATAR_COLORS = ["#8B5CF6", "#0EA5E9", "#F59E0B", "#EC4899", "#22C55E"];

export default function FavoriteManagersScreen() {
  const [favorites, setFavorites] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(FAVORITE_MANAGERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      setFavorites(
        Array.isArray(parsed)
          ? parsed.map((x) => String(x || "").trim()).filter(Boolean)
          : [],
      );
    } catch {
      setFavorites([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const removeFavorite = useCallback(async (name) => {
    setFavorites((prev) => {
      const next = prev.filter((entry) => entry !== name);
      AsyncStorage.setItem(FAVORITE_MANAGERS_KEY, JSON.stringify(next)).catch(
        () => {},
      );
      return next;
    });
  }, []);

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Favori Masa Yöneticileri"
          subtitle="Sık takip ettiklerin"
          showBack
          onBackPress={() => router.back()}
          centerTitle={false}
          bordered
          backgroundColor="#FFFFFF"
          iconButtonStyle={styles.headerIconButton}
          titleStyle={styles.headerTitle}
          subtitleStyle={styles.headerSubtitle}
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.summaryRow}>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{favorites.length}</Text>
            <Text style={styles.summaryLabel}>Favori yönetici</Text>
          </SectionCard>
          <SectionCard style={styles.summaryCard}>
            <MaterialIcons name="favorite" size={22} color={PRIMARY} />
            <Text style={styles.summaryLabel}>Hızlı erişim</Text>
          </SectionCard>
        </View>

        {loaded && favorites.length === 0 ? (
          <SectionCard style={styles.emptyCard}>
            <EmptyState
              icon="star-border"
              title="Henüz favori masa yöneticin yok"
              text="Bir odada masa yöneticisinin profil kartından kalp simgesine dokunarak favorilerine ekleyebilirsin."
              containerStyle={styles.emptyState}
              iconWrapStyle={styles.emptyStateIcon}
            />
          </SectionCard>
        ) : (
          <View style={styles.list}>
            {favorites.map((name, index) => (
              <View key={`${name}-${index}`} style={styles.row}>
                <View
                  style={[
                    styles.avatar,
                    {
                      backgroundColor: `${AVATAR_COLORS[index % AVATAR_COLORS.length]}22`,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.avatarText,
                      { color: AVATAR_COLORS[index % AVATAR_COLORS.length] },
                    ]}
                  >
                    {getInitials(name)}
                  </Text>
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={styles.rowMeta}>Masa Yöneticisi</Text>
                </View>
                <TouchableOpacity
                  style={styles.removeBtn}
                  onPress={() => removeFavorite(name)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons name="favorite" size={20} color={PRIMARY} />
                </TouchableOpacity>
              </View>
            ))}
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
    paddingTop: 8,
    paddingBottom: 0,
  },
  headerIconButton: {
    borderColor: "#DCE2EA",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#121826",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#8A94A6",
    marginTop: 2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 36,
  },
  summaryRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
  },
  summaryCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    gap: 4,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: "900",
    color: "#111827",
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#7C8798",
    textAlign: "center",
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EEF1F5",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 13,
    fontWeight: "800",
  },
  rowBody: {
    flex: 1,
  },
  rowName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1F2430",
  },
  rowMeta: {
    fontSize: 11,
    color: "#8A94A6",
    marginTop: 2,
  },
  removeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: `${PRIMARY}12`,
  },
  emptyCard: {
    padding: 10,
   ...EMPTY_LAYOUT },
  emptyState: {
    paddingVertical: 28,
    paddingHorizontal: 14,
   ...EMPTY_LAYOUT },
  emptyStateIcon: {
    backgroundColor: `${PRIMARY}12`,
   ...EMPTY_LAYOUT },
});
