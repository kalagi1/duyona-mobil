import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Modal from "./AppModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AvatarWithFallback from "./AvatarWithFallback";
import { API_CONFIG } from "../src/config/api";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";

const mediaUrl = (raw) => {
  if (!raw) return null;
  const value = String(raw);
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  const cleaned = value.replace(/^\/+/, "");
  const baseFront =
    API_CONFIG.FRONT_URL ||
    (API_CONFIG.BASE_URL ? API_CONFIG.BASE_URL.replace(/\/api\/?$/, "/") : "");
  if (cleaned.startsWith("storage/")) return `${baseFront}${cleaned}`;
  return `${baseFront}storage/${cleaned}`;
};

export default function PostLikersSheet({ visible, postId, onClose }) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);
  const [likers, setLikers] = useState([]);

  useEffect(() => {
    let active = true;

    const fetchLikers = async () => {
      if (!visible || !postId) return;
      setLoading(true);
      try {
        const { data } = await apiClient.get(`/posts/${postId}/likes`);
        if (active) setLikers(Array.isArray(data) ? data : []);
      } catch {
        if (active) setLikers([]);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchLikers();
    return () => {
      active = false;
    };
  }, [visible, postId]);

  const openProfile = (u) => {
    if (!u?.id) return;
    onClose?.();
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(u.id),
        role: String(u.role || "user"),
        name: String(u.name || ""),
        profile_image: String(u.profile_image || ""),
        avatar_url: String(u.avatar_url || ""),
      },
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
          <View style={styles.handle} />
          <Text style={styles.title}>Beğenenler</Text>
          {loading ? (
            <ActivityIndicator style={{ marginTop: 16 }} color={PRIMARY} />
          ) : (
            <ScrollView contentContainerStyle={styles.list}>
              {likers.length === 0 ? (
                <Text style={styles.empty}>Henüz beğeni yok.</Text>
              ) : (
                likers.map((u, idx) => {
                  const uri = mediaUrl(u?.profile_image || u?.avatar_url);
                  return (
                    <TouchableOpacity
                      key={`liker-${u?.id || idx}`}
                      style={styles.userRow}
                      onPress={() => openProfile(u)}
                    >
                      <AvatarWithFallback uri={uri} label={u?.name || "Kullanıcı"} style={styles.avatar} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{u?.name || "Kullanıcı"}</Text>
                        {u?.username ? <Text style={styles.username}>@{u.username}</Text> : null}
                      </View>
                      <Ionicons name="chevron-forward" size={16} color="#9ca3af" />
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  sheet: {
    maxHeight: "68%",
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 20,
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#e5e7eb",
    alignSelf: "center",
    marginBottom: 10,
  },
  title: {
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937",
    marginBottom: 8,
  },
  list: {
    paddingBottom: 8,
  },
  empty: {
    textAlign: "center",
    color: "#9ca3af",
    marginTop: 18,
   ...EMPTY_DESCRIPTION },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#f1f5f9",
  },
  name: {
    color: "#111827",
    fontWeight: "700",
  },
  username: {
    color: "#6b7280",
    marginTop: 2,
    fontSize: 12,
  },
});
