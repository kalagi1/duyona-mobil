import { RoomSheetBackdrop, RoomSheetHeader } from "./RoomSheetControls";
import ExpertReferralModal from "./ExpertReferralModal";
import { fetchFavoriteManagerIds, setManagerFavorite, subscribeFavoriteManagers, managerIdentity } from "../src/services/favoriteManagers";
import { ROOM_COLORS, ROOM_SHEET } from "../src/theme/roomAppearance";
import { formFieldStyle, formContainerStyle } from "../src/theme/formInput";
import SearchInput from "./SearchInput";
import AppHeader from "./AppHeader";
import AvatarWithFallback from "./AvatarWithFallback";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { openReportPage } from "../src/lib/reportNavigation";
import TurkishUppercaseText from "./TurkishUppercaseText";
import { formatRoomParticipantName, getAvatarInitials, getRoomParticipantPremium, getRoomParticipantProfile, isAnonymousRoomParticipant } from "../src/lib/roomParticipant";
import PremiumBadge from "./PremiumBadge";
import { API_CONFIG } from "@/app/src/config/api";
import { Entypo, Feather, Ionicons, MaterialIcons } from "@expo/vector-icons";
import { ErrorCode, useIAP } from "expo-iap";
import { useQuery } from "@tanstack/react-query";
import { fetchRoomDonationHistory, isAnonymousRoomDonation, mergeRoomDonationEntries, roomDonationId } from "../src/services/roomDonationHistory";
import {
  AudioSession,
  LiveKitRoom,
  isTrackReference,
  useConnectionState,
  useRoomContext,
  useParticipants,
  useTracks,
} from "@livekit/react-native";
import * as Haptics from "expo-haptics";
import { useKeepAwake } from "expo-keep-awake";
import { StatusBar } from "expo-status-bar";
import { router, useLocalSearchParams } from "expo-router";
import { ConnectionState, ParticipantEvent, Track, type Participant } from "livekit-client";
import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, ActivityIndicator, Animated, Dimensions, FlatList, Image, Keyboard, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View, type ImageSourcePropType } from "react-native";
import SnakeLoader from "./SnakeLoader";
import { Alert } from "../src/lib/feedback/store";
import Modal, { ModalSuspendedContext } from "./AppModal";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import socket from "../helper/socket";
import { useRoomSession } from "../src/context/RoomSessionContext";
import apiClient from "../src/lib/apiClient";
import {
  confirmRoomDonationPurchase,
  findDonationProduct,
  getDonationPackageOptions,
  getDonationProductId,
  getDonationProductIds,
} from "../src/services/donationIapService";
import { ensureLivekitPermissions } from "../src/lib/livekitPermissions";
import { closeAblyClient, getAblyClient } from "../src/services/ablyClient";
import InfoCard from "./InfoCard";
import SurveyBuilder from "./SurveyBuilder";

const DEFAULT_WS = "https://duyona-ia8oh2zl.livekit.cloud";
const OWNER_ABSENCE_TIMEOUT_SECONDS = 300;
const PRIMARY = ROOM_COLORS.accent;
const ROOM_CLOSED_NOTICE_KEY = "@duyona_room_closed_notice_v1";
const CRISIS_DEFAULT_MESSAGE =
  "Yazdıklarını önemsiyorum, yalnız değilsin. Şu an kendine zarar verme düşüncen varsa lütfen hemen 112'yi ara. İstersen bir uzmanımızla özel olarak da konuşabilirsin.";
const SHADOW_GHOST_ICON = require("../../assets/images/icon-profile.png");
const DONATION_50_IMAGE = require("../../assets/images/donation-50.jpeg");
const DONATION_100_IMAGE = require("../../assets/images/donation-100.jpeg");
const DONATION_200_IMAGE = require("../../assets/images/donation-200.jpeg");
const getDonationPackageImage = (
  amount: string | number,
): ImageSourcePropType => {
  const normalizedAmount = String(amount);
  if (normalizedAmount === "100") return DONATION_100_IMAGE;
  if (normalizedAmount === "200") return DONATION_200_IMAGE;
  return DONATION_50_IMAGE;
};
const getPersistentMicKey = (roomId: any, username: any) =>
  `@duyona_room_persistent_mic:${String(roomId || "")}:${String(username || "")
    .trim()
    .toLowerCase()}`;

const normalizeParticipantKey = (value: any) =>
  String(value || "")
    .trim()
    .toLowerCase();
const formatDonationEventDate = (value: any) => {
  const parsed = value ? new Date(value) : new Date();
  if (Number.isNaN(parsed.getTime())) {
    return {
      dateLabel: "",
      dateRaw: String(value || ""),
    };
  }

  return {
    dateLabel: parsed.toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }),
    dateRaw: parsed.toISOString(),
  };
};

const normalizeList = (raw: any) => {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  const keys = ["items", "data", "results", "users"];
  for (const key of keys) {
    if (Array.isArray(raw?.[key])) return raw[key];
  }
  return [];
};

const toAbsoluteMedia = (raw: any) => {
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

const safeAblyPublish = (channel: any, eventName: string, payload: any) => {
  try {
    const result = channel?.publish?.(eventName, payload);
    if (result && typeof result.catch === "function") {
      result.catch(() => {});
    }
  } catch {}
};

const isPurchaseCancelledError = (error: any) => {
  if (error?.code === ErrorCode.UserCancelled) {
    return true;
  }

  const message = String(error?.message || error?.debugMessage || "")
    .trim()
    .toLowerCase();

  return (
    message.includes("user canceled") ||
    message.includes("user cancelled") ||
    message.includes("purchase cancelled") ||
    message.includes("purchase canceled")
  );
};

const safeAblySubscribe = (channel: any, eventName: string, listener: any) => {
  try {
    const result = channel?.subscribe?.(eventName, listener);
    if (result && typeof result.catch === "function") {
      result.catch(() => {});
    }
  } catch {}
};

const normalizeRoomUserEntry = (user: any) => {
  const nestedUser =
    user?.user && typeof user.user === "object" ? user.user : null;
  const profileImage = toAbsoluteMedia(
    user?.profile_image ||
      user?.avatar_url ||
      user?.avatarUrl ||
      user?.avatar ||
      user?.profileImage ||
      user?.profilePhoto ||
      user?.profile_photo ||
      user?.profile_photo_url ||
      user?.photo ||
      user?.photo_url ||
      user?.image ||
      user?.image_url ||
      user?.cover_profile ||
      nestedUser?.profile_image ||
      nestedUser?.avatar_url ||
      nestedUser?.avatarUrl ||
      nestedUser?.avatar ||
      nestedUser?.profileImage ||
      nestedUser?.profilePhoto ||
      nestedUser?.profile_photo ||
      nestedUser?.profile_photo_url ||
      nestedUser?.photo ||
      nestedUser?.photo_url ||
      nestedUser?.image ||
      nestedUser?.image_url ||
      null,
  );

  return {
    ...nestedUser,
    ...user,
    id: user?.id || user?.user_id || nestedUser?.id || null,
    user_id: user?.user_id || user?.id || nestedUser?.id || null,
    username: user?.username || nestedUser?.username || "",
    name:
      user?.name ||
      user?.full_name ||
      nestedUser?.name ||
      nestedUser?.full_name ||
      "",
    full_name:
      user?.full_name ||
      user?.name ||
      nestedUser?.full_name ||
      nestedUser?.name ||
      "",
    profile_image: profileImage,
    avatar_url: profileImage,
    profileImage: profileImage,
    persistent_mic:
      user?.persistent_mic ||
      user?.persistentMicAccess ||
      user?.persistentMic ||
      nestedUser?.persistent_mic ||
      nestedUser?.persistentMicAccess ||
      nestedUser?.persistentMic ||
      false,
  };
};

const getInviteAccent = (name = "") => {
  const palette = [
    "#A34A38",
    "#7C3AED",
    "#0891B2",
    "#E11D48",
    "#16A34A",
    "#EA580C",
    "#2563EB",
  ];
  const sum = String(name)
    .split("")
    .reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return palette[sum % palette.length];
};

const isQuestionPayload = (msg: any) => {
  const type = String(
    msg?.type || msg?.message_type || msg?.kind || "",
  ).toLowerCase();
  return Boolean(
    type === "question" ||
    msg?.question ||
    msg?.isQuestion === true ||
    msg?.fromQuestion === true,
  );
};

const isSurveyEndedNoticePayload = (msg: any) => {
  const type = String(
    msg?.type || msg?.message_type || msg?.kind || "",
  ).toLowerCase();
  const sender = String(msg?.sender || "").toLowerCase();
  const message = String(msg?.message || "").toLowerCase();
  return (
    type === "survey_ended_notice" ||
    msg?.surveyEnded === true ||
    (sender === "sistem" && message.includes("anket sonlandırıldı"))
  );
};

const isSurveySyncRequestPayload = (msg: any) => {
  const type = String(
    msg?.type || msg?.message_type || msg?.kind || "",
  ).toLowerCase();
  return type === "survey_sync_request" || msg?.surveySyncRequest === true;
};

const isMicRequestPayload = (msg: any) => {
  const type = String(
    msg?.type || msg?.message_type || msg?.kind || "",
  ).toLowerCase();
  return type === "mic_request" || msg?.micRequest === true;
};

const isRoomClosedNoticePayload = (msg: any) => {
  const type = String(
    msg?.type || msg?.message_type || msg?.kind || "",
  ).toLowerCase();
  const message = String(msg?.message || "")
    .trim()
    .toLowerCase();
  return (
    type === "room_closed_notice" ||
    msg?.roomClosed === true ||
    message === "oda kapatıldı."
  );
};

const hasRenderableChatContent = (msg: any) => {
  const message = String(msg?.message || "").trim();
  if (message.length > 0) return true;

  const type = String(
    msg?.type || msg?.message_type || msg?.kind || "",
  ).toLowerCase();
  if (["donation", "system_notice"].includes(type)) return true;

  return false;
};

const isEmptyChatPayload = (msg: any) => {
  const type = String(
    msg?.type || msg?.message_type || msg?.kind || "",
  ).toLowerCase();
  const sender = String(msg?.sender || msg?.username || "").trim();

  if (
    isQuestionPayload(msg) ||
    isSurveyEndedNoticePayload(msg) ||
    isSurveySyncRequestPayload(msg) ||
    isMicRequestPayload(msg) ||
    isRoomClosedNoticePayload(msg)
  ) {
    return false;
  }

  if (hasRenderableChatContent(msg)) {
    return false;
  }

  if (type && ["chat", "message", "text"].includes(type)) {
    return true;
  }

  return !hasRenderableChatContent(msg) && (!!sender || !type);
};

const normalizeQuestionEntry = (raw: any, currentUsername?: string, currentUserId?: string | number) => {
  const payload =
    raw?.question && typeof raw.question === "object" ? raw.question : raw;
  const message = String(
    payload?.question ||
      payload?.message ||
      raw?.question ||
      raw?.message ||
      "",
  ).trim();
  const sender = String(
    payload?.sender ||
      raw?.sender ||
      payload?.username ||
      raw?.username ||
      "Kullanıcı",
  ).trim();
  const createdAt = String(
    payload?.created_at ||
      raw?.created_at ||
      new Date().toLocaleTimeString().slice(0, 5),
  );
  const senderId = payload?.userId || payload?.user_id || raw?.userId || raw?.user_id;
  const id =
    payload?.client_question_id ||
    raw?.client_question_id ||
    payload?.id ||
    raw?.id ||
    `${senderId || sender}-${createdAt}-${message}`.replace(/\s+/g, "-").toLowerCase();

  return {
    id: String(id),
    sender,
    message,
    created_at: createdAt,
    mine: senderId && currentUserId
      ? String(senderId) === String(currentUserId)
      : String(sender) === String(currentUsername || ""),
  };
};

const getSurveyIdentity = (raw: any) => {
  const questions = Array.isArray(raw?.questions) ? raw.questions : [];
  const firstQuestion = questions[0] || {};
  const optionsKey = Array.isArray(firstQuestion?.options)
    ? firstQuestion.options
        .map((option: any) => String(option || "").trim())
        .join("|")
    : "";

  return String(
    firstQuestion?.id ||
      raw?.survey_id ||
      `${String(firstQuestion?.title || "").trim()}::${optionsKey}`,
  ).trim();
};

const normalizeVoteBuckets = (rawVotes: any, optionCount = 0) => {
  if (Array.isArray(rawVotes)) {
    const normalized = rawVotes.map((value) => Number(value || 0));
    if (optionCount > normalized.length) {
      return [
        ...normalized,
        ...Array.from({ length: optionCount - normalized.length }, () => 0),
      ];
    }
    return normalized;
  }

  if (rawVotes && typeof rawVotes === "object") {
    const values = Array.from({ length: optionCount }, (_, index) =>
      Number(rawVotes?.[index] || rawVotes?.[String(index)] || 0),
    );
    return values;
  }

  return Array.from({ length: optionCount }, () => 0);
};

const getSurveyOptionCount = (raw: any) => {
  const surveyPayload =
    raw?.resultsSurvey && typeof raw.resultsSurvey === "object"
      ? raw.resultsSurvey
      : raw;

  if (Array.isArray(surveyPayload?.questions?.[0]?.options)) {
    return surveyPayload.questions[0].options.length;
  }

  if (Array.isArray(raw?.options)) {
    return raw.options.length;
  }

  if (Array.isArray(raw?.results)) {
    return raw.results.length;
  }

  return 0;
};

const resolveSurveyVotes = (raw: any, fallbackCount = 0) => {
  const optionCount = Math.max(
    Number(fallbackCount || 0),
    getSurveyOptionCount(raw),
    Array.isArray(raw?.votes) ? raw.votes.length : 0,
    raw?.votes && typeof raw.votes === "object"
      ? Object.keys(raw.votes).length
      : 0,
    Array.isArray(raw?.results) ? raw.results.length : 0,
  );

  if (
    Array.isArray(raw?.votes) ||
    (raw?.votes && typeof raw.votes === "object")
  ) {
    return normalizeVoteBuckets(raw.votes, optionCount);
  }

  if (Array.isArray(raw?.results)) {
    return raw.results.map((entry: any) =>
      Number(
        entry?.votes ?? entry?.vote_count ?? entry?.count ?? entry?.total ?? 0,
      ),
    );
  }

  const surveyPayload =
    raw?.resultsSurvey && typeof raw.resultsSurvey === "object"
      ? raw.resultsSurvey
      : raw;
  const questionOptions = Array.isArray(surveyPayload?.questions?.[0]?.options)
    ? surveyPayload.questions[0].options
    : [];

  if (questionOptions.length > 0) {
    return questionOptions.map((option: any) =>
      Number(
        option?.votes ??
          option?.vote_count ??
          option?.votes_count ??
          option?.count ??
          option?.total ??
          0,
      ),
    );
  }

  return Array.from({ length: optionCount }, () => 0);
};

// ============================================================
// ------------------------ MAIN SCREEN ------------------------
// ============================================================
export default function LiveRoomExperience({
  item: providedItem = null,
  embedded = false,
}: {
  item?: any;
  embedded?: boolean;
} = {}) {
  useKeepAwake();
  const routeItem: any = useLocalSearchParams();
  const item: any = providedItem || routeItem;
  const { closeRoomSession } = useRoomSession();
  const [token, setToken] = useState(null);
  const [wsUrl, setWsUrl] = useState(DEFAULT_WS);
  const [confirmedIdentity, setConfirmedIdentity] = useState<{ isAnonymous: boolean; name: string } | null>(null);
  const [isAnonimParent, setIsAnonimParent] = useState(false);
  const [permissionChecked, setPermissionChecked] = useState(
    Platform.OS === "web",
  );
  const [permissionsReady, setPermissionsReady] = useState(
    Platform.OS === "web",
  );

  const requestPermissions = async () => {
    const ok = await ensureLivekitPermissions({
      camera: false,
      microphone: true,
    });
    setPermissionChecked(true);
    setPermissionsReady(ok);
    return ok;
  };

  useEffect(() => {
    requestPermissions();
  }, []);

  const tokenDisplayName = isAnonymousRoomParticipant(item) ? "Rumuz" : item.username;
  const [tokenError, setTokenError] = useState("");
  const [tokenAttempt, setTokenAttempt] = useState(0);
  useEffect(() => {
    if (!permissionsReady) return;
    let active = true;
    setTokenError("");
    apiClient
      .post("/rooms/token", {
        room_id: item.roomId,
        display_name: tokenDisplayName,
      })
      .then(({ data }) => {
        if (!active) return;
        if (typeof data.is_anonymous === "boolean") {
          setConfirmedIdentity({
            isAnonymous: data.is_anonymous,
            name: data.is_anonymous ? "Rumuz" : data.display_name || tokenDisplayName,
          });
        }
        if (!data?.token) {
          setTokenError("Odaya şu an katılamadın. Lütfen tekrar dene.");
          return;
        }
        setToken(data.token);
        setWsUrl(data.ws_url || DEFAULT_WS);
      })
      .catch((err) => {
        if (!active) return;
        console.log(err);
        const serverMessage = err?.response?.data?.message;
        setTokenError(
          typeof serverMessage === "string" && serverMessage.trim()
            ? serverMessage.trim()
            : "Odaya şu an katılamadın. Bağlantını kontrol edip tekrar dene.",
        );
      });
    return () => { active = false; };
  }, [permissionsReady, item.roomId, tokenDisplayName, tokenAttempt]);

  useEffect(() => {
    if (!permissionsReady) return;
    setIsAnonimParent(parseInt(item?.isAnonim));
    AudioSession.startAudioSession();
    return () => AudioSession.stopAudioSession();
  }, [permissionsReady, item?.isAnonim]);

  const sessionItem = useMemo(() => {
    if (!confirmedIdentity) return item;
    const { isAnonymous, name } = confirmedIdentity;
    return {
      ...item,
      username: name,
      name,
      displayName: name,
      isAnonim: isAnonymous ? 1 : 0,
      is_anonim: isAnonymous,
      is_anonymous: isAnonymous,
      anonymousAvatar: isAnonymous ? 1 : 0,
      profileImage: isAnonymous ? "" : item.profileImage,
    };
  }, [confirmedIdentity, item]);

  const cancelRoomEntry = () => {
    if (embedded) {
      closeRoomSession().catch(() => {});
      return;
    }

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/rooms");
    }
  };

  if (!permissionChecked) {
    return <RoomLoadingSkeleton label="İzinler hazırlanıyor..." />;
  }

  if (!permissionsReady) {
    return (
      <View style={styles.center}>
        <Text style={styles.permissionText}>
          Sesli sohbete katılmak için mikrofon iznine ihtiyacımız var. İzni
          reddettiysen cihaz ayarlarından açabilirsin.
        </Text>
        <TouchableOpacity
          style={styles.permissionBtn}
          onPress={async () => {
            const ok = await requestPermissions();
            if (!ok) {
              Linking.openSettings().catch(() => {});
            }
          }}
        >
          <Text style={styles.permissionBtnText}>Devam Et</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.permissionSecondaryBtn}
          onPress={() => Linking.openSettings().catch(() => {})}
        >
          <Text style={styles.permissionSecondaryText}>Ayarları Aç</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.permissionSecondaryBtn} onPress={cancelRoomEntry}>
          <Text style={styles.permissionSecondaryText}>Vazgeç</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!token && tokenError) {
    return (
      <View style={styles.center}>
        <Text style={styles.permissionText}>{tokenError}</Text>
        <TouchableOpacity
          style={styles.permissionBtn}
          onPress={() => setTokenAttempt((value) => value + 1)}
        >
          <Text style={styles.permissionBtnText}>Tekrar Dene</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.permissionSecondaryBtn} onPress={cancelRoomEntry}>
          <Text style={styles.permissionSecondaryText}>Vazgeç</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!token) return <RoomLoadingSkeleton label="Oda hazırlanıyor..." />;

  return (
    <SafeAreaView
      style={styles.roomChrome}
      edges={["top", "bottom", "left", "right"]}
    >
      <StatusBar style="dark" backgroundColor="#FFFFFF" />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <LiveKitRoom
          serverUrl={wsUrl}
          token={token}
          connect={true}
          audio={true}
          video={false}
        >
          <RoomView item={sessionItem} embedded={embedded} />
        </LiveKitRoom>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function useParticipantVoice(participant?: Participant | null) {
  const [voice, setVoice] = useState<{ participant: Participant; micEnabled: boolean; speaking: boolean } | null>(null);

  useEffect(() => {
    if (!participant) return;
    const update = () => {
      const micEnabled = participant.isMicrophoneEnabled;
      const speaking = micEnabled && participant.isSpeaking;
      setVoice(previous =>
        previous?.participant === participant && previous.micEnabled === micEnabled && previous.speaking === speaking
          ? previous
          : { participant, micEnabled, speaking }
      );
    };
    const events = [
      ParticipantEvent.IsSpeakingChanged,
      ParticipantEvent.TrackMuted,
      ParticipantEvent.TrackUnmuted,
      ParticipantEvent.TrackPublished,
      ParticipantEvent.TrackUnpublished,
      ParticipantEvent.LocalTrackPublished,
      ParticipantEvent.LocalTrackUnpublished,
    ] as const;
    events.forEach(event => participant.on(event, update));
    update();
    return () => events.forEach(event => participant.off(event, update));
  }, [participant]);

  if (participant && voice?.participant === participant) return voice;
  const micEnabled = participant?.isMicrophoneEnabled ?? false;
  return { micEnabled, speaking: micEnabled && !!participant?.isSpeaking };
}

function RoomTopBar({ title, onLeave, onInfo, onMinimize }: {
  title: string;
  onLeave: () => void;
  onInfo: () => void;
  onMinimize?: () => void;
}) {
  return (
    <View style={styles.roomTopBarShell}>
      <View style={styles.roomTopBar}>
        <View style={styles.roomTitleWrap}>
          <View style={styles.roomKindRow}>
            <Ionicons name="people" size={16} color={ROOM_COLORS.accent} accessible={false} importantForAccessibility="no" />
            <Text style={styles.roomKind}>Grup sohbeti</Text>
          </View>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.roomTitle}>{title}</Text>
        </View>
        <View style={styles.topActionsRow}>
          {onMinimize ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Sohbet odasını küçült"
              onPress={onMinimize}
              style={styles.minimizeBtnTop}
            >
              <Ionicons name="chevron-down" size={15} color={ROOM_COLORS.action} accessible={false} />
              <Text style={styles.minimizeBtnTopText}>Küçült</Text>
            </TouchableOpacity>
          ) : null}
          <AppHeader.IconButton
            icon="information-circle-outline"
            accessibilityLabel="Oda detayları"
            onPress={onInfo}
            color={ROOM_COLORS.muted}
            style={styles.roomInfoButton}
            hitSlop={{ top: 0, bottom: 0, left: 0, right: 0 }}
          />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Odadan ayrıl"
            onPress={onLeave}
            style={styles.leaveBtnTop}
          >
            <Text style={styles.leaveBtnTopText}>Ayrıl</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function RoomHostStage({ name, participant, premiumUser, children }: {
  name: string;
  premiumUser?: any;
  participant?: Participant | null;
  children: React.ReactNode;
}) {
  const { micEnabled, speaking } = useParticipantVoice(participant);

  return (
    <View style={styles.managerWrap}>
      <View pointerEvents="none" accessible={false} style={styles.stageDecoration}>
        <View style={styles.stageOrbitOuter} />
        <View style={styles.stageOrbitInner} />
      </View>
      <View style={styles.managerRow}>
        {children}
        <View style={styles.stageMeta}>
          <View style={styles.managerBadge}>
            <Ionicons name="shield-checkmark-outline" size={12} color="#FFE6DB" accessible={false} importantForAccessibility="no" />
            <Text style={styles.managerBadgeText}>Masa yöneticisi</Text>
          </View>
          <View style={styles.participantNameRow}>
            <Text accessibilityRole="header" style={[styles.managerName, styles.participantNameLabel]} numberOfLines={2}>{name}</Text>
            <PremiumBadge user={premiumUser} size={15} />
          </View>
          {participant && (
            <View style={[styles.hostVoiceStatus, speaking && styles.hostVoiceStatusSpeaking]}>
              {speaking && <View style={styles.hostVoiceDot} />}
              <Text style={[styles.hostVoiceText, speaking && styles.hostVoiceTextSpeaking]}>
                {speaking ? "Konuşuyor" : micEnabled ? "Mikrofon açık" : "Mikrofon kapalı"}
              </Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const RoomLoadingSkeleton = ({ label }: { label: string }) => (
  <SafeAreaView style={styles.loadingShell}>
    <View style={styles.loadingHeaderRow}>
      <View style={styles.loadingHeaderChip} />
      <View style={styles.loadingHeaderButton} />
    </View>
    <View style={styles.loadingHero}>
      <View style={styles.loadingAvatarLarge} />
      <View style={styles.loadingLineWide} />
      <View style={styles.loadingLineMedium} />
    </View>
    <View style={styles.loadingGrid}>
      {Array.from({ length: 6 }).map((_, index) => (
        <View key={`room-loading-${index}`} style={styles.loadingParticipant}>
          <View style={styles.loadingAvatarSmall} />
          <View style={styles.loadingLineSmall} />
        </View>
      ))}
    </View>
    <View style={styles.loadingBottomDock}>
      <View style={styles.loadingBottomRow}>
        <View style={styles.loadingChipWide} />
        <View style={styles.loadingChipWide} />
      </View>
      <View style={styles.loadingBottomRow}>
        <View style={styles.loadingChip} />
        <View style={styles.loadingChip} />
        <View style={styles.loadingChip} />
      </View>
      <View style={styles.loadingComposerRow}>
        <View style={styles.loadingComposerInput} />
        <View style={styles.loadingRoundButton} />
        <View style={styles.loadingRoundButton} />
      </View>
      <Text style={styles.loadingLabel}>{label}</Text>
    </View>
  </SafeAreaView>
);

// ============================================================
// ------------------------ ROOM VIEW --------------------------
// ============================================================
const RoomView = ({ item, embedded = false }: any) => {
  const insets = useSafeAreaInsets();
  const isAnonymousSession = isAnonymousRoomParticipant(item);
  const sessionAvatarUrl = useMemo(
    () => (isAnonymousSession ? "" : getUserProfileImage(item)),
    [isAnonymousSession, item],
  );
  const sessionSenderName = useMemo(
    () =>
      isAnonymousSession
        ? "Rumuz"
        : String(item?.username || item?.name || "Kullanıcı").trim(),
    [isAnonymousSession, item?.name, item?.username],
  );
  const [persistentMicAccess, setPersistentMicAccess] = useState(false);
  const sessionIdentityPayload = useMemo(
    () => ({
      username: sessionSenderName,
      user: sessionSenderName,
      name: sessionSenderName,
      sender: sessionSenderName,
      requester: sessionSenderName,
      requester_name: sessionSenderName,
      userId: item?.userId || null,
      profile_image: sessionAvatarUrl,
      avatar_url: sessionAvatarUrl,
      persistent_mic: persistentMicAccess,
      persistentMicAccess,
      isAnonim: isAnonymousSession ? 1 : 0,
      is_anonymous: isAnonymousSession ? 1 : 0,
      anonymousAvatar: isAnonymousSession ? 1 : 0,
    }),
    [
      isAnonymousSession,
      item?.userId,
      persistentMicAccess,
      sessionAvatarUrl,
      sessionSenderName,
    ],
  );
  const tracks = useTracks([Track.Source.Microphone]);
  const roomParticipants = useParticipants();
  const participantsByIdentity = useMemo(
    () => new Map((roomParticipants || []).map(participant => [participant.identity, participant])),
    [roomParticipants],
  );
  const micBlinkAnim = useRef(new Animated.Value(1)).current;
  const showQuestionRef = useRef(false);
  const surveyDataRef = useRef<any>({});
  const votesRef = useRef<number[]>([]);
  const processedPollVoteEventsRef = useRef<Set<string>>(new Set());
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const roomMinimized = useContext(ModalSuspendedContext);
  const [privacyNotice, setPrivacyNotice] = useState<"pending" | "visible" | "dismissed">("pending");
  const [showChat, setShowChat] = useState(false);
  const [showPoll, setShowPoll] = useState(false);
  const { closeRoomSession, minimizeRoomSession } = useRoomSession();
  const [showQuestion, setShowQuestion] = useState(false);
  const [{ questions: questionFeed, unseen: unseenQuestionCount }, setRoomQuestions] =
    useState<{ questions: any[]; unseen: number }>({ questions: [], unseen: 0 });
  const [surveyVisible, setSurvetVisible] = useState(false);
  const [surveyData, setSurveyData] = useState({});
  const [showInfo, setShowInfo] = useState(false);
  const [infoNonce, setInfoNonce] = useState(0);
  const [infoTitle, setInfoTitle] = useState("");
  const [infoActionLabel, setInfoActionLabel] = useState("");
  const [infoAvatar, setInfoAvatar] = useState<string | ImageSourcePropType>("");
  const [infoHideAccent, setInfoHideAccent] = useState(false);
  const [showDonate, setShowDonate] = useState(false);
  const [donateBusy, setDonateBusy] = useState(false);
  const pendingDonationPurchaseRef = useRef<any>(null);
  const processedDonationPurchaseIdsRef = useRef<Set<string>>(new Set());
  const [showDonationHistory, setShowDonationHistory] = useState(false);
  const [unseenDonationCount, setUnseenDonationCount] = useState(0);
  const donationHistoryVisible = useRef(false);
  const [liveDonationEntries, setLiveDonationEntries] = useState<any[]>([]);
  const [selectedOption, setSelectedOption] = useState(null);
  const [votes, setVotes] = useState([]);
  const [totalVotesCount, setTotalVotesCount] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAnonim, setIsAnonim] = useState(false);
  const [messages, setMessages] = useState([]);
  const recentChatMessages = useMemo(() => {
    return messages.filter((message: any) => {
      const type = String(message?.type || message?.message_type || message?.kind || "").toLowerCase();
      const text = String(message?.message || "").trim();
      return text && !text.includes("💝") && message?.sender !== "Sistem"
        && type !== "donation" && type !== "system_notice"
        && !isQuestionPayload(message) && !isEmptyChatPayload(message);
    }).slice(-2);
  }, [messages]);
  const [micRequests, setMicRequests] = useState([]);
  const [showMicAdmin, setShowMicAdmin] = useState(false);
  const [joinRequests, setJoinRequests] = useState<any[]>([]);
  const [approvedAnonymousIds, setApprovedAnonymousIds] = useState<Set<string>>(() => new Set());
  const approvalVersion = useRef(0);
  const updateApprovedJoinIdentity = useCallback((request: any, anonymous: boolean) => {
    const id = normalizeParticipantKey(request?.requester_id ?? request?.user_id ?? request?.requester?.id);
    if (!id) return;
    approvalVersion.current += 1;
    setApprovedAnonymousIds(previous => {
      if (previous.has(id) === anonymous) return previous;
      const next = new Set(previous);
      if (anonymous) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const [showJoinRequestsAdmin, setShowJoinRequestsAdmin] = useState(false);
  const [showRoomInfo, setShowRoomInfo] = useState(false);
  const [favoriteManagers, setFavoriteManagers] = useState<string[]>([]);
  const [muted, setMuted] = useState(parseInt(item?.isAdmin) ? false : true);
  const [allowMic, setAllowMic] = useState(false);
  const [persistentMicMemberKeys, setPersistentMicMemberKeys] = useState<
    string[]
  >([]);
  const [micRequestPending, setMicRequestPending] = useState(false);
  const [micRequestWithdrawing, setMicRequestWithdrawing] = useState(false);
  const pendingMicRequestRef = useRef<{
    request_key: string;
    roomId: string;
    userId?: string | null;
  } | null>(null);
  const withdrawingMicRequestRef = useRef<{
    requestKey: string;
    completion: Promise<void>;
  } | null>(null);
  const [micRequestRejected, setMicRequestRejected] = useState(false);
  const [trackLoaded, setTracksLoaded] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [showParticipantActions, setShowParticipantActions] = useState(false);
  const [kickedParticipantKeys, setKickedParticipantKeys] = useState<string[]>(
    [],
  );
  const [anonimUsers, setAnonimUsers] = useState([]);
  const [roomUsers, setRoomUsers] = useState([]);
  const [isNewMessage, setIsNewMessage] = useState(false);
  const [newMessageCounter, setNewMessageCounter] = useState(0);
  const lastSurveyNoticeRef = useRef<string | null>(null);
  const [currentRoom, setCurrentRoom] = useState({});
  const [roomMetaLoaded, setRoomMetaLoaded] = useState(false);
  const [roomUsersSynced, setRoomUsersSynced] = useState(false);
  const [ownerAbsentRemaining, setOwnerAbsentRemaining] = useState(0);
  const [showOwnerAbsentBanner, setShowOwnerAbsentBanner] = useState(false);
  const forcedEndHandledRef = useRef(false);
  const ownerAbsenceStartedRef = useRef(false);
  const [showInviteSearch, setShowInviteSearch] = useState(false);
  const [showExpertReferral, setShowExpertReferral] = useState(false);
  const [inviteQuery, setInviteQuery] = useState("");
  const [inviteCandidates, setInviteCandidates] = useState<any[]>([]);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteSendingId, setInviteSendingId] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState("");
  const [invitedUserIds, setInvitedUserIds] = useState<string[]>([]);
  const [joinRequestLoadingKey, setJoinRequestLoadingKey] = useState<
    string | null
  >(null);
  const [joinRequestLoadingMode, setJoinRequestLoadingMode] = useState<
    "approve" | "reject" | null
  >(null);
  const [micRequestLoadingKey, setMicRequestLoadingKey] = useState<
    string | null
  >(null);
  const [micRequestLoadingMode, setMicRequestLoadingMode] = useState<
    "approve" | "approve_permanent" | "reject" | null
  >(null);
  const [endedSurveyData, setEndedSurveyData] = useState<any>(null);
  const [endedSurveyVotes, setEndedSurveyVotes] = useState<number[]>([]);
  const [showEndedSurveyResults, setShowEndedSurveyResults] = useState(false);
  const [pollResultsOnly, setPollResultsOnly] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const seenDonationNoticeIdsRef = useRef<Set<string>>(new Set());
  const syncedPersistentMicRoomIdsRef = useRef<Set<string>>(new Set());
  const closedMicRequestKeysRef = useRef<Set<string>>(new Set());
  const clearPendingMicRequest = useCallback(() => {
    pendingMicRequestRef.current = null;
    setMicRequestPending(false);
  }, []);

  const markMicRequestPending = (request: NonNullable<typeof pendingMicRequestRef.current>) => {
    if (pendingMicRequestRef.current || withdrawingMicRequestRef.current) return false;
    pendingMicRequestRef.current = request;
    setMicRequestRejected(false);
    setMicRequestPending(true);
    return true;
  };

  const withdrawMicRequest = async () => {
    const request = pendingMicRequestRef.current;
    if (!request || withdrawingMicRequestRef.current) return;

    const { roomId, request_key, userId } = request;
    const completion = Promise.resolve().then(async () => {
      try {
        const client = getAblyClient();
        if (client.connection.state === "disabled") throw new Error("Realtime disabled");
        const channel = client.channels.get(`room:mic:${roomId}`);
        await channel.publish("mic_request.withdrawn", { roomId, request_key, userId });
        if (pendingMicRequestRef.current === request) clearPendingMicRequest();
      } catch {
        if (pendingMicRequestRef.current === request) {
          showInfoBanner("El kaldırma isteği geri alınamadı. Tekrar dene.");
        }
      }
    });
    withdrawingMicRequestRef.current = { requestKey: request_key, completion };
    setMicRequestWithdrawing(true);
    try {
      await completion;
    } finally {
      if (withdrawingMicRequestRef.current?.completion === completion) {
        withdrawingMicRequestRef.current = null;
        setMicRequestWithdrawing(false);
      }
    }
  };

  const takePendingMicDecision = useCallback(async (requestKey?: string) => {
    const pending = pendingMicRequestRef.current;
    if (!pending || (requestKey && pending.request_key !== requestKey)) return false;

    const withdrawal = withdrawingMicRequestRef.current;
    if (withdrawal?.requestKey === pending.request_key) await withdrawal.completion;
    if (pendingMicRequestRef.current !== pending) return false;
    clearPendingMicRequest();
    return true;
  }, [clearPendingMicRequest]);

  const resetMicRealtimeState = useCallback(() => {
    setMicRequests([]);
    setShowMicAdmin(false);
    setMicRequestLoadingKey(null);
    setMicRequestLoadingMode(null);
    clearPendingMicRequest();
    withdrawingMicRequestRef.current = null;
    setMicRequestWithdrawing(false);
    setMicRequestRejected(false);
    closedMicRequestKeysRef.current.clear();
  }, [clearPendingMicRequest]);
  const donationProductIds = useMemo(
    () => getDonationProductIds(Platform.OS),
    [],
  );
  const {
    connected: donationStoreConnected,
    products: donationStoreProducts,
    fetchProducts: fetchDonationProducts,
    finishTransaction: finishDonationTransaction,
    reconnect: reconnectDonationStore,
    requestPurchase: requestDonationPurchase,
  } = useIAP({
    onPurchaseSuccess: async (purchase) => {
      if (!pendingDonationPurchaseRef.current) return;
      const purchaseKey = String(
        purchase?.transactionId ||
          purchase?.purchaseToken ||
          purchase?.id ||
          purchase?.productId ||
          "",
      ).trim();
      if (
        purchaseKey &&
        processedDonationPurchaseIdsRef.current.has(purchaseKey)
      ) {
        pendingDonationPurchaseRef.current = null;
        return;
      }
      if (purchaseKey) {
        processedDonationPurchaseIdsRef.current.add(purchaseKey);
      }

      setDonateBusy(true);
      try {
        const pendingDonation = pendingDonationPurchaseRef.current;
        const confirmedDonation = await confirmRoomDonationPurchase({
          roomId: pendingDonation?.roomId || item?.roomId || "",
          amount: Number(pendingDonation?.tokens || 0),
          productId:
            pendingDonation?.productId ||
            purchase?.productId ||
            purchase?.id ||
            null,
          purchase,
          isAnonymous: pendingDonation.isAnonymous,
          platform: Platform.OS,
        });
        const donationId = roomDonationId(confirmedDonation);
        if (donationId) {
          const anonymous = pendingDonation.isAnonymous || isAnonymousRoomDonation(confirmedDonation);
          const donationEvent = {
            id: donationId,
            roomId: pendingDonation.roomId,
            roomTitle: pendingDonation.roomTitle,
            donorName: anonymous ? "Rumuz" : String(item?.username || item?.name || "Kullanıcı").trim(),
            donorAvatar: anonymous ? "" : String(getUserProfileImage(item) || ""),
            is_anonymous: anonymous,
            amount: Number(confirmedDonation?.amount ?? pendingDonation.tokens),
            created_at: confirmedDonation?.paid_at || new Date().toISOString(),
          };
          try {
            const client = getAblyClient();
            const donationChannel = client.channels.get(`room:donation:${donationEvent.roomId}`);
            safeAblyPublish(donationChannel, "donation.created", donationEvent);
          } catch {}
        }

        await finishDonationTransaction({ purchase, isConsumable: true });
        pendingDonationPurchaseRef.current = null;
        setShowDonate(false);
        showInfoBanner(`${pendingDonation.tokens} duyu gönderildi.`, "", "", {
          hideAccent: true,
        });
      } catch (error: any) {
        if (purchaseKey) {
          processedDonationPurchaseIdsRef.current.delete(purchaseKey);
        }
        pendingDonationPurchaseRef.current = null;
        Alert.alert(
          "Bağış İşlenemedi",
          error?.response?.data?.message ||
            error?.message ||
            "Satın alma alındı ancak bağış işlemi tamamlanamadı.",
        );
      } finally {
        setDonateBusy(false);
      }
    },
    onPurchaseError: (error) => {
      pendingDonationPurchaseRef.current = null;
      setDonateBusy(false);

      if (isPurchaseCancelledError(error)) {
        return;
      }

      Alert.alert(
        Platform.OS === "android" ? "Google Play Hatası" : "App Store Hatası",
        error?.message || "Bağış satın alma işlemi başlatılamadı.",
      );
    },
  });
  const hasActiveSurvey =
    Array.isArray((surveyData as any)?.questions) &&
    (surveyData as any).questions.length > 0;
  const hasEndedSurveyResults =
    Array.isArray((endedSurveyData as any)?.questions) &&
    (endedSurveyData as any).questions.length > 0;
  const hasAnySurveyResults = hasActiveSurvey || hasEndedSurveyResults;
  const lastJoinRequestCountRef = useRef(0);
  const showChatRef = useRef(false);
  const kickedRedirectHandledRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);
  const roomParticipantCountRef = useRef(0);
  const roomEndedByBackgroundRef = useRef(false);
  const userAvatarCacheRef = useRef<Record<string, string>>({});

  const showInfoBanner = (
    message: string,
    actionLabel = "",
    avatar: string | ImageSourcePropType = "",
    options: { hideAccent?: boolean } = {},
  ) => {
    setShowInfo(false);
    setInfoTitle("");
    setInfoActionLabel("");
    setInfoAvatar("");
    setInfoHideAccent(false);
    setInfoNonce((prev) => prev + 1);
    setTimeout(() => {
      setInfoTitle(message);
      setInfoActionLabel(actionLabel);
      setInfoAvatar(avatar);
      setInfoHideAccent(!!options?.hideAccent);
      setShowInfo(true);
    }, 30);
  };

  const getKnownUserAvatar = (usernameOrName: string) => {
    const needle = String(usernameOrName || "")
      .trim()
      .toLowerCase();
    if (!needle) return "";
    const matched = roomUsers.find((user: any) => {
      const username = String(user?.username || "")
        .trim()
        .toLowerCase();
      const name = String(user?.name || user?.full_name || "")
        .trim()
        .toLowerCase();
      return username === needle || name === needle;
    });
    return (
      toAbsoluteMedia(
        matched?.profile_image ||
          matched?.avatar_url ||
          matched?.profilePhoto ||
          null,
      ) || ""
    );
  };

  const resolveUserAvatar = async (usernameOrName: string) => {
    const key = String(usernameOrName || "")
      .trim()
      .toLowerCase();
    if (!key) return "";

    if (userAvatarCacheRef.current[key]) {
      return userAvatarCacheRef.current[key];
    }

    const localAvatar = getKnownUserAvatar(usernameOrName);
    if (localAvatar) {
      userAvatarCacheRef.current[key] = localAvatar;
      return localAvatar;
    }

    try {
      const { data } = await apiClient.get("/users/search", {
        params: { q: usernameOrName },
      });
      const results = normalizeList(data);
      const matched =
        results.find((user: any) => {
          const username = String(user?.username || "")
            .trim()
            .toLowerCase();
          const name = String(user?.name || user?.full_name || "")
            .trim()
            .toLowerCase();
          return username === key || name === key;
        }) || results[0];

      const avatar =
        toAbsoluteMedia(
          matched?.profile_image ||
            matched?.avatar_url ||
            matched?.profilePhoto ||
            null,
        ) || "";

      if (avatar) {
        userAvatarCacheRef.current[key] = avatar;
      }
      return avatar;
    } catch {
      return "";
    }
  };

  // Fotoğrafı olan kullanıcıda resim, olmayanda logo yerine yalnızca ad gösterilir.
  const showJoinRequestBanner = (request: any, avatar: string | ImageSourcePropType) => {
    if (avatar) {
      showInfoBanner("Yeni katılım isteği geldi.", "", avatar);
      return;
    }
    const name = getJoinRequestName(request);
    showInfoBanner(
      name ? `${name} katılmak istiyor.` : "Yeni katılım isteği geldi.",
      "",
      "",
      { hideAccent: true },
    );
  };

  const resolveJoinRequestAvatar = async (request: any) => {
    if (isAnonymousRoomRequest(request)) return SHADOW_GHOST_ICON;
    const directAvatar = getJoinRequestAvatar(request);
    if (directAvatar) return directAvatar;

    const localAvatar = getKnownUserAvatar(
      request?.username ||
        request?.name ||
        request?.requester_name ||
        request?.user?.name ||
        request?.requester?.name,
    );
    if (localAvatar) return localAvatar;

    const profileId =
      request?.user_id ||
      request?.requester_id ||
      request?.user?.id ||
      request?.requester?.id ||
      null;

    if (!profileId) return "";

    try {
      const { data } = await apiClient.get(`/users/${profileId}/profile`);
      return (
        toAbsoluteMedia(
          data?.profile_image ||
            data?.avatar_url ||
            data?.user?.profile_image ||
            data?.user?.avatar_url ||
            null,
        ) || ""
      );
    } catch {
      return "";
    }
  };

  const appendQuestionToFeed = useCallback((raw: any) => {
    const normalizedQuestion = normalizeQuestionEntry(raw, item?.username, item?.userId);
    if (!normalizedQuestion.message) return;

    const unread = !showQuestionRef.current && !normalizedQuestion.mine;
    setRoomQuestions(previous => {
      if (previous.questions.some(entry => entry.id === normalizedQuestion.id)) return previous;
      return {
        questions: [...previous.questions, normalizedQuestion],
        unseen: previous.unseen + (unread ? 1 : 0),
      };
    });
  }, [item?.username, item?.userId]);

  useEffect(() => {
    const visible = showQuestion && !roomMinimized;
    showQuestionRef.current = visible;
    if (visible) setRoomQuestions(previous => previous.unseen ? { ...previous, unseen: 0 } : previous);
  }, [showQuestion, roomMinimized]);

  useEffect(() => {
    if (!showDonate || !donationStoreConnected) return;

    (async () => {
      try {
        await fetchDonationProducts({
          skus: donationProductIds,
          type: "in-app",
        });
      } catch (error) {
        console.log(
          "Donation IAP catalog load failed:",
          (error as any)?.message || error,
        );
      }
    })();
  }, [
    donationProductIds,
    donationStoreConnected,
    fetchDonationProducts,
    showDonate,
  ]);

  useEffect(() => {
    surveyDataRef.current = surveyData;
  }, [surveyData]);

  useEffect(() => {
    votesRef.current = votes;
  }, [votes]);

  const formatCountdown = (seconds: number) => {
    const clamped = Math.max(0, Number(seconds || 0));
    const min = Math.floor(clamped / 60);
    const sec = clamped % 60;
    return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };

  const votesCalc = () => {
    let totalVotesCountTemp = 0;
    for (let i = 0; i < votes.length; i += 1) {
      totalVotesCountTemp += votes[i];
    }

    setTotalVotesCount(totalVotesCountTemp);
  };

  const sortedTracks = [...tracks].sort((a: any, b: any) => {
    const aAdmin =
      parseInt(JSON.parse(a?.participant?.metadata || "{}")?.isAdmin) || 0;
    const bAdmin =
      parseInt(JSON.parse(b?.participant?.metadata || "{}")?.isAdmin) || 0;

    // admin (1) olanlar öne gelsin
    return bAdmin - aAdmin;
  });

  const resolvedParticipants = useMemo(() => {
    return sortedTracks.map((trackRef: any) => {
      const participant = trackRef?.participant;
      let participantMeta: any = {};
      try {
        participantMeta = JSON.parse(participant?.metadata || "{}");
      } catch {
        participantMeta = {};
      }
      const participantIdentity = String(participant?.identity || "")
        .trim()
        .toLowerCase();
      const participantName = String(participant?.name || "")
        .trim()
        .toLowerCase();
      const selectedUser = roomUsers.find(
        (roomUser: any) =>
          String(roomUser?.username || "")
            .trim()
            .toLowerCase() === participantIdentity ||
          String(roomUser?.id || roomUser?.user_id || "")
            .trim()
            .toLowerCase() === participantIdentity ||
          (participantName && participantName !== "rumuz" &&
            (normalizeParticipantKey(roomUser?.username) === participantName ||
              normalizeParticipantKey(roomUser?.name || roomUser?.full_name) === participantName)),
      );
      const anonymousParticipant = approvedAnonymousIds.has(participantIdentity) ||
        isAnonymousRoomParticipant(participant, selectedUser) ||
        (participant?.isLocal && isAnonymousSession);
      const displayName =
        (anonymousParticipant ? "Rumuz" : null) ||
        selectedUser?.full_name ||
        selectedUser?.name ||
        participantMeta?.full_name ||
        participantMeta?.name ||
        participant?.name ||
        participant?.identity;
      const avatarUrl = anonymousParticipant ? "" : getManagerProfileImage(
        selectedUser,
        participantMeta,
        participant?.isLocal ||
          participantIdentity === normalizeParticipantKey(item?.userId) ||
          participantIdentity === normalizeParticipantKey(item?.username) ||
          participantName === normalizeParticipantKey(item?.username)
          ? { profile_image: sessionAvatarUrl }
          : null,
      );

      let isAdminFlag = 0;
      try {
        const meta = JSON.parse(participant?.metadata || "{}");
        isAdminFlag = parseInt(meta?.isAdmin || 0);
      } catch (e) {
        isAdminFlag = 0;
      }
      if (!isAdminFlag && currentRoom?.user?.id) {
        isAdminFlag =
          String(currentRoom.user.id) === String(participant?.identity || "") ||
          String(currentRoom.user.id) === String(selectedUser?.id || "")
            ? 1
            : 0;
      }

      return {
        trackRef,
        participant,
        displayName,
        isAdminFlag,
        avatarUrl,
        anonymousAvatar: anonymousParticipant,
        roomUser: selectedUser,
      };
    });
  }, [
    sortedTracks,
    roomUsers,
    approvedAnonymousIds,
    currentRoom?.user?.id,
    isAnonymousSession,
    item?.userId,
    item?.username,
    sessionAvatarUrl,
  ]);

  const roomManager = useMemo(() => {
    const trackedManager = resolvedParticipants.find(
      (x) => x.isAdminFlag === 1,
    );
    const ownerId = String(currentRoom?.user?.id || "").trim();
    const ownerUsername = String(currentRoom?.user?.username || "")
      .trim()
      .toLowerCase();
    const matchedOwner = roomUsers.find((roomUser: any) => {
      const roomUserId = String(roomUser?.id || roomUser?.user_id || "").trim();
      const roomUsername = String(roomUser?.username || "")
        .trim()
        .toLowerCase();
      return (
        (ownerId && roomUserId === ownerId) ||
        (ownerUsername && roomUsername === ownerUsername) ||
        parseInt(roomUser?.isAdmin || roomUser?.is_admin || 0) === 1
      );
    });

    if (trackedManager) {
      return {
        ...trackedManager,
        displayName:
          trackedManager?.displayName ||
          matchedOwner?.full_name ||
          matchedOwner?.name ||
          matchedOwner?.username ||
          currentRoom?.user?.full_name ||
          currentRoom?.user?.name ||
          currentRoom?.user?.username ||
          "Masa Yöneticisi",
        avatarUrl: getManagerProfileImage(
          trackedManager,
          trackedManager?.roomUser,
          matchedOwner,
          currentRoom?.user,
          currentRoom,
          item,
          { profile_image: sessionAvatarUrl },
        ),
        roomUser:
          trackedManager?.roomUser || matchedOwner || currentRoom?.user || null,
      };
    }

    if (matchedOwner) {
      return {
        trackRef: null,
        participant: null,
        displayName:
          matchedOwner?.full_name ||
          matchedOwner?.name ||
          matchedOwner?.username ||
          currentRoom?.user?.name ||
          currentRoom?.user?.username ||
          "Masa Yöneticisi",
        isAdminFlag: 1,
        avatarUrl: getManagerProfileImage(
          matchedOwner,
          currentRoom?.user,
          currentRoom,
          item,
          { profile_image: sessionAvatarUrl },
        ),
        roomUser: matchedOwner,
      };
    }

    if (parseInt(item?.isAdmin) === 1) {
      return {
        trackRef: null,
        participant: null,
        displayName:
          currentRoom?.user?.name ||
          currentRoom?.user?.username ||
          item?.username ||
          "Masa Yöneticisi",
        isAdminFlag: 1,
        avatarUrl: getManagerProfileImage(
          currentRoom?.user,
          currentRoom,
          item,
          { profile_image: sessionAvatarUrl },
        ),
      };
    }

    if (
      currentRoom?.user?.id ||
      currentRoom?.user?.username ||
      currentRoom?.user?.name
    ) {
      return {
        trackRef: null,
        participant: null,
        displayName:
          currentRoom?.user?.full_name ||
          currentRoom?.user?.name ||
          currentRoom?.user?.username ||
          "Masa Yöneticisi",
        isAdminFlag: 1,
        avatarUrl: getManagerProfileImage(
          currentRoom?.user,
          currentRoom,
          item,
          { profile_image: sessionAvatarUrl },
        ),
        roomUser: currentRoom?.user || null,
      };
    }

    return resolvedParticipants[0] || null;
  }, [
    resolvedParticipants,
    roomUsers,
    currentRoom?.user?.id,
    currentRoom?.user?.username,
    currentRoom?.user?.name,
    currentRoom?.user?.full_name,
    currentRoom?.user?.profile_image,
    currentRoom?.user?.avatar_url,
    currentRoom?.user?.avatar,
    currentRoom?.user?.profileImage,
    currentRoom?.user?.profilePhoto,
    item?.isAdmin,
    item?.profileImage,
    item?.username,
    item?.userId,
    sessionAvatarUrl,
  ]);
  const managerAvatarUrl = useMemo(
    () =>
      getManagerProfileImage(
        roomManager,
        roomManager?.roomUser,
        currentRoom?.user,
        currentRoom,
        item,
        { profile_image: sessionAvatarUrl },
      ) || "",
    [roomManager, currentRoom?.user, currentRoom, item, sessionAvatarUrl],
  );
  const [stableManagerAvatarUrl, setStableManagerAvatarUrl] = useState("");

  useEffect(() => {
    const nextAvatar =
      getManagerProfileImage(
        roomManager,
        roomManager?.roomUser,
        currentRoom?.user,
        currentRoom,
        item,
        { profile_image: sessionAvatarUrl },
      ) ||
      toAbsoluteMedia(
        currentRoom?.creator_avatar_url || item?.profileImage || "",
      ) ||
      "";

    if (nextAvatar) {
      setStableManagerAvatarUrl((prev) =>
        prev === nextAvatar ? prev : nextAvatar,
      );
    }
  }, [
    roomManager,
    managerAvatarUrl,
    currentRoom,
    currentRoom?.user,
    currentRoom?.creator_avatar_url,
    item,
    item?.profileImage,
    sessionAvatarUrl,
  ]);
  const audienceParticipants = useMemo(
    () =>
      resolvedParticipants.filter((entry) => {
        const participant = entry?.participant;
        if (!participant) return false;
        if (roomManager?.participant && participant === roomManager.participant)
          return false;
        return true;
      }),
    [resolvedParticipants, roomManager],
  );
  const localAudienceEntry = useMemo(
    () =>
      resolvedParticipants.find(
        (entry) =>
          entry?.participant?.isLocal &&
          (!roomManager?.participant ||
            entry.participant !== roomManager.participant),
      ),
    [resolvedParticipants, roomManager],
  );
  const fallbackAudienceParticipants = useMemo(() => {
    const seenKeys = new Set<string>();

    const addKey = (value: any) => {
      const normalized = String(value || "")
        .trim()
        .toLowerCase();
      if (normalized && normalized !== "rumuz") seenKeys.add(normalized);
    };

    resolvedParticipants.forEach((entry) => {
      addKey(entry?.participant?.identity);
      addKey(entry?.participant?.name);
    });

    addKey(roomManager?.roomUser?.id);
    addKey(roomManager?.roomUser?.user_id);
    addKey(roomManager?.roomUser?.username);
    addKey(currentRoom?.user?.id);
    addKey(currentRoom?.user?.username);

    const currentUserId = normalizeParticipantKey(item?.userId);
    const currentUsername = normalizeParticipantKey(item?.username);
    const isSelf = (roomUser: any) =>
      (currentUserId && normalizeParticipantKey(roomUser?.id || roomUser?.user_id) === currentUserId) ||
      (!isAnonymousSession && currentUsername && normalizeParticipantKey(roomUser?.username) === currentUsername);

    return roomUsers
      .filter((roomUser: any) => {
        const userId = normalizeParticipantKey(roomUser?.id || roomUser?.user_id);
        const username = normalizeParticipantKey(roomUser?.username);
        if (!parseInt(item?.isAdmin || 0) && isSelf(roomUser)) return !localAudienceEntry;
        if (
          (userId && seenKeys.has(userId)) ||
          (username && seenKeys.has(username))
        )
          return false;
        return true;
      })
      .map((roomUser: any) => ({
        id: String(
          roomUser?.id ||
            roomUser?.user_id ||
            roomUser?.username ||
            Math.random(),
        ),
        displayName:
          roomUser?.full_name ||
          roomUser?.name ||
          roomUser?.username ||
          "Katılımcı",
        avatarUrl: getUserProfileImage(roomUser),
        anonymousAvatar: approvedAnonymousIds.has(normalizeParticipantKey(roomUser?.id || roomUser?.user_id)),
        roomUser,
        isAdminFlag:
          parseInt(roomUser?.isAdmin || roomUser?.is_admin || 0) === 1 ? 1 : 0,
        isSelf: !!isSelf(roomUser),
      }));
  }, [
    resolvedParticipants,
    roomUsers,
    approvedAnonymousIds,
    roomManager,
    currentRoom?.user?.id,
    currentRoom?.user?.username,
    isAnonymousSession,
    item?.isAdmin,
    item?.username,
    item?.userId,
    localAudienceEntry,
  ]);
  const localFallbackAudienceEntry = useMemo(
    () => fallbackAudienceParticipants.find((entry) => entry?.isSelf),
    [fallbackAudienceParticipants],
  );
  const roomInfoTags = useMemo(() => {
    const rawTags =
      currentRoom?.etiketler ||
      currentRoom?.tags ||
      currentRoom?.labels ||
      currentRoom?.topics;
    if (Array.isArray(rawTags) && rawTags.length > 0) {
      return rawTags.map((tag: any) => String(tag)).filter(Boolean);
    }

    const fallback = [
      currentRoom?.category,
      currentRoom?.topic,
      "Canlı Sohbet",
      currentRoom?.allow_mic ? "Serbest Mikrofon" : "İzinli Mikrofon",
      currentRoom?.is_anonim || currentRoom?.is_anonymous ? "Rumuz" : null,
    ];

    return fallback
      .filter(Boolean)
      .slice(0, 4)
      .map((tag: any) => String(tag));
  }, [currentRoom]);
  const favoriteManagerId = managerIdentity(roomManager, currentRoom);
  const managerParticipant = roomManager?.participant || participantsByIdentity.get(favoriteManagerId);
  const managerDisplayName = formatRoomParticipantName(
    roomManager?.displayName || "Masa Yöneticisi",
    managerParticipant,
    roomManager?.roomUser,
    currentRoom?.user,
  );
  const isManagerFavorited = favoriteManagers.includes(favoriteManagerId);
  const favoriteManagerBusy = useRef(false);
  const isOwnManagedRoom =
    parseInt(item?.isAdmin || 0) === 1 ||
    String(currentRoom?.user?.id || "") === String(item?.userId || "") ||
    String(currentRoom?.user?.username || "") === String(item?.username || "");
  const roomParticipantCount = useMemo(() => {
    const fromUsers = Array.isArray(roomUsers) ? roomUsers.length : 0;
    const fromTracks = Array.isArray(resolvedParticipants)
      ? resolvedParticipants.length
      : 0;
    const fromCurrent = Number(currentRoom?.participant_count || 0);
    return Math.max(
      fromUsers,
      fromTracks,
      Number.isFinite(fromCurrent) ? fromCurrent : 0,
    );
  }, [roomUsers, resolvedParticipants, currentRoom?.participant_count]);
  const isRoomAdmin =
    parseInt(item?.isAdmin || 0) === 1 ||
    String(currentRoom?.user?.id || "") === String(item?.userId || "") ||
    (String(currentRoom?.user?.username || "")
      .trim()
      .toLowerCase() !== "" &&
      String(currentRoom?.user?.username || "")
        .trim()
        .toLowerCase() ===
        String(item?.username || item?.name || "")
          .trim()
          .toLowerCase());
  useEffect(() => {
    if (!roomMetaLoaded || !isRoomAdmin || !item?.roomId) return;
    const controller = new AbortController();
    let afterId = 0;
    let loading = false;
    const loadQuestions = async () => {
      if (loading) return;
      loading = true;
      try {
        const { data } = await apiClient.get(`/rooms/${item.roomId}/questions`, {
          params: { after_id: afterId },
          signal: controller.signal,
        });
        if (controller.signal.aborted || !Array.isArray(data?.questions)) return;
        for (const question of data.questions) {
          appendQuestionToFeed(question);
          afterId = Math.max(afterId, Number(question.id) || 0);
        }
      } catch {
        // The next refresh retries the same cursor.
      } finally {
        loading = false;
      }
    };

    loadQuestions();
    const interval = setInterval(loadQuestions, 2500);
    return () => {
      clearInterval(interval);
      controller.abort();
    };
  }, [appendQuestionToFeed, isRoomAdmin, roomMetaLoaded, item?.roomId]);

  const ownerLeavingWillEndRoom =
    parseInt(item?.isAdmin || 0) === 1 && roomParticipantCount <= 1;
  const ownerLeavingWithAudience =
    parseInt(item?.isAdmin || 0) === 1 && roomParticipantCount > 1;
  const roomBootstrapReady = useMemo(() => {
    if (!roomMetaLoaded) return false;
    if (roomUsersSynced) return true;
    if (resolvedParticipants.length > 0) return true;
    if (roomParticipantCount > 0) return true;
    return false;
  }, [
    roomMetaLoaded,
    roomParticipantCount,
    roomUsersSynced,
    resolvedParticipants.length,
  ]);

  useEffect(() => {
    if (roomMinimized) {
      setPrivacyNotice(notice => notice === "visible" ? "dismissed" : notice);
      return;
    }
    if (isRoomAdmin || !roomBootstrapReady || connectionState !== ConnectionState.Connected) return;
    setPrivacyNotice(notice => notice === "pending" ? "visible" : notice);
  }, [connectionState, isRoomAdmin, roomBootstrapReady, roomMinimized]);

  useEffect(() => {
    let active = true;
    fetchFavoriteManagerIds().then(ids => { if (active) setFavoriteManagers(ids); }).catch(() => {});
    const unsubscribe = subscribeFavoriteManagers(event => setFavoriteManagers(previous => {
      const id = String(event.manager_id);
      return event.is_favorite ? Array.from(new Set([...previous, id])) : previous.filter(value => value !== id);
    }));
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    roomParticipantCountRef.current = roomParticipantCount;
  }, [roomParticipantCount]);

  const activeParticipantKeys = useMemo(() => {
    const keys = new Set<string>();
    resolvedParticipants.forEach((entry) => {
      const identity = String(entry?.participant?.identity || "")
        .trim()
        .toLowerCase();
      const username = String(entry?.participant?.name || "")
        .trim()
        .toLowerCase();
      if (identity) keys.add(identity);
      if (username) keys.add(username);
    });
    roomUsers.forEach((user: any) => {
      const id = String(user?.id || "")
        .trim()
        .toLowerCase();
      const username = String(user?.username || "")
        .trim()
        .toLowerCase();
      if (id) keys.add(id);
      if (username) keys.add(username);
    });
    return keys;
  }, [resolvedParticipants, roomUsers]);
  const filteredInviteCandidates = useMemo(() => {
    const query = inviteQuery.trim().toLowerCase();
    return inviteCandidates.filter((user) => {
      const idKey = String(user?.id || "")
        .trim()
        .toLowerCase();
      const usernameKey = String(user?.username || "")
        .trim()
        .toLowerCase();
      if (!idKey) return false;
      if (
        activeParticipantKeys.has(idKey) ||
        (usernameKey && activeParticipantKeys.has(usernameKey))
      ) {
        return false;
      }
      if (!query) return true;
      return [user?.name, user?.username, user?.role]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [activeParticipantKeys, inviteCandidates, inviteQuery]);
  const pendingMicRequestKeys = useMemo(() => {
    const keys = new Set<string>();
    micRequests.forEach((request: any) => {
      const username = String(request?.username || request?.user || "")
        .trim()
        .toLowerCase();
      const identity = String(request?.identity || request?.user_id || "")
        .trim()
        .toLowerCase();
      if (username) keys.add(username);
      if (identity) keys.add(identity);
    });
    return keys;
  }, [micRequests]);
  const roomStartRaw =
    currentRoom?.started_at ||
    currentRoom?.created_at ||
    currentRoom?.join_window_opened_at ||
    item?.started_at ||
    item?.created_at ||
    null;
  const roomStartTime = useMemo(() => {
    const raw =
      currentRoom?.started_at ||
      currentRoom?.created_at ||
      item?.started_at ||
      item?.created_at;
    if (!raw) return null;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }, [
    currentRoom?.started_at,
    currentRoom?.created_at,
    item?.started_at,
    item?.created_at,
  ]);

  useEffect(() => {
    showChatRef.current = showChat;
    setNewMessageCounter(0);
    setIsNewMessage(false);
  }, [showChat]);

  useEffect(() => {
    votesCalc();
  }, [votes]);

  const slideX = useRef(
    new Animated.Value(Dimensions.get("window").width),
  ).current;

  const pollAnim = useRef(
    new Animated.Value(Dimensions.get("window").height),
  ).current;

  const questionAnim = useRef(
    new Animated.Value(Dimensions.get("window").height),
  ).current;

  const navigateAfterRoomExit = async () => {
    resetMicRealtimeState();
    try {
      socket.emit("leave_room", {
        roomId: item.roomId,
        username: item?.username,
      });
    } catch {}

    try {
      await room.disconnect();
    } catch {}

    try {
      await closeRoomSession();
    } catch {}

    try {
      closeAblyClient();
    } catch {}

    if (embedded) {
      return;
    }

    try {
      router.dismissAll();
    } catch {}
    router.replace("/");
  };

  const performLeaveRoom = async (shouldEndRoom: boolean) => {
    if (leaveSubmitting) return;
    setLeaveSubmitting(true);

    try {
      if (parseInt(item?.isAdmin || 0) === 1 && item?.roomId) {
        if (shouldEndRoom) {
          try {
            await apiClient.post(`/rooms/${item.roomId}/end`);
          } catch (endError: any) {
            const endStatus = Number(endError?.response?.status || 0);
            // Oda zaten kapanmış/bulunamıyorsa (404/409/410/422) çıkışa izin ver; yalnızca ağ/sunucu hatasında dur.
            if (![404, 409, 410, 422].includes(endStatus)) {
              setLeaveSubmitting(false);
              Alert.alert(
                "Oda kapatılamadı",
                "Bağlantını kontrol edip tekrar dene. Oda henüz kapanmadı.",
              );
              return;
            }
          }
          const roomClosedPayload = {
            roomId: item.roomId,
            sender: "Sistem",
            message: "Oda kapatıldı.",
            type: "room_closed_notice",
            message_type: "room_closed_notice",
            roomClosed: true,
            created_at: new Date().toLocaleTimeString().slice(0, 5),
          };
          try {
            const client = getAblyClient();
            const liveRoomChannel = client.channels.get(
              `room:live:${item.roomId}`,
            );
            safeAblyPublish(
              liveRoomChannel,
              "room_message.created",
              roomClosedPayload,
            );
          } catch {}
        } else {
          await apiClient.post(`/rooms/${item.roomId}/owner-presence`, {
            present: false,
          });
        }
      }
    } catch {}

    setShowLeaveConfirm(false);
    await navigateAfterRoomExit();
    setLeaveSubmitting(false);
  };

  const leaveRoom = () => {
    setShowLeaveConfirm(true);
  };

  const registerLocalKick = (payload: any = {}) => {
    const keys = [
      normalizeParticipantKey(payload?.identity),
      normalizeParticipantKey(payload?.user_id),
      normalizeParticipantKey(payload?.id),
      normalizeParticipantKey(payload?.username),
      normalizeParticipantKey(payload?.name),
      normalizeParticipantKey(payload?.target),
    ].filter(Boolean);

    if (keys.length === 0) return;

    setKickedParticipantKeys((prev) => Array.from(new Set([...prev, ...keys])));
    setRoomUsers((prev: any) =>
      (Array.isArray(prev) ? prev : []).filter((entry: any) => {
        const entryId = normalizeParticipantKey(entry?.id || entry?.user_id);
        const entryUsername = normalizeParticipantKey(entry?.username);
        return !keys.some((key) => key === entryId || key === entryUsername);
      }),
    );
  };

  const clearReturnedParticipantsFromKickList = useCallback(
    (users: any[] = []) => {
      const activeKeys = new Set<string>();

      (Array.isArray(users) ? users : []).forEach((entry: any) => {
        [
          entry?.id,
          entry?.user_id,
          entry?.username,
          entry?.name,
          entry?.full_name,
          entry?.user?.id,
          entry?.user?.user_id,
          entry?.user?.username,
          entry?.user?.name,
          entry?.user?.full_name,
        ]
          .map(normalizeParticipantKey)
          .filter(Boolean)
          .forEach((key) => activeKeys.add(key));
      });

      if (!activeKeys.size) return;

      setKickedParticipantKeys((prev) => {
        const next = (Array.isArray(prev) ? prev : []).filter(
          (key) => !activeKeys.has(key),
        );
        return next.length === prev.length ? prev : next;
      });
    },
    [],
  );

  useEffect(() => {
    seenDonationNoticeIdsRef.current.clear();
    setUnseenDonationCount(0);
  }, [item?.roomId]);

  useEffect(() => {
    donationHistoryVisible.current = showDonationHistory && !roomMinimized;
    if (donationHistoryVisible.current) setUnseenDonationCount(0);
  }, [showDonationHistory, roomMinimized]);

  const openDonationHistory = () => {
    donationHistoryVisible.current = true;
    setUnseenDonationCount(0);
    setShowDonationHistory(true);
  };

  const closeDonationHistory = () => {
    donationHistoryVisible.current = false;
    setShowDonationHistory(false);
  };

  useEffect(() => {
    if (!item?.roomId) return;

    const client = getAblyClient();
    const donationChannel = client.channels.get(`room:donation:${item.roomId}`);

    const onDonationCreated = (message: any) => {
      const payload = message?.data || {};
      const roomId = String(item.roomId);
      if (payload.roomId != null && String(payload.roomId) !== roomId) return;
      const id = roomDonationId(payload);
      if (!id || seenDonationNoticeIdsRef.current.has(id)) return;
      seenDonationNoticeIdsRef.current.add(id);

      const anonymous = isAnonymousRoomDonation(payload);
      const entry = {
        id,
        roomId,
        donorName: anonymous ? "Rumuz" : String(payload?.donorName || "Bağışçı"),
        donorAvatar: anonymous ? "" : String(payload?.donorAvatar || ""),
        is_anonymous: anonymous,
        roomTitle: String(payload?.roomTitle || currentRoom?.room_title || "Sohbet Odası"),
        amount: Number(payload?.amount || payload?.tokens || 0),
        ...formatDonationEventDate(payload?.created_at),
      };

      setLiveDonationEntries(previous => mergeRoomDonationEntries([], [entry, ...previous]));
      if (isAdmin) {
        if (!donationHistoryVisible.current) setUnseenDonationCount(previous => previous + 1);
        showInfoBanner(
          `${entry.donorName} ${entry.amount} duyu gönderdi.`,
          "",
          entry.donorAvatar,
          { hideAccent: true },
        );
      }
    };

    safeAblySubscribe(donationChannel, "donation.created", onDonationCreated);

    return () => {
      donationChannel.unsubscribe("donation.created", onDonationCreated);
    };
  }, [currentRoom?.room_title, isAdmin, item?.roomId]);

  const getActiveParticipantKeys = useCallback((users: any[] = []) => {
    const activeKeys = new Set<string>();

    (Array.isArray(users) ? users : []).forEach((entry: any) => {
      [
        entry?.id,
        entry?.user_id,
        entry?.username,
        entry?.name,
        entry?.full_name,
        entry?.user?.id,
        entry?.user?.user_id,
        entry?.user?.username,
        entry?.user?.name,
        entry?.user?.full_name,
      ]
        .map(normalizeParticipantKey)
        .filter(Boolean)
        .forEach((key) => activeKeys.add(key));
    });

    return activeKeys;
  }, []);

  const getActiveTrackKeys = useCallback((trackEntries: any[] = []) => {
    const activeKeys = new Set<string>();

    (Array.isArray(trackEntries) ? trackEntries : []).forEach((entry: any) => {
      const participant = entry?.participant || entry;
      let meta: any = {};
      try {
        meta = JSON.parse(participant?.metadata || "{}");
      } catch {
        meta = {};
      }

      [
        participant?.identity,
        participant?.name,
        meta?.username,
        meta?.name,
        meta?.full_name,
        meta?.user_id,
        meta?.id,
      ]
        .map(normalizeParticipantKey)
        .filter(Boolean)
        .forEach((key) => activeKeys.add(key));
    });

    return activeKeys;
  }, []);

  const openDonationPayment = async (amount: string) => {
    setDonateBusy(true);
    try {
      let connected = donationStoreConnected;
      if (!connected) {
        connected = await reconnectDonationStore();
      }

      if (!connected) {
        throw new Error(
          Platform.OS === "android"
            ? "Google Play bağlantısı kurulamadı. Lütfen tekrar deneyin."
            : "App Store bağlantısı kurulamadı. Lütfen tekrar deneyin.",
        );
      }

      const productId = getDonationProductId(amount, Platform.OS);
      const product =
        findDonationProduct(donationStoreProducts, amount, Platform.OS) || null;

      if (!productId) {
        throw new Error("Bağış ürünü tanımlanamadı.");
      }

      if (!product) {
        try {
          await fetchDonationProducts({
            skus: donationProductIds,
            type: "in-app",
          });
        } catch {}
      }

      pendingDonationPurchaseRef.current = {
        roomId: String(item?.roomId || currentRoom?.room_id || ""),
        roomTitle: String(
          item?.roomTitle || currentRoom?.room_title || "Sohbet Odası",
        ),
        tokens: Number(amount || 0),
        productId,
        isAnonymous: isAnonymousSession,
      };

      await requestDonationPurchase({
        request: {
          apple: { sku: productId },
          google: {
            skus: [productId],
            obfuscatedAccountId: item?.userId ? String(item.userId) : undefined,
            obfuscatedProfileId: item?.userId
              ? `duyona:${item.userId}`
              : undefined,
          },
        },
        type: "in-app",
      });
    } catch (error: any) {
      pendingDonationPurchaseRef.current = null;
      if (isPurchaseCancelledError(error)) {
        return;
      }
      Alert.alert(
        Platform.OS === "android" ? "Google Play Hatası" : "App Store Hatası",
        error?.response?.data?.message ||
          error?.message ||
          "Bağış satın alma akışı şu anda açılamadı.",
      );
    } finally {
      setDonateBusy(false);
    }
  };

  const persistRoomClosedNotice = async (
    message: string,
    title = "Sohbet Odası Kapatıldı",
  ) => {
    try {
      await AsyncStorage.setItem(
        ROOM_CLOSED_NOTICE_KEY,
        JSON.stringify({
          roomId: item?.roomId,
          title,
          message,
          createdAt: new Date().toISOString(),
        }),
      );
    } catch {}
  };

  const forceCloseRoomForOwnerAbsence = async (
    message?: string,
    options: { persistNotice?: boolean; title?: string } = {},
  ) => {
    if (forcedEndHandledRef.current) return;
    forcedEndHandledRef.current = true;
    resetMicRealtimeState();

    if (message && options?.persistNotice) {
      await persistRoomClosedNotice(message, options?.title);
    } else if (message) {
      Alert.alert("Oda Sonlandırıldı", message);
    }

    try {
      socket.emit("leave_room", {
        roomId: item.roomId,
        username: item?.username,
      });
    } catch {}

    try {
      await room.disconnect();
    } catch {}

    if (embedded) {
      await closeRoomSession();
      return;
    }
    try {
      await closeRoomSession();
    } catch {}
    try {
      closeAblyClient();
    } catch {}
    router.replace("/");
  };

  const redirectKickedUserHome = useCallback(
    async (payload: any = {}) => {
      if (
        kickedRedirectHandledRef.current &&
        payload?.__internalHandled !== true
      ) {
        return;
      }

      const targetUsername = String(
        payload?.username ||
          payload?.user ||
          payload?.name ||
          payload?.target ||
          "",
      )
        .trim()
        .toLowerCase();
      const targetIdentity = String(
        payload?.identity ||
          payload?.user_id ||
          payload?.id ||
          payload?.target_id ||
          "",
      )
        .trim()
        .toLowerCase();
      const currentUsername = String(item?.username || "")
        .trim()
        .toLowerCase();
      const currentDisplayName = String(
        room?.localParticipant?.name ||
          currentRoom?.user?.name ||
          currentRoom?.user?.full_name ||
          item?.displayName ||
          "",
      )
        .trim()
        .toLowerCase();
      const currentUserId = String(item?.userId || "")
        .trim()
        .toLowerCase();
      const currentLivekitIdentity = String(
        room?.localParticipant?.identity || "",
      )
        .trim()
        .toLowerCase();

      const isTargetingCurrentUser =
        !targetUsername && !targetIdentity
          ? true
          : targetUsername === currentUsername ||
            (currentDisplayName && targetUsername === currentDisplayName) ||
            targetIdentity === currentUsername ||
            (currentDisplayName && targetIdentity === currentDisplayName) ||
            (currentUserId && targetIdentity === currentUserId) ||
            (currentLivekitIdentity &&
              targetIdentity === currentLivekitIdentity);

      if (!isTargetingCurrentUser) return;

      kickedRedirectHandledRef.current = true;
      resetMicRealtimeState();

      try {
        socket.emit("leave_room", {
          roomId: item.roomId,
          username: item?.username,
        });
      } catch {}

      try {
        await room.disconnect();
      } catch {}

      try {
        await closeRoomSession();
      } catch {}
      try {
        closeAblyClient();
      } catch {}

      try {
        await AsyncStorage.setItem(
          ROOM_CLOSED_NOTICE_KEY,
          JSON.stringify({
            roomId: item?.roomId,
            title: "Sohbet Odasından Çıkarıldınız",
            message: "Oda yöneticisi tarafından odadan çıkarıldınız.",
            createdAt: new Date().toISOString(),
          }),
        );
      } catch {}

      try {
        router.dismissAll();
      } catch {}
      router.replace("/");
    },
    [
      closeRoomSession,
      currentRoom?.user?.full_name,
      currentRoom?.user?.name,
      item?.displayName,
      item?.roomId,
      item?.userId,
      item?.username,
      room,
      router,
    ],
  );

  const toggleChat = () => {
    const open = !showChat;
    setShowChat(open);

    Animated.timing(slideX, {
      toValue: open ? 0 : Dimensions.get("window").width,
      duration: 250,
      useNativeDriver: true,
    }).start();
  };

  const openPoll = () => {
    if (!hasAnySurveyResults) return;
    setPollResultsOnly(!hasActiveSurvey && hasEndedSurveyResults);
    setShowPoll(true);
    Animated.timing(pollAnim, {
      toValue: 0,
      duration: 280,
      useNativeDriver: true,
    }).start();
  };

  const endSurvey = () => {
    const archivedVotes = resolveSurveyVotes(
      {
        ...surveyData,
        votes,
      },
      Array.isArray((surveyData as any)?.questions?.[0]?.options)
        ? (surveyData as any).questions[0].options.length
        : votes.length,
    );
    const archivedSurvey = {
      ...surveyData,
      votes: archivedVotes,
    };
    const payload = {
      roomId: item.roomId,
      ended: true,
      questions: [],
      votes: [],
      resultsSurvey: archivedSurvey,
    };

    const endedNoticePayload = {
      roomId: item.roomId,
      sender: "Sistem",
      message: "Anket sonlandırıldı.",
      type: "survey_ended_notice",
      message_type: "survey_ended_notice",
      surveyEnded: true,
      surveyData: archivedSurvey,
      created_at: new Date().toLocaleTimeString().slice(0, 5),
    };
    try {
      const client = getAblyClient();
      const liveRoomChannel = client.channels.get(`room:live:${item.roomId}`);
      safeAblyPublish(liveRoomChannel, "room_survey.created", payload);
      safeAblyPublish(
        liveRoomChannel,
        "room_message.created",
        endedNoticePayload,
      );
    } catch {}

    setEndedSurveyData(archivedSurvey);
    setEndedSurveyVotes(archivedVotes);
    setPollResultsOnly(false);
    setShowEndedSurveyResults(false);
    setSurveyData({});
    setVotes([]);
    setTotalVotesCount(0);
    setSelectedOption(null);
    setShowPoll(false);
    lastSurveyNoticeRef.current = null;
  };

  const applyLocalPollVote = useCallback(
    (payload: any) => {
      const safeIndex = Number(
        payload?.option_index ??
          payload?.optionIndex ??
          payload?.selectedOption ??
          payload?.vote_index,
      );
      if (!Number.isInteger(safeIndex) || safeIndex < 0) return;

      const voteEventId = String(
        payload?.vote_event_id ||
          payload?.client_vote_id ||
          `${payload?.survey_id || ""}:${safeIndex}:${payload?.userId || payload?.username || "user"}`,
      ).trim();
      if (voteEventId) {
        processedPollVoteEventsRef.current.add(voteEventId);
      }

      const optionCount = Array.isArray(
        (surveyData as any)?.questions?.[0]?.options,
      )
        ? (surveyData as any).questions[0].options.length
        : Array.isArray(votesRef.current)
          ? votesRef.current.length
          : 0;

      setVotes((prev: any) => {
        const normalized = normalizeVoteBuckets(prev, optionCount);
        const next = [...normalized];
        next[safeIndex] = Number(next[safeIndex] || 0) + 1;
        return next;
      });
    },
    [surveyData],
  );

  const openQuestion = () => {
    showQuestionRef.current = true;
    setRoomQuestions(previous => previous.unseen ? { ...previous, unseen: 0 } : previous);
    setShowQuestion(true);
    Animated.timing(questionAnim, {
      toValue: 0,
      duration: 280,
      useNativeDriver: true,
    }).start();
  };

  const closeQuestion = () => {
    showQuestionRef.current = false;
    setShowQuestion(false);
  };

  const closePoll = () => {
    Animated.timing(pollAnim, {
      toValue: Dimensions.get("window").height,
      duration: 280,
      useNativeDriver: true,
    }).start(() => {
      setShowPoll(false);
      setPollResultsOnly(false);
    });
  };

  useEffect(() => {
    if (item && tracks.length > 0 && !trackLoaded) {
      const local: any = tracks.find(
        (t) => t.participant?.isLocal,
      )?.participant;

      if (local) {
        if (parseInt(item?.isAdmin) === 1) {
          // Admin — mikrofon açık
          local.setMicrophoneEnabled(true);
        } else {
          // Kullanıcı — mikrofon kapalı
          local.setMicrophoneEnabled(false);
        }
      }

      setTracksLoaded(true);
    }
  }, [tracks, item]);

  useEffect(() => {
    const activeTrackKeys = getActiveTrackKeys(sortedTracks);
    if (!activeTrackKeys.size) return;

    setKickedParticipantKeys((prev) => {
      const next = (Array.isArray(prev) ? prev : []).filter(
        (key) => !activeTrackKeys.has(key),
      );
      return next.length === prev.length ? prev : next;
    });
  }, [getActiveTrackKeys, sortedTracks]);

  useEffect(() => {
    let loop: any;

    if (micRequests.length > 0) {
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(micBlinkAnim, {
            toValue: 0.3,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(micBlinkAnim, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ]),
      );

      loop.start();
    } else {
      micBlinkAnim.stopAnimation();
      micBlinkAnim.setValue(1);
    }

    return () => loop?.stop();
  }, [micRequests.length]);

  useEffect(() => {
    if (parseInt(item?.isAdmin || 0) === 1) return;
    if (!item?.roomId) return;
    let mounted = true;

    const checkOwnerPresenceOnce = async () => {
      try {
        const res = await apiClient.get(`/rooms/${item.roomId}`, {
          params: { check_owner_presence: 1 },
        });
        if (!mounted) return;
        const payload = res?.data || {};
        const isEnded =
          payload?.is_ended === true ||
          payload?.is_ended === 1 ||
          payload?.is_ended === "1";
        if (isEnded) {
          await forceCloseRoomForOwnerAbsence(
            "Oda sahibi 5 dakika içinde geri dönmediği için oda sonlandırıldı.",
          );
        }
      } catch (error: any) {
        if (!mounted) return;
        if (error?.response?.status === 404) {
          await forceCloseRoomForOwnerAbsence("Oda sonlandırıldı.");
        }
      }
    };

    checkOwnerPresenceOnce();
    return () => {
      mounted = false;
    };
  }, [item?.roomId]);

  useEffect(() => {
    if (parseInt(item?.isAdmin || 0) === 1) return;
    if (!item?.roomId) return;
    let mounted = true;

    const validateRoomStillActive = async () => {
      try {
        const res = await apiClient.get(`/rooms/${item.roomId}`);
        if (!mounted) return;
        const normalizedProfileImage =
          getUserProfileImage(
            res?.data?.user || res?.data?.owner || res?.data,
          ) || "";
        const payload = {
          ...(res?.data || {}),
          user: {
            ...(res?.data?.owner || {}),
            ...(res?.data?.user || {}),
            id: res?.data?.user?.id || res?.data?.owner?.id || null,
            user_id:
              res?.data?.user?.user_id ||
              res?.data?.owner?.user_id ||
              res?.data?.owner?.id ||
              null,
            username:
              res?.data?.user?.username || res?.data?.owner?.username || "",
            name:
              res?.data?.user?.name ||
              res?.data?.user?.full_name ||
              res?.data?.owner?.name ||
              res?.data?.owner?.full_name ||
              "",
            full_name:
              res?.data?.user?.full_name ||
              res?.data?.user?.name ||
              res?.data?.owner?.full_name ||
              res?.data?.owner?.name ||
              "",
            profile_image: normalizedProfileImage,
            avatar_url: normalizedProfileImage,
            profileImage: normalizedProfileImage,
          },
        };
        const isEnded =
          payload?.is_ended === true ||
          payload?.is_ended === 1 ||
          payload?.is_ended === "1";
        if (isEnded) {
          await forceCloseRoomForOwnerAbsence("Oda kapatıldı.", {
            persistNotice: true,
            title: "Sohbet Odası Kapatıldı",
          });
        }
      } catch (error: any) {
        if (!mounted) return;
        if (error?.response?.status === 404) {
          await forceCloseRoomForOwnerAbsence("Oda kapatıldı.", {
            persistNotice: true,
            title: "Sohbet Odası Kapatıldı",
          });
        }
      }
    };

    validateRoomStillActive();
    const interval = setInterval(validateRoomStillActive, 5000);
    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        validateRoomStillActive();
      }
    });

    return () => {
      mounted = false;
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [item?.isAdmin, item?.roomId]);

  useEffect(() => {
    const ownerUserId = currentRoom?.user?.id;
    if (!ownerUserId) return;
    if (!roomBootstrapReady) return;

    if (resolvedParticipants.length === 0) {
      setShowOwnerAbsentBanner(false);
      setOwnerAbsentRemaining(0);
      ownerAbsenceStartedRef.current = false;
      return;
    }

    const roomOwnerInTracks = tracks.some(
      (trackRef: any) =>
        String(trackRef?.participant?.identity || "") === String(ownerUserId),
    );

    if (roomOwnerInTracks) {
      ownerAbsenceStartedRef.current = false;
      setShowOwnerAbsentBanner(false);
      setOwnerAbsentRemaining(0);
      return;
    }

    if (parseInt(item?.isAdmin) === 1) {
      return;
    }

    setShowOwnerAbsentBanner(true);
    if (!ownerAbsenceStartedRef.current) {
      ownerAbsenceStartedRef.current = true;
      setOwnerAbsentRemaining((prev) =>
        prev > 0 ? prev : OWNER_ABSENCE_TIMEOUT_SECONDS,
      );
    }
  }, [
    tracks,
    currentRoom?.user?.id,
    item?.isAdmin,
    resolvedParticipants.length,
    roomBootstrapReady,
  ]);

  useEffect(() => {
    if (!showOwnerAbsentBanner) return;
    const timer = setInterval(() => {
      setOwnerAbsentRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [showOwnerAbsentBanner]);

  useEffect(() => {
    if (!showOwnerAbsentBanner) return;
    if (ownerAbsentRemaining > 0) return;
    forceCloseRoomForOwnerAbsence(
      "Oda sahibi 5 dakika içinde geri dönmediği için oda sonlandırıldı.",
    );
  }, [
    forceCloseRoomForOwnerAbsence,
    ownerAbsentRemaining,
    showOwnerAbsentBanner,
  ]);

  useEffect(() => {
    if (!sessionSenderName) return;

    socket.emit("join_room", {
      roomId: item.roomId,
      ...sessionIdentityPayload,
      isAdmin: parseInt(item.isAdmin),
      isAnonim: isAnonymousSession ? 1 : 0,
    });

    socket.emit("register", {
      userId: String(item?.userId || sessionSenderName),
      username: sessionSenderName,
    });

    setIsAdmin(parseInt(item.isAdmin));
    setIsAnonim(parseInt(item.isAnonim));

    const handleRoomMessage = (msg: any) => {
      if (isSurveySyncRequestPayload(msg)) {
        const requester = String(msg?.requester || msg?.sender || "").trim();
        const currentUsername = String(item?.username || "").trim();
        const activeSurvey = surveyDataRef.current || {};
        const hasSurveyQuestions =
          Array.isArray(activeSurvey?.questions) &&
          activeSurvey.questions.length > 0;

        if (hasSurveyQuestions && requester && requester !== currentUsername) {
          try {
            const client = getAblyClient();
            const liveRoomChannel = client.channels.get(
              `room:live:${item.roomId}`,
            );
            safeAblyPublish(liveRoomChannel, "room_survey.created", {
              ...activeSurvey,
              roomId: item.roomId,
              votes: resolveSurveyVotes(
                {
                  ...activeSurvey,
                  votes: votesRef.current,
                },
                Array.isArray(activeSurvey?.questions?.[0]?.options)
                  ? activeSurvey.questions[0].options.length
                  : votesRef.current.length,
              ),
              synced: true,
            });
          } catch {}
        }
        return;
      }

      if (isMicRequestPayload(msg)) {
        handleMicRequest(msg);
        return;
      }

      if (isQuestionPayload(msg)) {
        if (isRoomAdmin) appendQuestionToFeed(msg);
        return;
      }
      if (isSurveyEndedNoticePayload(msg)) {
        const endedPayload = msg?.surveyData || {};
        const endedQuestions = Array.isArray(endedPayload?.questions)
          ? endedPayload.questions
          : [];
        setSurveyData({});
        surveyDataRef.current = {};
        setVotes([]);
        votesRef.current = [];
        setTotalVotesCount(0);
        setSelectedOption(null);
        setPollResultsOnly(false);
        setShowPoll(false);
        if (endedQuestions.length > 0 && !isAdmin) {
          const endedVotes = resolveSurveyVotes(
            endedPayload,
            votesRef.current.length,
          );
          setEndedSurveyData({
            ...endedPayload,
            votes: endedVotes,
          });
          setEndedSurveyVotes(endedVotes);
          showInfoBanner("Anket sonlandırıldı.", "");
        }
        return;
      }
      if (isRoomClosedNoticePayload(msg)) {
        forceCloseRoomForOwnerAbsence("Oda kapatıldı.", {
          persistNotice: true,
          title: "Sohbet Odası Kapatıldı",
        });
        return;
      }
      if (isEmptyChatPayload(msg)) {
        return;
      }
      setMessages((prev) => {
        const nextId = String(
          msg?.client_message_id ||
            msg?.id ||
            `${msg?.sender || ""}-${msg?.created_at || ""}-${msg?.message || ""}`,
        );
        const exists = prev.some((entry: any) => {
          const entryId = String(
            entry?.client_message_id ||
              entry?.id ||
              `${entry?.sender || ""}-${entry?.created_at || ""}-${entry?.message || ""}`,
          );
          return entryId === nextId;
        });
        return exists ? prev : [...prev, msg];
      });
      const isOwnMessage =
        String(msg?.sender || "") === String(item?.username || "");
      if (!showChatRef.current && !isOwnMessage) {
        setIsNewMessage(true);
        setNewMessageCounter((prev) => prev + 1);
      }
    };

    const handleRoomUsers = (data: any) => {
      const incomingUsers = Array.isArray(data) ? data : [];
      const activeKeys = getActiveParticipantKeys(incomingUsers);
      const nextKickedKeys = (
        Array.isArray(kickedParticipantKeys) ? kickedParticipantKeys : []
      ).filter((key) => key && !activeKeys.has(key));
      if (nextKickedKeys.length !== kickedParticipantKeys.length) {
        setKickedParticipantKeys(nextKickedKeys);
      }
      setRoomUsers((prev: any) =>
        mergePresenceParticipantsIntoUsers(
          Array.isArray(prev) ? prev : [],
          incomingUsers.map(normalizeRoomUserEntry),
        ),
      );
      setRoomUsersSynced(true);

      if (
        parseInt(item?.isAdmin || 0) === 1 ||
        kickedRedirectHandledRef.current
      ) {
        return;
      }

      const currentUsername = String(item?.username || "")
        .trim()
        .toLowerCase();
      const currentUserId = String(item?.userId || "")
        .trim()
        .toLowerCase();
      if (!currentUsername && !currentUserId) return;

      const users = Array.isArray(data) ? data : [];
      const stillInRoom = users.some((entry: any) => {
        const entryUsername = String(
          entry?.username ||
            entry?.user ||
            entry?.name ||
            entry?.full_name ||
            entry?.user?.username ||
            entry?.user?.name ||
            "",
        )
          .trim()
          .toLowerCase();
        const entryId = String(entry?.id || entry?.user_id || "")
          .trim()
          .toLowerCase();
        return (
          entryUsername === currentUsername ||
          entryId === currentUsername ||
          (currentUserId && entryId === currentUserId)
        );
      });

      if (!stillInRoom) {
        handleUserKicked({
          __internalHandled: true,
          username: item?.username,
          identity: item?.userId || item?.username,
        });
      }
    };

    const handleRoomQuestion = (data: any) => {
      appendQuestionToFeed(data);
    };

    const handleRoomSurvey = (data: any) => {
      if (data?.ended) {
        const previousSurvey = surveyDataRef.current || {};
        const resultsPayload = data?.resultsSurvey || previousSurvey;
        const endedQuestions = Array.isArray(resultsPayload?.questions)
          ? resultsPayload.questions
          : [];
        const endedVotes = resolveSurveyVotes(
          resultsPayload,
          Array.isArray(previousSurvey?.questions?.[0]?.options)
            ? previousSurvey.questions[0].options.length
            : votesRef.current.length,
        );
        if (endedQuestions.length > 0) {
          setEndedSurveyData({
            ...resultsPayload,
            votes: endedVotes,
          });
          setEndedSurveyVotes(endedVotes);
          if (!isAdmin) {
            showInfoBanner("Anket sonlandırıldı.", "");
          }
        }
        setSurveyData({});
        surveyDataRef.current = {};
        setVotes([]);
        votesRef.current = [];
        setTotalVotesCount(0);
        setSelectedOption(null);
        setPollResultsOnly(false);
        setShowEndedSurveyResults(false);
        setShowPoll(false);
        lastSurveyNoticeRef.current = null;
        processedPollVoteEventsRef.current.clear();
        return;
      }

      if (!Array.isArray(data?.questions) || data?.questions.length === 0) {
        setSurveyData({});
        surveyDataRef.current = {};
        setVotes([]);
        votesRef.current = [];
        setTotalVotesCount(0);
        setSelectedOption(null);
        setShowPoll(false);
        lastSurveyNoticeRef.current = null;
        return;
      }

      const currentSurveyKey = getSurveyIdentity(surveyDataRef.current);
      const incomingSurveyKey = getSurveyIdentity(data);
      const isFreshSurvey =
        !!incomingSurveyKey && incomingSurveyKey !== currentSurveyKey;

      if (isFreshSurvey) {
        setEndedSurveyData(null);
        setEndedSurveyVotes([]);
        setShowEndedSurveyResults(false);
        setPollResultsOnly(false);
        setSelectedOption(null);
        processedPollVoteEventsRef.current.clear();
      }

      const nextVotes = resolveSurveyVotes(data, getSurveyOptionCount(data));
      setSurveyData({
        ...data,
        votes: nextVotes,
      });
      setVotes(nextVotes);
      const surveyKey = incomingSurveyKey;
      if (!surveyKey || lastSurveyNoticeRef.current === surveyKey) return;

      lastSurveyNoticeRef.current = surveyKey;

      if (!isAdmin) {
        showInfoBanner("Yeni anket oluşturuldu.", "", "", { hideAccent: true });
      }
    };

    const handleUserKicked = async (payload: any = {}) => {
      await redirectKickedUserHome(payload);
    };

    const handleUserMuted = async () => {
      try {
        await room?.localParticipant?.setMicrophoneEnabled(false);
      } catch {}
      setMuted(true);
      setAllowMic((prev) => (persistentMicAccess ? true : false));
    };

    const handlePollResults = (data: any) => {
      const nextVotes = resolveSurveyVotes(
        data,
        getSurveyOptionCount(data) ||
          getSurveyOptionCount(surveyDataRef.current),
      );
      setVotes(nextVotes);
      if (Array.isArray(data?.questions) && data.questions.length > 0) {
        setSurveyData((prev: any) => ({
          ...(prev || {}),
          ...data,
          votes: nextVotes,
        }));
      }
    };

    const handleRemotePollVote = (raw: any) => {
      const data = raw?.data && typeof raw.data === "object" ? raw.data : raw;
      const voteEventId = String(
        data?.vote_event_id ||
          data?.client_vote_id ||
          `${data?.survey_id || ""}:${data?.option_index}:${data?.userId || data?.username || data?.sender || ""}`,
      ).trim();
      if (!voteEventId || processedPollVoteEventsRef.current.has(voteEventId)) {
        return;
      }
      processedPollVoteEventsRef.current.add(voteEventId);

      const optionIndex = Number(
        data?.option_index ??
          data?.optionIndex ??
          data?.selectedOption ??
          data?.vote_index,
      );
      if (!Number.isInteger(optionIndex) || optionIndex < 0) {
        return;
      }

      const optionCount =
        getSurveyOptionCount(surveyDataRef.current) ||
        (Array.isArray(votesRef.current) ? votesRef.current.length : 0);
      if (!optionCount) {
        return;
      }

      setVotes((prev: any) => {
        const normalized = normalizeVoteBuckets(prev, optionCount);
        const next = [...normalized];
        next[optionIndex] = Number(next[optionIndex] || 0) + 1;
        return next;
      });
    };

    const handleMicRequest = async (data: any) => {
      if (!isRoomAdmin) return;

      const username = getMicRequestDisplayName(data);
      const requestKey =
        getMicRequestIdentityKey(data) || username.trim().toLowerCase();
      if (requestKey && closedMicRequestKeysRef.current.has(requestKey)) {
        return;
      }
      const avatar =
        getMicRequestAvatar(data, roomUsers) ||
        (await resolveUserAvatar(username));

      if (requestKey && closedMicRequestKeysRef.current.has(requestKey)) {
        return;
      }

      let isNewRequest = false;
      setMicRequests((prev) => {
        if (closedMicRequestKeysRef.current.has(requestKey)) return prev;
        const nextRequest = {
          ...data,
          username,
          request_key: requestKey,
          profile_image: avatar || data?.profile_image || "",
        };
        const next = Array.isArray(prev) ? [...prev] : [];
        const existingIndex = next.findIndex(
          (entry) => getMicRequestIdentityKey(entry) === requestKey,
        );

        if (existingIndex >= 0) {
          next[existingIndex] = {
            ...next[existingIndex],
            ...nextRequest,
          };
          return next;
        }

        isNewRequest = true;
        return [...next, nextRequest];
      });

      if (isNewRequest) {
        setShowMicAdmin(true);
        showInfoBanner("Yeni mikrofon isteği geldi.", "", avatar, {
          hideAccent: true,
        });
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      }
    };

    const handleMicApproved = async ({
      username,
      persistent,
      userId,
      identity,
      request_key,
      revokePersistent,
      syncPersistent,
    }: any) => {
      const request = { username, userId, identity, request_key };
      const closedKey = String(
        getMicRequestIdentityKey(request) ||
          identity ||
          userId ||
          username ||
          "",
      )
        .trim()
        .toLowerCase();
      if (closedKey) {
        closedMicRequestKeysRef.current.add(closedKey);
      }
      setMicRequests((prev: any) =>
        pruneMicRequests(prev, request),
      );
      const currentUsername = String(item?.username || item?.name || "")
        .trim()
        .toLowerCase();
      const currentUserId = String(item?.userId || "")
        .trim()
        .toLowerCase();
      const targetUsername = String(username || "")
        .trim()
        .toLowerCase();
      const targetIdentity = String(userId || identity || "")
        .trim()
        .toLowerCase();
      const targetKey = targetIdentity || targetUsername;
      const isCurrentParticipant = currentUserId && targetIdentity
        ? currentUserId === targetIdentity
        : currentUsername && currentUsername === targetUsername;
      if (isCurrentParticipant) {
        if (revokePersistent || syncPersistent) clearPendingMicRequest();
        else if (!(await takePendingMicDecision(request_key))) return;
      }

      if (targetKey) {
        if (revokePersistent) {
          setPersistentMicMemberKeys((prev) =>
            prev.filter((entry) => entry !== targetKey),
          );
        } else if (persistent) {
          setPersistentMicMemberKeys((prev) =>
            prev.includes(targetKey) ? prev : [...prev, targetKey],
          );
        } else {
          setPersistentMicMemberKeys((prev) =>
            prev.filter((entry) => entry !== targetKey),
          );
        }
      }

      if (isCurrentParticipant) {
        if (revokePersistent) {
          try {
            await room?.localParticipant?.setMicrophoneEnabled(false);
          } catch {}
          try {
            await AsyncStorage.removeItem(
              getPersistentMicKey(item?.roomId, item?.username),
            );
          } catch {}
          setPersistentMicAccess(false);
          setAllowMic(false);
          setMuted(true);
          setMicRequestRejected(false);
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          showInfoBanner("Mikrofon özgürlüğün kaldırıldı", "", "", {
            hideAccent: true,
          });
          return;
        }
        try {
          await room?.localParticipant?.setMicrophoneEnabled(true);
        } catch {}
        setAllowMic(true);
        setPersistentMicAccess(!!persistent);
        if (persistent) {
          try {
            await AsyncStorage.setItem(
              getPersistentMicKey(item?.roomId, item?.username),
              "1",
            );
          } catch {}
        }
        setMuted(false);
        setMicRequestRejected(false);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      }
    };

    const handleMicRejected = async ({ username, userId, identity, request_key }: any) => {
      const request = { username, userId, identity, request_key };
      const closedKey = String(
        getMicRequestIdentityKey(request) ||
          identity ||
          userId ||
          username ||
          "",
      )
        .trim()
        .toLowerCase();
      if (closedKey) {
        closedMicRequestKeysRef.current.add(closedKey);
      }
      setMicRequests((prev: any) =>
        pruneMicRequests(prev, request),
      );
      const currentUsername = String(item?.username || item?.name || "")
        .trim()
        .toLowerCase();
      const currentUserId = String(item?.userId || "")
        .trim()
        .toLowerCase();
      const targetUsername = String(username || "")
        .trim()
        .toLowerCase();
      const targetIdentity = String(userId || identity || "")
        .trim()
        .toLowerCase();

      const isCurrentParticipant = currentUserId && targetIdentity
        ? currentUserId === targetIdentity
        : currentUsername && currentUsername === targetUsername;
      if (!isCurrentParticipant || !(await takePendingMicDecision(request_key))) return;
      setMicRequestRejected(true);
      showInfoBanner("Mikrofon isteği reddedildi", "", "", {
        hideAccent: true,
      });
    };

    const micChannel = getAblyClient().channels.get(`room:mic:${item.roomId}`);
    const onMicRequestCreated = (message: any) => {
      handleMicRequest(message?.data || {});
    };
    const onMicRequestApproved = (message: any) => {
      handleMicApproved(message?.data || {});
    };
    const onMicRequestRejected = (message: any) => {
      handleMicRejected(message?.data || {});
    };
    const onMicRequestWithdrawn = (message: any) => {
      if (!isRoomAdmin) return;
      const { request_key, roomId, userId } = message?.data || {};
      if (typeof request_key !== "string" || !request_key || String(roomId) !== String(item.roomId)) return;
      const senderId = String(userId || "").trim().toLowerCase();
      if (senderId && !request_key.startsWith(`${senderId}-`)) return;
      if (message.clientId?.startsWith("user-") && message.clientId !== `user-${senderId}`) return;
      closedMicRequestKeysRef.current.add(request_key);
      setMicRequests(previous => pruneMicRequests(previous, { request_key }));
    };
    const liveRoomChannel = getAblyClient().channels.get(
      `room:live:${item.roomId}`,
    );
    const onRoomMessageCreated = (message: any) => {
      handleRoomMessage(message?.data || {});
    };
    const onRoomQuestionCreated = (message: any) => {
      const payload = message?.data || {};
      if (!isRoomAdmin || (payload.roomId != null && String(payload.roomId) !== String(item.roomId))) return;
      handleRoomQuestion(payload);
    };
    const onRoomSurveyCreated = (message: any) => {
      handleRoomSurvey(message?.data || {});
    };

    socket.off("room_users", handleRoomUsers);
    socket.off("user_kicked", handleUserKicked);
    socket.off("user_muted", handleUserMuted);

    socket.on("room_users", handleRoomUsers);
    socket.on("user_kicked", handleUserKicked);
    socket.on("user_muted", handleUserMuted);
    safeAblySubscribe(micChannel, "mic_request.created", onMicRequestCreated);
    safeAblySubscribe(micChannel, "mic_request.approved", onMicRequestApproved);
    safeAblySubscribe(micChannel, "mic_request.rejected", onMicRequestRejected);
    safeAblySubscribe(micChannel, "mic_request.withdrawn", onMicRequestWithdrawn);
    safeAblySubscribe(
      liveRoomChannel,
      "room_message.created",
      onRoomMessageCreated,
    );
    if (isRoomAdmin) {
      safeAblySubscribe(liveRoomChannel, "room_question.created", onRoomQuestionCreated);
    }
    safeAblySubscribe(
      liveRoomChannel,
      "room_survey.created",
      onRoomSurveyCreated,
    );
    safeAblySubscribe(
      liveRoomChannel,
      "room_poll_vote.created",
      handleRemotePollVote,
    );

    const syncTimer = setTimeout(() => {
      safeAblyPublish(liveRoomChannel, "room_message.created", {
        roomId: item.roomId,
        ...sessionIdentityPayload,
        type: "survey_sync_request",
        message_type: "survey_sync_request",
        surveySyncRequest: true,
        created_at: new Date().toLocaleTimeString().slice(0, 5),
      });
    }, 900);

    return () => {
      clearTimeout(syncTimer);
      socket.off("room_users", handleRoomUsers);
      socket.off("user_kicked", handleUserKicked);
      socket.off("user_muted", handleUserMuted);
      micChannel.unsubscribe("mic_request.created", onMicRequestCreated);
      micChannel.unsubscribe("mic_request.approved", onMicRequestApproved);
      micChannel.unsubscribe("mic_request.rejected", onMicRequestRejected);
      micChannel.unsubscribe("mic_request.withdrawn", onMicRequestWithdrawn);
      liveRoomChannel.unsubscribe("room_message.created", onRoomMessageCreated);
      if (isRoomAdmin) liveRoomChannel.unsubscribe("room_question.created", onRoomQuestionCreated);
      liveRoomChannel.unsubscribe("room_survey.created", onRoomSurveyCreated);
      liveRoomChannel.unsubscribe(
        "room_poll_vote.created",
        handleRemotePollVote,
      );
    };
  }, [
    clearPendingMicRequest,
    isAdmin,
    isRoomAdmin,
    item?.isAdmin,
    item?.isAnonim,
    item?.roomId,
    item?.userId,
    persistentMicAccess,
    kickedParticipantKeys,
    redirectKickedUserHome,
    roomUsers,
    sessionIdentityPayload,
    sessionSenderName,
    takePendingMicDecision,
  ]);

  useEffect(() => {
    if (!micRequestRejected) return;
    const timer = setTimeout(() => {
      setMicRequestRejected(false);
    }, 5000);

    return () => clearTimeout(timer);
  }, [micRequestRejected]);

  useEffect(() => {
    let mounted = true;

    const syncRoomSnapshot = async (silent = false) => {
      try {
        const res = await apiClient.get("/rooms/" + item.roomId);
        if (!mounted) return;
        const sourceUser = res.data?.user || res.data?.owner || {};
        const normalizedProfileImage =
          getManagerProfileImage(
            sourceUser || res.data?.owner || res.data,
            res.data,
          ) || "";
        const normalizedRoom = {
          ...(res.data || {}),
          user: {
            ...(res.data?.owner || {}),
            ...(res.data?.user || {}),
            id: res.data?.user?.id || res.data?.owner?.id || null,
            user_id:
              res.data?.user?.user_id ||
              res.data?.owner?.user_id ||
              res.data?.owner?.id ||
              null,
            username:
              res.data?.user?.username || res.data?.owner?.username || "",
            name:
              res.data?.user?.name ||
              res.data?.user?.full_name ||
              res.data?.owner?.name ||
              res.data?.owner?.full_name ||
              "",
            full_name:
              res.data?.user?.full_name ||
              res.data?.user?.name ||
              res.data?.owner?.full_name ||
              res.data?.owner?.name ||
              "",
            profile_image: normalizedProfileImage,
            avatar_url: normalizedProfileImage,
            profileImage: normalizedProfileImage,
            profilePhoto: normalizedProfileImage,
            avatar: normalizedProfileImage,
          },
        };
        setCurrentRoom(normalizedRoom);
        setRoomUsers((prev: any) =>
          mergePresenceParticipantsIntoUsers(
            Array.isArray(prev) ? prev : [],
            [
              ...(Array.isArray(normalizedRoom?.participants)
                ? normalizedRoom.participants
                : []),
              normalizedRoom?.user
                ? {
                    ...normalizedRoom.user,
                    is_admin: 1,
                    isAdmin: 1,
                  }
                : null,
            ].filter(Boolean),
          ),
        );
        setAllowMic((prev) => prev || !!normalizedRoom?.allow_mic);
        setRoomMetaLoaded(true);
        if (!silent && parseInt(item?.isAdmin) === 1) {
          apiClient
            .post(`/rooms/${item.roomId}/owner-presence`, { present: true })
            .catch(() => {});
        }
      } catch {
        if (!mounted) return;
        setRoomMetaLoaded(true);
      }
    };

    syncRoomSnapshot();
    const snapshotInterval = setInterval(() => {
      syncRoomSnapshot(true);
    }, 3500);

    const fallbackTimer = setTimeout(() => {
      if (!mounted) return;
      setRoomUsersSynced(true);
    }, 1800);

    return () => {
      mounted = false;
      clearInterval(snapshotInterval);
      clearTimeout(fallbackTimer);
    };
  }, [item?.roomId, item?.isAdmin]);

  useEffect(() => {
    resetMicRealtimeState();
  }, [item?.roomId, resetMicRealtimeState]);

  useEffect(() => {
    let mounted = true;

    const loadPersistentMicAccess = async () => {
      try {
        const raw = await AsyncStorage.getItem(
          getPersistentMicKey(item?.roomId, item?.username),
        );
        if (!mounted || raw !== "1") return;
        setPersistentMicAccess(true);
        setAllowMic(true);
      } catch {}
    };

    loadPersistentMicAccess();
    return () => {
      mounted = false;
    };
  }, [item?.roomId, item?.username]);

  useEffect(() => {
    const roomKey = String(item?.roomId || "").trim();
    if (!roomKey) return;

    if (!persistentMicAccess) {
      syncedPersistentMicRoomIdsRef.current.delete(roomKey);
      return;
    }

    if (parseInt(item?.isAdmin || 0) === 1 || !sessionSenderName) return;
    if (syncedPersistentMicRoomIdsRef.current.has(roomKey)) return;

    const payload = {
      username: sessionSenderName,
      userId: item?.userId || null,
      identity: item?.userId || null,
      roomId: roomKey,
      persistent: true,
      syncPersistent: true,
    };

    try {
      const client = getAblyClient();
      const channel = client.channels.get(`room:mic:${roomKey}`);
      safeAblyPublish(channel, "mic_request.approved", payload);
    } catch {}

    syncedPersistentMicRoomIdsRef.current.add(roomKey);
  }, [
    item?.isAdmin,
    item?.roomId,
    item?.userId,
    persistentMicAccess,
    sessionSenderName,
  ]);

  useEffect(() => {
    if (parseInt(item?.isAdmin || 0) !== 1 || !item?.roomId) return;

    const handleAppStateChange = async (nextState: string) => {
      const previousState = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === "active") {
        if (!roomEndedByBackgroundRef.current) {
          // Dönüşte "buradayım" bildirimi ağ kesintisinde kaybolmasın: 3 kez dene.
          const sendPresent = (attempt: number) => {
            apiClient
              .post(`/rooms/${item.roomId}/owner-presence`, { present: true })
              .catch(() => {
                if (attempt < 3 && appStateRef.current === "active") {
                  setTimeout(() => sendPresent(attempt + 1), 2000 * attempt);
                }
              });
          };
          sendPresent(1);
        }
        return;
      }

      // "inactive" (bildirim merkezi, izin penceresi, paylaşım sayfası) odayı terk etmek sayılmaz.
      if (nextState !== "background") return;
      if (previousState !== "active" && previousState !== "inactive") return;

      // Oda sahibi tek başına olsa da arka plana geçince oda hemen kapanmaz;
      // 5 dakika içinde dönmezse sunucu odayı kapatır.
      apiClient
        .post(`/rooms/${item.roomId}/owner-presence`, { present: false })
        .catch(() => {});
    };

    const sub = AppState.addEventListener("change", handleAppStateChange);
    return () => {
      sub.remove();
    };
  }, [
    closeRoomSession,
    currentRoom?.room_title,
    item?.isAdmin,
    item?.roomId,
    item?.roomTitle,
  ]);

  useEffect(() => {
    if (!showInviteSearch || !isAdmin) return;
    let mounted = true;

    const loadInviteCandidates = async () => {
      setInviteLoading(true);
      setInviteError("");
      try {
        const profileRes = await apiClient.get("/profile");
        const myUserId = profileRes?.data?.id;
        if (!myUserId) {
          throw new Error("Profil bilgisi alınamadı.");
        }

        const res = await apiClient.get(`/users/${myUserId}/followers`);
        const normalized = normalizeList(res?.data)
          .map((user: any) => ({
            id: String(user?.id || ""),
            name: user?.name || user?.full_name || "Kullanıcı",
            username: user?.username || "",
            role: user?.role || "user",
            profile_image: toAbsoluteMedia(
              user?.profile_image || user?.avatar_url,
            ),
            accent: getInviteAccent(user?.name || user?.username || ""),
          }))
          .filter((user: any) => user.id);

        if (!mounted) return;
        setInviteCandidates(normalized);
      } catch (error: any) {
        if (!mounted) return;
        setInviteCandidates([]);
        setInviteError(
          error?.response?.data?.message ||
            error?.message ||
            "Kişi listesi alınırken bir hata oluştu.",
        );
      } finally {
        if (mounted) setInviteLoading(false);
      }
    };

    loadInviteCandidates();

    return () => {
      mounted = false;
    };
  }, [showInviteSearch, isAdmin]);

  useEffect(() => {
    if (!isAdmin || !item?.roomId) return;

    const loadJoinRequests = async (silent = false) => {
      try {
        const version = approvalVersion.current;
        const { data } = await apiClient.get(
          `/rooms/${item.roomId}/join-requests`,
        );
        const nextRequests = Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data)
            ? data
            : [];
        setJoinRequests(nextRequests);
        if (version === approvalVersion.current && Array.isArray(data?.anonymous_participant_ids)) {
          setApprovedAnonymousIds(new Set(data.anonymous_participant_ids.map(normalizeParticipantKey)));
        }
        if (!silent && nextRequests.length > lastJoinRequestCountRef.current) {
          const newestRequest = nextRequests[0];
          const avatar = await resolveJoinRequestAvatar(newestRequest);
          showJoinRequestBanner(newestRequest, avatar);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(
            () => {},
          );
        }
        lastJoinRequestCountRef.current = nextRequests.length;
      } catch {
        setJoinRequests([]);
        lastJoinRequestCountRef.current = 0;
      }
    };

    loadJoinRequests(true);
    const joinRequestsInterval = setInterval(() => {
      loadJoinRequests(true);
    }, 4000);
    const client = getAblyClient();
    const channel = client.channels.get(`room:join:${item.roomId}`);

    const onCreated = (message: any) => {
      const payload = message?.data || {};
      setJoinRequests((prev) => {
        const exists = prev.some(
          (entry: any) =>
            String(entry?.id || entry?.request_id) ===
            String(payload?.id || payload?.request_id),
        );
        if (exists) return prev;
        const next = [payload, ...prev];
        if (next.length > lastJoinRequestCountRef.current) {
          resolveJoinRequestAvatar(payload).then((avatar) => {
            showJoinRequestBanner(payload, avatar);
          });
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(
            () => {},
          );
        }
        lastJoinRequestCountRef.current = next.length;
        return next;
      });
    };

    const onRemoved = (message: any) => {
      const payload = message?.data || {};
      setJoinRequests((prev) => {
        const next = prev.filter(
          (entry: any) =>
            String(entry?.id || entry?.request_id) !==
            String(payload?.request_id || payload?.id),
        );
        lastJoinRequestCountRef.current = next.length;
        return next;
      });
    };

    safeAblySubscribe(channel, "join_request.created", onCreated);
    const onApproved = (message: any) => {
      const request = message?.data || {};
      updateApprovedJoinIdentity(request, isAnonymousRoomRequest(request));
      onRemoved(message);
    };

    safeAblySubscribe(channel, "join_request.cancelled", onRemoved);
    safeAblySubscribe(channel, "join_request.approved", onApproved);
    safeAblySubscribe(channel, "join_request.rejected", onRemoved);

    return () => {
      clearInterval(joinRequestsInterval);
      channel.unsubscribe("join_request.created", onCreated);
      channel.unsubscribe("join_request.cancelled", onRemoved);
      channel.unsubscribe("join_request.approved", onApproved);
      channel.unsubscribe("join_request.rejected", onRemoved);
    };
  }, [isAdmin, item?.roomId, updateApprovedJoinIdentity]);

  useEffect(() => {
    if (!item?.roomId) return;

    const client = getAblyClient();
    const channel = client.channels.get(`room:join:${item.roomId}`);
    const onUserKicked = (message: any) => {
      const payload = message?.data || {};
      redirectKickedUserHome(payload).catch(() => {});
    };

    safeAblySubscribe(channel, "user_kicked", onUserKicked);

    return () => {
      channel.unsubscribe("user_kicked", onUserKicked);
    };
  }, [item?.roomId, redirectKickedUserHome]);

  const approveJoinRequest = async (requestItem: any) => {
    const requestId = requestItem?.id || requestItem?.request_id;
    if (!requestId) return;
    try {
      const { data } = await apiClient.post(
        `/rooms/${item.roomId}/join-requests/${requestId}/approve`,
      );
      updateApprovedJoinIdentity(requestItem, data?.is_anonymous ?? isAnonymousRoomRequest(requestItem));
      setJoinRequests((prev) =>
        prev.filter(
          (entry: any) =>
            String(entry?.id || entry?.request_id) !== String(requestId),
        ),
      );
    } catch (error: any) {
      Alert.alert(
        "Katılım isteği onaylanamadı",
        error?.response?.data?.message || "Lütfen tekrar deneyin.",
      );
    }
  };

  const rejectJoinRequest = async (requestItem: any) => {
    const requestId = requestItem?.id || requestItem?.request_id;
    if (!requestId) return;
    try {
      await apiClient.post(
        `/rooms/${item.roomId}/join-requests/${requestId}/reject`,
      );
      setJoinRequests((prev) =>
        prev.filter(
          (entry: any) =>
            String(entry?.id || entry?.request_id) !== String(requestId),
        ),
      );
    } catch (error: any) {
      Alert.alert(
        "Katılım isteği reddedilemedi",
        error?.response?.data?.message || "Lütfen tekrar deneyin.",
      );
    }
  };

  const sendRoomInvite = async (user: any) => {
    if (!user?.id || inviteSendingId) return;
    setInviteSendingId(String(user.id));
    setInviteError("");
    try {
      await apiClient.post(`/rooms/${item.roomId}/invite`, {
        user_id: Number(user.id),
      });
      setInvitedUserIds((prev) =>
        prev.includes(String(user.id)) ? prev : [...prev, String(user.id)],
      );
    } catch (error: any) {
      Alert.alert(
        "Davet Gönderilemedi",
        error?.response?.data?.message ||
          "Davet gönderilirken bir hata oluştu.",
      );
    } finally {
      setInviteSendingId(null);
    }
  };

  const toggleFavoriteManager = async () => {
    if (favoriteManagerBusy.current) return;
    if (!favoriteManagerId) { Alert.alert("İşlem tamamlanamadı", "Yönetici bilgisi henüz hazır değil. Tekrar dene."); return; }
    favoriteManagerBusy.current = true;
    try {
      const result = await setManagerFavorite(favoriteManagerId, !isManagerFavorited);
      setFavoriteManagers(previous => result.is_favorite ? Array.from(new Set([...previous, favoriteManagerId])) : previous.filter(id => id !== favoriteManagerId));
    } catch { Alert.alert("Kaydedilemedi", "Favori tercihin güncellenemedi. Tekrar dene."); }
    finally { favoriteManagerBusy.current = false; }
  };

  const donationRoomId = String(item?.roomId || "");
  const roomDonations = useQuery({
    queryKey: ["room-donations", "room", donationRoomId],
    queryFn: ({ signal }) => fetchRoomDonationHistory(donationRoomId, signal),
    enabled: Boolean(donationRoomId && isAdmin && showDonationHistory),
    refetchOnMount: "always",
  });
  const donationHistory = useMemo(() => {
    const serverEntries = (roomDonations.data ?? [])
      .filter(entry => String(entry.room_id) === donationRoomId)
      .map(entry => ({
        id: entry.id,
        roomId: entry.room_id,
        donorName: entry.donor_name,
        donorAvatar: toAbsoluteMedia(entry.donor_avatar),
        is_anonymous: entry.is_anonymous,
        roomTitle: entry.room_title,
        amount: entry.amount,
        ...formatDonationEventDate(entry.paid_at),
      }));
    return mergeRoomDonationEntries(
      serverEntries,
      liveDonationEntries.filter(entry => entry.roomId === donationRoomId),
    );
  }, [donationRoomId, liveDonationEntries, roomDonations.data]);

  console.log(item);

  if (!roomBootstrapReady) {
    return <RoomLoadingSkeleton label="Oda bilgileri yükleniyor..." />;
  }

  return (
    <View style={styles.container}>
      <RoomTopBar
        title={currentRoom?.room_title || "Grup Sohbet Odası"}
        onLeave={leaveRoom}
        onInfo={() => setShowRoomInfo(true)}
        onMinimize={embedded ? minimizeRoomSession : undefined}
      />

      {privacyNotice === "visible" && !isRoomAdmin && !roomMinimized ? (
        <Modal transparent animationType="fade" onRequestClose={() => setPrivacyNotice("dismissed")}>
          <View style={styles.privacyNoticeOverlay}>
            <View style={styles.privacyNoticeCard} accessibilityViewIsModal>
              <Ionicons name="lock-closed-outline" size={25} color={ROOM_COLORS.accent} accessible={false} />
              <Text accessibilityRole="header" style={styles.privacyNoticeTitle}>
                Tüm sohbet gizli tutulmaktadır.
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.privacyNoticeButton}
                onPress={() => setPrivacyNotice("dismissed")}
              >
                <Text style={styles.privacyNoticeButtonText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      ) : null}

      {showOwnerAbsentBanner ? (
        <View style={styles.hostAbsentBanner}>
          <Text style={styles.hostAbsentText}>
            Oda sahibi odadan ayrıldı, 5 dakika içinde geri dönmezse oda
            sonlanacaktır.
          </Text>
          <Text style={styles.hostAbsentTimer}>
            {formatCountdown(ownerAbsentRemaining)}
          </Text>
        </View>
      ) : null}

      <Modal
        visible={showLeaveConfirm}
        transparent
        animationType="slide"
        onRequestClose={() =>
          leaveSubmitting ? null : setShowLeaveConfirm(false)
        }
      >
        <View style={styles.leaveConfirmOverlay}>
          <RoomSheetBackdrop
            onClose={() => setShowLeaveConfirm(false)}
            disabled={leaveSubmitting}
            style={styles.leaveConfirmBackdrop}
          />
          <View style={styles.leaveConfirmCard} accessibilityViewIsModal>
            <RoomSheetHeader
              title="Odadan ayrıl"
              onClose={() => setShowLeaveConfirm(false)}
              disabled={leaveSubmitting}
            />
            <View
              style={[
                styles.leaveConfirmIconWrap,
                ownerLeavingWillEndRoom
                  ? styles.leaveConfirmIconWrapDanger
                  : styles.leaveConfirmIconWrapWarn,
              ]}
            >
              <Ionicons
                name="close-circle-outline"
                size={26}
                color={
                  ownerLeavingWillEndRoom || !isRoomAdmin
                    ? "#B91C1C"
                    : "#A34A38"
                }
              />
            </View>
            <Text style={styles.leaveConfirmTitle}>
              {!isRoomAdmin
                ? "Odadan Ayrıl"
                : ownerLeavingWillEndRoom
                  ? "Oda Kapanacak"
                  : "Oda Sahibi Ayrılıyor"}
            </Text>
            <Text style={styles.leaveConfirmBody}>
              {!isRoomAdmin
                ? "Odadan ayrılmak istediğinize emin misiniz?"
                : ownerLeavingWillEndRoom
                  ? "Odadan ayrılırsanız oda kapanacaktır."
                  : "Odadan ayrılırsanız, 5 dakika içinde geri gelmezseniz oda kapanacaktır."}
            </Text>
            <View style={styles.leaveConfirmActions}>
              <TouchableOpacity
                style={styles.leaveConfirmCancelBtn}
                disabled={leaveSubmitting}
                onPress={() => setShowLeaveConfirm(false)}
              >
                <Text style={styles.leaveConfirmCancelText}>Vazgeç</Text>
              </TouchableOpacity>
              {!isRoomAdmin ? (
                <TouchableOpacity
                  style={styles.leaveConfirmCloseRoomBtn}
                  disabled={leaveSubmitting}
                  onPress={() => performLeaveRoom(false)}
                >
                  <Text style={styles.leaveConfirmCloseRoomText}>Ayrıl</Text>
                </TouchableOpacity>
              ) : ownerLeavingWithAudience ? (
                <TouchableOpacity
                  style={styles.leaveConfirmCloseRoomBtn}
                  disabled={leaveSubmitting}
                  onPress={() => performLeaveRoom(true)}
                >
                  <Text style={styles.leaveConfirmCloseRoomText}>
                    {leaveSubmitting ? "Bekleyin..." : "Odayı Kapat"}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {isRoomAdmin ? (
                <TouchableOpacity
                  style={styles.leaveConfirmLeaveBtn}
                  disabled={leaveSubmitting}
                  onPress={() => performLeaveRoom(ownerLeavingWillEndRoom)}
                >
                  <Text style={styles.leaveConfirmLeaveText}>
                    {leaveSubmitting
                      ? "Bekleyin..."
                      : ownerLeavingWillEndRoom
                        ? "Odayı Kapat ve Ayrıl"
                        : "Yine de Ayrıl"}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.roomScrollContent, roomManager && styles.roomScrollWithManager]}
        showsVerticalScrollIndicator={false}
      >
        {roomManager ? (
          <RoomHostStage
            name={managerDisplayName}
            participant={roomManager.trackRef?.participant}
            premiumUser={getRoomParticipantPremium(managerParticipant, roomManager.roomUser)}
          >
            {roomManager?.trackRef ? (
              <TrackCard
                onPress={(participant: any) => {
                  if (parseInt(item?.isAdmin || 0) === 1) return;
                  setSelectedParticipant({
                    ...participant,
                    identity: participant?.identity,
                    metadata: participant?.metadata,
                    displayName: roomManager.displayName,
                    avatarUrl: managerAvatarUrl,
                    roomUser: roomManager?.roomUser || null,
                    isManager: true,
                  });
                  setShowParticipantActions(true);
                }}
                isAdmin
                item={roomManager.trackRef}
                displayParticipant={roomManager.participant}
                displayName={roomManager.displayName}
                avatarUrl={stableManagerAvatarUrl || managerAvatarUrl}
                large
              />
            ) : (
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => {
                  if (parseInt(item?.isAdmin || 0) === 1) return;
                  setSelectedParticipant({
                    displayName: roomManager?.displayName,
                    avatarUrl: stableManagerAvatarUrl || managerAvatarUrl,
                    roomUser: roomManager?.roomUser || null,
                    isManager: true,
                  });
                  setShowParticipantActions(true);
                }}
                style={styles.staticManagerCard}
              >
                <View style={styles.staticManagerAvatarShell}>
                  {stableManagerAvatarUrl || managerAvatarUrl ? (
                    <Image
                      source={{
                        uri: stableManagerAvatarUrl || managerAvatarUrl,
                      }}
                      style={styles.staticManagerAvatar}
                    />
                  ) : (
                    <View style={styles.staticManagerAvatarFallback}>
                      <Text style={styles.staticManagerAvatarInitials}>
                        {String(roomManager?.displayName || "M")
                          .trim()
                          .slice(0, 2)
                          .toLocaleUpperCase("tr-TR")}
                      </Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            )}
          </RoomHostStage>
        ) : null}

        <Text accessibilityRole="header" style={[styles.roomInsetContent, styles.roomSectionTitle]}>Katılımcılar</Text>
        <View style={[styles.roomInsetContent, styles.participantGrid]}>
          {!isAdmin && (localAudienceEntry || localFallbackAudienceEntry) ? (
            <TrackCard
              key="local-self"
              onPress={() => {}}
              item={
                localAudienceEntry?.trackRef ||
                localFallbackAudienceEntry?.roomUser
              }
              displayName="Sen"
              anonymousAvatar={isAnonymousSession}
              displayUser={localAudienceEntry?.roomUser || localFallbackAudienceEntry?.roomUser}
              displayParticipant={localAudienceEntry?.participant || participantsByIdentity.get(String(item?.userId || ""))}
              premiumUser={isAnonymousSession ? null : getRoomParticipantPremium(
                localAudienceEntry?.participant || participantsByIdentity.get(String(item?.userId || "")),
                localAudienceEntry?.roomUser || localFallbackAudienceEntry?.roomUser,
              )}
              avatarUrl={
                localAudienceEntry?.avatarUrl ||
                localFallbackAudienceEntry?.avatarUrl
              }
              highlightSelf
              handRaised={micRequestPending}
            />
          ) : null}

          {audienceParticipants
            .filter((entry) => !(entry?.participant?.isLocal && !isAdmin))
            .map((entry, index) => (
              <TrackCard
                key={`${entry?.participant?.identity || "p"}-${index}`}
                onPress={() => {
                  const participant = entry.participant;
                  const participantIdentity = String(participant?.identity || "").trim();
                  const participantName = String(entry?.participant?.name || "")
                    .trim()
                    .toLowerCase();
                  const currentUserId = String(item?.userId || "").trim();
                  const currentUsername = String(item?.username || "")
                    .trim()
                    .toLowerCase();
                  if (
                    (currentUserId && participantIdentity === currentUserId) ||
                    (!isAnonymousSession && currentUsername && participantName === currentUsername)
                  ) {
                    return;
                  }
                  setSelectedParticipant({
                    ...participant,
                    identity: participant?.identity,
                    metadata: participant?.metadata,
                    displayName: entry.displayName,
                    avatarUrl: entry.avatarUrl,
                    anonymousAvatar: entry.anonymousAvatar,
                    roomUser: entry.roomUser || null,
                    persistent_mic: entry?.roomUser?.persistent_mic || false,
                  });
                  setShowParticipantActions(true);
                }}
                isAdmin={entry.isAdminFlag === 1}
                item={entry.trackRef}
                displayName={entry.displayName}
                displayUser={entry.roomUser}
                displayParticipant={entry.participant}
                anonymousAvatar={entry.anonymousAvatar}
                insetAnonymousAvatar={isRoomAdmin}
                premiumUser={getRoomParticipantPremium(entry.participant, entry.roomUser)}
                avatarUrl={entry.avatarUrl}
                handRaised={
                  pendingMicRequestKeys.has(
                    String(entry?.participant?.identity || "")
                      .trim()
                      .toLowerCase(),
                  ) ||
                  pendingMicRequestKeys.has(
                    String(entry?.participant?.name || "")
                      .trim()
                      .toLowerCase(),
                  )
                }
              />
            ))}
          {fallbackAudienceParticipants
            .filter((entry) => !(entry?.isSelf && !isAdmin))
            .map((entry, index) => (
              <TrackCard
                key={`fallback-${entry?.id || index}`}
                onPress={(participant: any) => {
                  if (entry?.isSelf) return;
                  const liveParticipant = participantsByIdentity.get(entry.id);
                  setSelectedParticipant({
                    ...participant,
                    identity: liveParticipant?.identity || participant?.identity,
                    name: liveParticipant?.name || participant?.name,
                    metadata: liveParticipant?.metadata || participant?.metadata,
                    displayName: entry.displayName,
                    avatarUrl: entry.avatarUrl,
                    anonymousAvatar: entry.anonymousAvatar,
                    roomUser: entry.roomUser || null,
                    persistent_mic: entry?.roomUser?.persistent_mic || false,
                  });
                  setShowParticipantActions(true);
                }}
                isAdmin={entry.isAdminFlag === 1}
                item={entry.roomUser}
                displayName={entry.displayName}
                displayUser={entry.roomUser}
                displayParticipant={participantsByIdentity.get(entry.id)}
                anonymousAvatar={entry.anonymousAvatar}
                insetAnonymousAvatar={isRoomAdmin}
                premiumUser={getRoomParticipantPremium(participantsByIdentity.get(entry.id), entry.roomUser)}
                avatarUrl={entry.avatarUrl}
              />
            ))}
        </View>
      </ScrollView>

      <BottomBar
        onOpenQuestion={openQuestion}
        unseenQuestionCount={unseenQuestionCount}
        localParticipant={
          tracks.find((t) => t.participant?.isLocal)?.participant
        }
        onChat={toggleChat}
        recentChatMessages={recentChatMessages}
        onOpenPoll={openPoll}
        onOpenDonate={() => setShowDonate(true)}
        onLeaveRoom={leaveRoom}
        item={item}
        allowMic={allowMic}
        persistentMicAccess={persistentMicAccess}
        muted={muted}
        setMuted={setMuted}
        setAllowMic={setAllowMic}
        isNewMessage={isNewMessage}
        newMessageCounter={newMessageCounter}
        currentRoom={currentRoom}
        isAdmin={isAdmin}
        micRequestsCount={micRequests.length}
        joinRequestsCount={joinRequests.length}
        micRequestPending={micRequestPending}
        micRequestRejected={micRequestRejected}
        micRequestWithdrawing={micRequestWithdrawing}
        onMicRequestSent={markMicRequestPending}
        onWithdrawMicRequest={withdrawMicRequest}
        setMicRequestRejected={setMicRequestRejected}
        onOpenMicRequests={() => setShowMicAdmin(true)}
        onOpenJoinRequests={() => setShowJoinRequestsAdmin(true)}
        onOpenSurveyBuilder={() => setSurvetVisible(true)}
        hasActiveSurvey={hasActiveSurvey}
        onOpenDonationHistory={openDonationHistory}
        onOpenExperts={() => setShowExpertReferral(true)}
        unseenDonationCount={unseenDonationCount}
        onOpenInviteSearch={() => {
          setInviteQuery("");
          setShowInviteSearch(true);
        }}
      />

      {/* CHAT PANEL */}
      <Modal
        visible={showChat}
        transparent
        animationType="slide"
        onRequestClose={toggleChat}
      >
        <ChatUI
          messages={messages}
          setIsNewMessage={setIsNewMessage}
          setMessages={setMessages}
          item={item}
          roomStartTime={roomStartTime}
          onClose={toggleChat}
        />
      </Modal>

      {/* POLL MODAL */}

      <Modal
        visible={showPoll}
        transparent
        animationType="slide"
        onRequestClose={closePoll}
      >
        {showPoll && (
          <PollModal
            votes={votes}
            totalVotesCount={totalVotesCount}
            socket={socket}
            username={item?.username}
            voterUserId={item?.userId}
            selectedOption={selectedOption}
            setSelectedOption={setSelectedOption}
            data={pollResultsOnly ? endedSurveyData : surveyData}
            anim={pollAnim}
            onClose={closePoll}
            isAdmin={isAdmin}
            onEndSurvey={endSurvey}
            onVoteSubmit={applyLocalPollVote}
            resultsOnly={pollResultsOnly}
          />
        )}
      </Modal>
      <Modal
        visible={showEndedSurveyResults}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEndedSurveyResults(false)}
      >
        {showEndedSurveyResults && endedSurveyData ? (
          <PollModal
            votes={endedSurveyVotes}
            totalVotesCount={endedSurveyVotes.reduce(
              (sum, count) => sum + Number(count || 0),
              0,
            )}
            socket={socket}
            username={item?.username}
            selectedOption={"submitted"}
            setSelectedOption={setSelectedOption}
            data={endedSurveyData}
            anim={pollAnim}
            onClose={() => setShowEndedSurveyResults(false)}
            isAdmin={false}
            onEndSurvey={null}
            resultsOnly
          />
        ) : null}
      </Modal>
      <Modal
        visible={showQuestion}
        transparent
        animationType="slide"
        onRequestClose={closeQuestion}
      >
        <AskQuestionModal
          item={item}
          anim={questionAnim}
          onClose={closeQuestion}
          questions={questionFeed}
          onQuestionSent={appendQuestionToFeed}
          isAdmin={isAdmin}
        />
      </Modal>
      <Modal
        visible={surveyVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSurvetVisible(false)}
      >
        <SurveyBuilder
          socket={socket}
          closeModel={setSurvetVisible}
          roomId={item.roomId}
          onPublished={(message: string) => {
            showInfoBanner(message, "", "", {
              hideAccent: String(message || "")
                .toLowerCase()
                .includes("anket"),
            });
          }}
        />
      </Modal>

      <InfoCard
        key={`info-${infoNonce}`}
        title={infoTitle}
        actionLabel={infoActionLabel}
        avatarUri={typeof infoAvatar === "string" ? infoAvatar : undefined}
        compactAvatarSource={infoAvatar === SHADOW_GHOST_ICON ? SHADOW_GHOST_ICON : undefined}
        hideAccent={infoHideAccent}
        visible={showInfo}
        onHide={() => {
          setShowInfo(false);
          setInfoActionLabel("");
          setInfoHideAccent(false);
        }}
        onAction={() => {
          setShowInfo(false);
          setShowEndedSurveyResults(true);
        }}
      />
      <DonationModal
        visible={showDonate}
        onClose={() => setShowDonate(false)}
        loading={donateBusy}
        providerLabel={
          Platform.OS === "android"
            ? "Google Play ile Öde"
            : "App Store ile Öde"
        }
        onDonate={(amount: string) => {
          openDonationPayment(amount);
        }}
      />
      <DonationHistoryModal
        visible={showDonationHistory}
        onClose={closeDonationHistory}
        loading={roomDonations.isLoading}
        error={roomDonations.isError}
        donations={donationHistory}
      />

      {showMicAdmin && (
        <MicRequestsAdminModal
          requests={micRequests}
          roomUsers={roomUsers}
          loadingKey={micRequestLoadingKey}
          loadingMode={micRequestLoadingMode}
          onClose={() => setShowMicAdmin(false)}
          onApprove={async (request) => {
            const requestKey = getMicRequestIdentityKey(request);
            if (closedMicRequestKeysRef.current.has(requestKey)) return;
            if (requestKey) {
              closedMicRequestKeysRef.current.add(
                String(requestKey).trim().toLowerCase(),
              );
            }
            const username = getMicRequestDisplayName(request);
            const identity = String(
              request?.userId ||
                request?.user_id ||
                request?.identity ||
                request?.id ||
                "",
            ).trim();
            const payload = {
              username,
              userId: identity || null,
              identity: identity || null,
              request_key: request?.request_key,
              roomId: item.roomId,
              persistent: false,
            };
            setMicRequestLoadingKey(requestKey || username);
            setMicRequestLoadingMode("approve");
            try {
              const client = getAblyClient();
              const channel = client.channels.get(`room:mic:${item.roomId}`);
              safeAblyPublish(channel, "mic_request.approved", payload);
            } catch {}
            setPersistentMicMemberKeys((prev) =>
              prev.filter(
                (entry) =>
                  entry !== (requestKey || username).trim().toLowerCase(),
              ),
            );
            setMicRequests((prev) =>
              prev.filter(
                (entry) => getMicRequestIdentityKey(entry) !== requestKey,
              ),
            );
            setMicRequestLoadingKey(null);
            setMicRequestLoadingMode(null);
          }}
          onApprovePermanent={async (request) => {
            const requestKey = getMicRequestIdentityKey(request);
            if (closedMicRequestKeysRef.current.has(requestKey)) return;
            if (requestKey) {
              closedMicRequestKeysRef.current.add(
                String(requestKey).trim().toLowerCase(),
              );
            }
            const username = getMicRequestDisplayName(request);
            const identity = String(
              request?.userId ||
                request?.user_id ||
                request?.identity ||
                request?.id ||
                "",
            ).trim();
            const payload = {
              username,
              userId: identity || null,
              identity: identity || null,
              request_key: request?.request_key,
              roomId: item.roomId,
              persistent: true,
            };
            setMicRequestLoadingKey(requestKey || username);
            setMicRequestLoadingMode("approve_permanent");
            try {
              const client = getAblyClient();
              const channel = client.channels.get(`room:mic:${item.roomId}`);
              safeAblyPublish(channel, "mic_request.approved", payload);
            } catch {}
            setPersistentMicMemberKeys((prev) => {
              const nextKey = (requestKey || username).trim().toLowerCase();
              if (!nextKey) return prev;
              if (prev.includes(nextKey)) return prev;
              return [...prev, nextKey];
            });
            setMicRequests((prev) =>
              prev.filter(
                (entry) => getMicRequestIdentityKey(entry) !== requestKey,
              ),
            );
            setMicRequestLoadingKey(null);
            setMicRequestLoadingMode(null);
          }}
          onReject={async (request) => {
            const requestKey = getMicRequestIdentityKey(request);
            if (closedMicRequestKeysRef.current.has(requestKey)) return;
            if (requestKey) {
              closedMicRequestKeysRef.current.add(
                String(requestKey).trim().toLowerCase(),
              );
            }
            const username = getMicRequestDisplayName(request);
            const identity = String(
              request?.userId ||
                request?.user_id ||
                request?.identity ||
                request?.id ||
                "",
            ).trim();
            const payload = {
              username,
              userId: identity || null,
              identity: identity || null,
              request_key: request?.request_key,
              roomId: item.roomId,
            };
            setMicRequestLoadingKey(requestKey || username);
            setMicRequestLoadingMode("reject");
            try {
              const client = getAblyClient();
              const channel = client.channels.get(`room:mic:${item.roomId}`);
              safeAblyPublish(channel, "mic_request.rejected", payload);
            } catch {}
            setMicRequests((prev) =>
              prev.filter(
                (entry) => getMicRequestIdentityKey(entry) !== requestKey,
              ),
            );
            setMicRequestLoadingKey(null);
            setMicRequestLoadingMode(null);
          }}
        />
      )}

      {showJoinRequestsAdmin ? (
        <JoinRequestsAdminModal
          requests={joinRequests}
          loadingKey={joinRequestLoadingKey}
          loadingMode={joinRequestLoadingMode}
          onClose={() => setShowJoinRequestsAdmin(false)}
          onApprove={async (req) => {
            const key = String(req?.id || req?.request_id || "");
            setJoinRequestLoadingKey(key);
            setJoinRequestLoadingMode("approve");
            await approveJoinRequest(req);
            setJoinRequestLoadingKey(null);
            setJoinRequestLoadingMode(null);
          }}
          onReject={async (req) => {
            const key = String(req?.id || req?.request_id || "");
            setJoinRequestLoadingKey(key);
            setJoinRequestLoadingMode("reject");
            await rejectJoinRequest(req);
            setJoinRequestLoadingKey(null);
            setJoinRequestLoadingMode(null);
          }}
        />
      ) : null}

      <Modal
        transparent
        visible={showRoomInfo}
        animationType="slide"
        onRequestClose={() => setShowRoomInfo(false)}
      >
        <SafeAreaProvider>
        <View style={styles.roomInfoOverlay}>
          <RoomSheetBackdrop onClose={() => setShowRoomInfo(false)} style={styles.roomInfoBackdrop} />
          <SafeAreaView style={styles.roomInfoSheet} edges={["bottom"]} accessibilityViewIsModal>
            <View style={styles.roomInfoSheetHeader}>
              <RoomSheetHeader title="Oda bilgileri" onClose={() => setShowRoomInfo(false)} />
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.roomInfoScrollContent}
            >
              <View style={styles.roomInfoBanner}>
                <View style={styles.roomInfoBannerOrbTop} />
                <View style={styles.roomInfoBannerOrbBottom} />
                <Text style={styles.roomInfoTitle} numberOfLines={2}>
                  {currentRoom?.room_title || "Grup Sohbet Odası"}
                </Text>
              </View>

              {roomInfoTags.length > 0 ? (
                <View style={styles.roomInfoTagsRow}>
                  {roomInfoTags.map((tag, index) => (
                    <View
                      key={`${tag}-${index}`}
                      style={styles.roomInfoTagChip}
                    >
                      <Text style={styles.roomInfoTagText}>#{tag}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              <Text style={styles.roomInfoDescription}>
                {currentRoom?.description ||
                  "Bu oda topluluk sohbeti için canlı olarak devam ediyor."}
              </Text>

              <View style={styles.roomInfoModeratorCard}>
                <TurkishUppercaseText style={styles.roomInfoSectionEyebrow}>Moderatör</TurkishUppercaseText>
                <View style={styles.roomInfoModeratorRow}>
                  {stableManagerAvatarUrl || managerAvatarUrl ? (
                    <Image
                      source={{
                        uri: stableManagerAvatarUrl || managerAvatarUrl,
                      }}
                      style={styles.roomInfoModeratorAvatar}
                    />
                  ) : (
                    <View style={styles.roomInfoModeratorAvatarFallback}>
                      <Text style={styles.roomInfoModeratorAvatarFallbackText}>
                        {String(roomManager?.displayName || "MY")
                          .slice(0, 2)
                          .toLocaleUpperCase("tr-TR")}
                      </Text>
                    </View>
                  )}
                  <View style={styles.roomInfoModeratorMeta}>
                    <Text style={styles.roomInfoModeratorName}>
                      {managerDisplayName}
                    </Text>
                    <View style={styles.roomInfoModeratorStatus}>
                      <View style={styles.roomInfoModeratorStatusDot} />
                      <Text style={styles.roomInfoModeratorStatusText}>
                        Aktif
                      </Text>
                    </View>
                  </View>
                  {!isOwnManagedRoom ? (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={toggleFavoriteManager}
                      style={[
                        styles.roomInfoFavoriteBtn,
                        isManagerFavorited
                          ? styles.roomInfoFavoriteBtnActive
                          : null,
                      ]}
                    >
                      <MaterialIcons
                        name={
                          isManagerFavorited ? "bookmark" : "bookmark-border"
                        }
                        size={22}
                        color={isManagerFavorited ? "#A34A38" : "#94A3B8"}
                      />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              <View style={styles.roomInfoStatsRow}>
                <View
                  style={[
                    styles.roomInfoStatCard,
                    styles.roomInfoStatCardGreen,
                  ]}
                >
                  <MaterialIcons name="group" size={20} color="#22c55e" />
                  <Text style={styles.roomInfoStatValue}>
                    {resolvedParticipants.length}
                  </Text>
                  <Text style={styles.roomInfoStatLabel}>Katılımcı</Text>
                </View>
                <View
                  style={[styles.roomInfoStatCard, styles.roomInfoStatCardBlue]}
                >
                  <MaterialIcons
                    name="record-voice-over"
                    size={20}
                    color="#3b82f6"
                  />
                  <Text style={styles.roomInfoStatValue}>
                    {currentRoom?.allow_mic ? "Açık" : "İzinli"}
                  </Text>
                  <Text style={styles.roomInfoStatLabel}>Mikrofon</Text>
                </View>
                <View
                  style={[
                    styles.roomInfoStatCard,
                    styles.roomInfoStatCardPurple,
                  ]}
                >
                  <MaterialIcons
                    name="schedule"
                    size={20}
                    color="#8b5cf6"
                  />
                  <RoomElapsedValue raw={roomStartRaw} />
                  <Text style={styles.roomInfoStatLabel}>Süre</Text>
                </View>
              </View>

              <View style={styles.roomInfoRulesCard}>
                <TurkishUppercaseText style={styles.roomInfoSectionEyebrow}>Oda Kuralları</TurkishUppercaseText>

                {currentRoom?.allow_anonymous !== false ? (
                  <View style={styles.roomInfoRuleRow}>
                    <View
                      style={[
                        styles.roomInfoRuleIconWrap,
                        styles.roomInfoRuleIconWrapActive,
                      ]}
                    >
                      <MaterialIcons
                        name="visibility-off"
                        size={16}
                        color="#22c55e"
                      />
                    </View>
                    <Text style={styles.roomInfoRuleLabel}>Rumuz ile Katılım</Text>
                    <View style={styles.roomInfoRuleBadgeActive}>
                      <Text style={styles.roomInfoRuleBadgeTextActive}>
                        Abonelere açık
                      </Text>
                    </View>
                  </View>
                ) : null}

                <View
                  style={[
                    styles.roomInfoRuleRow,
                    currentRoom?.allow_anonymous !== false &&
                      styles.roomInfoRuleRowBorder,
                  ]}
                >
                  <View
                    style={[
                      styles.roomInfoRuleIconWrap,
                      currentRoom?.allow_mic
                        ? styles.roomInfoRuleIconWrapActive
                        : styles.roomInfoRuleIconWrapInactive,
                    ]}
                  >
                    <MaterialIcons
                      name="mic"
                      size={16}
                      color={currentRoom?.allow_mic ? "#22c55e" : "#ef4444"}
                    />
                  </View>
                  <Text style={styles.roomInfoRuleLabel}>Serbest Mikrofon</Text>
                  <View
                    style={
                      currentRoom?.allow_mic
                        ? styles.roomInfoRuleBadgeActive
                        : styles.roomInfoRuleBadgeInactive
                    }
                  >
                    <Text
                      style={
                        currentRoom?.allow_mic
                          ? styles.roomInfoRuleBadgeTextActive
                          : styles.roomInfoRuleBadgeTextInactive
                      }
                    >
                      {currentRoom?.allow_mic ? "Açık" : "Kapalı"}
                    </Text>
                  </View>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setShowRoomInfo(false)}
                style={styles.roomInfoCloseBtn}
              >
                <Text style={styles.roomInfoCloseText}>Kapat</Text>
              </TouchableOpacity>
            </ScrollView>
          </SafeAreaView>
        </View>
        </SafeAreaProvider>
      </Modal>

      <ExpertReferralModal visible={showExpertReferral} onClose={() => setShowExpertReferral(false)} />

      <InviteSearchModal
        visible={showInviteSearch}
        query={inviteQuery}
        onChangeQuery={setInviteQuery}
        onClose={() => setShowInviteSearch(false)}
        onInvite={sendRoomInvite}
        users={filteredInviteCandidates}
        loading={inviteLoading}
        sendingId={inviteSendingId}
        invitedUserIds={invitedUserIds}
        error={inviteError}
      />

      {isAdmin && showParticipantActions && selectedParticipant ? (
        <ParticipantAdminModal
          participant={selectedParticipant}
          roomUsers={roomUsers}
          hasPersistentMicAccess={
            persistentMicMemberKeys.includes(
              getParticipantIdentityKey(selectedParticipant),
            ) ||
            !!selectedParticipant?.roomUser?.persistent_mic ||
            !!selectedParticipant?.persistent_mic
          }
          onKickLocal={registerLocalKick}
          onClose={() => setShowParticipantActions(false)}
          room={room}
          roomId={item.roomId}
          roomTitle={
            currentRoom?.room_title || item?.roomTitle || "Sohbet Odası"
          }
        />
      ) : null}

      {!isAdmin && showParticipantActions && selectedParticipant ? (
        <ManagerActionsModal
          participant={selectedParticipant}
          roomId={item.roomId}
          roomTitle={
            currentRoom?.room_title || item?.roomTitle || "Sohbet Odası"
          }
          isManagerFavorited={isManagerFavorited}
          onToggleFavorite={toggleFavoriteManager}
          onClose={() => setShowParticipantActions(false)}
        />
      ) : null}
    </View>
  );
};

const ParticipantProfileAction = ({ participant, onClose }: any) => {
  const { minimizeRoomSession } = useRoomSession();
  const destination = getRoomParticipantProfile(participant);
  if (!destination) return null;
  return (
    <TouchableOpacity
      style={styles.actionMute}
      accessibilityRole="button"
      accessibilityLabel="Profilini gör"
      onPress={() => {
        onClose?.();
        minimizeRoomSession();
        requestAnimationFrame(() => router.push(destination as any));
      }}
    >
      <View style={styles.actionIconWrap}>
        <Feather name="user" size={18} color={PRIMARY} />
      </View>
      <View style={styles.actionCopy}>
        <Text style={styles.actionTitle}>Profilini gör</Text>
        <Text style={styles.actionCaption}>Kullanıcının profilini ve gönderilerini aç</Text>
      </View>
      <Feather name="chevron-right" size={18} color={PRIMARY} />
    </TouchableOpacity>
  );
};

const ManagerActionsModal = ({
  participant,
  roomId,
  roomTitle,
  isManagerFavorited = false,
  onToggleFavorite,
  onClose,
}: any) => {
  const insets = useSafeAreaInsets();
  const { minimizeRoomSession } = useRoomSession();
  const [showRedListModal, setShowRedListModal] = useState(false);
  const [redListReason, setRedListReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const anonymousParticipant = isAnonymousRoomParticipant(participant, participant?.roomUser);
  const participantName = anonymousParticipant ? "Rumuz" : String(
    participant?.displayName ||
      participant?.name ||
      participant?.username ||
      "Masa Yöneticisi",
  ).trim();
  const participantAvatarUrl =
    participant?.avatarUrl ||
    participant?.profile_image ||
    participant?.avatar_url ||
    participant?.roomUser?.profile_image ||
    participant?.roomUser?.avatar_url ||
    null;
  const participantInitials = getAvatarInitials(participantName || "MY", "MY");
  const isManager = !!participant?.isManager;
  const managerUserId = String(
    participant?.roomUser?.id ||
      participant?.roomUser?.user_id ||
      participant?.identity ||
      participant?.id ||
      "",
  ).trim();
  const managerUsername = String(
    participant?.roomUser?.username ||
      participant?.username ||
      participant?.displayName ||
      "",
  ).trim();

  const submitRedListWarning = useCallback(async () => {
    const reason = String(redListReason || "").trim();
    if (!reason) {
      Alert.alert("Eksik Açıklama", "Lütfen açıklama alanını doldur.");
      return;
    }

    setSubmitting(true);
    const payload = {
      room_id: String(roomId || ""),
      room_title: String(roomTitle || ""),
      manager_user_id: managerUserId || null,
      manager_username: managerUsername || null,
      manager_name: participantName,
      description: reason,
      reason,
      type: "red_list_warning",
      category: "red_list_warning",
      source: "live_room_manager",
    };

    const attempts = [
      () => apiClient.post("/room-manager-warnings", payload),
      () => apiClient.post("/admin/red-list-warnings", payload),
      () => apiClient.post("/reports/red-list", payload),
      () =>
        managerUserId
          ? apiClient.post(`/users/${managerUserId}/report`, {
              reason: `[Kırmızı Liste Uyarısı] ${reason}`,
              report_type: "red_list_warning",
              room_id: String(roomId || ""),
              room_title: String(roomTitle || ""),
              extra: payload,
            })
          : Promise.reject(new Error("missing-manager-id")),
      () =>
        apiClient.post("/users/report", {
          user_id: managerUserId || null,
          reason: `[Kırmızı Liste Uyarısı] ${reason}`,
          report_type: "red_list_warning",
          room_id: String(roomId || ""),
          room_title: String(roomTitle || ""),
          extra: payload,
        }),
    ];

    try {
      let lastError: any = null;
      let sent = false;
      for (const attempt of attempts) {
        try {
          await attempt();
          sent = true;
          break;
        } catch (error: any) {
          lastError = error;
        }
      }

      if (!sent) {
        throw lastError || new Error("red-list-warning-failed");
      }

      setShowRedListModal(false);
      setRedListReason("");
      onClose?.();
      Alert.alert("Gönderildi", "Şikayetin admine iletildi ve en geç 24 saat içinde incelenecek.");
    } catch (error: any) {
      Alert.alert(
        "Gönderilemedi",
        error?.response?.data?.message ||
          error?.message ||
          "Uyarı şu anda gönderilemedi.",
      );
    } finally {
      setSubmitting(false);
    }
  }, [
    managerUserId,
    managerUsername,
    onClose,
    participantName,
    redListReason,
    roomId,
    roomTitle,
  ]);

  return (
    <>
      <Modal
        transparent
        animationType="slide"
        visible={!showRedListModal}
        onRequestClose={onClose}
      >
        <View style={styles.overlay}>
          <RoomSheetBackdrop onClose={onClose} />
          <View style={styles.participantcard} accessibilityViewIsModal>
            <RoomSheetHeader title="Profil işlemleri" onClose={onClose} />
            <View style={styles.participantheader}>
              <View style={styles.participantavatarShell}>
                <View style={[styles.participantavatar, anonymousParticipant && styles.participantGhostBackground]}>
                  {anonymousParticipant ? (
                    <Image source={SHADOW_GHOST_ICON} style={styles.participantGhostIcon} resizeMode="contain" accessible={false} />
                  ) : participantAvatarUrl ? (
                    <Image
                      source={{ uri: participantAvatarUrl }}
                      style={styles.participantAvatarImage}
                    />
                  ) : (
                    <Text style={styles.participantAvatarText}>
                      {participantInitials}
                    </Text>
                  )}
                </View>
                <View style={styles.participantStatusDot} />
              </View>
              <TurkishUppercaseText style={styles.participantEyebrow}>
                {isManager ? "Masa Yöneticisi" : "Katılımcı"}
              </TurkishUppercaseText>
              <Text style={styles.participantusername}>{participantName}</Text>
              <Text style={styles.participantSubtext}>
                {isManager
                  ? "Masa yöneticisi için işlemlerini buradan yönetebilirsin."
                  : "Bu katılımcıyı buradan bildirebilirsin."}
              </Text>
            </View>

            <ParticipantProfileAction participant={participant} onClose={onClose} />

            {isManager ? (
              <TouchableOpacity
                style={styles.actionMute}
                onPress={onToggleFavorite}
              >
                <View style={styles.actionIconWrap}>
                  <MaterialIcons
                    name={isManagerFavorited ? "bookmark" : "bookmark-border"}
                    size={18}
                    color={PRIMARY}
                  />
                </View>
                <View style={styles.actionCopy}>
                  <Text style={styles.actionTitle}>
                    {isManagerFavorited
                      ? "Favorilerden Çıkar"
                      : "Favorilere Ekle"}
                  </Text>
                  <Text style={styles.actionCaption}>
                    Bu masa yöneticisini daha sonra kolayca bul
                  </Text>
                </View>
                <Feather name="chevron-right" size={18} color={PRIMARY} />
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={[styles.actionKick, styles.redListAction]}
              onPress={() => {
                onClose?.();
                if (managerUserId) minimizeRoomSession();
                openReportPage("room", managerUserId, { roomId: String(roomId || ""), roomTitle: String(roomTitle || ""), name: participantName, username: managerUsername });
              }}
            >
              <View
                style={[
                  styles.actionIconWrap,
                  styles.actionIconWrapDanger,
                  styles.redListActionIconWrap,
                ]}
              >
                <MaterialIcons name="warning-amber" size={18} color="#B91C1C" />
              </View>
              <View style={styles.actionCopy}>
                <Text style={[styles.actionTitle, styles.redListActionTitle]}>
                  Bildir
                </Text>
                <Text style={styles.actionCaption}>
                  {isManager
                    ? "Admin incelemesi için masa yöneticisini bildir"
                    : "Uygunsuz davranışı admin incelemesine gönder"}
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color="#B91C1C" />
            </TouchableOpacity>

            <TouchableOpacity onPress={onClose} style={styles.cancel}>
              <Text style={styles.cancelText}>Vazgeç</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>


    </>
  );
};

const ParticipantAdminModal = ({
  participant,
  roomUsers = [],
  hasPersistentMicAccess = false,
  onKickLocal,
  onClose,
  room,
  roomId,
  roomTitle,
}: any) => {
  const insets = useSafeAreaInsets();
  const [showRedListModal, setShowRedListModal] = useState(false);
  const [redListReason, setRedListReason] = useState("");
  const [submittingRedList, setSubmittingRedList] = useState(false);
  const [showCrisisModal, setShowCrisisModal] = useState(false);
  const [crisisNote, setCrisisNote] = useState("");
  const [crisisMessage, setCrisisMessage] = useState(CRISIS_DEFAULT_MESSAGE);
  const [submittingCrisis, setSubmittingCrisis] = useState(false);
  const anonymousParticipant = isAnonymousRoomParticipant(participant, participant?.roomUser);
  const participantName = anonymousParticipant ? "Rumuz" : String(
    participant?.displayName ||
      participant?.name ||
      participant?.identity ||
      "Katılımcı",
  );
  const participantInitials = participantName.slice(0, 2).toLocaleUpperCase("tr-TR");
  const participantAvatarUrl =
    participant?.avatarUrl ||
    participant?.profile_image ||
    participant?.avatar_url ||
    (() => {
      try {
        const meta = JSON.parse(participant?.metadata || "{}");
        return meta?.profile_image || meta?.avatar_url || null;
      } catch {
        return null;
      }
    })();
  const matchedRoomUser = roomUsers.find((user: any) => {
    const userId = String(user?.id || user?.user_id || "").trim();
    const username = String(user?.username || "")
      .trim()
      .toLowerCase();
    const fullName = String(user?.name || user?.full_name || "")
      .trim()
      .toLowerCase();
    const participantIdentity = String(
      participant?.identity || participant?.id || participant?.user_id || "",
    ).trim();
    const participantUsername = String(
      participant?.username ||
        participant?.displayName ||
        participant?.name ||
        "",
    )
      .trim()
      .toLowerCase();

    return (
      (participantIdentity && userId === participantIdentity) ||
      (participantUsername &&
        (username === participantUsername || fullName === participantUsername))
    );
  });
  const targetIdentity = String(
    [
      participant?.user_id,
      participant?.id,
      participant?.identity,
      matchedRoomUser?.id,
      matchedRoomUser?.user_id,
    ].find((value) => /^\d+$/.test(String(value ?? "").trim())) ??
      participant?.identity ??
      "",
  ).trim();
  const targetUsername = String(
    participant?.username ||
      matchedRoomUser?.username ||
      participant?.name ||
      participant?.displayName ||
      participant?.identity ||
      "",
  ).trim();

  const submitRedListWarning = async () => {
    const reason = String(redListReason || "").trim();
    if (!reason) {
      Alert.alert("Eksik Açıklama", "Lütfen açıklama alanını doldur.");
      return;
    }

    setSubmittingRedList(true);
    const payload = {
      room_id: String(roomId || ""),
      room_title: String(roomTitle || ""),
      manager_user_id: targetIdentity || null,
      manager_username: targetUsername || null,
      manager_name: participantName,
      description: reason,
      reason,
      type: "red_list_warning",
      category: "red_list_warning",
      source: "live_room_participant",
    };

    try {
      await apiClient.post("/room-manager-warnings", payload);
      setShowRedListModal(false);
      setRedListReason("");
      onClose?.();
      Alert.alert("Gönderildi", "Kırmızı liste bildirimi admine iletildi.");
    } catch (error: any) {
      Alert.alert(
        "Gönderilemedi",
        error?.response?.data?.message ||
          error?.message ||
          "Bildirim şu anda gönderilemedi.",
      );
    } finally {
      setSubmittingRedList(false);
    }
  };

  const crisisSendingRef = useRef(false);
  const submitCrisisAlert = async () => {
    if (crisisSendingRef.current) return;
    if (!/^\d+$/.test(targetIdentity)) {
      Alert.alert("Hata", "Kullanıcı kimliği çözülemedi.");
      return;
    }
    crisisSendingRef.current = true;
    setSubmittingCrisis(true);
    try {
      await apiClient.post(`/rooms/${roomId}/crisis-alert`, {
        user_id: Number(targetIdentity),
        note: crisisNote.trim() || null,
      });
      setShowCrisisModal(false);
      setCrisisNote("");
      onClose?.();
      Alert.alert(
        "Acil destek bildirildi",
        "Kriz sorumlularına haber verildi ve kullanıcıya özel destek mesajı gönderildi. Odadaki kimseye bildirim gitmedi.",
      );
    } catch (error: any) {
      Alert.alert(
        "Gönderilemedi",
        error?.response?.data?.message ||
          "Acil destek bildirimi şu anda gönderilemedi. Tekrar dene; durum acilse 112'yi ara.",
      );
    } finally {
      crisisSendingRef.current = false;
      setSubmittingCrisis(false);
    }
  };

  const muteUser = async () => {
    if (!targetIdentity) {
      Alert.alert("Hata", "Kullanıcı kimliği çözülemedi.");
      return;
    }
    await apiClient.post(`/rooms/${roomId}/mute`, {
      identity: targetIdentity,
    });

    onClose();
  };

  const revokePersistentMic = async () => {
    const payload = {
      username: targetUsername || participantName,
      userId: targetIdentity || null,
      identity: targetIdentity || null,
      roomId,
      persistent: false,
      revokePersistent: true,
    };

    try {
      const client = getAblyClient();
      const channel = client.channels.get(`room:mic:${roomId}`);
      safeAblyPublish(channel, "mic_request.approved", payload);
    } catch {}
    onClose();
  };

  const confirmKickUser = () => {
    if (!targetIdentity) {
      Alert.alert("Hata", "Kullanıcı kimliği çözülemedi.");
      return;
    }
    Alert.alert(
      "Odadan çıkarılsın mı?",
      "Bu kullanıcı odadan çıkarılacak. Emin misin?",
      [
        { text: "Vazgeç", style: "cancel" },
        { text: "Odadan Çıkar", style: "destructive", onPress: () => { kickUser(); } },
      ]
    );
  };

  const kickUser = async () => {
    if (!targetIdentity) {
      Alert.alert("Hata", "Kullanıcı kimliği çözülemedi.");
      return;
    }
    try {
      await apiClient.post(`/rooms/${roomId}/kick`, {
        identity: targetIdentity,
      });
      onKickLocal?.({
        identity: targetIdentity,
        username: targetUsername,
      });
      try {
        const client = getAblyClient();
        const channel = client.channels.get(`room:join:${roomId}`);
        safeAblyPublish(channel, "user_kicked", {
          roomId,
          username: targetUsername,
          identity: targetIdentity,
        });
      } catch {}
      onClose();
    } catch (e) {
      console.log("Kick error", e);
    }
  };

  return (
    <>
      <Modal
        transparent
        animationType="slide"
        visible={!showRedListModal && !showCrisisModal}
        onRequestClose={onClose}
      >
        <View style={styles.overlay}>
          <RoomSheetBackdrop onClose={onClose} />
          <View style={styles.participantcard} accessibilityViewIsModal>
            <RoomSheetHeader title="Katılımcı işlemleri" onClose={onClose} />
            <ScrollView showsVerticalScrollIndicator={false} bounces={false} style={{ flexShrink: 1 }}>
            <View style={styles.participantheader}>
              <View style={styles.participantavatarShell}>
                <View style={[styles.participantavatar, anonymousParticipant && styles.participantGhostBackground]}>
                  {anonymousParticipant ? (
                    <Image source={SHADOW_GHOST_ICON} style={styles.participantGhostIcon} resizeMode="contain" accessible={false} />
                  ) : participantAvatarUrl ? (
                    <Image
                      source={{ uri: participantAvatarUrl }}
                      style={styles.participantAvatarImage}
                    />
                  ) : (
                    <Text style={styles.participantAvatarText}>
                      {participantInitials}
                    </Text>
                  )}
                </View>
                <View style={styles.participantStatusDot} />
              </View>
              <TurkishUppercaseText style={styles.participantEyebrow}>Katılımcı İşlemleri</TurkishUppercaseText>
              <Text style={styles.participantusername}>{participantName}</Text>
              <Text style={styles.participantSubtext}>
                Bu kullanıcı için moderasyon işlemlerini buradan yönetebilirsin.
              </Text>
            </View>

            <ParticipantProfileAction participant={{ ...participant, roomUser: participant?.roomUser || matchedRoomUser }} onClose={onClose} />

            <TouchableOpacity
              style={[styles.actionKick, styles.redListAction]}
              accessibilityRole="button"
              accessibilityLabel="Acil destek"
              onPress={() => setShowCrisisModal(true)}
            >
              <View style={[styles.actionIconWrap, styles.actionIconWrapDanger, styles.redListActionIconWrap]}>
                <Ionicons name="heart-circle-outline" size={20} color="#B91C1C" />
              </View>
              <View style={styles.actionCopy}>
                <Text style={[styles.actionTitle, styles.redListActionTitle]}>Acil destek</Text>
                <Text style={styles.actionCaption}>
                  Kriz sorumlularına haber ver, kullanıcıya özel destek mesajı gönder
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color="#B91C1C" />
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionMute} onPress={muteUser}>
              <View style={styles.actionIconWrap}>
                <Feather name="mic-off" size={18} color="#B45309" />
              </View>
              <View style={styles.actionCopy}>
                <Text style={styles.actionTitle}>Mikrofonu Sustur</Text>
                <Text style={styles.actionCaption}>
                  Konuşmasını hemen durdurur
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color="#B45309" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionKick, styles.redListAction]}
              onPress={() => setShowRedListModal(true)}
            >
              <View
                style={[
                  styles.actionIconWrap,
                  styles.actionIconWrapDanger,
                  styles.redListActionIconWrap,
                ]}
              >
                <MaterialIcons name="warning-amber" size={18} color="#B91C1C" />
              </View>
              <View style={styles.actionCopy}>
                <Text style={[styles.actionTitle, styles.redListActionTitle]}>
                  Kırmızı Listeye Ekle
                </Text>
                <Text style={styles.actionCaption}>
                  Açıklama ile admine incelemeye gönder
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color="#B91C1C" />
            </TouchableOpacity>

            {hasPersistentMicAccess ? (
              <TouchableOpacity
                style={styles.actionMute}
                onPress={revokePersistentMic}
              >
                <View style={styles.actionIconWrap}>
                  <Feather name="unlock" size={18} color="#7C2D12" />
                </View>
                <View style={styles.actionCopy}>
                  <Text style={styles.actionTitle}>
                    Mikrofonu Özgürlükten Çıkar
                  </Text>
                  <Text style={styles.actionCaption}>
                    Tekrar açmak için yeniden izin ister
                  </Text>
                </View>
                <Feather name="chevron-right" size={18} color="#7C2D12" />
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity style={styles.actionKick} onPress={confirmKickUser}>
              <View
                style={[styles.actionIconWrap, styles.actionIconWrapDanger]}
              >
                <Feather name="log-out" size={18} color="#B91C1C" />
              </View>
              <View style={styles.actionCopy}>
                <Text style={styles.actionTitle}>Odadan Çıkar</Text>
                <Text style={styles.actionCaption}>
                  Kullanıcıyı odadan hemen atar
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color="#B91C1C" />
            </TouchableOpacity>
            </ScrollView>

            <TouchableOpacity onPress={onClose} style={styles.cancel}>
              <Text style={styles.cancelText}>Vazgeç</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        transparent
        animationType="slide"
        visible={showRedListModal}
        onRequestClose={() => { if (!submittingRedList) setShowRedListModal(false); }}
      >
        <KeyboardAvoidingView
          style={styles.reportKeyboardWrap}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
        >
          <View style={styles.reportOverlay}>
            <RoomSheetBackdrop onClose={() => setShowRedListModal(false)} disabled={submittingRedList} />
            <View
              style={[
                styles.reportCard,
                { paddingBottom: Math.max(insets.bottom, 18) + 4 },
              ]}
            >
              <RoomSheetHeader
                title="Kırmızı listeye ekle"
                onClose={() => setShowRedListModal(false)}
                disabled={submittingRedList}
              />
              <Text style={styles.reportText}>
                Bu kullanıcı için açıklama yaz. Bildirim admin panelindeki
                kırmızı listelere düşecek.
              </Text>
              <TextInput
                value={redListReason}
                onChangeText={setRedListReason}
                style={formFieldStyle(styles.reportInput, true)}
                placeholder="Neden kırmızı listeye alınmalı?"
                placeholderTextColor="#94A3B8"
                multiline
                editable={!submittingRedList}
              />
              <View style={styles.reportActions}>
                <TouchableOpacity
                  style={styles.reportCancel}
                  disabled={submittingRedList}
                  onPress={() => setShowRedListModal(false)}
                >
                  <Text style={styles.reportCancelText}>Vazgeç</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.reportSend, styles.redListSubmitBtn]}
                  disabled={submittingRedList}
                  onPress={submitRedListWarning}
                >
                  <Text style={styles.reportSendText}>
                    {submittingRedList ? "Gönderiliyor..." : "Gönder"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        transparent
        animationType="slide"
        visible={showCrisisModal}
        onRequestClose={() => { if (!submittingCrisis) setShowCrisisModal(false); }}
      >
        <KeyboardAvoidingView
          style={styles.reportKeyboardWrap}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
        >
          <View style={styles.reportOverlay}>
            <RoomSheetBackdrop onClose={() => setShowCrisisModal(false)} disabled={submittingCrisis} />
            <View style={[styles.reportCard, { paddingBottom: Math.max(insets.bottom, 18) + 4 }]}>
              <RoomSheetHeader
                title={`Acil destek · ${participantName}`}
                onClose={() => setShowCrisisModal(false)}
                disabled={submittingCrisis}
              />
              <Text style={styles.reportText}>
                Kriz sorumlularına haber gider ve bu kullanıcıya özel, sabit bir destek mesajı iletilir; odadaki kimseye bildirim gitmez. Durum acilse 112 aranmalıdır.
              </Text>
              <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
              <Text style={styles.crisisLabel}>Kriz sorumlularına notun</Text>
              <TextInput
                value={crisisNote}
                onChangeText={setCrisisNote}
                style={formFieldStyle(styles.reportInput, true)}
                placeholder="İsteğe bağlı: Ne yazdı, ne gördün?"
                placeholderTextColor="#94A3B8"
                multiline
                maxLength={1000}
                editable={!submittingCrisis}
                accessibilityLabel="Kriz sorumlularına not, isteğe bağlı"
              />
              </ScrollView>
              <View style={styles.reportActions}>
                <TouchableOpacity
                  style={styles.reportCancel}
                  disabled={submittingCrisis}
                  onPress={() => setShowCrisisModal(false)}
                >
                  <Text style={styles.reportCancelText}>Vazgeç</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.reportSend, styles.redListSubmitBtn]}
                  disabled={submittingCrisis}
                  onPress={submitCrisisAlert}
                >
                  <Text style={styles.reportSendText}>
                    {submittingCrisis ? "Gönderiliyor..." : "Haber ver ve gönder"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
};

const MicRequestsAdminModal = ({
  requests,
  roomUsers = [],
  loadingKey = null,
  loadingMode = null,
  onClose,
  onApprove,
  onApprovePermanent,
  onReject,
}: any) => {
  const uniqueRequests = requests.filter((request, index, arr) => {
    const key = getMicRequestIdentityKey(request) || `${index}`;
    return (
      arr.findIndex((entry) => getMicRequestIdentityKey(entry) === key) ===
      index
    );
  });

  const close = () => {
    if (!loadingKey) onClose();
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <View style={styles.modalOverlay}>
        <RoomSheetBackdrop onClose={close} disabled={Boolean(loadingKey)} />
        <View style={styles.modalCard} accessibilityViewIsModal>
          <RoomSheetHeader
            title="Mikrofon istekleri"
            subtitle={uniqueRequests.length ? `${uniqueRequests.length} bekleyen istek` : undefined}
            onClose={close}
            disabled={Boolean(loadingKey)}
          />

          {/* CONTENT */}
          {uniqueRequests.length === 0 ? (
            <View style={styles.emptyState}>
              <Feather name="mic-off" size={36} color="#aaa" />
              <Text style={styles.emptyText}>Bekleyen mikrofon isteği yok</Text>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              {uniqueRequests.map((req, i) => {
                const requestKey = getMicRequestIdentityKey(req) || String(i);
                const displayName = getMicRequestDisplayName(req);
                const isLoading = loadingKey === requestKey;
                return (
                  <View key={requestKey} style={styles.requestCard}>
                    {/* USER */}
                    <View style={styles.userRow}>
                      <RequestAvatar
                        request={{
                          ...req,
                          profile_image: getMicRequestAvatar(req, roomUsers),
                        }}
                        label={displayName}
                      />

                      <View style={{ flex: 1 }}>
                        <Text style={styles.username}>{displayName}</Text>
                        <Text style={styles.subText}>
                          Mikrofon erişimi talep ediyor
                        </Text>
                      </View>
                    </View>

                    {isLoading ? (
                      <View style={styles.requestLoadingRow}>
                        <ActivityIndicator size="small" color="#A34A38" />
                        <Text style={styles.requestLoadingText}>
                          {loadingMode === "reject"
                            ? "İstek güncelleniyor"
                            : "Mikrofon açılıyor"}
                        </Text>
                      </View>
                    ) : null}

                    {/* ACTIONS */}
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        onPress={() => onApprove(req)}
                        style={[
                          styles.approveBtn,
                          isLoading ? styles.requestBtnDisabled : null,
                        ]}
                        disabled={isLoading}
                      >
                        <Feather name="check" size={18} color="#fff" />
                        <Text style={styles.btnText}>Onayla</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => onReject(req)}
                        style={[
                          styles.rejectBtn,
                          isLoading ? styles.requestBtnDisabled : null,
                        ]}
                        disabled={isLoading}
                      >
                        <Feather name="x" size={18} color="#fff" />
                        <Text style={styles.btnText}>Reddet</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => onApprovePermanent(req)}
                        style={[
                          styles.approveForeverBtnInline,
                          isLoading ? styles.requestBtnDisabled : null,
                        ]}
                        disabled={isLoading}
                      >
                        <Feather name="unlock" size={16} color="#2F613F" />
                        <Text style={styles.approveForeverInlineText}>
                          Özgür
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const JoinRequestsAdminModal = ({
  requests,
  loadingKey = null,
  loadingMode = null,
  onClose,
  onApprove,
  onReject,
}: any) => {
  const uniqueRequests = requests.filter(
    (value: any, index: number, list: any[]) =>
      list.findIndex(
        (entry: any) =>
          String(entry?.id || entry?.request_id) ===
          String(value?.id || value?.request_id),
      ) === index,
  );

  const close = () => {
    if (!loadingKey) onClose();
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <View style={styles.modalOverlay}>
        <RoomSheetBackdrop onClose={close} disabled={Boolean(loadingKey)} />
        <View style={styles.modalCard} accessibilityViewIsModal>
          <RoomSheetHeader
            title="Katılım istekleri"
            subtitle={uniqueRequests.length ? `${uniqueRequests.length} bekleyen istek` : undefined}
            onClose={close}
            disabled={Boolean(loadingKey)}
          />

          {uniqueRequests.length === 0 ? (
            <View style={styles.emptyState}>
              <Feather name="users" size={36} color="#aaa" />
              <Text style={styles.emptyText}>Bekleyen katılım isteği yok</Text>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              {uniqueRequests.map((req: any, index: number) => {
                const isAnonymousRequest = isAnonymousRoomRequest(req);
                const displayName = isAnonymousRequest
                  ? "Rumuz"
                  : req?.username ||
                    req?.name ||
                    req?.requester_name ||
                    req?.user?.name ||
                    "Kullanıcı";
                const detail = isAnonymousRequest
                  ? "Rumuz ile katılmak istiyor"
                  : "Odaya katılmak istiyor";
                const requestKey = String(req?.id || req?.request_id || "");
                const isLoading = loadingKey === requestKey;
                return (
                  <View
                    key={`${req?.id || req?.request_id || index}`}
                    style={styles.requestCard}
                  >
                    <View style={styles.userRow}>
                      <RequestAvatar request={req} label={displayName} compactAnonymous />

                      <View style={{ flex: 1 }}>
                        <Text style={styles.username}>{displayName}</Text>
                        <Text style={styles.subText}>{detail}</Text>
                      </View>
                    </View>

                    {isLoading ? (
                      <View style={styles.requestLoadingRow}>
                        <ActivityIndicator size="small" color="#A34A38" />
                        <Text style={styles.requestLoadingText}>
                          {loadingMode === "reject"
                            ? "İstek reddediliyor"
                            : "Kişi katılıyor"}
                        </Text>
                      </View>
                    ) : null}

                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        onPress={() => onApprove(req)}
                        style={[
                          styles.approveBtn,
                          isLoading ? styles.requestBtnDisabled : null,
                        ]}
                        disabled={isLoading}
                      >
                        <Feather name="check" size={18} color="#fff" />
                        <Text style={styles.btnText}>Kabul Et</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => onReject(req)}
                        style={[
                          styles.rejectBtn,
                          isLoading ? styles.requestBtnDisabled : null,
                        ]}
                        disabled={isLoading}
                      >
                        <Feather name="x" size={18} color="#fff" />
                        <Text style={styles.btnText}>Reddet</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const isAnonymousRoomRequest = (request: any) =>
  [request?.is_anonymous, request?.isAnonim, request?.is_anonim]
    .some(flag => [true, 1, "1"].includes(flag));

const RequestAvatar = ({ request, label, compactAnonymous = false }: any) => {
  const isAnonymousRequest = isAnonymousRoomRequest(request);
  const compact = isAnonymousRequest && compactAnonymous;
  const requestUsername = String(
    request?.username ||
      request?.name ||
      request?.requester_name ||
      request?.user?.username ||
      request?.user?.name ||
      request?.requester?.username ||
      request?.requester?.name ||
      "",
  ).trim();
  const matchedRoomUser = normalizeList(
    request?.room_users || request?.participants || [],
  ).find(
    (user: any) =>
      String(user?.username || user?.name || user?.full_name || "").trim() ===
      requestUsername,
  );
  const imageUrl = toAbsoluteMedia(
    request?.profile_image ||
      request?.avatar_url ||
      request?.profileImage ||
      request?.user?.profile_image ||
      request?.user?.avatar_url ||
      request?.user?.profileImage ||
      request?.requester?.profile_image ||
      request?.requester?.avatar_url ||
      request?.requester?.profileImage ||
      matchedRoomUser?.profile_image ||
      matchedRoomUser?.avatar_url ||
      null,
  );

  return (
    <View style={[styles.avatarMic, compact && styles.requestGhostAvatar]}>
      {isAnonymousRequest ? (
        <Image
          source={SHADOW_GHOST_ICON}
          style={compact ? styles.requestGhostImage : styles.avatarMicImage}
          resizeMode="contain"
        />
      ) : imageUrl ? (
        <Image source={{ uri: imageUrl }} style={styles.avatarMicImage} />
      ) : (
        <Text style={styles.avatarText}>
          {String(label || "?")
            .substring(0, 2)
            .toLocaleUpperCase("tr-TR")}
        </Text>
      )}
    </View>
  );
};

const getJoinRequestName = (request: any) =>
  String(
    request?.name ||
      request?.full_name ||
      request?.requester_name ||
      request?.user?.name ||
      request?.requester?.name ||
      request?.username ||
      request?.user?.username ||
      request?.requester?.username ||
      "",
  ).trim();

const getJoinRequestAvatar = (request: any) =>
  toAbsoluteMedia(
    request?.profile_image ||
      request?.avatar_url ||
      request?.profileImage ||
      request?.user?.profile_image ||
      request?.user?.avatar_url ||
      request?.user?.profileImage ||
      request?.requester?.profile_image ||
      request?.requester?.avatar_url ||
      request?.requester?.profileImage ||
      null,
  ) || "";

const getMicRequestAvatar = (request: any, roomUsers: any[] = []) => {
  const requestUsername = String(
    request?.username ||
      request?.name ||
      request?.user ||
      request?.requester_name ||
      request?.user?.username ||
      request?.user?.name ||
      request?.requester?.username ||
      request?.requester?.name ||
      "",
  ).trim();

  const matchedRoomUser = roomUsers.find((user: any) => {
    const username = String(user?.username || "").trim();
    const name = String(user?.name || user?.full_name || "").trim();
    return username === requestUsername || name === requestUsername;
  });

  return (
    toAbsoluteMedia(
      request?.profile_image ||
        request?.avatar_url ||
        request?.profileImage ||
        request?.user?.profile_image ||
        request?.user?.avatar_url ||
        request?.user?.profileImage ||
        request?.requester?.profile_image ||
        request?.requester?.avatar_url ||
        request?.requester?.profileImage ||
        matchedRoomUser?.profile_image ||
        matchedRoomUser?.avatar_url ||
        null,
    ) || ""
  );
};

const getMicRequestIdentityKey = (request: any) =>
  String(
    request?.request_key ||
      request?.userId ||
      request?.user_id ||
      request?.identity ||
      request?.id ||
      request?.username ||
      request?.requester_name ||
      request?.name ||
      request?.user?.username ||
      request?.user?.name ||
      request?.requester?.username ||
      request?.requester?.name ||
      "",
  )
    .trim()
    .toLowerCase();

const getParticipantIdentityKey = (participant: any) =>
  String(
    participant?.request_key ||
      participant?.userId ||
      participant?.user_id ||
      participant?.id ||
      participant?.identity ||
      participant?.username ||
      participant?.displayName ||
      participant?.name ||
      participant?.full_name ||
      participant?.user?.id ||
      participant?.user?.user_id ||
      participant?.user?.username ||
      participant?.user?.name ||
      participant?.user?.full_name ||
      "",
  )
    .trim()
    .toLowerCase();

const getMicRequestDisplayName = (request: any) =>
  String(
    request?.username ||
      request?.requester_name ||
      request?.name ||
      request?.user?.username ||
      request?.user?.name ||
      request?.requester?.username ||
      request?.requester?.name ||
      "Katılımcı",
  ).trim();

const pruneMicRequests = (requests: any[] = [], payload: any = {}) => {
  const entries = Array.isArray(requests) ? requests : [];
  if (payload.request_key) {
    const requestKey = getMicRequestIdentityKey(payload);
    return entries.filter(entry => getMicRequestIdentityKey(entry) !== requestKey);
  }
  const targetKey = String(getMicRequestIdentityKey(payload) || "")
    .trim()
    .toLowerCase();
  const targetUsername = String(
    payload?.username ||
      payload?.user ||
      payload?.name ||
      payload?.requester_name ||
      "",
  )
    .trim()
    .toLowerCase();
  const targetIdentity = String(
    payload?.identity ||
      payload?.userId ||
      payload?.user_id ||
      payload?.id ||
      "",
  )
    .trim()
    .toLowerCase();

  return entries.filter((entry: any) => {
    const entryKey = String(getMicRequestIdentityKey(entry) || "")
      .trim()
      .toLowerCase();
    const entryUsername = String(
      entry?.username || entry?.user || entry?.name || "",
    )
      .trim()
      .toLowerCase();
    const entryIdentity = String(
      entry?.identity || entry?.userId || entry?.user_id || entry?.id || "",
    )
      .trim()
      .toLowerCase();

    if (targetKey && entryKey === targetKey) return false;
    if (
      targetIdentity &&
      (entryIdentity === targetIdentity || entryKey === targetIdentity)
    )
      return false;
    if (
      targetUsername &&
      (entryUsername === targetUsername || entryKey === targetUsername)
    )
      return false;
    return true;
  });
};

const getUserProfileImage = (user: any) =>
  toAbsoluteMedia(
    user?.profile_image ||
      user?.avatar_url ||
      user?.avatarUrl ||
      user?.avatar ||
      user?.profileImage ||
      user?.profilePhoto ||
      user?.profile_photo ||
      user?.profile_photo_url ||
      user?.photo ||
      user?.photo_url ||
      user?.image ||
      user?.image_url ||
      user?.cover_profile ||
      user?.user?.profile_image ||
      user?.user?.avatar_url ||
      user?.user?.avatarUrl ||
      user?.user?.avatar ||
      user?.user?.profileImage ||
      user?.user?.profilePhoto ||
      user?.user?.profile_photo ||
      user?.user?.profile_photo_url ||
      user?.user?.photo ||
      user?.user?.photo_url ||
      user?.user?.image ||
      user?.user?.image_url ||
      user?.owner?.profile_image ||
      user?.owner?.avatar_url ||
      user?.owner?.avatarUrl ||
      user?.owner?.avatar ||
      user?.owner?.profileImage ||
      user?.owner?.profilePhoto ||
      user?.owner?.profile_photo ||
      user?.owner?.profile_photo_url ||
      user?.owner?.photo ||
      user?.owner?.photo_url ||
      user?.owner?.image ||
      user?.owner?.image_url ||
      null,
  ) || "";

const getManagerProfileImage = (...sources: any[]) => {
  for (const source of sources) {
    const url =
      getUserProfileImage(source) ||
      toAbsoluteMedia(
        source?.moderator_profile_image ||
          source?.moderator_avatar ||
          source?.moderator_avatar_url ||
          source?.host_profile_image ||
          source?.host_avatar ||
          source?.host_avatar_url ||
          source?.creator_profile_image ||
          source?.creator_avatar ||
          source?.creator_avatar_url ||
          source?.profile_image ||
          source?.avatar_url ||
          source?.avatar ||
          source?.profileImage ||
          source?.profilePhoto ||
          null,
      ) ||
      "";
    if (url) return url;
  }

  return "";
};

const mergePresenceParticipantsIntoUsers = (
  prevUsers: any[] = [],
  participants: any[] = [],
) => {
  const baseUsers = Array.isArray(prevUsers) ? [...prevUsers] : [];
  const byId = new Map(
    baseUsers.map((user: any) => [
      String(user?.id || user?.user_id || ""),
      normalizeRoomUserEntry(user),
    ]),
  );

  (Array.isArray(participants) ? participants : []).forEach(
    (participant: any, index: number) => {
      const idKey = String(
        participant?.id || participant?.user_id || "",
      ).trim();
      if (!idKey) return;
      const existing = byId.get(idKey) || {};
      byId.set(
        idKey,
        normalizeRoomUserEntry({
          ...existing,
          ...participant,
          id: existing?.id || participant?.id || participant?.user_id || idKey,
          user_id:
            existing?.user_id ||
            participant?.user_id ||
            participant?.id ||
            idKey,
          username:
            existing?.username || participant?.username || `user-${idKey}`,
          name:
            existing?.name ||
            existing?.full_name ||
            participant?.name ||
            participant?.full_name ||
            "Katılımcı",
          full_name:
            existing?.full_name ||
            existing?.name ||
            participant?.full_name ||
            participant?.name ||
            "Katılımcı",
          profile_image:
            getUserProfileImage(participant) || existing?.profile_image || "",
          avatar_url:
            getUserProfileImage(participant) || existing?.avatar_url || "",
          sort_index: index,
        }),
      );
    },
  );

  return Array.from(byId.values());
};

// ============================================================
// ------------------------ PARTICIPANT CARD -------------------
// ============================================================
const TrackCard = ({
  item,
  isAdmin,
  onPress,
  displayName,
  avatarUrl,
  premiumUser,
  displayUser,
  displayParticipant,
  anonymousAvatar = false,
  insetAnonymousAvatar = false,
  large = false,
  highlightSelf = false,
  handRaised = false,
}: any) => {
  const [failedAvatar, setFailedAvatar] = useState("");
  const pulse = useRef(new Animated.Value(0)).current;
  const trackParticipant = isTrackReference(item) ? item.participant : null;
  const avatarParticipant = displayParticipant || trackParticipant;
  const isAnonymousParticipant = anonymousAvatar ||
    isAnonymousRoomParticipant(avatarParticipant, displayUser || (trackParticipant ? null : item));
  const fallbackIdentity =
    String(
      item?.username || item?.identity || item?.id || displayName || "",
    ).trim() || "user";
  const { micEnabled, speaking: talking } = useParticipantVoice(trackParticipant);
  const showHandRaised = !large && !micEnabled && !isAdmin && handRaised;
  const participantLabel = isAnonymousParticipant && !highlightSelf
    ? "Rumuz"
    : displayName || avatarParticipant?.name || avatarParticipant?.identity || fallbackIdentity;

  useEffect(() => {
    pulse.setValue(0);
    if (!talking) return;

    const breathe = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 740, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 740, useNativeDriver: true }),
      ]),
      { resetBeforeIteration: false }
    );
    breathe.start();
    return () => breathe.stop();
  }, [pulse, talking]);

  return (
    <View
      style={[
        styles.card,
        large ? styles.cardLarge : null,
        highlightSelf ? styles.cardSelf : null,
      ]}
    >
      <View
        style={[
          styles.avatarWrapCard,
          large ? styles.avatarWrapCardLarge : null,
        ]}
      >
        {talking && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.avatarPulseRing,
              large && styles.avatarPulseRingLarge,
              {
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.25] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.065] }) }],
              },
            ]}
          />
        )}
        <View style={styles.avatarTalkingWrap}>
          <TouchableOpacity
            accessibilityLabel={talking ? `${participantLabel}, konuşuyor` : participantLabel}
            onPress={() => {
              onPress?.(trackParticipant || item);
            }}
            style={[
              styles.avatar,
              large ? styles.avatarLarge : null,
              styles.avatarIdle,
              highlightSelf ? styles.avatarSelf : null,
              isAnonymousParticipant && styles.participantGhostBackground,
              talking ? styles.avatarTalking : null,
            ]}
          >
            {isAnonymousParticipant ? (
              <Image
                source={SHADOW_GHOST_ICON}
                style={insetAnonymousAvatar ? styles.participantGhostIconInset : styles.participantGhostIcon}
                resizeMode="contain"
                accessible={false}
              />
            ) : (() => {
              let meta = {};
              try {
                meta = typeof avatarParticipant?.metadata === "string"
                  ? JSON.parse(avatarParticipant.metadata)
                  : avatarParticipant?.metadata || {};
              } catch (e) {
                meta = {};
              }
              const imageUrl = toAbsoluteMedia(
                avatarUrl ||
                  item?.profile_image ||
                  item?.avatar_url ||
                  item?.profileImage ||
                  item?.avatar ||
                  item?.roomUser?.profile_image ||
                  item?.roomUser?.avatar_url ||
                  meta.profile_image ||
                  meta.avatar_url ||
                  meta.profileImage,
              );
              if (imageUrl && imageUrl !== failedAvatar) {
                return (
                  <Image
                    source={{ uri: imageUrl }}
                    onError={() => setFailedAvatar(imageUrl)}
                    style={{ width: "100%", height: "100%", borderRadius: 999 }}
                  />
                );
              }
              return (
                <Text style={styles.initials}>
                  {getAvatarInitials(displayName || fallbackIdentity)}
                </Text>
              );
            })()}
          </TouchableOpacity>
        </View>
        {talking && !large && (
          <View style={styles.speakingBadge} accessible={false} importantForAccessibility="no-hide-descendants">
            <Text style={styles.speakingBadgeText}>Konuşuyor</Text>
          </View>
        )}
        {showHandRaised ? (
          <View style={styles.handRaisedBadge}>
            <MaterialIcons
              name="front-hand"
              size={large ? 14 : 11}
              color="#fff"
            />
          </View>
        ) : null}
      </View>

      {!large ? (
        <View style={[styles.participantNameRow, styles.audienceNameRow]}>
          <Text numberOfLines={2} style={[styles.name, styles.participantNameLabel, highlightSelf && styles.nameSelf]}>
            {formatRoomParticipantName(
              participantLabel,
              avatarParticipant,
              displayUser,
            )}
          </Text>
          <PremiumBadge user={isAnonymousParticipant ? null : premiumUser} size={11} />
        </View>
      ) : null}
    </View>
  );
};

// ============================================================
// ------------------------ BOTTOM BAR -------------------------
// ============================================================
function RecentRoomChatMessage({ message }: { message: any }) {
  const entrance = useRef(new Animated.Value(0)).current;
  const sender = String(message.sender || "").trim();
  const anonymousFlags = [true, 1, "1"];
  const anonymous = sender === "Rumuz" || anonymousFlags.includes(message.is_anonim) || anonymousFlags.includes(message.is_anonymous);
  const name = anonymous ? "Rumuz" : sender || "Katılımcı";

  useEffect(() => {
    const animation = Animated.timing(entrance, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [entrance]);

  return (
    <Animated.View style={[
      styles.recentChatRow,
      {
        opacity: entrance,
        transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [5, 0] }) }],
      },
    ]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {anonymous ? (
          <Image source={SHADOW_GHOST_ICON} style={styles.recentChatAvatar} />
        ) : (
          <AvatarWithFallback
            uri={getUserProfileImage(message)}
            label={name}
            style={styles.recentChatAvatar}
          />
        )}
      </View>
      <View style={styles.recentChatCopy}>
        <Text numberOfLines={1} style={styles.recentChatSender}>{name}</Text>
        <Text numberOfLines={1} style={styles.recentChatLine}>{String(message.message).trim()}</Text>
      </View>
    </Animated.View>
  );
}

const BottomBar = ({
  newMessageCounter,
  localParticipant,
  onChat,
  recentChatMessages,
  onOpenPoll,
  onOpenDonate,
  isNewMessage,
  onLeaveRoom,
  onOpenQuestion,
  unseenQuestionCount,
  item,
  currentRoom,
  setMuted,
  setAllowMic,
  muted,
  allowMic,
  persistentMicAccess,
  isAdmin,
  micRequestsCount,
  joinRequestsCount,
  micRequestPending,
  micRequestRejected,
  micRequestWithdrawing,
  onMicRequestSent,
  onWithdrawMicRequest,
  setMicRequestRejected,
  onOpenMicRequests,
  onOpenJoinRequests,
  onOpenSurveyBuilder,
  hasActiveSurvey,
  onOpenInviteSearch,
  onOpenDonationHistory,
  onOpenExperts,
  unseenDonationCount = 0,
}: any) => {
  const [micRequestVisible, setMicRequestVisible] = useState(false);
  const [showManagement, setShowManagement] = useState(false);
  const pendingRequests = (Number(joinRequestsCount) || 0) + (Number(micRequestsCount) || 0);
  const managementCount = pendingRequests + unseenQuestionCount + unseenDonationCount;
  const managementSummary = [
    pendingRequests > 0 && `${pendingRequests} bekleyen istek`,
    unseenQuestionCount > 0 && `${unseenQuestionCount} yeni soru`,
    unseenDonationCount > 0 && `${unseenDonationCount} yeni bağış`,
  ].filter(Boolean).join(", ");

  const toggleMic = async () => {
    if (!localParticipant) return;
    try {
      const nextEnabled = muted;
      await localParticipant.setMicrophoneEnabled(nextEnabled);
      setMuted(!muted);
      if (!nextEnabled && !isAdmin && allowMic && !persistentMicAccess) {
        setAllowMic(false);
      }
    } catch {}
  };

  const canUseMicWithoutRequest = isAdmin || allowMic || persistentMicAccess;
  const handleMicPress = () => {
    if (micRequestWithdrawing) return;
    if (canUseMicWithoutRequest) return toggleMic();
    if (micRequestPending) return onWithdrawMicRequest();
    if (!muted) return toggleMic();
    setMicRequestRejected(false);
    setMicRequestVisible(true);
  };

  const liveMicEnabled =
    typeof localParticipant?.isMicrophoneEnabled === "boolean"
      ? localParticipant.isMicrophoneEnabled
      : !muted;
  const micButtonIsMuted =
    !liveMicEnabled || (!isAdmin && !canUseMicWithoutRequest);

  return (
    <View style={styles.bottomDock}>
      {isAdmin && showManagement && (
        <View style={styles.adminToolsStack}>
          <RoomSheetHeader
            title="Masa yönetimi"
            subtitle={managementSummary || undefined}
            onClose={() => setShowManagement(false)}
          />
          <ScrollView
            style={styles.managementScroll}
            contentContainerStyle={styles.managementGrid}
            keyboardShouldPersistTaps="handled"
          >
            {([
              [
                { label: "Katılım istekleri", icon: "people-outline", count: joinRequestsCount, onPress: onOpenJoinRequests },
                { label: "Mikrofon istekleri", icon: "mic-outline", count: micRequestsCount, onPress: onOpenMicRequests },
              ],
              [
                { label: "Kişi ara", icon: "person-add-outline", count: 0, onPress: onOpenInviteSearch },
                { label: hasActiveSurvey ? "Anket sonuçları" : "Anket oluştur", icon: "bar-chart-outline", count: 0, onPress: hasActiveSurvey ? onOpenPoll : onOpenSurveyBuilder },
              ],
              [
                { label: "Sorular", icon: "help-circle-outline", count: unseenQuestionCount, onPress: onOpenQuestion },
                { label: "Bağışlar", icon: "heart-outline", count: unseenDonationCount, onPress: onOpenDonationHistory },
              ],
              [
                { label: "Uzman yönlendir", icon: "medkit-outline", count: 0, onPress: onOpenExperts },
              ],
            ] as const).map((row, index) => (
              <View key={row[0].icon} style={styles.managementRow}>
                {row.map(({ label, icon, count, onPress }) => (
                  <TouchableOpacity
                    key={icon}
                    accessibilityRole="button"
                    accessibilityLabel={count > 0 ? `${label}, ${count} yeni` : label}
                    style={[
                      styles.adminToolBtn,
                      index === 0 ? styles.adminRequests : index === 1 ? styles.adminActivities : styles.adminCommunity,
                    ]}
                    onPress={() => {
                      setShowManagement(false);
                      onPress?.();
                    }}
                  >
                    <View style={styles.adminToolIcon}>
                      <Ionicons
                        name={icon}
                        size={16}
                        color={index === 0 ? ROOM_COLORS.action : index === 1 ? "#2F5C4C" : "#774B62"}
                      />
                    </View>
                    <Text style={styles.adminToolText}>{label}</Text>
                    {count > 0 && <Text style={styles.managementCount}>{count > 99 ? "99+" : count}</Text>}
                  </TouchableOpacity>
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {recentChatMessages.length > 0 && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityHint="Oda sohbetini açar"
          activeOpacity={0.75}
          onPress={onChat}
          style={styles.recentChatPreview}
        >
          <View style={styles.recentChatLines}>
            {recentChatMessages.map((message: any) => (
              <RecentRoomChatMessage
                key={message.client_message_id || message.id || `${message.sender}-${message.created_at}-${message.message}`}
                message={message}
              />
            ))}
          </View>
          <Ionicons name="chevron-forward" size={15} color={ROOM_COLORS.muted} />
        </TouchableOpacity>
      )}

      {!isAdmin && (
        <View style={styles.bottomActionsRow}>
          <TouchableOpacity
            accessibilityRole="button"
            style={[styles.bottomActionChip, styles.bottomActionChipStatic]}
            onPress={onOpenQuestion}
          >
            <View style={[styles.bottomActionIconBubble, { backgroundColor: ROOM_COLORS.tint }]}>
              <MaterialIcons name="question-mark" size={14} color={PRIMARY} />
            </View>
            <Text style={styles.bottomActionText}>Soru Sor</Text>
            {unseenQuestionCount > 0 ? (
              <View style={styles.badge2}>
                <Text style={styles.badgeText}>
                  {unseenQuestionCount > 99 ? "99+" : unseenQuestionCount}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            style={[
              styles.bottomActionChip,
              styles.bottomActionChipStatic,
              !hasActiveSurvey ? styles.bottomActionChipDisabled : null,
            ]}
            onPress={onOpenPoll}
            disabled={!hasActiveSurvey}
          >
            <View
              style={[
                styles.bottomActionIconBubble,
                { backgroundColor: hasActiveSurvey ? "#E7EDF0" : "#EEEFEE" },
              ]}
            >
              <MaterialIcons name="bar-chart" size={14} color={hasActiveSurvey ? "#354C58" : "#687279"} />
            </View>
            <Text
              style={[
                styles.bottomActionText,
                { color: hasActiveSurvey ? "#354C58" : "#687279" },
              ]}
            >
              Anket
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            style={[styles.bottomActionChip, styles.bottomActionChipStatic]}
            onPress={onOpenDonate}
          >
            <View
              style={[
                styles.bottomActionIconBubble,
                { backgroundColor: ROOM_COLORS.tint },
              ]}
            >
              <MaterialIcons name="volunteer-activism" size={14} color={PRIMARY} />
            </View>
            <Text style={styles.bottomActionText}>
              Bağış
            </Text>
          </TouchableOpacity>

          {!canUseMicWithoutRequest ? (
            <TouchableOpacity
              accessibilityRole="button"
              style={[styles.bottomActionChip, styles.bottomActionChipStatic]}
              disabled={micRequestWithdrawing}
              accessibilityLabel={micRequestPending ? "El kaldırma isteğini geri al" : "El kaldır"}
              accessibilityState={{ disabled: micRequestWithdrawing, busy: micRequestWithdrawing }}
              onPress={handleMicPress}
            >
              <View
                style={[
                  styles.bottomActionIconBubble,
                  { backgroundColor: ROOM_COLORS.tint },
                ]}
              >
                <MaterialIcons name="front-hand" size={14} color={PRIMARY} />
              </View>
              <Text style={styles.bottomActionText}>
                {micRequestRejected
                  ? "Reddedildi"
                  : micRequestPending
                    ? (micRequestWithdrawing ? "Geri alınıyor" : "Geri Al")
                    : "El Kaldır"}
              </Text>
              {micRequestPending ? (
                <View style={styles.badge2}>
                  <Text style={styles.badgeText}>!</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          ) : null}
        </View>
      )}

      <View style={styles.composerRow}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={newMessageCounter > 0
            ? `Sohbeti aç, ${newMessageCounter} yeni mesaj`
            : "Sohbeti aç"}
          style={[styles.dockAction, styles.chatAction]}
          onPress={onChat}
        >
          <View style={styles.composerChatIcon}>
            <Ionicons name="chatbubble-ellipses-outline" size={18} color="#FFFFFF" />
            {newMessageCounter > 0 ? (
              <View style={styles.composerUnreadBadge}>
                <Text style={styles.composerUnreadBadgeText}>
                  {newMessageCounter > 99 ? "99+" : newMessageCounter}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.chatActionLabel}>Sohbet</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={canUseMicWithoutRequest
            ? (micButtonIsMuted ? "Mikrofonu aç" : "Mikrofonu kapat")
            : (micRequestPending ? "El kaldırma isteğini geri al" : "Mikrofon isteği gönder")}
          accessibilityState={{ disabled: micRequestWithdrawing, busy: micRequestWithdrawing }}
          disabled={micRequestWithdrawing}
          style={[styles.dockAction, micButtonIsMuted ? styles.micActionMuted : styles.micActionActive]}
          onPress={handleMicPress}
        >
          <Ionicons
            name={canUseMicWithoutRequest ? (micButtonIsMuted ? "mic-off" : "mic") : "hand-left-outline"}
            size={18}
            color={micButtonIsMuted ? "#493B37" : "#24604C"}
          />
          <View style={styles.micActionCopy}>
            <Text style={[styles.micActionLabel, !micButtonIsMuted && styles.micActionLabelActive]}>
              {canUseMicWithoutRequest ? "Mikrofon" : micRequestPending ? "Geri al" : "Söz iste"}
            </Text>
            {canUseMicWithoutRequest || micRequestPending ? (
              <Text style={[styles.micActionDetail, !micButtonIsMuted && styles.micActionLabelActive]}>
                {canUseMicWithoutRequest ? (micButtonIsMuted ? "Kapalı" : "Açık") : (micRequestWithdrawing ? "Geri alınıyor" : "İstek bekliyor")}
              </Text>
            ) : null}
          </View>
        </TouchableOpacity>
        {isAdmin && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ expanded: showManagement }}
            accessibilityLabel={managementSummary ? `Masa yönetimi, ${managementSummary}` : "Masa yönetimi"}
            onPress={() => setShowManagement(open => !open)}
            style={[styles.dockAction, styles.managementToggle, showManagement && styles.managementToggleActive]}
          >
            <View style={styles.composerChatIcon}>
              <Ionicons name="options-outline" size={18} color={ROOM_COLORS.action} />
              {managementCount > 0 && (
                <View style={styles.composerUnreadBadge}>
                  <Text style={styles.composerUnreadBadgeText}>{managementCount > 99 ? "99+" : managementCount}</Text>
                </View>
              )}
            </View>
            <Text style={styles.managementToggleText}>Yönet</Text>
          </TouchableOpacity>
        )}
      </View>

      {micRequestVisible && (
        <MicrophoneRequestModal
          item={item}
          onClose={() => setMicRequestVisible(false)}
          username={item?.username}
          onSent={onMicRequestSent}
        />
      )}
    </View>
  );
};

const InviteSearchModal = ({
  visible,
  query,
  onChangeQuery,
  onClose,
  onInvite,
  users,
  loading,
  sendingId,
  invitedUserIds,
  error,
}: any) => {
  const insets = useSafeAreaInsets();
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (event) => {
      const keyboardHeight = Math.max(0, event.endCoordinates?.height || 0);
      const safeBottom = Platform.OS === "ios" ? insets.bottom : 0;
      setKeyboardOffset(Math.max(0, keyboardHeight - safeBottom));
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardOffset(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [insets.bottom]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.sheetOverlay}>
        <RoomSheetBackdrop onClose={onClose} />
        <View
          style={[
            styles.inviteSheet,
            { paddingBottom: Math.max(insets.bottom, 20) },
            keyboardOffset > 0
              ? {
                  marginBottom: keyboardOffset,
                  minHeight: "48%",
                  maxHeight: "62%",
                }
              : null,
          ]}
        >
          <RoomSheetHeader title="Kişi ara" onClose={onClose} />

          <Text style={styles.inviteSheetSub}>
            Takipçilerin aşağıda direkt listelenir. Üstteki arama alanıyla
            filtreleyip sağdan davet gönderebilirsin.
          </Text>

          <SearchInput value={query} onChangeText={onChangeQuery} placeholder="Kişi adı ile ara..." />

          {error ? <Text style={styles.inviteErrorText}>{error}</Text> : null}

          <Text style={styles.inviteListLabel}>Takipçilerin</Text>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.inviteListContent}
          >
            {loading ? (
              <View style={styles.inviteEmptyState}>
                <SnakeLoader accessibilityLabel="Kişiler yükleniyor" />
                <Text style={styles.inviteEmptyTitle}>
                  Kişiler yükleniyor...
                </Text>
              </View>
            ) : users.length === 0 ? (
              <View style={styles.inviteEmptyState}>
                <MaterialIcons name="person-search" size={42} color="#CBD5E1" />
                <Text style={styles.inviteEmptyTitle}>
                  Uygun kişi bulunamadı
                </Text>
                <Text style={styles.inviteEmptyText}>
                  Arama sonucunda ya da takipçi listende davet edilebilecek
                  kimse görünmüyor.
                </Text>
              </View>
            ) : (
              users.map((user: any) => {
                const isSent = invitedUserIds.includes(String(user.id));
                const isSending = String(sendingId || "") === String(user.id);
                return (
                  <View key={user.id} style={styles.inviteUserCard}>
                    <View style={styles.inviteUserMain}>
                      <View
                        style={[
                          styles.inviteAvatar,
                          {
                            backgroundColor: `${user.accent}22`,
                            borderColor: `${user.accent}30`,
                          },
                        ]}
                      >
                        {user.profile_image ? (
                          <Image
                            source={{ uri: user.profile_image }}
                            style={styles.inviteAvatarImage}
                          />
                        ) : (
                          <Text
                            style={[
                              styles.inviteAvatarInitials,
                              { color: user.accent },
                            ]}
                          >
                            {String(user.name || user.username || "K")
                              .slice(0, 2)
                              .toLocaleUpperCase("tr-TR")}
                          </Text>
                        )}
                      </View>
                      <View style={styles.inviteMeta}>
                        <Text style={styles.inviteName} numberOfLines={1}>
                          {user.name}
                        </Text>
                        <Text style={styles.inviteUsername} numberOfLines={1}>
                          @{user.username || "kullanici"}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      disabled={isSent || isSending}
                      onPress={() => onInvite(user)}
                      style={[
                        styles.inviteBtn,
                        isSent ? styles.inviteBtnSent : null,
                        isSending ? styles.inviteBtnSending : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.inviteBtnText,
                          isSent ? styles.inviteBtnTextSent : null,
                        ]}
                      >
                        {isSending
                          ? "Gönderiliyor"
                          : isSent
                            ? "Gönderildi"
                            : "Davet Et"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const MicrophoneRequestModal = ({ onClose, username, item, onSent }: any) => {
  const sendRequest = () => {
    const senderName = String(
      username || item?.username || item?.name || "Kullanıcı",
    ).trim();
    const avatar = getUserProfileImage(item);
    const identity = String(item?.userId || "").trim();
    const requestNonce = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      roomId: item.roomId,
      request_key: String(`${identity || senderName}-${requestNonce}`)
        .trim()
        .toLowerCase(),
      username: senderName,
      user: senderName,
      name: senderName,
      sender: senderName,
      requester: senderName,
      requester_name: senderName,
      userId: identity || null,
      identity: identity || null,
      request_identity: identity || senderName,
      profile_image: avatar,
      avatar_url: avatar,
      type: "mic_request",
      message_type: "mic_request",
      micRequest: true,
      created_at: new Date().toLocaleTimeString().slice(0, 5),
    };
    if (!onSent?.(payload)) return;
    try {
      const client = getAblyClient();
      const channel = client.channels.get(`room:mic:${item.roomId}`);
      safeAblyPublish(channel, "mic_request.created", payload);
      const liveRoomChannel = client.channels.get(`room:live:${item.roomId}`);
      safeAblyPublish(liveRoomChannel, "room_message.created", payload);
    } catch {}
    onClose();
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          alignItems: "center",
          backgroundColor: ROOM_COLORS.scrim,
        }}
      >
        <RoomSheetBackdrop onClose={onClose} />
        <View
          style={{
            width: "100%",
            maxWidth: 560,
            paddingBottom: 36,
            ...ROOM_SHEET,
            padding: 20,
          }}
        >
          <RoomSheetHeader title="Konuşma izni iste" onClose={onClose} />

          <Text
            style={{
              backgroundColor: ROOM_COLORS.tint,
              color: ROOM_COLORS.text,
              lineHeight: 21,
              padding: 12,
              borderRadius: 14,
              marginBottom: 20,
            }}
          >
            El kaldırma isteğin masa yöneticisine iletilecek. Onay gelirse
            mikrofonun otomatik olarak açılacaktır.
          </Text>

          <View
            style={{ flexDirection: "row", justifyContent: "space-between" }}
          >
            <TouchableOpacity
              onPress={onClose}
              style={{
                padding: 14,
                backgroundColor: ROOM_COLORS.tint,
                borderRadius: 12,
                width: "48%",
                alignItems: "center",
              }}
            >
              <Text style={{ color: ROOM_COLORS.text, fontWeight: "600" }}>İptal</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={sendRequest}
              style={{
                padding: 14,
                backgroundColor: ROOM_COLORS.action,
                borderRadius: 12,
                width: "48%",
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#fff", fontWeight: "700" }}>İsteği gönder</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const DonationModal = ({
  visible,
  onClose,
  onDonate,
  loading,
  providerLabel,
}: any) => {
  const insets = useSafeAreaInsets();
  const [selectedAmount, setSelectedAmount] = useState("50");
  const donationPackages = getDonationPackageOptions();

  useEffect(() => {
    if (!visible) {
      setSelectedAmount("50");
    }
  }, [visible]);

  const selectedPackage =
    donationPackages.find(
      (entry) => String(entry.amount) === String(selectedAmount),
    ) || donationPackages[0];

  const close = () => {
    if (!loading) onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={styles.chatBackdrop}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <TouchableOpacity
          style={styles.chatBackdropPress}
          activeOpacity={1}
          accessibilityRole="button"
          accessibilityLabel="Paneli kapat"
          disabled={loading}
          onPress={close}
        />
        <View
          style={[
            styles.donationSheet,
            { paddingBottom: Math.max(insets.bottom, 20) + 8 },
          ]}
        >
          <RoomSheetHeader title="Masa yöneticisine destek ol" onClose={close} disabled={loading} />

          <View style={styles.donationAmounts}>
            {donationPackages.map((entry) => {
              const active = selectedAmount === String(entry.amount);
              const donationImageSource = getDonationPackageImage(entry.amount);
              return (
                <TouchableOpacity
                  key={entry.amount}
                  style={[
                    styles.donationAmountBtn,
                    active && styles.donationAmountBtnActive,
                  ]}
                  onPress={() => {
                    setSelectedAmount(String(entry.amount));
                  }}
                >
                  <View
                    style={[
                      styles.donationCoinBadge,
                      active && styles.donationCoinBadgeActive,
                    ]}
                  >
                    <Image
                      source={donationImageSource}
                      style={styles.donationCoinImage}
                      resizeMode="cover"
                    />
                  </View>
                  <Text
                    style={[
                      styles.donationAmountText,
                      active && styles.donationAmountTextActive,
                    ]}
                  >
                    {entry.label}
                  </Text>
                  <Text
                    style={[
                      styles.donationAmountSubtext,
                      active && styles.donationAmountSubtextActive,
                    ]}
                  >
                    {entry.amount} TL
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[styles.sendVoteBtn, !selectedPackage && { opacity: 0.5 }]}
            disabled={!selectedPackage || loading}
            onPress={() => {
              onDonate?.(String(selectedPackage.amount));
            }}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.sendVoteText}>
                {providerLabel || "Bağış Yap"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const DonationHistoryModal = ({
  visible,
  onClose,
  loading,
  error,
  donations,
}: any) => {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.sheetOverlay}>
        <RoomSheetBackdrop onClose={onClose} />
        <View
          style={[
            styles.donationHistorySheet,
            { paddingBottom: Math.max(insets.bottom, 18) + 6 },
          ]}
        >
          <RoomSheetHeader title="Bağışlar" subtitle="Oda içindeki destek ödemeleri" onClose={onClose} />

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.donationHistoryContent}
          >
            {error && (
              <Text style={styles.donationHistoryEmptyText}>Kayıtlı bağışlar yüklenemedi.</Text>
            )}
            {loading && donations.length === 0 ? (
              <View style={styles.donationHistoryEmptyState}>
                <SnakeLoader />
                <Text style={styles.donationHistoryEmptyTitle}>
                  Bağışlar yükleniyor...
                </Text>
              </View>
            ) : donations.length === 0 && !error ? (
              <View style={styles.donationHistoryEmptyState}>
                <MaterialIcons
                  name="volunteer-activism"
                  size={42}
                  color="#CBD5E1"
                />
                <Text style={styles.donationHistoryEmptyTitle}>
                  Henüz bağış yok
                </Text>
                <Text style={styles.donationHistoryEmptyText}>
                  Bu oda için tamamlanmış bir bağış görünmüyor.
                </Text>
              </View>
            ) : (
              donations.map((entry: any) => (
                <View key={entry.id} style={styles.donationHistoryCard}>
                  <View style={[styles.donationHistoryAvatar, entry.is_anonymous && styles.participantGhostBackground]}>
                    {entry.is_anonymous ? (
                      <Image source={SHADOW_GHOST_ICON} style={styles.participantGhostIcon} resizeMode="contain" accessible={false} />
                    ) : entry.donorAvatar ? (
                      <Image
                        source={{ uri: entry.donorAvatar }}
                        style={styles.donationHistoryAvatarImage}
                      />
                    ) : (
                      <Text style={styles.donationHistoryAvatarText}>
                        {String(entry?.donorName || "B")
                          .slice(0, 2)
                          .toLocaleUpperCase("tr-TR")}
                      </Text>
                    )}
                  </View>
                  <View style={styles.donationHistoryMeta}>
                    <Text style={styles.donationHistoryName}>
                      {entry?.donorName || "Bağışçı"}
                    </Text>
                    <Text style={styles.donationHistoryRoom}>
                      {entry?.roomTitle || "Sohbet Odası"}
                    </Text>
                    <Text style={styles.donationHistoryDate}>
                      {entry?.dateLabel || entry?.dateRaw || ""}
                    </Text>
                  </View>
                  <View style={styles.donationHistoryAmountWrap}>
                    <Text style={styles.donationHistoryAmount}>
                      ₺
                      {Number(entry?.amount || 0).toLocaleString("tr-TR", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const AskQuestionModal = ({
  anim,
  onClose,
  item,
  questions,
  onQuestionSent,
  isAdmin,
}: any) => {
  const [question, setQuestion] = useState("");
  const [sendingQuestion, setSendingQuestion] = useState(false);
  const sendingQuestionRef = useRef(false);
  const pendingQuestion = useRef<{ message: string; id: string } | null>(null);
  const insets = useSafeAreaInsets();
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const scrollRef = useRef<any>(null);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (event) => {
      const keyboardHeight = Math.max(0, event.endCoordinates?.height || 0);
      const safeBottom = Platform.OS === "ios" ? insets.bottom : 0;
      setKeyboardOffset(Math.max(0, keyboardHeight - safeBottom));
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardOffset(0));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [insets.bottom]);

  useEffect(() => {
    const timer = setTimeout(() => {
      scrollRef.current?.scrollToEnd?.({ animated: true });
    }, 60);

    return () => clearTimeout(timer);
  }, [questions?.length, keyboardOffset]);

  const sendQuestion = async () => {
    const message = question.trim();
    if (!message || sendingQuestionRef.current) return;
    sendingQuestionRef.current = true;
    setSendingQuestion(true);

    if (pendingQuestion.current?.message !== message) {
      pendingQuestion.current = { message, id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}` };
    }

    try {
      const { data } = await apiClient.post(`/rooms/${item.roomId}/questions`, {
        question: message,
        client_question_id: pendingQuestion.current.id,
      });
      pendingQuestion.current = null;
      onQuestionSent(data);
      setQuestion(current => current.trim() === message ? "" : current);
    } catch (error: any) {
      Alert.alert("Soru gönderilemedi", error?.response?.data?.message || "Lütfen tekrar dene.");
    } finally {
      sendingQuestionRef.current = false;
      setSendingQuestion(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <RoomSheetBackdrop onClose={onClose} style={styles.pollBackground} />

        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: "flex-end" }}>
          <View
            style={[
              styles.questionCardFixed,
              keyboardOffset > 0 ? { marginBottom: keyboardOffset } : null,
            ]}
          >
            <RoomSheetHeader
              title={isAdmin ? "Sorular" : "Soru sor"}
              subtitle={isAdmin ? undefined : "Sorunuzu sadece masa yöneticisi görecektir."}
              onClose={onClose}
            />

            <ScrollView
              ref={scrollRef}
              style={styles.questionFeedScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.questionFeedList}
              onContentSizeChange={() =>
                scrollRef.current?.scrollToEnd?.({ animated: true })
              }
            >
              {questions?.filter((entry: any) => isAdmin || entry?.mine).map((entry: any) =>
                entry?.mine ? (
                  <View key={entry.id} style={styles.questionMineWrap}>
                    <Text style={styles.questionMineLabel}>SENİN SORUN</Text>
                    <View style={styles.questionMineBubble}>
                      <Text style={styles.questionMineText}>
                        {entry.message}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View key={entry.id} style={styles.questionOtherWrap}>
                    <Text style={styles.questionOtherLabel}>
                      {String(entry.sender || "").toLocaleUpperCase("tr-TR")} SORDU
                    </Text>
                    <View style={styles.questionOtherBubble}>
                      <Text style={styles.questionOtherText}>
                        {entry.message}
                      </Text>
                    </View>
                  </View>
                ),
              )}
            </ScrollView>

            {!isAdmin ? (
              <View style={formContainerStyle(styles.questionInputBar)}>
                <TextInput
                  style={styles.questionInputFixed}
                  placeholder="Sorunuzu yazın..."
                  maxLength={1000}
                  placeholderTextColor={"#94a3b8"}
                  value={question}
                  onChangeText={setQuestion}
                />
                <TouchableOpacity
                  style={[
                    styles.questionSendFab,
                    (!question.trim() || sendingQuestion) && styles.questionSendFabDisabled,
                  ]}
                  onPress={sendQuestion}
                  disabled={!question.trim() || sendingQuestion}
                  accessibilityRole="button"
                  accessibilityLabel="Soruyu gönder"
                  accessibilityState={{ busy: sendingQuestion }}
                >
                  <Ionicons name="send" size={18} color="#fff" />
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

// ============================================================
// ------------------------ POLL MODAL -------------------------
// ============================================================
const PollModal = ({
  anim,
  data,
  onClose,
  selectedOption,
  setSelectedOption,
  socket,
  username,
  voterUserId,
  totalVotesCount,
  votes,
  isAdmin,
  onEndSurvey,
  onVoteSubmit,
  resultsOnly,
}: any) => {
  const insets = useSafeAreaInsets();
  const question = data?.questions?.[0];
  const normalizedVotes = Array.isArray(votes)
    ? votes.map((entry: any) => Number(entry || 0))
    : [];
  const derivedTotalVotes = normalizedVotes.reduce(
    (sum: number, count: number) => sum + Number(count || 0),
    0,
  );
  const totalVotes = Math.max(Number(totalVotesCount || 0), derivedTotalVotes);
  const hasPoll = !!question;
  const hasVoted = resultsOnly || isAdmin || selectedOption === "submitted";

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
      <RoomSheetBackdrop onClose={onClose} style={styles.pollBackground} />

      <View style={styles.pollCard} accessibilityViewIsModal>
        <RoomSheetHeader title={resultsOnly ? "Anket sonuçları" : "Anketler"} onClose={onClose} />
        <ScrollView
          style={{ maxHeight: 420 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          {hasPoll ? (
            <>
              <Text style={styles.pollTitle}>{question?.title}</Text>

              {question.options.map((option: any, index: any) => {
                const optionVotes = Number(normalizedVotes?.[index] || 0);
                const percent =
                  totalVotes > 0
                    ? Math.round((optionVotes / totalVotes) * 100)
                    : 0;
                const isSelected = selectedOption === index;
                return (
                  <TouchableOpacity
                    key={index}
                    onPress={() => {
                      if (hasVoted) return;
                      setSelectedOption(index);
                    }}
                    activeOpacity={hasVoted ? 1 : 0.85}
                    style={[
                      styles.pollOptionCard,
                      isSelected && styles.pollOptionCardActive,
                    ]}
                  >
                    {hasVoted ? (
                      <View
                        style={[
                          styles.pollOptionFill,
                          {
                            width: `${percent}%`,
                            backgroundColor: isSelected
                              ? "#A34A3826"
                              : "#A34A3814",
                          },
                        ]}
                      />
                    ) : null}
                    <View style={styles.pollOptionRow}>
                      <View style={styles.pollOptionLabelRow}>
                        {!hasVoted ? <View style={styles.pollRadio} /> : null}
                        <Text style={styles.optionLabel}>{option}</Text>
                      </View>
                      {hasVoted ? (
                        <View style={styles.pollResultMeta}>
                          <Text style={styles.pollVotesText}>
                            {optionVotes} oy
                          </Text>
                          <Text
                            style={[
                              styles.pollPercentText,
                              isSelected && styles.pollPercentTextActive,
                            ]}
                          >
                            %{percent}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })}

              <Text style={styles.totalVotes}>
                {hasVoted
                  ? `Toplam ${totalVotes} oy kullanıldı`
                  : "Oy vermek için bir seçenek seçin"}
              </Text>
              {!isAdmin && !resultsOnly ? (
                <TouchableOpacity
                  style={[
                    styles.sendVoteBtn,
                    (selectedOption === null || hasVoted) && { opacity: 0.5 },
                  ]}
                  disabled={selectedOption === null || hasVoted}
                  onPress={() => {
                    const votePayload = {
                      roomId: data.roomId,
                      username,
                      userId: voterUserId || null,
                      questionId: question.id,
                      survey_id: getSurveyIdentity(data),
                      optionIndex: selectedOption,
                      option_index: selectedOption,
                      vote_event_id: `poll-vote-${String(voterUserId || username || "user")}-${Date.now()}`,
                    };
                    onVoteSubmit?.(votePayload);
                    socket?.emit("poll_vote", {
                      roomId: data.roomId, // ❗️odanın id’si
                      username,
                      questionId: question.id,
                      optionIndex: selectedOption,
                      vote_event_id: votePayload.vote_event_id,
                      userId: voterUserId || null,
                    });
                    try {
                      const client = getAblyClient();
                      const channel = client.channels.get(
                        `room:live:${data.roomId}`,
                      );
                      safeAblyPublish(
                        channel,
                        "room_poll_vote.created",
                        votePayload,
                      );
                    } catch {}

                    setSelectedOption("submitted");
                  }}
                >
                  <Text style={styles.sendVoteText}>Oyumu Gönder</Text>
                </TouchableOpacity>
              ) : null}

              {isAdmin && !resultsOnly ? (
                <TouchableOpacity
                  style={styles.endSurveyBtn}
                  onPress={onEndSurvey}
                >
                  <MaterialIcons name="stop-circle" size={18} color="#C96B5C" />
                  <Text style={styles.endSurveyBtnText}>Anketi Sonlandır</Text>
                </TouchableOpacity>
              ) : null}
            </>
          ) : (
            <View style={styles.emptyPollWrap}>
              <MaterialIcons name="poll" size={48} color="#E2E8F0" />
              <Text style={styles.emptyPollText}>Henüz anket yok</Text>
            </View>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
};

// ============================================================
// ------------------------ CHAT UI ----------------------------
// ============================================================
const ChatUI = ({
  onClose,
  item,
  messages,
  setMessages,
  roomStartTime,
}: any) => {
  const insets = useSafeAreaInsets();
  const [input, setInput] = useState("");
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const listRef = useRef<FlatList>(null);
  const chatMessages = useMemo(
    () =>
      messages.filter(
        (msg: any) => !isQuestionPayload(msg) && !isEmptyChatPayload(msg),
      ),
    [messages],
  );

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const sendMessage = () => {
    const trimmed = String(input || "").trim();
    if (!trimmed) return;

    const createdAt = new Date().toLocaleTimeString().slice(0, 5);
    const clientMessageId = `local-${String(item?.username || "user")}-${Date.now()}`;
    const senderName = item?.username || item?.name || "Kullanıcı";

    const msg = {
      roomId: item.roomId,
      sender: senderName,
      username: senderName,
      user: senderName,
      name: senderName,
      message: trimmed,
      created_at: createdAt,
      type: "chat",
      message_type: "chat",
      client_message_id: clientMessageId,
      userId: item?.userId || null,
      is_anonim: senderName === "Rumuz",
      profile_image: senderName === "Rumuz" ? "" : item?.profileImage || "",
      avatar_url: senderName === "Rumuz" ? "" : item?.profileImage || "",
    };

    setMessages((prev: any) => {
      const exists = prev.some(
        (entry: any) =>
          String(entry?.client_message_id || entry?.id || "") ===
          clientMessageId,
      );
      return exists ? prev : [...prev, msg];
    });
    try {
      const client = getAblyClient();
      const channel = client.channels.get(`room:live:${item.roomId}`);
      safeAblyPublish(channel, "room_message.created", msg);
    } catch {}
    setInput(""); // inputu temizle
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      <View style={styles.chatBackdrop}>
        <TouchableOpacity
          style={styles.chatBackdropPress}
          activeOpacity={1}
          accessibilityRole="button"
          accessibilityLabel="Paneli kapat"
          onPress={onClose}
        />
        <View style={styles.chatSheet} accessibilityViewIsModal>
          <View style={styles.roomInfoSheetHeader}>
            <RoomSheetHeader title="Oda sohbeti" subtitle="Odadaki herkesle yazış" onClose={onClose} />
          </View>

          <View style={styles.chatContentWrap}>
            {roomStartTime ? (
              <View style={styles.chatStartChip}>
                <Text style={styles.chatStartChipText}>{roomStartTime} · Sohbet başladı</Text>
              </View>
            ) : null}

            {chatMessages.length === 0 ? (
              <View style={styles.emptyStateContainer}>
                <View style={styles.emptyIcon}>
                  <Feather name="message-circle" size={42} color="#A34A38" />
                </View>
                <Text style={styles.emptyTitle}>Henüz mesaj yok</Text>
                <Text style={styles.emptyDesc}>
                  İlk mesajı sen gönder, konuşmayı başlat.
                </Text>
                <TouchableOpacity
                  style={styles.emptyButton}
                  onPress={() => setInput("Merhaba 👋")}
                >
                  <Text style={styles.emptyButtonText}>İlk Mesajı Yaz</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <FlatList
                ref={listRef}
                onLayout={() => { if (keyboardVisible) listRef.current?.scrollToEnd({ animated: false }); }}
                onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
                data={chatMessages}
                keyExtractor={(msg, idx) =>
                  String(msg?.id || `${msg?.sender || "u"}-${idx}`)
                }
                style={styles.chatList}
                contentContainerStyle={styles.chatListContent}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item: msg }) => {
                  const isMine =
                    String(msg?.sender || "") === String(item?.username || "");
                  const isSystem = String(msg?.sender || "") === "Sistem";
                  const isDonation = String(msg?.message || "").includes("💝");

                  if (isSystem || isDonation) {
                    return (
                      <View style={styles.chatSystemWrap}>
                        <View
                          style={[
                            styles.chatSystemBubble,
                            isDonation && styles.chatSystemBubbleDonate,
                          ]}
                        >
                          <MaterialIcons
                            name={
                              isDonation ? "volunteer-activism" : "info-outline"
                            }
                            size={16}
                            color={isDonation ? "#EF4444" : "#3B82F6"}
                          />
                          <Text
                            style={[
                              styles.chatSystemText,
                              isDonation && styles.chatSystemTextDonate,
                            ]}
                          >
                            {msg.message}
                          </Text>
                        </View>
                        <Text style={styles.chatSystemTime}>
                          {msg.created_at}
                        </Text>
                      </View>
                    );
                  }

                  if (isMine) {
                    return (
                      <View style={styles.mineWrap}>
                        <View style={styles.mineBubble}>
                          <Text style={styles.mineText}>{msg.message}</Text>
                        </View>
                        <Text style={styles.mineTime}>
                          {msg.created_at || "Az önce"}
                        </Text>
                      </View>
                    );
                  }

                  // Rumuzlu gondericinin fotografi gosterilmez (kimlik gizli kalir).
                  const senderIsAnonymous =
                    String(msg?.sender || "").trim() === "Rumuz" ||
                    msg?.is_anonim === true ||
                    msg?.is_anonymous === true;
                  const senderPhoto = senderIsAnonymous
                    ? ""
                    : getUserProfileImage(msg);

                  return (
                    <View style={styles.msgRow}>
                      <View style={styles.msgAvatar}>
                        {senderPhoto ? (
                          <Image
                            source={{ uri: senderPhoto }}
                            style={styles.msgAvatarImage}
                          />
                        ) : (
                          <Text style={styles.msgInitials}>
                            {msg?.sender?.substring(0, 2)?.toLocaleUpperCase("tr-TR")}
                          </Text>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.msgName}>{msg.sender}</Text>
                        <View style={styles.msgBubble}>
                          <Text style={styles.msgText}>{msg.message}</Text>
                        </View>
                        <Text style={styles.msgTime}>{msg.created_at}</Text>
                      </View>
                    </View>
                  );
                }}
              />
            )}
          </View>

          <View
            style={[
              styles.sendBar,
              {
                paddingBottom: keyboardVisible ? 10 : Math.max(insets.bottom, 10),
              },
            ]}
          >
            <TextInput
              style={formFieldStyle(styles.chatInput, false)}
              accessibilityLabel="Mesaj yaz"
              placeholder="Mesaj yaz…"
              placeholderTextColor="#766862"
              value={input}
              onChangeText={setInput}
            />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mesaj gönder" style={[styles.chatSendFab, !input.trim() && styles.chatSendInactive]} disabled={!input.trim()} onPress={sendMessage}>
              <Ionicons name="send" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

// ============================================================
// ------------------------ STYLES -----------------------------
// ============================================================
function RoomElapsedValue({ raw }: { raw: any }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const start = raw ? new Date(raw).getTime() : NaN;
  let text = "—";
  if (!Number.isNaN(start)) {
    const minutes = Math.max(0, Math.floor((now - start) / 60000));
    text = minutes < 1 ? "Az önce" : minutes < 60 ? `${minutes} dk` : `${Math.floor(minutes / 60)} sa ${minutes % 60} dk`;
  }
  return <Text style={styles.roomInfoStatValue} numberOfLines={1} adjustsFontSizeToFit>{text}</Text>;
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  permissionText: {
    marginTop: 8,
    color: ROOM_COLORS.text,
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 24,
  },
  permissionBtn: {
    marginTop: 14,
    backgroundColor: ROOM_COLORS.accent,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  permissionBtnText: {
    color: "#fff",
    fontWeight: "700",
  },
  permissionSecondaryBtn: {
    marginTop: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  permissionSecondaryText: {
    color: "#6B7280",
    fontWeight: "700",
  },
  loadingShell: {
    flex: 1,
    backgroundColor: "#F8F8F8",
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 24,
  },
  loadingHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  loadingHeaderChip: {
    width: 180,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#E5E7EB",
  },
  loadingHeaderButton: {
    width: 68,
    height: 34,
    borderRadius: 14,
    backgroundColor: "#FEE2E2",
  },
  loadingHero: {
    alignItems: "center",
    marginTop: 28,
  },
  loadingAvatarLarge: {
    width: 168,
    height: 168,
    borderRadius: 84,
    backgroundColor: "#E5E7EB",
  },
  loadingLineWide: {
    width: 170,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#D1D5DB",
    marginTop: 16,
  },
  loadingLineMedium: {
    width: 120,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#E5E7EB",
    marginTop: 10,
  },
  loadingGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginTop: 32,
    rowGap: 18,
  },
  loadingParticipant: {
    width: "30%",
    alignItems: "center",
  },
  loadingAvatarSmall: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#E5E7EB",
  },
  loadingLineSmall: {
    width: 54,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#D1D5DB",
    marginTop: 10,
  },
  loadingBottomDock: {
    marginTop: "auto",
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 8,
  },
  loadingBottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  loadingChipWide: {
    width: "48%",
    height: 48,
    borderRadius: 22,
    backgroundColor: ROOM_COLORS.tint,
  },
  loadingChip: {
    width: "31%",
    height: 42,
    borderRadius: 20,
    backgroundColor: ROOM_COLORS.tint,
  },
  loadingComposerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  loadingComposerInput: {
    flex: 1,
    height: 58,
    borderRadius: 22,
    backgroundColor: "#E5E7EB",
    marginRight: 12,
  },
  loadingRoundButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ROOM_COLORS.border,
    marginLeft: 10,
  },
  loadingLabel: {
    textAlign: "center",
    marginTop: 14,
    color: ROOM_COLORS.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  roomChrome: { flex: 1, backgroundColor: "#FFFFFF" },
  container: { flex: 1, backgroundColor: ROOM_COLORS.canvas },
  roomTopBarShell: {
    backgroundColor: ROOM_COLORS.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ROOM_COLORS.border,
  },
  roomTopBar: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  roomTitleWrap: { flex: 1, minWidth: 0, gap: 4 },
  roomKindRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  roomKind: { flexShrink: 1, color: ROOM_COLORS.accent, fontSize: 12, fontWeight: "700" },
  roomTitle: { color: ROOM_COLORS.text, fontSize: 22, fontWeight: "800" },
  topActionsRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  roomInfoButton: { width: 44, height: 44, backgroundColor: ROOM_COLORS.canvas },
  leaveBtnTop: {
    minHeight: 44,
    minWidth: 52,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ROOM_COLORS.clayWash,
  },
  minimizeBtnTop: {
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: 12,
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ROOM_COLORS.canvas,
  },
  minimizeBtnTopText: {
    color: ROOM_COLORS.action,
    fontWeight: "700",
    fontSize: 12,
  },
  leaveBtnTopText: {
    color: ROOM_COLORS.action,
    fontWeight: "700",
    fontSize: 12,
  },
  privacyNoticeOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    backgroundColor: ROOM_COLORS.scrim,
  },
  privacyNoticeCard: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    gap: 16,
    padding: 22,
    borderRadius: 22,
    backgroundColor: ROOM_COLORS.surface,
  },
  privacyNoticeTitle: {
    color: ROOM_COLORS.text,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  privacyNoticeButton: {
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    padding: 10,
    borderRadius: 14,
    backgroundColor: ROOM_COLORS.accent,
  },
  privacyNoticeButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  leaveConfirmOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1200,
    justifyContent: "flex-end",
    alignItems: "stretch",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0,
  },
  leaveConfirmBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: ROOM_COLORS.scrim,
  },
  leaveConfirmCard: {
    ...ROOM_SHEET,
    width: "100%",
    maxWidth: 560,
    paddingHorizontal: 20,
    paddingVertical: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0,
    shadowRadius: 24,
    elevation: 0,

    maxHeight: "88%", alignSelf: "center", paddingTop: 10, paddingBottom: 36, marginBottom: 0,
  },
  leaveConfirmIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 14,
  },
  leaveConfirmIconWrapWarn: {
    backgroundColor: "#FFF1EB",
  },
  leaveConfirmIconWrapDanger: {
    backgroundColor: "#FEE2E2",
  },
  leaveConfirmTitle: {
    fontSize: 24,
    fontWeight: "900",
    color: "#32110A",
    textAlign: "center",
  },
  leaveConfirmBody: {
    marginTop: 10,
    fontSize: 16,
    lineHeight: 24,
    color: "#6B4A42",
    textAlign: "center",
  },
  leaveConfirmActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 22,
  },
  leaveConfirmCancelBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E7D4CE",
    backgroundColor: "#FFF7F4",
    alignItems: "center",
    justifyContent: "center",
  },
  leaveConfirmCancelText: {
    fontSize: 13,
    fontWeight: "500",
    letterSpacing: 0.1,
    color: "#7C5A52",
  },
  leaveConfirmLeaveBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: ROOM_COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  leaveConfirmLeaveText: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 17,
    letterSpacing: 0.1,
    color: "#FFFFFF",
    textAlign: "center",
  },
  leaveConfirmCloseRoomBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: "#991B1B",
    alignItems: "center",
    justifyContent: "center",
  },
  leaveConfirmCloseRoomText: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 17,
    letterSpacing: 0.1,
    color: "#FFFFFF",
    textAlign: "center",
  },
  roomScrollContent: { paddingTop: 16, paddingBottom: 24 },
  roomScrollWithManager: { paddingTop: 0 },
  roomInsetContent: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 18,
  },
  roomSectionTitle: {
    marginTop: 6,
    color: ROOM_COLORS.text,
    fontSize: 16,
    fontWeight: "700",
  },
  roomInfoOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  roomInfoBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: ROOM_COLORS.scrim,
  },
  roomInfoSheet: {
    ...ROOM_SHEET,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    maxHeight: "78%",
  },
  roomInfoSheetHeader: { paddingHorizontal: 18, paddingTop: 10 },
  roomInfoScrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 8,
  },
  roomInfoBanner: {
    height: 62,
    borderRadius: 18,
    backgroundColor: ROOM_COLORS.tint,
    marginBottom: 12,
    marginTop: 4,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  roomInfoBannerOrbTop: {
    position: "absolute",
    top: -20,
    right: -20,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: ROOM_COLORS.tintStrong,
  },
  roomInfoBannerOrbBottom: {
    position: "absolute",
    bottom: -15,
    left: -15,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: ROOM_COLORS.canvas,
  },
  roomInfoTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: ROOM_COLORS.accent,
    textAlign: "center",
    paddingHorizontal: 16,
  },
  roomInfoDescription: {
    fontSize: 12,
    fontWeight: "500",
    color: ROOM_COLORS.muted,
    lineHeight: 19,
    marginBottom: 14,
  },
  roomInfoTagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginBottom: 10,
  },
  roomInfoTagChip: {
    backgroundColor: ROOM_COLORS.canvas,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(181,82,57,0.25)",
  },
  roomInfoTagText: {
    fontSize: 10,
    fontWeight: "700",
    color: ROOM_COLORS.accent,
  },
  roomInfoModeratorCard: {
    backgroundColor: ROOM_COLORS.tint,
    borderRadius: 18,
    padding: 13,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: ROOM_COLORS.tint,
  },
  roomInfoSectionEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94A3B8",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 8,
  },
  roomInfoModeratorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  roomInfoModeratorAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: "#22c55e",
  },
  roomInfoModeratorAvatarFallback: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(181,82,57,0.20)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: ROOM_COLORS.accent,
  },
  roomInfoModeratorAvatarFallbackText: {
    fontSize: 13,
    fontWeight: "800",
    color: ROOM_COLORS.accent,
  },
  roomInfoModeratorMeta: {
    flex: 1,
  },
  roomInfoFavoriteBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: ROOM_COLORS.border,
  },
  roomInfoFavoriteBtnActive: {
    backgroundColor: ROOM_COLORS.tint,
    borderColor: ROOM_COLORS.accent,
  },
  roomInfoModeratorName: {
    fontSize: 14,
    fontWeight: "800",
    color: "#1E293B",
  },
  roomInfoModeratorStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  roomInfoModeratorStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#22C55E",
  },
  roomInfoModeratorStatusText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#22C55E",
  },
  roomInfoStatsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  roomInfoStatCard: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    alignItems: "center",
    borderWidth: 1,
  },
  roomInfoStatCardGreen: {
    backgroundColor: "#F0FDF4",
    borderColor: "#DCFCE7",
  },
  roomInfoStatCardBlue: {
    backgroundColor: "#EFF6FF",
    borderColor: "#DBEAFE",
  },
  roomInfoStatCardPurple: {
    backgroundColor: "#FAF5FF",
    borderColor: "#F3E8FF",
  },
  roomInfoStatValue: {
    fontSize: 16,
    fontWeight: "900",
    color: "#1E293B",
    marginTop: 4,
  },
  roomInfoStatLabel: {
    fontSize: 9,
    fontWeight: "600",
    color: "#94A3B8",
    marginTop: 2,
  },
  roomInfoRulesCard: {
    backgroundColor: ROOM_COLORS.tint,
    borderRadius: 16,
    padding: 13,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: ROOM_COLORS.tint,
  },
  roomInfoRuleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  roomInfoRuleRowBorder: {
    borderTopWidth: 1,
    borderColor: "#EEF2F6",
  },
  roomInfoRuleIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  roomInfoRuleIconWrapActive: {
    backgroundColor: "#DCFCE7",
  },
  roomInfoRuleIconWrapInactive: {
    backgroundColor: "#FEF2F2",
  },
  roomInfoRuleLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  roomInfoRuleBadgeActive: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  roomInfoRuleBadgeInactive: {
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  roomInfoRuleBadgeTextActive: {
    fontSize: 10,
    fontWeight: "700",
    color: "#16A34A",
  },
  roomInfoRuleBadgeTextInactive: {
    fontSize: 10,
    fontWeight: "700",
    color: "#EF4444",
  },
  roomInfoCloseBtn: {
    backgroundColor: ROOM_COLORS.tint,
    paddingVertical: 12,
    borderRadius: 22,
    alignItems: "center",
    marginTop: 10,
    marginBottom: 2,
  },
  roomInfoCloseText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#475569",
  },
  liveStatsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    gap: 10,
  },
  liveInfoPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  liveInfoDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#22C55E",
  },
  liveInfoText: {
    fontSize: 12,
    fontWeight: "800",
    color: ROOM_COLORS.text,
  },
  liveMetaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#fff",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  liveMetaText: {
    fontSize: 12,
    fontWeight: "700",
    color: ROOM_COLORS.muted,
  },
  managerWrap: {
    marginBottom: 20,
    backgroundColor: ROOM_COLORS.stage,
  },
  managerRow: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  stageDecoration: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  stageOrbitOuter: {
    position: "absolute",
    right: -48,
    top: -65,
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
    borderColor: "#FFFFFF26",
  },
  stageOrbitInner: {
    position: "absolute",
    right: -26,
    top: -42,
    width: 146,
    height: 146,
    borderRadius: 73,
    borderWidth: 1,
    borderColor: "#FFFFFF30",
  },
  stageMeta: {
    flex: 1,
    minWidth: 0,
    gap: 3,
    paddingRight: 8,
  },
  hostVoiceStatus: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: "#5122183B",
  },
  hostVoiceStatusSpeaking: { backgroundColor: "#D9F2E6" },
  hostVoiceDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#2E775E" },
  hostVoiceText: { fontSize: 11, fontWeight: "600", color: "#FFF5EF", flexShrink: 1 },
  hostVoiceTextSpeaking: { color: "#205543" },
  staticManagerCard: {
    width: 90,
    alignItems: "center",
    justifyContent: "center",
  },
  staticManagerAvatarShell: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#E8AE9B",
  },
  staticManagerAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  staticManagerAvatarFallback: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#975749",
  },
  staticManagerAvatarInitials: {
    fontSize: 26,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  managerHaloCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginBottom: 20,
    alignItems: "center",
  },
  managerSectionLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#94A3B8",
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  managerSectionSub: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    color: ROOM_COLORS.muted,
    textAlign: "center",
  },
  managerName: {
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  managerBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 8,
    backgroundColor: "#FFFFFF1A",
  },
  managerBadgeText: {
    flexShrink: 1,
    color: "#FFE6DB",
    fontSize: 11,
    fontWeight: "700",
  },
  participantGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  hostAbsentBanner: {
    marginBottom: 14,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#FFF0E8",
    borderWidth: 1,
    borderColor: "#F2C3B0",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  hostAbsentText: {
    flex: 1,
    color: "#8A3F28",
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17,
  },
  hostAbsentTimer: {
    color: ROOM_COLORS.accent,
    fontSize: 16,
    fontWeight: "800",
    minWidth: 52,
    textAlign: "right",
  },

  card: {
    width: "31%",
    borderRadius: 16,
    backgroundColor: ROOM_COLORS.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ROOM_COLORS.border,
    alignItems: "center",
    paddingHorizontal: 5,
    paddingVertical: 7,
  },
  cardLarge: {
    width: 90,
    alignSelf: "center",
    backgroundColor: "transparent",
    borderWidth: 0,
    paddingVertical: 2,
  },

  activeBorder: { borderColor: "#000", borderWidth: 3 },
  cardSelf: {
    borderColor: "#D8A294",
  },

  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#A34A38CC",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  participantGhostBackground: {
    backgroundColor: ROOM_COLORS.stage,
  },
  participantGhostIcon: {
    width: "65%",
    height: "65%",
  },
  participantGhostIconInset: {
    width: 40,
    height: 40,
  },
  avatarIdle: {
    borderWidth: 1.5,
    borderColor: ROOM_COLORS.border,
  },
  avatarTalking: {
    borderWidth: 2,
    borderColor: "#2C917A",
  },
  avatarTalkingWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarSelf: {
    borderWidth: 3,
    borderColor: ROOM_COLORS.accent,
  },
  avatarWrapCard: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    width: 72,
    height: 72,
  },
  avatarWrapCardLarge: {
    width: 90,
    height: 90,
  },
  avatarLarge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: "#E8AE9B",
  },
  avatarPulseRing: {
    position: "absolute",
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    borderColor: "#2C917A",
  },
  avatarPulseRingLarge: {
    borderColor: "#B8F0D6",
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3,
  },

  speakingBadge: {
    position: "absolute",
    bottom: 1,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: "#D9F2E6",
  },
  speakingBadgeText: { color: "#205543", fontSize: 10, fontWeight: "700" },
  initials: { color: "#fff", fontWeight: "800", fontSize: 20 },
  participantNameRow: {
    flexDirection: "row",
    alignItems: "center",
    maxWidth: "100%",
  },
  participantNameLabel: { flexShrink: 1 },
  audienceNameRow: { marginTop: 5 },
  name: {
    fontSize: 11,
    fontWeight: "500",
    textAlign: "center",
    color: ROOM_COLORS.muted,
  },
  nameSelf: {
    color: ROOM_COLORS.accent,
    fontWeight: "700",
    fontSize: 12,
  },
  handRaisedBadge: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ROOM_COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  bottomDock: {
    flexShrink: 0,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ROOM_COLORS.border,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 8,
  },
  recentChatPreview: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: ROOM_COLORS.canvas,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ROOM_COLORS.border,
  },
  recentChatLines: { flex: 1, minWidth: 0, gap: 5 },
  recentChatRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  recentChatAvatar: { width: 26, height: 26, borderRadius: 13, backgroundColor: ROOM_COLORS.clayWash },
  recentChatCopy: { flex: 1, minWidth: 0 },
  recentChatLine: { color: ROOM_COLORS.muted, fontSize: 12 },
  recentChatSender: { color: ROOM_COLORS.text, fontSize: 12, fontWeight: "700" },
  managementToggle: { backgroundColor: ROOM_COLORS.clayWash },
  managementToggleActive: {
    backgroundColor: "#F1D4C9",
  },
  managementToggleText: {
    flexShrink: 1,
    color: ROOM_COLORS.action,
    fontSize: 11,
    fontWeight: "700",
  },
  managementCount: {
    backgroundColor: ROOM_COLORS.action,
    color: "#FFFFFF",
    borderRadius: 8,
    overflow: "hidden",
    paddingHorizontal: 7,
    paddingVertical: 3,
    fontSize: 11,
    fontWeight: "800",
  },
  bottomActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  bottomActionsScroll: {
    flexGrow: 0,
  },
  adminToolsStack: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ROOM_COLORS.border,
    backgroundColor: ROOM_COLORS.sheet,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
  },
  managementScroll: {
    flexGrow: 0,
    maxHeight: 204,
  },
  managementGrid: {
    gap: 6,
  },
  managementRow: {
    flexDirection: "row",
    gap: 6,
  },
  adminToolBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: ROOM_COLORS.canvas,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ROOM_COLORS.border,
    paddingHorizontal: 7,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  adminRequests: { backgroundColor: ROOM_COLORS.clayWash, borderColor: "#EED8CF" },
  adminActivities: { backgroundColor: ROOM_COLORS.sageWash, borderColor: "#DCE9E2" },
  adminCommunity: { backgroundColor: ROOM_COLORS.roseWash, borderColor: "#EBDDE4" },
  adminToolIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFFB3",
  },
  adminToolText: {
    flex: 1,
    color: ROOM_COLORS.text,
    fontSize: 12,
    fontWeight: "600",
  },
  adminToolBadge: {
    position: "absolute",
    top: -7,
    right: -1,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: ROOM_COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  adminToolBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
  },
  bottomActionChip: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: ROOM_COLORS.canvas,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    position: "relative",
  },
  bottomActionChipStatic: {
    flexGrow: 1,
  },
  bottomActionChipDisabled: {
    backgroundColor: "#F5F4F3",
  },
  bottomActionIconBubble: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomActionText: {
    color: "#533B34",
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "700",
  },
  composerRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
  },
  dockAction: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 13,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  chatAction: { backgroundColor: ROOM_COLORS.stage },
  composerChatIcon: {
    position: "relative",
  },
  chatActionLabel: {
    flexShrink: 1,
    fontSize: 11,
    color: "#FFFFFF",
    fontWeight: "700",
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: ROOM_COLORS.scrim,
  },
  inviteSheet: {
    ...ROOM_SHEET,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 20,
    minHeight: "62%",
    maxHeight: "78%",
  },
  sheetHandle: {
    alignSelf: "center",
    width: 44,
    height: 5,
    borderRadius: 999,
    backgroundColor: ROOM_COLORS.handle,
    marginBottom: 14,
  },
  inviteSheetSub: {
    marginTop: 6,
    fontSize: 13,
    color: ROOM_COLORS.muted,
    lineHeight: 19,
    marginBottom: 14,
  },
  inviteErrorText: {
    marginTop: 10,
    color: "#DC2626",
    fontSize: 12,
    fontWeight: "600",
  },
  inviteListLabel: {
    marginTop: 14,
    color: ROOM_COLORS.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  inviteListContent: {
    paddingTop: 12,
    paddingBottom: 14,
    gap: 10,
  },
  inviteEmptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 42,
    paddingHorizontal: 20,
   ...EMPTY_LAYOUT },
  inviteEmptyTitle: {
    marginTop: 12,
    fontSize: 15,
    fontWeight: "700",
    color: ROOM_COLORS.muted,
    textAlign: "center",
   ...EMPTY_TITLE },
  inviteEmptyText: {
    marginTop: 6,
    fontSize: 13,
    color: "#94A3B8",
    textAlign: "center",
    lineHeight: 19,
   ...EMPTY_DESCRIPTION },
  inviteUserCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#A34A380D",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inviteUserMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingRight: 10,
  },
  inviteAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
  },
  inviteAvatarImage: {
    width: "100%",
    height: "100%",
  },
  inviteAvatarInitials: {
    fontSize: 17,
    fontWeight: "800",
  },
  inviteMeta: {
    flex: 1,
  },
  inviteName: {
    fontSize: 14,
    fontWeight: "800",
    color: ROOM_COLORS.text,
  },
  inviteUsername: {
    marginTop: 3,
    fontSize: 12,
    color: "#94A3B8",
    fontWeight: "600",
  },
  inviteBtn: {
    minWidth: 82,
    height: 38,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: ROOM_COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  inviteBtnSending: {
    backgroundColor: "#D9A08F",
  },
  inviteBtnSent: {
    backgroundColor: "#E8F9EE",
    borderWidth: 1,
    borderColor: "#B8E7C8",
  },
  inviteBtnText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "800",
  },
  inviteBtnTextSent: {
    color: "#22C55E",
  },
  composerUnreadBadge: {
    position: "absolute",
    top: -8,
    right: -8,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 999,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#fff",
  },
  composerUnreadBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "800",
  },
  micActionActive: { backgroundColor: ROOM_COLORS.sageWash },
  micActionMuted: { backgroundColor: "#F4F0ED" },
  micActionCopy: { flexShrink: 1 },
  micActionLabel: { fontSize: 11, fontWeight: "700", color: "#493B37" },
  micActionDetail: { fontSize: 10, fontWeight: "500", color: "#69544E" },
  micActionLabelActive: { color: "#24604C" },

  // CHAT PANEL
  chatPanel: {
    position: "absolute",
    top: 0,
    right: 0,
    width: "100%",
    height: "100%",
    backgroundColor: "#fff",
    zIndex: 99,
  },

  chatBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: ROOM_COLORS.scrim,
  },
  chatBackdropPress: {
    flex: 1,
  },
  chatSheet: {
    ...ROOM_SHEET,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    height: "88%",
    paddingTop: 10,
    overflow: "hidden",
  },
  chatContentWrap: {
    flex: 1,
    minHeight: 0,
    backgroundColor: ROOM_COLORS.sheet,
    paddingTop: 12,
  },
  donationSheet: {
    ...ROOM_SHEET,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  donationAmounts: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  donationAmountBtn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: ROOM_COLORS.border,
    backgroundColor: "#fff",
    alignItems: "center",
  },
  donationAmountBtnActive: {
    borderColor: ROOM_COLORS.accent,
    backgroundColor: "#FFF7F4",
  },
  donationCoinBadge: {
    width: 84,
    height: 84,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ROOM_COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
    overflow: "hidden",
    shadowColor: ROOM_COLORS.text,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  donationCoinBadgeActive: {
    transform: [{ scale: 1.04 }],
    borderColor: ROOM_COLORS.accent,
    shadowOpacity: 0.14,
  },
  donationCoinImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "#FFFFFF",
  },
  donationAmountText: {
    fontSize: 16,
    fontWeight: "800",
    color: ROOM_COLORS.text,
    fontFamily: Platform.OS === "ios" ? "Comic Sans MS" : "cursive",
  },
  donationAmountTextActive: {
    color: ROOM_COLORS.accent,
  },
  donationAmountSubtext: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: "700",
    color: ROOM_COLORS.muted,
    fontFamily: Platform.OS === "ios" ? "Comic Sans MS" : "cursive",
  },
  donationAmountSubtextActive: {
    color: ROOM_COLORS.accent,
  },
  donationInput: {
    height: 52,
    borderRadius: 16,
    backgroundColor: ROOM_COLORS.tint,
    paddingHorizontal: 16,
    marginBottom: 18,
    fontSize: 14,
    fontWeight: "600",
    color: ROOM_COLORS.text,
  },
  donationHistorySheet: {
    ...ROOM_SHEET,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: "72%",
  },
  donationHistoryContent: {
    paddingBottom: 12,
    gap: 12,
  },
  donationHistoryEmptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 42,
    paddingHorizontal: 18,
   ...EMPTY_LAYOUT },
  donationHistoryEmptyTitle: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: "800",
    color: ROOM_COLORS.text,
    textAlign: "center",
   ...EMPTY_TITLE },
  donationHistoryEmptyText: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    color: ROOM_COLORS.muted,
    textAlign: "center",
   ...EMPTY_DESCRIPTION },
  donationHistoryCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: ROOM_COLORS.border,
    backgroundColor: "#fff",
  },
  donationHistoryAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  donationHistoryAvatarText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#10B981",
  },
  donationHistoryAvatarImage: {
    width: "100%",
    height: "100%",
    borderRadius: 24,
  },
  donationHistoryMeta: {
    flex: 1,
    paddingRight: 12,
  },
  donationHistoryName: {
    fontSize: 14,
    fontWeight: "800",
    color: ROOM_COLORS.text,
  },
  donationHistoryRoom: {
    marginTop: 3,
    fontSize: 12,
    fontWeight: "600",
    color: ROOM_COLORS.muted,
  },
  donationHistoryDate: {
    marginTop: 5,
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "600",
  },
  donationHistoryAmountWrap: {
    alignItems: "flex-end",
    justifyContent: "center",
  },
  donationHistoryAmount: {
    fontSize: 15,
    fontWeight: "800",
    color: "#10B981",
  },

  chatStartChip: {
    alignSelf: "center",
    backgroundColor: "#F3EBE6",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 12,
  },
  chatStartChipText: {
    color: "#6b7280",
    fontSize: 14,
    fontWeight: "600",
  },
  chatListContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 12,
    flexGrow: 1,
  },
  chatList: {
    flex: 1,
  },

  msgRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
  },

  msgAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#A34A3818",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },

  msgAvatarImage: { width: 32, height: 32, borderRadius: 16 },

  msgInitials: { color: ROOM_COLORS.accent, fontWeight: "800", fontSize: 11 },

  msgName: {
    fontWeight: "700",
    fontSize: 11,
    color: ROOM_COLORS.muted,
    marginBottom: 5,
  },
  msgBubble: {
    backgroundColor: "#FFFFFF",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ROOM_COLORS.border,
    borderRadius: 18,
    borderTopLeftRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    maxWidth: "94%",
  },
  msgTime: {
    fontWeight: "400",
    fontSize: 10,
    color: ROOM_COLORS.muted,
    marginTop: 4,
    marginLeft: 4,
  },
  msgText: { color: ROOM_COLORS.text, fontSize: 14, lineHeight: 21 },
  mineWrap: {
    alignItems: "flex-end",
    marginTop: 2,
  },
  mineBubble: {
    maxWidth: "76%",
    backgroundColor: ROOM_COLORS.clayWash,
    borderRadius: 20,
    borderTopRightRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  mineText: {
    color: ROOM_COLORS.text,
    fontSize: 14,
    lineHeight: 21,
  },
  mineTime: {
    marginTop: 4,
    marginRight: 2,
    color: ROOM_COLORS.muted,
    fontSize: 10,
  },
  chatSystemWrap: {
    alignItems: "center",
    marginVertical: 4,
  },
  chatSystemBubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  chatSystemBubbleDonate: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  chatSystemText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#3B82F6",
  },
  chatSystemTextDonate: {
    color: "#EF4444",
  },
  chatSystemTime: {
    fontSize: 10,
    color: ROOM_COLORS.muted,
    marginTop: 4,
  },

  sendBar: {
    flexShrink: 0,
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
    alignItems: "center",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: ROOM_COLORS.border,
    backgroundColor: "#fff",
  },

  chatInput: {
    minHeight: 48,
    color: ROOM_COLORS.text,
    backgroundColor: "#F3EBE6",
    borderRadius: 16,
    paddingHorizontal: 14,
    flex: 1,
  },
  chatSendFab: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ROOM_COLORS.accent,
  },

  chatSendInactive: { opacity: 0.5 },

  // POLL MODAL
  pollOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    width: Dimensions.get("window").width,
    height: Dimensions.get("window").height,
    justifyContent: "flex-end",
    zIndex: 200,
  },

  pollBackground: {
    ...StyleSheet.absoluteFill,
    backgroundColor: ROOM_COLORS.scrim,
  },

  pollCard: {
    ...ROOM_SHEET,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    padding: 22,
    maxHeight: 520,
    bottom: 0,
    position: "absolute",
  },


  pollTag: {
    fontSize: 14,
    fontWeight: "700",
    color: ROOM_COLORS.accent,
  },

  pollTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 20,
    lineHeight: 24,
    color: ROOM_COLORS.text,
  },

  pollOptionCard: {
    position: "relative",
    overflow: "hidden",
    marginBottom: 10,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ROOM_COLORS.border,
    backgroundColor: ROOM_COLORS.surface,
  },
  pollOptionCardActive: {
    borderColor: ROOM_COLORS.accent,
    backgroundColor: "#fff",
  },
  pollOptionFill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 14,
  },
  pollOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  pollOptionLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  pollRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#D1D5DB",
  },

  optionLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: ROOM_COLORS.text,
  },
  pollResultMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pollVotesText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#94A3B8",
  },
  pollPercentText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#94A3B8",
  },
  pollPercentTextActive: {
    color: ROOM_COLORS.accent,
  },

  totalVotes: {
    textAlign: "center",
    color: "#94A3B8",
    marginTop: 14,
    fontSize: 11,
    fontWeight: "500",
  },

  sendVoteBtn: {
    backgroundColor: ROOM_COLORS.accent,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 16,
  },

  sendVoteText: {
    textAlign: "center",
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  endSurveyBtn: {
    backgroundColor: "#FFF1EE",
    borderWidth: 1,
    borderColor: "#F4C9C1",
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  endSurveyBtnText: {
    color: "#C96B5C",
    fontSize: 15,
    fontWeight: "800",
  },
  emptyPollWrap: {
    alignItems: "center",
    paddingVertical: 40,
   ...EMPTY_LAYOUT },
  emptyPollText: {
    marginTop: 12,
    fontSize: 15,
    fontWeight: "600",
    color: "#94A3B8",
   ...EMPTY_DESCRIPTION },
  questionOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    justifyContent: "flex-end",
    alignItems: "stretch",
    zIndex: 300,

    padding: 0, paddingHorizontal: 0, paddingBottom: 0, backgroundColor: ROOM_COLORS.scrim,
  },

  questionBg: {
    ...StyleSheet.absoluteFill,
    backgroundColor: ROOM_COLORS.scrim,
    left: 0,
    top: 0,
  },

  questionCard: {
    ...ROOM_SHEET,
    width: "85%",
    borderRadius: 18,
    padding: 20,
  },

  questionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 10,
  },

  questionInput: {
    height: 90,
    backgroundColor: "#f1f1f1",
    borderRadius: 12,
    padding: 12,
    textAlignVertical: "top",
  },

  questionSendBtn: {
    backgroundColor: "#4A7F55",
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 14,
  },

  questionSendText: {
    textAlign: "center",
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  questionCardFixed: {
    ...ROOM_SHEET,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    padding: 22,
    height: "50%",
  },
  questionFeedScroll: {
    flex: 1,
  },

  questionInputFixed: {
    flex: 1,
    fontSize: 14,
    color: ROOM_COLORS.text,
    fontWeight: "500",
  },
  questionFeedList: {
    paddingTop: 8,
    paddingBottom: 12,
    gap: 14,
  },
  questionMineWrap: {
    alignItems: "flex-end",
    gap: 4,
  },
  questionMineLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: ROOM_COLORS.accent,
    marginRight: 8,
    letterSpacing: 0.5,
  },
  questionMineBubble: {
    maxWidth: "85%",
    backgroundColor: ROOM_COLORS.accent,
    padding: 14,
    borderRadius: 20,
    borderTopRightRadius: 4,
  },
  questionMineText: {
    fontSize: 14,
    color: "#fff",
    lineHeight: 21,
    fontWeight: "500",
  },
  questionOtherWrap: {
    gap: 4,
  },
  questionOtherLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94A3B8",
    marginLeft: 8,
    letterSpacing: 0.5,
  },
  questionOtherBubble: {
    maxWidth: "85%",
    backgroundColor: ROOM_COLORS.canvas,
    padding: 14,
    borderRadius: 20,
    borderTopLeftRadius: 4,
    borderWidth: 1,
    borderColor: ROOM_COLORS.tint,
  },
  questionOtherText: {
    fontSize: 14,
    color: ROOM_COLORS.text,
    lineHeight: 21,
  },
  questionInputBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ROOM_COLORS.canvas,
    borderRadius: 20,
    paddingLeft: 18,
    paddingRight: 5,
    height: 52,
    borderTopWidth: 1,
    borderTopColor: ROOM_COLORS.canvas,
  },
  questionSendFab: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: ROOM_COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  questionSendFabDisabled: {
    backgroundColor: "#CBD5E1",
  },
  questionMsgBox: {
    backgroundColor: "#FFF7E6",
    borderLeftWidth: 5,
    borderLeftColor: "#FF9800",
    marginHorizontal: 16,
    marginVertical: 8,
    padding: 14,
    borderRadius: 12,
  },

  questionBadge: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FF9800",
    marginBottom: 4,
  },

  questionSender: {
    fontWeight: "700",
    marginBottom: 4,
    color: "#333",
  },

  questionText: {
    fontSize: 15,
    color: "#444",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: ROOM_COLORS.scrim,
    justifyContent: "flex-end",
    alignItems: "stretch",

    padding: 0, paddingHorizontal: 0, paddingBottom: 0,
  },

  modalCard: {
    ...ROOM_SHEET,
    width: "100%",
    maxHeight: "88%",
    padding: 18,

    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0,
    shadowRadius: 16,
    elevation: 0,

    maxWidth: 560, alignSelf: "center", paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0,
  },

  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#222",
  },

  badge: {
    backgroundColor: "#ef4345",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    minWidth: 22,
    alignItems: "center",
  },

  badgeText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 12,
  },

  emptyState: {
    alignItems: "center",
    paddingVertical: 40,
   ...EMPTY_LAYOUT },

  emptyText: {
    marginTop: 12,
    color: "#888",
    fontSize: 15,
   ...EMPTY_DESCRIPTION },

  requestCard: {
    backgroundColor: ROOM_COLORS.surface,
    borderColor: ROOM_COLORS.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },

  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  avatarMic: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: ROOM_COLORS.accent,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },

  avatarMicImage: {
    width: "100%",
    height: "100%",
    borderRadius: 21,
  },

  requestGhostAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },

  requestGhostImage: {
    width: 23,
    height: 23,
  },

  avatarText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
  },

  username: {
    fontWeight: "700",
    fontSize: 15,
    color: "#222",
  },

  subText: {
    fontSize: 13,
    color: "#666",
    marginTop: 2,
  },

  actionRow: {
    flexDirection: "row",
    marginTop: 14,
    gap: 10,
  },
  requestLoadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    marginBottom: -2,
  },
  requestLoadingText: {
    fontSize: 13,
    fontWeight: "700",
    color: ROOM_COLORS.accent,
  },
  requestBtnDisabled: {
    opacity: 0.55,
  },

  approveBtn: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#2F613F",
    paddingVertical: 12,
    borderRadius: 12,
  },

  rejectBtn: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#D9534F",
    paddingVertical: 12,
    borderRadius: 12,
  },
  approveForeverBtnInline: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#CFE5D6",
    backgroundColor: "#F3FBF5",
    paddingVertical: 12,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  approveForeverInlineText: {
    color: "#2F613F",
    fontWeight: "700",
    fontSize: 14,
  },

  btnText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
  btnTextUserModal: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  overlay: {
    flex: 1,
    backgroundColor: ROOM_COLORS.scrim,
    justifyContent: "flex-end",
    alignItems: "stretch",

    padding: 0, paddingHorizontal: 0, paddingBottom: 0,
  },

  participantheader: {
    alignItems: "center",
    marginBottom: 22,
    paddingTop: 8,
  },

  participantavatarShell: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: "#FFF1EC",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    position: "relative",
  },
  participantusername: {
    fontSize: 20,
    fontWeight: "800",
    color: ROOM_COLORS.text,
    textAlign: "center",
  },

  participantavatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: ROOM_COLORS.accent,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  participantAvatarImage: {
    width: "100%",
    height: "100%",
    borderRadius: 32,
  },
  participantAvatarText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 24,
  },
  participantStatusDot: {
    position: "absolute",
    right: 8,
    bottom: 8,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#22C55E",
    borderWidth: 2,
    borderColor: "#fff",
  },
  participantEyebrow: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: ROOM_COLORS.accent,
    marginBottom: 6,
  },
  participantSubtext: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: ROOM_COLORS.muted,
    textAlign: "center",
    paddingHorizontal: 10,
  },

  participantcard: {
    ...ROOM_SHEET,
    width: "100%",
    padding: 24,
    shadowColor: "#000",
    shadowOpacity: 0,
    shadowRadius: 20,
    elevation: 0,

    maxWidth: 560, maxHeight: "88%", alignSelf: "center", paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0,
  },

  actionMute: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ROOM_COLORS.canvas,
    paddingVertical: 15,
    paddingHorizontal: 14,
    borderRadius: 18,
    marginBottom: 12,
    gap: 12,
  },

  actionKick: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    paddingVertical: 15,
    paddingHorizontal: 14,
    borderRadius: 18,
    gap: 12,
  },
  redListAction: {
    marginTop: 2,
    marginBottom: 12,
  },

  actionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ROOM_COLORS.tint,
    alignItems: "center",
    justifyContent: "center",
  },
  actionIconWrapDanger: {
    backgroundColor: "#FEE2E2",
  },
  redListActionIconWrap: {
    backgroundColor: "#FEE2E2",
  },
  actionCopy: {
    flex: 1,
  },
  actionTitle: {
    color: ROOM_COLORS.text,
    fontSize: 15,
    fontWeight: "700",
  },
  redListActionTitle: {
    color: "#B91C1C",
  },
  actionCaption: {
    marginTop: 2,
    color: ROOM_COLORS.muted,
    fontSize: 12,
    fontWeight: "500",
  },
  reportOverlay: {
    flex: 1,
    backgroundColor: ROOM_COLORS.scrim,
    justifyContent: "flex-end",
    alignItems: "stretch",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0,
  },
  reportKeyboardWrap: {
    flex: 1,
  },
  reportCard: {
    ...ROOM_SHEET,
    width: "100%",
    maxWidth: 560,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: "88%",
    shadowColor: "#000",
    shadowOpacity: 0,
    shadowRadius: 20,
    elevation: 0,

    alignSelf: "center", paddingBottom: 36, marginBottom: 0,
  },
  crisisLabel: { fontSize: 13, fontWeight: "700", color: "#51392D", marginTop: 12, marginBottom: 6 },
  reportText: {
    fontSize: 13,
    lineHeight: 20,
    color: ROOM_COLORS.muted,
    marginBottom: 14,
  },
  reportInput: {
    minHeight: 118,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: ROOM_COLORS.tint,
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: ROOM_COLORS.text,
    fontSize: 14,
    textAlignVertical: "top",
  },
  reportActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  reportCancel: {
    flex: 1,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  reportCancelText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#4B5563",
  },
  reportSend: {
    flex: 1,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  redListSubmitBtn: {
    backgroundColor: "#B91C1C",
  },
  reportSendText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
  },

  cancel: {
    marginTop: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 42,
  },

  cancelText: {
    color: ROOM_COLORS.muted,
    fontSize: 14,
    fontWeight: "700",
  },
  emptyStateContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
   ...EMPTY_LAYOUT },

  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#f3b8aa",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
   ...EMPTY_LAYOUT },

  emptyTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#000",
    marginBottom: 6,
   ...EMPTY_TITLE },

  emptyDesc: {
    fontSize: 14,
    color: "#555",
    textAlign: "center",
    marginBottom: 20,
   ...EMPTY_DESCRIPTION },

  emptyButton: {
    backgroundColor: ROOM_COLORS.accent,
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 24,
  },

  emptyButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  wrapper: {
    position: "relative",
    padding: 4,
  },
  badge2: {
    position: "absolute",
    top: -4,
    right: -6,
    backgroundColor: ROOM_COLORS.accent,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText2: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "bold",
  },
  micBadge: {
    position: "absolute",
    top: -6,
    right: -6,
    backgroundColor: ROOM_COLORS.accent,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  micBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "bold",
  },
  paymentModalContainer: {
    flex: 1,
    backgroundColor: ROOM_COLORS.sheet,
  },
  paymentModalHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F3E7E3",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  paymentModalCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ROOM_COLORS.tint,
    alignItems: "center",
    justifyContent: "center",
  },
  paymentModalTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: ROOM_COLORS.text,
  },
  paymentModalSpacer: {
    width: 44,
  },
  paymentWebLoading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  paymentWebLoadingText: {
    marginTop: 12,
    fontSize: 14,
    color: ROOM_COLORS.muted,
    fontWeight: "600",
  },
  paymentStatusOverlay: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 24,
    backgroundColor: "rgba(15,23,42,0.9)",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  paymentStatusOverlayText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
});
