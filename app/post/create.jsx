import MediaZoomView from "../components/media/MediaZoomView";
import { formFieldStyle } from "../src/theme/formInput";
import { resolvePhotoSelection, resolvePhotoWithTimeout } from "../src/lib/photoSelection";
import SearchInput from "../components/SearchInput";
import AppHeader from "../components/AppHeader";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { HEADER_BUTTON_SHAPE } from "../src/theme/header";
import MenuBottomSheet from "../components/MenuBottomSheet";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioRecorder, requestRecordingPermissionsAsync, getRecordingPermissionsAsync, setAudioModeAsync, createAudioPlayer, IOSOutputFormat, AudioQuality } from "expo-audio";
import { onPlaybackStatus } from "../src/lib/audioCompat";
import { KITAP_TURLERI, mapGenre, searchBooks } from "../src/lib/bookNote";
import { onCapturedBookCover } from "../src/lib/bookCoverBridge";
import * as FileSystem from "expo-file-system/legacy";
import { router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library/legacy";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, BackHandler, Dimensions, FlatList, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { DEFAULT_TEXT_PRESET, TEXT_PRESETS } from "../src/theme/textPresets";
import apiClient from "../src/lib/apiClient";
import { fileToBase64DataUri, postWithMediaFallback } from "../src/lib/mediaUpload";
import { optimizeImageForUpload } from "../src/lib/optimizeImageUpload";
import { isAnonymousPostDay } from "../src/lib/anonymousPostDay";
import { getAvatarInitials } from "../src/lib/avatar";
import { buildTextPostCaption, buildTextPostLayoutAppearance, DEFAULT_TEXT_POST_LAYOUT } from "../src/lib/textPostLayout";
const PRIMARY = "#A34A38";
const SCREEN = Dimensions.get("window");
const TEXT_CAPTION_MAX_LENGTH = 4000;
const POST_CAPTION_MAX_LENGTH = 500;
// Kitap notu yazi tipleri: birbirinden gorunur sekilde farkli. Secilen fontFamily
// gonderiyle kaydedildigi icin eski gonderiler etkilenmez.
const bookFont = (key, label, fontFamily, letterSpacing = 0) => ({
  key,
  label,
  style: { fontFamily, fontWeight: "normal", fontStyle: "normal", letterSpacing }
});
const BOOK_FONT_PRESETS = [
  bookFont("neo", "Kalın", "StoryNeo", 0.1),
  bookFont("plain", "Sade", "Roboto"),
  bookFont("classic", "Klasik", Platform.OS === "ios" ? "Georgia" : "serif"),
  bookFont("typewriter", "Daktilo", Platform.OS === "ios" ? "Courier New" : "monospace"),
  bookFont("script", "El Yazısı", "Damion"),
  bookFont("pearl", "Şık", "TanPearl")
];

// Siir icin ozel: zarif fontlar + kağıt/tema paletleri
const POEM_FONT_PRESETS = [{
  key: "tanpearl",
  label: "Zarif",
  style: {
    fontFamily: "TanPearl",
    letterSpacing: 0.2
  }
}, {
  key: "serif",
  label: "İnce Serif",
  style: {
    fontFamily: "StorySerif",
    fontStyle: "italic",
    letterSpacing: 0.1
  }
}, {
  key: "didot",
  label: "Modern",
  style: {
    fontFamily: "StoryDidot",
    letterSpacing: 0.4
  }
}, {
  key: "marker",
  label: "El Yazısı",
  style: {
    fontFamily: "StoryMarker",
    letterSpacing: 0.15
  }
}, {
  key: "classic",
  label: "Klasik",
  style: {
    fontFamily: "Roboto",
    letterSpacing: 0.1
  }
}];
const POEM_THEMES = [{
  key: "paper",
  label: "Kağıt",
  bg: "#F6EEDF",
  text: "#3B2F22"
}, {
  key: "night",
  label: "Gece",
  bg: "#1B2432",
  text: "#F1E9DA"
}, {
  key: "rose",
  label: "Gül",
  bg: "#F5E1E4",
  text: "#5B2733"
}, {
  key: "sea",
  label: "Deniz",
  bg: "#E2ECEC",
  text: "#1F3A3D"
}, {
  key: "plain",
  label: "Sade",
  bg: "#FFFFFF",
  text: "#1C1C1C"
}];

// Kitap notu icin: klasik / akademik his veren paletler
const BOOK_THEMES = [{
  key: "parchment",
  label: "Parşömen",
  bg: "#F3E9D2",
  text: "#3A2E1C"
}, {
  key: "academia",
  label: "Akademi",
  bg: "#26211C",
  text: "#EFE6D6"
}, {
  key: "sage",
  label: "Adaçayı",
  bg: "#E4EADD",
  text: "#2C3626"
}, {
  key: "dusty",
  label: "Puslu Mavi",
  bg: "#DFE6EC",
  text: "#22303D"
}, {
  key: "plain",
  label: "Sade",
  bg: "#FFFFFF",
  text: "#1C1C1C"
}];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const TEXT_ONLY_CATEGORY_UI = {
  thought: {
    screenTitle: "Düşünce Oluştur",
    title: "Düşünceni paylaş",
    subtitle: "Kısa, net ve içten bir metin bırak.",
    placeholder: "Bugün aklından geçen ne var?",
    helper: "İstersen tek cümle, istersen kısa bir paragraf yaz.",
    label: "Metin",
    icon: "bulb-outline"
  },
  poem: {
    screenTitle: "Şiir Oluştur",
    title: "Şiirini düzenle",
    subtitle: "Başlık, kaynak ve şiir akışını tek ekranda hazırla.",
    placeholder: "Şiirini buraya yaz...",
    helper: "Satır kırılımları korunur; şiir düzenin paylaşımda da aynı görünür.",
    label: "Şiir metni",
    icon: "rose-outline"
  },
  book: {
    screenTitle: "Kitap Notu Oluştur",
    title: "Kitap notunu hazırla",
    subtitle: "Alıntını, kitap bilgisini ve yorumunu düzenli bir not kartında topla.",
    placeholder: "Altını çizdiğin cümleyi ve ona dair düşünceni buraya yaz...",
    helper: "İstersen alıntıyı, altına da kendi yorumunu ekleyebilirsin.",
    label: "Not metni",
    icon: "book-outline"
  },
  audio: {
    screenTitle: "Ses Kaydı Oluştur",
    title: "Sesini paylaş",
    subtitle: "Kısa bir ses kaydı al ya da cihazından bir kayıt seç.",
    placeholder: "",
    helper: "",
    label: "",
    icon: "mic-outline"
  }
};
const toMediaUrl = raw => {
  if (!raw) return null;
  const value = String(raw);
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  return `${apiClient.defaults.baseURL.replace(/\/api\/?$/, "/")}${value.replace(/^\/+/, "")}`;
};
const POST_FIELD_LABELS = {
  caption: "Metin",
  title: "Başlık",
  source: "Kaynak",
  music: "Ses kaydı",
  "images.0": "Görsel",
  "images[]": "Görsel"
};
const translatePostApiMessage = message => {
  const raw = String(message || "").trim();
  if (!raw) return "";
  const normalized = raw.toLowerCase();
  const greaterThanMatch = normalized.match(/^the\s+([a-z0-9_.\[\]]+)\s+field\s+must\s+not\s+be\s+greater\s+than\s+(\d+)\s+characters\.?$/i);
  if (greaterThanMatch) {
    const fieldKey = greaterThanMatch[1];
    const limit = greaterThanMatch[2];
    const label = POST_FIELD_LABELS[fieldKey] || "Bu alan";
    return `${label} en fazla ${limit} karakter olabilir.`;
  }
  const requiredMatch = normalized.match(/^the\s+([a-z0-9_.\[\]]+)\s+field\s+is\s+required\.?$/i);
  if (requiredMatch) {
    const fieldKey = requiredMatch[1];
    const label = POST_FIELD_LABELS[fieldKey] || "Bu alan";
    return `${label} zorunludur.`;
  }
  const fileMatch = normalized.match(/^the\s+([a-z0-9_.\[\]]+)\s+field\s+must\s+be\s+a\s+file\.?$/i);
  if (fileMatch) {
    const fieldKey = fileMatch[1];
    const label = POST_FIELD_LABELS[fieldKey] || "Bu alan";
    return `${label} geçerli bir dosya olmalıdır.`;
  }
  const imageMatch = normalized.match(/^the\s+([a-z0-9_.\[\]]+)\s+field\s+must\s+be\s+an\s+image\.?$/i);
  if (imageMatch) {
    const fieldKey = imageMatch[1];
    const label = POST_FIELD_LABELS[fieldKey] || "Bu alan";
    return `${label} geçerli bir görsel olmalıdır.`;
  }
  const mimetypeMatch = normalized.match(/^the\s+([a-z0-9_.\[\]]+)\s+field\s+must\s+be\s+a\s+file\s+of\s+type:\s+(.+)\.?$/i);
  if (mimetypeMatch) {
    const fieldKey = mimetypeMatch[1];
    const label = POST_FIELD_LABELS[fieldKey] || "Bu alan";
    return `${label} desteklenen dosya türlerinden biri olmalıdır.`;
  }
  return raw;
};
const formatPostApiErrorMessage = (error, fallbackMessage = "Gönderi paylaşılamadı.") => {
  const responseData = error?.response?.data;
  const fieldErrors = responseData?.errors;
  if (fieldErrors && typeof fieldErrors === "object") {
    const messages = Object.values(fieldErrors).flatMap(value => Array.isArray(value) ? value : [value]).map(value => translatePostApiMessage(value)).filter(Boolean);
    if (messages.length) {
      return messages[0];
    }
  }
  return translatePostApiMessage(responseData?.message) || translatePostApiMessage(error?.message) || fallbackMessage;
};
const normalizeAudioMimeType = (nameOrUri = "", provided = "") => {
  const normalizedProvided = String(provided || "").toLowerCase();
  if (normalizedProvided.startsWith("audio/")) {
    if (normalizedProvided === "audio/x-m4a") return "audio/m4a";
    if (normalizedProvided === "audio/mp4") return "audio/m4a";
    return normalizedProvided;
  }
  const lower = String(nameOrUri || "").toLowerCase();
  if (lower.endsWith(".m4a")) return "audio/m4a";
  if (lower.endsWith(".aac")) return "audio/aac";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".webm")) return "audio/webm";
  return "audio/mpeg";
};
const inferAllowedAudioExt = (nameOrUri = "") => {
  const lower = String(nameOrUri || "").toLowerCase();
  if (lower.endsWith(".mp3")) return "mp3";
  if (lower.endsWith(".m4a")) return "m4a";
  if (lower.endsWith(".wav")) return "wav";
  if (lower.endsWith(".aac")) return "aac";
  if (lower.endsWith(".ogg")) return "ogg";
  if (lower.endsWith(".webm")) return "webm";
  return Platform.OS === "android" ? "aac" : "m4a";
};
const buildAudioUploadFile = audio => {
  const ext = inferAllowedAudioExt(audio?.name || audio?.uri);
  const safeName = audio?.name?.toLowerCase?.().endsWith(`.${ext}`) ? audio.name : `voice-${Date.now()}.${ext}`;
  return {
    uri: audio?.uri,
    name: safeName,
    type: normalizeAudioMimeType(safeName, audio?.mimeType)
  };
};
const canPostAnonymously = (user) => Boolean(user?.is_premium) &&
  (!user?.premium_until || new Date(user.premium_until).getTime() > Date.now());

export default function PostCreateScreen() {
  const params = useLocalSearchParams();
  const shareType = String(params?.share_type || "post");
  const isTextOnlyMode = String(params?.text_only || "0") === "1";
  const isLockedTextCategory = isTextOnlyMode && String(params?.locked_category || "0") === "1";
  const requestedTextCategory = String(params?.text_category || "thought").trim().toLowerCase();
  const normalizedRequestedTextCategory = requestedTextCategory === "poem" || requestedTextCategory === "book" || requestedTextCategory === "audio" || requestedTextCategory === "thought" ? requestedTextCategory : "thought";
  const cameraUri = params?.camera_uri ? String(params.camera_uri) : null;
  const agendaIdParam = params?.agenda_id ? String(params.agenda_id) : "";
  const agendaTitleParam = params?.agenda_title ? String(params.agenda_title) : "";
  const idsParam = params?.ids;
  const selectedAssetsRaw = params?.selected_assets;
  const ids = useMemo(() => {
    try {
      return JSON.parse(String(idsParam || "[]"));
    } catch {
      return [];
    }
  }, [idsParam]);
  const selectedAssetsParam = useMemo(() => {
    try {
      const parsed = JSON.parse(String(selectedAssetsRaw || "[]"));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [selectedAssetsRaw]);
  const [assets, setAssets] = useState([]);
  const [caption, setCaption] = useState("");
  const [currentUser, setCurrentUser] = useState(null);
  const [anonymousPromptVisible, setAnonymousPromptVisible] = useState(false);
  const [anonymousPostDay, setAnonymousPostDay] = useState(false);
  const [postUserTags, setPostUserTags] = useState([]);
  const [tagEditorOpen, setTagEditorOpen] = useState(false);
  const [tagEditorIndex, setTagEditorIndex] = useState(0);
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [tagPickerAnchor, setTagPickerAnchor] = useState(null);
  const [mutualUsers, setMutualUsers] = useState([]);
  const [mutualUsersLoading, setMutualUsersLoading] = useState(false);
  const [mutualUsersLoaded, setMutualUsersLoaded] = useState(false);
  const [mutualUsersQuery, setMutualUsersQuery] = useState("");
  const [mutualUsersVisibleCount, setMutualUsersVisibleCount] = useState(10);
  const [commentsClosed] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedMusic, setSelectedMusic] = useState(null);
  const [bookCoverImage, setBookCoverImage] = useState(null);
  // Kitap notu - zengin alanlar (Google Books + puan/durum/tur/alinti/spoiler)
  const [bookCoverUrl, setBookCoverUrl] = useState("");
  const [bookGenre, setBookGenre] = useState("");
  const [bookStatus, setBookStatus] = useState(null); // "okuyor" | "bitti" | null
  const [bookRating, setBookRating] = useState(0);
  const [bookNoteMode, setBookNoteMode] = useState("onizleme"); // "onizleme" | "tam"
  const [bookIsQuote, setBookIsQuote] = useState(false);
  const [bookIsSpoiler, setBookIsSpoiler] = useState(false);
  const [bookSearchResults, setBookSearchResults] = useState([]);
  const [bookSearching, setBookSearching] = useState(false);
  const [bookSearchOpen, setBookSearchOpen] = useState(false);
  const [bookGenreMenuOpen, setBookGenreMenuOpen] = useState(false);
  const [bookManualMode, setBookManualMode] = useState(false);
  const bookSearchTimerRef = useRef(null);
  const [bookEditorPanel, setBookEditorPanel] = useState("align");
  const [bookEditorAlign, setBookEditorAlign] = useState("left");
  const [bookEditorFontSize, setBookEditorFontSize] = useState(17);
  const [bookEditorStyle, setBookEditorStyle] = useState("normal");
  const [bookEditorFont, setBookEditorFont] = useState(DEFAULT_TEXT_PRESET?.key || "neo");
  const [bookThemeKey, setBookThemeKey] = useState(BOOK_THEMES[0].key);
  const [poemFontKey, setPoemFontKey] = useState(POEM_FONT_PRESETS[0].key);
  const [poemThemeKey, setPoemThemeKey] = useState(POEM_THEMES[0].key);
  const [poemAlign, setPoemAlign] = useState("center");
  const [categorySelection, setCategorySelection] = useState(null);
  const textCategory = categorySelection?.requested === normalizedRequestedTextCategory
    ? String(categorySelection.value) : normalizedRequestedTextCategory;
  const selectTextCategory = (value) => setCategorySelection({ requested: normalizedRequestedTextCategory, value });
  const [textPostLayout] = useState(DEFAULT_TEXT_POST_LAYOUT);
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [privacy, setPrivacy] = useState("public");
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const recorder = useAudioRecorder({
    isMeteringEnabled: true,
    extension: ".m4a",
    sampleRate: 44100,
    numberOfChannels: 2,
    bitRate: 128000,
    android: {
      extension: ".aac",
      outputFormat: "aac_adts",
      audioEncoder: "aac",
      sampleRate: 44100,
      numberOfChannels: 1,
      bitRate: 128000
    },
    ios: {
      extension: ".m4a",
      outputFormat: IOSOutputFormat.MPEG4AAC,
      audioQuality: AudioQuality.HIGH,
      sampleRate: 44100,
      numberOfChannels: 2,
      bitRate: 128000,
      linearPCMBitDepth: 16,
      linearPCMIsBigEndian: false,
      linearPCMIsFloat: false
    },
    web: {
      mimeType: "audio/webm",
      bitsPerSecond: 128000
    }
  });
  const meterIntervalRef = useRef(null);
  const [recordingActive, setRecordingActive] = useState(false);
  const [recordingDurationMillis, setRecordingDurationMillis] = useState(0);
  const [audioPreviewSound, setAudioPreviewSound] = useState(null);
  const [audioPreviewPlaying, setAudioPreviewPlaying] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [pickingPhotos, setPickingPhotos] = useState(false);
  const pickingPhotosRef = useRef(false);
  const [audioPulse] = useState(() => new Animated.Value(0));
  const tagEditorScrollRef = useRef(null);
  const fileCacheDirectory = Reflect.get(FileSystem, "cacheDirectory") || Reflect.get(FileSystem, "documentDirectory") || null;
  const normalizeImageUpload = useCallback(async (asset, fallbackPrefix = "image") => {
    const originalUri = String(asset?.uri || "");
    if (!originalUri) return null;
    const originalName = String(asset?.fileName || asset?.filename || asset?.name || "").split("/").pop()?.split("?")[0] || "";
    const lowerUri = originalUri.toLowerCase();
    const lowerName = originalName.toLowerCase();
    const inferredExt = lowerName.endsWith(".png") || lowerUri.endsWith(".png") ? "png" : lowerName.endsWith(".webp") || lowerUri.endsWith(".webp") ? "webp" : lowerName.endsWith(".heic") || lowerUri.endsWith(".heic") ? "heic" : lowerName.endsWith(".heif") || lowerUri.endsWith(".heif") ? "heif" : "jpg";
    const safeName = originalName || originalUri.split("/").pop()?.split("?")[0] || `${fallbackPrefix}-${Date.now()}.${inferredExt}`;
    let uploadUri = originalUri;
    const needsLocalCopy = Platform.OS === "ios" && (lowerUri.startsWith("ph://") || lowerUri.startsWith("ph-upload://") || lowerUri.startsWith("assets-library://"));
    if (needsLocalCopy && fileCacheDirectory) {
      const targetUri = `${fileCacheDirectory}${fallbackPrefix}-${Date.now()}-${safeName}`;
      try {
        await resolvePhotoWithTimeout(() => FileSystem.copyAsync({
          from: originalUri,
          to: targetUri
        }));
        uploadUri = targetUri;
      } catch {
        uploadUri = originalUri;
      }
    }
    return {
      uri: uploadUri,
      // Boyut bilinirse yuklemeden once fotograf bir kez daha acilmaz.
      width: Number(asset?.width || 0),
      height: Number(asset?.height || 0),
      name: safeName,
      type: inferredExt === "png" ? "image/png" : inferredExt === "webp" ? "image/webp" : inferredExt === "heic" ? "image/heic" : inferredExt === "heif" ? "image/heif" : "image/jpeg"
    };
  }, [fileCacheDirectory]);
  const resolveImageAsset = useCallback(async (asset, fallbackPrefix = "image") => {
    if (!asset) return null;
    const rawAssetId = asset?.assetId || asset?.id;
    const assetId = rawAssetId ? String(rawAssetId) : "";
    let assetUri = String(asset?.uri || "");
    const lowerUri = assetUri.toLowerCase();
    const needsLibraryResolve = Platform.OS === "ios" && assetId && (lowerUri.startsWith("ph://") || lowerUri.startsWith("ph-upload://") || lowerUri.startsWith("assets-library://"));
    if (needsLibraryResolve) {
      try {
        const info = await resolvePhotoWithTimeout(() => MediaLibrary.getAssetInfoAsync(assetId));
        assetUri = String(info?.localUri || info?.uri || assetUri);
      } catch {
        // ignore and keep original uri
      }
    }
    const upload = await normalizeImageUpload({
      uri: assetUri,
      fileName: asset?.fileName || asset?.filename || "",
      filename: asset?.filename || asset?.fileName || "",
      name: asset?.name || asset?.fileName || asset?.filename || ""
    }, fallbackPrefix);
    if (!upload?.uri) return null;
    if (/^(ph|ph-upload|assets-library):\/\//i.test(upload.uri)) {
      throw new Error("Fotoğrafın yerel dosyası alınamadı. Fotoğrafı cihazına indirip tekrar seç.");
    }
    return {
      id: assetId || String(upload.uri),
      uri: upload.uri,
      fileName: String(asset?.fileName || asset?.filename || upload?.name || ""),
      filename: String(asset?.filename || asset?.fileName || upload?.name || ""),
      scale: Number(asset?.scale || 1) || 1,
      translateX: Number(asset?.translateX || 0) || 0,
      translateY: Number(asset?.translateY || 0) || 0,
      rotation: Number(asset?.rotation || 0) || 0
    };
  }, [normalizeImageUpload]);
  const privacyOptions = [{
    key: "public",
    label: "Herkese Açık"
  }, {
    key: "followers",
    label: "Takipçilerim"
  }, {
    key: "private",
    label: "Özel (Sadece ben)"
  }];
  const privacyLabel = privacyOptions.find(x => x.key === privacy)?.label || "Herkese Açık";
  const bookEditorTextareaStyle = useMemo(() => {
    const isItalic = bookEditorStyle === "italic";
    const isBold = bookEditorStyle === "bold";
    const textPresetStyle = BOOK_FONT_PRESETS.find(item => item.key === bookEditorFont)?.style || {};
    const fontFamily = textPresetStyle.fontFamily || undefined;
    const bookTheme = BOOK_THEMES.find(item => item.key === bookThemeKey) || BOOK_THEMES[0];
    return {
      textAlign: bookEditorAlign,
      color: bookTheme.text,
      backgroundColor: bookTheme.bg,
      borderRadius: 18,
      borderWidth: 0,
      paddingHorizontal: 18,
      paddingVertical: 18,
      minHeight: 200,
      fontFamily,
      fontSize: bookEditorFontSize,
      lineHeight: Math.round(bookEditorFontSize * 1.65),
      fontStyle: isItalic ? "italic" : textPresetStyle.fontStyle || "normal",
      fontWeight: isBold ? "800" : textPresetStyle.fontWeight || "400",
      letterSpacing: isBold ? 0.2 : textPresetStyle.letterSpacing ?? 0
    };
  }, [bookEditorAlign, bookEditorFont, bookEditorFontSize, bookEditorStyle, bookThemeKey]);
  const poemFontStyle = useMemo(() => POEM_FONT_PRESETS.find(item => item.key === poemFontKey)?.style || {}, [poemFontKey]);
  const poemTheme = useMemo(() => POEM_THEMES.find(item => item.key === poemThemeKey) || POEM_THEMES[0], [poemThemeKey]);
  const poemTextPostLayout = useMemo(() => ({
    ...DEFAULT_TEXT_POST_LAYOUT,
    color: poemTheme.text,
    canvasBgColor: poemTheme.bg,
    bgColor: poemTheme.bg,
    mode: "plain",
    align: poemAlign,
    fontSize: 21,
    lineHeight: 32,
    preset: `poem-${poemFontKey}`,
    fontFamily: poemFontStyle.fontFamily || undefined,
    fontWeight: "400",
    fontStyle: poemFontStyle.fontStyle || "normal",
    letterSpacing: poemFontStyle.letterSpacing ?? 0.2
  }), [poemAlign, poemFontKey, poemFontStyle, poemTheme]);
  const poemTextareaStyle = useMemo(() => {
    const { cardStyle, textStyle } = buildTextPostLayoutAppearance(poemTextPostLayout);
    return {
      ...cardStyle,
      ...textStyle,
      borderRadius: 18,
      borderWidth: 0,
      paddingHorizontal: 18,
      paddingVertical: 18,
      minHeight: 200
    };
  }, [poemTextPostLayout]);
  const bookTextPostLayout = useMemo(() => {
    const textPresetStyle = BOOK_FONT_PRESETS.find(item => item.key === bookEditorFont)?.style || {};
    const bookTheme = BOOK_THEMES.find(item => item.key === bookThemeKey) || BOOK_THEMES[0];
    return {
      ...DEFAULT_TEXT_POST_LAYOUT,
      color: bookTheme.text,
      canvasBgColor: bookTheme.bg,
      bgColor: bookTheme.bg,
      mode: "plain",
      align: bookEditorAlign,
      fontSize: bookEditorFontSize,
      lineHeight: Math.round(bookEditorFontSize * 1.65),
      preset: bookEditorFont,
      fontFamily: textPresetStyle.fontFamily || undefined,
      fontWeight: bookEditorStyle === "bold" ? "800" : textPresetStyle.fontWeight || "400",
      fontStyle: bookEditorStyle === "italic" ? "italic" : textPresetStyle.fontStyle || "normal",
      letterSpacing: bookEditorStyle === "bold" ? 0.2 : textPresetStyle.letterSpacing ?? 0,
      book: {
        cover: bookCoverUrl || bookCoverImage?.uri || "",
        author: source.trim(),
        genre: bookGenre,
        rating: bookRating,
        status: bookStatus,
        noteMode: bookNoteMode,
        isQuote: bookIsQuote,
        isSpoiler: bookIsSpoiler
      }
    };
  }, [bookEditorAlign, bookEditorFont, bookEditorFontSize, bookEditorStyle, bookThemeKey, bookCoverUrl, bookCoverImage?.uri, source, bookGenre, bookRating, bookStatus, bookNoteMode, bookIsQuote, bookIsSpoiler]);
  useEffect(() => {
    const off = onCapturedBookCover(asset => {
      if (asset?.uri) {
        setBookCoverImage(asset);
        setBookCoverUrl("");
      }
    });
    return off;
  }, []);
  const runBookSearch = useCallback(query => {
    const q = String(query || "").trim();
    if (bookSearchTimerRef.current) clearTimeout(bookSearchTimerRef.current);
    if (bookManualMode || q.length < 2) {
      setBookSearchResults([]);
      setBookSearchOpen(false);
      return;
    }
    bookSearchTimerRef.current = setTimeout(async () => {
      setBookSearching(true);
      const results = await searchBooks(q);
      setBookSearchResults(results);
      setBookSearchOpen(results.length > 0);
      setBookSearching(false);
    }, 450);
  }, [bookManualMode]);
  const pickBookResult = useCallback(async book => {
    setTitle(book.title || "");
    setSource((book.authors || [])[0] || "");
    if (book.thumbnail) {
      setBookCoverUrl(book.thumbnail);
      setBookCoverImage(null);
    }
    setBookSearchResults([]);
    setBookSearchOpen(false);
    const g = mapGenre(book.category);
    if (g) setBookGenre(g);
  }, []);
  const bookEditorFontPresets = BOOK_FONT_PRESETS;
  const activeTextCategoryUi = TEXT_ONLY_CATEGORY_UI[textCategory] || TEXT_ONLY_CATEGORY_UI.thought;
  const isAudioNoteMode = isTextOnlyMode && textCategory === "audio";
  const usesEditorialTextLayout = isTextOnlyMode && (textCategory === "poem" || textCategory === "book");
  const shouldShowTitleField = isTextOnlyMode && (textCategory === "poem" || textCategory === "book");
  const shouldShowSourceField = isTextOnlyMode && (textCategory === "poem" || textCategory === "book");
  const buildTextOnlyCaption = () => {
    if (isAudioNoteMode) return `[Ses Kaydı]\n\n${caption.trim() ? caption : "Ses kaydı paylaşıldı."}`;
    return buildTextPostCaption({
      category: textCategory,
      title,
      source,
      body: caption,
      layout: textCategory === "book" ? bookTextPostLayout : textCategory === "poem" ? poemTextPostLayout : textPostLayout,
    });
  };
  const textPostPreviewAppearance = buildTextPostLayoutAppearance(textPostLayout);
  const trimmedTitle = title.trim();
  const trimmedSource = source.trim();
  const trimmedCaption = caption.trim();
  const textOnlyFieldsValid = (() => {
    if (!isTextOnlyMode) return true;
    if (textCategory === "audio") {
      return Boolean(selectedMusic?.uri);
    }
    if (textCategory === "poem" || textCategory === "book") {
      return trimmedTitle.length > 0 && trimmedSource.length > 0 && trimmedCaption.length > 0;
    }
    return trimmedCaption.length > 0;
  })();
  const canSubmit = isTextOnlyMode ? textOnlyFieldsValid : caption.trim().length > 0 || assets.length > 0 || Boolean(selectedMusic?.uri);
  const selectedOrderById = useMemo(() => {
    const m = {};
    assets.forEach((a, idx) => {
      m[String(a?.id || a?.uri || idx)] = idx + 1;
    });
    return m;
  }, [assets]);
  const getAssetTagKey = useCallback((asset, fallbackIndex = 0) => String(asset?.id || asset?.uri || fallbackIndex), []);
  const mutualUsersFiltered = useMemo(() => {
    const term = String(mutualUsersQuery || "").trim().toLowerCase();
    if (!term) return mutualUsers;
    return mutualUsers.filter(item => {
      const name = String(item?.name || item?.full_name || "").toLowerCase();
      const username = String(item?.username || "").toLowerCase();
      return name.includes(term) || username.includes(term);
    });
  }, [mutualUsers, mutualUsersQuery]);
  const mutualUsersVisible = useMemo(() => mutualUsersFiltered.slice(0, mutualUsersVisibleCount), [mutualUsersFiltered, mutualUsersVisibleCount]);
  useEffect(() => {
    let active = true;
    const loadCurrentUser = async () => {
      try {
        const {
          data
        } = await apiClient.get("/profile");
        if (active) setCurrentUser(data || null);
      } catch {
        if (active) setCurrentUser(null);
      }
    };
    loadCurrentUser();
    return () => {
      active = false;
    };
  }, []);
  const replaceAssets = useCallback((nextAssets) => {
    setAssets(nextAssets);
    const assetIndexes = new Map(nextAssets.map((asset, index) => [getAssetTagKey(asset, index), index]));
    setPostUserTags(prev => prev.filter(item => assetIndexes.has(item.assetKey)).map(item => ({
      ...item,
      assetIndex: assetIndexes.get(item.assetKey)
    })));
    setTagEditorIndex(prev => Math.min(prev, Math.max(0, nextAssets.length - 1)));
    if (!nextAssets.length) {
      setTagEditorOpen(false);
      setTagPickerOpen(false);
      setTagPickerAnchor(null);
    }
  }, [getAssetTagKey, setTagEditorIndex, setTagPickerOpen, setTagPickerAnchor]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const collected = [];
      if (selectedAssetsParam.length) {
        const {
          selected,
          failedCount
        } = await resolvePhotoSelection(selectedAssetsParam.filter(a => a?.uri), (a, idx) => resolveImageAsset(a, `selected-${idx}`));
        if (cancelled) return;
        collected.push(...selected);
        if (failedCount) Alert.alert("Bazı fotoğraflar alınamadı", `${failedCount} fotoğraf açılamadı. Galeriden yeniden seçebilirsin.`);
      } else if (ids.length) {
        const selected = await Promise.all(ids.map(async id => {
          try {
            const info = await resolvePhotoWithTimeout(() => MediaLibrary.getAssetInfoAsync(id));
            return resolveImageAsset({
              id,
              uri: info?.localUri || info?.uri
            }, `library-${id}`);
          } catch {
            return null;
          }
        }));
        collected.push(...selected.filter(a => a?.uri));
      }
      if (cameraUri) {
        const cameraAsset = await resolveImageAsset({
          id: `camera-${Date.now()}`,
          uri: cameraUri
        }, "camera");
        if (cameraAsset?.uri) {
          collected.unshift(cameraAsset);
        }
      }
      if (!cancelled) replaceAssets(collected);
    })().catch(() => {
      if (!cancelled) Alert.alert("Fotoğraf açılamadı", "Fotoğrafı galeriden yeniden seçebilirsin.");
    });
    return () => {
      cancelled = true;
    };
  }, [cameraUri, ids, resolveImageAsset, selectedAssetsParam, replaceAssets]);
  const loadMutualUsers = useCallback(async () => {
    if (mutualUsersLoaded || mutualUsersLoading || !currentUser?.id) return;
    setMutualUsersLoading(true);
    try {
      const [followersRes, followingRes] = await Promise.all([apiClient.get(`/users/${currentUser.id}/followers`), apiClient.get(`/users/${currentUser.id}/following`)]);
      const followers = Array.isArray(followersRes?.data) ? followersRes.data : [];
      const following = Array.isArray(followingRes?.data) ? followingRes.data : [];
      const followingMap = new Map(following.filter(item => item?.id).map(item => [String(item.id), item]));
      const merged = followers.filter(item => followingMap.has(String(item?.id || ""))).map(item => ({
        ...(followingMap.get(String(item?.id || "")) || {}),
        ...item
      })).sort((a, b) => String(a?.name || a?.full_name || a?.username || "").localeCompare(String(b?.name || b?.full_name || b?.username || ""), "tr"));
      setMutualUsers(merged);
      setMutualUsersLoaded(true);
    } catch {
      setMutualUsers([]);
      setMutualUsersLoaded(true);
    } finally {
      setMutualUsersLoading(false);
    }
  }, [currentUser, mutualUsersLoaded, mutualUsersLoading]);
  const openTagEditor = useCallback(async () => {
    if (!assets.length) {
      Alert.alert("Görsel seç", "Önce etiketlemek istediğin görselleri eklemelisin.");
      return;
    }
    setTagEditorIndex(0);
    setTagEditorOpen(true);
    await loadMutualUsers();
  }, [assets.length, loadMutualUsers, setTagEditorIndex]);
  const closeTagEditor = useCallback(() => {
    setTagEditorOpen(false);
    setTagPickerOpen(false);
    setTagPickerAnchor(null);
    setMutualUsersQuery("");
    setMutualUsersVisibleCount(10);
  }, [setTagPickerOpen, setTagPickerAnchor, setMutualUsersQuery, setMutualUsersVisibleCount]);
  const handleTagMediaPress = useCallback(async (assetKey, event) => {
    if (!assetKey) return;
    const {
      locationX,
      locationY
    } = event.nativeEvent;
    const layoutWidth = SCREEN.width - 24;
    const layoutHeight = SCREEN.height * 0.68;
    setTagPickerAnchor({
      assetKey,
      x: Math.max(0.08, Math.min(0.92, Number(locationX || 0) / layoutWidth)),
      y: Math.max(0.12, Math.min(0.88, Number(locationY || 0) / layoutHeight))
    });
    setMutualUsersVisibleCount(10);
    setTagPickerOpen(true);
    await loadMutualUsers();
  }, [loadMutualUsers, setTagPickerAnchor, setMutualUsersVisibleCount, setTagPickerOpen]);
  const assignUserTag = useCallback(user => {
    if (!tagPickerAnchor?.assetKey || !user?.id) return;
    const assetIndex = assets.findIndex((asset, index) => getAssetTagKey(asset, index) === tagPickerAnchor.assetKey);
    const nextTag = {
      id: `${tagPickerAnchor.assetKey}:${user.id}`,
      assetKey: tagPickerAnchor.assetKey,
      assetIndex: assetIndex >= 0 ? assetIndex : 0,
      userId: String(user.id),
      name: String(user?.name || user?.full_name || user?.username || "Kullanıcı"),
      username: String(user?.username || ""),
      avatar: toMediaUrl(user?.profile_image || user?.avatar_url || user?.profile_photo || ""),
      x: Number(tagPickerAnchor.x || 0.5),
      y: Number(tagPickerAnchor.y || 0.5)
    };
    setPostUserTags(prev => {
      const filtered = prev.filter(item => !(item.assetKey === nextTag.assetKey && item.userId === nextTag.userId));
      return [...filtered, nextTag];
    });
    setTagPickerOpen(false);
    setTagPickerAnchor(null);
    setMutualUsersQuery("");
    setMutualUsersVisibleCount(10);
  }, [assets, getAssetTagKey, tagPickerAnchor, setTagPickerOpen, setTagPickerAnchor, setMutualUsersQuery, setMutualUsersVisibleCount]);
  const removeUserTag = useCallback(tagId => {
    setPostUserTags(prev => prev.filter(item => item.id !== tagId));
  }, []);
  const pickPostPhotos = async () => {
    if (pickingPhotosRef.current) return;
    pickingPhotosRef.current = true;
    setPickingPhotos(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        orderedSelection: true,
        quality: 1,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible
      });
      if (result.canceled) return;
      const {
        selected,
        failedCount
      } = await resolvePhotoSelection(result.assets || [], asset => resolveImageAsset({
        ...asset,
        fileName: asset.uri.split("/").pop() || asset.fileName
      }, "selected"));
      if (failedCount) Alert.alert("Bazı fotoğraflar alınamadı", `${failedCount} fotoğraf açılamadı. iCloud'daki fotoğrafı cihazına indirip tekrar seçebilirsin.`);
      setAssets(prev => {
        const next = [...prev];
        for (const asset of selected) {
          if (asset?.uri && !next.some(item => item.id === asset.id || item.uri === asset.uri)) next.push(asset);
        }
        return next;
      });
    } catch {
      Alert.alert("Galeri açılamadı", "Fotoğraf seçici açılamadı. Lütfen tekrar dene.");
    } finally {
      pickingPhotosRef.current = false;
      setPickingPhotos(false);
    }
  };
  const pickMusic = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ["audio/*", "public.audio"],
        copyToCacheDirectory: true,
        multiple: false
      });
      if (res.canceled) return;
      const file = res.assets?.[0];
      if (!file?.uri) {
        Alert.alert("Hata", "Ses dosyası seçilemedi.");
        return;
      }
      setSelectedMusic({
        uri: file.uri,
        name: file.name,
        mimeType: file.mimeType,
        size: file.size
      });
    } catch {
      Alert.alert("Hata", "Dosya seçici açılamadı.");
    }
  };
  const pickBookCover = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission?.granted) {
        Alert.alert("İzin Gerekli", "Kapak görseli eklemek için galeri izni vermelisin.");
        return;
      }
      const compatibleMode = ImagePicker.UIImagePickerPreferredAssetRepresentationMode?.Compatible;
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 1,
        selectionLimit: 1,
        ...(compatibleMode ? {
          preferredAssetRepresentationMode: compatibleMode
        } : {})
      });
      if (res.canceled) return;
      const file = res.assets?.[0];
      const resolved = await resolveImageAsset(file, "book-cover");
      if (!resolved?.uri) {
        Alert.alert("Hata", "Kapak görseli seçilemedi.");
        return;
      }
      setBookCoverImage(resolved);
      setBookCoverUrl("");
    } catch {
      Alert.alert("Hata", "Görsel seçici açılamadı.");
    }
  };
  const formatDuration = (millis = 0) => {
    const total = Math.max(0, Math.floor(Number(millis || 0) / 1000));
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };
  useEffect(() => {
    return () => {
      if (audioPreviewSound) {
        try {
          audioPreviewSound.remove();
        } catch {}
      }
    };
  }, [audioPreviewSound]);
  useEffect(() => {
    if (!recordingActive) {
      audioPulse.stopAnimation();
      audioPulse.setValue(0);
      return;
    }
    audioPulse.setValue(0);
    const loop = Animated.loop(Animated.timing(audioPulse, {
      toValue: 1,
      duration: 1800,
      useNativeDriver: false
    }));
    loop.start();
    return () => {
      loop.stop();
      audioPulse.setValue(0);
    };
  }, [audioPulse, recordingActive]);
  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, e => {
      setKeyboardHeight(e?.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  const startRecording = async () => {
    try {
      const existingPerm = await getRecordingPermissionsAsync();
      const perm = existingPerm?.granted ? existingPerm : await requestRecordingPermissionsAsync();
      if (!perm?.granted) {
        Alert.alert("İzin Gerekli", "Ses kaydı için mikrofon izni vermelisin.");
        return;
      }
      if (!existingPerm?.granted) {
        await wait(250);
      }
      if (recordingActive) {
        try {
          await recorder.stop();
        } catch {
          // sessiz
        }
        setRecordingActive(false);
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: "duckOthers",
        shouldRouteThroughEarpiece: false
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      if (meterIntervalRef.current) clearInterval(meterIntervalRef.current);
      meterIntervalRef.current = setInterval(() => {
        const status = recorder.getStatus();
        if (!status?.isRecording) return;
        setRecordingDurationMillis(Number(status?.durationMillis || 0));
      }, 100);
      if (audioPreviewSound) {
        try {
          audioPreviewSound.remove();
        } catch {}
        setAudioPreviewSound(null);
        setAudioPreviewPlaying(false);
      }
      setRecordingActive(true);
      setRecordingDurationMillis(0);
      setSelectedMusic(null);
    } catch {
      Alert.alert("Hata", "Kayıt başlatılamadı.");
    }
  };
  const stopRecording = async () => {
    if (!recordingActive) return;
    try {
      if (meterIntervalRef.current) {
        clearInterval(meterIntervalRef.current);
        meterIntervalRef.current = null;
      }
      const statusBeforeStop = recorder.getStatus();
      await recorder.stop();
      const uri = recorder.uri;
      const finalDurationMillis = Number(statusBeforeStop?.durationMillis || recordingDurationMillis || 0);
      if (uri) {
        const ext = inferAllowedAudioExt(uri);
        const fileName = `voice-${Date.now()}.${ext}`;
        let normalizedUri = uri;
        if (fileCacheDirectory) {
          const targetUri = `${fileCacheDirectory}${fileName}`;
          try {
            if (uri !== targetUri) {
              await FileSystem.copyAsync({
                from: uri,
                to: targetUri
              });
              normalizedUri = targetUri;
            }
          } catch {
            normalizedUri = uri;
          }
        }
        setSelectedMusic({
          uri: normalizedUri,
          name: fileName,
          mimeType: normalizeAudioMimeType(fileName, ""),
          durationMillis: finalDurationMillis
        });
      }
    } catch {
      Alert.alert("Hata", "Kayıt durdurulamadı.");
    } finally {
      setRecordingActive(false);
      setRecordingDurationMillis(0);
    }
  };
  const toggleAudioPreview = useCallback(async () => {
    if (!selectedMusic?.uri) return;
    try {
      if (audioPreviewSound) {
        if (audioPreviewPlaying) {
          audioPreviewSound.pause();
          setAudioPreviewPlaying(false);
          return;
        }
        audioPreviewSound.play();
        setAudioPreviewPlaying(true);
        return;
      }
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true
      });
      const player = createAudioPlayer({
        uri: selectedMusic.uri
      });
      onPlaybackStatus(player, status => {
        if (!status?.isLoaded) return;
        if (status.didJustFinish) {
          setAudioPreviewPlaying(false);
          player.seekTo(0).catch(() => {});
          return;
        }
        setAudioPreviewPlaying(Boolean(status.playing));
      });
      setAudioPreviewSound(player);
      setAudioPreviewPlaying(true);
      player.play();
    } catch {
      Alert.alert("Hata", "Ses kaydı oynatılamadı.");
    }
  }, [audioPreviewPlaying, audioPreviewSound, selectedMusic]);
  useEffect(() => {
    if (!anonymousPromptVisible) return undefined;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setAnonymousPromptVisible(false);
      return true;
    });
    return () => subscription.remove();
  }, [anonymousPromptVisible]);
  const submitPost = async (anonymousOverride = null) => {
    const hasAnonymousPostAccess = canPostAnonymously(currentUser);
    if (!canSubmit || sending) return;
    if (hasAnonymousPostAccess && anonymousOverride === null) {
      Keyboard.dismiss();
      setAnonymousPostDay(isAnonymousPostDay());
      setAnonymousPromptVisible(true);
      return;
    }
    // "Evet" denmişse gönderi asla sessizce gerçek adla gitmez; gün veya abonelik uymuyorsa sunucu reddeder.
    const shouldShareAnonymously = anonymousOverride === true;
    setAnonymousPromptVisible(false);
    setSending(true);
    try {
      if (isTextOnlyMode) {
        if (textCategory === "audio" && !selectedMusic?.uri) {
          Alert.alert("Eksik Alan", "Devam etmek için bir ses kaydı eklemelisin.");
          return;
        }
        if ((textCategory === "poem" || textCategory === "book") && !trimmedTitle) {
          Alert.alert("Eksik Alan", "Başlık alanını doldurmalısın.");
          return;
        }
        if ((textCategory === "poem" || textCategory === "book") && !trimmedSource) {
          Alert.alert("Eksik Alan", textCategory === "poem" ? "Yazar alanını doldurmalısın." : "Kitap / kaynak alanını doldurmalısın.");
          return;
        }
        if (textCategory !== "audio" && !trimmedCaption) {
          Alert.alert("Eksik Alan", "Metin alanını boş bırakamazsın.");
          return;
        }
        const payloadCaption = buildTextOnlyCaption();
        const textTags = JSON.stringify(["dusunce-paylas", `tur:${textCategory}`, `gizlilik:${privacy}`]);
        const cleanTitle = trimmedTitle;
        const shouldUploadBookCover = textCategory === "book" && Boolean(bookCoverImage?.uri);
        const musicDurationSeconds = Number.isFinite(Number(selectedMusic?.durationMillis)) ? Math.max(0, Math.round(Number(selectedMusic.durationMillis) / 1000)) : null;
        if (selectedMusic?.uri || shouldUploadBookCover) {
          const audioFile = selectedMusic?.uri ? buildAudioUploadFile(selectedMusic) : null;
          const coverUpload = shouldUploadBookCover ? await optimizeImageForUpload(await normalizeImageUpload(bookCoverImage, "book-cover"), "book-cover") : null;
          const commonTextFields = {
            caption: payloadCaption || "",
            ...(cleanTitle ? {
              title: cleanTitle
            } : {}),
            ...(agendaIdParam ? {
              agenda_id: agendaIdParam
            } : {}),
            text_category: textCategory,
            post_type: textCategory,
            content_type: textCategory,
            ...(musicDurationSeconds !== null ? {
              music_duration_seconds: musicDurationSeconds
            } : {}),
            is_anonymous: shouldShareAnonymously ? 1 : 0,
            comments_closed: commentsClosed ? 1 : 0,
            tags: textTags
          };
          await postWithMediaFallback({
            path: "/posts",
            form: (() => {
              const form = new FormData();
              Object.entries(commonTextFields).forEach(([k, v]) => form.append(k, String(v)));
              if (audioFile) form.append("music", {
                ...audioFile
              });
              if (coverUpload?.uri) form.append("images[]", coverUpload);
              return form;
            })(),
            jsonFallback: async () => {
              const body = {
                ...commonTextFields
              };
              if (audioFile?.uri) {
                body.music_base64 = await fileToBase64DataUri(audioFile.uri, audioFile.name, audioFile.type);
              }
              if (coverUpload?.uri) {
                body.images_base64 = [await fileToBase64DataUri(coverUpload.uri, coverUpload.name, coverUpload.type)];
              }
              return body;
            }
          });
        } else {
          await apiClient.post("/posts", {
            caption: payloadCaption || "",
            title: cleanTitle || "",
            agenda_id: agendaIdParam || undefined,
            text_category: textCategory,
            post_type: textCategory,
            content_type: textCategory,
            is_anonymous: shouldShareAnonymously ? 1 : 0,
            comments_closed: commentsClosed ? 1 : 0,
            tags: textTags
          });
        }
        router.replace("/");
        return;
      }
      const form = new FormData();
      const safePostCaption = String(caption || "").slice(0, POST_CAPTION_MAX_LENGTH);
      form.append("caption", safePostCaption);
      if (agendaIdParam) form.append("agenda_id", agendaIdParam);
      form.append("is_anonymous", shouldShareAnonymously ? "1" : "0");
      form.append("comments_closed", commentsClosed ? "1" : "0");
      const postTagsJson = JSON.stringify({
        topics: ["psikoloji", "farkındalık"],
        user_tags: postUserTags.map(item => ({
          user_id: item.userId,
          username: item.username,
          name: item.name,
          x: Number(Number(item.x || 0).toFixed(4)),
          y: Number(Number(item.y || 0).toFixed(4)),
          asset_key: item.assetKey,
          asset_index: Number(item.assetIndex || 0)
        }))
      });
      form.append("tags", postTagsJson);
      if (title.trim()) form.append("title", title.trim());
      if (selectedMusic?.uri) {
        const musicDurationSeconds = Number.isFinite(Number(selectedMusic?.durationMillis)) ? Math.max(0, Math.round(Number(selectedMusic.durationMillis) / 1000)) : null;
        if (musicDurationSeconds !== null) {
          form.append("music_duration_seconds", String(musicDurationSeconds));
        }
        form.append("music", {
          ...buildAudioUploadFile(selectedMusic)
        });
      }
      const imageUploads = [];
      for (const asset of assets) {
        const normalized = await normalizeImageUpload(asset, "image");
        if (!normalized?.uri) continue;
        // Tam boy fotograf yerine kucultulmus kopya yuklenir.
        const upload = await optimizeImageForUpload(normalized, "image");
        imageUploads.push(upload);
        form.append("images[]", upload);
      }
      const musicFileForFallback = selectedMusic?.uri ? buildAudioUploadFile(selectedMusic) : null;
      await postWithMediaFallback({
        path: "/posts",
        form,
        jsonFallback: async () => {
          const body = {
            caption: safePostCaption,
            ...(agendaIdParam ? {
              agenda_id: agendaIdParam
            } : {}),
            is_anonymous: shouldShareAnonymously ? 1 : 0,
            comments_closed: commentsClosed ? 1 : 0,
            tags: postTagsJson,
            ...(title.trim() ? {
              title: title.trim()
            } : {})
          };
          if (musicFileForFallback?.uri) {
            body.music_base64 = await fileToBase64DataUri(musicFileForFallback.uri, musicFileForFallback.name, musicFileForFallback.type);
          }
          if (imageUploads.length) {
            body.images_base64 = [];
            for (const up of imageUploads) {
              body.images_base64.push(await fileToBase64DataUri(up.uri, up.name, up.type));
            }
          }
          return body;
        }
      });
      router.replace(agendaIdParam ? {
        pathname: "/agenda/[id]",
        params: {
          id: agendaIdParam,
          title: agendaTitleParam
        }
      } : "/");
    } catch (error) {
      Alert.alert("Hata", formatPostApiErrorMessage(error, "Gönderi paylaşılamadı."));
    } finally {
      setSending(false);
    }
  };
  const saveDraft = async () => {
    try {
      const payload = {
        shareType,
        isTextOnlyMode,
        textCategory,
        title,
        source,
        caption,
        privacy,
        commentsClosed,
        selectedMusic,
        bookCoverImage,
        assets,
        updatedAt: new Date().toISOString()
      };
      await AsyncStorage.setItem("post_create_draft", JSON.stringify(payload));
      setOptionsOpen(false);
      Alert.alert("Başarılı", "Taslak kaydedildi.");
    } catch {
      Alert.alert("Hata", "Taslak kaydedilemedi.");
    }
  };
  const downloadToDevice = async () => {
    const downloadableUris = [...(Array.isArray(assets) ? assets.map(asset => asset?.uri).filter(Boolean) : []), selectedMusic?.uri || null, bookCoverImage?.uri || null].filter(Boolean);
    if (!downloadableUris.length) {
      Alert.alert("Bilgi", "İndirilecek medya bulunamadı.");
      return;
    }
    try {
      const permission = await MediaLibrary.requestPermissionsAsync();
      if (!permission?.granted) {
        Alert.alert("İzin Gerekli", "Medya kaydetmek için galeri izni vermelisin.");
        return;
      }
      for (const uri of downloadableUris) {
        if (!uri) continue;
        await MediaLibrary.saveToLibraryAsync(uri);
      }
      setOptionsOpen(false);
      Alert.alert("Başarılı", "Medya cihazına kaydedildi.");
    } catch {
      Alert.alert("Hata", "Medya cihazına kaydedilemedi.");
    }
  };
  const RootWrapper = SafeAreaView;
  const rootWrapperProps = {
    edges: ["top", "bottom"]
  };
  const currentUserAvatar = useMemo(() => {
    const raw = currentUser?.profile_image || currentUser?.avatar_url || currentUser?.profile_photo || "";
    if (!raw) return null;
    if (String(raw).startsWith("http://") || String(raw).startsWith("https://")) return String(raw);
    return `${apiClient.defaults.baseURL.replace(/\/api\/?$/, "/")}${String(raw).replace(/^\/+/, "")}`;
  }, [currentUser?.avatar_url, currentUser?.profile_image, currentUser?.profile_photo]);
  const currentUserLabel = currentUser?.full_name || currentUser?.name || currentUser?.username || "Kullanıcı";
  return <RootWrapper style={[styles.container]} {...rootWrapperProps} onLayout={undefined}>
      {null}
      {<AppHeader title={isTextOnlyMode ? activeTextCategoryUi.screenTitle : "Yeni Gönderi"} showBack backDisabled={!isTextOnlyMode && sending} onBackPress={() => router.back()} rightSlotWidth={isTextOnlyMode ? undefined : 94} rightContentPill={isTextOnlyMode} rightContent={<>{isTextOnlyMode ? textCategory === "book" ? <View style={styles.topBarSpacer} /> : <TouchableOpacity onPress={() => setOptionsOpen(true)}>
                <Ionicons name="ellipsis-vertical" size={22} color="#1f2937" />
              </TouchableOpacity> : <TouchableOpacity accessibilityRole="button" accessibilityLabel="Gönderiyi paylaş" accessibilityState={{ disabled: !canSubmit || sending, busy: sending }} activeOpacity={0.8} style={[styles.postSendButton, (!canSubmit || sending) && styles.postSendDisabled]} onPress={() => submitPost()} disabled={!canSubmit || sending}>
              {sending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.postSendLabel}>Gönder</Text>}
            </TouchableOpacity>}</>} />}

      <KeyboardAvoidingView style={{ flex: 1 }} enabled={!isTextOnlyMode} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[styles.content, !isTextOnlyMode && styles.postContent]} contentInsetAdjustmentBehavior={"automatic"} keyboardShouldPersistTaps={isTextOnlyMode ? undefined : "handled"} keyboardDismissMode={isTextOnlyMode ? undefined : "interactive"} scrollEnabled={true}>
        {null}

        {isTextOnlyMode ? <>
            {!isLockedTextCategory ? <View style={styles.textTabs}>
                {[{
            key: "thought",
            label: "Düşünce"
          }, {
            key: "poem",
            label: "Şiir"
          }, {
            key: "book",
            label: "Kitap Notu"
          }, {
            key: "audio",
            label: "Ses Kaydı"
          }].map(tab => <TouchableOpacity key={tab.key} style={[styles.textTabBtn, textCategory === tab.key && styles.textTabBtnActive]} onPress={() => selectTextCategory(tab.key)}>
                    <Ionicons name={tab.key === "thought" ? "bulb-outline" : tab.key === "poem" ? "rose-outline" : tab.key === "book" ? "book-outline" : "mic-outline"} size={15} color={textCategory === tab.key ? PRIMARY : "#64748b"} />
                    <Text style={[styles.textTabText, textCategory === tab.key && styles.textTabTextActive]}>
                      {tab.label}
                    </Text>
                  </TouchableOpacity>)}
              </View> : null}

            {isAudioNoteMode ? <View style={styles.audioModeWrap}>
                <View style={styles.audioMicOuter}>
                  {recordingActive ? <>
                      <Animated.View pointerEvents="none" style={[styles.audioPulseRing, {
                opacity: audioPulse.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.32, 0]
                }),
                transform: [{
                  scale: audioPulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.9, 1.18]
                  })
                }]
              }]} />
                      <Animated.View pointerEvents="none" style={[styles.audioPulseRingSecondary, {
                opacity: audioPulse.interpolate({
                  inputRange: [0, 0.55, 1],
                  outputRange: [0, 0.22, 0]
                }),
                transform: [{
                  scale: audioPulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.82, 1.08]
                  })
                }]
              }]} />
                    </> : null}
                  <View style={styles.audioMicInner}>
                    <Ionicons name="mic" size={42} color="#fff" />
                  </View>
                </View>

                <Text style={styles.audioTitle}>Düşüncelerini Sesle Aktar</Text>
                <Text style={styles.audioSub}>
                  Kayda başlamak için aşağıdaki butona dokun
                </Text>

                {recordingActive ? <View style={styles.audioRecordingTimerPill}>
                    <View style={styles.audioRecordingTimerDot} />
                    <Text style={styles.audioRecordingTimerText}>
                      {formatDuration(recordingDurationMillis)}
                    </Text>
                  </View> : null}

                {selectedMusic?.uri ? <View style={styles.audioReadyRow}>
                    <TouchableOpacity style={styles.audioPreviewPlayBtn} onPress={toggleAudioPreview}>
                      <Ionicons name={audioPreviewPlaying ? "pause" : "play"} size={16} color="#fff" />
                    </TouchableOpacity>
                    <Text style={styles.audioReadyText}>
                      Kayıt hazır • {formatDuration(selectedMusic?.durationMillis)}
                    </Text>
                    <TouchableOpacity onPress={async () => {
              if (audioPreviewSound) {
                try {
                  audioPreviewSound.remove();
                } catch {}
                setAudioPreviewSound(null);
                setAudioPreviewPlaying(false);
              }
              setSelectedMusic(null);
            }}>
                      <Ionicons name="close-circle" size={22} color="#9ca3af" />
                    </TouchableOpacity>
                  </View> : null}

                <TouchableOpacity style={[styles.audioRecordBtn, recordingActive && {
            backgroundColor: "#A53E2A"
          }]} onPress={recordingActive ? stopRecording : startRecording}>
                  <View style={styles.recordDot} />
                  <Text style={styles.audioRecordBtnText}>
                    {recordingActive ? "Kaydı Durdur" : "Kayda Başla"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.audioPickFileBtn} onPress={pickMusic}>
                  <Ionicons name="folder-open-outline" size={16} color={PRIMARY} />
                  <Text style={styles.audioPickFileText}>Dosyadan Ses Seç</Text>
                </TouchableOpacity>
              </View> : <>
                {!usesEditorialTextLayout ? <View style={[styles.textIntroCard, textCategory === "thought" && {
            marginTop: 6
          }]}>
                    <View style={styles.textIntroIcon}>
                      <Ionicons name={activeTextCategoryUi.icon} size={20} color={PRIMARY} />
                    </View>
                    <View style={styles.textIntroBody}>
                      <Text style={styles.textIntroTitle}>{activeTextCategoryUi.title}</Text>
                      <Text style={styles.textIntroSubtitle}>{activeTextCategoryUi.subtitle}</Text>
                    </View>
                  </View> : null}

                <View style={[styles.textFormSection, usesEditorialTextLayout && styles.textFormSectionBook]}>
                  {shouldShowTitleField ? <View style={[styles.formCard, usesEditorialTextLayout && styles.bookFlatFormBlock, {
              zIndex: 60
            }]}>
                      <View style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between"
              }}>
                        <Text style={[styles.fieldLabel, usesEditorialTextLayout && styles.bookFieldLabel]}>
                          {textCategory === "book" ? bookManualMode ? "Kitap Adı" : "Kitap Ara" : "Başlık"}
                        </Text>
                        {textCategory === "book" ? <TouchableOpacity onPress={() => {
                  setBookManualMode(v => !v);
                  setBookSearchOpen(false);
                  setBookSearchResults([]);
                }}>
                            <Text style={styles.bookManualToggle}>
                              {bookManualMode ? "Aramaya dön" : "Bulamadın mı? Elle gir"}
                            </Text>
                          </TouchableOpacity> : null}
                      </View>
                      <View style={{
                position: "relative",
                zIndex: 60
              }}>
                        <View style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6
                }}>
                          {textCategory === "book" && !bookManualMode ? <Ionicons name="search" size={17} color="#9ca3af" /> : null}
                          <TextInput style={formFieldStyle([styles.fieldInput, {
                    flex: 1
                  }], false)} placeholder={textCategory === "poem" ? "Şiir başlığı" : bookManualMode ? "Kitabın adını yaz" : "Kitap adı veya yazar..."} placeholderTextColor="#b6c2d0" value={title} onChangeText={t => {
                    setTitle(t);
                    if (textCategory === "book") runBookSearch(t);
                  }} />
                          {textCategory === "book" && bookSearching ? <ActivityIndicator size="small" color={PRIMARY} /> : null}
                        </View>
                        {textCategory === "book" && bookSearchOpen && bookSearchResults.length > 0 ? <View style={styles.bookSearchDropdown}>
                            {bookSearchResults.map(b => <TouchableOpacity key={b.id} style={styles.bookSearchItem} onPress={() => pickBookResult(b)}>
                                {b.thumbnail ? <Image source={{
                      uri: b.thumbnail
                    }} style={styles.bookSearchThumb} /> : <View style={styles.bookSearchThumbEmpty}>
                                    <Ionicons name="book" size={14} color="#c4b5b0" />
                                  </View>}
                                <View style={{
                      flex: 1
                    }}>
                                  <Text style={styles.bookSearchTitle} numberOfLines={1}>
                                    {b.title}
                                  </Text>
                                  {b.authors[0] ? <Text style={styles.bookSearchAuthor} numberOfLines={1}>
                                      {b.authors.join(", ")}
                                    </Text> : null}
                                </View>
                              </TouchableOpacity>)}
                          </View> : null}
                      </View>
                    </View> : null}

                  <View style={[styles.metaRow, usesEditorialTextLayout && styles.metaRowBook]}>
                    {shouldShowSourceField ? <>
                        <View style={[styles.formCard, {
                  flex: 1
                }, usesEditorialTextLayout && styles.bookFlatFormBlock]}>
                          <Text style={[styles.fieldLabel, usesEditorialTextLayout && styles.bookFieldLabel]}>
                            {textCategory === "poem" ? "Yazar" : "Yazar"}
                          </Text>
                          <TextInput style={formFieldStyle(styles.fieldInput, false)} placeholder={textCategory === "poem" ? "Kimin şiiri?" : "Yazar adı"} placeholderTextColor="#b6c2d0" value={source} onChangeText={setSource} />
                        </View>
                        <View style={usesEditorialTextLayout ? styles.metaSpacerBook : {
                  width: 12
                }} />
                      </> : null}
                    <View style={[styles.formCard, {
                flex: 1
              }, usesEditorialTextLayout && styles.bookFlatFormBlock]}>
                      <Text style={[styles.fieldLabel, usesEditorialTextLayout && styles.bookFieldLabel]}>Kimler görebilir?</Text>
                      <TouchableOpacity style={styles.privacySelect} onPress={() => setPrivacyOpen(true)}>
                        <Text style={styles.privacyText}>{privacyLabel}</Text>
                        <Ionicons name="chevron-down" size={18} color="#9ca3af" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {textCategory === "book" ? <View style={styles.bookDetailsCard}>
                      <View style={{
                flexDirection: "row",
                gap: 12
              }}>
                        <View style={{
                  alignItems: "center",
                  gap: 6
                }}>
                          <TouchableOpacity activeOpacity={0.85} onPress={pickBookCover} style={styles.bookDetailCover}>
                            {bookCoverUrl || bookCoverImage?.uri ? <Image source={{
                      uri: bookCoverUrl || bookCoverImage.uri
                    }} style={styles.bookDetailCoverImg} /> : <View style={{
                      alignItems: "center",
                      gap: 4
                    }}>
                                <Ionicons name="image-outline" size={20} color="#c4b5b0" />
                                <Text style={styles.bookCoverHintMini}>Kapak</Text>
                              </View>}
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.bookCoverCamBtn} onPress={() => router.push("/post/book-cover-camera")}>
                            <Ionicons name="camera-outline" size={13} color={PRIMARY} />
                            <Text style={styles.bookCoverCamText}>Çek</Text>
                          </TouchableOpacity>
                        </View>

                        <View style={{
                  flex: 1,
                  gap: 10
                }}>
                          <View style={{
                    zIndex: 20
                  }}>
                            <Text style={styles.bookMiniLabel}>TÜR</Text>
                            <TouchableOpacity style={styles.bookGenreSelect} onPress={() => setBookGenreMenuOpen(v => !v)}>
                              <Text style={[styles.bookGenreText, !bookGenre && {
                        color: "#c4b5b0"
                      }]}>
                                {bookGenre || "Tür seç"}
                              </Text>
                              <Ionicons name="chevron-down" size={14} color="#9ca3af" />
                            </TouchableOpacity>
                            {bookGenreMenuOpen ? <View style={styles.bookGenreMenu}>
                                <ScrollView nestedScrollEnabled style={{
                        maxHeight: 168
                      }} showsVerticalScrollIndicator={false}>
                                  {KITAP_TURLERI.map(t => <TouchableOpacity key={t} style={styles.bookGenreMenuItem} onPress={() => {
                          setBookGenre(t);
                          setBookGenreMenuOpen(false);
                        }}>
                                      <Text style={[styles.bookGenreMenuText, bookGenre === t && {
                            color: PRIMARY,
                            fontWeight: "800"
                          }]}>
                                        {t}
                                      </Text>
                                    </TouchableOpacity>)}
                                </ScrollView>
                              </View> : null}
                          </View>

                          <View>
                            <Text style={styles.bookMiniLabel}>DURUM</Text>
                            <View style={{
                      flexDirection: "row",
                      gap: 6
                    }}>
                              {["okuyor", "bitti"].map(d => <TouchableOpacity key={d} style={[styles.bookStatusChip, bookStatus === d && styles.bookStatusChipActive]} onPress={() => setBookStatus(bookStatus === d ? null : d)}>
                                  <Text style={[styles.bookStatusChipText, bookStatus === d && {
                          color: PRIMARY
                        }]}>
                                    {d === "okuyor" ? "Okuyorum" : "Bitti"}
                                  </Text>
                                </TouchableOpacity>)}
                            </View>
                          </View>

                          <View>
                            <Text style={styles.bookMiniLabel}>PUAN</Text>
                            <View style={{
                      flexDirection: "row"
                    }}>
                              {[1, 2, 3, 4, 5].map(s => <TouchableOpacity key={s} onPress={() => setBookRating(bookRating === s ? 0 : s)} hitSlop={{
                        top: 6,
                        bottom: 6,
                        left: 2,
                        right: 2
                      }}>
                                  <Ionicons name={s <= bookRating ? "star" : "star-outline"} size={22} color={s <= bookRating ? "#F59E0B" : "#d8d8d8"} />
                                </TouchableOpacity>)}
                            </View>
                          </View>
                        </View>
                      </View>

                      <View style={styles.bookNoteToggleRow}>
                        {[["onizleme", "İnceleme"], ["tam", "Okuma Notu"]].map(([key, label]) => <TouchableOpacity key={key} style={[styles.bookModeChip, bookNoteMode === key && styles.bookModeChipActive]} onPress={() => setBookNoteMode(key)}>
                            <Text style={[styles.bookModeChipText, bookNoteMode === key && {
                    color: PRIMARY
                  }]}>
                              {label}
                            </Text>
                          </TouchableOpacity>)}
                        <View style={{
                  flex: 1
                }} />
                        <TouchableOpacity style={[styles.bookFlagChip, bookIsQuote && styles.bookFlagChipActive]} onPress={() => setBookIsQuote(v => !v)}>
                          <Ionicons name="chatbox-ellipses-outline" size={13} color={bookIsQuote ? PRIMARY : "#94a3b8"} />
                          <Text style={[styles.bookFlagChipText, bookIsQuote && {
                    color: PRIMARY
                  }]}>
                            Alıntı
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.bookFlagChip, bookIsSpoiler && styles.bookFlagChipSpoiler]} onPress={() => setBookIsSpoiler(v => !v)}>
                          <Ionicons name="alert-circle-outline" size={13} color={bookIsSpoiler ? "#D97706" : "#94a3b8"} />
                          <Text style={[styles.bookFlagChipText, bookIsSpoiler && {
                    color: "#D97706"
                  }]}>
                            Spoiler
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View> : null}

                  <View style={[styles.formCard, usesEditorialTextLayout && styles.bookFlatFormBlock]}>
                    <View style={[styles.textareaHeader, usesEditorialTextLayout && styles.bookEditorHeader]}>
                      <Text style={[styles.fieldLabel, usesEditorialTextLayout && styles.bookFieldLabel]}>{activeTextCategoryUi.label}</Text>
                      <Text style={styles.textareaCounter}>{caption.length}/{TEXT_CAPTION_MAX_LENGTH}</Text>
                    </View>
                    {textCategory === "poem" ? <View style={styles.poemEditorToolbar}>
                        <Text style={styles.bookEditorToolbarLabel}>Yazı Tipi</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.poemChipRow}>
                          {POEM_FONT_PRESETS.map(option => <TouchableOpacity key={option.key} style={[styles.poemFontChip, poemFontKey === option.key && styles.poemFontChipActive]} activeOpacity={0.85} onPress={() => setPoemFontKey(option.key)}>
                              <Text style={[styles.poemFontChipText, option.style, poemFontKey === option.key && styles.poemFontChipTextActive]}>
                                {option.label}
                              </Text>
                            </TouchableOpacity>)}
                        </ScrollView>

                        <Text style={[styles.bookEditorToolbarLabel, {
                  marginTop: 12
                }]}>Tema</Text>
                        <View style={styles.poemChipRow}>
                          {POEM_THEMES.map(option => <TouchableOpacity key={option.key} style={[styles.poemThemeChip, {
                    backgroundColor: option.bg
                  }, poemThemeKey === option.key && styles.poemThemeChipActive]} activeOpacity={0.85} onPress={() => setPoemThemeKey(option.key)}>
                              <Text style={[styles.poemThemeChipText, {
                      color: option.text
                    }]}>
                                {option.label}
                              </Text>
                            </TouchableOpacity>)}
                        </View>

                        <Text style={[styles.bookEditorToolbarLabel, {
                  marginTop: 12
                }]}>Hizalama</Text>
                        <View style={styles.bookEditorIconOnlyRow}>
                          {[{
                    key: "left",
                    icon: "text-outline"
                  }, {
                    key: "center",
                    icon: "reorder-three-outline"
                  }, {
                    key: "right",
                    icon: "menu-outline"
                  }].map(option => <TouchableOpacity key={option.key} style={[styles.bookEditorIconOnlyButton, poemAlign === option.key && styles.bookEditorIconOnlyButtonActive]} activeOpacity={0.88} onPress={() => setPoemAlign(option.key)}>
                              <Ionicons name={option.icon} size={17} color={poemAlign === option.key ? "#FFFFFF" : "#111827"} />
                            </TouchableOpacity>)}
                        </View>
                      </View> : null}
                    {textCategory === "book" ? <View style={styles.bookEditorToolbar}>
                        <View style={styles.bookEditorIconRow}>
                          {[{
                    key: "align",
                    icon: "reorder-three-outline",
                    label: "Hizalama"
                  }, {
                    key: "size",
                    icon: "resize-outline",
                    label: "Boyut"
                  }, {
                    key: "style",
                    icon: "text",
                    label: "Stil"
                  }, {
                    key: "color",
                    icon: "color-palette-outline",
                    label: "Tema"
                  }, {
                    key: "font",
                    icon: "create-outline",
                    label: "Font"
                  }].map(item => <TouchableOpacity key={item.key} style={[styles.bookEditorIconButton, bookEditorPanel === item.key && styles.bookEditorIconButtonActive]} activeOpacity={0.88} onPress={() => setBookEditorPanel(prev => prev === item.key ? "" : item.key)}>
                              <Ionicons name={item.icon} size={18} color={bookEditorPanel === item.key ? "#FFFFFF" : "#111827"} />
                            </TouchableOpacity>)}
                        </View>

                        {bookEditorPanel ? <View style={styles.bookEditorPanelCard}>
                            {bookEditorPanel === "align" ? <View style={styles.bookEditorControlGroup}>
                                <Text style={styles.bookEditorToolbarLabel}>Hizalama</Text>
                                <View style={styles.bookEditorIconOnlyRow}>
                                  {[{
                        key: "left",
                        label: "Sola",
                        icon: "text-outline"
                      }, {
                        key: "center",
                        label: "Orta",
                        icon: "reorder-three-outline"
                      }, {
                        key: "right",
                        label: "Sağa",
                        icon: "menu-outline"
                      }].map(option => <TouchableOpacity key={option.key} style={[styles.bookEditorIconOnlyButton, bookEditorAlign === option.key && styles.bookEditorIconOnlyButtonActive]} activeOpacity={0.88} onPress={() => setBookEditorAlign(option.key)}>
                                      <Ionicons name={option.icon} size={17} color={bookEditorAlign === option.key ? "#FFFFFF" : "#111827"} />
                                    </TouchableOpacity>)}
                                </View>
                              </View> : null}

                            {bookEditorPanel === "size" ? <View style={styles.bookEditorControlGroup}>
                                <Text style={styles.bookEditorToolbarLabel}>Boyut</Text>
                                <View style={styles.bookEditorSizeRow}>
                                  <TouchableOpacity style={styles.bookEditorSizeButton} activeOpacity={0.88} onPress={() => setBookEditorFontSize(prev => Math.max(14, prev - 1))}>
                                    <Ionicons name="remove" size={18} color="#111827" />
                                  </TouchableOpacity>
                                  <View style={styles.bookEditorSizeValue}>
                                    <Text style={styles.bookEditorSizeValueText}>{bookEditorFontSize}</Text>
                                  </View>
                                  <TouchableOpacity style={styles.bookEditorSizeButton} activeOpacity={0.88} onPress={() => setBookEditorFontSize(prev => Math.min(32, prev + 1))}>
                                    <Ionicons name="add" size={18} color="#111827" />
                                  </TouchableOpacity>
                                </View>
                              </View> : null}

                            {bookEditorPanel === "style" ? <View style={styles.bookEditorControlGroup}>
                                <Text style={styles.bookEditorToolbarLabel}>Stil</Text>
                                <View style={styles.bookEditorControlRow}>
                                  {[{
                        key: "normal",
                        label: "Düz"
                      }, {
                        key: "bold",
                        label: "Bold"
                      }, {
                        key: "italic",
                        label: "İtalik"
                      }].map(option => <TouchableOpacity key={option.key} style={[styles.bookEditorToolbarChip, bookEditorStyle === option.key && styles.bookEditorToolbarChipActive]} activeOpacity={0.88} onPress={() => setBookEditorStyle(option.key)}>
                                      <Text style={[styles.bookEditorToolbarChipText, bookEditorStyle === option.key && styles.bookEditorToolbarChipTextActive]}>
                                        {option.label}
                                      </Text>
                                    </TouchableOpacity>)}
                                </View>
                              </View> : null}

                            {bookEditorPanel === "color" ? <View style={styles.bookEditorControlGroup}>
                                <Text style={styles.bookEditorToolbarLabel}>Tema</Text>
                                <View style={styles.poemChipRow}>
                                  {BOOK_THEMES.map(option => <TouchableOpacity key={option.key} style={[styles.poemThemeChip, {
                        backgroundColor: option.bg
                      }, bookThemeKey === option.key && styles.poemThemeChipActive]} activeOpacity={0.85} onPress={() => setBookThemeKey(option.key)}>
                                      <Text style={[styles.poemThemeChipText, {
                          color: option.text
                        }]}>
                                        {option.label}
                                      </Text>
                                    </TouchableOpacity>)}
                                </View>
                              </View> : null}

                            {bookEditorPanel === "font" ? <View style={styles.bookEditorControlGroup}>
                                <Text style={styles.bookEditorToolbarLabel}>Font</Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bookEditorFontSlider}>
                                  {bookEditorFontPresets.map(option => <TouchableOpacity key={option.key} style={[styles.bookEditorFontCard, bookEditorFont === option.key && styles.bookEditorFontCardActive]} activeOpacity={0.88} onPress={() => setBookEditorFont(option.key)}>
                                      <Text style={[styles.bookEditorFontPreview, bookEditorFont === option.key && styles.bookEditorFontPreviewActive, {
                          fontFamily: option.style?.fontFamily,
                          fontWeight: option.style?.fontWeight,
                          fontStyle: option.style?.fontStyle,
                          letterSpacing: option.style?.letterSpacing ?? 0
                        }]}>
                                        Aa
                                      </Text>
                                      <Text style={[styles.bookEditorFontLabel, bookEditorFont === option.key && styles.bookEditorFontLabelActive]}>
                                        {option.label}
                                      </Text>
                                    </TouchableOpacity>)}
                                </ScrollView>
                              </View> : null}
                          </View> : null}
                      </View> : null}
                    <TextInput key={textCategory === "book" ? `book-${bookEditorFont}-${bookEditorStyle}` : textCategory === "poem" ? `poem-${poemFontKey}` : "text"} style={[styles.textareaInput, usesEditorialTextLayout && styles.bookEditorInput, textCategory === "poem" && poemTextareaStyle, textCategory === "book" && bookEditorTextareaStyle]} placeholder={activeTextCategoryUi.placeholder} placeholderTextColor="#b6c2d0" value={caption} onChangeText={setCaption} multiline textAlignVertical="top" maxLength={TEXT_CAPTION_MAX_LENGTH} />
                    <Text style={styles.textareaHelper}>{activeTextCategoryUi.helper}</Text>
                  </View>

                  {textCategory === "book" ? <View style={[styles.formCard, styles.bookFlatFormBlock]}>
                      <View style={styles.bookCoverHeader}>
                        <Text style={[styles.fieldLabel, styles.bookFieldLabel]}>Kapak görseli</Text>
                        <Text style={styles.bookCoverHint}>İsteğe bağlı</Text>
                      </View>
                      {bookCoverImage?.uri ? <View style={styles.bookCoverPreviewCard}>
                          <Image source={{
                  uri: bookCoverImage.uri
                }} style={styles.bookCoverPreviewImage} />
                          <TouchableOpacity style={styles.bookCoverRemoveBtn} onPress={() => setBookCoverImage(null)}>
                            <Ionicons name="close" size={16} color="#fff" />
                          </TouchableOpacity>
                        </View> : <TouchableOpacity style={styles.bookCoverPickerBtn} onPress={pickBookCover}>
                          <View style={styles.bookCoverPickerIcon}>
                            <Ionicons name="image-outline" size={20} color={PRIMARY} />
                          </View>
                          <View style={styles.bookCoverPickerTextWrap}>
                            <Text style={styles.bookCoverPickerTitle}>Kitap kapağı ekle</Text>
                            <Text style={styles.bookCoverPickerSub}>
                              Not kartının üstünde daha güçlü bir ilk izlenim verir
                            </Text>
                          </View>
                          <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
                        </TouchableOpacity>}
                      {bookCoverImage?.uri ? <TouchableOpacity style={styles.bookCoverChangeBtn} onPress={pickBookCover}>
                          <Ionicons name="refresh" size={16} color={PRIMARY} />
                          <Text style={styles.bookCoverChangeText}>Kapak görselini değiştir</Text>
                        </TouchableOpacity> : null}
                    </View> : null}

                  {!usesEditorialTextLayout && textCategory !== "thought" ? <View style={[styles.editorCard, styles.textEditorPreviewCard, textPostPreviewAppearance.cardStyle]}>
                      <View style={styles.textEditorPreviewHeader}>
                        <View style={styles.textEditorPreviewBadge}>
                          <Ionicons name="eye-outline" size={15} color={PRIMARY} />
                          <Text style={styles.textEditorPreviewBadgeText}>Önizleme</Text>
                        </View>
                        <Text style={styles.textEditorPreviewActionText}>Paylaşım görünümü</Text>
                      </View>

                      <View style={styles.textEditorPreviewStage}>
                        {caption.trim().length ? <View style={[styles.textEditorPreviewBubble, textPostPreviewAppearance.bubbleStyle]}>
                            <Text style={[styles.textEditorPreviewText, textPostPreviewAppearance.textStyle]}>
                              {caption}
                            </Text>
                          </View> : <Text style={styles.textEditorPreviewPlaceholder}>
                            Metni yazdığında burada paylaşım önizlemesi görünecek.
                          </Text>}
                      </View>
                    </View> : null}
                </View>
              </>}
          </> : null}

        {!isTextOnlyMode ? <View style={styles.postComposeWrap}>
            <View style={styles.postPromptRow}>
              {currentUserAvatar ? <Image source={{ uri: currentUserAvatar }} style={styles.postPromptAvatar} /> : <View style={styles.postPromptAvatarFallback}>
                <Text style={styles.postPromptAvatarFallbackText}>{getAvatarInitials(currentUserLabel, "?")}</Text>
              </View>}
              <View style={styles.postPromptBody}>
                <Text numberOfLines={1} style={styles.postPromptName}>{currentUserLabel}</Text>
                <TextInput accessibilityLabel="Gönderi metni" placeholder="Neler oluyor?" placeholderTextColor="#9A9DA5" value={caption} onChangeText={value => setCaption(value.slice(0, POST_CAPTION_MAX_LENGTH))} style={styles.postPromptInput} editable={!sending} multiline textAlignVertical="top" returnKeyType="default" blurOnSubmit={false} maxLength={POST_CAPTION_MAX_LENGTH} />
              </View>
            </View>

            {assets.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.postSelectedRow} contentContainerStyle={styles.postSelectedContent} keyboardShouldPersistTaps="handled">
              {assets.map((a, idx) => {
                const order = selectedOrderById[String(a?.id || a?.uri || idx)] || idx + 1;
                return <View key={String(a?.id || a?.uri || idx)} style={styles.postSelectedCard}>
                  <Image source={{ uri: a.uri }} style={styles.postSelectedImg} accessibilityLabel={`Seçili fotoğraf ${idx + 1}`} />
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Seçili fotoğraf ${idx + 1}, kaldır`} disabled={sending} hitSlop={4} onPress={() => replaceAssets(assets.filter((_, index) => index !== idx))} style={styles.postMediaRemove}>
                    <Ionicons name="close" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                  {assets.length > 1 && <View style={styles.postSelectedBadge}><Text style={styles.postSelectedBadgeText}>{order}</Text></View>}
                </View>;
              })}
            </ScrollView> : null}

            <View style={styles.postToolbar}>
              <View style={styles.postTools}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Galeriden fotoğraf seç" accessibilityState={{ disabled: pickingPhotos || sending, busy: pickingPhotos }} style={styles.postTool} onPress={pickPostPhotos} disabled={pickingPhotos || sending}>
                  {pickingPhotos ? <ActivityIndicator size="small" color={PRIMARY} /> : <Ionicons name="images-outline" size={21} color={PRIMARY} />}
                  <Text style={styles.postToolLabel}>Fotoğraf</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fotoğraflarda kişileri etiketle" style={styles.postTool} onPress={openTagEditor} disabled={sending}>
                  <Ionicons name="person-add-outline" size={20} color={PRIMARY} />
                  <Text style={styles.postToolLabel}>Etiketle</Text>
                  {postUserTags.length > 0 && <View style={styles.postTagBadge}><Text style={styles.postTagBadgeText}>{postUserTags.length} kişi</Text></View>}
                </TouchableOpacity>
              </View>
              {caption.length > 0 && <Text accessibilityLabel={`${caption.length} / ${POST_CAPTION_MAX_LENGTH} karakter`} style={[styles.postCounter, caption.length >= POST_CAPTION_MAX_LENGTH - 50 && styles.postCounterNearLimit]}>{caption.length}/{POST_CAPTION_MAX_LENGTH}</Text>}
            </View>
          </View> : null}
      </ScrollView>
      </KeyboardAvoidingView>

      {isTextOnlyMode ? <View style={[styles.bottomPublishWrap, {
      marginBottom: 12 + keyboardHeight
    }]}>
          <TouchableOpacity style={[styles.bottomPublishBtn, (!canSubmit || sending) && {
        opacity: 0.6
      }]} onPress={() => submitPost()} disabled={!canSubmit || sending}>
            <Ionicons name="paper-plane-outline" size={18} color="#fff" />
            <Text style={styles.bottomPublishText}>
              {sending ? "Gönderiliyor..." : "Gönder"}
            </Text>
          </TouchableOpacity>
        </View> : null}

      <Modal transparent visible={privacyOpen} animationType="slide" onRequestClose={() => setPrivacyOpen(false)}>
        <SafeAreaProvider>
        <TouchableWithoutFeedback onPress={() => setPrivacyOpen(false)}>
          <View style={styles.privacyOverlay}>
            <SafeAreaView edges={["bottom"]} style={styles.bottomSheetSafeArea}>
              <View style={styles.privacyCard}>
                {privacyOptions.map(opt => <TouchableOpacity key={opt.key} style={styles.privacyOption} onPress={() => {
                setPrivacy(opt.key);
                setPrivacyOpen(false);
              }}>
                    <Text style={[styles.privacyOptionText, privacy === opt.key && {
                  color: PRIMARY
                }]}>
                      {opt.label}
                    </Text>
                    {privacy === opt.key ? <Ionicons name="checkmark" size={18} color={PRIMARY} /> : null}
                  </TouchableOpacity>)}
              </View>
            </SafeAreaView>
          </View>
        </TouchableWithoutFeedback>
        </SafeAreaProvider>
      </Modal>

      {/* Bilerek native Modal degil: pencere kapanirken gonderim basladiginda iPhone'da uygulama kapaniyordu. */}
      {anonymousPromptVisible ? <View style={styles.anonymousPromptLayer} accessibilityViewIsModal>
        <TouchableWithoutFeedback onPress={() => setAnonymousPromptVisible(false)}>
          <View style={styles.anonymousPromptOverlay}>
            <TouchableWithoutFeedback>
              <SafeAreaView edges={["bottom"]} style={styles.anonymousPromptSafeArea}>
                <View style={styles.anonymousPromptCard}>
                  <View style={styles.anonymousPromptIconWrap}>
                    <Image source={require("../../assets/images/icon-profile.png")} style={styles.anonymousPromptIcon} resizeMode="contain" />
                  </View>
                  <Text style={styles.anonymousPromptTitle}>{anonymousPostDay ? "Rumuz ile paylaşmak ister misin?" : "Rumuz cuma günleri açık"}</Text>
                  <Text style={styles.anonymousPromptText}>
                    {anonymousPostDay
                      ? "Evet dersen gönderin profiline bağlanmadan paylaşılır. Kart üzerinde adın yerine Rumuz ve gölge sohbet ikonu görünür."
                      : "Bugün paylaşırsan gönderin kendi adınla görünür."}
                  </Text>
                  <View style={styles.anonymousPromptActions}>
                    <TouchableOpacity style={styles.anonymousPromptSecondaryBtn} activeOpacity={0.86} onPress={() => anonymousPostDay ? submitPost(false) : setAnonymousPromptVisible(false)}>
                      <Text style={styles.anonymousPromptSecondaryText}>{anonymousPostDay ? "Hayır" : "Vazgeç"}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.anonymousPromptPrimaryBtn} activeOpacity={0.86} onPress={() => submitPost(anonymousPostDay)}>
                      <Text style={styles.anonymousPromptPrimaryText}>{anonymousPostDay ? "Evet" : "Adımla paylaş"}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </SafeAreaView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </View> : null}

      <Modal visible={tagEditorOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={closeTagEditor}>
        <SafeAreaProvider style={styles.tagEditorScreen}>
        <SafeAreaView style={styles.tagEditorScreen} edges={["top", "right", "bottom", "left"]}>
          <View style={styles.tagEditorSafeArea}>
            <View style={styles.tagEditorHeader}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Etiketleri koruyarak gönderiye dön" style={styles.tagEditorHeaderBtn} onPress={closeTagEditor}>
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
              <View style={styles.tagEditorHeaderCopy}>
                <Text style={styles.tagEditorTitle}>Kişileri Etiketle</Text>
                <Text style={styles.tagEditorSub}>
                  {assets.length ? `${tagEditorIndex + 1}/${assets.length} · ` : ""}Görsele dokun, kişiyi seç.
                </Text>
              </View>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Etiketlemeyi bitir" accessibilityHint="Etiketlerin korunarak gönderi düzenlemeye dönülür" style={styles.tagEditorDoneButton} onPress={closeTagEditor}>
                <Text style={styles.tagEditorDoneText}>Bitti</Text>
              </TouchableOpacity>
            </View>

            <ScrollView ref={tagEditorScrollRef} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={event => {
            const offsetX = Number(event?.nativeEvent?.contentOffset?.x || 0);
            const nextIndex = Math.round(offsetX / Math.max(1, SCREEN.width));
            setTagEditorIndex(Math.max(0, Math.min(assets.length - 1, nextIndex)));
          }}>
              {assets.map((asset, index) => {
              const assetKey = getAssetTagKey(asset, index);
              const itemTags = postUserTags.filter(item => item.assetKey === assetKey);
              return <View key={assetKey} style={styles.tagEditorSlide}>
                    <Pressable style={styles.tagEditorMediaFrame} onPress={event => handleTagMediaPress(assetKey, event)}>
                      <MediaZoomView uri={asset.uri} mediaType="image" resizeMode="contain" gesturesEnabled minScale={1} maxScale={5} doubleTapScale={2.4} containerStyle={styles.tagEditorMedia} mediaStyle={styles.tagEditorMedia} />
                      {itemTags.map(tag => <Pressable key={tag.id} style={[styles.tagEditorChip, {
                    left: `${Math.max(6, Math.min(88, tag.x * 100))}%`,
                    top: `${Math.max(10, Math.min(84, tag.y * 100))}%`
                  }]} onLongPress={() => removeUserTag(tag.id)}>
                          <View style={styles.tagEditorChipDot} />
                          <Text style={styles.tagEditorChipText}>@{tag.username || tag.name}</Text>
                        </Pressable>)}
                    </Pressable>
                  </View>;
            })}
            </ScrollView>

            <View style={styles.tagEditorFooter}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tagEditorDotsRow}>
                {assets.map((asset, index) => {
                const assetKey = getAssetTagKey(asset, index);
                const tagCount = postUserTags.filter(item => item.assetKey === assetKey).length;
                const active = index === tagEditorIndex;
                return <TouchableOpacity key={`dot-${assetKey}`} style={[styles.tagEditorDotCard, active && styles.tagEditorDotCardActive]} onPress={() => {
                  tagEditorScrollRef.current?.scrollTo?.({
                    x: index * SCREEN.width,
                    animated: true
                  });
                  setTagEditorIndex(index);
                }}>
                      <View style={[styles.tagEditorDot, active && styles.tagEditorDotActive]} />
                      <Text style={[styles.tagEditorDotText, active && styles.tagEditorDotTextActive]}>
                        {tagCount ? `${tagCount} etiket` : `Görsel ${index + 1}`}
                      </Text>
                    </TouchableOpacity>;
              })}
              </ScrollView>
              <Text style={styles.tagEditorHint}>Etiketi kaldırmak için etiketin üstüne uzun bas.</Text>
            </View>

            <Modal transparent visible={tagPickerOpen} animationType="slide" onRequestClose={() => setTagPickerOpen(false)}>
              <SafeAreaProvider>
              <TouchableWithoutFeedback onPress={() => {
              setTagPickerOpen(false);
              setTagPickerAnchor(null);
              setMutualUsersQuery("");
              setMutualUsersVisibleCount(10);
            }}>
                <View style={styles.tagPickerOverlay}>
                  <TouchableWithoutFeedback onPress={() => {}}>
                    <SafeAreaView edges={["right", "bottom", "left"]} style={styles.tagPickerSafeArea}>
                      <View style={styles.tagPickerSheet}>
                        <View style={styles.optionsHandle} />
                        <Text style={styles.tagPickerTitle}>Kişi Seç</Text>
                        <Text style={styles.tagPickerSub}>Sadece karşılıklı takipte olduğun kişiler listelenir.</Text>
                        <SearchInput value={mutualUsersQuery} onChangeText={value => {
                        setMutualUsersQuery(value);
                        setMutualUsersVisibleCount(10);
                      }} placeholder="İsim veya kullanıcı adı ara" />

                        {mutualUsersLoading ? <SnakeLoader style={{
                        marginVertical: 32
                      }} /> : mutualUsersFiltered.length === 0 ? <View style={styles.tagPickerEmpty}>
                            <Ionicons name="people-outline" size={24} color={PRIMARY} />
                            <Text style={styles.tagPickerEmptyTitle}>Kişi bulunamadı</Text>
                            <Text style={styles.tagPickerEmptySub}>
                              Karşılıklı takipleştiğin kişiler burada görünecek.
                            </Text>
                          </View> : <FlatList data={mutualUsersVisible} keyExtractor={item => String(item?.id || Math.random())} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.tagPickerListContent} onEndReachedThreshold={0.35} onEndReached={() => {
                        if (mutualUsersVisibleCount < mutualUsersFiltered.length) {
                          setMutualUsersVisibleCount(prev => prev + 10);
                        }
                      }} renderItem={({
                        item
                      }) => {
                        const avatar = toMediaUrl(item?.profile_image || item?.avatar_url || item?.profile_photo || "");
                        const displayName = item?.name || item?.full_name || item?.username || "Kullanıcı";
                        return <TouchableOpacity style={styles.tagPickerUserRow} onPress={() => assignUserTag(item)}>
                                  {avatar ? <Image source={{
                            uri: avatar
                          }} style={styles.tagPickerAvatar} /> : <View style={styles.tagPickerAvatarFallback}>
                                      <Text style={styles.tagPickerAvatarText}>{getAvatarInitials(displayName, "?")}</Text>
                                    </View>}
                                  <View style={styles.tagPickerUserCopy}>
                                    <Text style={styles.tagPickerUserName}>{displayName}</Text>
                                    <Text style={styles.tagPickerUserMeta}>@{item?.username || `user${item?.id}`}</Text>
                                  </View>
                                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                                </TouchableOpacity>;
                      }} ListFooterComponent={mutualUsersVisibleCount < mutualUsersFiltered.length ? <View style={styles.tagPickerListFooter}>
                                  <Text style={styles.tagPickerListFooterText}>Kaydırdıkça daha fazlası yüklenir</Text>
                                </View> : <View style={{
                        height: 8
                      }} />} />}
                      </View>
                    </SafeAreaView>
                  </TouchableWithoutFeedback>
                </View>
              </TouchableWithoutFeedback>
              </SafeAreaProvider>
            </Modal>
          </View>
        </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      <MenuBottomSheet visible={optionsOpen} onClose={() => setOptionsOpen(false)}>
                  <Text style={styles.centerOptionsTitle}>Seçenekler</Text>

                  <TouchableOpacity style={styles.optionItem} onPress={saveDraft}>
                    <View style={styles.optionItemIcon}>
                      <Ionicons name="archive-outline" size={22} color={PRIMARY} />
                    </View>
                    <Text style={styles.optionItemText}>Taslak Olarak Kaydet</Text>
                    <Ionicons name="chevron-forward" size={20} color="#d5a79e" />
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.optionItem} onPress={downloadToDevice}>
                    <View style={styles.optionItemIcon}>
                      <Ionicons name="download-outline" size={22} color={PRIMARY} />
                    </View>
                    <Text style={styles.optionItemText}>Cihazına İndir</Text>
                    <Ionicons name="chevron-forward" size={20} color="#d5a79e" />
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.optionItem} onPress={() => {
        setOptionsOpen(false);
        setPrivacyOpen(true);
      }}>
                    <View style={styles.optionItemIcon}>
                      <Ionicons name="settings-outline" size={22} color={PRIMARY} />
                    </View>
                    <Text style={styles.optionItemText}>Paylaşım Ayarları</Text>
                    <Ionicons name="chevron-forward" size={20} color="#d5a79e" />
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.centerOptionsCloseBtn} onPress={() => setOptionsOpen(false)}>
                    <Text style={styles.centerOptionsCloseText}>Vazgeç</Text>
                  </TouchableOpacity>
                </MenuBottomSheet>

    </RootWrapper>;
}
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff"
  },
  topBar: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#f1e7e3"
  },
  topTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937"
  },
  shareBtn: {
    backgroundColor: PRIMARY,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18
  },
  shareText: {
    color: "#fff",
    fontWeight: "700"
  },
  postContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
  postSendButton: { minWidth: 84, minHeight: 36, paddingHorizontal: 18, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY },
  postSendDisabled: { opacity: 0.4 },
  postSendLabel: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  postComposeWrap: { backgroundColor: "#FFFFFF" },
  postPromptRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  postPromptAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#F6F1ED" },
  postPromptAvatarFallback: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#F6F1ED", alignItems: "center", justifyContent: "center" },
  postPromptAvatarFallbackText: { color: PRIMARY, fontSize: 14, fontWeight: "700" },
  postPromptBody: { flex: 1, minWidth: 0 },
  postPromptName: { color: "#202531", fontSize: 14, fontWeight: "700", marginBottom: 3 },
  postPromptInput: { minHeight: 88, maxHeight: 180, color: "#202531", fontSize: 16, lineHeight: 24, fontWeight: "400", includeFontPadding: false, paddingHorizontal: 0, paddingVertical: 4, margin: 0 },
  postSelectedRow: { marginLeft: 52, marginTop: 12 },
  postSelectedContent: { gap: 10, paddingRight: 2 },
  postSelectedCard: { width: Math.min(280, SCREEN.width - 84), height: 280, borderRadius: 16, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "#E8E8EB", backgroundColor: "#F6F7F8" },
  postSelectedImg: { width: "100%", height: "100%" },
  postMediaRemove: { position: "absolute", top: 8, right: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(15,23,42,0.72)", alignItems: "center", justifyContent: "center" },
  postSelectedBadge: { position: "absolute", top: 10, left: 10, minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 12, backgroundColor: "rgba(15,23,42,0.65)", alignItems: "center", justifyContent: "center" },
  postSelectedBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  postToolbar: { marginTop: 18, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E8E8EB", flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 },
  postTools: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 16 },
  postTool: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 },
  postToolLabel: { color: PRIMARY, fontSize: 12, fontWeight: "600" },
  postTagBadge: { borderRadius: 10, paddingHorizontal: 6, paddingVertical: 3, backgroundColor: "#F6F1ED" },
  postTagBadgeText: { color: PRIMARY, fontSize: 10, fontWeight: "600" },
  postCounter: { marginLeft: "auto", color: "#9A9DA5", fontSize: 11, paddingVertical: 10 },
  postCounterNearLimit: { color: PRIMARY },
  postGalleryWrap: {
    marginTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 24
  },
  postGalleryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14
  },
  postGalleryTitle: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 1.2
  },
  postGalleryFilter: {
    borderWidth: 1,
    borderColor: "#e9d8d2",
    borderRadius: 20,
    height: 40,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  postGalleryFilterText: {
    color: PRIMARY,
    fontWeight: "600",
    fontSize: 14
  },
  postGalleryDenied: {
    color: "#94a3b8",
    fontSize: 13,
    marginBottom: 10
  },
  postGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6
  },
  postGridItem: {
    width: (SCREEN.width - 18 * 2 - 6 * 2) / 3,
    height: (SCREEN.width - 18 * 2 - 6 * 2) / 3,
    borderRadius: 6,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e8e8e8"
  },
  postGridItemSelected: {
    borderColor: PRIMARY,
    borderWidth: 2
  },
  postGridImage: {
    width: "100%",
    height: "100%"
  },
  postGridBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center"
  },
  postGridBadgeText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 22,
    lineHeight: 22
  },
  postGridUnselectedCircle: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#f5f5f5",
    backgroundColor: "rgba(255,255,255,0.24)"
  },
  tagEditorScreen: {
    flex: 1,
    backgroundColor: "#05070B"
  },
  tagEditorSafeArea: {
    flex: 1
  },
  tagEditorHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
    gap: 12
  },
  tagEditorHeaderBtn: {
    ...HEADER_BUTTON_SHAPE,
    backgroundColor: "rgba(255,255,255,0.12)"
  },
  tagEditorHeaderCopy: {
    flex: 1
  },
  tagEditorTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800"
  },
  tagEditorSub: {
    marginTop: 3,
    color: "rgba(255,255,255,0.72)",
    fontSize: 12
  },
  tagEditorDoneButton: {
    paddingHorizontal: 18,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center"
  },
  tagEditorDoneText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700"
  },
  tagEditorSlide: {
    width: SCREEN.width,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12
  },
  tagEditorMediaFrame: {
    width: "100%",
    height: SCREEN.height * 0.68,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#0B1018",
    justifyContent: "center",
    alignItems: "center",
    position: "relative"
  },
  tagEditorMedia: {
    width: "100%",
    height: "100%"
  },
  tagEditorChip: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    maxWidth: "76%",
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(15,23,42,0.72)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    transform: [{
      translateX: -14
    }, {
      translateY: -18
    }]
  },
  tagEditorChipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: PRIMARY
  },
  tagEditorChipText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800"
  },
  tagEditorFooter: {
    paddingTop: 14,
    paddingBottom: 10
  },
  tagEditorDotsRow: {
    paddingHorizontal: 16,
    gap: 10
  },
  tagEditorDotCard: {
    minWidth: 92,
    height: 42,
    borderRadius: 21,
    paddingHorizontal: 14,
    backgroundColor: "rgba(255,255,255,0.08)",
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  tagEditorDotCardActive: {
    backgroundColor: "rgba(228,107,49,0.18)",
    borderWidth: 1,
    borderColor: "rgba(228,107,49,0.34)"
  },
  tagEditorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.38)"
  },
  tagEditorDotActive: {
    backgroundColor: PRIMARY
  },
  tagEditorDotText: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 11,
    fontWeight: "700"
  },
  tagEditorDotTextActive: {
    color: "#FFFFFF"
  },
  tagEditorHint: {
    marginTop: 10,
    color: "rgba(255,255,255,0.56)",
    fontSize: 12,
    textAlign: "center",
    paddingHorizontal: 18
  },
  tagPickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(3,7,18,0.42)",
    justifyContent: "flex-end"
  },
  tagPickerSafeArea: {
    width: "100%"
  },
  tagPickerSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 8,
    maxHeight: SCREEN.height * 0.72
  },
  tagPickerTitle: {
    marginTop: 8,
    color: "#0F172A",
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center"
  },
  tagPickerSub: {
    marginTop: 4,
    marginBottom: 14,
    color: "#64748B",
    fontSize: 13,
    textAlign: "center"
  },
  tagPickerEmpty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 36,
    gap: 8,
    ...EMPTY_LAYOUT
  },
  tagPickerEmptyTitle: {
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "800",
    ...EMPTY_TITLE
  },
  tagPickerEmptySub: {
    color: "#64748B",
    fontSize: 13,
    textAlign: "center",
    ...EMPTY_DESCRIPTION
  },
  tagPickerListContent: {
    paddingTop: 12,
    paddingBottom: 10
  },
  tagPickerUserRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9"
  },
  tagPickerAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#E2E8F0"
  },
  tagPickerAvatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: `${PRIMARY}18`
  },
  tagPickerAvatarText: {
    color: PRIMARY,
    fontSize: 15,
    fontWeight: "800"
  },
  tagPickerUserCopy: {
    flex: 1
  },
  tagPickerUserName: {
    color: "#0F172A",
    fontSize: 14,
    fontWeight: "800"
  },
  tagPickerUserMeta: {
    marginTop: 2,
    color: "#64748B",
    fontSize: 12,
    fontWeight: "600"
  },
  tagPickerListFooter: {
    paddingVertical: 14,
    alignItems: "center"
  },
  tagPickerListFooterText: {
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "700"
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 40
  },
  closeFriendsRow: {
    display: "none"
  },
  closeFriendsCard: {
    flex: 1,
    minHeight: 66,
    borderRadius: 18,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(7,12,18,0.78)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)"
  },
  closeFriendsStar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#2ec46a",
    alignItems: "center",
    justifyContent: "center"
  },
  closeFriendsTitle: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800"
  },
  closeFriendsSub: {
    marginTop: 2,
    color: "rgba(255,255,255,0.84)",
    fontSize: 11
  },
  textTabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 16,
    marginTop: 10
  },
  textTabBtn: {
    minHeight: 42,
    borderRadius: 21,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff6f2",
    borderWidth: 1,
    borderColor: "#f1e1da"
  },
  textTabBtnActive: {
    borderColor: "#efc1ab",
    backgroundColor: "#fff0e7"
  },
  textTabText: {
    color: "#64748b",
    fontWeight: "700",
    fontSize: 14
  },
  textTabTextActive: {
    color: PRIMARY
  },
  textIntroCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#efe3dc",
    backgroundColor: "#fffaf7",
    padding: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12
  },
  textIntroCardBook: {
    backgroundColor: "#fffaf6",
    borderColor: "#ecdccf"
  },
  textIntroIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "#fff0e8",
    alignItems: "center",
    justifyContent: "center"
  },
  textIntroIconBook: {
    backgroundColor: "#fcecdf"
  },
  textIntroBody: {
    flex: 1
  },
  textIntroTitle: {
    color: "#0f172a",
    fontSize: 18,
    fontWeight: "800"
  },
  textIntroSubtitle: {
    marginTop: 4,
    color: "#64748b",
    fontSize: 13,
    lineHeight: 20
  },
  textFormSection: {
    marginTop: 14,
    gap: 12
  },
  textFormSectionBook: {
    marginTop: 4,
    gap: 18
  },
  topBarSpacer: {
    width: 22,
    height: 22
  },
  formCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#efe7e2",
    backgroundColor: "#ffffff",
    paddingHorizontal: 14,
    paddingVertical: 14
  },
  bookFlatFormBlock: {
    borderWidth: 0,
    borderRadius: 0,
    backgroundColor: "transparent",
    paddingHorizontal: 0,
    paddingVertical: 0
  },
  fieldLabel: {
    color: "#b97361",
    fontSize: 11,
    letterSpacing: 0.5,
    fontWeight: "700",
    marginBottom: 8
  },
  bookFieldLabel: {
    color: "#111827",
    fontSize: 12,
    letterSpacing: 0.2,
    fontWeight: "800"
  },
  fieldInput: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    color: "#0f172a",
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "stretch"
  },
  metaRowBook: {
    flexDirection: "column",
    gap: 18
  },
  metaSpacerBook: {
    height: 0,
    width: 0
  },
  privacySelect: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
    paddingHorizontal: 14
  },
  privacyText: {
    color: "#0f172a",
    fontSize: 15,
    fontWeight: "600"
  },
  textareaHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  bookEditorHeader: {
    marginBottom: 8
  },
  textareaCounter: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "700"
  },
  bookEditorToolbar: {
    marginBottom: 14,
    gap: 10
  },
  poemAlignToolbar: {
    marginBottom: 12,
    gap: 8
  },
  poemEditorToolbar: {
    marginBottom: 14,
    gap: 4
  },
  poemChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingVertical: 2
  },
  poemFontChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF"
  },
  poemFontChipActive: {
    borderColor: PRIMARY,
    backgroundColor: `${PRIMARY}12`
  },
  poemFontChipText: {
    fontSize: 15,
    color: "#374151"
  },
  poemFontChipTextActive: {
    color: PRIMARY
  },
  poemThemeChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "transparent"
  },
  poemThemeChipActive: {
    borderColor: PRIMARY
  },
  poemThemeChipText: {
    fontSize: 12,
    fontWeight: "700"
  },
  bookEditorIconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  bookEditorIconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  bookEditorIconButtonActive: {
    backgroundColor: "#111827",
    borderColor: "#111827"
  },
  bookEditorIconButtonText: {
    color: "#111827",
    fontSize: 12,
    fontWeight: "700"
  },
  bookEditorIconButtonTextActive: {
    color: "#FFFFFF"
  },
  bookSearchDropdown: {
    position: "absolute",
    top: 46,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#EEF1F5",
    overflow: "hidden",
    zIndex: 80,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 6
    },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 14
  },
  bookSearchItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6"
  },
  bookSearchThumb: {
    width: 34,
    height: 48,
    borderRadius: 5,
    backgroundColor: "#F1E7E3"
  },
  bookSearchThumbEmpty: {
    width: 34,
    height: 48,
    borderRadius: 5,
    backgroundColor: "#F6EFEC",
    alignItems: "center",
    justifyContent: "center"
  },
  bookSearchTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1F2430"
  },
  bookSearchAuthor: {
    fontSize: 11,
    color: "#8A8F9C",
    marginTop: 1
  },
  bookDetailsCard: {
    backgroundColor: "#FAF6F4",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F0E7E3",
    padding: 14,
    marginBottom: 12
  },
  bookDetailCover: {
    width: 84,
    height: 122,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#F1E7E3",
    borderWidth: 1,
    borderColor: "#E7D9D3",
    alignItems: "center",
    justifyContent: "center"
  },
  bookDetailCoverImg: {
    width: "100%",
    height: "100%"
  },
  bookCoverHintMini: {
    fontSize: 9,
    fontWeight: "700",
    color: "#B6A29B",
    letterSpacing: 0.4
  },
  bookManualToggle: {
    fontSize: 11,
    fontWeight: "700",
    color: PRIMARY
  },
  bookCoverCamBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: `${PRIMARY}12`
  },
  bookCoverCamText: {
    fontSize: 10,
    fontWeight: "800",
    color: PRIMARY
  },
  bookMiniLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: `${PRIMARY}99`,
    letterSpacing: 1.2,
    marginBottom: 4
  },
  bookGenreSelect: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: `${PRIMARY}30`,
    paddingBottom: 5
  },
  bookGenreText: {
    fontSize: 13,
    color: "#1F2430"
  },
  bookGenreMenu: {
    position: "absolute",
    top: 36,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#EEF1F5",
    zIndex: 30,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 4
    },
    shadowOpacity: 0.13,
    shadowRadius: 12,
    elevation: 12
  },
  bookGenreMenuItem: {
    paddingHorizontal: 14,
    paddingVertical: 9
  },
  bookGenreMenuText: {
    fontSize: 12.5,
    color: "#475569"
  },
  bookStatusChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F4F1EF",
    borderWidth: 1.5,
    borderColor: "#E8E0DC"
  },
  bookStatusChipActive: {
    backgroundColor: `${PRIMARY}12`,
    borderColor: `${PRIMARY}40`
  },
  bookStatusChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94a3b8"
  },
  bookNoteToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12
  },
  bookModeChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E8E0DC"
  },
  bookModeChipActive: {
    borderColor: PRIMARY,
    backgroundColor: `${PRIMARY}0E`
  },
  bookModeChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748b"
  },
  bookFlagChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  bookFlagChipActive: {
    backgroundColor: `${PRIMARY}12`,
    borderColor: `${PRIMARY}30`
  },
  bookFlagChipSpoiler: {
    backgroundColor: "#FFF7ED",
    borderColor: "#F59E0B"
  },
  bookFlagChipText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#64748b"
  },
  bookEditorPanelCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    padding: 12
  },
  bookEditorControlGroup: {
    gap: 8
  },
  bookEditorToolbarLabel: {
    color: "#111827",
    fontSize: 12,
    fontWeight: "800"
  },
  bookEditorControlRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  bookEditorIconOnlyRow: {
    flexDirection: "row",
    gap: 8
  },
  bookEditorIconOnlyButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  bookEditorIconOnlyButtonActive: {
    backgroundColor: "#111827",
    borderColor: "#111827"
  },
  bookEditorSizeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  bookEditorSizeButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  bookEditorSizeValue: {
    minWidth: 64,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12
  },
  bookEditorSizeValueText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "800"
  },
  bookEditorToolbarChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF"
  },
  bookEditorToolbarChipActive: {
    backgroundColor: "#111827",
    borderColor: "#111827"
  },
  bookEditorToolbarChipText: {
    color: "#111827",
    fontSize: 12,
    fontWeight: "700"
  },
  bookEditorToolbarChipTextActive: {
    color: "#FFFFFF"
  },
  bookEditorColorRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  bookEditorColorSlider: {
    paddingRight: 8,
    gap: 10
  },
  bookEditorColorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: "transparent"
  },
  bookEditorColorDotActive: {
    borderColor: "#111827"
  },
  bookEditorFontSlider: {
    paddingRight: 10,
    gap: 10
  },
  bookEditorFontCard: {
    width: 92,
    minHeight: 74,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 6
  },
  bookEditorFontCardActive: {
    backgroundColor: "#111827",
    borderColor: "#111827"
  },
  bookEditorFontPreview: {
    color: "#111827",
    fontSize: 24,
    lineHeight: 28
  },
  bookEditorFontPreviewActive: {
    color: "#FFFFFF"
  },
  bookEditorFontLabel: {
    color: "#111827",
    fontSize: 11,
    fontWeight: "700"
  },
  bookEditorFontLabelActive: {
    color: "#FFFFFF"
  },
  textareaInput: {
    minHeight: 180,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: "#0f172a",
    fontSize: 16,
    lineHeight: 24
  },
  bookEditorInput: {
    minHeight: 240,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 18,
    fontSize: 17,
    lineHeight: 28
  },
  textareaHelper: {
    marginTop: 10,
    color: "#64748b",
    fontSize: 12,
    lineHeight: 18
  },
  bookCoverHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  bookCoverHint: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "600"
  },
  bookCoverPickerBtn: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  bookCoverPickerIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(181,82,57,0.1)",
    alignItems: "center",
    justifyContent: "center"
  },
  bookCoverPickerTextWrap: {
    flex: 1
  },
  bookCoverPickerTitle: {
    color: "#1f2937",
    fontSize: 15,
    fontWeight: "700"
  },
  bookCoverPickerSub: {
    marginTop: 3,
    color: "#64748b",
    fontSize: 12
  },
  bookCoverPreviewCard: {
    position: "relative",
    width: 132,
    height: 188,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#edd8d1",
    backgroundColor: "#f7efe9"
  },
  bookCoverPreviewImage: {
    width: "100%",
    height: "100%"
  },
  bookCoverRemoveBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(15,23,42,0.75)",
    alignItems: "center",
    justifyContent: "center"
  },
  bookCoverChangeBtn: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start"
  },
  bookCoverChangeText: {
    color: PRIMARY,
    fontSize: 13,
    fontWeight: "700"
  },
  editorCard: {
    marginTop: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#f0eceb",
    backgroundColor: "#fbfbfc",
    minHeight: 320,
    padding: 14
  },
  textEditorPreviewCard: {
    overflow: "hidden"
  },
  textEditorPreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  textEditorPreviewBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.64)"
  },
  textEditorPreviewBadgeText: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "800"
  },
  textEditorPreviewActionText: {
    color: "#64748B",
    fontSize: 12,
    fontWeight: "700"
  },
  textEditorPreviewStage: {
    flex: 1,
    minHeight: 236,
    paddingTop: 18,
    justifyContent: "center"
  },
  textEditorPreviewBubble: {
    borderRadius: 22
  },
  textEditorPreviewText: {
    color: "#FFFFFF"
  },
  textEditorPreviewPlaceholder: {
    color: "#94A3B8",
    fontSize: 15,
    lineHeight: 24,
    textAlign: "center",
    paddingHorizontal: 12
  },
  voicePickBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
    backgroundColor: "#fff3ee",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10
  },
  voicePickText: {
    color: PRIMARY,
    fontWeight: "600",
    flex: 1
  },
  audioModeWrap: {
    alignItems: "center",
    paddingTop: 24,
    paddingBottom: 20
  },
  audioMicOuter: {
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "#F0EAEA",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    position: "relative",
    overflow: "visible"
  },
  audioPulseRing: {
    position: "absolute",
    width: 176,
    height: 176,
    borderRadius: 88,
    borderWidth: 12,
    borderColor: "rgba(231,121,54,0.20)",
    backgroundColor: "rgba(231,121,54,0.05)"
  },
  audioPulseRingSecondary: {
    position: "absolute",
    width: 204,
    height: 204,
    borderRadius: 102,
    borderWidth: 2,
    borderColor: "rgba(231,121,54,0.24)"
  },
  audioMicInner: {
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: {
      width: 0,
      height: 5
    },
    elevation: 4
  },
  audioTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#1f2937",
    textAlign: "center"
  },
  audioSub: {
    marginTop: 8,
    fontSize: 14,
    color: "#64748b",
    textAlign: "center",
    marginBottom: 22
  },
  audioRecordingTimerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff3ee",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 16
  },
  audioRecordingTimerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#dc2626"
  },
  audioRecordingTimerText: {
    color: "#9a3412",
    fontSize: 13,
    fontWeight: "800"
  },
  audioTitleFieldWrap: {
    width: "100%",
    marginBottom: 12
  },
  audioReadyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#f8f8f8",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14
  },
  audioPreviewPlayBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center"
  },
  audioReadyText: {
    color: "#1f2937",
    fontWeight: "600"
  },
  audioRecordBtn: {
    width: "100%",
    backgroundColor: PRIMARY,
    minHeight: 58,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10,
    marginBottom: 10
  },
  recordDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#fff"
  },
  audioRecordBtnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 18
  },
  audioPickFileBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 10
  },
  audioPickFileText: {
    color: PRIMARY,
    fontWeight: "700"
  },
  canvasInput: {
    minHeight: 260,
    color: "#1f2937",
    fontSize: 17,
    lineHeight: 26
  },
  mediaBlock: {
    marginTop: 16
  },
  mediaTitle: {
    color: "#6b7280",
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 10
  },
  imageRow: {
    marginTop: 0
  },
  imageThumb: {
    width: 84,
    height: 84,
    borderRadius: 12,
    marginRight: 12,
    overflow: "hidden"
  },
  imageThumbImg: {
    width: "100%",
    height: "100%"
  },
  removeBtn: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center"
  },
  addThumb: {
    width: 84,
    height: 84,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#f0e5e0",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f8f1ee"
  },
  captionInput: {
    marginTop: 20,
    fontSize: 14,
    color: "#1f2937",
    minHeight: 80
  },
  tagRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14
  },
  tagPill: {
    backgroundColor: "#f6edea",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14
  },
  tagText: {
    color: PRIMARY,
    fontWeight: "600"
  },
  optionRow: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  optionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  optionIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#f6edea",
    alignItems: "center",
    justifyContent: "center"
  },
  optionText: {
    color: "#1f2937",
    fontWeight: "600"
  },
  optionSub: {
    color: "#9ca3af",
    fontSize: 12,
    marginTop: 2
  },
  musicActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  advanced: {
    marginTop: 30,
    textAlign: "center",
    color: PRIMARY,
    fontWeight: "600"
  },
  bottomPublishWrap: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 8,
    marginBottom: 12,
    borderTopWidth: 1,
    borderTopColor: "#f1e7e3",
    backgroundColor: "#fff"
  },
  bottomPublishBtn: {
    backgroundColor: PRIMARY,
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8
  },
  bottomPublishText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16
  },
  privacyOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.25)",
    justifyContent: "flex-end"
  },
  anonymousPromptLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    elevation: 1000
  },
  anonymousPromptOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.25)",
    justifyContent: "flex-end"
  },
  anonymousPromptSafeArea: {
    width: "100%"
  },
  bottomSheetSafeArea: {
    width: "100%"
  },
  privacyCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingVertical: 8,
    paddingHorizontal: 14
  },
  anonymousPromptCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 18
  },
  anonymousPromptIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#160F2A",
    marginBottom: 12
  },
  anonymousPromptIcon: {
    width: 30,
    height: 30
  },
  anonymousPromptTitle: {
    color: "#111827",
    textAlign: "center",
    fontSize: 18,
    fontFamily: "Roboto-Bold",
    marginBottom: 8
  },
  anonymousPromptText: {
    color: "#6B7280",
    textAlign: "center",
    fontSize: 14,
    lineHeight: 21,
    fontFamily: "Roboto-Regular"
  },
  anonymousPromptActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16
  },
  anonymousPromptSecondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9FAFB"
  },
  anonymousPromptSecondaryText: {
    color: "#374151",
    fontSize: 15,
    fontFamily: "Roboto-Bold"
  },
  anonymousPromptPrimaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY
  },
  anonymousPromptPrimaryText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontFamily: "Roboto-Bold"
  },
  privacyOption: {
    paddingVertical: 13,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#f5f5f5"
  },
  privacyOptionText: {
    color: "#0f172a",
    fontSize: 15,
    fontWeight: "600"
  },
  optionsOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)"
  },
  centerOptionsOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,
    padding: 0,
    paddingBottom: 0
  },
  centerOptionsCard: {
    width: "100%",
    maxWidth: 560,
    borderRadius: 0,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
    shadowColor: "#000",
    shadowOpacity: 0,
    shadowRadius: 22,
    shadowOffset: {
      width: 0,
      height: 12
    },
    elevation: 0,
    maxHeight: "88%",
    alignSelf: "center",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginBottom: 0
  },
  centerOptionsTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 10
  },
  optionsSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20
  },
  optionsHandle: {
    width: 86,
    height: 8,
    borderRadius: 8,
    backgroundColor: "#e8d7d2",
    alignSelf: "center",
    marginBottom: 14
  },

  optionItem: {
    minHeight: 48,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#F0F1F4"
  },
  optionItemIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "#f8f8f8",
    alignItems: "center",
    justifyContent: "center"
  },
  optionItemText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
    flex: 1
  },
  cancelBtn: {
    marginTop: 8,
    height: 70,
    borderRadius: 16,
    backgroundColor: "#DFE6EF",
    alignItems: "center",
    justifyContent: "center"
  },
  cancelBtnText: {
    color: "#1f3553",
    fontSize: 20,
    fontWeight: "500"
  },
  centerOptionsCloseBtn: {
    minHeight: 48,
    justifyContent: "center",
    marginTop: 6
  },
  centerOptionsCloseText: {
    color: "#334155",
    fontSize: 15,
    fontWeight: "700"
  },
  textEditorScreen: {
    flex: 1,
    backgroundColor: "#151515"
  },
  textEditorBgImg: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%"
  },
  textEditorBgOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.46)"
  },
  textEditorLayer: {
    flex: 1,
    zIndex: 2
  },
  textEditorTopRow: {
    paddingHorizontal: 14,
    paddingTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  textEditorIconBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(41,31,25,0.72)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center"
  },
  textEditorDoneTextBtn: {
    minHeight: 52,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center"
  },
  textEditorDoneInlineText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "800"
  },
  textEditorInputWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
    paddingBottom: 188
  },
  textEditorInput: {
    width: "100%",
    color: "#fff",
    fontSize: 56,
    fontWeight: "700",
    textAlign: "center",
    minHeight: 120
  },
  textEditorInputFilled: {
    alignSelf: "center",
    maxWidth: "94%",
    backgroundColor: "rgba(255,255,255,0.92)",
    color: "#111111",
    borderRadius: 24,
    overflow: "hidden",
    paddingHorizontal: 18,
    paddingVertical: 10
  },
  textEditorInputOutline: {
    alignSelf: "center",
    maxWidth: "94%",
    backgroundColor: "rgba(0,0,0,0.16)",
    borderRadius: 24,
    overflow: "hidden",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)"
  },
  textEditorBottomDock: {
    position: "absolute",
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    gap: 12
  },
  colorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1
  },
  colorDotActive: {
    borderWidth: 3,
    borderColor: "#ffffff"
  }
});
