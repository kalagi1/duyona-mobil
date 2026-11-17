import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import RoomJoinModeSheet from "../components/RoomJoinModeSheet";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { API_CONFIG } from "../src/config/api";
import { useRoomSession } from "../src/context/RoomSessionContext";
import { useShadowMatch } from "../src/context/ShadowMatchContext";
import { isRoomEnded } from "../src/lib/roomDiscovery";
import RoomCover, { isRoomCoverPreset } from "../src/lib/roomCoverPresets";
import { shareContent } from "../src/lib/shareContent";
import apiClient from "../src/lib/apiClient";
import { getAccountRevision, isCurrentAccountRevision } from "../src/services/accountSessions";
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
  const approvalRequestId = String(room?.approvalRequestId || "");
  const { activeRoomSession, expandRoomSession, hydrationDone, openActiveRoomSession, pendingJoinRequest, requestJoinForRoom } = useRoomSession();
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
  const [joinSubmitting, setJoinSubmitting] = useState(false);
  const [reservationPending, setReservationPending] = useState(false);
  const approvalRequestRef = useRef(null);
  const joinInFlight = useRef(false);

  const isRoomClosed = isRoomEnded(currentRoom);
  const isPlannedRoom = String(currentRoom?.room_mode || "").toLowerCase() === "planned";
  const isOwnRoom = Boolean(currentUser?.id) &&
    String(currentUser.id) === String(currentRoom?.user_id ?? currentRoom?.user?.id);
  const isJoinWindowOpen = Boolean(currentRoom?.join_window_opened_at);
  const joinBlockedByPlan =
    !isOwnRoom && isPlannedRoom && !isJoinWindowOpen;
  const reservationFull = Number(currentRoom?.max_participants || 0) > 0 &&
    Number(currentRoom?.reserved_count || 0) >= Number(currentRoom.max_participants);
  const isCurrentRoomActive = Boolean(routeRoomId) && String(activeRoomSession?.roomId) === String(routeRoomId);
  const joinPending = !isCurrentRoomActive && !approvalRequestId &&
    pendingJoinRequest?.status === "pending" && String(pendingJoinRequest.roomId) === String(routeRoomId);
  const primaryActionDisabled = isRoomClosed || (joinBlockedByPlan
    ? reservationPending || (reservationFull && !reminderCreated)
    : joinSubmitting || joinPending || shadowMatch?.status === "searching");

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

  const buildJoinParams = useCallback((targetRoomId, joinAnonymously, isOwner) => {
    const joinIdentity = buildJoinIdentity(joinAnonymously);
    const displayName = joinIdentity.displayName;
    return {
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
  }, [buildJoinIdentity, currentUser?.id]);

  useEffect(() => () => {
    approvalRequestRef.current?.abort();
    approvalRequestRef.current = null;
  }, [routeRoomId, approvalRequestId]);

  const openApprovedRoom = useCallback(async () => {
    if (!hydrationDone || roomLoading || isRoomClosed || joinBlockedByPlan ||
        !currentUser?.id || String(currentRoom?.room_id) !== String(routeRoomId) ||
        approvalRequestRef.current) return;

    if (String(activeRoomSession?.roomId) === String(routeRoomId)) {
      expandRoomSession();
      return;
    }

    const request = new AbortController();
    const accountRevision = getAccountRevision();
    const isCurrent = () => !request.signal.aborted && isCurrentAccountRevision(accountRevision);
    approvalRequestRef.current = request;
    try {
      setError(null);
      const { data } = await apiClient.get(`/rooms/${routeRoomId}/join-request-status`, {
        params: { request_id: approvalRequestId },
        signal: request.signal,
      });
      if (!isCurrent()) return;
      if (isRoomEnded({ is_ended: data?.room_is_ended })) {
        setCurrentRoom(previous => ({ ...previous, is_ended: true }));
        return;
      }
      if (data?.status !== "approved" || String(data?.id) !== approvalRequestId ||
          String(data?.room_id) !== String(routeRoomId)) {
        setError("Bu katılım onayı artık geçerli değil.");
        return;
      }

      const matchingRequest = String(pendingJoinRequest?.requestId) === approvalRequestId &&
        String(pendingJoinRequest?.roomId) === String(routeRoomId) &&
        String(pendingJoinRequest?.joinParams?.userId) === String(currentUser.id);
      const anonymity = data.is_anonymous ?? (matchingRequest ? pendingJoinRequest.isAnonim : undefined);
      if (anonymity == null) {
        setError("Katılım biçimi doğrulanamadı. Lütfen tekrar deneyin.");
        return;
      }
      await openActiveRoomSession({
        roomId: routeRoomId,
        roomTitle: currentRoom?.room_title || "Sohbet Odası",
        minimized: false,
        params: buildJoinParams(routeRoomId, [true, 1, "1"].includes(anonymity), isOwnRoom),
      });
    } catch (err) {
      if (!isCurrent()) return;
      const status = err?.response?.status;
      setError(status === 403 || status === 404
        ? "Bu katılım onayı artık geçerli değil."
        : "Katılım onayı doğrulanamadı. Lütfen tekrar deneyin.");
    } finally {
      if (approvalRequestRef.current === request) approvalRequestRef.current = null;
    }
  }, [
    activeRoomSession?.roomId, approvalRequestId, buildJoinParams, currentRoom?.room_id,
    currentRoom?.room_title, currentUser?.id, expandRoomSession, hydrationDone, isOwnRoom,
    isRoomClosed, joinBlockedByPlan, openActiveRoomSession, pendingJoinRequest, roomLoading, routeRoomId,
  ]);

  const submitJoinRequest = useCallback(async (joinAnonymously = false) => {
    if (joinInFlight.current || joinPending || isRoomClosed) return false;
    const targetRoomId = currentRoom?.room_id || routeRoomId;
    if (!targetRoomId || !currentUser?.id) {
      setError("Oda veya kullanıcı bilgileri yüklenemedi. Lütfen tekrar dene.");
      return false;
    }
    if (joinBlockedByPlan || shadowMatch?.status === "searching") {
      setError(joinBlockedByPlan
        ? "Bu planlı oda henüz katılıma açılmadı."
        : "Gölge sohbette eşleşme beklerken katılım isteği gönderemezsin.");
      return false;
    }
    const joinParams = buildJoinParams(targetRoomId, joinAnonymously === true && roomAllowsAnonymous, isOwnRoom);
    const roomTitle = currentRoom?.room_title || "Sohbet Odası";

    joinInFlight.current = true;
    setJoinSubmitting(true);
    setError(null);
    try {
      if (isOwnRoom) {
        await openActiveRoomSession({
          roomId: targetRoomId, roomTitle, minimized: false, params: joinParams,
        });
        return true;
      }

      const { data } = await apiClient.post(`/rooms/${targetRoomId}/join-request`, {
        is_anonymous: joinParams.isAnonim,
      });
      const requestId = String(data?.request_id ?? data?.id ?? "").trim();
      if (!requestId) throw new Error("Sunucu katılım isteğini doğrulamadı. Lütfen tekrar dene.");

      await requestJoinForRoom({
        requestId,
        roomId: targetRoomId,
        roomTitle,
        roomMode: String(currentRoom?.room_mode || "live"),
        requestedAt: data?.requested_at || new Date().toISOString(),
        username: joinParams.username,
        profileImage: joinParams.profileImage,
        isAnonim: joinParams.isAnonim,
        status: "pending",
        joinParams,
      });
      return true;
    } catch (error) {
      setError(error?.response?.data?.message ||
        (error?.isAxiosError ? "Sunucudan yanıt alınamadı. Lütfen tekrar dene." : error?.message) ||
        "Katılım isteği gönderilemedi. Lütfen tekrar dene.");
      return false;
    } finally {
      joinInFlight.current = false;
      setJoinSubmitting(false);
    }
  }, [
    buildJoinParams, currentRoom, currentUser?.id, isOwnRoom, isRoomClosed, joinBlockedByPlan,
    joinPending, openActiveRoomSession, requestJoinForRoom, roomAllowsAnonymous, routeRoomId, shadowMatch?.status,
  ]);

  const navigateDetail = useCallback(async () => {
    if (approvalRequestId) return openApprovedRoom();
    if (isCurrentRoomActive) return expandRoomSession();
    const hasAnonymousJoinAccess = Boolean(currentUser?.is_premium) &&
      (!currentUser?.premium_until || new Date(currentUser.premium_until).getTime() > Date.now());
    if (!isOwnRoom && hasAnonymousJoinAccess && roomAllowsAnonymous) {
      setError(null);
      setJoinModePromptVisible(true);
      return;
    }

    await submitJoinRequest(false);
  }, [approvalRequestId, currentUser, expandRoomSession, isCurrentRoomActive, isOwnRoom, openApprovedRoom, roomAllowsAnonymous, submitJoinRequest]);

  const handleShare = () => {
    const title = currentRoom?.room_title || "Sohbet Odası";
    const roomKey = currentRoom?.room_id || routeRoomId;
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
    return shareContent("room", roomKey, { title, message: lines.join("\n") });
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
  const autoJoinKey = approvalRequestId ? JSON.stringify([routeRoomId, approvalRequestId]) : routeRoomId;

  useEffect(() => {
    if ((!shouldAutoJoin && !approvalRequestId) || roomLoading || isRoomClosed ||
        autoJoinedRoomId.current === autoJoinKey || (approvalRequestId && !hydrationDone)) return;
    if (!currentRoom?.room_id || !currentUser?.id) return;
    if (isShadowMatchWaiting || joinBlockedByPlan) return;

    const timer = setTimeout(() => {
      autoJoinedRoomId.current = autoJoinKey;
      if (approvalRequestId) {
        openApprovedRoom();
      } else {
        submitJoinRequest(false);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [
    approvalRequestId,
    autoJoinKey,
    hydrationDone,
    openApprovedRoom,
    currentRoom?.room_id,
    currentUser?.id,
    roomLoading,
    isRoomClosed,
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
          onBackPress={() => router.canGoBack() ? router.back() : router.replace("/")}
          rightContent={
            !isRoomClosed && isPlannedRoom && !isOwnRoom ? (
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
            const host = currentRoom?.user;
            const hostName = host?.name || "Moderatör";
            const hostId = String(host?.id || currentRoom?.user_id || "").trim();
            const hasHostProfile = /^[1-9]\d*$/.test(hostId);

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

                <TouchableOpacity
                  style={styles.dtHostRow}
                  disabled={!hasHostProfile}
                  accessibilityRole={hasHostProfile ? "button" : undefined}
                  accessibilityLabel={hasHostProfile ? `${hostName} profilini aç` : undefined}
                  onPress={hasHostProfile ? () => router.push({
                    pathname: "/appointment/detail",
                    params: {
                      id: hostId,
                      role: host?.role || "user",
                      name: host?.name || "",
                      username: host?.username || "",
                      profile_image: host?.profile_image || "",
                      avatar_url: host?.avatar_url || "",
                    },
                  }) : undefined}
                >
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
                  {hasHostProfile && <Ionicons name="chevron-forward" size={18} color="#64748B" />}
                </TouchableOpacity>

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

              </>
            );
          })()}
        </ScrollView>

        <View style={styles.dtFooter}>
          {!joinModePromptVisible && error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
          {!isRoomClosed && isShadowMatchWaiting && !joinBlockedByPlan ? (
            <Text style={styles.joinBlockedText}>Gölge sohbet eşleşmesi bekliyorsun</Text>
          ) : null}
          <TouchableOpacity
            onPress={isRoomClosed ? undefined : joinBlockedByPlan ? handleReminderToggle : navigateDetail}
            style={[
              styles.joinButton,
              styles.dtJoinButton,
              primaryActionDisabled && styles.joinButtonDisabled,
            ]}
            disabled={primaryActionDisabled}
          >
            <Ionicons
              name={isRoomClosed ? "lock-closed-outline" : joinBlockedByPlan ? (reminderCreated ? "bookmark" : "bookmark-outline") : "headset"}
              size={20}
              color="#fff"
            />
            <Text style={styles.joinText}>
              {isRoomClosed ? "Oda Kapandı" : joinBlockedByPlan
                ? reservationPending ? "İşleniyor..." : reminderCreated ? "Yer Ayırtmayı İptal Et" : reservationFull ? "Kontenjan Doldu" : "Yer Ayırt"
                : joinSubmitting ? "Gönderiliyor…" : joinPending ? "Onay bekleniyor"
                : isCurrentRoomActive ? "Odaya Dön" : isOwnRoom && isPlannedRoom ? "Şimdi Katıl" : "Odaya Katıl"}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <RoomJoinModeSheet
        visible={joinModePromptVisible && !isRoomClosed}
        submitting={joinSubmitting}
        error={actionError}
        onClose={() => { if (!joinInFlight.current) setJoinModePromptVisible(false); }}
        onSelect={async (anonymousChoice) => {
          if (await submitJoinRequest(anonymousChoice)) setJoinModePromptVisible(false);
        }}
      />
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
