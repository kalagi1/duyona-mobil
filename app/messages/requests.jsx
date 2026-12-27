import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AvatarWithFallback from "../components/AvatarWithFallback";
import AppHeader from "../components/AppHeader";
import SearchInput from "../components/SearchInput";
import {
  deleteConversation,
  fetchConversationRequests,
  fetchCurrentUser,
  formatMessageTime,
} from "../src/services/directMessages";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF"; // mesajlar ekraniyla ayni zemin

export default function MessageRequestsScreen() {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const loadingRequestsRef = useRef(false);
  const lastRequestsLoadAtRef = useRef(0);

  const loadRequests = useCallback(async (silent = false) => {
    const now = Date.now();
    if (loadingRequestsRef.current) {
      setRefreshing(false);
      return;
    }
    if (!silent && now - lastRequestsLoadAtRef.current < 1500) {
      setRefreshing(false);
      return;
    }
    loadingRequestsRef.current = true;
    lastRequestsLoadAtRef.current = now;
    if (!silent) setLoading(true);
    try {
      const currentUser = await fetchCurrentUser();
      setMe((prev) => {
        if (!currentUser?.id) return prev;
        return String(prev?.id || "") === String(currentUser.id) ? prev : currentUser;
      });
      const list = await fetchConversationRequests(currentUser?.id);
      setRequests(Array.isArray(list) ? list : []);
      setLoadError(false);
    } catch {
      // eldeki liste korunur, "istek yok" gibi yaniltici bos ekran gosterilmez
      setLoadError(true);
    } finally {
      loadingRequestsRef.current = false;
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadRequests(false);
      // Bu ekran acildi = istekler goruldu (mesajlar ekranindaki nokta soner)
      AsyncStorage.setItem("dm_requests_seen_at", String(Date.now())).catch(() => {});
      return undefined;
    }, [loadRequests])
  );

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter((item) => {
      const name = String(item?.participant?.name || "").toLowerCase();
      const username = String(item?.participant?.username || "").toLowerCase();
      const lastMsg = String(item?.lastMessage || "").toLowerCase();
      return name.includes(q) || username.includes(q) || lastMsg.includes(q);
    });
  }, [search, requests]);

  const openChat = (item) => {
    if (!item?.id || !item?.participant?.id) return;
    router.push({
      pathname: "/messages/chat",
      params: {
        conversationId: String(item.id),
        targetUserId: String(item.participant.id),
        targetName: String(item.participant.name || "Kullanıcı"),
        targetAvatar: String(item.participant.avatar_url || item.participant.profile_image || ""),
        myUserId: String(me?.id || ""),
        targetOnline: item?.isOnline ? "1" : "0",
      },
    });
  };

  const rejectRequest = (item) => {
    Alert.alert(
      "İsteği sil",
      `${item?.participant?.name || "Kullanıcı"} kişisinin mesaj isteği silinsin mi?`,
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Sil",
          style: "destructive",
          onPress: async () => {
            try {
              const ok = await deleteConversation(item.id);
              if (!ok) throw new Error("delete_failed");
              setRequests((prev) => prev.filter((req) => String(req?.id) !== String(item.id)));
            } catch {
              Alert.alert("Silinemedi", "İstek şu an silinemedi. Lütfen tekrar dene.");
            }
          },
        },
      ],
    );
  };

  const renderRequest = ({ item }) => {
    const avatarUri =
      item?.participant?.avatar_url || item?.participant?.profile_image || null;

    return (
      <TouchableOpacity onPress={() => openChat(item)} style={styles.row} activeOpacity={0.92}>
        <AvatarWithFallback
          uri={avatarUri}
          label={item?.participant?.name || "Kullanıcı"}
          style={styles.avatar}
        />
        <View style={styles.rowBody}>
          <Text style={styles.name} numberOfLines={1}>
            {item?.participant?.name || "Kullanıcı"}
          </Text>
          <Text style={styles.preview} numberOfLines={1}>
            {item?.lastMessage || "Mesaj isteği"}
          </Text>
        </View>
        <View style={styles.rowRight}>
          <Text style={styles.time}>{formatMessageTime(item?.lastMessageAt)}</Text>
          <TouchableOpacity
            onPress={() => rejectRequest(item)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={styles.rejectBtn}
          >
            <Text style={styles.rejectText}>Sil</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.container}>
        <AppHeader title="İstekler" showBack onBackPress={() => router.back()} backgroundColor={BG} />

        <Text style={styles.infoText}>
          Tanımadığın kişilerden gelen mesajlar burada toplanır. Yanıt yazarsan istek sohbetlerine taşınır.
        </Text>

        <SearchInput
          value={search}
          onChangeText={setSearch}
          placeholder="İsteklerde ara..."
          containerStyle={[styles.searchWrapOuter, { paddingTop: 6 }]}
        />

        {loading ? (
          <SnakeLoader style={{ marginTop: 24 }} />
        ) : (
          <FlatList
            data={filteredRequests}
            keyExtractor={(item) => `req-${item.id}`}
            renderItem={renderRequest}
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
            refreshControl={
              <SnakeRefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  loadRequests(true);
                }}
                colors={[PRIMARY]}
                tintColor={PRIMARY}
              />
            }
            ListEmptyComponent={
              loadError && requests.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>İstekler yüklenemedi</Text>
                  <Text style={styles.emptySub}>Aşağı çekip tekrar deneyebilirsin.</Text>
                  <TouchableOpacity style={styles.retryBtn} onPress={() => loadRequests(false)}>
                    <Text style={styles.retryBtnText}>Tekrar Dene</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>
                    {search.trim() ? "Sonuç bulunamadı" : "Mesaj isteği yok"}
                  </Text>
                  <Text style={styles.emptySub}>
                    {search.trim()
                      ? "Farklı bir arama deneyebilirsin."
                      : "Yeni istek geldiğinde burada görünecek."}
                  </Text>
                </View>
              )
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  container: { flex: 1, backgroundColor: BG },
  searchWrap: {
    marginTop: 6,
    backgroundColor: "#F3F4F6",
    borderRadius: 14,
  },
  searchWrapOuter: {
    marginBottom: 8,
    paddingHorizontal: 16,
  },
  infoText: {
    marginTop: 10,
    marginBottom: 2,
    paddingHorizontal: 18,
    fontSize: 12,
    lineHeight: 17,
    color: "#7B879B",
  },
  rowRight: { alignItems: "flex-end", gap: 6 },
  rejectBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: "#FEF2F2" },
  rejectText: { fontSize: 12, fontWeight: "700", color: "#DC2626" },
  retryBtn: { marginTop: 16, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12, backgroundColor: PRIMARY },
  retryBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F3F5",
    paddingVertical: 13,
    paddingHorizontal: 16,
    gap: 12,
  },
  avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: "#E5E7EB" },
  rowBody: { flex: 1 },
  name: { color: "#17243A", fontSize: 16, fontWeight: "700" },
  preview: { color: "#55657E", fontSize: 14, marginTop: 2 },
  time: { fontSize: 13, color: "#8C9AB0", fontWeight: "600" },
  emptyBox: { marginTop: 48, alignItems: "center", paddingHorizontal: 20 , ...EMPTY_LAYOUT },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: "#17243A" , ...EMPTY_TITLE },
  emptySub: { fontSize: 12, color: "#7B879B", marginTop: 6, textAlign: "center" , ...EMPTY_DESCRIPTION },
});
