import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import apiClient from "../src/lib/apiClient";
import { useFollowersQuery, useProfileQuery } from "../src/hooks/useAppQueries";
import { queryClient } from "../src/lib/queryClient";
import { API_CONFIG } from "../src/config/api";
import { queryKeys } from "../src/services/queryOptions";
import { EmptyState, SearchField, SectionCard, SettingsPage, PRIMARY } from "./_settingsShared";

function toMediaUrl(raw) {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const cleaned = raw.replace(/^\/+/, "");
  return `${API_CONFIG.FRONT_URL}${cleaned.startsWith("storage/") ? cleaned : `storage/${cleaned}`}`;
}

export default function FollowersScreen() {
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const { data: me, isLoading: profileLoading, refetch: refetchProfile } = useProfileQuery();
  const {
    data: items = [],
    isLoading: followersLoading,
    refetch: refetchFollowers,
  } = useFollowersQuery(me?.id);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) => {
      const name = String(item?.name || item?.full_name || "").toLowerCase();
      const username = String(item?.username || "").toLowerCase();
      return name.includes(term) || username.includes(term);
    });
  }, [items, query]);

  const removeFollower = async (targetId) => {
    if (!me?.id || !targetId || busyId) return;
    setBusyId(targetId);
    try {
      await apiClient.delete(`/users/${me.id}/followers/${targetId}`);
      queryClient.setQueryData(
        queryKeys.followers(me.id),
        items.filter((item) => String(item.id) !== String(targetId))
      );
    } catch {
      // ignore
    } finally {
      setBusyId(null);
    }
  };

  const openProfile = (item) => {
    if (!item?.id) return;
    if (String(item.id) === String(me?.id)) {
      router.push("/profile");
      return;
    }

    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(item.id),
        role: String(item.role || "user"),
        name: String(item.name || item.full_name || ""),
        profile_image: String(item.profile_image || ""),
        avatar_url: String(item.avatar_url || ""),
      },
    });
  };

  return (
    <SettingsPage
      title="Takipçilerim"
      refreshControl={
        <SnakeRefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await Promise.all([refetchProfile(), refetchFollowers()]);
            setRefreshing(false);
          }}
          tintColor={PRIMARY}
        />
      }
    >
      <SearchField value={query} onChangeText={setQuery} placeholder="İsim veya kullanıcı adı ara..." />

      {profileLoading || followersLoading ? (
        <SnakeLoader style={{ marginTop: 24 }} />
      ) : filtered.length === 0 ? (
        <EmptyState icon="group-off" title="Takipçi bulunamadı" text="Burada seni takip eden kullanıcılar görünecek." />
      ) : (
        <View style={{ gap: 12 }}>
          {filtered.map((item) => {
            const avatar = toMediaUrl(item?.profile_image || item?.avatar_url);
            return (
              <SectionCard key={String(item.id)} style={styles.card}>
                <TouchableOpacity
                  activeOpacity={0.9}
                  style={styles.userRow}
                  onPress={() => openProfile(item)}
                >
                  {avatar ? (
                    <Image source={{ uri: avatar }} style={styles.avatar} />
                  ) : (
                    <View style={styles.avatarFallback}>
                      <Text style={styles.avatarText}>{String(item?.name || "K").slice(0, 1).toLocaleUpperCase("tr-TR")}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{item?.name || item?.full_name || "Kullanıcı"}</Text>
                    <Text style={styles.meta}>@{item?.username || `user${item?.id}`}</Text>
                    <Text style={styles.meta}>{item?.role === "psychologist" ? "Psikolog" : "Kullanıcı"}</Text>
                  </View>
                  <TouchableOpacity
                    disabled={busyId === item.id}
                    style={styles.removeBtn}
                    onPress={() => removeFollower(item.id)}
                  >
                    {busyId === item.id ? <ActivityIndicator size="small" color="#64748B" /> : <Text style={styles.removeText}>Kaldır</Text>}
                  </TouchableOpacity>
                </TouchableOpacity>
              </SectionCard>
            );
          })}
        </View>
      )}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14 },
  userRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: "#E2E8F0" },
  avatarFallback: { width: 52, height: 52, borderRadius: 26, backgroundColor: `${PRIMARY}18`, alignItems: "center", justifyContent: "center" },
  avatarText: { color: PRIMARY, fontWeight: "800", fontSize: 18 },
  name: { fontSize: 14, fontWeight: "800", color: "#0F172A" },
  meta: { marginTop: 2, fontSize: 12, color: "#64748B" },
  removeBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: "#F1F5F9", minWidth: 78, alignItems: "center" },
  removeText: { color: "#475569", fontSize: 12, fontWeight: "700" },
});
