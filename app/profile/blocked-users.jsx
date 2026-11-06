import { backToSettings } from "../src/lib/settingsNavigation";
import { SETTINGS } from "../src/theme/settings";
import { EMPTY_LAYOUT } from "../src/theme/emptyState";
import { router } from "expo-router";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { useCallback, useEffect, useMemo, useState } from "react";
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
  const [skeletonPulse] = useState(() => new Animated.Value(0.55));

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
    <SafeAreaView style={styles.screen} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Engellenen Kişiler"
          subtitle="Erişimini kapattıkların"
          showBack
          onBackPress={backToSettings}
          centerTitle={false}
          bordered={false}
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
  screen: SETTINGS.page,
  headerShell: SETTINGS.headerShell,
  headerIconButton: { borderWidth: 0, backgroundColor: SETTINGS.surface },
  headerTitle: SETTINGS.headerTitle,
  headerSubtitle: SETTINGS.headerSubtitle,
  scrollContent: { ...SETTINGS.content, paddingBottom: 36, gap: 16 },
  summaryRow: { flexDirection: "row", borderRadius: SETTINGS.radius, overflow: "hidden" },
  summaryCard: { flex: 1, borderWidth: 0, borderRadius: 0, backgroundColor: SETTINGS.surface, paddingVertical: 12, paddingHorizontal: 10, alignItems: "flex-start", justifyContent: "center" },
  summaryValue: { ...SETTINGS.label, fontSize: 16 },
  summaryLabel: { ...SETTINGS.caption, marginTop: 3 },
  stack: { gap: 0 },
  card: { borderWidth: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: SETTINGS.border, borderRadius: 0, paddingHorizontal: 0, paddingVertical: 16 },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: SETTINGS.surface },
  avatarFallback: { width: 44, height: 44, borderRadius: 22, backgroundColor: SETTINGS.surface, alignItems: "center", justifyContent: "center" },
  avatarText: {
    color: PRIMARY,
    fontWeight: "600",
    fontSize: 16,
  },
  userBody: {
    flex: 1,
  },
  name: SETTINGS.label,
  meta: SETTINGS.caption,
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
