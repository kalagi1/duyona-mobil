import MenuBottomSheet from "./MenuBottomSheet";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { API_CONFIG } from "../src/config/api";
import { getAvatarInitials } from "../src/lib/avatar";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";

export default function AvatarQuickActionsModal({
  visible,
  onClose,
  profile,
  currentUserId,
  onFollowStateChange,
  onOpenProfile,
}) {
  const [followState, setFollowState] = useState(profile?.follow_status || "none");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFollowState(profile?.follow_status || "none");
  }, [profile?.follow_status, profile?.id]);

  const name = String(profile?.name || profile?.full_name || "Kullanıcı").trim();
  const username = String(profile?.username || "").trim().replace(/^@+/, "");
  const avatarUri = String(profile?.profile_image || profile?.avatar_url || "").trim() || null;
  const targetId = Number(profile?.id || 0);
  const isOwnProfile = targetId > 0 && Number(currentUserId || 0) === targetId;

  const shareUrl = useMemo(() => {
    const base = String(API_CONFIG.FRONT_URL || "").replace(/\/$/, "");
    if (username) return `${base}/u/${username}`;
    if (targetId) return `${base}/profile/${targetId}`;
    return base;
  }, [targetId, username]);

  const followLabel =
    followState === "following"
      ? "Takiptesin"
      : followState === "requested"
        ? "İstek Gönderildi"
        : "Takip Et";

  const handleShare = async () => {
    try {
      await Share.share({
        title: `${name} profilini paylaş`,
        message: `${name}${username ? ` (@${username})` : ""}\n${shareUrl}`.trim(),
        url: shareUrl,
      });
    } catch {
      // ignore
    } finally {
      onClose?.();
    }
  };

  const handleFollow = async () => {
    if (isOwnProfile) {
      onClose?.();
      onOpenProfile?.();
      return;
    }
    if (!targetId || busy) return;

    setBusy(true);
    try {
      const { data } = await apiClient.post(`/users/${targetId}/follow`);
      const nextState = data?.follow_status || "none";
      setFollowState(nextState);
      onFollowStateChange?.(nextState, data);
      onClose?.();
    } catch {
      // ignore
    } finally {
      setBusy(false);
    }
  };

  return (
    <MenuBottomSheet visible={visible} onClose={onClose} showCancel>
      <View style={styles.content}>
          <View style={styles.avatarShell}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarFallbackText}>{getAvatarInitials(name)}</Text>
              </View>
            )}
          </View>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {username ? (
            <Text style={styles.username} numberOfLines={1}>
              @{username}
            </Text>
          ) : null}
          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.secondaryButton} activeOpacity={0.9} onPress={handleShare}>
              <Ionicons name="share-social-outline" size={18} color={PRIMARY} />
              <Text style={styles.secondaryButtonText}>Paylaş</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryButton, busy && styles.primaryButtonDisabled]}
              activeOpacity={0.9}
              onPress={handleFollow}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons
                    name={isOwnProfile ? "person-circle-outline" : "person-add-outline"}
                    size={18}
                    color="#fff"
                  />
                  <Text style={styles.primaryButtonText}>{isOwnProfile ? "Profilin" : followLabel}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
      </View>
    </MenuBottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: "center", paddingBottom: 8 },
  avatarShell: {
    width: 104,
    height: 104,
    borderRadius: 52,
    padding: 4,
    backgroundColor: "#FDE8DE",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
    borderRadius: 999,
  },
  avatarFallback: {
    width: "100%",
    height: "100%",
    borderRadius: 999,
    backgroundColor: "#FFF3EC",
    borderWidth: 1,
    borderColor: "#F7C7B4",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallbackText: {
    color: PRIMARY,
    fontSize: 30,
    fontWeight: "800",
  },
  name: {
    marginTop: 16,
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
  },
  username: {
    marginTop: 4,
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "600",
  },
  actionsRow: {
    width: "100%",
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#F1D4C8",
    backgroundColor: "#FFF7F3",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  secondaryButtonText: {
    color: PRIMARY,
    fontSize: 14,
    fontWeight: "800",
  },
  primaryButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
});
