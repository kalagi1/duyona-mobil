import { formFieldStyle } from "../src/theme/formInput";
import { EMPTY_LAYOUT, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { useRoomSession } from "../src/context/RoomSessionContext";
import { API_CONFIG } from "../src/config/api";
import apiClient from "../src/lib/apiClient";
import { optimizeImageForUpload } from "../src/lib/optimizeImageUpload";
import RoomCoverArt, {
  ROOM_COVER_PRESETS,
  toRoomCoverPresetValue,
} from "../src/lib/roomCoverPresets";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const SURFACE = "#FFFFFF";
const SURFACE_MUTED = "#F8FAFC";
const BORDER = "#E8EDF3";
const TEXT = "#111827";
const TEXT_MUTED = "#6B7280";
const PERSON_OPTIONS = [5, 10, 15, 20, 0];
const ROOMS_LOCAL_OVERRIDES_KEY = "rooms_local_overrides_v1";
const MIN_PLANNED_LEAD_MINUTES = 15;

function defaultScheduleDate() {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return d;
}

function formatScheduleLabel(date) {
  try {
    return date.toLocaleString("tr-TR", {
      day: "numeric",
      month: "long",
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return date.toString();
  }
}
const DANGER = "#EF4444";
const ROOM_TAG_GROUPS = [
  {
    key: "emotion",
    title: "Duygu Kategorileri",
    items: ["Kaygı & Panik", "Depresyon", "Yalnızlık", "Öfke Yönetimi", "Yas & Kayıp"],
  },
  {
    key: "topic",
    title: "Konu Kategorileri",
    items: ["İlişkiler", "Aile", "İş & Kariyer", "Özgüven", "Travma"],
  },
  {
    key: "mood",
    title: "Ruh Hali Etiketleri",
    items: ["Dinlemek istiyorum", "Konuşmak istiyorum", "Sadece buradayım"],
  },
];

const hasRoomCreatePermission = (user) => {
  return (
    user?.role === "admin" ||
    user?.can_create_room === 1 ||
    user?.can_create_room === "1" ||
    user?.can_create_room === true
  );
};

const fixTurkishEncoding = (value = "") => {
  const text = String(value || "");
  const replacements = {
    "Ã§": "ç",
    "Ã‡": "Ç",
    "ÄŸ": "ğ",
    "Äž": "Ğ",
    "Ä±": "ı",
    "Ä°": "İ",
    "Ã¶": "ö",
    "Ã–": "Ö",
    "ÅŸ": "ş",
    "Åž": "Ş",
    "Ã¼": "ü",
    "Ãœ": "Ü",
  };

  return Object.entries(replacements).reduce(
    (result, [broken, correct]) => result.split(broken).join(correct),
    text
  );
};

const normalizeCategoryLikeItem = (item) => ({
  ...item,
  title: fixTurkishEncoding(item?.title || item?.name || ""),
  name: fixTurkishEncoding(item?.name || item?.title || ""),
});

const normalizeLookupKey = (value = "") =>
  fixTurkishEncoding(value)
    .toLocaleLowerCase("tr-TR")
    .replace(/&/g, " ve ")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const findBestCategoryMatch = (list = [], group) => {
  if (!group || !Array.isArray(list) || list.length === 0) return null;

  const groupKeys = [group.title, ...group.items].map(normalizeLookupKey).filter(Boolean);

  return (
    list.find((category) => {
      const categoryKey = normalizeLookupKey(category?.title || category?.name || "");
      if (!categoryKey) return false;
      return groupKeys.some(
        (groupKey) =>
          categoryKey === groupKey ||
          categoryKey.includes(groupKey) ||
          groupKey.includes(categoryKey)
      );
    }) || list[0] || null
  );
};

const findBestTagMatch = (list = [], label = "") => {
  const targetKey = normalizeLookupKey(label);
  if (!targetKey) return null;

  return (
    list.find((tag) => {
      const tagKey = normalizeLookupKey(tag?.title || tag?.name || "");
      return (
        tagKey === targetKey ||
        tagKey.includes(targetKey) ||
        targetKey.includes(tagKey)
      );
    }) || null
  );
};

export default function CreateRoomScreen() {
  const router = useRouter();
  const { openActiveRoomSession } = useRoomSession();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState([]);
  const [tagsByCategory, setTagsByCategory] = useState([]);
  const [selectedTags, setSelectedTags] = useState([]);
  const [categoryModal, setCategoryModal] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [coverUri, setCoverUri] = useState("");
  const [coverMeta, setCoverMeta] = useState({ uri: "", name: "", type: "" });
  const [coverPresetKey, setCoverPresetKey] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState(null);
  const [selectedMainTagKey, setSelectedMainTagKey] = useState(ROOM_TAG_GROUPS[0].key);

  const [openMode, setOpenMode] = useState("now");
  const [scheduledAt, setScheduledAt] = useState(() => defaultScheduleDate());
  const [iosPickerVisible, setIosPickerVisible] = useState(false);

  const [personLimit, setPersonLimit] = useState(10);

  // Rumuz (anonim) katilim artik oda ayari degil - abonelik ozelligi.
  // Her odada (Android ve iOS) varsayilan olarak acik; abonelere rumuzla katilim hakki verir.
  const allowAnonymous = true;
  const [allowFreeMic, setAllowFreeMic] = useState(false);
  const [showPlannedSuccessModal, setShowPlannedSuccessModal] = useState(false);

  const openSchedulePicker = () => {
    if (Platform.OS === "ios") {
      setIosPickerVisible(true);
      return;
    }
    DateTimePickerAndroid.open({
      value: scheduledAt,
      mode: "date",
      minimumDate: new Date(),
      onChange: (event, pickedDate) => {
        if (event?.type !== "set" || !pickedDate) return;
        DateTimePickerAndroid.open({
          value: pickedDate,
          mode: "time",
          is24Hour: true,
          onChange: (timeEvent, pickedTime) => {
            if (timeEvent?.type !== "set" || !pickedTime) return;
            const next = new Date(pickedDate);
            next.setHours(pickedTime.getHours(), pickedTime.getMinutes(), 0, 0);
            setScheduledAt(next);
          },
        });
      },
    });
  };

  useEffect(() => {
    AsyncStorage.getItem("user")
      .then((raw) => {
        if (!raw) return;
        setCurrentUser(JSON.parse(raw));
      })
      .catch(() => {});

    apiClient
      .get("/profile")
      .then(async (res) => {
        if (!res?.data) return;
        setCurrentUser(res.data);
        try {
          const raw = await AsyncStorage.getItem("user");
          const existing = raw ? JSON.parse(raw) : {};
          await AsyncStorage.setItem("user", JSON.stringify({ ...existing, ...res.data }));
        } catch {
          // ignore
        }
      })
      .catch(() => {});

    apiClient
      .get("/room-categories")
      .then((res) =>
        setCategories(
          Array.isArray(res?.data) ? res.data.map(normalizeCategoryLikeItem) : []
        )
      )
      .catch(() => setCategories([]));
  }, []);

  const selectedMainTagGroup = useMemo(
    () => ROOM_TAG_GROUPS.find((group) => group.key === selectedMainTagKey) || null,
    [selectedMainTagKey]
  );
  const canCreateRoom = useMemo(() => hasRoomCreatePermission(currentUser), [currentUser]);
  const infoReady = Boolean(title.trim() && description.trim());
  const categoryReady = Boolean(selectedMainTagKey && categoryId);
  const coverReady = Boolean(coverUri);
  // Kapak resmi su an opsiyonel - sunucu tarafi yukleme sorunu cozulene kadar
  // oda olusturma kapak olmadan da yapilabilsin.
  const canSubmit = infoReady && categoryReady && !loading;

  useEffect(() => {
    const nextCategory = findBestCategoryMatch(categories, selectedMainTagGroup);
    setCategoryId(nextCategory?.id || null);
    setSelectedTags([]);
  }, [categories, selectedMainTagGroup]);

  useEffect(() => {
    if (!categoryId) {
      setTagsByCategory([]);
      setSelectedTags([]);
      return;
    }
    apiClient
      .get("/room-tags", { params: { category_id: categoryId } })
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data.map(normalizeCategoryLikeItem) : [];
        setTagsByCategory(list);
      })
      .catch(() => {
        setTagsByCategory([]);
        setSelectedTags([]);
      });
  }, [categoryId]);

  const pickCover = async () => {
    try {
      const compatibleMode =
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode?.Compatible;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.9,
        ...(compatibleMode ? { preferredAssetRepresentationMode: compatibleMode } : {}),
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        const asset = result.assets[0];
        let optimizedImage;
        try {
          optimizedImage = await optimizeImageForUpload(asset, "room-cover");
        } catch {
          optimizedImage = null;
        }

        const finalSize = Number(optimizedImage?.size || 0);
        const SAFE_MAX_BYTES = 2 * 1024 * 1024;
        if (!optimizedImage?.uri || finalSize <= 0 || finalSize > SAFE_MAX_BYTES) {
          Alert.alert(
            "Görsel İşlenemedi",
            "Seçtiğin görsel işlenirken bir sorun oluştu ya da boyutu çok büyük. Lütfen farklı bir görsel seçmeyi dene."
          );
          return;
        }

        setCoverPresetKey("");
        setCoverUri(optimizedImage.uri);
        setCoverMeta({
          uri: optimizedImage.uri,
          name: optimizedImage.name,
          type: optimizedImage.type,
        });
      }
    } catch {
      Alert.alert("Hata", "Kapak resmi seçilemedi.");
    }
  };

  const selectCoverPreset = (key) => {
    setCoverPresetKey((prev) => (prev === key ? "" : key));
    setCoverUri("");
    setCoverMeta({ uri: "", name: "", type: "" });
  };

  const createRoom = async () => {
    if (loading) return;
    setLoading(true);

    if (!canCreateRoom) {
      Alert.alert("Yetki Yok", "Bu işlemi yapmak için oda oluşturma yetkisine sahip olmalısın.");
      setLoading(false);
      return;
    }

    if (!title.trim() || !description.trim() || !categoryId) {
      Alert.alert("Uyarı", "Oda başlığı, açıklama ve kategori zorunlu.");
      setLoading(false);
      return;
    }

    if (
      openMode === "planned" &&
      scheduledAt.getTime() < Date.now() + MIN_PLANNED_LEAD_MINUTES * 60 * 1000
    ) {
      Alert.alert(
        "Uyarı",
        `Planlı oda için başlangıç saati en az ${MIN_PLANNED_LEAD_MINUTES} dakika sonrası olmalı.`
      );
      setLoading(false);
      return;
    }

    try {
      if (openMode !== "planned") {
      const [profileRes, liveRoomsRes] = await Promise.all([
        apiClient.get("/profile"),
        apiClient.get("/rooms", { params: { status: "live", include_counts: 1, mine: 1 } }),
      ]);
      const myUserId = profileRes?.data?.id;
      const liveRooms = Array.isArray(liveRoomsRes?.data) ? liveRoomsRes.data : [];

      const existingOwnedLiveRoom = liveRooms.find((room) => {
        const ownerId = room?.user_id || room?.user?.id;
        const participantCount = Number(room?.participant_count || room?.participants_count || 0);
        return String(ownerId || "") === String(myUserId || "") && !room?.is_ended && participantCount > 0;
      });

      if (existingOwnedLiveRoom) {
        Alert.alert(
          "Oda Oluşturulamaz",
          "Aktif bir sohbet odan varken ikinci bir oda oluşturamazsın."
        );
        setLoading(false);
        return;
      }
      }
    } catch {
      // backend create akışı da aynı kontrolü yapacak
    }

    const payload = {
      room_title: title.trim(),
      description: description.trim(),
      category: categoryId,
      category_id: categoryId,
      tags: selectedTags
        .map((tag) => tag?.backendId || tag?.id)
        .filter((tagId) => tagId && !String(tagId).startsWith("local-")),
      max_participants: personLimit === 0 ? null : personLimit,
      participant_limit: personLimit === 0 ? null : personLimit,
      capacity: personLimit === 0 ? null : personLimit,
      max_users: personLimit === 0 ? null : personLimit,
      allow_anonymous: allowAnonymous,
      allow_mic: allowFreeMic,
      allow_questions: true,
      allow_donation: false,
      room_mode: openMode,
      scheduled_at: openMode === "planned" ? scheduledAt.toISOString() : null,
      ...(coverPresetKey ? { cover_preset: coverPresetKey } : {}),
    };

    try {
      let res;
      if (coverUri) {
        // Kapak resimli oda olusturma: RN + axios + FormData'nin multipart
        // boundary sorunu yuzunden ('The room cover failed to upload')
        // dosya yuklemeyi Expo'nun native multipart uploader'i ile yapiyoruz.
        const uploadParams = {
          room_title: payload.room_title,
          description: payload.description,
          category_id: String(payload.category_id),
          allow_anonymous: payload.allow_anonymous ? "1" : "0",
          allow_mic: payload.allow_mic ? "1" : "0",
          allow_questions: payload.allow_questions ? "1" : "0",
          allow_donation: "0",
          room_mode: payload.room_mode,
        };
        payload.tags.forEach((tagId, idx) => {
          uploadParams[`tags[${idx}]`] = String(tagId);
        });
        if (payload.max_participants !== null) {
          uploadParams.max_participants = String(payload.max_participants);
        }
        if (payload.scheduled_at) {
          uploadParams.scheduled_at = payload.scheduled_at;
        }

        const token =
          (await AsyncStorage.getItem("access_token")) ||
          (await AsyncStorage.getItem("token"));

        const coverFileUri = coverMeta?.uri || coverUri;

        let uploadResult;
        try {
          uploadResult = await FileSystem.uploadAsync(
            `${API_CONFIG.BASE_URL}/rooms`,
            coverFileUri,
            {
              httpMethod: "POST",
              uploadType: FileSystem.FileSystemUploadType.MULTIPART,
              fieldName: "room_cover",
              mimeType: coverMeta?.type || "image/jpeg",
              parameters: uploadParams,
              headers: {
                Authorization: token ? `Bearer ${token}` : "",
                Accept: "application/json",
                "X-Platform": Platform.OS,
              },
            },
          );
        } catch (uploadErr) {
          throw new Error(
            `Yükleme başlatılamadı: ${uploadErr?.message || "bilinmeyen"}`,
          );
        }

        let parsedBody = null;
        try {
          parsedBody = uploadResult?.body ? JSON.parse(uploadResult.body) : null;
        } catch {
          parsedBody = null;
        }

        if (uploadResult.status < 200 || uploadResult.status >= 300) {
          const rawBody = String(uploadResult?.body || "");
          const detail =
            parsedBody?.message ||
            (parsedBody?.errors
              ? Object.values(parsedBody.errors).flat().join(" | ")
              : rawBody.slice(0, 200));
          // Sunucu multipart dosyayi reddediyorsa base64 JSON ile tekrar dene.
          if (/failed to upload|y[uü]klenemedi|\buploaded\b/i.test(rawBody)) {
            try {
              const b64 = await FileSystem.readAsStringAsync(coverFileUri, {
                encoding: FileSystem.EncodingType.Base64,
              });
              res = await apiClient.post("/rooms", {
                ...payload,
                room_cover_base64: `data:${
                  coverMeta?.type || "image/jpeg"
                };base64,${b64}`,
              });
            } catch {
              throw new Error(`[${uploadResult?.status}] ${detail || "bilinmeyen"}`);
            }
          } else {
            throw new Error(`[${uploadResult?.status}] ${detail || "bilinmeyen"}`);
          }
        } else {
          res = { data: parsedBody || {} };
        }
      } else {
        res = await apiClient.post("/rooms", payload);
      }
      const roomId = res?.data?.room_id;
      if (!roomId) {
        Alert.alert("Hata", "Oda oluşturuldu ama oda bilgisi alınamadı.");
        return;
      }

      try {
        const raw = await AsyncStorage.getItem(ROOMS_LOCAL_OVERRIDES_KEY);
        const prev = raw ? JSON.parse(raw) : {};
        const next = {
          ...prev,
          [String(roomId)]: {
            room_id: roomId,
            room_cover:
              res.data.room_cover ||
              coverUri ||
              toRoomCoverPresetValue(coverPresetKey),
            tags: selectedTags.map((tag) => ({ id: tag?.id, title: tag?.title || "Etiket" })),
            max_participants: payload.max_participants,
            participant_limit: payload.max_participants,
            capacity: payload.max_participants,
            updated_at: Date.now(),
          },
        };
        await AsyncStorage.setItem(ROOMS_LOCAL_OVERRIDES_KEY, JSON.stringify(next));
      } catch {
        // noop
      }

      if (openMode !== "planned") {
        await openActiveRoomSession({
          roomId,
          roomTitle: payload.room_title,
          minimized: false,
          params: {
            username: currentUser?.username || currentUser?.name || "Psikolog",
            isAdmin: 1,
            isAnonim: allowAnonymous ? 1 : 0,
            roomId,
            profileImage: currentUser?.profile_image || currentUser?.avatar_url || "",
          },
        }, "index");
        router.replace("/");
      } else {
        setShowPlannedSuccessModal(true);
      }
    } catch (err) {
      console.log("ROOM CREATE ERROR:", {
        message: err?.message,
        name: err?.name,
        code: err?.code,
        status: err?.response?.status,
        data: err?.response?.data,
      });
      const serverMessage =
        err?.response?.data?.message ||
        (err?.response?.data?.errors
          ? Object.values(err.response.data.errors).flat().join("\n")
          : null);
      const networkMessage =
        err?.code === "ERR_NETWORK"
          ? "Sunucuya ulaşılamadı. Telefonunun backend ile aynı ağa bağlı olduğundan ve kapak görselinin desteklenen bir JPG/PNG/WEBP dosyası olduğundan emin ol."
          : null;
      Alert.alert("Hata", serverMessage || networkMessage || err?.message || "Oda oluşturulamadı.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.keyboardShell}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
      {!canCreateRoom ? (
        <View style={styles.permissionWrap}>
          <View style={[styles.headerShell, styles.permissionHeaderShell]}>
            <AppHeader
              title="Oda Oluştur"
              subtitle="Yeni bir destek alanı aç"
              showBack
              onBackPress={() => router.back()}
              centerTitle={false}
              bordered
              backgroundColor="#FFFFFF"
              iconButtonStyle={styles.headerIconButton}
              titleStyle={styles.headerTitle}
              subtitleStyle={styles.headerSubtitle}
            />
          </View>

          <View style={styles.permissionCard}>
            <View style={styles.permissionIcon}>
              <Ionicons name="lock-closed-outline" size={28} color={DANGER} />
            </View>
            <Text style={styles.permissionTitle}>Oda açma yetkin yok</Text>
            <Text style={styles.permissionText}>
              Psikolog kullanıcılar ve masa yöneticisi olma eğitimini tamamlayıp yetkisi açılan
              kullanıcılar oda oluşturabilir.
            </Text>
            <TouchableOpacity style={styles.permissionButton} onPress={() => router.back()}>
              <Text style={styles.permissionButtonText}>Geri Dön</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
      >
        <View style={styles.headerShell}>
          <AppHeader
            title="Oda Oluştur"
            subtitle="Yeni bir destek alanı aç"
            showBack
            onBackPress={() => router.back()}
            centerTitle={false}
            bordered
            backgroundColor="#FFFFFF"
            iconButtonStyle={styles.headerIconButton}
            titleStyle={styles.headerTitle}
            subtitleStyle={styles.headerSubtitle}
          />
        </View>

        <View style={styles.coverWrap}>
          {coverUri ? (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={pickCover}
              style={{ flex: 1 }}
            >
              <Image source={{ uri: coverUri }} style={styles.coverImage} />
              <View style={styles.coverOverlayButton}>
                <Ionicons name="camera-outline" size={14} color="#fff" />
                <Text style={styles.coverOverlayText}>Değiştir</Text>
              </View>
            </TouchableOpacity>
          ) : coverPresetKey ? (
            <View style={{ flex: 1 }}>
              <RoomCoverArt
                presetKey={coverPresetKey}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.coverOverlayButton}>
                <Ionicons name="color-palette-outline" size={14} color="#fff" />
                <Text style={styles.coverOverlayText}>Hazır kapak</Text>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={pickCover}
              style={styles.coverFallback}
            >
              <View style={styles.coverFallbackIcon}>
                <Ionicons name="cloud-upload-outline" size={26} color={PRIMARY} />
              </View>
              <Text style={styles.coverFallbackTitle}>Bir kapak seç</Text>
              <Text style={styles.coverFallbackSub}>
                Dokunup kendi görselini yükle ya da aşağıdan hazır bir kapak seç
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.presetSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presetRow}
          >
            {ROOM_COVER_PRESETS.map((preset) => {
              const active = coverPresetKey === preset.key && !coverUri;
              return (
                <TouchableOpacity
                  key={preset.key}
                  activeOpacity={0.85}
                  onPress={() => selectCoverPreset(preset.key)}
                  style={[
                    styles.presetThumb,
                    active && { borderColor: preset.tint, borderWidth: 2 },
                  ]}
                >
                  <RoomCoverArt
                    presetKey={preset.key}
                    style={StyleSheet.absoluteFill}
                  />
                  {active ? (
                    <View
                      style={[
                        styles.presetCheck,
                        { backgroundColor: preset.tint },
                      ]}
                    >
                      <Ionicons name="checkmark" size={13} color="#fff" />
                    </View>
                  ) : null}
                  <Text style={styles.presetThumbLabel} numberOfLines={1}>
                    {preset.label}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={pickCover}
              style={[styles.presetThumb, styles.presetUploadThumb]}
            >
              <Ionicons name="cloud-upload-outline" size={22} color={PRIMARY} />
              <Text style={styles.presetUploadLabel}>Kendi{"\n"}görselim</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.cardHeader}>
            <View style={[styles.cardHeaderIcon, styles.cardHeaderIconSoft]}>
              <Ionicons name="create-outline" size={16} color={PRIMARY} />
            </View>
            <Text style={styles.cardHeaderTitle}>Oda Bilgileri</Text>
          </View>

          <TurkishUppercaseText style={styles.fieldLabel}>Başlık</TurkishUppercaseText>
          <TextInput
            style={formFieldStyle(styles.cardInput, false)}
            placeholder="Odanıza bir isim verin..."
            placeholderTextColor="#C1C9D4"
            value={title}
            onChangeText={setTitle}
            maxLength={60}
          />

          <TurkishUppercaseText style={styles.fieldLabel}>Açıklama</TurkishUppercaseText>
          <TextInput
            style={formFieldStyle([styles.cardInput, styles.cardTextArea], true)}
            placeholder="Neler konuşulacak?"
            placeholderTextColor="#C1C9D4"
            multiline
            value={description}
            onChangeText={setDescription}
            maxLength={250}
          />
          <Text style={styles.counterText}>{description.length}/250</Text>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardHeader}>
              <View style={[styles.cardHeaderIcon, styles.cardHeaderIconSoft]}>
                <Ionicons name="grid-outline" size={16} color={PRIMARY} />
              </View>
              <Text style={styles.cardHeaderTitle}>Etiket Seç</Text>
            </View>
            <TouchableOpacity onPress={() => setCategoryModal(true)} style={styles.cardActionBadge}>
              <Text style={styles.cardActionText}>Tümünü Gör</Text>
            </TouchableOpacity>
          </View>

          <TurkishUppercaseText style={styles.fieldLabel}>Ana Etiketler</TurkishUppercaseText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalScrollContent}
            style={styles.horizontalGroup}
          >
            <View style={styles.chipsRow}>
              {ROOM_TAG_GROUPS.map((group) => {
                const active = selectedMainTagKey === group.key;
                return (
                  <TouchableOpacity
                    key={group.key}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSelectedMainTagKey(group.key)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                      {group.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          {selectedMainTagGroup ? (
            <>
              <TurkishUppercaseText style={[styles.fieldLabel, { marginTop: 18 }]}>{selectedMainTagGroup.title}</TurkishUppercaseText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalScrollContent}
                style={styles.horizontalGroup}
              >
                <View style={styles.subTagsRow}>
                  {selectedMainTagGroup.items.map((label) => {
                    const active = selectedTags.some(
                      (tag) =>
                        normalizeLookupKey(tag?.title || tag?.name || "") === normalizeLookupKey(label)
                    );
                    const matchedTag = findBestTagMatch(tagsByCategory, label);

                    return (
                      <TouchableOpacity
                        key={label}
                        style={[styles.subTagChip, active && styles.subTagChipActive]}
                        onPress={() =>
                          setSelectedTags((prev) => {
                            if (active) {
                              return prev.filter(
                                (tag) =>
                                  normalizeLookupKey(tag?.title || tag?.name || "") !== normalizeLookupKey(label)
                              );
                            }

                            return [
                              ...prev,
                              {
                                id: matchedTag?.id || `local-${normalizeLookupKey(label)}`,
                                backendId: matchedTag?.id || null,
                                title: label,
                                name: label,
                              },
                            ];
                          })
                        }
                      >
                        <Text style={[styles.subTagText, active && styles.subTagTextActive]} numberOfLines={1}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            </>
          ) : null}
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.cardHeader}>
            <View style={[styles.cardHeaderIcon, styles.cardHeaderIconSoft]}>
              <Ionicons name="calendar-outline" size={16} color={PRIMARY} />
            </View>
            <Text style={styles.cardHeaderTitle}>Açılış Zamanı</Text>
          </View>

          <View style={styles.inlineDivider} />

          <View style={styles.openModeRow}>
            {[
              { key: "now", label: "Hemen Aç", icon: "flash-outline" },
              { key: "planned", label: "Planla", icon: "time-outline" },
            ].map((opt) => {
              const selected = openMode === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.openModeBtn, selected && styles.openModeBtnActive]}
                  onPress={() => setOpenMode(opt.key)}
                >
                  <Ionicons name={opt.icon} size={16} color={selected ? "#fff" : "#94A3B8"} />
                  <Text style={[styles.openModeBtnText, selected && styles.openModeBtnTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {openMode === "planned" ? (
            <>
              <TouchableOpacity style={styles.scheduleBtn} onPress={openSchedulePicker}>
                <Ionicons name="calendar" size={18} color={PRIMARY} />
                <Text style={styles.scheduleBtnText}>{formatScheduleLabel(scheduledAt)}</Text>
                <Ionicons name="chevron-down" size={16} color="#94A3B8" />
              </TouchableOpacity>
              <Text style={styles.scheduleHint}>
                Kullanıcılar bu odaya önceden yer ayırtabilir. Kapasite dolunca rezervasyon kapanır.
              </Text>
            </>
          ) : null}
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.cardHeader}>
            <View style={[styles.cardHeaderIcon, styles.cardHeaderIconSoft]}>
              <Ionicons name="people-outline" size={16} color={PRIMARY} />
            </View>
            <Text style={styles.cardHeaderTitle}>Kapasite</Text>
          </View>

          <View style={styles.inlineDivider} />

          <TurkishUppercaseText style={[styles.fieldLabel, { marginTop: 12 }]}>Maksimum Kişi</TurkishUppercaseText>
          <View style={styles.personRow}>
            {PERSON_OPTIONS.map((count) => {
              const selected = count === personLimit;
              return (
                <TouchableOpacity
                  key={String(count)}
                  style={[styles.personBtn, selected && styles.personBtnActive]}
                  onPress={() => setPersonLimit(count)}
                >
                  {count === 0 ? (
                    <Ionicons
                      name="infinite-outline"
                      size={18}
                      color={selected ? "#fff" : "#94A3B8"}
                    />
                  ) : (
                    <Text style={[styles.personText, selected && styles.personTextActive]}>{count}</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.cardHeader}>
            <View style={[styles.cardHeaderIcon, styles.cardHeaderIconSoft]}>
              <Ionicons name="options-outline" size={16} color={PRIMARY} />
            </View>
            <Text style={styles.cardHeaderTitle}>Oda Ayarları</Text>
          </View>

          <View style={styles.settingsList}>
            <SettingRow
              icon="mic-outline"
              title="Serbest Mikrofon"
              sub="Herkes konuşabilir."
              value={allowFreeMic}
              onChange={setAllowFreeMic}
            />
          </View>

          {allowAnonymous ? (
            <View style={styles.anonInfoNote}>
              <View style={styles.anonInfoIcon}>
                <Ionicons name="eye-off-outline" size={15} color={PRIMARY} />
              </View>
              <Text style={styles.anonInfoText}>
                Bilgin olsun: abonelikleri olan katılımcılar bu odaya{" "}
                <Text style={styles.anonInfoStrong}>rumuz (anonim)</Text> ile de
                katılabilir. Rumuzlu katılanların ismi “Rumuz” görünür, fotoğrafı
                gizlenir; oda kuralların yine herkes için geçerlidir.
              </Text>
            </View>
          ) : null}
        </View>

        <TouchableOpacity
          style={[styles.createBtn, !canSubmit && styles.createBtnDisabled]}
          disabled={!canSubmit}
          onPress={createRoom}
        >
          <Ionicons name="flash-outline" size={20} color="#fff" />
          <Text style={styles.createBtnText}>
            {loading
              ? "Oluşturuluyor..."
              : openMode === "planned"
                ? "Odayı Planla"
                : "Odayı Başlat"}
          </Text>
        </TouchableOpacity>

        <Text style={styles.footerHint}>
          Oda oluşturarak topluluk kurallarına ve gizlilik politikasına uyduğunuzu kabul etmiş olursunuz.
        </Text>
      </ScrollView>
      )}

      <Modal visible={categoryModal} transparent animationType="slide" onRequestClose={() => setCategoryModal(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setCategoryModal(false)}>
          <Pressable style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Ana Etiket Seç</Text>
            <ScrollView contentContainerStyle={styles.modalScrollContent}>
              {ROOM_TAG_GROUPS.map((group) => {
                const active = selectedMainTagKey === group.key;
                return (
                  <TouchableOpacity
                    key={group.key}
                    style={[styles.modalItem, active && styles.modalItemActive]}
                    onPress={() => {
                      setSelectedMainTagKey(group.key);
                      setCategoryModal(false);
                    }}
                  >
                    <Text style={[styles.modalItemText, active && styles.modalItemTextActive]}>{group.title}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {Platform.OS === "ios" ? (
        <Modal
          visible={iosPickerVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setIosPickerVisible(false)}
        >
          <Pressable style={styles.modalOverlay} onPress={() => setIosPickerVisible(false)}>
            <Pressable
              style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
              onPress={() => {}}
            >
              <View style={styles.modalHandle} />
              <Text style={styles.modalTitle}>Başlangıç Zamanı</Text>
              <DateTimePicker
                value={scheduledAt}
                mode="datetime"
                locale="tr-TR"
                display="spinner"
                minimumDate={new Date()}
                onChange={(_, d) => d && setScheduledAt(d)}
                themeVariant="light"
                textColor="#111827"
                accentColor={PRIMARY}
              />
              <TouchableOpacity
                style={styles.successButton}
                onPress={() => setIosPickerVisible(false)}
              >
                <Text style={styles.successButtonText}>Tamam</Text>
              </TouchableOpacity>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}

      <Modal
        visible={showPlannedSuccessModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowPlannedSuccessModal(false);
          router.replace("/");
        }}
      >
        <View style={styles.successOverlay}>
          <Pressable
            style={styles.successBackdrop}
            onPress={() => {
              setShowPlannedSuccessModal(false);
              router.replace("/");
            }}
          />
          <View style={styles.successCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
            <View style={styles.successIconWrap}>
              <Ionicons name="calendar-outline" size={28} color="#fff" />
            </View>
            <Text style={styles.successTitle}>Oda Planlandı</Text>
            <Text style={styles.successText}>
              Harika, sohbet odan kaydedildi. Yer ayırtan kullanıcılara ve sana başlamadan 10 dakika önce bildirim göndereceğiz. Planlı odalarını “Planlı Odalarım” ekranından yönetebilirsin.
            </Text>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.successButton}
              onPress={() => {
                setShowPlannedSuccessModal(false);
                router.replace("/rooms/planned");
              }}
            >
              <Text style={styles.successButtonText}>Planlı Odalarıma Git</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function SettingRow({ icon, title, sub, value, onChange }) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingInfoRow}>
        <View style={styles.settingIconBox}>
          <Ionicons name={icon} size={18} color="#64748B" />
        </View>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.settingTitle}>{title}</Text>
          <Text style={styles.settingSub}>{sub}</Text>
        </View>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: "#E2E8F0", true: PRIMARY }}
        thumbColor="#fff"
        ios_backgroundColor="#E2E8F0"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  openModeRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  openModeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: SURFACE_MUTED,
  },
  openModeBtnActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  openModeBtnText: { fontSize: 14, fontWeight: "700", color: TEXT_MUTED },
  openModeBtnTextActive: { color: "#fff" },
  scheduleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: SURFACE,
  },
  scheduleBtnText: { flex: 1, fontSize: 14, fontWeight: "600", color: TEXT },
  scheduleHint: { marginTop: 8, fontSize: 12, lineHeight: 17, color: TEXT_MUTED },
  safe: { flex: 1, backgroundColor: BG },
  keyboardShell: {
    flex: 1,
  },
  container: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 96,
    backgroundColor: BG,
    flexGrow: 1,
  },
  headerShell: {
    paddingTop: 0,
    paddingBottom: 12,
    backgroundColor: "#FFFFFF",
    marginHorizontal: -16,
    marginBottom: 4,
  },
  headerIconButton: {
    borderColor: BORDER,
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: TEXT,
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#8A94A6",
    marginTop: 2,
  },
  introCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: SURFACE,
    padding: 16,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  introIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: `${PRIMARY}12`,
    alignItems: "center",
    justifyContent: "center",
  },
  introBody: {
    flex: 1,
  },
  introTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: TEXT,
  },
  introText: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 20,
    color: TEXT_MUTED,
  },
  coverWrap: {
    marginTop: 0,
    width: "100%",
    height: 170,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: SURFACE,
    position: "relative",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: BORDER,
  },
  coverImage: {
    width: "100%",
    height: "100%",
  },
  presetSection: {
    marginBottom: 16,
  },
  presetRow: {
    paddingHorizontal: 2,
    gap: 10,
  },
  presetThumb: {
    width: 104,
    height: 66,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: SURFACE_MUTED,
    borderWidth: 1,
    borderColor: BORDER,
    justifyContent: "flex-end",
  },
  presetThumbLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#FFFFFF",
    paddingHorizontal: 7,
    paddingVertical: 4,
    backgroundColor: "rgba(15,23,42,0.32)",
  },
  presetCheck: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  presetUploadThumb: {
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderStyle: "dashed",
    borderColor: PRIMARY,
    backgroundColor: "#FFF6F3",
  },
  presetUploadLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: PRIMARY,
    textAlign: "center",
    lineHeight: 13,
  },
  coverFallback: {
    flex: 1,
    backgroundColor: SURFACE,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  coverFallbackIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${PRIMARY}12`,
    alignItems: "center",
    justifyContent: "center",
  },
  coverFallbackTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: TEXT,
  },
  coverFallbackSub: {
    fontSize: 12,
    fontWeight: "500",
    color: "#94A3B8",
  },
  coverOverlayButton: {
    position: "absolute",
    right: 12,
    bottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  coverOverlayText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#fff",
  },
  sectionCard: {
    backgroundColor: SURFACE,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: BORDER,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  cardHeaderIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  cardHeaderIconSoft: {
    backgroundColor: `${PRIMARY}12`,
  },
  cardHeaderTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: TEXT,
  },
  cardActionBadge: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BORDER,
  },
  cardActionText: {
    fontSize: 12,
    fontWeight: "700",
    color: PRIMARY,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: TEXT_MUTED,
    marginBottom: 8,
    marginLeft: 2,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  cardInput: {
    backgroundColor: SURFACE_MUTED,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 14,
    fontWeight: "600",
    color: TEXT,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 14,
  },
  cardTextArea: {
    height: 85,
    paddingTop: 16,
    textAlignVertical: "top",
  },
  counterText: {
    fontSize: 11,
    fontWeight: "500",
    color: "#9AA4B2",
    textAlign: "right",
    marginTop: -10,
  },
  horizontalGroup: {
    marginTop: 0,
  },
  horizontalScrollContent: {
    paddingRight: 8,
  },
  chipsRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  twoRowColumn: {
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: SURFACE_MUTED,
    borderWidth: 1,
    borderColor: BORDER,
  },
  chipActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: TEXT_MUTED,
  },
  chipTextActive: {
    color: "#fff",
  },
  subTagsRow: {
    flexDirection: "row",
    paddingTop: 2,
    paddingBottom: 4,
    gap: 8,
    alignItems: "center",
  },
  subTagChip: {
    minWidth: 112,
    height: 36,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: SURFACE_MUTED,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  subTagChipActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  subTagText: {
    color: TEXT_MUTED,
    fontSize: 12,
    fontWeight: "600",
  },
  subTagTextActive: {
    color: "#fff",
  },
  subTagEmptyState: {
    minWidth: 240,
    minHeight: 70,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FBFCFE",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
   ...EMPTY_LAYOUT },
  subTagEmptyText: {
    color: TEXT_MUTED,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "600",
    textAlign: "center",
   ...EMPTY_DESCRIPTION },
  scrollTrack: {
    marginTop: 8,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#E8ECF1",
    overflow: "hidden",
  },
  scrollThumb: {
    height: "100%",
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
  },
  modeWrap: {
    marginTop: 14,
    borderRadius: 16,
    backgroundColor: SURFACE_MUTED,
    padding: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modeBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modeBtnActive: {
    backgroundColor: PRIMARY,
  },
  modeText: {
    color: "#60708A",
    fontSize: 13,
    fontWeight: "700",
  },
  modeTextActive: {
    color: "#fff",
  },
  dateTimeRow: {
    marginTop: 14,
    flexDirection: "row",
    gap: 10,
  },
  dateCard: {
    flex: 1,
    minHeight: 70,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: SURFACE_MUTED,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dateIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: `${PRIMARY}12`,
    alignItems: "center",
    justifyContent: "center",
  },
  dateLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94A3B8",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  dateValue: {
    color: TEXT,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 2,
  },
  inlineDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 6,
  },
  personRow: {
    marginTop: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  personBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: SURFACE_MUTED,
  },
  personBtnActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  personText: {
    fontSize: 15,
    fontWeight: "800",
    color: TEXT_MUTED,
  },
  personTextActive: {
    color: "#fff",
  },
  settingsList: {
    borderRadius: 16,
    overflow: "hidden",
  },
  anonInfoNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 14,
    padding: 13,
    borderRadius: 14,
    backgroundColor: "#FBF1EE",
    borderWidth: 1,
    borderColor: "#F0DED8",
  },
  anonInfoIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F3DED9",
  },
  anonInfoText: {
    flex: 1,
    color: "#8A5B52",
    fontSize: 12.5,
    lineHeight: 19,
  },
  anonInfoStrong: {
    fontWeight: "800",
    color: "#7A3B33",
  },
  settingRow: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  settingInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    marginRight: 12,
  },
  settingIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: SURFACE_MUTED,
    alignItems: "center",
    justifyContent: "center",
  },
  settingTitle: {
    color: TEXT,
    fontSize: 14,
    fontWeight: "700",
  },
  settingSub: {
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "500",
    marginTop: 2,
  },
  rowDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
  },
  createBtn: {
    marginTop: 8,
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  createBtnDisabled: {
    backgroundColor: "#CBD5E1",
  },
  createBtnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
  footerHint: {
    marginTop: 12,
    marginBottom: 12,
    color: "#B0B8C4",
    textAlign: "center",
    fontSize: 11,
    lineHeight: 17,
    paddingHorizontal: 40,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.32)",
    justifyContent: "flex-end",
  },
  modalCard: {
    maxHeight: "70%",
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  modalHandle: {
    width: 42,
    height: 5,
    borderRadius: 999,
    backgroundColor: "#D6DCE5",
    alignSelf: "center",
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1E293B",
    marginBottom: 16,
    textAlign: "center",
  },
  modalScrollContent: {
    paddingBottom: 8,
  },
  modalItem: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    alignItems: "center",
    flexDirection: "row",
    backgroundColor: "#F8FAFC",
    marginBottom: 8,
    borderWidth: 1,
    borderColor: BORDER,
  },
  modalItemActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  modalItemText: {
    color: "#1E293B",
    fontWeight: "600",
  },
  modalItemTextActive: {
    color: "#fff",
  },
  successOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "stretch",
    paddingHorizontal: 0,
    backgroundColor: "rgba(15,23,42,0.28)",

    padding: 0, paddingBottom: 0,
  },
  successBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  successCard: {
    width: "100%",
    borderRadius: 0,
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0,
    shadowRadius: 24,
    elevation: 0,

    maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, marginBottom: 0,
  },
  successIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 10,
    textAlign: "center",
  },
  successText: {
    fontSize: 15,
    lineHeight: 22,
    color: "#64748B",
    textAlign: "center",
    marginBottom: 22,
  },
  successButton: {
    minWidth: 164,
    height: 52,
    borderRadius: 26,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  successButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
  permissionWrap: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  permissionHeaderShell: {
    marginHorizontal: 0,
  },
  permissionCard: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: BORDER,
  },
  permissionIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
  },
  permissionTitle: {
    marginTop: 14,
    fontSize: 18,
    fontWeight: "800",
    color: TEXT,
    textAlign: "center",
  },
  permissionText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 22,
    color: TEXT_MUTED,
    textAlign: "center",
  },
  permissionButton: {
    marginTop: 18,
    minWidth: 132,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  permissionButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
});
