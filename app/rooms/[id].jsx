import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from "react-native";
import Modal from "../components/AppModal";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { API_CONFIG } from "../src/config/api";
import { useRoomSession } from "../src/context/RoomSessionContext";
import { useShadowMatch } from "../src/context/ShadowMatchContext";
import RoomCover, { isRoomCoverPreset } from "../src/lib/roomCoverPresets";
import apiClient from "../src/lib/apiClient";
const SHADOW_GHOST_ICON = require("../../assets/images/icon-profile.png");
const ANONYMOUS_JOIN_NAME = "Rumuz";

const toAbsoluteMedia = (rawValue) => {
  if (!rawValue) return "";
  const value = String(rawValue).trim();
  if (!value) return "";
  if (value.startsWith("http://") || value.startsWith("https://")) return value;

  const cleaned = value.replace(/^\/+/, "");
  if (cleaned.startsWith("storage/")) {
    return `${API_CONFIG.FRONT_URL}${cleaned}`;
  }

  return `${API_CONFIG.FRONT_URL}storage/${cleaned}`;
};

const normalizeReminderMessage = (rawMessage) => {
  const value = String(rawMessage || "").trim();
  if (!value) return "Hatırlatıcı işlemi şu anda tamamlanamadı.";

  const lowered = value.toLocaleLowerCase("tr-TR");
  if (lowered.includes("kendi") && lowered.includes("takipçi") && lowered.includes("hatırlat")) {
    return "Kendi odanız için takipçi hatırlatıcısı kuramazsınız.";
  }
  if (lowered.includes("hatırlat") && lowered.includes("oluştur")) {
    return "Hatırlatıcı oluşturuldu.";
  }
  if (lowered.includes("hatırlat") && lowered.includes("kaldır")) {
    return "Hatırlatıcı kaldırıldı.";
  }

  return value
    .replace(/i̇/g, "i")
    .replace(/İ/g, "İ")
    .replace(/odaniz/g, "odanız")
    .replace(/kuramazsiniz/g, "kuramazsınız")
    .replace(/olusturuldu/g, "oluşturuldu")
    .replace(/kaldirildi/g, "kaldırıldı");
};

export default function RoomDetailScreen() {
  const router = useRouter();
  const chromeBg = "#FFFFFF";
  const room = useLocalSearchParams();
  const routeRoomId = room?.id || room?.room_id || room?.roomId || "";
  const { openActiveRoomSession, requestJoinForRoom } = useRoomSession();
  const { shadowMatch } = useShadowMatch();
  const [username, setUsername] = useState("");
  const [actionError, setError] = useState(null);
  const [currentRoom, setCurrentRoom] = useState({});
  const [currentUser, setCurrentUser] = useState({});
  const [profileImage, setProfileImage] = useState("");
  const [loadedRoomId, setLoadedRoomId] = useState("");
  const roomLoading = Boolean(routeRoomId) && loadedRoomId !== routeRoomId;
  const error = routeRoomId ? actionError : "Oda bulunamadı. Listeye dönüp tekrar deneyebilirsin.";
  const autoJoinedRoomId = useRef("");
  const [reminderCreated, setReminderCreated] = useState(false);
  const [reminderFeedback, setReminderFeedback] = useState({ text: "", type: "success" });
  const [joinModePromptVisible, setJoinModePromptVisible] = useState(false);
  const [joinModePromptType, setJoinModePromptType] = useState("choice");
  const [reservationPending, setReservationPending] = useState(false);

  const isPlannedRoom = String(currentRoom?.room_mode || "").toLowerCase() === "planned";
  const isOwnRoom = currentUser?.id === currentRoom?.user?.id;
  const isJoinWindowOpen = Boolean(currentRoom?.join_window_opened_at);
  const joinBlockedByPlan =
    !isOwnRoom && isPlannedRoom && !isJoinWindowOpen;
  const reservationFull = Number(currentRoom?.max_participants || 0) > 0 &&
    Number(currentRoom?.reserved_count || 0) >= Number(currentRoom.max_participants);
  const primaryActionDisabled = joinBlockedByPlan
    ? reservationPending || (reservationFull && !reminderCreated)
    : shadowMatch?.status === "searching";

  useEffect(() => {
    let mounted = true;
    if (!routeRoomId) {
      return () => {
        mounted = false;
      };
    }
    apiClient.get(`/rooms/${routeRoomId}`).then((res) => {
      if (!mounted) return;
      setError(null);
      setCurrentRoom(res.data);
      if (!res?.data?.room_cover) {
        // Sunucu hazir kapagi henuz kaydetmiyorsa bu cihazda secileni goster.
        AsyncStorage.getItem("rooms_local_overrides_v1")
          .then((raw) => {
            const saved = raw ? JSON.parse(raw)?.[String(res?.data?.room_id || routeRoomId)] : null;
            if (mounted && saved?.room_cover) {
              setCurrentRoom((prev) => ({ ...prev, room_cover: saved.room_cover }));
            }
          })
          .catch(() => {});
      }
      if (typeof res?.data?.my_reservation === "boolean") {
        setReminderCreated(res.data.my_reservation);
      }
    }).catch(() => {
      if (!mounted) return;
      setError("Oda bulunamadı. Liste güncellenmiş olabilir.");
    }).finally(() => {
      if (!mounted) return;
      setLoadedRoomId(routeRoomId);
    });
    return () => {
      mounted = false;
    };
  }, [routeRoomId]);

  useEffect(() => {
    let mounted = true;
    apiClient
      .get("/rooms/reminders")
      .then((res) => {
        if (!mounted) return;
        const roomIds = Array.isArray(res?.data?.room_ids) ? res.data.room_ids.map(String) : [];
        if (roomIds.includes(String(routeRoomId))) setReminderCreated(true);
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [routeRoomId]);

  useEffect(() => {
    const getUserFromStorage = async () => {
      try {
        const userString = await AsyncStorage.getItem("user");
        if (userString) {
          const user = JSON.parse(userString);
          const display = user?.username || user?.name || "";
          setUsername(display);
          setCurrentUser(user);
          setProfileImage(user?.profile_image || user?.avatar_url || "");
        }
      } catch (_err) {
        console.log("User storage okuma hatası:", _err);
      }
    };

    getUserFromStorage();
  }, []);

  const rules = useMemo(() => {
    if (Array.isArray(currentRoom?.rules) && currentRoom.rules.length > 0) {
      return currentRoom.rules;
    }
    return [
      "Paylaşılan deneyimlerin gizliliğine önem verin.",
      "Söz almadan mikrofonunuzu açmayın.",
    ];
  }, [currentRoom]);

  const buildJoinIdentity = useCallback(
    (joinAnonymously = false) => {
      const normalName = username || currentUser?.name || "Kullanıcı";
      if (!joinAnonymously) {
        return {
          displayName: normalName,
          profileImage: profileImage || "",
          anonymousAvatar: false,
        };
      }

      return {
        displayName: ANONYMOUS_JOIN_NAME,
        profileImage: "",
        anonymousAvatar: true,
      };
    },
    [currentUser?.name, profileImage, username]
  );

  const roomAllowsAnonymous = currentRoom?.allow_anonymous !== false;

  const submitJoinRequest = useCallback(async (joinAnonymously = false) => {
    joinAnonymously = roomAllowsAnonymous && joinAnonymously;
    const joinIdentity = buildJoinIdentity(joinAnonymously);
    const displayName = joinIdentity.displayName;
    const targetRoomId = currentRoom?.room_id || routeRoomId;
    const isOwner = currentUser?.id === currentRoom?.user?.id;

    if (!targetRoomId) {
      setError("Oda bilgisi yüklenemedi. Lütfen tekrar deneyin.");
      return;
    }

    const joinParams = {
      userId: currentUser?.id,
      username: displayName,
      name: displayName,
      displayName,
      isAdmin: isOwner ? 1 : 0,
      isAnonim: joinAnonymously ? 1 : 0,
      is_anonymous: joinAnonymously ? 1 : 0,
      anonymousAvatar: joinIdentity.anonymousAvatar ? 1 : 0,
      roomId: targetRoomId,
      profileImage: joinIdentity.profileImage,
    };

    if (isOwner) {
      await openActiveRoomSession({
        roomId: targetRoomId,
        roomTitle: currentRoom?.room_title || "Sohbet Odası",
        minimized: false,
        params: joinParams,
      });
      return;
    }

    if (joinBlockedByPlan) {
      setError("Bu planlı oda henüz katılıma açılmadı. Oda yöneticisi katıldığında istek gönderebilirsin.");
      return;
    }

    try {
      setError(null);
      const { data } = await apiClient.post(`/rooms/${targetRoomId}/join-request`, {
        is_anonymous: joinAnonymously ? 1 : 0,
      });

      await requestJoinForRoom({
        requestId: String(data?.request_id || ""),
        roomId: targetRoomId,
        roomTitle: currentRoom?.room_title || "Sohbet Odası",
        roomMode: String(currentRoom?.room_mode || "live"),
        requestedAt: data?.requested_at || new Date().toISOString(),
        username: displayName,
        profileImage: joinIdentity.profileImage,
        isAnonim: joinAnonymously ? 1 : 0,
        status: "pending",
        joinParams,
      });
      router.back();
    } catch (_err) {
      setError(
        _err?.response?.data?.message || "Katılım isteği gönderilemedi. Lütfen tekrar deneyin."
      );
    }
  }, [
    currentRoom,
    currentUser?.id,
    buildJoinIdentity,
    openActiveRoomSession,
    requestJoinForRoom,
    routeRoomId,
    router,
    joinBlockedByPlan,
    roomAllowsAnonymous,
  ]);

  const navigateDetail = useCallback(async () => {
    const hasAnonymousJoinAccess = Boolean(currentUser?.is_premium) &&
      (!currentUser?.premium_until || new Date(currentUser.premium_until).getTime() > Date.now());
    if (hasAnonymousJoinAccess && roomAllowsAnonymous) {
      setJoinModePromptType("choice");
      setJoinModePromptVisible(true);
      return;
    }

    await submitJoinRequest(false);
  }, [currentUser, roomAllowsAnonymous, submitJoinRequest]);

  const handleShare = async () => {
    try {
      const title = currentRoom?.room_title || "Sohbet Odası";
      const roomKey = currentRoom?.room_id || routeRoomId;
      const url = `https://duyona.com/room/${roomKey}`;
      const lines = [title];

      const hostName = currentRoom?.user?.name;
      if (hostName) lines.push(`Moderatör: ${hostName}`);

      if (isPlannedRoom && currentRoom?.scheduled_at) {
        const when = new Date(currentRoom.scheduled_at);
        if (!Number.isNaN(when.getTime())) {
          lines.push(
            `Zaman: ${when.toLocaleString("tr-TR", {
              day: "numeric",
              month: "long",
              weekday: "long",
              hour: "2-digit",
              minute: "2-digit",
            })}`
          );
        }
      }

      const desc = String(currentRoom?.description || "").trim();
      if (desc) {
        lines.push("", desc.length > 160 ? `${desc.slice(0, 157)}...` : desc);
      }

      lines.push("", "Duyona'da sen de katıl:");
      // iOS url alanini ayri paylasir, Android yalnizca message'i alir.
      const body = lines.join("\n");
      const message = Platform.OS === "ios" ? body : body + "\n" + url;
      await Share.share(Platform.OS === "ios" ? { message, url, title } : { message, title });
    } catch (_err) {
      // noop
    }
  };

  const handleReminderToggle = useCallback(async () => {
    const targetRoomId = currentRoom?.room_id || routeRoomId;
    if (!targetRoomId || !isPlannedRoom || reservationPending) return;

    setReservationPending(true);
    try {
      if (reminderCreated) {
        await apiClient.delete(`/rooms/${targetRoomId}/reservation`).catch(async (err) => {
          if (err?.response?.status !== 404 && err?.response?.status !== 405) throw err;
          await apiClient.delete(`/rooms/${targetRoomId}/reminder`);
        });
        setReminderCreated(false);
        setCurrentRoom((prev) => ({ ...prev, reserved_count: Math.max(0, Number(prev.reserved_count || 0) - 1) }));
        setReminderFeedback({ text: "Yer ayırtma iptal edildi.", type: "success" });
      } else {
        await apiClient.post(`/rooms/${targetRoomId}/reservation`).catch(async (err) => {
          if (err?.response?.status !== 404 && err?.response?.status !== 405) throw err;
          await apiClient.post(`/rooms/${targetRoomId}/reminder`, { source: "room_detail" });
        });
        setReminderCreated(true);
        setCurrentRoom((prev) => ({ ...prev, reserved_count: Number(prev.reserved_count || 0) + 1 }));
        setReminderFeedback({ text: "Yerin ayrıldı. Başlamadan önce bildirim alacaksın.", type: "success" });
      }
    } catch (err) {
      setReminderFeedback({
        text: normalizeReminderMessage(
          err?.response?.data?.message || "Hatırlatıcı işlemi şu anda tamamlanamadı."
        ),
        type: "error",
      });
    } finally {
      setReservationPending(false);
    }
  }, [currentRoom?.room_id, isPlannedRoom, reminderCreated, reservationPending, routeRoomId]);

  const hostImage = toAbsoluteMedia(
    currentRoom?.user?.avatar_url || currentRoom?.user?.profile_image
  ) || null;
  const isShadowMatchWaiting = shadowMatch?.status === "searching";
  const shouldAutoJoin = String(room?.autoJoin || "") === "1";

  useEffect(() => {
    if (!shouldAutoJoin || autoJoinedRoomId.current === routeRoomId) return;
    if (!currentRoom?.room_id || !currentUser?.id) return;
    if (isShadowMatchWaiting || joinBlockedByPlan) return;

    const timer = setTimeout(() => {
      autoJoinedRoomId.current = routeRoomId;
      submitJoinRequest(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [
    routeRoomId,
    currentRoom?.room_id,
    currentUser?.id,
    isShadowMatchWaiting,
    joinBlockedByPlan,
    submitJoinRequest,
    shouldAutoJoin,
  ]);

  useEffect(() => {
    if (!reminderFeedback.text) return;
    const timer = setTimeout(() => setReminderFeedback({ text: "", type: "success" }), 2400);
    return () => clearTimeout(timer);
  }, [reminderFeedback.text]);

  if (roomLoading) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: chromeBg }}>
        <StatusBar style="dark" translucent backgroundColor="transparent" />
        <View style={styles.loadingShell}>
          <View style={styles.loadingHeaderRow}>
            <View style={styles.loadingIconBtn} />
            <View style={styles.loadingHeaderTitle} />
            <View style={styles.loadingIconBtn} />
          </View>

          <View style={styles.loadingLivePill} />
          <View style={styles.loadingTitle} />
          <View style={styles.loadingSubtitleWide} />
          <View style={styles.loadingSubtitleMedium} />

          <View style={styles.loadingHostCard}>
            <View style={styles.loadingHostAvatar} />
            <View style={styles.loadingHostName} />
            <View style={styles.loadingHostRole} />
            <View style={styles.loadingStatsRow}>
              <View style={styles.loadingStatChip} />
              <View style={styles.loadingStatChip} />
            </View>
          </View>

          <View style={styles.loadingSectionTitle} />
          <View style={styles.loadingBodyLine} />
          <View style={styles.loadingBodyLineShort} />

          <View style={styles.loadingRulesCard}>
            <View style={styles.loadingSectionTitleSmall} />
            <View style={styles.loadingRuleLine} />
            <View style={styles.loadingRuleLine} />
          </View>

          <View style={styles.loadingJoinButton} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: chromeBg }}>
      <StatusBar
        style="dark"
        translucent
        backgroundColor="transparent"
      />
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: chromeBg }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <AppHeader
          title="Oda Detayı"
          showBack
          onBackPress={() => router.back()}
          rightContent={
            isPlannedRoom && !isOwnRoom ? (
              <AppHeader.IconButton
                icon={reminderCreated ? "bookmark" : "bookmark-outline"}
                onPress={handleReminderToggle}
                color={reminderCreated ? "#A34A38" : "#7B4A40"}
                chromeless
              />
            ) : (
              <AppHeader.IconButton
                icon="share-social-outline"
                onPress={handleShare}
                color="#7B4A40"
                chromeless
              />
            )
          }
          bordered
          backgroundColor="#FFFFFF"
        />
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
        >

          {reminderFeedback.text ? (
            <View
              style={[
                styles.reminderToast,
                reminderFeedback.type === "error" ? styles.reminderToastError : styles.reminderToastSuccess,
              ]}
            >
              <Ionicons
                name={reminderFeedback.type === "error" ? "alert-circle" : "checkmark-circle"}
                size={16}
                color={reminderFeedback.type === "error" ? "#DC2626" : "#16A34A"}
              />
              <Text
                style={[
                  styles.reminderToastText,
                  reminderFeedback.type === "error" ? styles.reminderToastTextError : null,
                ]}
              >
                {reminderFeedback.text}
              </Text>
            </View>
          ) : null}

          {(() => {
            const rawCover = currentRoom?.room_cover || "";
            const coverIsPreset = isRoomCoverPreset(rawCover);
            const coverUri = !coverIsPreset ? toAbsoluteMedia(rawCover) : "";
            const scheduled = currentRoom?.scheduled_at ? new Date(currentRoom.scheduled_at) : null;
            const hasSchedule = isPlannedRoom && scheduled && !Number.isNaN(scheduled.getTime());
            const months = ["OCA", "ŞUB", "MAR", "NİS", "MAY", "HAZ", "TEM", "AĞU", "EYL", "EKİ", "KAS", "ARA"];
            const cap = Number(currentRoom?.max_participants || 0);
            const reserved = Number(currentRoom?.reserved_count || 0);
            const tags = Array.isArray(currentRoom?.tags) ? currentRoom.tags.filter(Boolean).slice(0, 4) : [];
            const hostName = currentRoom?.user?.name || "Moderatör";

            return (
              <>
                <View style={styles.dtHero}>
                  {coverIsPreset ? (
                    <RoomCover presetKey={String(rawCover).trim()} style={styles.dtHeroImage} />
                  ) : coverUri ? (
                    <Image source={{ uri: coverUri }} style={styles.dtHeroImage} />
                  ) : (
                    <Ionicons name={isPlannedRoom ? "calendar" : "mic"} size={48} color="#E3B8AE" />
                  )}
                  {hasSchedule ? (
                    <View style={styles.dtHeroPill}>
                      <Ionicons name="time-outline" size={13} color="#A34A38" />
                      <Text style={styles.dtHeroPillText}>
                        {scheduled.getDate()} {months[scheduled.getMonth()]} ·{" "}
                        {String(scheduled.getHours()).padStart(2, "0")}:{String(scheduled.getMinutes()).padStart(2, "0")}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.dtTitle}>{currentRoom?.room_title || "Sohbet Odası"}</Text>

                {tags.length ? (
                  <View style={styles.dtTagRow}>
                    {tags.map((tag) => (
                      <Text key={String(tag)} style={styles.dtTag}>
                        {tag}
                      </Text>
                    ))}
                  </View>
                ) : null}

                <View style={styles.dtHostRow}>
                  {hostImage ? (
                    <Image source={{ uri: hostImage }} style={styles.dtHostAvatar} />
                  ) : (
                    <View style={[styles.dtHostAvatar, styles.dtHostAvatarFallback]}>
                      <Text style={styles.dtHostInitial}>{hostName[0] || "M"}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dtHostLabel}>Moderatör</Text>
                    <Text style={styles.dtHostName} numberOfLines={1}>
                      {hostName}
                    </Text>
                  </View>
                </View>

                <View style={styles.dtStatsRow}>
                  {hasSchedule ? (
                    <>
                      <View style={styles.dtStat}>
                        <Ionicons name="calendar-outline" size={18} color="#A34A38" />
                        <Text style={styles.dtStatValue}>
                          {scheduled.getDate()} {months[scheduled.getMonth()]}
                        </Text>
                        <Text style={styles.dtStatLabel}>Tarih</Text>
                      </View>
                      <View style={styles.dtStat}>
                        <Ionicons name="time-outline" size={18} color="#A34A38" />
                        <Text style={styles.dtStatValue}>
                          {String(scheduled.getHours()).padStart(2, "0")}:{String(scheduled.getMinutes()).padStart(2, "0")}
                        </Text>
                        <Text style={styles.dtStatLabel}>Saat</Text>
                      </View>
                    </>
                  ) : (
                    <View style={styles.dtStat}>
                      <Ionicons name="headset-outline" size={18} color="#A34A38" />
                      <Text style={styles.dtStatValue}>{currentRoom?.participant_count ?? 0}</Text>
                      <Text style={styles.dtStatLabel}>Dinleyici</Text>
                    </View>
                  )}
                  {cap > 0 ? (
                    <View style={styles.dtStat}>
                      <Ionicons name="people-outline" size={18} color="#A34A38" />
                      <Text style={styles.dtStatValue}>
                        {isPlannedRoom ? `${reserved}/${cap}` : cap}
                      </Text>
                      <Text style={styles.dtStatLabel}>Kontenjan</Text>
                    </View>
                  ) : null}
                </View>

                {isPlannedRoom && cap > 0 ? (
                  <View style={styles.dtBar}>
                    <View
                      style={[
                        styles.dtBarFill,
                        { width: `${Math.min(100, Math.round((reserved / cap) * 100))}%` },
                      ]}
                    />
                  </View>
                ) : null}

                {currentRoom?.description ? (
                  <View style={styles.dtSection}>
                    <Text style={styles.dtSectionTitle}>Hakkında</Text>
                    <Text style={styles.dtSectionBody}>{currentRoom.description}</Text>
                  </View>
                ) : null}

                <View style={styles.dtSection}>
                  <Text style={styles.dtSectionTitle}>Oda Kuralları</Text>
                  {rules.map((rule, index) => (
                    <View key={`${rule}-${index}`} style={styles.dtRuleRow}>
                      <View style={styles.dtRuleCheck}>
                        <Ionicons name="checkmark" size={12} color="#A34A38" />
                      </View>
                      <Text style={styles.dtRuleText}>{rule}</Text>
                    </View>
                  ))}
                </View>

                {error ? <Text style={styles.errorText}>{error}</Text> : null}
              </>
            );
          })()}
        </ScrollView>

        <View style={styles.dtFooter}>
          {isShadowMatchWaiting && !joinBlockedByPlan ? (
            <Text style={styles.joinBlockedText}>Gölge sohbet eşleşmesi bekliyorsun</Text>
          ) : null}
          <TouchableOpacity
            onPress={joinBlockedByPlan ? handleReminderToggle : navigateDetail}
            style={[
              styles.joinButton,
              styles.dtJoinButton,
              primaryActionDisabled && styles.joinButtonDisabled,
            ]}
            disabled={primaryActionDisabled}
          >
            <Ionicons
              name={joinBlockedByPlan ? (reminderCreated ? "bookmark" : "bookmark-outline") : "headset"}
              size={20}
              color="#fff"
            />
            <Text style={styles.joinText}>
              {joinBlockedByPlan
                ? reservationPending ? "İşleniyor..." : reminderCreated ? "Yer Ayırtmayı İptal Et" : reservationFull ? "Kontenjan Doldu" : "Yer Ayırt"
                : isOwnRoom && isPlannedRoom ? "Şimdi Katıl" : "Odaya Katıl"}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal
        transparent
        visible={joinModePromptVisible}
        animationType="slide"
        onRequestClose={() => setJoinModePromptVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setJoinModePromptVisible(false)}>
          <View style={styles.joinModeOverlay}>
            <TouchableWithoutFeedback>
              <SafeAreaView edges={["bottom"]} style={styles.joinModeSafeArea}>
                <View style={styles.joinModeCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
                  <View style={styles.joinModeIconWrap}>
                    <Image source={SHADOW_GHOST_ICON} style={styles.joinModeIcon} resizeMode="contain" />
                  </View>
                  <Text style={styles.joinModeTitle}>
                    {joinModePromptType === "choice"
                      ? "Rumuz ile mi katılmak istiyorsun?"
                      : "Bu odaya rumuz ile katılım yasaktır"}
                  </Text>
                  <Text style={styles.joinModeText}>
                    {joinModePromptType === "choice"
                      ? "Evet dersen odada ismin Rumuz görünür ve profil fotoğrafında gölge sohbet görseli kullanılır."
                      : "Oda yöneticisi anonim katılımı kapatmış. Bu odaya yalnızca normal olarak katılabilirsin."}
                  </Text>
                  <View style={styles.joinModeActions}>
                    {joinModePromptType === "choice" ? (
                      <TouchableOpacity
                        style={styles.joinModeSecondaryBtn}
                        activeOpacity={0.86}
                        onPress={async () => {
                          setJoinModePromptVisible(false);
                          await submitJoinRequest(true);
                        }}
                      >
                        <Text style={styles.joinModeSecondaryText}>Evet</Text>
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                      style={styles.joinModePrimaryBtn}
                      activeOpacity={0.86}
                      onPress={async () => {
                        setJoinModePromptVisible(false);
                        await submitJoinRequest(false);
                      }}
                    >
                      <Text style={styles.joinModePrimaryText}>
                        {joinModePromptType === "choice" ? "Hayır" : "Normal devam et"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </SafeAreaView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  dtHero: {
    height: 170,
    borderRadius: 22,
    backgroundColor: "#FBEFEC",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginTop: 8,
  },
  dtHeroImage: { width: "100%", height: "100%" },
  dtHeroPill: {
    position: "absolute",
    left: 12,
    top: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.95)",
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
  },
  dtHeroPillText: { fontSize: 12, fontWeight: "800", color: "#1E293B" },
  dtTitle: { fontSize: 22, fontWeight: "800", color: "#1E293B", lineHeight: 28, marginTop: 16 },
  dtTagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  dtTag: {
    fontSize: 11,
    fontWeight: "700",
    color: "#A34A38",
    backgroundColor: "#FBEFEC",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: "hidden",
  },
  dtHostRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 16 },
  dtHostAvatar: { width: 44, height: 44, borderRadius: 22 },
  dtHostAvatarFallback: { backgroundColor: "#F3D5CE", alignItems: "center", justifyContent: "center" },
  dtHostInitial: { fontSize: 17, fontWeight: "800", color: "#A34A38" },
  dtHostLabel: { fontSize: 11, fontWeight: "600", color: "#94A3B8" },
  dtHostName: { fontSize: 15, fontWeight: "800", color: "#1E293B" },
  dtStatsRow: { flexDirection: "row", gap: 10, marginTop: 18 },
  dtStat: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#EEF1F4",
  },
  dtStatValue: { fontSize: 16, fontWeight: "800", color: "#1E293B" },
  dtStatLabel: { fontSize: 11, fontWeight: "600", color: "#94A3B8" },
  dtBar: { height: 6, borderRadius: 3, backgroundColor: "#EEF1F4", overflow: "hidden", marginTop: 12 },
  dtBarFill: { height: "100%", borderRadius: 3, backgroundColor: "#A34A38" },
  dtSection: { marginTop: 22 },
  dtSectionTitle: { fontSize: 16, fontWeight: "800", color: "#1E293B", marginBottom: 8 },
  dtSectionBody: { fontSize: 14, lineHeight: 22, color: "#475569" },
  dtRuleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 8 },
  dtRuleCheck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#FBEFEC",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  dtRuleText: { flex: 1, fontSize: 14, lineHeight: 20, color: "#475569" },
  dtFooter: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#EEF1F4",
  },
  dtJoinButton: { marginTop: 0 },
  loadingShell: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
  loadingHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  loadingIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F3EAE6",
  },
  loadingHeaderTitle: {
    width: 96,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#E8DDD8",
  },
  loadingLivePill: {
    alignSelf: "center",
    width: 112,
    height: 28,
    borderRadius: 999,
    backgroundColor: "#F6ECE8",
    marginTop: 18,
  },
  loadingTitle: {
    width: "64%",
    height: 28,
    borderRadius: 14,
    backgroundColor: "#E8DDD8",
    alignSelf: "center",
    marginTop: 18,
  },
  loadingSubtitleWide: {
    width: "82%",
    height: 14,
    borderRadius: 7,
    backgroundColor: "#F0E7E3",
    alignSelf: "center",
    marginTop: 14,
  },
  loadingSubtitleMedium: {
    width: "58%",
    height: 14,
    borderRadius: 7,
    backgroundColor: "#F0E7E3",
    alignSelf: "center",
    marginTop: 8,
  },
  loadingHostCard: {
    marginTop: 26,
    borderRadius: 28,
    backgroundColor: "#FFF8F5",
    paddingVertical: 24,
    paddingHorizontal: 18,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#F3E5DE",
  },
  loadingHostAvatar: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: "#E8DDD8",
  },
  loadingHostName: {
    width: 140,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#E6D7D1",
    marginTop: 16,
  },
  loadingHostRole: {
    width: 170,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#F0E7E3",
    marginTop: 10,
  },
  loadingStatsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  loadingStatChip: {
    width: 110,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F5ECE8",
  },
  loadingSectionTitle: {
    width: 120,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#E8DDD8",
    marginTop: 28,
  },
  loadingSectionTitleSmall: {
    width: 110,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#E8DDD8",
    marginBottom: 14,
  },
  loadingBodyLine: {
    width: "100%",
    height: 14,
    borderRadius: 7,
    backgroundColor: "#F1E8E4",
    marginTop: 12,
  },
  loadingBodyLineShort: {
    width: "72%",
    height: 14,
    borderRadius: 7,
    backgroundColor: "#F1E8E4",
    marginTop: 10,
  },
  loadingRulesCard: {
    marginTop: 22,
    borderRadius: 22,
    backgroundColor: "#FFFBF9",
    borderWidth: 1,
    borderColor: "#F3E5DE",
    padding: 18,
  },
  loadingRuleLine: {
    width: "100%",
    height: 14,
    borderRadius: 7,
    backgroundColor: "#F2EAE6",
    marginTop: 10,
  },
  loadingJoinButton: {
    width: "100%",
    height: 56,
    borderRadius: 18,
    backgroundColor: "#E4C1B6",
    marginTop: "auto",
  },
  scroll: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  container: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EAD6CF",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FDF9F7",
  },
  iconButtonActive: {
    backgroundColor: "#B75B4F",
    borderColor: "#B75B4F",
  },
  headerTitle: {
    fontSize: 12,
    letterSpacing: 3,
    fontWeight: "700",
    color: "#7B4A40",
  },
  reminderToast: {
    marginTop: 12,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#FFF7F3",
    borderWidth: 1,
    borderColor: "#F4D7CC",
  },
  reminderToastSuccess: {
    backgroundColor: "#F0FDF4",
    borderColor: "#BBF7D0",
  },
  reminderToastError: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  reminderToastText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#7B4A40",
  },
  reminderToastTextError: {
    color: "#991B1B",
  },
  livePillWrap: {
    alignItems: "center",
    marginTop: 18,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#F0D7CF",
    backgroundColor: "#FFFFFF",
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#B75B4F",
    marginRight: 8,
  },
  liveText: {
    color: "#B75B4F",
    fontWeight: "700",
    fontSize: 12,
  },
  roomTitle: {
    textAlign: "center",
    fontSize: 28,
    fontWeight: "700",
    color: "#2F1A14",
    marginTop: 16,
  },
  roomSubtitle: {
    textAlign: "center",
    fontSize: 14,
    color: "#B75B4F",
    marginTop: 10,
    lineHeight: 20,
  },
  hostCard: {
    marginTop: 22,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  hostAvatarWrap: {
    position: "relative",
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 4,
    borderColor: "#F2E4DE",
    alignItems: "center",
    justifyContent: "center",
  },
  hostAvatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
  },
  hostAvatarFallback: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: "#E9D6CF",
    alignItems: "center",
    justifyContent: "center",
  },
  hostAvatarInitial: {
    fontSize: 24,
    color: "#7B4A40",
    fontWeight: "700",
  },
  verifiedBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#B75B4F",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  hostName: {
    marginTop: 12,
    fontSize: 18,
    fontWeight: "700",
    color: "#2F1A14",
  },
  hostRole: {
    marginTop: 4,
    fontSize: 13,
    color: "#B75B4F",
  },
  statsRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  statsItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statsText: {
    fontSize: 13,
    color: "#4F2F27",
    marginLeft: 6,
  },
  dot: {
    marginHorizontal: 8,
    color: "#C9A69B",
  },
  sectionHeader: {
    marginTop: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sectionIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F4E5E0",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionIconLight: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EAD6CF",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#2F1A14",
  },
  sectionBody: {
    marginTop: 10,
    fontSize: 14,
    color: "#5C3A33",
    lineHeight: 22,
  },
  rulesCard: {
    marginTop: 20,
    backgroundColor: "#F3E6E1",
    borderRadius: 20,
    padding: 16,
  },
  ruleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 12,
  },
  ruleCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#F3E6E1",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  ruleText: {
    flex: 1,
    fontSize: 13,
    color: "#5C3A33",
    lineHeight: 19,
  },
  joinBlockedText: {
    marginTop: 16,
    marginBottom: -10,
    color: "#B75B4F",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  joinButton: {
    marginTop: 24,
    backgroundColor: "#B75B4F",
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10,
    shadowColor: "#B75B4F",
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 3,
  },
  joinButtonDisabled: {
    backgroundColor: "#D8C3BC",
    shadowOpacity: 0,
    elevation: 0,
  },
  joinModeOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    justifyContent: "flex-end",
    alignItems: "stretch",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0,
  },
  joinModeSafeArea: {
    width: "100%",
    maxWidth: 380,
  },
  joinModeCard: {
    backgroundColor: "#fff",
    borderRadius: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,

    width: "100%", maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  joinModeIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0F1B3D",
    marginBottom: 12,
  },
  joinModeIcon: {
    width: 30,
    height: 30,
  },
  joinModeTitle: {
    color: "#111827",
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  joinModeText: {
    color: "#6B7280",
    textAlign: "center",
    fontSize: 14,
    lineHeight: 21,
  },
  joinModeActions: {
    gap: 10,
    marginTop: 16,
  },
  joinModeSecondaryBtn: {
    minHeight: 48,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9FAFB",
  },
  joinModeSecondaryText: {
    color: "#374151",
    fontSize: 15,
    fontWeight: "700",
  },
  joinModePrimaryBtn: {
    minHeight: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#B75B4F",
  },
  joinModePrimaryText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  joinText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  errorText: {
    marginTop: 12,
    color: "#B52323",
  },
});
