import { MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import {
  deleteConversation,
  fetchConversations,
  fetchCurrentUser,
  formatMessageTime,
} from "../src/services/directMessages";
import AppHeader from "../components/AppHeader";

const PRIMARY = "#A34A38";
const ARCHIVED_KEY = "dm_archived_conversations";
const PINNED_KEY = "dm_pinned_conversations";

const getInitials = (name) => {
  const cleaned = String(name || "K")
    .replace(/Dr\.\s*|Psk\.\s*/gi, "")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (parts[0]?.[0] || "K").toUpperCase();
};

const inferConversationType = (item) => {
  const role = String(item?.participant?.role || "").toLowerCase();
  const name = String(item?.participant?.name || "").toLowerCase();
  if (role.includes("psychologist") || role.includes("psikolog") || name.startsWith("psk.") || name.startsWith("dr.")) {
    return "psikolog";
  }
  if (role.includes("support") || name.includes("destek")) {
    return "destek";
  }
  return "kullanici";
};

const avatarColorFor = (type, index) => {
  const palette = ["#0EA5E9", "#8B5CF6", "#EC4899", "#F59E0B", "#10B981", "#6366F1"];
  if (type === "psikolog") return PRIMARY;
  if (type === "destek") return "#6366F1";
  return palette[index % palette.length];
};

function ArchivedRow({ item, index, pinned, onPress, onLongPress }) {
  const unread = Number(item?.unreadCount || 0) > 0;
  const type = inferConversationType(item);
  const avatarColor = avatarColorFor(type, index + 2);

  return (
    <TouchableOpacity activeOpacity={0.55} onPress={onPress} onLongPress={onLongPress} delayLongPress={400} style={styles.row}>
      <View style={styles.rowAvatarBox}>
        {item?.participant?.avatar_url ? (
          <Image source={{ uri: item.participant.avatar_url }} style={styles.rowAvatarImage} />
        ) : (
          <View style={[styles.rowAvatarFallback, { backgroundColor: avatarColor }]}>
            {type === "destek" ? (
              <MaterialIcons name="support-agent" size={25} color="#fff" />
            ) : (
              <Text style={styles.rowAvatarInitials}>{getInitials(item?.participant?.name)}</Text>
            )}
          </View>
        )}
        {item?.isOnline ? <View style={styles.rowOnlineDot} /> : null}
      </View>

      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text style={styles.rowName} numberOfLines={1}>
            {item?.participant?.name || "Kullanıcı"}
          </Text>
          <View style={styles.rowTopMeta}>
            {pinned ? <MaterialIcons name="push-pin" size={12} color="#9CA3AF" /> : null}
            <Text style={[styles.rowTime, unread && styles.rowTimeUnread]}>
              {formatMessageTime(item?.lastMessageAt)}
            </Text>
          </View>
        </View>

        <View style={styles.rowBottom}>
          {type === "psikolog" && !unread ? (
            <MaterialIcons name="done-all" size={14} color="#9CA3AF" style={{ marginRight: 4 }} />
          ) : null}
          <Text style={[styles.rowPreview, unread && styles.rowPreviewUnread]} numberOfLines={1}>
            {item?.lastMessage || "Sohbet"}
          </Text>
          {unread ? (
            <View style={styles.rowUnreadBadge}>
              <Text style={styles.rowUnreadBadgeText}>{Number(item.unreadCount || 0)}</Text>
            </View>
          ) : null}
        </View>
      </View>

      <MaterialIcons name="chevron-right" size={18} color="#D1D5DB" style={{ marginLeft: 4 }} />
    </TouchableOpacity>
  );
}

export default function ArchivedConversationsScreen() {
  const insets = useSafeAreaInsets();
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [allConversations, setAllConversations] = useState([]);
  const [archivedIds, setArchivedIds] = useState([]);
  const [pinnedIds, setPinnedIds] = useState([]);
  const [longPressConversation, setLongPressConversation] = useState(null);
  const loadingRef = useRef(false);

  const loadData = useCallback(async (silent = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    if (!silent) setLoading(true);
    try {
      const currentUser = await fetchCurrentUser();
      setMe(currentUser);
      const [list, archivedRaw, pinnedRaw] = await Promise.all([
        fetchConversations(currentUser?.id),
        AsyncStorage.getItem(ARCHIVED_KEY),
        AsyncStorage.getItem(PINNED_KEY),
      ]);
      const archived = archivedRaw ? JSON.parse(archivedRaw) : [];
      const pinned = pinnedRaw ? JSON.parse(pinnedRaw) : [];
      setArchivedIds(Array.isArray(archived) ? archived.map((x) => String(x)) : []);
      setPinnedIds(Array.isArray(pinned) ? pinned.map((x) => String(x)) : []);
      setAllConversations(Array.isArray(list) ? list : []);
    } catch {
      setArchivedIds([]);
      setPinnedIds([]);
      setAllConversations([]);
    } finally {
      loadingRef.current = false;
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData(false);
      return undefined;
    }, [loadData])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData(true);
  }, [loadData]);

  const archivedConversations = useMemo(
    () => allConversations.filter((item) => archivedIds.includes(String(item?.id || ""))),
    [allConversations, archivedIds]
  );

  const persistArchivedIds = useCallback(async (next) => {
    setArchivedIds(next);
    await AsyncStorage.setItem(ARCHIVED_KEY, JSON.stringify(next));
  }, []);

  const unarchiveConversation = useCallback(
    async (conversationId) => {
      const key = String(conversationId || "");
      if (!key) return;
      const next = archivedIds.filter((id) => id !== key);
      await persistArchivedIds(next);
      setLongPressConversation(null);
    },
    [archivedIds, persistArchivedIds]
  );

  const deleteOneConversation = useCallback(
    (conversationId) => {
      const key = String(conversationId || "");
      if (!key) return;
      Alert.alert("Sohbeti Sil", "Bu sohbeti silmek istediğine emin misin?", [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Sil",
          style: "destructive",
          onPress: async () => {
            await deleteConversation(key);
            const nextArchived = archivedIds.filter((id) => id !== key);
            await persistArchivedIds(nextArchived);
            setAllConversations((prev) => prev.filter((item) => String(item?.id || "") !== key));
            setLongPressConversation(null);
          },
        },
      ]);
    },
    [archivedIds, persistArchivedIds]
  );

  const openChat = useCallback(
    (item) => {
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
    },
    [me?.id]
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.container}>
        <AppHeader title="Sohbet Arşivi" showBack onBackPress={() => router.back()} />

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
            {archivedConversations.length === 0 ? (
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconBox}>
                  <MaterialIcons name="archive" size={32} color="#D1D5DB" />
                </View>
                <Text style={styles.emptyTitle}>Arşivde sohbet yok</Text>
                <Text style={styles.emptySub}>Arşivlediğin konuşmalar burada görünecek.</Text>
              </View>
            ) : (
              <>
                <View style={styles.sectionHeader}>
                  <MaterialIcons name="archive" size={13} color="#9CA3AF" />
                  <Text style={styles.sectionHeaderText}>Arşivlenmiş Sohbetler</Text>
                </View>
                {archivedConversations.map((item, index) => (
                  <ArchivedRow
                    key={`archive-${item.id}`}
                    item={item}
                    index={index}
                    pinned={pinnedIds.includes(String(item?.id || ""))}
                    onPress={() => openChat(item)}
                    onLongPress={() => setLongPressConversation(item)}
                  />
                ))}
              </>
            )}
          </ScrollView>
        )}

        <Modal
          visible={!!longPressConversation}
          transparent
          animationType="fade"
          onRequestClose={() => setLongPressConversation(null)}
        >
          <View style={styles.longPressOverlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setLongPressConversation(null)}
            />
            <Pressable style={[styles.longPressSheet, { paddingBottom: Math.max(insets.bottom, 20) }]} onPress={() => {}}>
              <View style={styles.sheetHandleWrap}>
                <View style={styles.sheetHandle} />
              </View>

              {longPressConversation ? (
                <View style={styles.longPressHeader}>
                  <View
                    style={[
                      styles.longPressAvatar,
                      {
                        backgroundColor: avatarColorFor(
                          inferConversationType(longPressConversation),
                          0
                        ),
                      },
                    ]}
                  >
                    {longPressConversation?.participant?.avatar_url ? (
                      <Image source={{ uri: longPressConversation.participant.avatar_url }} style={styles.longPressAvatarImage} />
                    ) : inferConversationType(longPressConversation) === "destek" ? (
                      <MaterialIcons name="support-agent" size={22} color="#fff" />
                    ) : (
                      <Text style={styles.longPressAvatarInitials}>
                        {getInitials(longPressConversation?.participant?.name)}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.longPressName}>{longPressConversation?.participant?.name || "Kullanıcı"}</Text>
                    <Text style={styles.longPressPreview} numberOfLines={1}>
                      {longPressConversation?.lastMessage || "Sohbet"}
                    </Text>
                  </View>
                </View>
              ) : null}

              <TouchableOpacity
                onPress={() => unarchiveConversation(longPressConversation?.id)}
                style={styles.longPressAction}
              >
                <MaterialIcons name="unarchive" size={20} color="#6B7280" />
                <Text style={styles.longPressActionText}>Arşivden Çıkar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => deleteOneConversation(longPressConversation?.id)}
                style={styles.longPressAction}
              >
                <MaterialIcons name="delete-outline" size={20} color="#EF4444" />
                <Text style={[styles.longPressActionText, { color: "#EF4444" }]}>Sil</Text>
              </TouchableOpacity>
            </Pressable>
          </View>
        </Modal>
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
  backBtn: { padding: 4, marginRight: 10 },
  headerTitleWrap: { flex: 1 },
  headerTitle: { fontSize: 24, fontWeight: "800", color: "#1F2937", letterSpacing: -0.5 },
  headerGhost: { width: 32 },
  list: { flex: 1, backgroundColor: "#fff" },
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  rowAvatarBox: { position: "relative" },
  rowAvatarFallback: {
    width: 54,
    height: 54,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  rowAvatarImage: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: "#E5E7EB",
  },
  rowAvatarInitials: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  rowOnlineDot: {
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
  rowVerifiedBadge: {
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
  rowBody: { flex: 1, marginLeft: 14 },
  rowTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowName: {
    fontSize: 15.5,
    fontWeight: "700",
    color: "#1F2937",
    flex: 1,
    marginRight: 8,
  },
  rowTopMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowTime: { fontSize: 12, color: "#9CA3AF", fontWeight: "400" },
  rowTimeUnread: { color: PRIMARY, fontWeight: "600" },
  rowBottom: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  rowPreview: {
    flex: 1,
    fontSize: 13.5,
    color: "#9CA3AF",
    fontWeight: "400",
    lineHeight: 19,
  },
  rowPreviewUnread: { color: "#4B5563", fontWeight: "500" },
  rowUnreadBadge: {
    backgroundColor: PRIMARY,
    borderRadius: 11,
    minWidth: 22,
    height: 22,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 6,
    marginLeft: 10,
  },
  rowUnreadBadgeText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  emptyBox: { alignItems: "center", paddingTop: 80 },
  emptyIconBox: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: "#F5F5F5",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  emptyTitle: { color: "#6B7280", fontSize: 16, fontWeight: "600" },
  emptySub: {
    color: "#9CA3AF",
    fontSize: 13,
    marginTop: 4,
    textAlign: "center",
    paddingHorizontal: 24,
  },
  longPressOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  longPressSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  sheetHandleWrap: {
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 8,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E5E7EB",
  },
  longPressHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#F3F4F6",
  },
  longPressAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  longPressAvatarImage: { width: "100%", height: "100%" },
  longPressAvatarInitials: { color: "#fff", fontSize: 16, fontWeight: "700" },
  longPressName: { fontSize: 16, fontWeight: "700", color: "#1F2937" },
  longPressPreview: { fontSize: 12, color: "#9CA3AF", marginTop: 1 },
  longPressAction: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
  },
  longPressActionText: {
    fontSize: 14.5,
    fontWeight: "500",
    color: "#1F2937",
  },
});
