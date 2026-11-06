import { formContainerStyle } from "../src/theme/formInput";
import CoverCropModal from "../components/CoverCropModal";
import ProfileCoverFallback from "../components/ProfileCoverFallback";
import { showProfilePhotoOptions } from "../src/lib/profilePhotoOptions";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "../src/lib/safeNavigation";
import Modal from "../components/AppModal";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AppButton from "../components/AppButton";
import AppAlert from "../components/AppAlert";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import { queryClient } from "../src/lib/queryClient";
import { API_CONFIG } from "../src/config/api";
import { fileToBase64DataUri, postWithMediaFallback } from "../src/lib/mediaUpload";
import { optimizeImageForUpload } from "../src/lib/optimizeImageUpload";
import { queryKeys } from "../src/services/queryOptions";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const GENDER_OPTIONS = [
  { key: "female", label: "Kadın" },
  { key: "male", label: "Erkek" },
  { key: "unspecified", label: "Diğer" },
];
const PROFILE_FIELD_LABELS = {
  full_name: "Ad soyad",
  username: "Kullanıcı adı",
  bio: "Biyografi",
  email: "E-posta",
  gender: "Cinsiyet",
  birth_date: "Doğum tarihi",
  profile_image: "Profil fotoğrafı",
  cover_image: "Kapak fotoğrafı",
};

const translateProfileErrorMessage = (message, fieldKey) => {
  const raw = String(message || "").trim();
  if (!raw) return PROFILE_FIELD_LABELS[fieldKey] ? `${PROFILE_FIELD_LABELS[fieldKey]} alanını kontrol et.` : "Lütfen bilgileri kontrol et.";

  const lower = raw.toLocaleLowerCase("tr-TR");
  const label = PROFILE_FIELD_LABELS[fieldKey] || "Bu alan";

  if (lower.includes("required")) return `${label} zorunludur.`;
  if (lower.includes("must be a valid email")) return "Geçerli bir e-posta adresi gir.";
  if (lower.includes("has already been taken")) return `${label} zaten kullanımda.`;
  if (lower.includes("must be at least")) return `${label} için girilen değer çok kısa.`;
  if (lower.includes("may not be greater than")) return `${label} için girilen değer çok uzun.`;
  if (lower.includes("must be a string")) return `${label} metin olmalıdır.`;
  if (lower.includes("must be a date")) return "Geçerli bir doğum tarihi seç.";
  if (lower.includes("must be an image")) return "Lütfen geçerli bir profil fotoğrafı seç.";
  if (lower.includes("invalid")) return `${label} geçerli değil.`;

  return raw
    .replace(/^The\s+/i, "")
    .replace(/\.$/, "")
    .replace(/\bmust be\b/gi, "olmalıdır")
    .replace(/\brequired\b/gi, "zorunludur");
};

const buildProfileErrorMessage = (error) => {
  const responseData = error?.response?.data || {};
  const errors = responseData?.errors;

  if (errors && typeof errors === "object") {
    const lines = Object.entries(errors)
      .flatMap(([fieldKey, fieldErrors]) =>
        (Array.isArray(fieldErrors) ? fieldErrors : [fieldErrors]).map((item) =>
          `• ${translateProfileErrorMessage(item, fieldKey)}`
        )
      )
      .filter(Boolean);

    if (lines.length) {
      return `Lütfen şu alanları düzelt:\n${lines.join("\n")}`;
    }
  }

  const message = String(responseData?.message || error?.message || "").trim();
  if (!message) return "Profil güncellenemedi. Lütfen tekrar dene.";
  if (message.toLocaleLowerCase("tr-TR").includes("validation")) {
    return "Bazı profil bilgileri geçersiz görünüyor. Lütfen alanları kontrol et.";
  }
  return message;
};

const formatBirthDateToYMD = (input) => {
  const value = String(input || "").trim();
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return value.slice(0, 10);

  if (/^\d{10,13}$/.test(value)) {
    const numeric = Number(value);
    const timestamp = value.length === 13 ? numeric : numeric * 1000;
    const parsed = new Date(timestamp);
    if (!Number.isNaN(parsed.getTime())) {
      const year = parsed.getFullYear();
      const month = String(parsed.getMonth() + 1).padStart(2, "0");
      const day = String(parsed.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }

  const directDate = new Date(value);
  if (!Number.isNaN(directDate.getTime())) {
    const year = directDate.getFullYear();
    const month = String(directDate.getMonth() + 1).padStart(2, "0");
    const day = String(directDate.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  const parts = value.split(/[./-]/);
  if (parts.length !== 3) return "";
  const [day, month, year] = parts.map((part) => String(part || "").trim());
  if (!day || !month || !year || year.length !== 4) return "";
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
};

const formatDateDisplay = (date) => {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear());
  return `${day} / ${month} / ${year}`;
};

const normalizePickerDate = (date) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  return new Date(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    12,
    0,
    0,
    0
  );
};

const normalizeBirthDateForDisplay = (value) => {
  const normalized = formatBirthDateToYMD(value);
  if (!normalized) return "";
  const [year, month, day] = normalized.split("-");
  return `${day} / ${month} / ${year}`;
};

const parseYmdToLocalDate = (value) => {
  const normalized = formatBirthDateToYMD(value);
  if (!normalized) return null;
  const [year, month, day] = normalized.split("-").map(Number);
  if (!year || !month || !day) return null;
  const parsed = new Date(year, month - 1, day);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const resolveMediaUrl = (raw) => {
  const value = String(raw || "").trim();
  if (!value) return "";
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  const cleaned = value.replace(/^\/+/, "");
  if (cleaned.startsWith("storage/")) {
    return `${API_CONFIG.FRONT_URL}${cleaned}`;
  }
  return `${API_CONFIG.FRONT_URL}${cleaned}`;
};

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const coverHeight = 138 + insets.top;
  const [coverImage, setCoverImage] = useState(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [removeCoverImage, setRemoveCoverImage] = useState(false);
  const [coverCropAsset, setCoverCropAsset] = useState(null);
  const scrollViewRef = useRef(null);
  const bioFocusedRef = useRef(false);
  const [profile, setProfile] = useState({
    full_name: "",
    username: "",
    bio: "",
    email: "",
    gender: "",
    birth_date: "",
  });
  const [loading, setLoading] = useState(true);
  const [coverAtTop, setCoverAtTop] = useState(true);
  useFocusEffect(useCallback(() => {
    const entry = StatusBar.pushStackEntry({
      barStyle: !loading && coverAtTop ? "light-content" : "dark-content",
      backgroundColor: "transparent",
      translucent: true,
    });
    return () => StatusBar.popStackEntry(entry);
  }, [loading, coverAtTop]));
  const [saving, setSaving] = useState(false);
  const [profileImage, setProfileImage] = useState(null);
  const [removeProfileImage, setRemoveProfileImage] = useState(false);
  const [profilePreview, setProfilePreview] = useState("");
  const [genderModalVisible, setGenderModalVisible] = useState(false);
  const [birthDateModalVisible, setBirthDateModalVisible] = useState(false);
  const [birthDateValue, setBirthDateValue] = useState(new Date(2000, 0, 1));
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [errorAlert, setErrorAlert] = useState({ visible: false, message: "" });
  const { data } = useProfileQuery();
  const [hydratedProfile, setHydratedProfile] = useState(null);

  if (data && data !== hydratedProfile) {
    setHydratedProfile(data);
    setProfile({
      full_name: data.full_name || data.name || "",
      username: data.username || "",
      bio: data.bio || "",
      email: data.email || "",
      gender: data.gender || "",
      birth_date: normalizeBirthDateForDisplay(data.birth_date || ""),
    });
    setProfilePreview(resolveMediaUrl(data?.profile_image || data?.avatar_url || ""));
    setCoverPreview(resolveMediaUrl(data?.cover_image || data?.cover_profile || data?.background_image || data?.cover_url || ""));
    setLoading(false);
  }

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const sub = Keyboard.addListener(showEvent, () => {
      if (!bioFocusedRef.current) return;
      requestAnimationFrame(() => {
        scrollViewRef.current?.scrollToEnd?.({ animated: true });
      });
    });

    return () => sub.remove();
  }, []);

  const setField = (key, value) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
  };

  const openBirthDatePicker = () => {
    const nextDate = parseYmdToLocalDate(profile.birth_date);
    if (nextDate) {
      setBirthDateValue(nextDate);
    }
    setBirthDateModalVisible(true);
  };

  const handleBirthDateChange = (event, date) => {
    if (Platform.OS === "android") {
      if (event?.type === "dismissed") {
        setBirthDateModalVisible(false);
        return;
      }
      if (date) {
        const normalizedDate = normalizePickerDate(date);
        if (normalizedDate) {
          setBirthDateValue(normalizedDate);
          setField("birth_date", formatDateDisplay(normalizedDate));
        }
      }
      setBirthDateModalVisible(false);
      return;
    }

    if (date) {
      const normalizedDate = normalizePickerDate(date);
      if (normalizedDate) {
        setBirthDateValue(normalizedDate);
      }
    }
  };

  const confirmBirthDate = () => {
    setField("birth_date", formatDateDisplay(birthDateValue));
    setBirthDateModalVisible(false);
  };

  const focusBioField = () => {
    bioFocusedRef.current = true;
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollToEnd?.({ animated: true });
    });
  };

  const genderLabel = GENDER_OPTIONS.find((option) => option.key === profile.gender)?.label || "";

  const pickProfileImage = () => {
    if (saving) return;
    showProfilePhotoOptions({
      title: "Profil fotoğrafı",
      onSelect: asset => {
        setRemoveProfileImage(false);
        setProfileImage(asset);
        setProfilePreview(asset.uri);
      },
      onRemove: () => {
        setRemoveProfileImage(true);
        setProfileImage(null);
        setProfilePreview("");
      },
    });
  };

  const pickCoverImage = () => {
    if (saving) return;
    showProfilePhotoOptions({
      title: "Kapak fotoğrafı",
      crop: false,
      onSelect: setCoverCropAsset,
      onRemove: () => {
        setCoverImage(null);
        setCoverPreview("");
        setRemoveCoverImage(true);
      },
    });
  };

  const submitProfile = async () => {
    if (saving) return;
    setSaving(true);
    try {
      // Avatari yuklemeden once ~100KB'a kucult: hem multipart hem base64
      // fallback cok daha hizli/guvenilir olur (yavas test sunucusunda 20sn
      // timeout'a takilmaz).
      let optimizedAvatar = null;
      if (profileImage?.uri) {
        try {
          optimizedAvatar = await optimizeImageForUpload(profileImage, "avatar");
        } catch {
          optimizedAvatar = {
            uri: profileImage.uri,
            name: profileImage.fileName || "profile.jpg",
            type: profileImage.mimeType || "image/jpeg",
          };
        }
      }

      const optimizedCover = coverImage?.uri
        ? await optimizeImageForUpload(coverImage, "cover")
        : null;
      const formData = new FormData();
      if (removeCoverImage) formData.append("remove_cover_image", "1");
      if (optimizedCover?.uri) formData.append("cover_image", {
        uri: optimizedCover.uri,
        name: optimizedCover.name || "cover.jpg",
        type: optimizedCover.type || "image/jpeg",
      });
      if (removeProfileImage) formData.append("remove_profile_image", "1");
      ["full_name", "username", "bio", "email", "gender", "birth_date"].forEach((key) => {
        const value = profile[key];
        if (value !== undefined && value !== null && value !== "") {
          formData.append(key, key === "birth_date" ? formatBirthDateToYMD(value) : value);
        }
      });

      if (optimizedAvatar?.uri) {
        formData.append("profile_image", {
          uri: optimizedAvatar.uri,
          name: optimizedAvatar.name || "profile.jpg",
          type: optimizedAvatar.type || "image/jpeg",
        });
      }

      const textOnlyFields = {};
      ["full_name", "username", "bio", "email", "gender", "birth_date"].forEach(
        (key) => {
          const value = profile[key];
          if (value !== undefined && value !== null && value !== "") {
            textOnlyFields[key] =
              key === "birth_date" ? formatBirthDateToYMD(value) : value;
          }
        },
      );

      const response = await postWithMediaFallback({
        path: "/profile",
        form: formData,
        jsonFallback: async () => {
          const body = { ...textOnlyFields, ...(removeProfileImage ? { remove_profile_image: true } : {}) };
          if (removeCoverImage) body.remove_cover_image = true;
          if (optimizedCover?.uri) body.cover_image_base64 = await fileToBase64DataUri(
            optimizedCover.uri, optimizedCover.name || "cover.jpg", optimizedCover.type || "image/jpeg"
          );
          if (optimizedAvatar?.uri) {
            body.profile_image_base64 = await fileToBase64DataUri(
              optimizedAvatar.uri,
              optimizedAvatar.name || "profile.jpg",
              optimizedAvatar.type || "image/jpeg",
            );
          }
          return body;
        },
      });
      queryClient.setQueryData(queryKeys.profile(), response?.data || data || null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.profile() });

      setShowSuccessModal(true);
    } catch (e) {
      setErrorAlert({
        visible: true,
        message: buildProfileErrorMessage(e),
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loaderScreen}>
        <ActivityIndicator color={PRIMARY} size="large" />
      </View>
    );
  }

  return (
    <SafeAreaView edges={["left","right"]} style={styles.screen}>
      {coverCropAsset && <CoverCropModal
        asset={coverCropAsset}
        aspectRatio={screenWidth / coverHeight}
        onClose={() => setCoverCropAsset(null)}
        onConfirm={asset => {
          setCoverImage(asset);
          setCoverPreview(asset.uri);
          setRemoveCoverImage(false);
          setCoverCropAsset(null);
        }}
      />}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          ref={scrollViewRef}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          automaticallyAdjustsScrollIndicatorInsets={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 20 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          scrollEventThrottle={16}
          onScroll={({ nativeEvent }) => setCoverAtTop(nativeEvent.contentOffset.y < coverHeight - insets.top)}
        >
          <View>
            <View style={[styles.cover, { height: coverHeight }]}>
              {coverPreview ? <Image source={{ uri: coverPreview }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <ProfileCoverFallback />}
              <TouchableOpacity accessibilityLabel="Kapak fotoğrafını değiştir" disabled={saving} onPress={pickCoverImage} style={StyleSheet.absoluteFill} />
              <LinearGradient
                pointerEvents="none"
                colors={["rgba(0,0,0,0.62)", "rgba(0,0,0,0)"]}
                style={[styles.coverScrim, { height: insets.top + 80 }]}
              />
              <AppHeader
                title="Profili düzenle"
                showBack
                transparent
                bordered={false}
                elevated={false}
                onBackPress={() => router.canGoBack() ? router.back() : router.replace("/home")}
                titleStyle={styles.editTitle}
                style={[styles.coverHeader, { top: insets.top }]}
              />
              <TouchableOpacity accessibilityLabel="Kapak fotoğrafını değiştir" disabled={saving} onPress={pickCoverImage} style={[styles.photoButton, styles.coverEdit]}>
                <Ionicons name="image-outline" size={20} color="#252A34" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity accessibilityLabel="Profil fotoğrafını değiştir" disabled={saving} onPress={pickProfileImage} style={styles.editAvatar}>
              {profilePreview ? <Image source={{ uri: profilePreview }} style={styles.editAvatarImage} /> : (
                <View style={[styles.avatarFallback, styles.editAvatarImage]}>
                  <Text style={styles.avatarFallbackText}>{String(profile.full_name || profile.username || "?").slice(0, 1).toLocaleUpperCase("tr-TR")}</Text>
                </View>
              )}
              <View style={styles.avatarEditIcon}><Ionicons name="camera-outline" size={14} color="#FFFFFF" /></View>
            </TouchableOpacity>
            <Text style={styles.photoHint}>Kapak ve profil fotoğrafına dokunarak güncelleyebilirsin.</Text>
          </View>

          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>Temel Bilgiler</Text>
              <Field
                icon="person-outline"
                label="Ad Soyad"
                value={profile.full_name}
                onChangeText={(v) => setField("full_name", v)}
              />
              <Field
                icon="at-outline"
                label="Kullanıcı Adı"
                value={profile.username}
                onChangeText={(v) => setField("username", v)}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="kullanici_adi"
              />
            <Field
              icon="mail-outline"
              label="E-posta"
              value={profile.email}
              onChangeText={(v) => setField("email", v)}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Field
              icon="create-outline"
              label="Biyografi"
              value={profile.bio}
              onChangeText={(v) => setField("bio", v)}
              onFocus={focusBioField}
              onBlur={() => {
                bioFocusedRef.current = false;
              }}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              style={styles.textarea}
            />

            <SelectField
              icon="male-female-outline"
              label="Cinsiyet"
              value={genderLabel}
              placeholder="Seçiniz"
              onPress={() => setGenderModalVisible(true)}
            />

            <SelectField
              icon="calendar-outline"
              label="Doğum Tarihi"
              value={profile.birth_date}
              placeholder="Gün / Ay / Yıl"
              onPress={openBirthDatePicker}
            />
          </View>

          <View style={{ marginHorizontal: 20 }}>
          <AppButton
            title="Değişiklikleri Kaydet"
            variant="primary"
            size="lg"
            fullWidth
            loading={saving}
            iconRight={<Ionicons name="arrow-forward" />}
            onPress={submitProfile}
          />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {coverAtTop && insets.top > 0 ? <LinearGradient
        pointerEvents="none"
        colors={["rgba(0,0,0,0.5)", "rgba(0,0,0,0)"]}
        style={[styles.statusBarScrim, { height: insets.top + 20 }]}
      /> : null}

      <Modal
        visible={genderModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setGenderModalVisible(false)}
      >
        <View style={styles.dateModalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setGenderModalVisible(false)}
          />
          <View style={[styles.dateSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.dateSheetHandle} />
            <View style={styles.dateSheetHeader}>
              <Text style={styles.dateSheetTitle}>Cinsiyet</Text>
              <TouchableOpacity
                style={styles.dateSheetClose}
                onPress={() => setGenderModalVisible(false)}
              >
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>
            <View style={styles.genderModalList}>
              {GENDER_OPTIONS.map((item) => (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.genderOption, profile.gender === item.key && styles.genderOptionActive]}
                  onPress={() => {
                    setField("gender", item.key);
                    setGenderModalVisible(false);
                  }}
                >
                  <Text
                    style={[
                      styles.genderOptionText,
                      profile.gender === item.key && styles.genderOptionTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {Platform.OS === "ios" ? (
        <Modal
          visible={birthDateModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setBirthDateModalVisible(false)}
        >
          <View style={styles.dateModalBackdrop}>
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              onPress={() => setBirthDateModalVisible(false)}
            />
            <View style={[styles.dateSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
              <View style={styles.dateSheetHandle} />
              <View style={styles.dateSheetHeader}>
                <Text style={styles.dateSheetTitle}>Doğum Tarihi</Text>
                <TouchableOpacity
                  style={styles.dateSheetClose}
                  onPress={() => setBirthDateModalVisible(false)}
                >
                  <Ionicons name="close" size={20} color="#64748B" />
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={birthDateValue}
                mode="date"
                locale="tr-TR"
                display="spinner"
                maximumDate={new Date()}
                onChange={handleBirthDateChange}
                themeVariant="light"
                textColor="#111827"
                accentColor={PRIMARY}
                style={styles.datePicker}
              />
              <AppButton title="Tarihi Onayla" variant="primary" size="md" fullWidth onPress={confirmBirthDate} />
            </View>
          </View>
        </Modal>
      ) : null}

      {Platform.OS === "android" && birthDateModalVisible ? (
        <DateTimePicker
          value={birthDateValue}
          mode="date"
          display="default"
          maximumDate={new Date()}
          onChange={handleBirthDateChange}
        />
      ) : null}

      <AppAlert visible={showSuccessModal} title="Kaydedildi" message="Profil bilgileri güncellendi."
        onClose={() => { setShowSuccessModal(false); router.back(); }} />

      <AppAlert
        visible={errorAlert.visible}
        title="Hata"
        message={errorAlert.message}
        onClose={() => setErrorAlert({ visible: false, message: "" })}
      />
    </SafeAreaView>
  );
}

function Field({ icon, label, style, containerStyle, ...props }) {
  return (
    <View style={[styles.field, containerStyle]}>
      <Text style={styles.label}>{label}</Text>
      <View style={[formContainerStyle(styles.inputWrap), props.multiline && styles.inputWrapTextarea]}>
        {icon ? <Ionicons name={icon} size={20} color="#98A2B3" style={styles.inputIcon} /> : null}
        <TextInput
          {...props}
          placeholderTextColor="#94A3B8"
          style={[styles.input, props.multiline && styles.inputMultiline, style]}
        />
      </View>
    </View>
  );
}

function SelectField({ icon, label, value, placeholder, onPress }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity style={styles.selectInput} onPress={onPress} activeOpacity={0.85}>
        {icon ? <Ionicons name={icon} size={20} color={value ? PRIMARY : "#98A2B3"} style={styles.inputIcon} /> : null}
        <Text style={[styles.selectText, !value && styles.selectPlaceholder]}>
          {value || placeholder}
        </Text>
        <MaterialIcons name="expand-more" size={20} color="#94A3B8" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  loaderScreen: { flex: 1, backgroundColor: BG, alignItems: "center", justifyContent: "center" },
  headerShell: {
    paddingBottom: 0,
    backgroundColor: "#FFFFFF",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D8DDE7",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: { fontSize: 19, fontWeight: "800", color: "#121826" },
  headerPill: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
  },
  content: { paddingTop: 0, paddingBottom: 36, gap: 16 },
  cover: { width: "100%", position: "relative", overflow: "hidden", backgroundColor: "#EADFD7" },
  coverHeader: { position: "absolute", left: 0, right: 0, zIndex: 2 },
  coverScrim: { position: "absolute", top: 0, left: 0, right: 0 },
  statusBarScrim: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 3 },
  photoButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.94)", alignItems: "center", justifyContent: "center" },
  coverEdit: { position: "absolute", bottom: 12, right: 16 },
  editTitle: { alignSelf: "flex-start", overflow: "hidden", backgroundColor: "rgba(255,255,255,0.94)", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18 },
  editAvatar: { marginTop: -34, marginLeft: 18, width: 92, height: 92, borderRadius: 46, borderWidth: 2, borderColor: "#EEF1F4", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  editAvatarImage: { width: 82, height: 82, borderRadius: 41 },
  avatarEditIcon: { position: "absolute", right: -2, bottom: 2, width: 28, height: 28, borderRadius: 14, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#FFFFFF" },
  photoHint: { marginHorizontal: 18, marginTop: 8, fontSize: 12, color: "#7A8190" },
  avatarSection: { alignItems: "center", marginBottom: 2 },
  avatarHero: {
    width: "100%",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "#E9EDF4",
    backgroundColor: "#FFFFFF",
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  avatarCircle: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E6EBF2",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImage: { width: 112, height: 112, borderRadius: 56 },
  avatarFallback: {
    width: "100%",
    height: "100%",
    backgroundColor: "#F2E6E1",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallbackText: {
    fontSize: 30,
    fontWeight: "900",
    color: PRIMARY,
    letterSpacing: -0.5,
  },
  changePhotoBtn: {
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#FFF3EC",
  },
  changePhotoText: { color: PRIMARY, fontSize: 13, fontWeight: "800" },
  avatarHint: {
    marginTop: 10,
    fontSize: 12.5,
    lineHeight: 19,
    color: "#94A3B8",
    textAlign: "center",
  },
  formCard: {
    marginHorizontal: 20,
    backgroundColor: "#fff",
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "#E9EDF4",
    padding: 18,
  },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A", marginBottom: 16 },
  field: { marginBottom: 16 },
  label: { fontSize: 12, fontWeight: "700", color: "#344054", marginBottom: 8 },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D9DEE7",
    paddingHorizontal: 12,
    minHeight: 54,
  },
  inputWrapTextarea: {
    alignItems: "flex-start",
    paddingTop: 12,
  },
  inputIcon: {
    marginRight: 8,
    marginTop: 1,
  },
  input: {
    flex: 1,
    color: "#0F172A",
    fontSize: 14,
    paddingVertical: 12,
  },
  selectInput: {
    minHeight: 54,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D9DEE7",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectText: {
    flex: 1,
    color: "#0F172A",
    fontSize: 14,
  },
  selectPlaceholder: {
    color: "#94A3B8",
  },
  inputMultiline: {
    minHeight: 96,
    paddingTop: 0,
    paddingBottom: 12,
  },
  textarea: { minHeight: 96 },
  saveBtn: {
    height: 56,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
    marginBottom: 8,
  },
  saveBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  genderModalList: {
    gap: 10,
    paddingTop: 10,
  },
  genderOption: {
    minHeight: 54,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D9DEE7",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  genderOptionActive: {
    borderColor: PRIMARY,
    backgroundColor: "#FFF4EE",
  },
  genderOptionText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  genderOptionTextActive: {
    color: PRIMARY,
  },
  dateModalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.34)",
  },
  dateSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  dateSheetHandle: {
    width: 54,
    height: 6,
    borderRadius: 999,
    backgroundColor: "#E7D9D1",
    alignSelf: "center",
    marginBottom: 16,
  },
  dateSheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  dateSheetTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
  },
  dateSheetClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
  },
  datePicker: {
    alignSelf: "stretch",
  },
  dateConfirmBtn: {
    marginTop: 10,
    height: 52,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  dateConfirmText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
  feedbackOverlay: {
    flex: 1,
    alignItems: "stretch",
    justifyContent: "flex-end",
    padding: 0,
    backgroundColor: "rgba(15,23,42,0.28)",

    paddingHorizontal: 0, paddingBottom: 0,
  },
  feedbackBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  feedbackCard: {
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
  feedbackIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  feedbackTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 10,
    textAlign: "center",
  },
  feedbackBody: {
    fontSize: 15,
    lineHeight: 22,
    color: "#64748B",
    textAlign: "center",
    marginBottom: 22,
  },
  feedbackButton: {
    minWidth: 160,
    height: 52,
    borderRadius: 26,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  feedbackButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
});
