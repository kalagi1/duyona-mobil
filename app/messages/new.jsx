import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import SearchInput from "../components/SearchInput";
import {
  fetchCurrentUser,
  fetchFollowingUsers,
  openOrCreateConversation,
} from "../src/services/directMessages";
import AppHeader from "../components/AppHeader";

const PRIMARY = "#A34A38";

const roleLabel = (role) => {
  const value = String(role || "").toLowerCase();
  if (value === "psychologist") return "Uzman";
  if (value === "doctor") return "Doktor";
  if (value === "support") return "Destek";
  return "Kullanıcı";
};

const inferType = (user) => {
  const role = String(user?.role || "").toLowerCase();
  const name = String(user?.name || "").toLowerCase();
  if (role.includes("psychologist") || role.includes("psikolog") || name.startsWith("psk.") || name.startsWith("dr.")) {
    return "psikolog";
  }
  if (role.includes("support") || name.includes("destek")) {
    return "destek";
  }
  return "kullanici";
};

const getInitials = (name) => {
  const cleaned = String(name || "K")
    .replace(/Dr\.\s*|Psk\.\s*/gi, "")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (parts[0]?.[0] || "K").toUpperCase();
};

const avatarColorFor = (type, index) => {
  const palette = ["#0EA5E9", "#8B5CF6", "#EC4899", "#F59E0B", "#10B981", "#6366F1"];
  if (type === "psikolog") return PRIMARY;
  if (type === "destek") return "#6366F1";
  return palette[index % palette.length];
};

function UserRow({ item, index, busy, onPress }) {
  const type = inferType(item);
  const avatarColor = avatarColorFor(type, index + 2);
  const isOnline = Boolean(item?.is_online || item?.isOnline);

  return (
    <TouchableOpacity activeOpacity={0.55} onPress={onPress} style={styles.userRow}>
      <View style={styles.userAvatarBox}>
        {item?.avatar_url ? (
          <Image source={{ uri: item.avatar_url }} style={styles.userAvatarImage} />
        ) : (
          <View style={[styles.userAvatarFallback, { backgroundColor: avatarColor }]}>
            {type === "destek" ? (
              <MaterialIcons name="support-agent" size={25} color="#fff" />
            ) : (
              <Text style={styles.userAvatarInitials}>{getInitials(item?.name)}</Text>
            )}
          </View>
        )}
        {isOnline ? <View style={styles.userOnlineDot} /> : null}
      </View>

      <View style={styles.userBody}>
        <View style={styles.userTop}>
          <Text style={styles.userName} numberOfLines={1}>
            {item?.name || "Kullanıcı"}
          </Text>
        </View>
        <View style={styles.userBottom}>
          <Text style={styles.userMeta} numberOfLines={1}>
            {roleLabel(item?.role)}
            {isOnline ? " • Çevrimiçi" : ""}
          </Text>
        </View>
      </View>

      {busy ? (
        <ActivityIndicator size="small" color={PRIMARY} />
      ) : (
        <MaterialIcons name="chevron-right" size={18} color="#D1D5DB" style={{ marginLeft: 4 }} />
      )}
    </TouchableOpacity>
  );
}

export default function NewMessageScreen() {
  const insets = useSafeAreaInsets();
  const [me, setMe] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creatingForUserId, setCreatingForUserId] = useState("");
  const searchRef = useRef(null);
  const loadingRef = useRef(false);

  const loadUsers = useCallback(async (silent = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    if (!silent) setLoading(true);
    try {
      const currentUser = await fetchCurrentUser();
      setMe(currentUser);
      const list = await fetchFollowingUsers(currentUser?.id);
      const normalized = Array.isArray(list)
        ? list.filter((item) => String(item?.id || "") !== String(currentUser?.id || ""))
        : [];
      normalized.sort((a, b) => {
        const aOnline = Number(Boolean(a?.is_online || a?.isOnline));
        const bOnline = Number(Boolean(b?.is_online || b?.isOnline));
        if (aOnline !== bOnline) return bOnline - aOnline;
        return String(a?.name || "").localeCompare(String(b?.name || ""), "tr");
      });
      setUsers(normalized);
    } catch {
      setUsers([]);
    } finally {
      loadingRef.current = false;
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadUsers(false);
      return undefined;
    }, [loadUsers])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadUsers(true);
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((item) => {
      const name = String(item?.name || "").toLowerCase();
      const username = String(item?.username || "").toLowerCase();
      const role = String(roleLabel(item?.role) || "").toLowerCase();
      return name.includes(q) || username.includes(q) || role.includes(q);
    });
  }, [search, users]);

  const psychologistUsers = useMemo(
    () => filteredUsers.filter((item) => inferType(item) === "psikolog"),
    [filteredUsers]
  );
  const otherUsers = useMemo(
    () => filteredUsers.filter((item) => inferType(item) !== "psikolog"),
    [filteredUsers]
  );

  const onSelectUser = async (item) => {
    if (!item?.id || creatingForUserId) return;
    setCreatingForUserId(String(item.id));
    try {
      const currentUser = me || (await fetchCurrentUser());
      const conversation = await openOrCreateConversation({
        myUserId: currentUser?.id,
        targetUser: item,
      });
      router.push({
        pathname: "/messages/chat",
        params: {
          conversationId: String(conversation?.id || ""),
          targetUserId: String(item.id),
          targetName: String(item.name || "Kullanıcı"),
          targetAvatar: String(item.avatar_url || item.profile_image || ""),
          myUserId: String(currentUser?.id || ""),
          targetOnline: item?.is_online || item?.isOnline ? "1" : "0",
        },
      });
    } finally {
      setCreatingForUserId("");
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.container}>
        <AppHeader
          title="Yeni Mesaj"
          showBack
          onBackPress={() => router.back()}
          rightContent={
            <AppHeader.IconButton
              icon={searchOpen ? "close" : "search-outline"}
              onPress={() => {
                setSearchOpen((prev) => {
                  const next = !prev;
                  if (!next) setSearch("");
                  if (next) {
                    setTimeout(() => searchRef.current?.focus?.(), 120);
                  }
                  return next;
                });
              }}
              style={searchOpen ? styles.headerIconBtnActive : null}
              color={searchOpen ? "#FFFFFF" : "#6B7280"}
              chromeless
            />
          }
        />

        {searchOpen ? (
          <SearchInput
            inputRef={searchRef}
            value={search}
            onChangeText={setSearch}
            placeholder="Kişi veya uzman ara..."
            containerStyle={styles.searchWrapOuter}
            fieldStyle={styles.searchWrap}
          />
        ) : null}

        {loading ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={PRIMARY} />
        ) : (
          <ScrollView
            style={styles.list}
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 20 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[PRIMARY]}
                tintColor={PRIMARY}
              />
            }
            alwaysBounceVertical
          >
            {filteredUsers.length === 0 ? (
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconBox}>
                  <MaterialIcons
                    name={search.trim() ? "search-off" : "person-search"}
                    size={32}
                    color="#D1D5DB"
                  />
                </View>
                <Text style={styles.emptyTitle}>
                  {search.trim() ? "Sonuç bulunamadı" : "Takip edilen kişi yok"}
                </Text>
                <Text style={styles.emptySub}>
                  {search.trim()
                    ? "Farklı bir arama deneyin"
                    : "Yeni mesaj başlatmak için önce birini takip etmelisin."}
                </Text>
              </View>
            ) : (
              <>
                {psychologistUsers.length > 0 ? (
                  <>
                    <View style={styles.sectionHeader}>
                      <MaterialIcons name="verified-user" size={13} color="#9CA3AF" />
                      <Text style={styles.sectionHeaderText}>Uzmanlar</Text>
                    </View>
                    {psychologistUsers.map((item, index) => (
                      <UserRow
                        key={`psych-${item.id}`}
                        item={item}
                        index={index}
                        busy={creatingForUserId === String(item?.id || "")}
                        onPress={() => onSelectUser(item)}
                      />
                    ))}
                    {otherUsers.length > 0 ? <View style={styles.sectionDivider} /> : null}
                  </>
                ) : null}

                {otherUsers.length > 0 ? (
                  <>
                    {psychologistUsers.length > 0 ? (
                      <View style={styles.sectionHeader}>
                        <MaterialIcons name="chat" size={13} color="#9CA3AF" />
                        <Text style={styles.sectionHeaderText}>Tüm Kişiler</Text>
                      </View>
                    ) : null}
                    {otherUsers.map((item, index) => (
                      <UserRow
                        key={`user-${item.id}`}
                        item={item}
                        index={index + psychologistUsers.length}
                        busy={creatingForUserId === String(item?.id || "")}
                        onPress={() => onSelectUser(item)}
                      />
                    ))}
                  </>
                ) : null}
              </>
            )}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff" },
  container: { flex: 1, backgroundColor: "#fff" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#F0F0F0",
  },
  backBtn: {
    padding: 4,
    marginRight: 10,
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#1F2937",
    letterSpacing: -0.5,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#F5F5F5",
    justifyContent: "center",
    alignItems: "center",
  },
  headerIconBtnActive: {
    backgroundColor: PRIMARY,
  },
  searchWrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#F0F0F0",
  },
  searchWrapOuter: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 15,
    color: "#1F2937",
  },
  list: {
    flex: 1,
    backgroundColor: "#fff",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 6,
    gap: 6,
  },
  sectionHeaderText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#9CA3AF",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: "#F3F4F6",
    marginHorizontal: 20,
    marginVertical: 4,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  userAvatarBox: {
    position: "relative",
  },
  userAvatarFallback: {
    width: 54,
    height: 54,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  userAvatarImage: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: "#E5E7EB",
  },
  userAvatarInitials: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  userOnlineDot: {
    position: "absolute",
    bottom: -1,
    right: -1,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: "#22C55E",
    borderWidth: 2.5,
    borderColor: "#fff",
  },
  userVerifiedBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: PRIMARY,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  userBody: {
    flex: 1,
    marginLeft: 14,
  },
  userTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  userName: {
    fontSize: 15.5,
    fontWeight: "700",
    color: "#1F2937",
    flex: 1,
    marginRight: 8,
  },
  userBottom: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  userMeta: {
    flex: 1,
    fontSize: 13.5,
    color: "#6B7280",
    fontWeight: "500",
    lineHeight: 19,
  },
  emptyBox: {
    alignItems: "center",
    paddingTop: 80,
  },
  emptyIconBox: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: "#F5F5F5",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    color: "#6B7280",
    fontSize: 16,
    fontWeight: "600",
  },
  emptySub: {
    color: "#9CA3AF",
    fontSize: 13,
    marginTop: 4,
    textAlign: "center",
    paddingHorizontal: 24,
  },
});
