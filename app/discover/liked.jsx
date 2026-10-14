import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";
import { API_CONFIG } from "../src/config/api";
import { getPostCategoryLabel } from "../src/lib/postClassification";

const resolveAvatarUrl = (user) => {
  const raw = user?.profile_image || user?.avatar_url;
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  return `${API_CONFIG.FRONT_URL}${String(raw).replace(/^\/?/, "")}`;
};

const BG = "#F6F7F9";
const PRIMARY = "#A34A38";
const CATEGORIES = ["Hepsi", "Düşünceler", "Şiirler", "Gönderiler", "Kitap Notları", "Ses"];

const normalizeList = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  const keys = ["items", "data", "results", "posts"];
  for (const key of keys) {
    if (Array.isArray(raw?.[key])) return raw[key];
  }
  return [];
};

const formatCompact = (n) => {
  const value = Number(n || 0);
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(".0", "")}k`;
  return String(value);
};

export default function DiscoverLikedScreen() {
  const [activeCategory, setActiveCategory] = useState(0);
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const { data } = await apiClient.get("/posts", {
          params: { per_page: 40, feed_scope: "discover", public_only: 1 },
        });
        const normalized = normalizeList(data)
          .filter((post) => {
            const hasId = post?.id !== undefined && post?.id !== null;
            const hasUser = Boolean(post?.user?.id || post?.user?.name);
            const hasContent =
              Boolean(String(post?.caption || "").trim()) ||
              Boolean(String(post?.title || "").trim()) ||
              (Array.isArray(post?.media) && post.media.length > 0);
            return hasId && hasUser && hasContent;
          })
          .map((post) => ({
            ...post,
            category: getPostCategoryLabel(post),
          }))
          .sort((a, b) => Number(b?.likes_count || 0) - Number(a?.likes_count || 0));
        if (mounted) setPosts(normalized);
      } catch {
        if (mounted) setPosts([]);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (activeCategory === 0) return posts;
    return posts.filter((item) => item.category === CATEGORIES[activeCategory]);
  }, [activeCategory, posts]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.container}>
        <AppHeader title="En Çok Beğenilenler" showBack onBackPress={() => router.back()} backgroundColor="#FFFFFF" />

        <View style={styles.tabsWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
            {CATEGORIES.map((category, index) => (
              <TouchableOpacity
                key={category}
                onPress={() => setActiveCategory(index)}
                style={[styles.tabBtn, activeCategory === index ? styles.tabBtnActive : null]}
              >
                <Text style={[styles.tabText, activeCategory === index ? styles.tabTextActive : null]}>
                  {category}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={PRIMARY} />
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            {filtered.map((item) => (
              <TouchableOpacity
                key={String(item.id)}
                activeOpacity={0.88}
                onPress={() => router.push({ pathname: "/post/detail", params: { id: String(item.id) } })}
                style={styles.card}
              >
                <View style={styles.cardHeader}>
                  {resolveAvatarUrl(item?.user) ? (
                    <Image
                      source={{ uri: resolveAvatarUrl(item?.user) }}
                      style={styles.avatar}
                    />
                  ) : (
                    <View style={[styles.avatar, { backgroundColor: `${PRIMARY}18` }]}>
                      <Text style={styles.avatarText}>
                        {String(item?.user?.name || "K").slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{item?.user?.name || "Kullanıcı"}</Text>
                    <Text style={styles.role}>{item?.category}</Text>
                  </View>
                  <View style={styles.typePill}>
                    <Text style={styles.typePillText}>{item?.category}</Text>
                  </View>
                </View>

                {item?.title ? <Text style={styles.title}>{item.title}</Text> : null}
                <Text style={styles.body} numberOfLines={3}>
                  {item?.caption || "İçerik detayını görmek için dokun."}
                </Text>

                <View style={styles.cardFooter}>
                  <View style={styles.metricsRow}>
                    <View style={styles.metric}>
                      <MaterialIcons name="favorite" size={18} color={PRIMARY} />
                      <Text style={styles.metricStrong}>{formatCompact(item?.likes_count)}</Text>
                    </View>
                    <View style={styles.metric}>
                      <MaterialIcons name="chat-bubble-outline" size={16} color="#94a3b8" />
                      <Text style={styles.metricText}>{Number(item?.comments_count || 0)}</Text>
                    </View>
                  </View>
                  <View style={styles.readBtn}>
                    <Text style={styles.readBtnText}>Devamını Oku</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}

            {!filtered.length ? (
              <View style={styles.centerState}>
                <MaterialIcons name="favorite-border" size={52} color="#CBD5E1" />
                <Text style={styles.emptyTitle}>Henüz içerik yok</Text>
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  container: { flex: 1, backgroundColor: BG },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
  },
  tabsWrap: {
    borderBottomWidth: 1,
    borderBottomColor: `${PRIMARY}15`,
  },
  tabsRow: {
    paddingHorizontal: 16,
  },
  tabBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabBtnActive: {
    borderBottomColor: PRIMARY,
  },
  tabText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#94a3b8",
  },
  tabTextActive: {
    color: PRIMARY,
    fontWeight: "700",
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: `${PRIMARY}08`,
    padding: 16,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "800",
  },
  name: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1e293b",
  },
  role: {
    fontSize: 10,
    color: "#94a3b8",
    marginTop: 1,
  },
  typePill: {
    backgroundColor: `${PRIMARY}12`,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  typePillText: {
    fontSize: 9,
    fontWeight: "800",
    color: PRIMARY,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    marginBottom: 6,
  },
  body: {
    fontSize: 13,
    color: "#64748b",
    lineHeight: 20,
    marginBottom: 14,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  metric: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metricStrong: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1e293b",
  },
  metricText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748b",
  },
  readBtn: {
    backgroundColor: PRIMARY,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 99,
  },
  readBtnText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#fff",
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  emptyTitle: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: "700",
    color: "#94a3b8",
  },
});
