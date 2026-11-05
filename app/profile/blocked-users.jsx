import { EMPTY_LAYOUT } from "../src/theme/emptyState";
import { router } from "expo-router";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import AppButton from "../components/AppButton";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";
import { API_CONFIG } from "../src/config/api";
import { getAvatarInitials } from "../src/lib/avatar";
import { EmptyState, PRIMARY, SearchField, SectionCard } from "./_settingsShared";

function toMediaUrl(raw) {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const cleaned = raw.replace(/^\/+/, "");
  return `${API_CONFIG.FRONT_URL}${cleaned.startsWith("storage/") ? cleaned : `storage/${cleaned}`}`;
}

function SkeletonBlock({ style, animatedStyle }) {
  return <Animated.View style={[styles.skeletonBlock, animatedStyle, style]} />;
}

export default function BlockedUsersScreen() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [items, setItems] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const skeletonPulse = useRef(new Animated.Value(0.55)).current;

  const skeletonAnimatedStyle = useMemo(() => ({ opacity: skeletonPulse }), [skeletonPulse]);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(skeletonPulse, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(skeletonPulse, {
          toValue: 0.55,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [skeletonPulse]);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const { data } = await apiClient.get("/user-blocks");
      setItems(Array.isArray(data) ? data : []);
    } catch {
      setItems([]);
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
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) => {
      const name = String(item?.name || "").toLowerCase();
      const username = String(item?.username || "").toLowerCase();
      return name.includes(term) || username.includes(term);
    });
  }, [items, query]);

  const unblock = async (targetId) => {
    if (!targetId || busyId) return;
    setBusyId(targetId);
    try {
      await apiClient.delete(`/users/${targetId}/block`);
      setItems((prev) => prev.filter((item) => String(item.id) !== String(targetId)));
      Alert.alert("Kaldırıldı", "Kullanıcının engeli kaldırıldı.");
    } catch {
      Alert.alert("Hata", "Engel kaldırılamadı.");
    } finally {
      setBusyId(null);
    }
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

  const renderSkeletonList = () => (
    <View style={styles.stack}>
      {Array.from({ length: 4 }).map((_, index) => (
        <SectionCard key={`blocked-skeleton-${index}`} style={styles.card}>
          <View style={styles.userRow}>
            <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonAvatar} />
            <View style={styles.skeletonBody}>
              <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonTitle} />
              <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonMeta} />
              <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonMetaShort} />
            </View>
            <SkeletonBlock animatedStyle={skeletonAnimatedStyle} style={styles.skeletonButton} />
          </View>
        </SectionCard>
      ))}
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Engellenen Kişiler"
          subtitle="Erişimini kapattıkların"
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
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={PRIMARY} />
        }
      >
        <SearchField value={query} onChangeText={setQuery} placeholder="İsim veya kullanıcı adı ara..." />

        <View style={styles.summaryRow}>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{items.length}</Text>
            <Text style={styles.summaryLabel}>Toplam engelli</Text>
          </SectionCard>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{filtered.length}</Text>
            <Text style={styles.summaryLabel}>Listelenen</Text>
          </SectionCard>
        </View>

        {loading ? (
          renderSkeletonList()
        ) : filtered.length === 0 ? (
          <SectionCard style={styles.emptyCard}>
            <EmptyState
              icon="block"
              title={query.trim() ? "Sonuç bulunamadı" : "Engellenen kullanıcı yok"}
              text={
                query.trim()
                  ? "Farklı bir arama deneyebilir veya tüm engellenen listene geri dönebilirsin."
                  : "Engellediğin kullanıcılar burada düzenli şekilde listelenecek."
              }
              containerStyle={styles.emptyState}
              iconWrapStyle={styles.emptyStateIcon}
            />
          </SectionCard>
        ) : (
          <View style={styles.stack}>
            {filtered.map((item) => {
              const avatar = toMediaUrl(item?.profile_image || item?.avatar_url);
              const initials = getAvatarInitials(item?.name || item?.username || "Kullanıcı");
              return (
                <SectionCard key={String(item.id)} style={styles.card}>
                  <TouchableOpacity activeOpacity={0.9} style={styles.userRow} onPress={() => openProfile(item)}>
                    {avatar ? (
                      <Image source={{ uri: avatar }} style={styles.avatar} />
                    ) : (
                      <View style={styles.avatarFallback}>
                        <Text style={styles.avatarText}>{initials}</Text>
                      </View>
                    )}
                    <View style={styles.userBody}>
                      <Text style={styles.name}>{item?.name || "Kullanıcı"}</Text>
                      <Text style={styles.meta}>@{item?.username || `user${item?.id}`}</Text>
                      <Text style={styles.meta}>{item?.role === "psychologist" ? "Psikolog" : "Kullanıcı"}</Text>
                    </View>
                    <AppButton
                      title="Engeli Kaldır"
                      variant="soft"
                      size="sm"
                      loading={busyId === item.id}
                      style={styles.unblockButton}
                      onPress={() => unblock(item.id)}
                    />
                  </TouchableOpacity>
                </SectionCard>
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
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: "900",
    color: "#111827",
  },
  summaryLabel: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: "#7C8798",
    textAlign: "center",
  },
  stack: {
    gap: 12,
  },
  card: {
    padding: 14,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#E2E8F0",
  },
  avatarFallback: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F1D8CB",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: PRIMARY,
    fontWeight: "800",
    fontSize: 16,
  },
  userBody: {
    flex: 1,
  },
  name: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  meta: {
    marginTop: 2,
    fontSize: 12,
    color: "#64748B",
  },
  unblockButton: {
    minWidth: 118,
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
  skeletonBlock: {
    backgroundColor: "#E9EDF3",
    borderRadius: 12,
  },
  skeletonAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  skeletonBody: {
    flex: 1,
    gap: 8,
  },
  skeletonTitle: {
    width: "58%",
    height: 13,
    borderRadius: 999,
  },
  skeletonMeta: {
    width: "42%",
    height: 11,
    borderRadius: 999,
  },
  skeletonMetaShort: {
    width: "34%",
    height: 11,
    borderRadius: 999,
  },
  skeletonButton: {
    width: 118,
    height: 34,
    borderRadius: 12,
  },
});
