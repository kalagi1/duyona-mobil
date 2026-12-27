import { formFieldStyle } from "../src/theme/formInput";
import AppHeader from "../components/AppHeader";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { Feather, Ionicons } from "@expo/vector-icons";
import {
  AudioSession,
  LiveKitRoom,
  VideoTrack,
  useParticipant,
  useRoomContext,
  useTracks,
} from "@livekit/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { router, useLocalSearchParams } from "expo-router";
import { RoomEvent, Track } from "livekit-client";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Dimensions, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View, ScrollView, Image } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { Swipeable } from "react-native-gesture-handler";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import apiClient from "../src/lib/apiClient";
import { fileToBase64DataUri, postWithMediaFallback } from "../src/lib/mediaUpload";
import AppAlert from "../components/AppAlert";
import AvatarWithFallback from "../components/AvatarWithFallback";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as WebBrowser from "expo-web-browser";
import { API_CONFIG } from "../src/config/api";
import { getAblyClient } from "../src/services/ablyClient";
import { ensureLivekitPermissions } from "../src/lib/livekitPermissions";

const DEFAULT_WS = "https://duyona-ia8oh2zl.livekit.cloud";
const PRIMARY = "#A34A38";
const { height: SCREEN_HEIGHT } = Dimensions.get("window");
const IS_IOS_SIMULATOR = Platform.OS === "ios" && !Constants.isDevice;

const toMediaUrl = (raw) => {
  if (!raw) return null;
  const value = String(raw);
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  const baseUrl = String(API_CONFIG.FRONT_URL || "").replace(/\/+$/, "/");
  if (value.startsWith("/storage/") || value.startsWith("storage/")) {
    return `${baseUrl}${value.replace(/^\/+/, "")}`;
  }
  if (value.startsWith("/")) {
    return `${baseUrl}${value.replace(/^\/+/, "")}`;
  }
  return `${baseUrl}storage/${value.replace(/^\/+/, "")}`;
};

const formatSafeDateTime = (value) => {
  if (!value) return "";
  const normalizedValue =
    typeof value === "number"
      ? value < 1e12
        ? value * 1000
        : value
      : typeof value === "string" && /^\d+$/.test(value.trim())
        ? Number(value.trim()) < 1e12
          ? Number(value.trim()) * 1000
          : Number(value.trim())
        : value;
  const date = new Date(normalizedValue);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("tr-TR");
};

const toIterableList = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value.values === "function") return Array.from(value.values());
  if (typeof value.forEach === "function") {
    const items = [];
    value.forEach((item) => items.push(item));
    return items;
  }
  return [];
};

const normalizeAppointmentNote = (item = {}) => {
  const nestedNote =
    item?.note && typeof item.note === "object" ? item.note : null;
  const nestedMeta =
    item?.pivot && typeof item.pivot === "object" ? item.pivot : null;
  const titleText =
    item?.baslik ||
    nestedNote?.baslik ||
    item?.title ||
    nestedNote?.title ||
    "";
  const contentText = item?.icerik || nestedNote?.icerik || null;
  const noteText =
    contentText ||
    (typeof item?.note === "string" ? item.note : null) ||
    nestedNote?.note ||
    nestedNote?.content ||
    nestedNote?.description ||
    nestedNote?.text ||
    nestedNote?.body ||
    item?.content ||
    item?.description ||
    item?.text ||
    item?.body ||
    item?.message ||
    titleText ||
    "";

  return {
    ...item,
    id: String(item?.id || item?.note_id || `${Date.now()}-${Math.random()}`),
    note: String(noteText || ""),
    title: String(titleText || ""),
    created_at:
      item?.tarih ||
      nestedNote?.tarih ||
      item?.date ||
      nestedNote?.date ||
      item?.display_date ||
      nestedNote?.display_date ||
      item?.formatted_date ||
      nestedNote?.formatted_date ||
      item?.created_date ||
      nestedNote?.created_date ||
      item?.inserted_at ||
      nestedNote?.inserted_at ||
      item?.time ||
      nestedNote?.time ||
      item?.note_date ||
      nestedNote?.note_date ||
      item?.datetime ||
      nestedNote?.datetime ||
      item?.timestamp ||
      nestedNote?.timestamp ||
      item?.created_at ||
      item?.createdAt ||
      nestedNote?.created_at ||
      nestedNote?.createdAt ||
      nestedMeta?.created_at ||
      nestedMeta?.createdAt ||
      item?.updated_at ||
      item?.updatedAt ||
      nestedMeta?.updated_at ||
      nestedMeta?.updatedAt ||
      new Date().toISOString(),
  };
};

const normalizeAppointmentTask = (item = {}) => {
  const nestedTask =
    item?.task && typeof item.task === "object" ? item.task : null;
  return {
    ...item,
    id: String(item?.id || item?.task_id || `${Date.now()}-${Math.random()}`),
    title: String(
      item?.title ||
        item?.name ||
        item?.task_title ||
        nestedTask?.title ||
        nestedTask?.name ||
        nestedTask?.task_title ||
        "",
    ),
    description: String(
      item?.description ||
        item?.content ||
        item?.task_description ||
        nestedTask?.description ||
        nestedTask?.content ||
        nestedTask?.task_description ||
        "",
    ),
    frequency: String(
      item?.frequency || item?.repeat_type || "daily",
    ).toLowerCase(),
    completions: Array.isArray(item?.completions) ? item.completions : [],
    created_at:
      item?.created_at ||
      item?.createdAt ||
      nestedTask?.created_at ||
      nestedTask?.createdAt ||
      item?.updated_at ||
      item?.updatedAt ||
      null,
  };
};

export default function VideoCallScreen() {
  const params = useLocalSearchParams();
  const appointmentId = params?.appointment_id
    ? String(params.appointment_id)
    : null;
  const [token, setToken] = useState(null);
  const [username, setUsername] = useState(null);
  const [wsUrl, setWsUrl] = useState(DEFAULT_WS);
  const [user, setUser] = useState(null);
  const [appointment, setAppointment] = useState(null);
  const [alert, setAlert] = useState({
    visible: false,
    title: "",
    message: "",
  });
  const [tokenLoading, setTokenLoading] = useState(false);
  const [permissionChecked, setPermissionChecked] = useState(
    Platform.OS !== "android",
  );
  const [permissionsReady, setPermissionsReady] = useState(
    Platform.OS !== "android",
  );
  const shouldEnableVideo = !IS_IOS_SIMULATOR;

  const requestPermissions = async () => {
    const ok = await ensureLivekitPermissions({
      camera: shouldEnableVideo,
      microphone: true,
    });
    setPermissionChecked(true);
    setPermissionsReady(ok);
    if (!ok) {
      setAlert({
        visible: true,
        title: "İzin Gerekli",
        message: shouldEnableVideo
          ? "Görüntülü randevu için kamera ve mikrofon izni vermelisin."
          : "Seansa katılmak için mikrofon izni vermelisin.",
      });
    }
    return ok;
  };

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem("user")
      .then((u) => {
        if (!mounted || !u) return;
        try {
          const parsed = JSON.parse(u);
          const nextUsername =
            parsed?.username ||
            parsed?.name ||
            parsed?.full_name ||
            "Kullanıcı";
          setUsername(String(nextUsername));
          setUser(parsed);
        } catch {
          setUsername("Kullanıcı");
          setUser(null);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setUsername("Kullanıcı");
        setUser(null);
      });
    return () => {
      mounted = false;
    };
  }, [shouldEnableVideo]);

  useEffect(() => {
    requestPermissions();
  }, []);

  useEffect(() => {
    if (!permissionsReady) return;
    AudioSession.startAudioSession();
    return () => AudioSession.stopAudioSession();
  }, [permissionsReady]);

  useEffect(() => {
    if (!username || !appointmentId) return;
    if (!permissionsReady) return;

    setToken(null);
    setTokenLoading(true);
    apiClient
      .post(`/rooms/token`, {
        room_id: `appointment-${appointmentId}`,
        display_name: username,
      })
      .then((res) => {
        setToken(res?.data?.token || null);
        setWsUrl(res?.data?.ws_url || DEFAULT_WS);
        if (!res?.data?.token) {
          setAlert({
            visible: true,
            title: "Görüşme Başlatılamadı",
            message: "Görüşme odası için bağlantı bilgisi alınamadı.",
          });
        }
      })
      .catch(() => {
        setAlert({
          visible: true,
          title: "Görüşme Başlatılamadı",
          message: "Seans odasına bağlanırken bir sorun oluştu.",
        });
      })
      .finally(() => setTokenLoading(false));
  }, [username, appointmentId, permissionsReady]);

  useEffect(() => {
    if (!appointmentId) return;
    apiClient
      .get(`/appointments/${appointmentId}`)
      .then((res) => setAppointment(res.data))
      .catch(() => setAppointment(null));
  }, [appointmentId]);

  if (!permissionChecked) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={styles.permissionScreen}>
        <ActivityIndicator color={PRIMARY} size="small" />
        <Text style={styles.permissionTitle}>İzin kontrol ediliyor...</Text>
      </SafeAreaView>
    );
  }

  if (!permissionsReady) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={styles.permissionScreen}>
        <Text style={styles.permissionTitle}>
          Kamera ve mikrofon izni gerekli
        </Text>
        <TouchableOpacity
          style={styles.permissionBtn}
          onPress={requestPermissions}
        >
          <Text style={styles.permissionBtnText}>Devam Et</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.permissionSecondaryBtn} onPress={() => router.back()}>
          <Text style={styles.permissionSecondaryText}>Vazgeç</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (!appointmentId) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={styles.permissionScreen}>
        <Text style={styles.permissionTitle}>
          Geçerli bir randevu bulunamadı
        </Text>
        <TouchableOpacity
          style={styles.permissionBtn}
          onPress={() => router.back()}
        >
          <Text style={styles.permissionBtnText}>Geri Dön</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (!token) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={styles.permissionScreen}>
        <ActivityIndicator color={PRIMARY} size="small" />
        <Text style={styles.permissionTitle}>
          {tokenLoading ? "Seans hazırlanıyor..." : "Seans odası yükleniyor..."}
        </Text>
        <AppAlert
          visible={alert.visible}
          title={alert.title}
          message={alert.message}
          onClose={() => {
            setAlert({ visible: false, title: "", message: "" });
            router.back();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <LiveKitRoom
        serverUrl={wsUrl}
        token={token}
        connect
        audio
        video={shouldEnableVideo}
        connectOptions={{ autoSubscribe: true }}
        style={{ flex: 1, backgroundColor: "#000" }}
      >
        <RoomView shouldEnableVideo={shouldEnableVideo} />
        <OverlayUI
          user={user}
          appointment={appointment}
          appointmentId={appointmentId}
          setAppointment={setAppointment}
          shouldEnableVideo={shouldEnableVideo}
        />
      </LiveKitRoom>
      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => setAlert({ visible: false, title: "", message: "" })}
      />
    </View>
  );
}

const RoomView = ({ shouldEnableVideo }) => {
  const room = useRoomContext();
  const { cameraPublication: localCameraPublication } = useParticipant(
    room.localParticipant,
  );
  const cameraTracks = useTracks([Track.Source.Camera], {
    onlySubscribed: false,
  });
  const screenTracks = useTracks([Track.Source.ScreenShare], {
    onlySubscribed: false,
  });
  const remoteParticipants = toIterableList(room?.remoteParticipants);
  const remoteParticipant = remoteParticipants[0] || null;
  const remoteScreenTrack = screenTracks.find(
    (t) =>
      !t.participant.isLocal && t.publication?.track && !t.publication?.isMuted,
  );
  const remoteCameraTrack = cameraTracks.find(
    (t) =>
      !t.participant.isLocal && t.publication?.track && !t.publication?.isMuted,
  );
  const localTrack = cameraTracks.find(
    (t) => t.participant.isLocal && t.publication?.track,
  );
  const localPublicationTrackRef = useMemo(() => {
    if (!room?.localParticipant || !localCameraPublication?.track) return null;
    return {
      participant: room.localParticipant,
      publication: localCameraPublication,
      source: Track.Source.Camera,
    };
  }, [localCameraPublication, room]);
  const [stableLocalTrack, setStableLocalTrack] = useState(null);
  const activeLocalTrack = useMemo(() => {
    if (
      localPublicationTrackRef?.publication?.track &&
      !localPublicationTrackRef?.publication?.isMuted
    ) {
      return localPublicationTrackRef;
    }
    if (localTrack?.publication?.track && !localTrack?.publication?.isMuted) {
      return localTrack;
    }
    return null;
  }, [localPublicationTrackRef, localTrack]);
  const remoteTrack = remoteScreenTrack || remoteCameraTrack || null;
  const [tick, setTick] = useState(0);
  const [lastKnownRemoteParticipant, setLastKnownRemoteParticipant] =
    useState(null);

  const displayRemoteParticipant =
    remoteParticipant || lastKnownRemoteParticipant || null;
  const rememberRemoteParticipant = (participant) => {
    if (!participant || participant?.isLocal) return;
    setLastKnownRemoteParticipant(participant);
  };

  useEffect(() => {
    if (activeLocalTrack?.publication?.track) {
      setStableLocalTrack(activeLocalTrack);
      return;
    }
    setStableLocalTrack(null);
  }, [activeLocalTrack]);

  useEffect(() => {
    if (remoteParticipant) {
      rememberRemoteParticipant(remoteParticipant);
    }
  }, [remoteParticipant]);

  useEffect(() => {
    if (!room) return;
    const subscribeAll = () => {
      const participants = toIterableList(room.remoteParticipants);
      participants.forEach((participant) => {
        rememberRemoteParticipant(participant);
        const videoTracks = toIterableList(participant?.videoTracks);
        const audioTracks = toIterableList(participant?.audioTracks);
        videoTracks.forEach((pub) => {
          if (!pub.isSubscribed) pub.setSubscribed(true);
        });
        audioTracks.forEach((pub) => {
          if (!pub.isSubscribed) pub.setSubscribed(true);
        });
      });
      if (participants[0]) {
        rememberRemoteParticipant(participants[0]);
      }
    };
    subscribeAll();
    const onParticipantChanged = (...args) => {
      const candidate = args.find(
        (item) => item && typeof item === "object" && !Array.isArray(item),
      );
      rememberRemoteParticipant(candidate?.participant || candidate);
      const participants = toIterableList(room.remoteParticipants);
      if (participants[0]) {
        rememberRemoteParticipant(participants[0]);
      }
      setTick((prev) => prev + 1);
    };
    const onParticipantDisconnected = (...args) => {
      const candidate = args.find(
        (item) => item && typeof item === "object" && !Array.isArray(item),
      );
      const participants = toIterableList(room.remoteParticipants);
      if (participants[0]) {
        rememberRemoteParticipant(participants[0]);
      } else {
        const disconnectedIdentity = String(
          candidate?.identity ||
            candidate?.participant?.identity ||
            candidate?.sid ||
            candidate?.participant?.sid ||
            "",
        );
        const knownIdentity = String(
          lastKnownRemoteParticipant?.identity ||
            lastKnownRemoteParticipant?.sid ||
            "",
        );
        if (
          !disconnectedIdentity ||
          !knownIdentity ||
          disconnectedIdentity === knownIdentity
        ) {
          setLastKnownRemoteParticipant(null);
        }
      }
      setTick((prev) => prev + 1);
    };
    const onTrackSubscribed = (...args) => {
      const candidate = args.find(
        (item) => item && typeof item === "object" && !Array.isArray(item),
      );
      rememberRemoteParticipant(candidate?.participant || candidate);
      setTick((prev) => prev + 1);
    };
    const onLocalTrackChanged = () => setTick((prev) => prev + 1);
    room.on(RoomEvent.ParticipantConnected, subscribeAll);
    room.on(RoomEvent.ParticipantConnected, onParticipantChanged);
    room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    room.on(RoomEvent.TrackPublished, subscribeAll);
    room.on(RoomEvent.TrackPublished, onParticipantChanged);
    room.on(RoomEvent.TrackUnpublished, onParticipantChanged);
    room.on(RoomEvent.TrackSubscribed, onTrackSubscribed);
    room.on(RoomEvent.LocalTrackPublished, onLocalTrackChanged);
    room.on(RoomEvent.LocalTrackUnpublished, onLocalTrackChanged);
    return () => {
      room.off(RoomEvent.ParticipantConnected, subscribeAll);
      room.off(RoomEvent.ParticipantConnected, onParticipantChanged);
      room.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
      room.off(RoomEvent.TrackPublished, subscribeAll);
      room.off(RoomEvent.TrackPublished, onParticipantChanged);
      room.off(RoomEvent.TrackUnpublished, onParticipantChanged);
      room.off(RoomEvent.TrackSubscribed, onTrackSubscribed);
      room.off(RoomEvent.LocalTrackPublished, onLocalTrackChanged);
      room.off(RoomEvent.LocalTrackUnpublished, onLocalTrackChanged);
    };
  }, [lastKnownRemoteParticipant, room]);

  useEffect(() => {
    if (!shouldEnableVideo) return;
    if (!room?.localParticipant) return;
    if (typeof room.localParticipant.enableCameraAndMicrophone === "function") {
      room.localParticipant.enableCameraAndMicrophone().catch(() => {});
      return;
    }
    room.localParticipant.setCameraEnabled(true).catch(() => {});
  }, [room, shouldEnableVideo]);

  return (
    <View style={styles.roomCanvas}>
      {remoteTrack ? (
        <View style={StyleSheet.absoluteFill}>
          <VideoTrack
            trackRef={remoteTrack}
            objectFit="cover"
            mirror={!remoteScreenTrack}
            zOrder={0}
            style={{ width: "100%", height: "100%", backgroundColor: "#000" }}
          />
        </View>
      ) : displayRemoteParticipant ? (
        <View style={styles.remoteCameraOffCard}>
          <View style={styles.remoteCameraOffIcon}>
            <Feather name="camera-off" size={26} color="#fff" />
          </View>
          <Text style={styles.remoteCameraOffTitle}>
            {displayRemoteParticipant?.name ||
              displayRemoteParticipant?.identity ||
              "Karşı taraf"}
          </Text>
          <Text style={styles.remoteCameraOffText}>Kamerasını kapattı</Text>
        </View>
      ) : (
        <View style={styles.remoteCameraOffCard}>
          <View style={styles.remoteCameraOffIcon}>
            <Feather name="minus-circle" size={26} color="#fff" />
          </View>
          <Text style={styles.remoteCameraOffTitle}>Karşı taraf</Text>
          <Text style={styles.remoteCameraOffText}>Henüz katılmadı</Text>
        </View>
      )}

      <View pointerEvents="none" style={styles.videoOverlay} />

      <View style={styles.localPreview} renderToHardwareTextureAndroid>
        {shouldEnableVideo && (activeLocalTrack || stableLocalTrack) ? (
          <View style={styles.localPreviewInner}>
            <VideoTrack
              key={String(
                (activeLocalTrack || stableLocalTrack)?.publication?.trackSid ||
                  (activeLocalTrack || stableLocalTrack)?.participant
                    ?.identity ||
                  "local-track",
              )}
              trackRef={activeLocalTrack || stableLocalTrack}
              objectFit="cover"
              mirror={true}
              zOrder={1}
              style={{ width: "100%", height: "100%" }}
            />
            <View pointerEvents="none" style={styles.localPreviewOverlay} />
          </View>
        ) : (
          <View style={styles.localCameraOffCard}>
            <Feather name="camera-off" size={18} color="#fff" />
            <Text style={styles.localCameraOffText}>
              {shouldEnableVideo
                ? "Kamera kapalı"
                : "Simulator'da kamera kapalı"}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
};

const OverlayUI = ({
  user,
  appointment,
  appointmentId,
  setAppointment,
  shouldEnableVideo,
}) => {
  const room = useRoomContext();
  const insets = useSafeAreaInsets();
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(shouldEnableVideo);
  const [notesVisible, setNotesVisible] = useState(false);
  const [chatVisible, setChatVisible] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatAttachmentDraft, setChatAttachmentDraft] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [noteText, setNoteText] = useState("");
  const [notes, setNotes] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activeTab, setActiveTab] = useState("notes");
  const [modalAlert, setModalAlert] = useState({
    visible: false,
    title: "",
    message: "",
  });
  const [elapsed, setElapsed] = useState(0);
  const [celebrationVisible, setCelebrationVisible] = useState(false);
  const [confirmCompleteVisible, setConfirmCompleteVisible] = useState(false);
  const confettiAnim = useRef(new Animated.Value(0)).current;
  const ablyAuthorizedForRef = useRef(null);
  const ratingRedirectHandledRef = useRef(false);
  const effectiveAppointmentId = appointmentId || appointment?.id;

  const isPsychologist = user?.role === "psychologist";
  const clientId = appointment?.client?.id;
  const clientName = appointment?.client?.name || "Danışan";
  const currentUserId = String(user?.id || "");
  const hasUnreadChat = unreadChatCount > 0;
  const displayName = useMemo(() => {
    if (user?.role === "psychologist")
      return appointment?.client?.name || "Danışan";
    return appointment?.psychologist?.name || "Psikolog";
  }, [user?.role, appointment?.client?.name, appointment?.psychologist?.name]);
  const displayAvatarUrl = useMemo(() => {
    if (user?.role === "psychologist") {
      return toMediaUrl(
        appointment?.client?.profile_image || appointment?.client?.avatar_url,
      );
    }
    return toMediaUrl(
      appointment?.psychologist?.profile_image ||
        appointment?.psychologist?.avatar_url,
    );
  }, [
    user?.role,
    appointment?.client?.profile_image,
    appointment?.client?.avatar_url,
    appointment?.psychologist?.profile_image,
    appointment?.psychologist?.avatar_url,
  ]);

  const showModalAlert = (title, message) => {
    setModalAlert({ visible: true, title, message });
  };

  const celebrationPieces = useMemo(
    () => [
      { left: "8%", rotate: "-14deg", delay: 0, color: "#F59E0B" },
      { left: "22%", rotate: "12deg", delay: 120, color: "#A34A38" },
      { left: "38%", rotate: "-10deg", delay: 210, color: "#10B981" },
      { left: "56%", rotate: "16deg", delay: 330, color: "#6366F1" },
      { left: "74%", rotate: "-8deg", delay: 440, color: "#EC4899" },
      { left: "88%", rotate: "10deg", delay: 520, color: "#F97316" },
    ],
    [],
  );

  const completeAppointmentFlow = async (fromPsychologist = false) => {
    if (!appointment?.id) return;
    if (fromPsychologist) {
      try {
        await apiClient.post(`/appointments/${appointment.id}/complete`);
        setAppointment((prev) =>
          prev
            ? {
                ...prev,
                completed_by_psychologist_at: new Date().toISOString(),
              }
            : prev,
        );
        setCelebrationVisible(true);
        confettiAnim.setValue(0);
        Animated.timing(confettiAnim, {
          toValue: 1,
          duration: 1400,
          useNativeDriver: true,
        }).start();
        setTimeout(() => {
          room.disconnect();
          router.replace("/");
        }, 1700);
      } catch {
        showModalAlert("Hata", "Randevu tamamlanamadı.");
      }
      return;
    }

    if (ratingRedirectHandledRef.current) return;
    ratingRedirectHandledRef.current = true;
    room.disconnect();
    router.replace({
      pathname: "/appointment/rate",
      params: { appointment_id: appointment?.id },
    });
  };

  const toggleMic = async () => {
    const enabled = !micOn;
    setMicOn(enabled);
    await room?.localParticipant?.setMicrophoneEnabled(enabled);
  };

  const toggleCam = async () => {
    if (!shouldEnableVideo) return;
    const enabled = !camOn;
    setCamOn(enabled);
    await room?.localParticipant?.setCameraEnabled(enabled);
  };

  useEffect(() => {
    if (!room?.localParticipant) return;
    if (shouldEnableVideo) {
      room.localParticipant.setCameraEnabled(true).catch(() => {});
    }
    room.localParticipant.setMicrophoneEnabled(true).catch(() => {});
  }, [room, shouldEnableVideo]);

  const leaveRoom = () => {
    room?.disconnect?.();
    router.back();
  };

  const loadNotes = async () => {
    if (!clientId) return;
    try {
      const { data } = await apiClient.get(`/clients/${clientId}/notes`);
      setNotes((prev) => {
        const prevMap = new Map(
          (Array.isArray(prev) ? prev : []).map((item) => [
            String(item?.id),
            item,
          ]),
        );
        return (Array.isArray(data) ? data : []).map((item) => {
          const normalized = normalizeAppointmentNote(item);
          const previous = prevMap.get(String(normalized.id));
          if (
            !formatSafeDateTime(normalized.created_at) &&
            previous?.created_at
          ) {
            return { ...normalized, created_at: previous.created_at };
          }
          return normalized;
        });
      });
    } catch (err) {
      showModalAlert("Hata", "Notlar yüklenemedi.");
    }
  };

  const loadTasks = async () => {
    if (!clientId) return;
    try {
      const { data } = await apiClient.get(`/clients/${clientId}/tasks`);
      setTasks((Array.isArray(data) ? data : []).map(normalizeAppointmentTask));
    } catch (err) {
      showModalAlert("Hata", "Ödevler yüklenemedi.");
    }
  };

  useEffect(() => {
    const interval = setInterval(() => setElapsed((prev) => prev + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!notesVisible) return;
    if (isPsychologist && clientId) {
      loadNotes();
      loadTasks();
      const interval = setInterval(() => {
        loadNotes();
        loadTasks();
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [notesVisible, clientId, isPsychologist]);

  useEffect(() => {
    if (!effectiveAppointmentId || !user?.id) return;
    let mounted = true;
    let channel = null;
    let subscribed = false;

    setChatLoading(true);
    apiClient
      .get(`/appointments/${effectiveAppointmentId}/messages`)
      .then((res) => {
        if (!mounted) return;
        const initialMessages = Array.isArray(res.data) ? res.data : [];
        setChatMessages(initialMessages);
        if (chatVisible) {
          setUnreadChatCount(0);
          return;
        }
        const initialUnread = initialMessages.filter((item) => {
          const isOwnMessage = String(item?.user_id || "") === currentUserId;
          const hasReadState =
            Object.prototype.hasOwnProperty.call(item || {}, "is_read") ||
            Object.prototype.hasOwnProperty.call(item || {}, "seen") ||
            Object.prototype.hasOwnProperty.call(item || {}, "read_at") ||
            Object.prototype.hasOwnProperty.call(item || {}, "seen_at");
          const isUnread =
            item?.is_read === false ||
            item?.seen === false ||
            item?.read_at === null ||
            item?.seen_at === null;
          return !isOwnMessage && hasReadState && isUnread;
        }).length;
        setUnreadChatCount(initialUnread);
      })
      .catch(() => {
        if (mounted) showModalAlert("Hata", "Sohbet mesajları yüklenemedi.");
      })
      .finally(() => {
        if (mounted) setChatLoading(false);
      });

    const client = getAblyClient();
    client.connection.on("failed", () => {
      if (mounted) showModalAlert("Hata", "Sohbet bağlantısı kurulamadı.");
    });
    channel = client.channels.get(`appointment:${effectiveAppointmentId}`);
    const onMessage = (msg) => {
      let payload = msg?.data;
      if (typeof payload === "string") {
        try {
          payload = JSON.parse(payload);
        } catch {
          payload = null;
        }
      }
      if (!payload?.id) return;
      const isOwnMessage = String(payload?.user_id || "") === currentUserId;
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === payload.id)) return prev;
        return [...prev, payload];
      });
      if (!chatVisible && !isOwnMessage) {
        setUnreadChatCount((prev) => prev + 1);
      }
    };
    const onCompleteRequest = (msg) => {
      let payload = msg?.data;
      if (typeof payload === "string") {
        try {
          payload = JSON.parse(payload);
        } catch {
          payload = null;
        }
      }
      if (user?.role === "psychologist") return;
      const completionRequestedAt =
        payload?.completion_requested_at || new Date().toISOString();
      setAppointment((prev) =>
        prev
          ? {
              ...prev,
              completion_requested_at: completionRequestedAt,
              completed_by_psychologist_at:
                prev?.completed_by_psychologist_at || completionRequestedAt,
            }
          : prev,
      );
      completeAppointmentFlow(false);
    };
    // Sunucu yalnız kullanıcının kendi seanslarına izin verir. Bağlantı bu randevudan
    // önce kurulduysa eldeki izin onu içermez; odaya girince bir kez yenilenir.
    const listen = async () => {
      if (ablyAuthorizedForRef.current !== effectiveAppointmentId) {
        try {
          if (client.connection?.state === "connected") {
            await client.auth?.authorize?.();
          }
          ablyAuthorizedForRef.current = effectiveAppointmentId;
        } catch {
          // Yenilenemezse eldeki izinle devam edilir.
        }
      }
      if (!mounted) return;
      subscribed = true;
      Promise.resolve(channel.subscribe("message", onMessage)).catch(() => {});
      Promise.resolve(
        channel.subscribe("complete_request", onCompleteRequest),
      ).catch(() => {});
    };
    listen();

    return () => {
      mounted = false;
      if (channel && subscribed) {
        channel.unsubscribe("message", onMessage);
        channel.unsubscribe("complete_request", onCompleteRequest);
        channel.detach();
      }
    };
  }, [effectiveAppointmentId, user?.id, currentUserId, chatVisible]);

  useEffect(() => {
    if (!chatVisible) return;
    setUnreadChatCount(0);
  }, [chatVisible]);

  useEffect(() => {
    if (!effectiveAppointmentId || !user?.id) return;
    let interval = null;
    const refresh = async () => {
      try {
        const { data } = await apiClient.get(
          `/appointments/${effectiveAppointmentId}`,
        );
        setAppointment(data);
        if (
          user?.role !== "psychologist" &&
          data?.completion_requested_at &&
          !ratingRedirectHandledRef.current
        ) {
          completeAppointmentFlow(false);
        }
      } catch {
        // ignore
      }
    };
    interval = setInterval(refresh, 3000);
    return () => clearInterval(interval);
  }, [effectiveAppointmentId, user?.id, user?.role, setAppointment]);

  const elapsedText = useMemo(() => {
    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }, [elapsed]);

  const sendAttachment = async (asset, kind = "file", messageOverride = "") => {
    if (!appointment?.id || !asset?.uri) return;
    try {
      const form = new FormData();
      const mimeType =
        asset?.mimeType ||
        (kind === "image" ? "image/jpeg" : "application/octet-stream");
      const fileName =
        asset?.name ||
        asset?.fileName ||
        `${kind}-${Date.now()}${kind === "image" ? ".jpg" : ""}`;
      const payload = { uri: asset.uri, type: mimeType, name: fileName };

      const fallbackMessage =
        kind === "image" ? "Görsel gönderdi" : `Belge gönderdi: ${fileName}`;
      form.append("message", messageOverride || fallbackMessage);
      form.append("attachment", payload);
      form.append("file", payload);
      if (kind === "image") {
        form.append("image", payload);
      }

      const { data } = await postWithMediaFallback({
        path: `/appointments/${appointment.id}/messages`,
        form,
        jsonFallback: async () => ({
          message: messageOverride || fallbackMessage,
          attachment_base64: await fileToBase64DataUri(
            asset.uri,
            fileName,
            mimeType,
          ),
        }),
      });
      if (data?.id) {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === data.id)) return prev;
          return [...prev, data];
        });
      }
    } catch {
      showModalAlert("Hata", "Dosya gönderilemedi.");
    }
  };

  const openChatAttachmentMenu = () => {
    Alert.alert("Ek Gönder", "Göndermek istediğin içeriği seç.", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Resim Seç",
        onPress: async () => {
          try {
            const permission =
              await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!permission.granted) {
              showModalAlert("İzin Gerekli", "Galeri erişim izni vermelisin.");
              return;
            }
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              quality: 1,
            });
            if (!result.canceled && result.assets?.[0]) {
              setChatAttachmentDraft({
                ...result.assets[0],
                kind: "image",
              });
            }
          } catch {
            showModalAlert("Hata", "Resim seçilemedi.");
          }
        },
      },
      {
        text: "Belge Seç",
        onPress: async () => {
          try {
            const result = await DocumentPicker.getDocumentAsync({
              copyToCacheDirectory: true,
              multiple: false,
            });
            if (!result.canceled && result.assets?.[0]) {
              setChatAttachmentDraft({
                ...result.assets[0],
                kind: "file",
              });
            }
          } catch {
            showModalAlert("Hata", "Belge seçilemedi.");
          }
        },
      },
    ]);
  };

  const handleCloseNotes = useCallback(() => {
    setNotesVisible(false);
  }, []);

  const handleSaveNote = useCallback(async () => {
    if (!noteText.trim() || !clientId) return;
    try {
      const { data } = await apiClient.post(`/clients/${clientId}/notes`, {
        note: noteText.trim(),
      });
      setNotes((prev) => [normalizeAppointmentNote(data), ...prev]);
      setNoteText("");
    } catch {
      showModalAlert("Hata", "Not eklenemedi.");
    }
  }, [clientId, noteText]);

  const handleSaveTask = useCallback(
    async ({ title, description, frequency }) => {
      if (!title.trim() || !clientId) return false;
      try {
        const { data } = await apiClient.post(`/clients/${clientId}/tasks`, {
          title: title.trim(),
          description: description.trim() || null,
          frequency,
        });
        setTasks((prev) => [normalizeAppointmentTask(data), ...prev]);
        return true;
      } catch {
        showModalAlert("Hata", "Ödev eklenemedi.");
        return false;
      }
    },
    [clientId],
  );

  const handleDeleteTask = useCallback(
    async (taskId) => {
      if (!clientId || !taskId) return;
      try {
        await apiClient.delete(`/clients/${clientId}/tasks/${taskId}`);
        setTasks((prev) =>
          prev.filter((item) => String(item?.id) !== String(taskId)),
        );
      } catch {
        showModalAlert("Hata", "Ödev silinemedi.");
      }
    },
    [clientId],
  );

  return (
    <>
      <AppHeader title={displayName || "Görüşme"} rightContent={<View style={styles.nameTimerRow}><View style={styles.timerDot} /><Text style={styles.timerText}>{elapsedText}</Text></View>} />

      {isPsychologist ? (
        <View style={styles.completeRow}>
          <TouchableOpacity
            style={styles.completeBtn}
            onPress={() => setConfirmCompleteVisible(true)}
          >
            <Text style={styles.completeBtnText}>Randevuyu Tamamla</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View
        style={[
          styles.controlBar,
          { bottom: Math.max(insets.bottom, 12) + 12 },
        ]}
      >
        <ControlButton
          icon={
            <Feather
              color="#111827"
              size={22}
              name={micOn ? "mic" : "mic-off"}
            />
          }
          onPress={toggleMic}
        />
        <ControlButton
          icon={
            <Feather
              color="#111827"
              size={22}
              name={camOn ? "camera" : "camera-off"}
            />
          }
          onPress={toggleCam}
          disabled={!shouldEnableVideo}
        />
        {isPsychologist ? (
          <ControlButton
            icon={
              <Ionicons
                color="#111827"
                size={21}
                name="document-text-outline"
              />
            }
            onPress={() => setNotesVisible(true)}
          />
        ) : null}
        <ControlButton
          icon={<Ionicons color="#111827" size={22} name="chatbubbles" />}
          onPress={() => setChatVisible(true)}
          highlighted={hasUnreadChat}
        />
        <ControlButton
          icon={<Feather color="#fff" size={22} name="phone" />}
          onPress={leaveRoom}
          danger
        />
      </View>

      {notesVisible && (
        <NotesModal
          clientName={clientName}
          clientAvatarUrl={toMediaUrl(
            appointment?.client?.profile_image ||
              appointment?.client?.avatar_url,
          )}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          noteText={noteText}
          setNoteText={setNoteText}
          notes={notes}
          tasks={tasks}
          onClose={handleCloseNotes}
          onSaveNote={handleSaveNote}
          onSaveTask={handleSaveTask}
          onDeleteTask={handleDeleteTask}
        />
      )}

      {chatVisible && (
        <ChatModal
          displayName={displayName}
          avatarUrl={displayAvatarUrl}
          currentUserId={user?.id}
          messages={chatMessages}
          chatInput={chatInput}
          setChatInput={setChatInput}
          chatAttachmentDraft={chatAttachmentDraft}
          setChatAttachmentDraft={setChatAttachmentDraft}
          loading={chatLoading}
          onClose={() => setChatVisible(false)}
          onAddPress={openChatAttachmentMenu}
          onSend={async () => {
            const text = chatInput.trim();
            if (!appointment?.id) return;
            if (!text && !chatAttachmentDraft?.uri) return;
            const draft = chatAttachmentDraft;
            setChatInput("");
            setChatAttachmentDraft(null);
            if (draft?.uri) {
              await sendAttachment(draft, draft.kind || "file", text);
              return;
            }
            try {
              const { data } = await apiClient.post(
                `/appointments/${appointment.id}/messages`,
                { message: text },
              );
              if (data?.id) {
                setChatMessages((prev) => {
                  if (prev.some((m) => m.id === data.id)) return prev;
                  return [...prev, data];
                });
              }
            } catch {
              showModalAlert("Hata", "Mesaj gönderilemedi.");
            }
          }}
        />
      )}

      {celebrationVisible ? (
        <Modal transparent animationType="slide">
          <View style={styles.celebrationOverlay}>
            {celebrationPieces.map((piece, index) => (
              <Animated.View
                key={`confetti-${index}`}
                style={[
                  styles.confettiPiece,
                  {
                    left: piece.left,
                    backgroundColor: piece.color,
                    transform: [
                      { rotate: piece.rotate },
                      {
                        translateY: confettiAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [
                            -120 - piece.delay * 0.15,
                            360 + piece.delay * 0.3,
                          ],
                        }),
                      },
                    ],
                    opacity: confettiAnim.interpolate({
                      inputRange: [0, 0.15, 1],
                      outputRange: [0, 1, 0.9],
                    }),
                  },
                ]}
              />
            ))}
            <View style={styles.celebrationCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
              <Text style={styles.celebrationEmoji}>🎉</Text>
              <Text style={styles.celebrationTitle}>
                Randevuyu tamamladınız
              </Text>
            </View>
          </View>
        </Modal>
      ) : null}

      {confirmCompleteVisible ? (
        <Modal transparent animationType="slide">
          <View style={styles.confirmOverlay}>
            <View style={styles.confirmCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
              <Text style={styles.confirmTitle}>Emin misiniz?</Text>
              <Text style={styles.confirmBody}>
                Bu randevuyu tamamlamak istediğinize emin misiniz?
              </Text>
              <View style={styles.confirmActions}>
                <TouchableOpacity
                  style={[styles.confirmBtn, styles.confirmCancelBtn]}
                  onPress={() => setConfirmCompleteVisible(false)}
                >
                  <Text style={styles.confirmCancelText}>Vazgeç</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmBtn, styles.confirmApproveBtn]}
                  onPress={() => {
                    setConfirmCompleteVisible(false);
                    completeAppointmentFlow(true);
                  }}
                >
                  <Text style={styles.confirmApproveText}>Evet, Tamamla</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}

      <AppAlert
        visible={modalAlert.visible}
        title={modalAlert.title}
        message={modalAlert.message}
        onClose={() =>
          setModalAlert({ visible: false, title: "", message: "" })
        }
      />
    </>
  );
};

const NotesModal = memo(
  ({
    clientName,
    clientAvatarUrl,
    activeTab,
    setActiveTab,
    noteText,
    setNoteText,
    notes,
    tasks,
    onClose,
    onSaveNote,
    onSaveTask,
    onDeleteTask,
  }) => {
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const [taskTitleDraft, setTaskTitleDraft] = useState("");
    const [taskDescDraft, setTaskDescDraft] = useState("");
    const [taskFreqDraft, setTaskFreqDraft] = useState("daily");
    const [taskDateDraft, setTaskDateDraft] = useState(new Date());
    const insets = useSafeAreaInsets();
    const notesModalMaxHeight = Math.max(
      320,
      SCREEN_HEIGHT -
        (keyboardHeight > 0 ? keyboardHeight : 0) -
        (insets.top || 0) -
        24,
    );
    const formatDate = (date) =>
      date.toLocaleDateString("tr-TR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
    const dateKey = (date) => date.toISOString().split("T")[0];
    const isToday = (date) => dateKey(date) === dateKey(new Date());
    const shiftDate = (dir) => {
      const next = new Date(taskDateDraft);
      next.setDate(next.getDate() + dir);
      if (dir > 0 && next > new Date()) return;
      setTaskDateDraft(next);
    };

    const filteredTasks = Array.isArray(tasks)
      ? tasks.filter((t) => t.frequency === taskFreqDraft)
      : [];

    useEffect(() => {
      if (activeTab !== "tasks") return;
      setTaskDateDraft(new Date());
    }, [activeTab]);

    useEffect(() => {
      const showEvent =
        Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
      const hideEvent =
        Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

      const showSub = Keyboard.addListener(showEvent, (event) => {
        setKeyboardHeight(event?.endCoordinates?.height || 0);
      });
      const hideSub = Keyboard.addListener(hideEvent, () => {
        setKeyboardHeight(0);
      });

      return () => {
        showSub.remove();
        hideSub.remove();
      };
    }, []);

    return (
      <Modal transparent animationType="slide" statusBarTranslucent>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            behavior={undefined}
            keyboardVerticalOffset={0}
            style={styles.notesModalAvoider}
          >
            <TouchableWithoutFeedback
              onPress={Keyboard.dismiss}
              accessible={false}
            >
              <View
                style={[
                  styles.modalCard,
                  {
                    maxHeight: notesModalMaxHeight,
                    marginBottom:
                      Platform.OS === "android"
                        ? Math.max(
                            0,
                            keyboardHeight - Math.max(insets.bottom || 0, 0),
                          )
                        : Math.max(
                            0,
                            keyboardHeight - Math.max(insets.bottom || 0, 0),
                          ),
                    paddingBottom:
                      Platform.OS === "android"
                        ? keyboardHeight > 0
                          ? 12
                          : Math.max(20, (insets.bottom || 0) + 8)
                        : Math.max(20, (insets.bottom || 0) + 8),
                  },
                ]}
              >
                <View style={styles.modalHandle} />
                <AppHeader title={clientName} subtitle="Seans notları ve ödevler" showBack onBackPress={onClose} />

                <View style={styles.modalTabs}>
                  <TouchableOpacity
                    style={[
                      styles.modalTab,
                      activeTab === "notes" && styles.modalTabActive,
                    ]}
                    onPress={() => setActiveTab("notes")}
                  >
                    <Text
                      style={[
                        styles.modalTabText,
                        activeTab === "notes" && styles.modalTabTextActive,
                      ]}
                    >
                      Notlar
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.modalTab,
                      activeTab === "tasks" && styles.modalTabActive,
                    ]}
                    onPress={() => setActiveTab("tasks")}
                  >
                    <Text
                      style={[
                        styles.modalTabText,
                        activeTab === "tasks" && styles.modalTabTextActive,
                      ]}
                    >
                      Ödevler
                    </Text>
                  </TouchableOpacity>
                </View>

                <ScrollView
                  contentContainerStyle={styles.modalScroll}
                  keyboardShouldPersistTaps="handled"
                >
                  {activeTab === "notes" ? (
                    <>
                      <View style={styles.modalSectionHead}>
                        <Text style={styles.modalSectionTitle}>Seans Notu</Text>
                        <Text style={styles.modalSectionHint}>
                          Kısa, net ve sonradan hızlıca taranabilir notlar
                          bırak.
                        </Text>
                      </View>
                      <TextInput
                        multiline
                        placeholder="Seans notu ekle..."
                        placeholderTextColor="#98A2B3"
                        value={noteText}
                        onChangeText={setNoteText}
                        style={formFieldStyle(styles.textArea, true)}
                      />
                      <TouchableOpacity
                        style={styles.primaryBtn}
                        onPress={onSaveNote}
                      >
                        <Text style={styles.primaryBtnText}>Notu Kaydet</Text>
                      </TouchableOpacity>
                      <View style={styles.list}>
                        {notes.length === 0 ? (
                          <View style={styles.emptyCard}>
                            <Ionicons
                              name="document-text-outline"
                              size={22}
                              color="#98A2B3"
                            />
                            <Text style={styles.emptyTitle}>Henüz not yok</Text>
                            <Text style={styles.emptyBody}>
                              İlk seans notunu eklediğinde burada listelenecek.
                            </Text>
                          </View>
                        ) : (
                          notes.map((n) => (
                            <View key={n.id} style={styles.listItem}>
                              <Text style={styles.listText}>{n.note}</Text>
                              <Text style={styles.listDate}>
                                {formatSafeDateTime(n.created_at) ||
                                  "Tarih bilgisi yok"}
                              </Text>
                            </View>
                          ))
                        )}
                      </View>
                    </>
                  ) : (
                    <>
                      <View style={styles.modalSectionHead}>
                        <Text style={styles.modalSectionTitle}>Yeni Ödev</Text>
                        <Text style={styles.modalSectionHint}>
                          Danışana takip edilebilir küçük görevler ekle.
                        </Text>
                      </View>
                      <TextInput
                        placeholder="Ödev başlığı"
                        placeholderTextColor="#98A2B3"
                        value={taskTitleDraft}
                        onChangeText={setTaskTitleDraft}
                        style={formFieldStyle(styles.textInput, false)}
                      />
                      <TextInput
                        placeholder="Açıklama (opsiyonel)"
                        placeholderTextColor="#98A2B3"
                        value={taskDescDraft}
                        onChangeText={setTaskDescDraft}
                        style={formFieldStyle(styles.textInput, false)}
                      />
                      <View style={styles.freqRow}>
                        <TouchableOpacity
                          style={[
                            styles.freqBtn,
                            taskFreqDraft === "daily" && styles.freqBtnActive,
                          ]}
                          onPress={() => setTaskFreqDraft("daily")}
                        >
                          <Text
                            style={[
                              styles.freqText,
                              taskFreqDraft === "daily" &&
                                styles.freqTextActive,
                            ]}
                          >
                            Günlük
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.freqBtn,
                            taskFreqDraft === "weekly" && styles.freqBtnActive,
                          ]}
                          onPress={() => setTaskFreqDraft("weekly")}
                        >
                          <Text
                            style={[
                              styles.freqText,
                              taskFreqDraft === "weekly" &&
                                styles.freqTextActive,
                            ]}
                          >
                            Haftalık
                          </Text>
                        </TouchableOpacity>
                      </View>
                      <TouchableOpacity
                        style={styles.primaryBtn}
                        onPress={async () => {
                          const saved = await onSaveTask?.({
                            title: taskTitleDraft,
                            description: taskDescDraft,
                            frequency: taskFreqDraft,
                          });
                          if (saved) {
                            setTaskTitleDraft("");
                            setTaskDescDraft("");
                          }
                        }}
                      >
                        <Text style={styles.primaryBtnText}>Ödev Ata</Text>
                      </TouchableOpacity>
                      <View style={styles.dateFilterCard}>
                        <View style={styles.dateFilterTop}>
                          <Text style={styles.dateFilterLabel}>
                            Takip Tarihi
                          </Text>
                          <Text style={styles.dateFilterValue}>
                            {formatDate(taskDateDraft)}
                          </Text>
                        </View>
                        <View style={styles.dateNavRow}>
                          <TouchableOpacity
                            style={styles.dateNavBtn}
                            onPress={() => shiftDate(-1)}
                          >
                            <Ionicons
                              name="chevron-back"
                              size={16}
                              color="#A34A38"
                            />
                          </TouchableOpacity>
                          <Text style={styles.dateNavText}>
                            Günlük tamamlama durumu
                          </Text>
                          <TouchableOpacity
                            style={[
                              styles.dateNavBtn,
                              isToday(taskDateDraft) && { opacity: 0.4 },
                            ]}
                            onPress={() => shiftDate(1)}
                            disabled={isToday(taskDateDraft)}
                          >
                            <Ionicons
                              name="chevron-forward"
                              size={16}
                              color="#A34A38"
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                      <View style={styles.list}>
                        {filteredTasks.length === 0 ? (
                          <View style={styles.emptyCard}>
                            <Ionicons
                              name="checkbox-outline"
                              size={22}
                              color="#98A2B3"
                            />
                            <Text style={styles.emptyTitle}>
                              Henüz ödev yok
                            </Text>
                            <Text style={styles.emptyBody}>
                              Atadığın ödevler burada sıralanacak.
                            </Text>
                          </View>
                        ) : (
                          filteredTasks.map((t) => (
                            <Swipeable
                              key={t.id}
                              overshootRight={false}
                              renderRightActions={() => (
                                <TouchableOpacity
                                  activeOpacity={0.85}
                                  style={styles.taskDeleteAction}
                                  onPress={() => onDeleteTask?.(t.id)}
                                >
                                  <Ionicons
                                    name="trash-outline"
                                    size={20}
                                    color="#fff"
                                  />
                                </TouchableOpacity>
                              )}
                            >
                              <View style={styles.listItem}>
                                <View style={styles.taskRow}>
                                  <Text style={styles.listText}>{t.title}</Text>
                                  {Array.isArray(t.completions) &&
                                  t.completions.some(
                                    (c) =>
                                      c.completed &&
                                      c.date === dateKey(taskDateDraft),
                                  ) ? (
                                    <Ionicons
                                      name="checkmark-circle"
                                      size={18}
                                      color="#A34A38"
                                    />
                                  ) : (
                                    <Ionicons
                                      name="ellipse-outline"
                                      size={16}
                                      color="#c1b2ac"
                                    />
                                  )}
                                </View>
                                {t.description ? (
                                  <Text style={styles.listDesc}>
                                    {t.description}
                                  </Text>
                                ) : null}
                                <Text style={styles.listDate}>
                                  {t.frequency === "daily"
                                    ? "Günlük"
                                    : "Haftalık"}
                                </Text>
                              </View>
                            </Swipeable>
                          ))
                        )}
                      </View>
                    </>
                  )}
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    );
  },
);

const ChatModal = ({
  displayName,
  avatarUrl,
  currentUserId,
  messages,
  chatInput,
  setChatInput,
  chatAttachmentDraft,
  setChatAttachmentDraft,
  loading,
  onClose,
  onAddPress,
  onSend,
}) => {
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [previewImageUrl, setPreviewImageUrl] = useState(null);
  const scrollRef = useRef(null);
  const insets = useSafeAreaInsets();

  const openAttachment = async (url) => {
    if (!url) return;
    try {
      await WebBrowser.openBrowserAsync(url);
    } catch {
      // ignore
    }
  };

  const formatTime = (dateLike) => {
    if (!dateLike) return "";
    const date = typeof dateLike === "string" ? new Date(dateLike) : dateLike;
    if (Number.isNaN(date?.getTime?.())) return "";
    return date.toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd?.({ animated: false });
    });
  };

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event?.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length]);

  return (
    <Modal transparent animationType="slide" statusBarTranslucent>
      <View style={styles.chatOverlay}>
        <Pressable style={styles.chatBackdrop} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={0}
          style={styles.chatAvoider}
        >
          <View
            style={[
              styles.chatSheet,
              {
                bottom:
                  Platform.OS === "android"
                    ? keyboardHeight > 0
                      ? Math.max(
                          0,
                          keyboardHeight - Math.max(insets.bottom || 0, 0) + 80,
                        )
                      : 0
                    : Math.max(
                        0,
                        keyboardHeight - Math.max(insets.bottom || 0, 0),
                      ),
                height: keyboardHeight > 0 ? "58%" : "54%",
              },
            ]}
          >
            <View style={styles.chatSheetInner}>
              <View
                style={[
                  styles.chatCard,
                  {
                    paddingBottom:
                      Platform.OS === "android"
                        ? keyboardHeight > 0
                          ? 10
                          : Math.max(12, (insets.bottom || 0) + 8)
                        : Math.max(12, (insets.bottom || 0) + 8),
                  },
                ]}
              >
                <View style={styles.chatHeader}>
                  <View style={styles.chatHeaderLeft}>
                    <AvatarWithFallback
                      uri={avatarUrl}
                      label={displayName || "Danışan"}
                      style={styles.chatAvatar}
                      imageStyle={styles.chatAvatar}
                      textStyle={styles.chatAvatarText}
                    />
                    <View>
                      <Text style={styles.chatName}>
                        {displayName || "Danışan"}
                      </Text>
                      <Text style={styles.chatStatus}>ÇEVRİMİÇİ</Text>
                    </View>
                  </View>
                  <TouchableOpacity onPress={onClose}>
                    <Ionicons name="chevron-down" size={18} color="#8a6d65" />
                  </TouchableOpacity>
                </View>

                <View style={styles.chatSecureRow}>
                  <Ionicons name="lock-closed" size={14} color="#8a6d65" />
                  <Text style={styles.chatSecureText}>
                    Sohbet uçtan uca şifrelidir
                  </Text>
                </View>

                <ScrollView
                  ref={scrollRef}
                  style={styles.chatBody}
                  contentContainerStyle={{ paddingBottom: 16 }}
                  onLayout={scrollToBottom}
                  onContentSizeChange={scrollToBottom}
                  keyboardShouldPersistTaps="handled"
                >
                  {loading ? (
                    <Text style={styles.chatLoading}>Yükleniyor...</Text>
                  ) : null}
                  {messages.map((m) => (
                    <View
                      key={m.id}
                      style={[
                        styles.chatBubble,
                        m.user_id === currentUserId
                          ? styles.chatBubbleRight
                          : styles.chatBubbleLeft,
                      ]}
                    >
                      {m.message ? (
                        <Text
                          style={[
                            styles.chatText,
                            m.user_id === currentUserId && { color: "#fff" },
                          ]}
                        >
                          {m.message}
                        </Text>
                      ) : null}
                      {(() => {
                        const attachmentType = String(
                          m?.attachment_type ||
                            m?.type ||
                            m?.attachment?.type ||
                            "",
                        ).toLowerCase();
                        const attachmentUrl = toMediaUrl(
                          m?.attachment_url ||
                            m?.attachment_path ||
                            m?.file_url ||
                            m?.image_url ||
                            m?.media_url ||
                            m?.url ||
                            m?.attachment?.url ||
                            m?.attachment?.path,
                        );
                        const attachmentName =
                          m?.attachment_name ||
                          m?.file_name ||
                          m?.attachment?.name ||
                          "Ek";
                        const isImage =
                          attachmentType === "image" ||
                          /\.(png|jpe?g|webp|gif)$/i.test(
                            String(attachmentUrl || attachmentName || ""),
                          );
                        if (!attachmentUrl) return null;
                        return isImage ? (
                          <TouchableOpacity
                            activeOpacity={0.9}
                            onPress={() => setPreviewImageUrl(attachmentUrl)}
                          >
                            <Image
                              source={{ uri: attachmentUrl }}
                              style={[
                                styles.chatImageAttachment,
                                m.message ? styles.chatAttachmentSpacing : null,
                              ]}
                            />
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity
                            activeOpacity={0.88}
                            onPress={() => openAttachment(attachmentUrl)}
                            style={[
                              styles.chatFileAttachment,
                              m.user_id === currentUserId &&
                                styles.chatFileAttachmentMine,
                              m.message ? styles.chatAttachmentSpacing : null,
                            ]}
                          >
                            <Ionicons
                              name="document-attach-outline"
                              size={16}
                              color={
                                m.user_id === currentUserId
                                  ? "#FFFFFF"
                                  : "#475467"
                              }
                            />
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.chatFileAttachmentText,
                                m.user_id === currentUserId &&
                                  styles.chatFileAttachmentTextMine,
                              ]}
                            >
                              {attachmentName}
                            </Text>
                          </TouchableOpacity>
                        );
                      })()}
                      <Text
                        style={[
                          styles.chatTime,
                          m.user_id === currentUserId && { color: "#f6e9e5" },
                        ]}
                      >
                        {formatTime(m.created_at)}
                      </Text>
                    </View>
                  ))}
                </ScrollView>

                {chatAttachmentDraft?.uri ? (
                  <View style={styles.chatDraftAttachmentCard}>
                    {String(chatAttachmentDraft?.kind || "") === "image" ? (
                      <Image
                        source={{ uri: chatAttachmentDraft.uri }}
                        style={styles.chatDraftAttachmentImage}
                      />
                    ) : (
                      <View style={styles.chatDraftFileRow}>
                        <Ionicons
                          name="document-attach-outline"
                          size={16}
                          color="#475467"
                        />
                        <Text
                          style={styles.chatDraftFileName}
                          numberOfLines={1}
                        >
                          {chatAttachmentDraft?.name ||
                            chatAttachmentDraft?.fileName ||
                            "Ek"}
                        </Text>
                      </View>
                    )}
                    <TouchableOpacity
                      style={styles.chatDraftAttachmentClose}
                      onPress={() => setChatAttachmentDraft(null)}
                    >
                      <Ionicons name="close" size={14} color="#fff" />
                    </TouchableOpacity>
                  </View>
                ) : null}

                <View style={styles.chatInputRow}>
                  <TouchableOpacity
                    style={styles.chatAddBtn}
                    onPress={onAddPress}
                  >
                    <Ionicons name="add" size={18} color="#6b7280" />
                  </TouchableOpacity>
                  <TextInput
                    placeholder="Mesaj gönder..."
                    value={chatInput}
                    onChangeText={setChatInput}
                    onFocus={scrollToBottom}
                    style={formFieldStyle(styles.chatInput, false)}
                    placeholderTextColor="#9aa0a6"
                  />
                  <TouchableOpacity style={styles.chatSendBtn} onPress={onSend}>
                    <Ionicons name="send" size={16} color="#fff" />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>

      <Modal
        visible={Boolean(previewImageUrl)}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.imagePreviewOverlay}>
          <TouchableOpacity
            style={styles.imagePreviewClose}
            onPress={() => setPreviewImageUrl(null)}
          >
            <Ionicons name="close" size={24} color="#fff" />
          </TouchableOpacity>
          <Pressable
            style={styles.imagePreviewBackdrop}
            onPress={() => setPreviewImageUrl(null)}
          >
            <Image
              source={{ uri: previewImageUrl || "" }}
              style={styles.imagePreviewFull}
              resizeMode="contain"
            />
          </Pressable>
        </View>
      </Modal>
    </Modal>
  );
};

function ControlButton({
  icon,
  onPress,
  active,
  danger,
  highlighted,
  disabled,
}) {
  return (
    <TouchableOpacity
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      activeOpacity={0.88}
      style={[
        styles.controlBtn,
        active && styles.controlBtnActive,
        danger && styles.controlBtnDanger,
        highlighted && styles.controlBtnHighlighted,
        disabled && styles.controlBtnDisabled,
      ]}
    >
      {icon}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  roomCanvas: {
    flex: 1,
    backgroundColor: "#050505",
  },
  permissionScreen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  permissionTitle: {
    color: "#111827",
    fontSize: 16,
    fontFamily: "Roboto-Bold",
    textAlign: "center",
  },
  permissionBtn: {
    marginTop: 14,
    backgroundColor: PRIMARY,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 999,
  },
  permissionBtnText: {
    color: "#fff",
    fontFamily: "Roboto-Bold",
  },
  permissionSecondaryBtn: {
    marginTop: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  permissionSecondaryText: {
    color: "#6B7280",
    fontFamily: "Roboto-Bold",
  },
  timer: {
    position: "absolute",
    top: 50,
    left: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  localPreview: {
    position: "absolute",
    right: 16,
    top: 154,
    zIndex: 50,
    elevation: 50,
    width: 112,
    height: 152,
    borderRadius: 26,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "#0B0B0C",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 16 },
  },
  localPreviewInner: {
    flex: 1,
    borderRadius: 24,
    overflow: "hidden",
  },
  localPreviewOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.12)",
  },
  localCameraOffCard: {
    flex: 1,
    backgroundColor: "#16181D",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 8,
  },
  localCameraOffText: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 11,
    textAlign: "center",
    fontFamily: "Roboto-Bold",
  },
  remoteCameraOffCard: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#07090D",
    paddingHorizontal: 24,
  },
  remoteCameraOffIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  remoteCameraOffTitle: {
    color: "#FFFFFF",
    fontSize: 19,
    textAlign: "center",
    fontFamily: "Roboto-Bold",
  },
  remoteCameraOffText: {
    marginTop: 8,
    color: "rgba(255,255,255,0.72)",
    fontSize: 14,
    textAlign: "center",
    fontFamily: "Roboto-Regular",
  },
  videoOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  topBar: {
    position: "absolute",
    top: 54,
    left: 16,
    right: 16,
  },
  topBarCard: {
    borderRadius: 28,
    backgroundColor: "rgba(16,18,23,0.52)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  topBarMain: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  topBarIdentity: {
    flex: 1,
  },
  topBarEyebrow: {
    color: "rgba(255,255,255,0.62)",
    fontSize: 11,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    fontFamily: "Roboto-Medium",
  },
  callerName: {
    color: "#FFFFFF",
    fontSize: 18,
    fontFamily: "Roboto-Bold",
  },
  nameTimerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  timerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#ef4444",
  },
  timerText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontFamily: "Roboto-Bold",
  },
  completeRow: {
    position: "absolute",
    bottom: 150,
    left: 16,
    right: 16,
    alignItems: "center",
  },
  completeBtn: {
    backgroundColor: "rgba(17,24,39,0.88)",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  completeBtnText: {
    color: "#FFFFFF",
    fontFamily: "Roboto-Bold",
    fontSize: 13,
  },
  controlBar: {
    position: "absolute",
    bottom: 24,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderWidth: 1,
    borderColor: "#E6EAF0",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  controlBtn: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E9EDF3",
  },
  controlBtnDisabled: {
    opacity: 0.45,
  },
  controlBtnActive: {
    backgroundColor: "#FFF4ED",
  },
  controlBtnHighlighted: {
    borderWidth: 1.5,
    borderColor: PRIMARY,
  },
  controlBtnDanger: {
    backgroundColor: "#D45D35",
    borderColor: "#D45D35",
  },
  rateOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    padding: 0,

    paddingHorizontal: 0, paddingBottom: 0,
  },
  rateCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 20,
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
  },
  rateTitle: {
    fontSize: 18,
    fontFamily: "Roboto-Bold",
    color: "#2f1d1a",
  },
  rateBody: {
    marginTop: 8,
    textAlign: "center",
    color: "#6b7280",
    fontFamily: "Roboto-Regular",
  },
  rateBtn: {
    marginTop: 16,
    backgroundColor: PRIMARY,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 16,
  },
  rateBtnText: {
    color: "#fff",
    fontFamily: "Roboto-Bold",
  },
  celebrationOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    overflow: "hidden",

    padding: 0, paddingHorizontal: 0, paddingBottom: 0,
  },
  confettiPiece: {
    position: "absolute",
    top: -40,
    width: 12,
    height: 24,
    borderRadius: 4,
  },
  celebrationCard: {
    width: "100%",
    maxWidth: 560,
    borderRadius: 0,
    paddingVertical: 28,
    paddingHorizontal: 20,
    backgroundColor: "#fff",
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 0,

    maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingBottom: 36, marginBottom: 0,
  },
  celebrationEmoji: {
    fontSize: 40,
    marginBottom: 10,
  },
  celebrationTitle: {
    color: "#2f1d1a",
    fontSize: 22,
    textAlign: "center",
    fontFamily: "Roboto-Bold",
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    padding: 0,

    paddingHorizontal: 0, paddingBottom: 0,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 560,
    borderRadius: 0,
    backgroundColor: "#fff",
    padding: 22,

    maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  confirmTitle: {
    fontSize: 20,
    color: "#2f1d1a",
    textAlign: "center",
    fontFamily: "Roboto-Bold",
  },
  confirmBody: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 21,
    color: "#6B7280",
    textAlign: "center",
    fontFamily: "Roboto-Regular",
  },
  confirmActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  confirmBtn: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmCancelBtn: {
    backgroundColor: "#F3F4F6",
  },
  confirmApproveBtn: {
    backgroundColor: PRIMARY,
  },
  confirmCancelText: {
    color: "#4B5563",
    fontFamily: "Roboto-Bold",
  },
  confirmApproveText: {
    color: "#fff",
    fontFamily: "Roboto-Bold",
  },
  chatOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  chatBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  chatAvoider: {
    flex: 1,
    justifyContent: "flex-end",
  },
  chatSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "54%",
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  chatSheetInner: {
    flex: 1,
  },
  chatCard: {
    flex: 1,
    backgroundColor: "#fff",
    paddingTop: 14,
    paddingHorizontal: 16,
  },
  chatHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2F6",
  },
  chatHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  chatAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  chatAvatarText: {
    fontSize: 14,
  },
  chatName: {
    fontSize: 14,
    fontFamily: "Roboto-Bold",
    color: "#111827",
  },
  chatStatus: {
    fontSize: 11,
    color: "#2fa36b",
    fontFamily: "Roboto-Medium",
  },
  chatSecureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    justifyContent: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2F6",
  },
  chatSecureText: {
    color: "#667085",
    fontSize: 12,
    fontFamily: "Roboto-Medium",
  },
  chatBody: {
    flex: 1,
    paddingVertical: 10,
  },
  chatLoading: {
    textAlign: "center",
    color: "#9aa0a6",
    fontSize: 12,
    marginBottom: 8,
  },
  chatBubble: {
    maxWidth: "80%",
    padding: 12,
    borderRadius: 16,
    marginBottom: 10,
  },
  chatBubbleLeft: {
    alignSelf: "flex-start",
    backgroundColor: "#F6F7F9",
  },
  chatBubbleRight: {
    alignSelf: "flex-end",
    backgroundColor: PRIMARY,
  },
  chatText: {
    fontSize: 13,
    color: "#2f1d1a",
    fontFamily: "Roboto-Regular",
  },
  chatAttachmentSpacing: {
    marginTop: 8,
  },
  chatImageAttachment: {
    width: 172,
    height: 214,
    borderRadius: 14,
    marginTop: 8,
    backgroundColor: "#E5E7EB",
  },
  chatFileAttachment: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },
  chatFileAttachmentMine: {
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  chatFileAttachmentText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    color: "#475467",
  },
  chatFileAttachmentTextMine: {
    color: "#FFFFFF",
  },
  chatTime: {
    marginTop: 6,
    fontSize: 10,
    color: "#94a3b8",
    alignSelf: "flex-start",
  },
  chatDraftAttachmentCard: {
    marginTop: 10,
    marginBottom: 2,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F8FAFC",
    overflow: "hidden",
  },
  chatDraftAttachmentImage: {
    width: 92,
    height: 92,
    borderRadius: 12,
    margin: 10,
    backgroundColor: "#E5E7EB",
  },
  chatDraftAttachmentClose: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(15,23,42,0.72)",
    alignItems: "center",
    justifyContent: "center",
  },
  chatDraftFileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    paddingRight: 34,
  },
  chatDraftFileName: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    color: "#475467",
  },
  chatInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 8,
    paddingBottom: 6,
  },
  chatAddBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F6F7F9",
    alignItems: "center",
    justifyContent: "center",
  },
  chatInput: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 14,
    backgroundColor: "#fff",
  },
  chatSendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  imagePreviewOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
  },
  imagePreviewBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 32,
  },
  imagePreviewFull: {
    width: "100%",
    height: "100%",
  },
  imagePreviewClose: {
    position: "absolute",
    top: 56,
    right: 18,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(15,23,42,0.58)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  notesModalAvoider: {
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 20,
    maxHeight: "85%",
  },
  modalHandle: {
    width: 44,
    height: 5,
    borderRadius: 999,
    backgroundColor: "#D7DCE3",
    alignSelf: "center",
    marginBottom: 14,
  },
  modalScroll: {
    paddingBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#111827",
  },
  modalSubtitle: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    color: "#667085",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  modalAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  modalAvatarText: {
    fontSize: 16,
  },
  modalHeaderText: {
    flex: 1,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F3F5F8",
  },
  modalTabs: {
    flexDirection: "row",
    gap: 8,
    marginTop: 14,
    marginBottom: 14,
    backgroundColor: "#F6F7F9",
    padding: 4,
    borderRadius: 16,
  },
  modalTab: {
    flex: 1,
    backgroundColor: "transparent",
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: "center",
  },
  modalTabActive: {
    backgroundColor: "#000000",
  },
  modalTabText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#667085",
  },
  modalTabTextActive: {
    color: "#fff",
  },
  modalSectionHead: {
    marginBottom: 10,
  },
  modalSectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
  },
  modalSectionHint: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: "#667085",
  },
  textArea: {
    minHeight: 128,
    borderWidth: 1,
    borderColor: "#E7ECF2",
    borderRadius: 20,
    padding: 14,
    textAlignVertical: "top",
    backgroundColor: "#FAFBFC",
    color: "#111827",
    fontSize: 14,
    lineHeight: 22,
  },
  textInput: {
    borderWidth: 1,
    borderColor: "#E7ECF2",
    borderRadius: 18,
    padding: 13,
    backgroundColor: "#FAFBFC",
    marginTop: 8,
    color: "#111827",
    fontSize: 14,
  },
  primaryBtn: {
    marginTop: 12,
    backgroundColor: "#A34A38",
    paddingVertical: 12,
    borderRadius: 16,
    alignItems: "center",
  },
  primaryBtnText: {
    color: "#fff",
    fontWeight: "700",
  },
  list: {
    marginTop: 14,
    gap: 10,
  },
  listItem: {
    backgroundColor: "#FAFBFC",
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E9EDF3",
  },
  taskDeleteAction: {
    width: 76,
    marginLeft: 10,
    borderRadius: 12,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
  },
  taskRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  listText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  listDesc: {
    marginTop: 6,
    fontSize: 12,
    color: "#475467",
    lineHeight: 18,
  },
  listDate: {
    marginTop: 8,
    fontSize: 11,
    color: "#98A2B3",
    fontWeight: "700",
  },
  emptyCard: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E9EDF3",
    backgroundColor: "#FAFBFC",
    paddingHorizontal: 18,
    paddingVertical: 22,
   ...EMPTY_LAYOUT },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#111827",
   ...EMPTY_TITLE },
  emptyBody: {
    fontSize: 12,
    lineHeight: 18,
    color: "#667085",
    textAlign: "center",
   ...EMPTY_DESCRIPTION },
  freqRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  freqBtn: {
    flex: 1,
    backgroundColor: "#F6F7F9",
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: "center",
  },
  freqBtnActive: {
    backgroundColor: "#111111",
  },
  freqText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#667085",
  },
  freqTextActive: {
    color: "#fff",
  },
  dateNavRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  dateFilterCard: {
    marginTop: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E9EDF3",
    backgroundColor: "#FAFBFC",
    padding: 14,
  },
  dateFilterTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  dateFilterLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#667085",
  },
  dateFilterValue: {
    fontSize: 12,
    fontWeight: "800",
    color: "#111827",
  },
  dateNavBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFF4ED",
    alignItems: "center",
    justifyContent: "center",
  },
  dateNavText: {
    color: "#111827",
    fontWeight: "700",
    fontSize: 12,
    flex: 1,
    textAlign: "center",
  },
});
