import AppHeader from "./AppHeader";
import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { getPostNotificationRoute } from "../src/lib/postNotification";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useFocusEffect, useNavigation } from "../src/lib/safeNavigation";
import React, { useCallback, useState } from "react";
import { FlatList, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";

function asNotificationText(value, fallback = "") {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (!value || typeof value !== "object") return fallback;

  return String(
    value?.message ||
      value?.body ||
      value?.title ||
      value?.text ||
      value?.content ||
      value?.question?.question ||
      value?.question ||
      value?.sender ||
      fallback
  );
}

export default function NotificationsScreen() {
  const navigation = useNavigation();
  const [notifications, setNotifications] = useState([]);

  const fetchNotifications = async () => {
    try {
      const { data } = await apiClient.get("/notifications");
      setNotifications(data || []);
    } catch (_err) {
      // sessiz geç
    }
  };

  const markAllRead = async () => {
    try {
      await apiClient.post("/notifications/read-all");
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch (_err) {
      // sessiz geç
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchNotifications();
    }, [])
  );

  const openNotification = async (item) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
    );
    try {
      await apiClient.post(`/notifications/${item.id}/read`);
    } catch (_err) {
      // Yerel durum okunmus kalsin; backend bir sonraki yenilemede tekrar dener.
    }

    const postRoute = getPostNotificationRoute(item?.data);
    if (postRoute) {
      router.push(postRoute);
      return;
    }

    if (item?.data?.type === "education_approved") {
      router.push("/profile/education");
      return;
    }

    if (
      item?.data?.type === "follow_request" ||
      item?.data?.type === "follow_accepted" ||
      item?.data?.type === "follow_request_accepted" ||
      item?.data?.type === "follow_request_rejected"
    ) {
      const profileId = item?.data?.follower_id || item?.data?.followed_id;
      if (profileId) {
        router.push({
          pathname: "/appointment/detail",
          params: { id: String(profileId), role: "user" },
        });
      }
      return;
    }

    if (
      (
        item?.data?.type === "room_invite" ||
        item?.data?.type === "room_category_opened" ||
        item?.data?.type === "room_category_planned" ||
        item?.data?.type === "room_rescheduled"
      ) &&
      item?.data?.room_id
    ) {
      router.push({
        pathname: `/rooms/${item.data.room_id}`,
      });
      return;
    }
  };

  const handleFollowRequestAction = async (item, action) => {
    const followId =
      item?.data?.follow_id ||
      item?.data?.follow_request_id ||
      item?.data?.request_id ||
      item?.data?.relation_id ||
      item?.data?.user_follow_id ||
      item?.follow_id ||
      item?.follow_request_id;
    if (!followId) return;

    try {
      await apiClient.post(`/follows/${followId}/${action}`);
      fetchNotifications();
    } catch (error) {
      const status = error?.response?.status;
      const message = String(error?.response?.data?.message || "").toLowerCase();
      if (status === 404 || status === 422 || message.includes("beklemede değil")) {
        setNotifications((prev) => prev.filter((n) => n.id !== item.id));
      } else {
        Alert.alert("Takip isteği", "Takip isteği güncellenemedi. Lütfen tekrar deneyin.");
      }
    }
  };

  const renderItem = ({ item }) => {
    const isFollowRequest = item?.data?.type === "follow_request";
    const followId = item?.data?.follow_id || item?.data?.request_id || item?.data?.relation_id || item?.data?.user_follow_id;
    const titleText = asNotificationText(item?.title, "Bildirim");
    const bodyText = asNotificationText(item?.body, "");

    return (
      <TouchableOpacity
        style={styles.itemRow}
        activeOpacity={0.8}
        onPress={() => openNotification(item)}
      >
        <View style={styles.avatar}>
          <Ionicons name="person" size={18} color="#fff" />
        </View>
        <View style={styles.itemContent}>
          <Text style={styles.itemTitle}>{titleText}</Text>
          {bodyText ? <Text style={styles.itemBody}>{bodyText}</Text> : null}
          <Text style={styles.itemDate}>
            {new Date(item.created_at).toLocaleString("tr-TR")}
          </Text>
          {isFollowRequest && followId ? (
            <View style={styles.requestActions}>
              <TouchableOpacity
                style={styles.requestRejectBtn}
                onPress={() => handleFollowRequestAction(item, "reject")}
              >
                <Text style={styles.requestRejectText}>Reddet</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.requestAcceptBtn}
                onPress={() => handleFollowRequestAction(item, "accept")}
              >
                <Text style={styles.requestAcceptText}>Kabul Et</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <AppHeader title="Activity" showBack onBackPress={() => navigation.goBack()} rightContent={<><TouchableOpacity onPress={markAllRead}>
          <Text style={styles.headerAction}>Okundu</Text>
        </TouchableOpacity></>} />

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Today</Text>
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id?.toString?.() ?? String(item.id)}
          renderItem={renderItem}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={
            <Text style={styles.empty}>Bildirim yok.</Text>
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PRIMARY,
  },
  header: {
    height: 80,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  headerTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
  },
  headerAction: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "700",
  },
  card: {
    flex: 1,
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#3a1f1a",
    marginBottom: 8,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 10,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#7a4a42",
    alignItems: "center",
    justifyContent: "center",
  },
  itemContent: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1f1f1f",
  },
  itemBody: {
    marginTop: 2,
    fontSize: 13,
    color: "#666",
  },
  itemDate: {
    marginTop: 4,
    fontSize: 11,
    color: "#9b9b9b",
  },
  separator: {
    height: 1,
    backgroundColor: "#f0f0f0",
  },
  requestActions: {
    marginTop: 8,
    flexDirection: "row",
    gap: 8,
  },
  requestRejectBtn: {
    backgroundColor: "#F3F4F6",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  requestRejectText: {
    color: "#4b5563",
    fontWeight: "700",
    fontSize: 12,
  },
  requestAcceptBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  requestAcceptText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 12,
  },
  empty: {
    textAlign: "center",
    color: "#999",
    paddingVertical: 24,
   ...EMPTY_DESCRIPTION },
});
