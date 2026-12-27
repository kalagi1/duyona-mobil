import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { MaterialIcons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { API_CONFIG } from "../src/config/api";
import { getAvatarInitials } from "../src/lib/avatar";
import apiClient from "../src/lib/apiClient";

const MAIN_COLOR = "#A34A38";
const BG = "#F8F8F8";

export const options = {
  headerShown: false,
};

export default function PsychologistReviewsScreen() {
  const params = useLocalSearchParams();
  const psychologistId = params?.id ? String(params.id) : null;
  const psychologistName = params?.name ? String(params.name) : "Uzman";
  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(0);

  const load = async () => {
    if (!psychologistId) return;
    setLoading(true);
    try {
      const [profileRes, reviewsRes] = await Promise.all([
        apiClient.get(`/psychologists/${psychologistId}`),
        apiClient.get(`/psychologists/${psychologistId}/reviews`),
      ]);
      setProfile(profileRes.data || null);
      setReviews(Array.isArray(reviewsRes.data) ? reviewsRes.data : []);
    } catch {
      setProfile(null);
      setReviews([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [psychologistId]);

  const score = Number(profile?.rating ?? 0);
  const reviewCount = Number(profile?.review_count ?? reviews.length ?? 0);
  const distribution = useMemo(() => {
    const total = Math.max(reviews.length, 1);
    return [5, 4, 3, 2, 1].map((star) => {
      const count = reviews.filter((item) => Number(item?.rating || 0) === star).length;
      return {
        star,
        percent: Math.round((count / total) * 100),
      };
    });
  }, [reviews]);

  const sortedReviews = useMemo(() => {
    const copy = [...reviews];
    if (filter === 1) {
      return copy.sort((a, b) => Number(b?.rating || 0) - Number(a?.rating || 0));
    }
    if (filter === 2) {
      return copy.sort((a, b) => Number(a?.rating || 0) - Number(b?.rating || 0));
    }
    return copy.sort((a, b) => new Date(b?.created_at || 0).getTime() - new Date(a?.created_at || 0).getTime());
  }, [reviews, filter]);

  const formatReviewDate = (value) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const diffMs = Date.now() - date.getTime();
    const diffDays = Math.max(0, Math.floor(diffMs / 86400000));
    if (diffDays === 0) return "Bugün";
    if (diffDays === 1) return "1 gün önce";
    if (diffDays < 30) return `${diffDays} gün önce`;
    return date.toLocaleDateString("tr-TR");
  };

  const avatarUrl = (item) => {
    const raw = item?.user?.profile_image || item?.user?.avatar_url;
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    return `${API_CONFIG.FRONT_URL}${raw.replace(/^\/?/, "")}`;
  };

  const filters = ["En Yeni", "En Yüksek", "En Düşük"];

  return (
    <SafeAreaView style={styles.screen} edges={["top","left","right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Danışan Yorumları" showBack onBackPress={() => router.back()} backgroundColor="#F8F8F8" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={<SnakeRefreshControl refreshing={loading} onRefresh={load} tintColor={MAIN_COLOR} />}
      >
        <View style={styles.summaryRow}>
          <View style={styles.summaryLeft}>
            <Text style={styles.summaryScore}>{score ? score.toFixed(1) : "0.0"}</Text>
            <View style={styles.summaryStars}>
              {[1, 2, 3, 4, 5].map((i) => (
                <MaterialIcons
                  key={i}
                  name={i <= Math.floor(score) ? "star" : i - 0.5 <= score ? "star-half" : "star-border"}
                  size={18}
                  color={MAIN_COLOR}
                />
              ))}
            </View>
            <Text style={styles.summaryCount}>{reviewCount} yorum</Text>
          </View>

          <View style={styles.summaryRight}>
            {distribution.map((item) => (
              <View key={item.star} style={styles.distributionRow}>
                <Text style={styles.distributionStar}>{item.star}</Text>
                <View style={styles.distributionTrack}>
                  <View style={[styles.distributionFill, { width: `${item.percent}%` }]} />
                </View>
                <Text style={styles.distributionPercent}>{item.percent}%</Text>
              </View>
            ))}
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {filters.map((item, index) => (
            <TouchableOpacity
              key={item}
              onPress={() => setFilter(index)}
              style={[styles.filterChip, filter === index && styles.filterChipActive]}
            >
              <Text style={[styles.filterChipText, filter === index && styles.filterChipTextActive]}>{item}</Text>
              {index === 0 ? (
                <MaterialIcons
                  name="expand-more"
                  size={16}
                  color={filter === index ? "#fff" : "#94A3B8"}
                />
              ) : null}
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.reviewStack}>
          {sortedReviews.length === 0 && !loading ? (
            <Text style={styles.emptyText}>{psychologistName} için henüz değerlendirme yok.</Text>
          ) : null}

          {sortedReviews.map((item) => {
            const uri = avatarUrl(item);
            const initials = getAvatarInitials(item?.user?.name || "A", "A");
            return (
              <View key={item.id} style={styles.reviewCard}>
                <View style={styles.reviewHeaderRow}>
                  <View style={styles.reviewUserRow}>
                    {uri ? (
                      <Image source={{ uri }} style={styles.reviewAvatar} />
                    ) : (
                      <View style={[styles.reviewAvatarFallback, item?.anonymous && styles.reviewAvatarAnon]}>
                        <Text style={styles.reviewAvatarInitial}>{initials}</Text>
                      </View>
                    )}
                    <View>
                      <Text style={styles.reviewName}>{item?.user?.name || "Kullanıcı"}</Text>
                      <Text style={styles.reviewDate}>{formatReviewDate(item?.created_at)}</Text>
                    </View>
                  </View>
                  <View style={styles.reviewStars}>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <MaterialIcons
                        key={`${item.id}-${i}`}
                        name={i <= Number(item?.rating || 0) ? "star" : "star-border"}
                        size={16}
                        color={MAIN_COLOR}
                      />
                    ))}
                  </View>
                </View>

                {item?.note ? <Text style={styles.reviewBody}>{item.note}</Text> : null}

                {Array.isArray(item?.tags) && item.tags.length > 0 ? (
                  <View style={styles.tagsRow}>
                    {item.tags.map((tag) => (
                      <View key={`${item.id}-${tag}`} style={styles.tagChip}>
                        <Text style={styles.tagChipText}>{tag}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  header: {
    backgroundColor: "#fff",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: `${MAIN_COLOR}18`,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
    color: "#1E293B",
  },
  headerSpacer: { width: 40 },
  content: { paddingBottom: 40 },
  summaryRow: {
    padding: 24,
    flexDirection: "row",
    gap: 24,
    alignItems: "flex-start",
  },
  summaryLeft: { gap: 6 },
  summaryScore: {
    fontSize: 52,
    fontWeight: "800",
    color: "#1E293B",
    lineHeight: 56,
  },
  summaryStars: { flexDirection: "row", gap: 2 },
  summaryCount: { fontSize: 13, color: "#94A3B8", fontWeight: "500", marginTop: 2 },
  summaryRight: { flex: 1, gap: 8 },
  distributionRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  distributionStar: { fontSize: 11, fontWeight: "700", color: "#64748B", width: 10 },
  distributionTrack: {
    flex: 1,
    height: 6,
    borderRadius: 4,
    backgroundColor: `${MAIN_COLOR}18`,
    overflow: "hidden",
  },
  distributionFill: { height: "100%", backgroundColor: MAIN_COLOR, borderRadius: 4 },
  distributionPercent: { fontSize: 11, color: "#94A3B8", width: 28, textAlign: "right" },
  filterRow: { paddingHorizontal: 20, gap: 10, paddingBottom: 12 },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: `${MAIN_COLOR}18`,
  },
  filterChipActive: {
    backgroundColor: MAIN_COLOR,
    borderColor: MAIN_COLOR,
  },
  filterChipText: { fontSize: 13, fontWeight: "600", color: "#475569" },
  filterChipTextActive: { color: "#fff" },
  reviewStack: { paddingHorizontal: 20, gap: 14 },
  reviewCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: `${MAIN_COLOR}08`,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  reviewHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  reviewUserRow: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1, marginRight: 12 },
  reviewAvatar: { width: 44, height: 44, borderRadius: 22 },
  reviewAvatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: `${MAIN_COLOR}22`,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: `${MAIN_COLOR}18`,
  },
  reviewAvatarAnon: {
    backgroundColor: "#F1F5F9",
  },
  reviewAvatarInitial: { fontSize: 16, fontWeight: "800", color: MAIN_COLOR },
  reviewName: { fontSize: 14, fontWeight: "700", color: "#1E293B" },
  reviewDate: { fontSize: 11, color: "#94A3B8", marginTop: 2 },
  reviewStars: { flexDirection: "row", gap: 1 },
  reviewBody: { fontSize: 14, color: "#475569", lineHeight: 22 },
  tagsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  tagChip: {
    backgroundColor: `${MAIN_COLOR}10`,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagChipText: { fontSize: 11, fontWeight: "700", color: MAIN_COLOR },
  emptyText: { fontSize: 14, color: "#94A3B8", textAlign: "center", marginTop: 24 , ...EMPTY_DESCRIPTION },
});
