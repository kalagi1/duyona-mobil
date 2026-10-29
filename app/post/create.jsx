import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  useAudioRecorder,
  requestRecordingPermissionsAsync,
  getRecordingPermissionsAsync,
  setAudioModeAsync,
  createAudioPlayer,
  IOSOutputFormat,
  AudioQuality,
} from "expo-audio";
import { onPlaybackStatus } from "../src/lib/audioCompat";
import { KITAP_TURLERI, mapGenre, searchBooks } from "../src/lib/bookNote";
import { onCapturedBookCover } from "../src/lib/bookCoverBridge";
import * as FileSystem from "expo-file-system/legacy";
import { router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library/legacy";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Image,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import ViewShot from "react-native-view-shot";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import StoryCanvasEditor from "../../Story/StoryCanvasEditor";
import StoryDrawLayer from "../../Story/StoryDrawLayer";
import MediaZoomView from "../../Story/MediaZoomView";
import TextSticker from "../../Story/TextSticker";
import LocationSticker from "../../Story/LocationSticker";
import StoryTextEditorModal from "../../Story/TextEditorModal";
import { DEFAULT_STORY_TEXT_PRESET, STORY_TEXT_PRESETS } from "../../Story/storyTextFonts";
import apiClient from "../src/lib/apiClient";
import { fileToBase64DataUri, postWithMediaFallback } from "../src/lib/mediaUpload";
import { getAvatarInitials } from "../src/lib/avatar";
import { queryClient } from "../src/lib/queryClient";
import {
  appendTextPostLayoutMeta,
  buildTextPostLayoutAppearance,
  DEFAULT_TEXT_POST_LAYOUT,
} from "../src/lib/textPostLayout";
import { fetchCloseFriends } from "../src/services/closeFriends";
import { queryKeys } from "../src/services/queryOptions";
import { deleteStoryDraft, getStoryDraftById, saveStoryDraft } from "../src/services/storyDrafts";

const PRIMARY = "#A34A38";
const SCREEN = Dimensions.get("window");
const STORY_META_MARKER = "__DUYONA_STORY_META__=";
const STORY_CAPTION_MAX_LENGTH = 4000;
const POST_CAPTION_MAX_LENGTH = 500;
const STORY_TEXT_BASE_LEFT = 24;
const STORY_TEXT_BASE_TOP = 170;
const STORY_MAX_GRID_ITEMS = 4;
const STORY_DRAW_COLORS = ["#FFFFFF", "#0F172A", "#A34A38", "#F97316", "#22C55E", "#3B82F6", "#A855F7", "#EC4899", "#FACC15"];
const STORY_DRAW_WIDTHS = [4, 7, 11];
const STORY_DELETE_ZONE_WIDTH = 132;
const STORY_DELETE_ZONE_HEIGHT = 54;
const STORY_DELETE_ZONE_BOTTOM_GAP = 10;
const BOOK_EDITOR_COLORS = [
  "#111827", "#1F2937", "#334155", "#475569", "#64748B", "#94A3B8",
  "#A34A38", "#F97316", "#F59E0B", "#FACC15", "#DC2626", "#BE123C",
  "#EC4899", "#DB2777", "#7C3AED", "#8B5CF6", "#4F46E5", "#2563EB",
  "#0EA5E9", "#14B8A6", "#059669", "#16A34A", "#65A30D", "#A16207",
];
const BOOK_EDITOR_FONT_PRESET_LABELS = {
  marker: "Signature",
  neo: "Editor",
  serif: "Poster",
  condensed: "Bubble",
  didot: "Deco",
  type: "Type",
};

// Siir icin ozel: zarif fontlar + kağıt/tema paletleri
const POEM_FONT_PRESETS = [
  { key: "tanpearl", label: "Zarif", style: { fontFamily: "TanPearl", letterSpacing: 0.2 } },
  { key: "serif", label: "İnce Serif", style: { fontFamily: "StorySerif", fontStyle: "italic", letterSpacing: 0.1 } },
  { key: "didot", label: "Modern", style: { fontFamily: "StoryDidot", letterSpacing: 0.4 } },
  { key: "marker", label: "El Yazısı", style: { fontFamily: "StoryMarker", letterSpacing: 0.15 } },
  { key: "classic", label: "Klasik", style: { fontFamily: "Roboto", letterSpacing: 0.1 } },
];

const POEM_THEMES = [
  { key: "paper", label: "Kağıt", bg: "#F6EEDF", text: "#3B2F22" },
  { key: "night", label: "Gece", bg: "#1B2432", text: "#F1E9DA" },
  { key: "rose", label: "Gül", bg: "#F5E1E4", text: "#5B2733" },
  { key: "sea", label: "Deniz", bg: "#E2ECEC", text: "#1F3A3D" },
  { key: "plain", label: "Sade", bg: "#FFFFFF", text: "#1C1C1C" },
];

// Kitap notu icin: klasik / akademik his veren paletler
const BOOK_THEMES = [
  { key: "parchment", label: "Parşömen", bg: "#F3E9D2", text: "#3A2E1C" },
  { key: "academia", label: "Akademi", bg: "#26211C", text: "#EFE6D6" },
  { key: "sage", label: "Adaçayı", bg: "#E4EADD", text: "#2C3626" },
  { key: "dusty", label: "Puslu Mavi", bg: "#DFE6EC", text: "#22303D" },
  { key: "plain", label: "Sade", bg: "#FFFFFF", text: "#1C1C1C" },
];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const TEXT_ONLY_CATEGORY_UI = {
  thought: {
    screenTitle: "Düşünce Oluştur",
    title: "Düşünceni paylaş",
    subtitle: "Kısa, net ve içten bir metin bırak.",
    placeholder: "Bugün aklından geçen ne var?",
    helper: "İstersen tek cümle, istersen kısa bir paragraf yaz.",
    label: "Metin",
    icon: "bulb-outline",
  },
  poem: {
    screenTitle: "Şiir Oluştur",
    title: "Şiirini düzenle",
    subtitle: "Başlık, kaynak ve şiir akışını tek ekranda hazırla.",
    placeholder: "Şiirini buraya yaz...",
    helper: "Satır kırılımları korunur; şiir düzenin paylaşımda da aynı görünür.",
    label: "Şiir metni",
    icon: "rose-outline",
  },
  book: {
    screenTitle: "Kitap Notu Oluştur",
    title: "Kitap notunu hazırla",
    subtitle: "Alıntını, kitap bilgisini ve yorumunu düzenli bir not kartında topla.",
    placeholder: "Altını çizdiğin cümleyi ve ona dair düşünceni buraya yaz...",
    helper: "İstersen alıntıyı, altına da kendi yorumunu ekleyebilirsin.",
    label: "Not metni",
    icon: "book-outline",
  },
  audio: {
    screenTitle: "Ses Kaydı Oluştur",
    title: "Sesini paylaş",
    subtitle: "Kısa bir ses kaydı al ya da cihazından bir kayıt seç.",
    placeholder: "",
    helper: "",
    label: "",
    icon: "mic-outline",
  },
};

const toMediaUrl = (raw) => {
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
  "images[]": "Görsel",
};

const translatePostApiMessage = (message) => {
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
    const messages = Object.values(fieldErrors)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .map((value) => translatePostApiMessage(value))
      .filter(Boolean);

    if (messages.length) {
      return messages[0];
    }
  }

  return (
    translatePostApiMessage(responseData?.message) ||
    translatePostApiMessage(error?.message) ||
    fallbackMessage
  );
};

const getStoryGridTemplates = (count) => {
  if (count <= 1) return [];
  if (count === 2) {
    return [
      {
        id: "split-vertical",
        label: "Dikey",
        cells: [
          { x: 0, y: 0, w: 0.5, h: 1 },
          { x: 0.5, y: 0, w: 0.5, h: 1 },
        ],
      },
      {
        id: "split-horizontal",
        label: "Yatay",
        cells: [
          { x: 0, y: 0, w: 1, h: 0.5 },
          { x: 0, y: 0.5, w: 1, h: 0.5 },
        ],
      },
    ];
  }
  if (count === 3) {
    return [
      {
        id: "hero-left",
        label: "Hero",
        cells: [
          { x: 0, y: 0, w: 0.62, h: 1 },
          { x: 0.62, y: 0, w: 0.38, h: 0.5 },
          { x: 0.62, y: 0.5, w: 0.38, h: 0.5 },
        ],
      },
      {
        id: "top-strip",
        label: "Şerit",
        cells: [
          { x: 0, y: 0, w: 1, h: 0.56 },
          { x: 0, y: 0.56, w: 0.5, h: 0.44 },
          { x: 0.5, y: 0.56, w: 0.5, h: 0.44 },
        ],
      },
    ];
  }
  return [
    {
      id: "quad",
      label: "Dörtlü",
      cells: [
        { x: 0, y: 0, w: 0.5, h: 0.5 },
        { x: 0.5, y: 0, w: 0.5, h: 0.5 },
        { x: 0, y: 0.5, w: 0.5, h: 0.5 },
        { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
      ],
    },
    {
      id: "magazine",
      label: "Dergi",
      cells: [
        { x: 0, y: 0, w: 0.58, h: 0.58 },
        { x: 0.58, y: 0, w: 0.42, h: 0.32 },
        { x: 0.58, y: 0.32, w: 0.42, h: 0.68 },
        { x: 0, y: 0.58, w: 0.58, h: 0.42 },
      ],
    },
  ];
};

const buildOptimisticStoryGroup = (existingGroup, currentUser, createdStory) => {
  const safeStory = createdStory && typeof createdStory === "object" ? createdStory : null;
  const nextItem = {
    ...safeStory,
    id: safeStory?.id || `local-story-${Date.now()}`,
    media_type: safeStory?.media_type || safeStory?.type || "image",
    media_path:
      safeStory?.media_path ||
      safeStory?.path ||
      safeStory?.media_url ||
      safeStory?.url ||
      null,
    caption: String(safeStory?.caption || ""),
    created_at: safeStory?.created_at || new Date().toISOString(),
    seen: false,
    likes_count: Number(safeStory?.likes_count || 0),
    comments_count: Number(safeStory?.comments_count || 0),
  };

  const previousItems = Array.isArray(existingGroup?.items) ? existingGroup.items : [];
  const filteredPreviousItems = previousItems.filter((item) => String(item?.id) !== String(nextItem.id));

  return {
    ...(existingGroup || {}),
    user: existingGroup?.user || {
      id: currentUser?.id,
      username: currentUser?.username || "",
      name: currentUser?.full_name || currentUser?.name || currentUser?.username || "Kullanıcı",
      full_name: currentUser?.full_name || currentUser?.name || "",
      profile_image: currentUser?.profile_image || currentUser?.avatar_url || currentUser?.profile_photo || null,
      avatar_url: currentUser?.avatar_url || currentUser?.profile_image || currentUser?.profile_photo || null,
      profile_photo: currentUser?.profile_photo || currentUser?.profile_image || currentUser?.avatar_url || null,
    },
    items: [nextItem, ...filteredPreviousItems],
    seen_all: false,
  };
};

export default function PostCreateScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const shareType = String(params?.share_type || "post");
  const isStoryMode = shareType === "story";
  const isTextOnlyMode = !isStoryMode && String(params?.text_only || "0") === "1";
  const isLockedTextCategory = isTextOnlyMode && String(params?.locked_category || "0") === "1";
  const requestedTextCategory = String(params?.text_category || "thought").trim().toLowerCase();
  const normalizedRequestedTextCategory =
    requestedTextCategory === "poem" ||
    requestedTextCategory === "book" ||
    requestedTextCategory === "audio" ||
    requestedTextCategory === "thought"
      ? requestedTextCategory
      : "thought";
  const cameraUri = params?.camera_uri ? String(params.camera_uri) : null;
  const draftId = params?.draft_id ? String(params.draft_id) : null;
  const requestedStoryGridTemplate = params?.story_grid_template
    ? String(params.story_grid_template)
    : null;
  const agendaIdParam = params?.agenda_id ? String(params.agenda_id) : "";
  const agendaTitleParam = params?.agenda_title ? String(params.agenda_title) : "";

  const ids = useMemo(() => {
    try {
      return JSON.parse(String(params?.ids || "[]"));
    } catch {
      return [];
    }
  }, [params?.ids]);

  const selectedAssetsParam = useMemo(() => {
    try {
      const parsed = JSON.parse(String(params?.selected_assets || "[]"));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [params?.selected_assets]);

  const [assets, setAssets] = useState([]);
  const [caption, setCaption] = useState("");
  const [currentUser, setCurrentUser] = useState(null);
  const [anonymousPromptVisible, setAnonymousPromptVisible] = useState(false);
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
  const [bookEditorColor, setBookEditorColor] = useState("#111827");
  const [bookEditorFont, setBookEditorFont] = useState(DEFAULT_STORY_TEXT_PRESET?.key || "neo");
  const [bookThemeKey, setBookThemeKey] = useState(BOOK_THEMES[0].key);
  const [poemFontKey, setPoemFontKey] = useState(POEM_FONT_PRESETS[0].key);
  const [poemThemeKey, setPoemThemeKey] = useState(POEM_THEMES[0].key);
  const [poemAlign, setPoemAlign] = useState("center");

  const [textCategory, setTextCategory] = useState(normalizedRequestedTextCategory);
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
      bitRate: 128000,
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
      linearPCMIsFloat: false,
    },
    web: {
      mimeType: "audio/webm",
      bitsPerSecond: 128000,
    },
  });
  const meterIntervalRef = useRef(null);
  const [recordingActive, setRecordingActive] = useState(false);
  const [recordingDurationMillis, setRecordingDurationMillis] = useState(0);
  const [audioPreviewSound, setAudioPreviewSound] = useState(null);
  const [audioPreviewPlaying, setAudioPreviewPlaying] = useState(false);
  const [waveLevels, setWaveLevels] = useState([18, 26, 34, 24, 32, 22, 28, 36, 20]);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [galleryAssets, setGalleryAssets] = useState([]);
  const [galleryDenied, setGalleryDenied] = useState(false);
  const waveTickRef = useRef(0);
  const [storyTextEditorOpen, setStoryTextEditorOpen] = useState(false);
  const [storyAudience, setStoryAudience] = useState("public");
  const [closeFriendsCount, setCloseFriendsCount] = useState(0);
  const [storyTexts, setStoryTexts] = useState([]);
  const [storyDrawMode, setStoryDrawMode] = useState(false);
  const [storyDrawPaths, setStoryDrawPaths] = useState([]);
  const [storyDrawColor, setStoryDrawColor] = useState(STORY_DRAW_COLORS[0]);
  const [storyDrawWidth, setStoryDrawWidth] = useState(STORY_DRAW_WIDTHS[1]);
  const [storyMediaTransform, setStoryMediaTransform] = useState({
    scale: 1,
    translateX: 0,
    translateY: 0,
    rotation: 0,
  });
  const [storyGridOpen, setStoryGridOpen] = useState(false);
  const [storyGridTemplateId, setStoryGridTemplateId] = useState(requestedStoryGridTemplate);
  const [storyLocationOpen, setStoryLocationOpen] = useState(false);
  const [storyLocationDraft, setStoryLocationDraft] = useState("");
  const [storyLocationSticker, setStoryLocationSticker] = useState(null);
  const [activeStoryTextId, setActiveStoryTextId] = useState(null);
  const [storyDeleteVisible, setStoryDeleteVisible] = useState(false);
  const [storyDeleteActive, setStoryDeleteActive] = useState(false);
  const [draggingStoryTextId, setDraggingStoryTextId] = useState(null);
  const [storyTextSizes, setStoryTextSizes] = useState({});
  const audioPulse = useRef(new Animated.Value(0)).current;
  const loadedDraftIdRef = useRef(null);
  const storyTextsRef = useRef([]);
  const storyDeleteHoverRef = useRef({ id: null, active: false });
  const pendingStoryTextPositionRef = useRef(null);
  const storyComposerLayoutRef = useRef({ width: SCREEN.width, height: SCREEN.height });
  const storyCanvasLayoutRef = useRef({ width: SCREEN.width, height: SCREEN.height * 0.72 });
  const recordingActiveRef = useRef(false);
  const storyCanvasShotRef = useRef(null);
  const tagEditorScrollRef = useRef(null);
  const fileCacheDirectory =
    Reflect.get(FileSystem, "cacheDirectory") || Reflect.get(FileSystem, "documentDirectory") || null;

  const buildCompactStoryMetadata = (overlayTexts, audience) => {
    const compact = {
      a: audience === "close_friends" ? "c" : "p",
      o: overlayTexts.map((item) => ({
        t: String(item?.text || "").trim(),
        c: item?.color || "#FFFFFF",
        f: item?.fontPreset || "classic",
        a: item?.align || "center",
        m: item?.styleMode || "plain",
        z: item?.sizeMode || "lg",
        s: Number(Number(item?.scale || 1).toFixed(2)),
        x: Number(Number(item?.x || 0).toFixed(3)),
        y: Number(Number(item?.y || 0).toFixed(3)),
      })),
    };
    return `${STORY_META_MARKER}${encodeURIComponent(JSON.stringify(compact))}`;
  };

  useEffect(() => {
    storyTextsRef.current = storyTexts;
  }, [storyTexts]);

  const storyTextPresetMap = useMemo(
    () =>
      STORY_TEXT_PRESETS.reduce(
        (acc, item) => {
          acc[item.key] = item.style || {};
          return acc;
        },
        {
          classic: { fontWeight: "700" },
          typewriter: { fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", letterSpacing: 0.4 },
          strong: { fontWeight: "900", fontStyle: "italic" },
          meme: { fontWeight: "900", letterSpacing: 0.8 },
          elegant: { fontStyle: "italic", fontWeight: "500" },
        }
      ),
    []
  );
  const storyFonts = storyTextPresetMap;
  const getStoryTextAppearance = useCallback(
    (item = {}) => {
      const align = item?.align || "center";
      const styleMode =
        item?.mode === "bg" ? "filled" : item?.mode === "outline" ? "outline" : item?.styleMode || "plain";
      const sizeMode = item?.sizeMode || "lg";
      const textColor = item?.color || "#FFFFFF";
      const sizeScale = item?.fontSize ? Number(item.fontSize) / 36 : sizeMode === "sm" ? 0.82 : sizeMode === "lg" ? 1.18 : 1;
      const bubbleStyle =
        styleMode === "filled"
          ? {
              backgroundColor: item?.bgColor || "rgba(255,255,255,0.92)",
              borderWidth: 0,
              paddingHorizontal: 16,
              paddingVertical: 8,
            }
          : styleMode === "outline"
            ? {
                backgroundColor: "rgba(0,0,0,0.18)",
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.30)",
                paddingHorizontal: 16,
                paddingVertical: 8,
              }
            : {
                backgroundColor: "transparent",
                borderWidth: 0,
                paddingHorizontal: 4,
                paddingVertical: 2,
              };
      const resolvedTextColor = styleMode === "filled" ? "#111111" : textColor;
      return {
        bubbleStyle,
        textStyle: {
          color: item?.mode === "bg" ? "#111111" : resolvedTextColor,
          textAlign: align,
          fontSize: Math.max(18, 36 * sizeScale),
          lineHeight: Math.max(24, 42 * sizeScale),
          fontFamily: item?.fontFamily || undefined,
          fontWeight: item?.fontWeight || undefined,
          fontStyle: item?.fontStyle || undefined,
          letterSpacing: item?.letterSpacing ?? undefined,
          ...(styleMode === "outline"
            ? {
                textShadowColor: "rgba(0,0,0,0.55)",
                textShadowOffset: { width: 0, height: 1 },
                textShadowRadius: 2,
              }
            : {}),
        },
      };
    },
    []
  );
  const storyMediaItems = useMemo(
    () => (Array.isArray(assets) ? assets.filter((item) => item?.uri).slice(0, STORY_MAX_GRID_ITEMS) : []),
    [assets]
  );
  const storyGridTemplates = useMemo(
    () => getStoryGridTemplates(storyMediaItems.length),
    [storyMediaItems.length]
  );
  const activeStoryGridTemplate = useMemo(() => {
    if (!storyGridTemplates.length) return null;
    return storyGridTemplates.find((item) => item.id === storyGridTemplateId) || storyGridTemplates[0];
  }, [storyGridTemplateId, storyGridTemplates]);
  const storyHasGrid = storyMediaItems.length > 1 && Boolean(activeStoryGridTemplate);
  const firstStoryMediaUri = storyMediaItems[0]?.uri || null;

  const openNewStoryTextEditor = () => {
    if (storyDrawMode) return;
    pendingStoryTextPositionRef.current = null;
    setActiveStoryTextId(null);
    setStoryTextEditorOpen(true);
  };

  const openStoryTextEditor = (item) => {
    if (storyDrawMode) return;
    if (!item) return;
    setActiveStoryTextId(item.id);
    setStoryTextEditorOpen(true);
  };

  const getStoryDeleteZoneBounds = useCallback(() => {
    const layout = storyCanvasLayoutRef.current || { width: SCREEN.width, height: SCREEN.height * 0.72 };
    const left = (layout.width - STORY_DELETE_ZONE_WIDTH) / 2;
    const top = Math.max(0, layout.height - STORY_DELETE_ZONE_HEIGHT - 18);
    return {
      left,
      right: left + STORY_DELETE_ZONE_WIDTH,
      top,
      bottom: top + STORY_DELETE_ZONE_HEIGHT,
      hardDeleteLine: layout.height - 20,
    };
  }, []);

  const isStoryTextOverDeleteZone = useCallback(
    (id, pos) => {
      const zone = getStoryDeleteZoneBounds();
      const size = storyTextSizes[id] || { width: 160, height: 64 };
      const textLeft = Number(pos?.x || 0);
      const textTop = Number(pos?.y || 0);
      const textRight = textLeft + size.width;
      const textBottom = textTop + size.height;
      const overlapMargin = 34;
      const overlapX =
        Math.min(textRight, zone.right + overlapMargin) - Math.max(textLeft, zone.left - overlapMargin);
      const overlapY =
        Math.min(textBottom, zone.bottom + overlapMargin) - Math.max(textTop, zone.top - overlapMargin);
      const hasRectOverlap = overlapX > 12 && overlapY > 12;
      const centerX = textLeft + size.width / 2;
      const centerY = textTop + size.height / 2;
      const isCenterInside =
        centerX >= zone.left - overlapMargin &&
        centerX <= zone.right + overlapMargin &&
        centerY >= zone.top - overlapMargin &&
        centerY <= zone.bottom + overlapMargin;
      const isBottomDraggedIntoDeleteArea =
        centerX >= zone.left - overlapMargin &&
        centerX <= zone.right + overlapMargin &&
        textBottom >= zone.top - 8;
      return (
        hasRectOverlap || isCenterInside || isBottomDraggedIntoDeleteArea
      );
    },
    [getStoryDeleteZoneBounds, storyTextSizes]
  );

  const commitStoryLocation = useCallback(() => {
    const clean = String(storyLocationDraft || "").trim();
    if (!clean) {
      setStoryLocationSticker(null);
      setStoryLocationOpen(false);
      return;
    }
    const next = storyLocationSticker
      ? {
          ...storyLocationSticker,
          text: clean,
        }
      : {
          id: `story-location-${Date.now()}`,
          text: clean,
          x: 0,
          y: 0,
          scale: 1,
        };
    setStoryLocationSticker(next);
    setStoryLocationOpen(false);
  }, [storyLocationDraft, storyLocationSticker]);

  const privacyOptions = [
    { key: "public", label: "Herkese Açık" },
    { key: "followers", label: "Takipçilerim" },
    { key: "private", label: "Özel (Sadece ben)" },
  ];
  const privacyLabel = privacyOptions.find((x) => x.key === privacy)?.label || "Herkese Açık";
  const bookEditorTextareaStyle = useMemo(() => {
    const isItalic = bookEditorStyle === "italic";
    const isBold = bookEditorStyle === "bold";
    const storyPresetStyle =
      STORY_TEXT_PRESETS.find((item) => item.key === bookEditorFont)?.style || {};
    const fontFamily = storyPresetStyle.fontFamily || undefined;
    const bookTheme =
      BOOK_THEMES.find((item) => item.key === bookThemeKey) || BOOK_THEMES[0];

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
      fontStyle: isItalic ? "italic" : (storyPresetStyle.fontStyle || "normal"),
      fontWeight: isBold ? "800" : (storyPresetStyle.fontWeight || "400"),
      letterSpacing: isBold ? 0.2 : (storyPresetStyle.letterSpacing ?? 0),
    };
  }, [bookEditorAlign, bookEditorFont, bookEditorFontSize, bookEditorStyle, bookThemeKey]);

  const poemFontStyle = useMemo(
    () => POEM_FONT_PRESETS.find((item) => item.key === poemFontKey)?.style || {},
    [poemFontKey]
  );
  const poemTheme = useMemo(
    () => POEM_THEMES.find((item) => item.key === poemThemeKey) || POEM_THEMES[0],
    [poemThemeKey]
  );

  const poemTextareaStyle = useMemo(
    () => ({
      textAlign: poemAlign,
      fontFamily: poemFontStyle.fontFamily || undefined,
      fontStyle: poemFontStyle.fontStyle || "normal",
      letterSpacing: poemFontStyle.letterSpacing ?? 0.2,
      fontSize: 21,
      lineHeight: 32,
      color: poemTheme.text,
      backgroundColor: poemTheme.bg,
      borderRadius: 18,
      borderWidth: 0,
      paddingHorizontal: 18,
      paddingVertical: 18,
      minHeight: 200,
    }),
    [poemAlign, poemFontStyle, poemTheme]
  );
  const bookTextPostLayout = useMemo(() => {
    const storyPresetStyle =
      STORY_TEXT_PRESETS.find((item) => item.key === bookEditorFont)?.style || {};
    const bookTheme =
      BOOK_THEMES.find((item) => item.key === bookThemeKey) || BOOK_THEMES[0];

    return {
      ...DEFAULT_TEXT_POST_LAYOUT,
      color: bookTheme.text,
      canvasBgColor: bookTheme.bg,
      bgColor: bookTheme.bg,
      mode: "plain",
      align: bookEditorAlign,
      fontSize: bookEditorFontSize,
      preset: bookEditorFont,
      fontFamily: storyPresetStyle.fontFamily || undefined,
      fontWeight:
        bookEditorStyle === "bold"
          ? "800"
          : storyPresetStyle.fontWeight || "400",
      fontStyle: bookEditorStyle === "italic" ? "italic" : storyPresetStyle.fontStyle || "normal",
      letterSpacing: bookEditorStyle === "bold" ? 0.2 : storyPresetStyle.letterSpacing ?? 0,
      book: {
        cover: bookCoverUrl || bookCoverImage?.uri || "",
        author: source.trim(),
        genre: bookGenre,
        rating: bookRating,
        status: bookStatus,
        noteMode: bookNoteMode,
        isQuote: bookIsQuote,
        isSpoiler: bookIsSpoiler,
      },
    };
  }, [
    bookEditorAlign,
    bookEditorFont,
    bookEditorFontSize,
    bookEditorStyle,
    bookThemeKey,
    bookCoverUrl,
    bookCoverImage?.uri,
    source,
    bookGenre,
    bookRating,
    bookStatus,
    bookNoteMode,
    bookIsQuote,
    bookIsSpoiler,
  ]);

  useEffect(() => {
    const off = onCapturedBookCover((asset) => {
      if (asset?.uri) {
        setBookCoverImage(asset);
        setBookCoverUrl("");
      }
    });
    return off;
  }, []);

  const runBookSearch = useCallback(
    (query) => {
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
    },
    [bookManualMode],
  );

  const pickBookResult = useCallback(async (book) => {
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

  const poemTextPostLayout = useMemo(
    () => ({
      ...DEFAULT_TEXT_POST_LAYOUT,
      color: poemTheme.text,
      canvasBgColor: poemTheme.bg,
      bgColor: poemTheme.bg,
      mode: "plain",
      align: poemAlign,
      fontSize: 21,
      preset: `poem-${poemFontKey}`,
      fontFamily: poemFontStyle.fontFamily || undefined,
      fontWeight: "400",
      fontStyle: poemFontStyle.fontStyle || "normal",
      letterSpacing: poemFontStyle.letterSpacing ?? 0.2,
    }),
    [poemAlign, poemFontKey, poemFontStyle, poemTheme]
  );

  const bookEditorFontPresets = useMemo(
    () =>
      STORY_TEXT_PRESETS.map((item) => ({
        key: item.key,
        label: BOOK_EDITOR_FONT_PRESET_LABELS[item.key] || item.label,
        style: item.style || {},
      })),
    []
  );
  const activeTextCategoryUi = TEXT_ONLY_CATEGORY_UI[textCategory] || TEXT_ONLY_CATEGORY_UI.thought;
  const isAudioNoteMode = isTextOnlyMode && textCategory === "audio";
  const usesEditorialTextLayout =
    isTextOnlyMode && (textCategory === "poem" || textCategory === "book");
  const shouldShowTitleField =
    isTextOnlyMode && (textCategory === "poem" || textCategory === "book");
  const shouldShowSourceField =
    isTextOnlyMode && (textCategory === "poem" || textCategory === "book");

  const buildTextOnlyCaption = () => {
    const typeLabel = {
      thought: "Düşünce",
      poem: "Şiir",
      book: "Kitap Notu",
      audio: "Ses Kaydı",
    }[textCategory];

    const parts = [];
    if (textCategory !== "book") {
      parts.push(`[${typeLabel}]`);
    }
    if ((textCategory === "poem" || textCategory === "book") && title.trim()) {
      parts.push(title.trim());
    }
    if (source.trim() && (textCategory === "poem" || textCategory === "book")) {
      parts.push(`Kaynak: ${source.trim()}`);
    }
    if (caption.trim()) parts.push(caption.trim());
    if (isAudioNoteMode && !caption.trim() && selectedMusic?.uri) {
      parts.push("Ses kaydı paylaşıldı.");
    }

    const visibleText = parts.join("\n\n").trim();
    if (!visibleText || isAudioNoteMode) return visibleText;
    return appendTextPostLayoutMeta(
      visibleText,
      textCategory === "book"
        ? bookTextPostLayout
        : textCategory === "poem"
          ? poemTextPostLayout
          : textPostLayout
    );
  };

  const textPostPreviewAppearance = useMemo(
    () =>
      buildTextPostLayoutAppearance(
        textCategory === "poem" ? poemTextPostLayout : textPostLayout
      ),
    [poemTextPostLayout, textCategory, textPostLayout]
  );
  const trimmedTitle = title.trim();
  const trimmedSource = source.trim();
  const trimmedCaption = caption.trim();
  const textOnlyFieldsValid = useMemo(() => {
    if (!isTextOnlyMode) return true;
    if (textCategory === "audio") {
      return Boolean(selectedMusic?.uri);
    }
    if (textCategory === "poem" || textCategory === "book") {
      return trimmedTitle.length > 0 && trimmedSource.length > 0 && trimmedCaption.length > 0;
    }
    return trimmedCaption.length > 0;
  }, [isTextOnlyMode, selectedMusic?.uri, textCategory, trimmedCaption, trimmedSource, trimmedTitle]);

  const canSubmit = isStoryMode
    ? assets.length > 0
    : isTextOnlyMode
      ? textOnlyFieldsValid
      : caption.trim().length > 0 || assets.length > 0 || Boolean(selectedMusic?.uri);
  const hasAnonymousPostAccess =
    !isStoryMode &&
    Boolean(currentUser?.is_premium) &&
    (!currentUser?.premium_until || new Date(currentUser.premium_until).getTime() > Date.now());
  const storyHasMedia = isStoryMode && Boolean(assets[0]?.uri);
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
    return mutualUsers.filter((item) => {
      const name = String(item?.name || item?.full_name || "").toLowerCase();
      const username = String(item?.username || "").toLowerCase();
      return name.includes(term) || username.includes(term);
    });
  }, [mutualUsers, mutualUsersQuery]);

  const mutualUsersVisible = useMemo(
    () => mutualUsersFiltered.slice(0, mutualUsersVisibleCount),
    [mutualUsersFiltered, mutualUsersVisibleCount]
  );

  useEffect(() => {
    let active = true;

    const loadCurrentUser = async () => {
      try {
        const { data } = await apiClient.get("/profile");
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

  useEffect(() => {
    const validKeys = new Set(assets.map((asset, index) => getAssetTagKey(asset, index)));
    setPostUserTags((prev) => prev.filter((item) => validKeys.has(item.assetKey)));
    if (!assets.length) {
      setTagEditorOpen(false);
      setTagPickerOpen(false);
      setTagPickerAnchor(null);
      setTagEditorIndex(0);
    } else if (tagEditorIndex > assets.length - 1) {
      setTagEditorIndex(Math.max(0, assets.length - 1));
    }
  }, [assets, getAssetTagKey, tagEditorIndex]);

  useEffect(() => {
    (async () => {
      if (isStoryMode && draftId && loadedDraftIdRef.current !== draftId) {
        const draft = await getStoryDraftById(draftId);
        if (draft) {
          loadedDraftIdRef.current = draftId;
          setAssets(Array.isArray(draft.assets) ? draft.assets.filter((item) => item?.uri) : []);
          setCaption(String(draft.caption || ""));
          setStoryAudience(draft.storyAudience || "public");
          setStoryGridTemplateId(draft.storyGridTemplateId || null);
          setStoryDrawPaths(Array.isArray(draft.storyDrawPaths) ? draft.storyDrawPaths : []);
          setStoryLocationSticker(draft.storyLocationSticker || null);
          setStoryMediaTransform({
            scale: Number(draft?.storyMediaTransform?.scale || 1),
            translateX: Number(draft?.storyMediaTransform?.translateX || 0),
            translateY: Number(draft?.storyMediaTransform?.translateY || 0),
            rotation: Number(draft?.storyMediaTransform?.rotation || 0),
          });
          setStoryTexts(
            Array.isArray(draft.storyTexts)
              ? draft.storyTexts.map((item, index) => ({
                  id: item?.id || `story-text-${Date.now()}-${index}`,
                  text: String(item?.text || ""),
                  color: item?.color || "#FFFFFF",
                  fontPreset: item?.fontPreset || "classic",
                  align: item?.align || "center",
                  styleMode: item?.styleMode || "plain",
                  sizeMode: item?.sizeMode || "lg",
                  x: Number(item?.x || 0),
                  y: Number(item?.y || 0),
                  scale: Number(item?.scale || 1),
                }))
              : []
          );
          return;
        }
      }

      const collected = [];

      if (selectedAssetsParam.length) {
        const selected = await Promise.all(
          selectedAssetsParam
            .filter((a) => a?.uri)
            .map((a, idx) => resolveImageAsset({ id: a.id, uri: a.uri }, `selected-${idx}`))
        );
        collected.push(...selected.filter((a) => a?.uri));
      } else if (ids.length) {
        const selected = await Promise.all(
          ids.map(async (id) => {
            try {
              const info = await MediaLibrary.getAssetInfoAsync(id);
              return resolveImageAsset({ id, uri: info?.localUri || info?.uri }, `library-${id}`);
            } catch {
              return null;
            }
          })
        );
        collected.push(...selected.filter((a) => a?.uri));
      }

      if (cameraUri) {
        const cameraAsset = await resolveImageAsset(
          { id: `camera-${Date.now()}`, uri: cameraUri },
          "camera"
        );
        if (cameraAsset?.uri) {
          collected.unshift(cameraAsset);
        }
      }

      setAssets(collected);
    })();
  }, [cameraUri, draftId, ids, isStoryMode, resolveImageAsset, selectedAssetsParam]);

  const loadMutualUsers = useCallback(async () => {
    if (mutualUsersLoaded || mutualUsersLoading || !currentUser?.id) return;
    setMutualUsersLoading(true);
    try {
      const [followersRes, followingRes] = await Promise.all([
        apiClient.get(`/users/${currentUser.id}/followers`),
        apiClient.get(`/users/${currentUser.id}/following`),
      ]);
      const followers = Array.isArray(followersRes?.data) ? followersRes.data : [];
      const following = Array.isArray(followingRes?.data) ? followingRes.data : [];
      const followingMap = new Map(
        following
          .filter((item) => item?.id)
          .map((item) => [String(item.id), item])
      );
      const merged = followers
        .filter((item) => followingMap.has(String(item?.id || "")))
        .map((item) => ({
          ...(followingMap.get(String(item?.id || "")) || {}),
          ...item,
        }))
        .sort((a, b) =>
          String(a?.name || a?.full_name || a?.username || "").localeCompare(
            String(b?.name || b?.full_name || b?.username || ""),
            "tr"
          )
        );
      setMutualUsers(merged);
      setMutualUsersLoaded(true);
    } catch {
      setMutualUsers([]);
      setMutualUsersLoaded(true);
    } finally {
      setMutualUsersLoading(false);
    }
  }, [currentUser?.id, mutualUsersLoaded, mutualUsersLoading]);

  const openTagEditor = useCallback(async () => {
    if (!assets.length) {
      Alert.alert("Görsel seç", "Önce etiketlemek istediğin görselleri eklemelisin.");
      return;
    }
    setTagEditorIndex(0);
    setTagEditorOpen(true);
    await loadMutualUsers();
  }, [assets.length, loadMutualUsers]);

  const closeTagEditor = useCallback(() => {
    setTagEditorOpen(false);
    setTagPickerOpen(false);
    setTagPickerAnchor(null);
    setMutualUsersQuery("");
    setMutualUsersVisibleCount(10);
  }, []);

  const handleTagMediaPress = useCallback(
    async (assetKey, event) => {
      if (!assetKey) return;
      const { locationX, locationY } = event.nativeEvent;
      const layoutWidth = SCREEN.width - 24;
      const layoutHeight = SCREEN.height * 0.68;
      setTagPickerAnchor({
        assetKey,
        x: Math.max(0.08, Math.min(0.92, Number(locationX || 0) / layoutWidth)),
        y: Math.max(0.12, Math.min(0.88, Number(locationY || 0) / layoutHeight)),
      });
      setMutualUsersVisibleCount(10);
      setTagPickerOpen(true);
      await loadMutualUsers();
    },
    [loadMutualUsers]
  );

  const assignUserTag = useCallback(
    (user) => {
      if (!tagPickerAnchor?.assetKey || !user?.id) return;
      const assetIndex = assets.findIndex(
        (asset, index) => getAssetTagKey(asset, index) === tagPickerAnchor.assetKey
      );
      const nextTag = {
        id: `${tagPickerAnchor.assetKey}:${user.id}`,
        assetKey: tagPickerAnchor.assetKey,
        assetIndex: assetIndex >= 0 ? assetIndex : 0,
        userId: String(user.id),
        name: String(user?.name || user?.full_name || user?.username || "Kullanıcı"),
        username: String(user?.username || ""),
        avatar: toMediaUrl(user?.profile_image || user?.avatar_url || user?.profile_photo || ""),
        x: Number(tagPickerAnchor.x || 0.5),
        y: Number(tagPickerAnchor.y || 0.5),
      };
      setPostUserTags((prev) => {
        const filtered = prev.filter(
          (item) => !(item.assetKey === nextTag.assetKey && item.userId === nextTag.userId)
        );
        return [...filtered, nextTag];
      });
      setTagPickerOpen(false);
      setTagPickerAnchor(null);
      setMutualUsersQuery("");
      setMutualUsersVisibleCount(10);
    },
    [assets, getAssetTagKey, tagPickerAnchor]
  );

  const removeUserTag = useCallback((tagId) => {
    setPostUserTags((prev) => prev.filter((item) => item.id !== tagId));
  }, []);

  const toggleGalleryAsset = async (asset) => {
    const key = String(asset?.id || asset?.uri || "");
    if (!key) return;
    const alreadySelected = assets.some((x) => String(x?.id || x?.uri || "") === key);
    if (alreadySelected) {
      setAssets((prev) => prev.filter((x) => String(x?.id || x?.uri || "") !== key));
      return;
    }

    const resolved = await resolveImageAsset(asset, `gallery-${key}`);
    if (!resolved?.uri) return;
    setAssets((prev) => [...prev, resolved]);
  };

  const pickMusic = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ["audio/*", "public.audio"],
        copyToCacheDirectory: true,
        multiple: false,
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
        size: file.size,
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

      const compatibleMode =
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode?.Compatible;
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 1,
        selectionLimit: 1,
        ...(compatibleMode ? { preferredAssetRepresentationMode: compatibleMode } : {}),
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

  const buildAudioUploadFile = (audio) => {
    const ext = inferAllowedAudioExt(audio?.name || audio?.uri);
    const safeName = audio?.name?.toLowerCase?.().endsWith(`.${ext}`)
      ? audio.name
      : `voice-${Date.now()}.${ext}`;
    return {
      uri: audio?.uri,
      name: safeName,
      type: normalizeAudioMimeType(safeName, audio?.mimeType),
    };
  };

  const normalizeImageUpload = useCallback(async (asset, fallbackPrefix = "image") => {
    const originalUri = String(asset?.uri || "");
    if (!originalUri) return null;

    const originalName =
      String(asset?.fileName || asset?.filename || asset?.name || "")
        .split("/")
        .pop()
        ?.split("?")[0] || "";
    const lowerUri = originalUri.toLowerCase();
    const lowerName = originalName.toLowerCase();
    const inferredExt = lowerName.endsWith(".png") || lowerUri.endsWith(".png")
      ? "png"
      : lowerName.endsWith(".webp") || lowerUri.endsWith(".webp")
        ? "webp"
        : lowerName.endsWith(".heic") || lowerUri.endsWith(".heic")
          ? "heic"
          : lowerName.endsWith(".heif") || lowerUri.endsWith(".heif")
            ? "heif"
        : "jpg";
    const safeName =
      originalName || originalUri.split("/").pop()?.split("?")[0] || `${fallbackPrefix}-${Date.now()}.${inferredExt}`;

    let uploadUri = originalUri;
    const needsLocalCopy =
      Platform.OS === "ios" &&
      (lowerUri.startsWith("ph://") ||
        lowerUri.startsWith("ph-upload://") ||
        lowerUri.startsWith("assets-library://"));

    if (needsLocalCopy && fileCacheDirectory) {
      const targetUri = `${fileCacheDirectory}${fallbackPrefix}-${Date.now()}-${safeName}`;
      try {
        await FileSystem.copyAsync({ from: originalUri, to: targetUri });
        uploadUri = targetUri;
      } catch {
        uploadUri = originalUri;
      }
    }

    return {
      uri: uploadUri,
      name: safeName,
      type:
        inferredExt === "png"
          ? "image/png"
          : inferredExt === "webp"
            ? "image/webp"
            : inferredExt === "heic"
              ? "image/heic"
              : inferredExt === "heif"
                ? "image/heif"
            : "image/jpeg",
    };
  }, [fileCacheDirectory]);

  const resolveImageAsset = useCallback(async (asset, fallbackPrefix = "image") => {
    if (!asset) return null;

    const rawAssetId = asset?.assetId || asset?.id;
    const assetId = rawAssetId ? String(rawAssetId) : "";
    let assetUri = String(asset?.uri || "");
    const lowerUri = assetUri.toLowerCase();
    const needsLibraryResolve =
      Platform.OS === "ios" &&
      assetId &&
      (lowerUri.startsWith("ph://") ||
        lowerUri.startsWith("ph-upload://") ||
        lowerUri.startsWith("assets-library://"));

    if (needsLibraryResolve) {
      try {
        const info = await MediaLibrary.getAssetInfoAsync(assetId);
        assetUri = String(info?.localUri || info?.uri || assetUri);
      } catch {
        // ignore and keep original uri
      }
    }

    const upload = await normalizeImageUpload(
      {
        uri: assetUri,
        fileName: asset?.fileName || asset?.filename || "",
        filename: asset?.filename || asset?.fileName || "",
        name: asset?.name || asset?.fileName || asset?.filename || "",
      },
      fallbackPrefix
    );
    if (!upload?.uri) return null;

    return {
      id: assetId || String(upload.uri),
      uri: upload.uri,
      fileName: String(asset?.fileName || asset?.filename || upload?.name || ""),
      filename: String(asset?.filename || asset?.fileName || upload?.name || ""),
      scale: Number(asset?.scale || 1) || 1,
      translateX: Number(asset?.translateX || 0) || 0,
      translateY: Number(asset?.translateY || 0) || 0,
      rotation: Number(asset?.rotation || 0) || 0,
    };
  }, [normalizeImageUpload]);

  const updateWaveFromMeter = (meteringValue) => {
    const tick = waveTickRef.current + 1;
    waveTickRef.current = tick;

    const hasMeter = Number.isFinite(meteringValue);
    const normalized = hasMeter
      ? Math.max(0, Math.min(1, (Number(meteringValue) + 60) / 60))
      : null;

    setWaveLevels((prev) =>
      prev.map((base, idx) => {
        if (!recordingActiveRef.current) return 10 + (idx % 3) * 4;
        if (hasMeter) {
          const phase = Math.sin((tick + idx * 1.7) * 0.48) * 0.18;
          const amp = Math.max(0.12, (normalized || 0) + phase);
          return Math.round(10 + amp * 44);
        }
        const pulse = (Math.sin((tick + idx * 2) * 0.55) + 1) / 2;
        return Math.round(12 + pulse * 28);
      })
    );
  };

  useEffect(() => {
    recordingActiveRef.current = recordingActive;
  }, [recordingActive]);

  useEffect(() => {
    if (!recordingActive) {
      setWaveLevels([18, 26, 34, 24, 32, 22, 28, 36, 20]);
    }
  }, [recordingActive]);

  useEffect(() => {
    return () => {
      if (audioPreviewSound) {
        try { audioPreviewSound.remove(); } catch {}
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
    const loop = Animated.loop(
      Animated.timing(audioPulse, {
        toValue: 1,
        duration: 1800,
        useNativeDriver: false,
      })
    );
    loop.start();
    return () => {
      loop.stop();
      audioPulse.setValue(0);
    };
  }, [audioPulse, recordingActive]);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, (e) => {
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

  useEffect(() => {
    if (isStoryMode || isTextOnlyMode) return;
    let mounted = true;
    (async () => {
      try {
        const perm = await MediaLibrary.requestPermissionsAsync();
        if (!mounted) return;
        if (!perm?.granted) {
          setGalleryDenied(true);
          setGalleryAssets([]);
          return;
        }
        setGalleryDenied(false);
        const res = await MediaLibrary.getAssetsAsync({
          mediaType: [MediaLibrary.MediaType.photo],
          first: 120,
          sortBy: [MediaLibrary.SortBy.creationTime],
        });
        if (!mounted) return;
        const next = (Array.isArray(res?.assets) ? res.assets : [])
          .filter((asset) => asset?.uri)
          .map((asset) => ({
            id: String(asset?.id || asset?.assetId || asset?.uri || ""),
            uri: String(asset?.uri || ""),
            fileName: String(asset?.filename || asset?.fileName || ""),
            filename: String(asset?.filename || asset?.fileName || ""),
          }));
        setGalleryAssets(next);
      } catch {
        if (!mounted) return;
        setGalleryAssets([]);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [isStoryMode, isTextOnlyMode]);

  useEffect(() => {
    if (!isStoryMode) return;
    let cancelled = false;

    (async () => {
      const items = await fetchCloseFriends();
      if (!cancelled) {
        setCloseFriendsCount(Array.isArray(items) ? items.length : 0);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isStoryMode]);

  useEffect(() => {
    if (!isTextOnlyMode) return;
    setTextCategory(normalizedRequestedTextCategory);
  }, [isTextOnlyMode, normalizedRequestedTextCategory]);

  useEffect(() => {
    if (!isStoryMode) return;
    if (!requestedStoryGridTemplate) return;
    setStoryGridTemplateId(requestedStoryGridTemplate);
  }, [isStoryMode, requestedStoryGridTemplate]);

  useEffect(() => {
    if (!storyGridTemplates.length) {
      return;
    }
    if (!storyGridTemplates.some((item) => item.id === storyGridTemplateId)) {
      setStoryGridTemplateId(storyGridTemplates[0].id);
    }
  }, [storyGridTemplateId, storyGridTemplates]);

  useEffect(() => {
    setStoryMediaTransform({
      scale: 1,
      translateX: 0,
      translateY: 0,
      rotation: 0,
    });
  }, [firstStoryMediaUri]);

  useEffect(() => {
    if (!storyLocationSticker) return;
    setStoryLocationDraft(String(storyLocationSticker?.text || ""));
  }, [storyLocationSticker]);

  const updateStoryGridAssetTransform = useCallback((index, transform) => {
    setAssets((prev) =>
      prev.map((item, itemIndex) =>
        itemIndex === index && item
          ? {
              ...item,
              scale: Number(transform?.scale || 1) || 1,
              translateX: Number(transform?.translateX || 0) || 0,
              translateY: Number(transform?.translateY || 0) || 0,
              rotation: Number(transform?.rotation || 0) || 0,
            }
          : item
      )
    );
  }, []);

  const commitStoryDrawStroke = useCallback(
    (type, stroke) => {
      if (type !== "draw" || !stroke?.d) return;
      setStoryDrawPaths((prev) => [
        ...prev,
        {
          id: stroke.id || `story-draw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          d: stroke.d,
          color: stroke.color || storyDrawColor,
          width: stroke.width || storyDrawWidth,
        },
      ]);
    },
    [storyDrawColor, storyDrawWidth]
  );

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
        shouldRouteThroughEarpiece: false,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      if (meterIntervalRef.current) clearInterval(meterIntervalRef.current);
      meterIntervalRef.current = setInterval(() => {
        const status = recorder.getStatus();
        if (!status?.isRecording) return;
        setRecordingDurationMillis(Number(status?.durationMillis || 0));
        updateWaveFromMeter(status?.metering);
      }, 100);
      if (audioPreviewSound) {
        try { audioPreviewSound.remove(); } catch {}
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
      if (meterIntervalRef.current) { clearInterval(meterIntervalRef.current); meterIntervalRef.current = null; }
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
              await FileSystem.copyAsync({ from: uri, to: targetUri });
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
          durationMillis: finalDurationMillis,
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
        playsInSilentMode: true,
      });

      const player = createAudioPlayer({ uri: selectedMusic.uri });

      onPlaybackStatus(player, (status) => {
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
  }, [audioPreviewPlaying, audioPreviewSound, selectedMusic?.uri]);

  const submitPost = async (anonymousOverride = null) => {
    if (!canSubmit || sending) return;
    if (hasAnonymousPostAccess && anonymousOverride === null) {
      setAnonymousPromptVisible(true);
      return;
    }
    const shouldShareAnonymously = hasAnonymousPostAccess && anonymousOverride === true;
    setAnonymousPromptVisible(false);
    setSending(true);
    try {
      if (isStoryMode) {
        if (storyAudience === "close_friends" && closeFriendsCount === 0) {
          Alert.alert(
            "Yakın arkadaş seç",
            "Bu hikayeyi yakın arkadaşlara özel paylaşmadan önce en az bir kişi eklemelisin.",
            [
              { text: "Vazgeç", style: "cancel" },
              {
                text: "Yönet",
                onPress: () => router.push("/profile/close-friends"),
              },
            ]
          );
          return;
        }

        const capturedStoryUri = await storyCanvasShotRef.current?.capture?.({
          format: "jpg",
          quality: 0.92,
          result: "tmpfile",
        });
        const storyAsset = capturedStoryUri
          ? { uri: capturedStoryUri, fileName: `story-${Date.now()}.jpg` }
          : assets[0];
        const storyUpload = await normalizeImageUpload(storyAsset, "story");
        const storyUri = storyUpload?.uri;
        if (!storyUri || !storyUpload) return;

        const storyForm = new FormData();
        const storyName = storyUpload.name || `story-${Date.now()}.jpg`;
        const lower = storyName.toLowerCase();
        const storyType =
          lower.endsWith(".mp4") || lower.endsWith(".mov") || lower.endsWith(".m4v")
            ? "video/mp4"
            : "image/jpeg";

        const captionText = String(caption || "").trim();
        let metadata = buildCompactStoryMetadata([], storyAudience);
        let safeCaptionText = captionText;
        let storyCaption = [safeCaptionText, metadata].filter(Boolean).join("\n\n");

        if (storyCaption.length > STORY_CAPTION_MAX_LENGTH) {
          const reservedLength = metadata ? metadata.length + 2 : 0;
          const maxCaptionLength = Math.max(0, STORY_CAPTION_MAX_LENGTH - reservedLength);
          safeCaptionText = safeCaptionText.slice(0, maxCaptionLength);
          storyCaption = [safeCaptionText, metadata].filter(Boolean).join("\n\n");
        }

        if (storyCaption.length > STORY_CAPTION_MAX_LENGTH) {
          storyCaption = [captionText.slice(0, 2000), buildCompactStoryMetadata([], storyAudience)]
            .filter(Boolean)
            .join("\n\n")
            .slice(0, STORY_CAPTION_MAX_LENGTH);
        }
        storyForm.append("caption", storyCaption);
        storyForm.append("media", { uri: storyUri, name: storyName, type: storyUpload.type || storyType });
        storyForm.append("audience", storyAudience);
        storyForm.append("visibility", storyAudience);
        storyForm.append("privacy", storyAudience);
        storyForm.append("close_friends_only", storyAudience === "close_friends" ? "1" : "0");

        const { data: createdStoryResponse } = await postWithMediaFallback({
          path: "/stories",
          form: storyForm,
          jsonFallback: async () => ({
            caption: storyCaption,
            audience: storyAudience,
            visibility: storyAudience,
            privacy: storyAudience,
            close_friends_only: storyAudience === "close_friends" ? 1 : 0,
            media_base64: await fileToBase64DataUri(
              storyUri,
              storyName,
              storyUpload.type || storyType,
            ),
          }),
        });
        const createdStory =
          createdStoryResponse?.story ||
          createdStoryResponse?.data ||
          createdStoryResponse ||
          null;
        if (currentUser?.id) {
          queryClient.setQueryData(queryKeys.stories(), (previous) => {
            const groups = Array.isArray(previous) ? previous : [];
            const ownIndex = groups.findIndex(
              (group) => Number(group?.user?.id) === Number(currentUser.id)
            );
            const existingGroup = ownIndex >= 0 ? groups[ownIndex] : null;
            const nextGroup = buildOptimisticStoryGroup(existingGroup, currentUser, createdStory);
            const withoutOwn = groups.filter(
              (group) => Number(group?.user?.id) !== Number(currentUser.id)
            );
            return [nextGroup, ...withoutOwn];
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.stories() }).catch(() => {});
        }
        if (draftId) {
          await deleteStoryDraft(draftId);
        }

        router.replace("/");
        return;
      }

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
        const textTags = JSON.stringify([
          "dusunce-paylas",
          `tur:${textCategory}`,
          `gizlilik:${privacy}`,
        ]);
        const cleanTitle = trimmedTitle;
        const shouldUploadBookCover = textCategory === "book" && Boolean(bookCoverImage?.uri);
        const musicDurationSeconds = Number.isFinite(Number(selectedMusic?.durationMillis))
          ? Math.max(0, Math.round(Number(selectedMusic.durationMillis) / 1000))
          : null;

        if (selectedMusic?.uri || shouldUploadBookCover) {
          const audioFile = selectedMusic?.uri
            ? buildAudioUploadFile(selectedMusic)
            : null;
          const coverUpload = shouldUploadBookCover
            ? await normalizeImageUpload(bookCoverImage, "book-cover")
            : null;

          const commonTextFields = {
            caption: payloadCaption || "",
            ...(cleanTitle ? { title: cleanTitle } : {}),
            ...(agendaIdParam ? { agenda_id: agendaIdParam } : {}),
            text_category: textCategory,
            post_type: textCategory,
            content_type: textCategory,
            ...(musicDurationSeconds !== null
              ? { music_duration_seconds: musicDurationSeconds }
              : {}),
            is_anonymous: shouldShareAnonymously ? 1 : 0,
            comments_closed: commentsClosed ? 1 : 0,
            tags: textTags,
          };

          await postWithMediaFallback({
            path: "/posts",
            form: (() => {
              const form = new FormData();
              Object.entries(commonTextFields).forEach(([k, v]) =>
                form.append(k, String(v)),
              );
              if (audioFile) form.append("music", { ...audioFile });
              if (coverUpload?.uri) form.append("images[]", coverUpload);
              return form;
            })(),
            jsonFallback: async () => {
              const body = { ...commonTextFields };
              if (audioFile?.uri) {
                body.music_base64 = await fileToBase64DataUri(
                  audioFile.uri,
                  audioFile.name,
                  audioFile.type,
                );
              }
              if (coverUpload?.uri) {
                body.images_base64 = [
                  await fileToBase64DataUri(
                    coverUpload.uri,
                    coverUpload.name,
                    coverUpload.type,
                  ),
                ];
              }
              return body;
            },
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
            tags: textTags,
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
        user_tags: postUserTags.map((item) => ({
          user_id: item.userId,
          username: item.username,
          name: item.name,
          x: Number(Number(item.x || 0).toFixed(4)),
          y: Number(Number(item.y || 0).toFixed(4)),
          asset_key: item.assetKey,
          asset_index: Number(item.assetIndex || 0),
        })),
      });
      form.append("tags", postTagsJson);
      if (title.trim()) form.append("title", title.trim());
      if (selectedMusic?.uri) {
        const musicDurationSeconds = Number.isFinite(Number(selectedMusic?.durationMillis))
          ? Math.max(0, Math.round(Number(selectedMusic.durationMillis) / 1000))
          : null;
        if (musicDurationSeconds !== null) {
          form.append("music_duration_seconds", String(musicDurationSeconds));
        }
        form.append("music", {
          ...buildAudioUploadFile(selectedMusic),
        });
      }
      const imageUploads = [];
      for (const asset of assets) {
        const upload = await normalizeImageUpload(asset, "image");
        if (!upload?.uri) continue;
        imageUploads.push(upload);
        form.append("images[]", upload);
      }
      const musicFileForFallback = selectedMusic?.uri
        ? buildAudioUploadFile(selectedMusic)
        : null;
      await postWithMediaFallback({
        path: "/posts",
        form,
        jsonFallback: async () => {
          const body = {
            caption: safePostCaption,
            ...(agendaIdParam ? { agenda_id: agendaIdParam } : {}),
            is_anonymous: shouldShareAnonymously ? 1 : 0,
            comments_closed: commentsClosed ? 1 : 0,
            tags: postTagsJson,
            ...(title.trim() ? { title: title.trim() } : {}),
          };
          if (musicFileForFallback?.uri) {
            body.music_base64 = await fileToBase64DataUri(
              musicFileForFallback.uri,
              musicFileForFallback.name,
              musicFileForFallback.type,
            );
          }
          if (imageUploads.length) {
            body.images_base64 = [];
            for (const up of imageUploads) {
              body.images_base64.push(
                await fileToBase64DataUri(up.uri, up.name, up.type),
              );
            }
          }
          return body;
        },
      });
      router.replace(agendaIdParam ? { pathname: "/agenda/[id]", params: { id: agendaIdParam, title: agendaTitleParam } } : "/");
    } catch (error) {
      Alert.alert("Hata", formatPostApiErrorMessage(error, "Gönderi paylaşılamadı."));
    } finally {
      setSending(false);
    }
  };

  const saveDraft = async () => {
    try {
      if (isStoryMode) {
        await saveStoryDraft({
          id: draftId || undefined,
          title: caption || "",
          caption,
          storyAudience,
          storyMediaTransform,
          storyTexts,
          storyDrawPaths,
          storyLocationSticker,
          storyGridTemplateId,
          assets,
        });
        setOptionsOpen(false);
        Alert.alert("Başarılı", "Story taslağı kaydedildi.");
        return;
      }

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
          updatedAt: new Date().toISOString(),
        };
      await AsyncStorage.setItem("post_create_draft", JSON.stringify(payload));
      setOptionsOpen(false);
      Alert.alert("Başarılı", "Taslak kaydedildi.");
    } catch {
      Alert.alert("Hata", "Taslak kaydedilemedi.");
    }
  };

  const downloadToDevice = async () => {
    const downloadableUris = [
      ...(Array.isArray(assets) ? assets.map((asset) => asset?.uri).filter(Boolean) : []),
      selectedMusic?.uri || null,
      bookCoverImage?.uri || null,
    ].filter(Boolean);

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

  const RootWrapper = isStoryMode ? View : SafeAreaView;
  const rootWrapperProps = isStoryMode ? {} : { edges: ["top", "bottom"] };
  const currentUserAvatar = useMemo(() => {
    const raw =
      currentUser?.profile_image ||
      currentUser?.avatar_url ||
      currentUser?.profile_photo ||
      "";
    if (!raw) return null;
    if (String(raw).startsWith("http://") || String(raw).startsWith("https://")) return String(raw);
    return `${apiClient.defaults.baseURL.replace(/\/api\/?$/, "/")}${String(raw).replace(/^\/+/, "")}`;
  }, [currentUser?.avatar_url, currentUser?.profile_image, currentUser?.profile_photo]);
  const currentUserLabel =
    currentUser?.full_name || currentUser?.name || currentUser?.username || "Kullanıcı";
  const storyBottomDockHeight = Math.max(insets.bottom + 54, 62);
  const storyCanvasTopOffset = Math.max(insets.top + 6, 18);
  const storyCanvasBottomGap = 8;
  const storyDeleteZoneBottomOffset = Math.max(insets.bottom + STORY_DELETE_ZONE_BOTTOM_GAP, 18);
  const storyToolbarItems = [
    {
      key: "text",
      icon: "text-outline",
      label: "Metin",
      active: storyTextEditorOpen,
      onPress: openNewStoryTextEditor,
    },
    {
      key: "draw",
      icon: "brush-outline",
      label: "Çiz",
      active: storyDrawMode,
      onPress: () => setStoryDrawMode((prev) => !prev),
    },
    {
      key: "save",
      icon: "download-outline",
      label: "Kaydet",
      active: false,
      onPress: downloadToDevice,
    },
  ];

  return (
    <RootWrapper
      style={[styles.container, isStoryMode && styles.storyScreenContainer]}
      {...rootWrapperProps}
    >
      {isStoryMode ? <StatusBar style="light" backgroundColor="#000000" translucent={false} /> : null}
      {!isStoryMode ? (
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons
              name={isTextOnlyMode ? "chevron-back" : "close"}
              size={isTextOnlyMode ? 22 : 30}
              color="#111827"
            />
          </TouchableOpacity>
          <Text style={styles.topTitle}>
            {isTextOnlyMode ? activeTextCategoryUi.screenTitle : "Yeni Gönderi"}
          </Text>
          {isTextOnlyMode ? (
            textCategory === "book" ? (
              <View style={styles.topBarSpacer} />
            ) : (
              <TouchableOpacity onPress={() => setOptionsOpen(true)}>
                <Ionicons name="ellipsis-vertical" size={22} color="#1f2937" />
              </TouchableOpacity>
            )
          ) : (
            <TouchableOpacity
              onPress={submitPost}
              disabled={!canSubmit || sending}
            >
              <Text style={[styles.postTopShareText, (!canSubmit || sending) && styles.postTopShareTextDisabled]}>
                {sending ? "Paylaşılıyor" : "Paylaş"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[
          styles.content,
          isStoryMode && styles.contentStoryMode,
          isStoryMode && !storyHasMedia && styles.storyEmptyContent,
          isStoryMode && { minHeight: SCREEN.height - insets.top - insets.bottom },
        ]}
        scrollEnabled={!isStoryMode}
      >
        {isStoryMode ? (
          <Pressable
            onLayout={(e) => {
              const w = Number(e?.nativeEvent?.layout?.width || SCREEN.width);
              const h = Number(e?.nativeEvent?.layout?.height || SCREEN.height);
              storyComposerLayoutRef.current = { width: w, height: h };
            }}
            style={[
              styles.storyEditorStage,
              {
                paddingHorizontal: 6,
                paddingBottom: storyBottomDockHeight + storyCanvasBottomGap,
              },
            ]}
          >
            <View
              style={[
                styles.storyComposerWrap,
                {
                  top: storyCanvasTopOffset,
                  bottom: storyBottomDockHeight + storyCanvasBottomGap,
                  marginBottom: 0,
                },
              ]}
              onLayout={(e) => {
                const w = Number(e?.nativeEvent?.layout?.width || SCREEN.width);
                const h = Number(e?.nativeEvent?.layout?.height || SCREEN.height * 0.72);
                storyCanvasLayoutRef.current = { width: w, height: h };
              }}
            >
            <ViewShot
              ref={storyCanvasShotRef}
              style={styles.storyCanvasShot}
              options={{ format: "jpg", quality: 0.92, result: "tmpfile" }}
            >
              <View style={styles.storyCanvasSurface} collapsable={false}>
                {storyHasGrid ? (
                  <View style={styles.storyGridCanvas}>
                    {activeStoryGridTemplate?.cells?.map((cell, index) => {
                      const asset = storyMediaItems[index];
                      if (!asset?.uri) return null;
                      return (
                        <View
                          key={`${activeStoryGridTemplate.id}-${index}`}
                          style={[
                            styles.storyGridCell,
                            {
                              left: `${cell.x * 100}%`,
                              top: `${cell.y * 100}%`,
                              width: `${cell.w * 100}%`,
                              height: `${cell.h * 100}%`,
                              borderLeftWidth: cell.x > 0 ? 1 : 0,
                              borderTopWidth: cell.y > 0 ? 1 : 0,
                            },
                          ]}
                        >
                          <MediaZoomView
                            uri={asset.uri}
                            mediaType="image"
                            resizeMode="cover"
                            gesturesEnabled={!storyDrawMode}
                            minScale={1}
                            maxScale={5}
                            doubleTapScale={2.2}
                            manualScale={Number(asset.scale || 1)}
                            initialTranslateX={Number(asset.translateX || 0)}
                            initialTranslateY={Number(asset.translateY || 0)}
                            initialRotation={Number(asset.rotation || 0)}
                            containerStyle={styles.storyGridImage}
                            mediaStyle={styles.storyGridImage}
                            onTransformCommit={(transform) =>
                              updateStoryGridAssetTransform(index, transform)
                            }
                          />
                        </View>
                      );
                    })}
                    <View style={styles.storyComposerOverlay} />
                  </View>
                ) : storyHasMedia ? (
                  <>
                    <StoryCanvasEditor
                      imageUri={storyMediaItems[0].uri}
                      backgroundColor="#000000"
                      style={styles.storyModuleCanvas}
                      initialScale={Number(storyMediaTransform.scale || 1)}
                      initialTranslateX={Number(storyMediaTransform.translateX || 0)}
                      initialTranslateY={Number(storyMediaTransform.translateY || 0)}
                      initialRotation={Number(storyMediaTransform.rotation || 0)}
                      onTransformCommit={setStoryMediaTransform}
                    />
                    <View style={styles.storyComposerOverlay} />
                  </>
                ) : (
                  <View style={styles.storyComposerFallback}>
                    <View style={styles.storyIconCircle}>
                      <Ionicons name="aperture-outline" size={44} color="#fff" />
                    </View>
                    <Text style={styles.storyModeTitle}>Hikaye seç</Text>
                    <Text style={styles.storyModeSub}>Kamera ile çek veya galeriden ekle.</Text>
                  </View>
                )}

                {storyLocationSticker ? (
                  <LocationSticker
                    sticker={{
                      title: storyLocationSticker.text,
                      x: 22 + Number(storyLocationSticker.x || 0),
                      y: 118 + Number(storyLocationSticker.y || 0),
                      scale: Number(storyLocationSticker.scale || 1),
                      mode: storyLocationSticker.mode || "black_fill",
                    }}
                    disabled={storyDrawMode}
                    draggable
                    isActive
                    onRequestSelect={() => {}}
                    onRequestLayerSelect={() => {}}
                    onMoveEnd={({ x, y }) =>
                      setStoryLocationSticker((prev) =>
                        prev
                          ? {
                              ...prev,
                              x: Number(x || 0) - 22,
                              y: Number(y || 0) - 118,
                            }
                          : prev
                      )
                    }
                    onStyleChange={(patch) =>
                      setStoryLocationSticker((prev) => (prev ? { ...prev, ...patch } : prev))
                    }
                    onDragStateChange={() => {}}
                    onSizeChange={() => {}}
                  />
                ) : null}

                {storyTexts.map((item) => {
                  const appearance = getStoryTextAppearance(item);
                  return (
                    <TextSticker
                      key={item.id}
                      id={item.id}
                      value={{
                        text: item?.text || "",
                        x: STORY_TEXT_BASE_LEFT + Number(item?.x || 0),
                        y: STORY_TEXT_BASE_TOP + Number(item?.y || 0),
                        style: {
                          ...appearance.textStyle,
                          ...appearance.bubbleStyle,
                          color: item?.mode === "bg" ? "#111111" : item?.color || "#FFFFFF",
                          fontFamily: item?.fontFamily || storyFonts[item?.fontPreset]?.fontFamily,
                          fontWeight: item?.fontWeight || storyFonts[item?.fontPreset]?.fontWeight,
                          fontStyle: item?.fontStyle || storyFonts[item?.fontPreset]?.fontStyle,
                          letterSpacing:
                            item?.letterSpacing != null
                              ? item.letterSpacing
                              : storyFonts[item?.fontPreset]?.letterSpacing,
                          textAlign: item?.align || "center",
                          backgroundMode:
                            item?.mode === "bg"
                              ? "solid"
                              : item?.mode === "outline"
                                ? "soft"
                                : "none",
                          bgColor: item?.bgColor || "rgba(0,0,0,0.85)",
                        },
                      }}
                      isActive={activeStoryTextId === item.id}
                      isEditing={false}
                      isDeleting={false}
                      onRequestSelect={(id) => setActiveStoryTextId(id)}
                      onRequestEdit={(id) => {
                        const selected = storyTexts.find((textItem) => textItem.id === id);
                        setActiveStoryTextId(id);
                        openStoryTextEditor(selected);
                      }}
                      onRequestLayerSelect={() => {}}
                      onCommitText={(id, newText) =>
                        setStoryTexts((prev) =>
                          prev.map((textItem) => (textItem.id === id ? { ...textItem, text: newText } : textItem))
                        )
                      }
                      onMoveEnd={(id, pos) =>
                        {
                          const shouldDelete =
                            (storyDeleteHoverRef.current.id === id && storyDeleteHoverRef.current.active) ||
                            isStoryTextOverDeleteZone(id, pos);
                          storyDeleteHoverRef.current = { id: null, active: false };
                          setStoryDeleteVisible(false);
                          setStoryDeleteActive(false);
                          setDraggingStoryTextId(null);
                          if (shouldDelete) {
                            setStoryTexts((prev) => prev.filter((textItem) => textItem.id !== id));
                            if (activeStoryTextId === id) {
                              setActiveStoryTextId(null);
                            }
                            return;
                          }
                          setStoryTexts((prev) =>
                            prev.map((textItem) =>
                              textItem.id === id
                                ? {
                                    ...textItem,
                                    x: Number(pos?.x || 0) - STORY_TEXT_BASE_LEFT,
                                    y: Number(pos?.y || 0) - STORY_TEXT_BASE_TOP,
                                  }
                                : textItem
                            )
                          );
                        }
                      }
                      onMove={(id, pos) => {
                        const isOverDeleteZone = isStoryTextOverDeleteZone(id, pos);
                        storyDeleteHoverRef.current = { id, active: isOverDeleteZone };
                        setStoryDeleteActive(isOverDeleteZone);
                      }}
                      onDragStateChange={(dragging) => {
                        setStoryDeleteVisible(dragging);
                        if (!dragging) {
                          setStoryDeleteActive(false);
                          setDraggingStoryTextId(null);
                          return;
                        }
                        setDraggingStoryTextId(item.id);
                        setActiveStoryTextId(item.id);
                      }}
                      onChangeStyle={(id, patch) =>
                        setStoryTexts((prev) =>
                          prev.map((textItem) =>
                            textItem.id === id
                              ? {
                                  ...textItem,
                                  ...("fontSize" in patch
                                    ? {
                                        fontSize: Number(patch.fontSize || textItem.fontSize || 40),
                                        sizeMode:
                                          Number(patch.fontSize || textItem.fontSize || 40) < 30
                                            ? "sm"
                                            : Number(patch.fontSize || textItem.fontSize || 40) > 48
                                              ? "lg"
                                              : "md",
                                      }
                                    : null),
                                  ...(patch?.textAlign ? { align: patch.textAlign } : null),
                                  ...(patch?.fontFamily ? { fontFamily: patch.fontFamily } : null),
                                  ...(patch?.fontWeight ? { fontWeight: patch.fontWeight } : null),
                                  ...(patch?.fontStyle ? { fontStyle: patch.fontStyle } : null),
                                  ...(patch?.letterSpacing != null ? { letterSpacing: patch.letterSpacing } : null),
                                  ...(patch?.backgroundMode
                                    ? {
                                        mode:
                                          patch.backgroundMode === "solid"
                                            ? "bg"
                                            : patch.backgroundMode === "soft"
                                              ? "outline"
                                              : "plain",
                                      }
                                    : null),
                                  ...(patch?.bgColor ? { bgColor: patch.bgColor } : null),
                                  ...(patch?.color ? { color: patch.color } : null),
                                }
                              : textItem
                          )
                        )
                      }
                      onSizeChange={(id, size) =>
                        setStoryTextSizes((prev) => ({
                          ...prev,
                          [id]: size,
                        }))
                      }
                      onDeleteComplete={(id) => {
                        setStoryTexts((prev) => prev.filter((textItem) => textItem.id !== id));
                        if (activeStoryTextId === id) {
                          setActiveStoryTextId(null);
                        }
                      }}
                      screen={{ width: SCREEN.width, height: SCREEN.height }}
                      editBounds={{
                        top: storyCanvasTopOffset,
                        bottom: SCREEN.height - storyBottomDockHeight,
                      }}
                    />
                  );
                })}

                <StoryDrawLayer
                  enabled={storyDrawMode}
                  strokeColor={storyDrawColor}
                  strokeWidth={storyDrawWidth}
                  isEraser={false}
                  drawPaths={storyDrawPaths}
                  eraserPaths={[]}
                  onCommitStroke={commitStoryDrawStroke}
                />
              </View>
            </ViewShot>

            <View style={styles.storyComposerTopRow}>
              <TouchableOpacity style={styles.storyRoundBtn} onPress={() => router.back()}>
                <Ionicons name="close" size={26} color="#fff" />
              </TouchableOpacity>
              {storyDrawMode ? (
                <View style={styles.storyTopDrawActions}>
                  <TouchableOpacity
                    style={styles.storyTopMiniBtn}
                    onPress={() => setStoryDrawPaths((prev) => prev.slice(0, -1))}
                  >
                    <Ionicons name="arrow-undo" size={18} color="#fff" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.storyTopMiniBtn}
                    onPress={() => {
                      setStoryDrawPaths([]);
                    }}
                  >
                    <Ionicons name="trash-outline" size={18} color="#fff" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.storyTopDoneBtn}
                    onPress={() => setStoryDrawMode(false)}
                  >
                    <Text style={styles.storyTopDoneBtnText}>Bitti</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>

            {!storyDrawMode ? (
              <View
                style={[
                  styles.storyRightRail,
                  { top: storyCanvasTopOffset + 14, right: 14 },
                ]}
              >
                {storyToolbarItems.map((item) => (
                  <TouchableOpacity
                    key={item.key}
                    style={[styles.storyToolPill, item.active && styles.storyToolPillActive]}
                    activeOpacity={0.88}
                    onPress={item.onPress}
                  >
                    <Ionicons name={item.icon} size={24} color="#fff" />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {storyDeleteVisible ? (
              <View
                style={[styles.storyDeleteZoneWrap, { bottom: storyDeleteZoneBottomOffset }]}
                pointerEvents="none"
              >
                <View
                  style={[
                    styles.storyDeleteZone,
                    storyDeleteActive && styles.storyDeleteZoneActive,
                  ]}
                >
                  <Ionicons
                    name="trash-outline"
                    size={24}
                    color={storyDeleteActive ? "#fff" : "#ffd8d1"}
                  />
                  <Text
                    style={[
                      styles.storyDeleteZoneText,
                      storyDeleteActive && styles.storyDeleteZoneTextActive,
                    ]}
                  >
                    {draggingStoryTextId ? "Bırak ve sil" : "Sil"}
                  </Text>
                </View>
              </View>
            ) : null}

            </View>

            <SafeAreaView
              style={[
                styles.storyComposerBottom,
                {
                  paddingBottom: 8,
                  minHeight: storyDrawMode ? Math.max(insets.bottom + 82, 96) : Math.max(insets.bottom + 62, 72),
                },
              ]}
              edges={["bottom"]}
            >
              {storyDrawMode ? (
                <View style={styles.storyDrawTray}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    bounces
                    contentContainerStyle={styles.storyDrawColorRow}
                  >
                    {[...STORY_DRAW_COLORS, ...STORY_DRAW_COLORS].map((color, index) => (
                      <TouchableOpacity
                        key={`${color}-${index}`}
                        style={[
                          styles.storyDrawColorDot,
                          { backgroundColor: color, borderColor: color === "#FFFFFF" ? "#d1d5db" : "transparent" },
                          storyDrawColor === color && styles.storyDrawColorDotActive,
                        ]}
                        onPress={() => setStoryDrawColor(color)}
                      />
                    ))}
                  </ScrollView>
                  <View style={styles.storyDrawWidthRow}>
                    {STORY_DRAW_WIDTHS.map((width) => (
                      <TouchableOpacity
                        key={`width-${width}`}
                        style={[styles.storyDrawWidthChip, storyDrawWidth === width && styles.storyDrawWidthChipActive]}
                        onPress={() => setStoryDrawWidth(width)}
                      >
                        <View style={[styles.storyDrawWidthPreview, { height: width, borderRadius: width / 2 }]} />
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ) : null}

              {!storyDrawMode ? (
                <View style={styles.storyBottomActionRow}>
                  <TouchableOpacity
                    style={styles.storyAudienceSelectBtn}
                    activeOpacity={0.9}
                    onPress={() => {
                      if (storyAudience === "public") {
                        if (closeFriendsCount === 0) {
                          router.push("/profile/close-friends");
                          return;
                        }
                        setStoryAudience("close_friends");
                        return;
                      }
                      setStoryAudience("public");
                    }}
                  >
                    <Ionicons
                      name={storyAudience === "close_friends" ? "people" : "people-outline"}
                      size={18}
                      color="#fff"
                    />
                    <Text style={styles.storyAudienceSelectText}>
                      {storyAudience === "close_friends" ? "Yakın Arkadaşlar" : "Herkese Açık"}
                    </Text>
                    {storyAudience === "close_friends" ? <View style={styles.storyAudienceActiveDot} /> : null}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.storyShareArrow, (!canSubmit || sending) && storyHasMedia ? { opacity: 0.5 } : null]}
                    onPress={storyHasMedia ? submitPost : () => router.push("/post/story-camera")}
                    disabled={storyHasMedia ? !canSubmit || sending : false}
                  >
                    <Ionicons name="share-outline" size={19} color="#fff" />
                  </TouchableOpacity>
                </View>
              ) : null}
            </SafeAreaView>
          </Pressable>
        ) : null}

        {isTextOnlyMode ? (
          <>
            {!isLockedTextCategory ? (
              <View style={styles.textTabs}>
                {[
                  { key: "thought", label: "Düşünce" },
                  { key: "poem", label: "Şiir" },
                  { key: "book", label: "Kitap Notu" },
                  { key: "audio", label: "Ses Kaydı" },
                ].map((tab) => (
                  <TouchableOpacity
                    key={tab.key}
                    style={[styles.textTabBtn, textCategory === tab.key && styles.textTabBtnActive]}
                    onPress={() => setTextCategory(tab.key)}
                  >
                    <Ionicons
                      name={
                        tab.key === "thought"
                          ? "bulb-outline"
                          : tab.key === "poem"
                            ? "rose-outline"
                            : tab.key === "book"
                              ? "book-outline"
                              : "mic-outline"
                      }
                      size={15}
                      color={textCategory === tab.key ? PRIMARY : "#64748b"}
                    />
                    <Text
                      style={[styles.textTabText, textCategory === tab.key && styles.textTabTextActive]}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {isAudioNoteMode ? (
              <View style={styles.audioModeWrap}>
                <View style={styles.audioMicOuter}>
                  {recordingActive ? (
                    <>
                      <Animated.View
                        pointerEvents="none"
                        style={[
                          styles.audioPulseRing,
                          {
                            opacity: audioPulse.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.32, 0],
                            }),
                            transform: [
                              {
                                scale: audioPulse.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0.9, 1.18],
                                }),
                              },
                            ],
                          },
                        ]}
                      />
                      <Animated.View
                        pointerEvents="none"
                        style={[
                          styles.audioPulseRingSecondary,
                          {
                            opacity: audioPulse.interpolate({
                              inputRange: [0, 0.55, 1],
                              outputRange: [0, 0.22, 0],
                            }),
                            transform: [
                              {
                                scale: audioPulse.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0.82, 1.08],
                                }),
                              },
                            ],
                          },
                        ]}
                      />
                    </>
                  ) : null}
                  <View style={styles.audioMicInner}>
                    <Ionicons name="mic" size={42} color="#fff" />
                  </View>
                </View>

                <Text style={styles.audioTitle}>Düşüncelerini Sesle Aktar</Text>
                <Text style={styles.audioSub}>
                  Kayda başlamak için aşağıdaki butona dokun
                </Text>

                {recordingActive ? (
                  <View style={styles.audioRecordingTimerPill}>
                    <View style={styles.audioRecordingTimerDot} />
                    <Text style={styles.audioRecordingTimerText}>
                      {formatDuration(recordingDurationMillis)}
                    </Text>
                  </View>
                ) : null}

                {selectedMusic?.uri ? (
                  <View style={styles.audioReadyRow}>
                    <TouchableOpacity style={styles.audioPreviewPlayBtn} onPress={toggleAudioPreview}>
                      <Ionicons
                        name={audioPreviewPlaying ? "pause" : "play"}
                        size={16}
                        color="#fff"
                      />
                    </TouchableOpacity>
                    <Text style={styles.audioReadyText}>
                      Kayıt hazır • {formatDuration(selectedMusic?.durationMillis)}
                    </Text>
                    <TouchableOpacity
                      onPress={async () => {
                        if (audioPreviewSound) {
                          try { audioPreviewSound.remove(); } catch {}
                          setAudioPreviewSound(null);
                          setAudioPreviewPlaying(false);
                        }
                        setSelectedMusic(null);
                      }}
                    >
                      <Ionicons name="close-circle" size={22} color="#9ca3af" />
                    </TouchableOpacity>
                  </View>
                ) : null}

                <TouchableOpacity
                  style={[styles.audioRecordBtn, recordingActive && { backgroundColor: "#A53E2A" }]}
                  onPress={recordingActive ? stopRecording : startRecording}
                >
                  <View style={styles.recordDot} />
                  <Text style={styles.audioRecordBtnText}>
                    {recordingActive ? "Kaydı Durdur" : "Kayda Başla"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.audioPickFileBtn} onPress={pickMusic}>
                  <Ionicons name="folder-open-outline" size={16} color={PRIMARY} />
                  <Text style={styles.audioPickFileText}>Dosyadan Ses Seç</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                {!usesEditorialTextLayout ? (
                  <View style={[styles.textIntroCard, textCategory === "thought" && { marginTop: 6 }]}>
                    <View style={styles.textIntroIcon}>
                      <Ionicons name={activeTextCategoryUi.icon} size={20} color={PRIMARY} />
                    </View>
                    <View style={styles.textIntroBody}>
                      <Text style={styles.textIntroTitle}>{activeTextCategoryUi.title}</Text>
                      <Text style={styles.textIntroSubtitle}>{activeTextCategoryUi.subtitle}</Text>
                    </View>
                  </View>
                ) : null}

                <View style={[styles.textFormSection, usesEditorialTextLayout && styles.textFormSectionBook]}>
                  {shouldShowTitleField ? (
                    <View style={[styles.formCard, usesEditorialTextLayout && styles.bookFlatFormBlock, { zIndex: 60 }]}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <Text style={[styles.fieldLabel, usesEditorialTextLayout && styles.bookFieldLabel]}>
                          {textCategory === "book"
                            ? bookManualMode
                              ? "Kitap Adı"
                              : "Kitap Ara"
                            : "Başlık"}
                        </Text>
                        {textCategory === "book" ? (
                          <TouchableOpacity
                            onPress={() => {
                              setBookManualMode((v) => !v);
                              setBookSearchOpen(false);
                              setBookSearchResults([]);
                            }}
                          >
                            <Text style={styles.bookManualToggle}>
                              {bookManualMode
                                ? "Aramaya dön"
                                : "Bulamadın mı? Elle gir"}
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                      <View style={{ position: "relative", zIndex: 60 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          {textCategory === "book" && !bookManualMode ? (
                            <Ionicons name="search" size={17} color="#9ca3af" />
                          ) : null}
                          <TextInput
                            style={[styles.fieldInput, { flex: 1 }]}
                            placeholder={
                              textCategory === "poem"
                                ? "Şiir başlığı"
                                : bookManualMode
                                  ? "Kitabın adını yaz"
                                  : "Kitap adı veya yazar..."
                            }
                            placeholderTextColor="#b6c2d0"
                            value={title}
                            onChangeText={(t) => {
                              setTitle(t);
                              if (textCategory === "book") runBookSearch(t);
                            }}
                          />
                          {textCategory === "book" && bookSearching ? (
                            <ActivityIndicator size="small" color={PRIMARY} />
                          ) : null}
                        </View>
                        {textCategory === "book" &&
                        bookSearchOpen &&
                        bookSearchResults.length > 0 ? (
                          <View style={styles.bookSearchDropdown}>
                            {bookSearchResults.map((b) => (
                              <TouchableOpacity
                                key={b.id}
                                style={styles.bookSearchItem}
                                onPress={() => pickBookResult(b)}
                              >
                                {b.thumbnail ? (
                                  <Image
                                    source={{ uri: b.thumbnail }}
                                    style={styles.bookSearchThumb}
                                  />
                                ) : (
                                  <View style={styles.bookSearchThumbEmpty}>
                                    <Ionicons name="book" size={14} color="#c4b5b0" />
                                  </View>
                                )}
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.bookSearchTitle} numberOfLines={1}>
                                    {b.title}
                                  </Text>
                                  {b.authors[0] ? (
                                    <Text
                                      style={styles.bookSearchAuthor}
                                      numberOfLines={1}
                                    >
                                      {b.authors.join(", ")}
                                    </Text>
                                  ) : null}
                                </View>
                              </TouchableOpacity>
                            ))}
                          </View>
                        ) : null}
                      </View>
                    </View>
                  ) : null}

                  <View style={[styles.metaRow, usesEditorialTextLayout && styles.metaRowBook]}>
                    {shouldShowSourceField ? (
                      <>
                        <View style={[styles.formCard, { flex: 1 }, usesEditorialTextLayout && styles.bookFlatFormBlock]}>
                          <Text style={[styles.fieldLabel, usesEditorialTextLayout && styles.bookFieldLabel]}>
                            {textCategory === "poem" ? "Yazar" : "Yazar"}
                          </Text>
                          <TextInput
                            style={styles.fieldInput}
                            placeholder={
                              textCategory === "poem" ? "Kimin şiiri?" : "Yazar adı"
                            }
                            placeholderTextColor="#b6c2d0"
                            value={source}
                            onChangeText={setSource}
                          />
                        </View>
                        <View style={usesEditorialTextLayout ? styles.metaSpacerBook : { width: 12 }} />
                      </>
                    ) : null}
                    <View style={[styles.formCard, { flex: 1 }, usesEditorialTextLayout && styles.bookFlatFormBlock]}>
                      <Text style={[styles.fieldLabel, usesEditorialTextLayout && styles.bookFieldLabel]}>Kimler görebilir?</Text>
                      <TouchableOpacity style={styles.privacySelect} onPress={() => setPrivacyOpen(true)}>
                        <Text style={styles.privacyText}>{privacyLabel}</Text>
                        <Ionicons name="chevron-down" size={18} color="#9ca3af" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {textCategory === "book" ? (
                    <View style={styles.bookDetailsCard}>
                      <View style={{ flexDirection: "row", gap: 12 }}>
                        <View style={{ alignItems: "center", gap: 6 }}>
                          <TouchableOpacity
                            activeOpacity={0.85}
                            onPress={pickBookCover}
                            style={styles.bookDetailCover}
                          >
                            {bookCoverUrl || bookCoverImage?.uri ? (
                              <Image
                                source={{ uri: bookCoverUrl || bookCoverImage.uri }}
                                style={styles.bookDetailCoverImg}
                              />
                            ) : (
                              <View style={{ alignItems: "center", gap: 4 }}>
                                <Ionicons name="image-outline" size={20} color="#c4b5b0" />
                                <Text style={styles.bookCoverHintMini}>Kapak</Text>
                              </View>
                            )}
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.bookCoverCamBtn}
                            onPress={() => router.push("/post/book-cover-camera")}
                          >
                            <Ionicons name="camera-outline" size={13} color={PRIMARY} />
                            <Text style={styles.bookCoverCamText}>Çek</Text>
                          </TouchableOpacity>
                        </View>

                        <View style={{ flex: 1, gap: 10 }}>
                          <View style={{ zIndex: 20 }}>
                            <Text style={styles.bookMiniLabel}>TÜR</Text>
                            <TouchableOpacity
                              style={styles.bookGenreSelect}
                              onPress={() => setBookGenreMenuOpen((v) => !v)}
                            >
                              <Text
                                style={[
                                  styles.bookGenreText,
                                  !bookGenre && { color: "#c4b5b0" },
                                ]}
                              >
                                {bookGenre || "Tür seç"}
                              </Text>
                              <Ionicons name="chevron-down" size={14} color="#9ca3af" />
                            </TouchableOpacity>
                            {bookGenreMenuOpen ? (
                              <View style={styles.bookGenreMenu}>
                                <ScrollView
                                  nestedScrollEnabled
                                  style={{ maxHeight: 168 }}
                                  showsVerticalScrollIndicator={false}
                                >
                                  {KITAP_TURLERI.map((t) => (
                                    <TouchableOpacity
                                      key={t}
                                      style={styles.bookGenreMenuItem}
                                      onPress={() => {
                                        setBookGenre(t);
                                        setBookGenreMenuOpen(false);
                                      }}
                                    >
                                      <Text
                                        style={[
                                          styles.bookGenreMenuText,
                                          bookGenre === t && {
                                            color: PRIMARY,
                                            fontWeight: "800",
                                          },
                                        ]}
                                      >
                                        {t}
                                      </Text>
                                    </TouchableOpacity>
                                  ))}
                                </ScrollView>
                              </View>
                            ) : null}
                          </View>

                          <View>
                            <Text style={styles.bookMiniLabel}>DURUM</Text>
                            <View style={{ flexDirection: "row", gap: 6 }}>
                              {["okuyor", "bitti"].map((d) => (
                                <TouchableOpacity
                                  key={d}
                                  style={[
                                    styles.bookStatusChip,
                                    bookStatus === d && styles.bookStatusChipActive,
                                  ]}
                                  onPress={() =>
                                    setBookStatus(bookStatus === d ? null : d)
                                  }
                                >
                                  <Text
                                    style={[
                                      styles.bookStatusChipText,
                                      bookStatus === d && { color: PRIMARY },
                                    ]}
                                  >
                                    {d === "okuyor" ? "Okuyorum" : "Bitti"}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          </View>

                          <View>
                            <Text style={styles.bookMiniLabel}>PUAN</Text>
                            <View style={{ flexDirection: "row" }}>
                              {[1, 2, 3, 4, 5].map((s) => (
                                <TouchableOpacity
                                  key={s}
                                  onPress={() =>
                                    setBookRating(bookRating === s ? 0 : s)
                                  }
                                  hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                                >
                                  <Ionicons
                                    name={s <= bookRating ? "star" : "star-outline"}
                                    size={22}
                                    color={s <= bookRating ? "#F59E0B" : "#d8d8d8"}
                                  />
                                </TouchableOpacity>
                              ))}
                            </View>
                          </View>
                        </View>
                      </View>

                      <View style={styles.bookNoteToggleRow}>
                        {[
                          ["onizleme", "İnceleme"],
                          ["tam", "Okuma Notu"],
                        ].map(([key, label]) => (
                          <TouchableOpacity
                            key={key}
                            style={[
                              styles.bookModeChip,
                              bookNoteMode === key && styles.bookModeChipActive,
                            ]}
                            onPress={() => setBookNoteMode(key)}
                          >
                            <Text
                              style={[
                                styles.bookModeChipText,
                                bookNoteMode === key && { color: PRIMARY },
                              ]}
                            >
                              {label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                        <View style={{ flex: 1 }} />
                        <TouchableOpacity
                          style={[
                            styles.bookFlagChip,
                            bookIsQuote && styles.bookFlagChipActive,
                          ]}
                          onPress={() => setBookIsQuote((v) => !v)}
                        >
                          <Ionicons
                            name="chatbox-ellipses-outline"
                            size={13}
                            color={bookIsQuote ? PRIMARY : "#94a3b8"}
                          />
                          <Text
                            style={[
                              styles.bookFlagChipText,
                              bookIsQuote && { color: PRIMARY },
                            ]}
                          >
                            Alıntı
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.bookFlagChip,
                            bookIsSpoiler && styles.bookFlagChipSpoiler,
                          ]}
                          onPress={() => setBookIsSpoiler((v) => !v)}
                        >
                          <Ionicons
                            name="alert-circle-outline"
                            size={13}
                            color={bookIsSpoiler ? "#D97706" : "#94a3b8"}
                          />
                          <Text
                            style={[
                              styles.bookFlagChipText,
                              bookIsSpoiler && { color: "#D97706" },
                            ]}
                          >
                            Spoiler
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : null}

                  <View style={[styles.formCard, usesEditorialTextLayout && styles.bookFlatFormBlock]}>
                    <View style={[styles.textareaHeader, usesEditorialTextLayout && styles.bookEditorHeader]}>
                      <Text style={[styles.fieldLabel, usesEditorialTextLayout && styles.bookFieldLabel]}>{activeTextCategoryUi.label}</Text>
                      <Text style={styles.textareaCounter}>{caption.length}/{STORY_CAPTION_MAX_LENGTH}</Text>
                    </View>
                    {textCategory === "poem" ? (
                      <View style={styles.poemEditorToolbar}>
                        <Text style={styles.bookEditorToolbarLabel}>Yazı Tipi</Text>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.poemChipRow}
                        >
                          {POEM_FONT_PRESETS.map((option) => (
                            <TouchableOpacity
                              key={option.key}
                              style={[
                                styles.poemFontChip,
                                poemFontKey === option.key && styles.poemFontChipActive,
                              ]}
                              activeOpacity={0.85}
                              onPress={() => setPoemFontKey(option.key)}
                            >
                              <Text
                                style={[
                                  styles.poemFontChipText,
                                  option.style,
                                  poemFontKey === option.key && styles.poemFontChipTextActive,
                                ]}
                              >
                                {option.label}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>

                        <Text style={[styles.bookEditorToolbarLabel, { marginTop: 12 }]}>Tema</Text>
                        <View style={styles.poemChipRow}>
                          {POEM_THEMES.map((option) => (
                            <TouchableOpacity
                              key={option.key}
                              style={[
                                styles.poemThemeChip,
                                { backgroundColor: option.bg },
                                poemThemeKey === option.key && styles.poemThemeChipActive,
                              ]}
                              activeOpacity={0.85}
                              onPress={() => setPoemThemeKey(option.key)}
                            >
                              <Text style={[styles.poemThemeChipText, { color: option.text }]}>
                                {option.label}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>

                        <Text style={[styles.bookEditorToolbarLabel, { marginTop: 12 }]}>Hizalama</Text>
                        <View style={styles.bookEditorIconOnlyRow}>
                          {[
                            { key: "left", icon: "text-outline" },
                            { key: "center", icon: "reorder-three-outline" },
                            { key: "right", icon: "menu-outline" },
                          ].map((option) => (
                            <TouchableOpacity
                              key={option.key}
                              style={[
                                styles.bookEditorIconOnlyButton,
                                poemAlign === option.key && styles.bookEditorIconOnlyButtonActive,
                              ]}
                              activeOpacity={0.88}
                              onPress={() => setPoemAlign(option.key)}
                            >
                              <Ionicons
                                name={option.icon}
                                size={17}
                                color={poemAlign === option.key ? "#FFFFFF" : "#111827"}
                              />
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    ) : null}
                    {textCategory === "book" ? (
                      <View style={styles.bookEditorToolbar}>
                        <View style={styles.bookEditorIconRow}>
                          {[
                            { key: "align", icon: "reorder-three-outline", label: "Hizalama" },
                            { key: "size", icon: "resize-outline", label: "Boyut" },
                            { key: "style", icon: "text", label: "Stil" },
                            { key: "color", icon: "color-palette-outline", label: "Tema" },
                            { key: "font", icon: "create-outline", label: "Font" },
                          ].map((item) => (
                            <TouchableOpacity
                              key={item.key}
                              style={[
                                styles.bookEditorIconButton,
                                bookEditorPanel === item.key && styles.bookEditorIconButtonActive,
                              ]}
                              activeOpacity={0.88}
                              onPress={() => setBookEditorPanel((prev) => (prev === item.key ? "" : item.key))}
                            >
                              <Ionicons
                                name={item.icon}
                                size={18}
                                color={bookEditorPanel === item.key ? "#FFFFFF" : "#111827"}
                              />
                            </TouchableOpacity>
                          ))}
                        </View>

                        {bookEditorPanel ? (
                          <View style={styles.bookEditorPanelCard}>
                            {bookEditorPanel === "align" ? (
                              <View style={styles.bookEditorControlGroup}>
                                <Text style={styles.bookEditorToolbarLabel}>Hizalama</Text>
                                <View style={styles.bookEditorIconOnlyRow}>
                                  {[
                                    { key: "left", label: "Sola", icon: "text-outline" },
                                    { key: "center", label: "Orta", icon: "reorder-three-outline" },
                                    { key: "right", label: "Sağa", icon: "menu-outline" },
                                  ].map((option) => (
                                    <TouchableOpacity
                                      key={option.key}
                                      style={[
                                        styles.bookEditorIconOnlyButton,
                                        bookEditorAlign === option.key && styles.bookEditorIconOnlyButtonActive,
                                      ]}
                                      activeOpacity={0.88}
                                      onPress={() => setBookEditorAlign(option.key)}
                                    >
                                      <Ionicons
                                        name={option.icon}
                                        size={17}
                                        color={bookEditorAlign === option.key ? "#FFFFFF" : "#111827"}
                                      />
                                    </TouchableOpacity>
                                  ))}
                                </View>
                              </View>
                            ) : null}

                            {bookEditorPanel === "size" ? (
                              <View style={styles.bookEditorControlGroup}>
                                <Text style={styles.bookEditorToolbarLabel}>Boyut</Text>
                                <View style={styles.bookEditorSizeRow}>
                                  <TouchableOpacity
                                    style={styles.bookEditorSizeButton}
                                    activeOpacity={0.88}
                                    onPress={() => setBookEditorFontSize((prev) => Math.max(14, prev - 1))}
                                  >
                                    <Ionicons name="remove" size={18} color="#111827" />
                                  </TouchableOpacity>
                                  <View style={styles.bookEditorSizeValue}>
                                    <Text style={styles.bookEditorSizeValueText}>{bookEditorFontSize}</Text>
                                  </View>
                                  <TouchableOpacity
                                    style={styles.bookEditorSizeButton}
                                    activeOpacity={0.88}
                                    onPress={() => setBookEditorFontSize((prev) => Math.min(32, prev + 1))}
                                  >
                                    <Ionicons name="add" size={18} color="#111827" />
                                  </TouchableOpacity>
                                </View>
                              </View>
                            ) : null}

                            {bookEditorPanel === "style" ? (
                              <View style={styles.bookEditorControlGroup}>
                                <Text style={styles.bookEditorToolbarLabel}>Stil</Text>
                                <View style={styles.bookEditorControlRow}>
                                  {[
                                    { key: "normal", label: "Düz" },
                                    { key: "bold", label: "Bold" },
                                    { key: "italic", label: "İtalik" },
                                  ].map((option) => (
                                    <TouchableOpacity
                                      key={option.key}
                                      style={[
                                        styles.bookEditorToolbarChip,
                                        bookEditorStyle === option.key && styles.bookEditorToolbarChipActive,
                                      ]}
                                      activeOpacity={0.88}
                                      onPress={() => setBookEditorStyle(option.key)}
                                    >
                                      <Text
                                        style={[
                                          styles.bookEditorToolbarChipText,
                                          bookEditorStyle === option.key && styles.bookEditorToolbarChipTextActive,
                                        ]}
                                      >
                                        {option.label}
                                      </Text>
                                    </TouchableOpacity>
                                  ))}
                                </View>
                              </View>
                            ) : null}

                            {bookEditorPanel === "color" ? (
                              <View style={styles.bookEditorControlGroup}>
                                <Text style={styles.bookEditorToolbarLabel}>Tema</Text>
                                <View style={styles.poemChipRow}>
                                  {BOOK_THEMES.map((option) => (
                                    <TouchableOpacity
                                      key={option.key}
                                      style={[
                                        styles.poemThemeChip,
                                        { backgroundColor: option.bg },
                                        bookThemeKey === option.key && styles.poemThemeChipActive,
                                      ]}
                                      activeOpacity={0.85}
                                      onPress={() => setBookThemeKey(option.key)}
                                    >
                                      <Text
                                        style={[styles.poemThemeChipText, { color: option.text }]}
                                      >
                                        {option.label}
                                      </Text>
                                    </TouchableOpacity>
                                  ))}
                                </View>
                              </View>
                            ) : null}

                            {bookEditorPanel === "font" ? (
                              <View style={styles.bookEditorControlGroup}>
                                <Text style={styles.bookEditorToolbarLabel}>Font</Text>
                                <ScrollView
                                  horizontal
                                  showsHorizontalScrollIndicator={false}
                                  contentContainerStyle={styles.bookEditorFontSlider}
                                >
                                  {bookEditorFontPresets.map((option) => (
                                    <TouchableOpacity
                                      key={option.key}
                                      style={[
                                        styles.bookEditorFontCard,
                                        bookEditorFont === option.key && styles.bookEditorFontCardActive,
                                      ]}
                                      activeOpacity={0.88}
                                      onPress={() => setBookEditorFont(option.key)}
                                    >
                                      <Text
                                        style={[
                                          styles.bookEditorFontPreview,
                                          bookEditorFont === option.key && styles.bookEditorFontPreviewActive,
                                          {
                                            fontFamily: option.style?.fontFamily,
                                            fontWeight: option.style?.fontWeight,
                                            fontStyle: option.style?.fontStyle,
                                            letterSpacing: option.style?.letterSpacing ?? 0,
                                          },
                                        ]}
                                      >
                                        Aa
                                      </Text>
                                      <Text
                                        style={[
                                          styles.bookEditorFontLabel,
                                          bookEditorFont === option.key && styles.bookEditorFontLabelActive,
                                        ]}
                                      >
                                        {option.label}
                                      </Text>
                                    </TouchableOpacity>
                                  ))}
                                </ScrollView>
                              </View>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                    <TextInput
                      style={[
                        styles.textareaInput,
                        usesEditorialTextLayout && styles.bookEditorInput,
                        textCategory === "poem" && poemTextareaStyle,
                        textCategory === "book" && bookEditorTextareaStyle,
                      ]}
                      placeholder={activeTextCategoryUi.placeholder}
                      placeholderTextColor="#b6c2d0"
                      value={caption}
                      onChangeText={setCaption}
                      multiline
                      textAlignVertical="top"
                      maxLength={STORY_CAPTION_MAX_LENGTH}
                    />
                    <Text style={styles.textareaHelper}>{activeTextCategoryUi.helper}</Text>
                  </View>

                  {textCategory === "book" ? (
                    <View style={[styles.formCard, styles.bookFlatFormBlock]}>
                      <View style={styles.bookCoverHeader}>
                        <Text style={[styles.fieldLabel, styles.bookFieldLabel]}>Kapak görseli</Text>
                        <Text style={styles.bookCoverHint}>İsteğe bağlı</Text>
                      </View>
                      {bookCoverImage?.uri ? (
                        <View style={styles.bookCoverPreviewCard}>
                          <Image source={{ uri: bookCoverImage.uri }} style={styles.bookCoverPreviewImage} />
                          <TouchableOpacity
                            style={styles.bookCoverRemoveBtn}
                            onPress={() => setBookCoverImage(null)}
                          >
                            <Ionicons name="close" size={16} color="#fff" />
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity style={styles.bookCoverPickerBtn} onPress={pickBookCover}>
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
                        </TouchableOpacity>
                      )}
                      {bookCoverImage?.uri ? (
                        <TouchableOpacity style={styles.bookCoverChangeBtn} onPress={pickBookCover}>
                          <Ionicons name="refresh" size={16} color={PRIMARY} />
                          <Text style={styles.bookCoverChangeText}>Kapak görselini değiştir</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : null}

                  {!usesEditorialTextLayout && textCategory !== "thought" ? (
                    <View style={[styles.editorCard, styles.textEditorPreviewCard, textPostPreviewAppearance.cardStyle]}>
                      <View style={styles.textEditorPreviewHeader}>
                        <View style={styles.textEditorPreviewBadge}>
                          <Ionicons name="eye-outline" size={15} color={PRIMARY} />
                          <Text style={styles.textEditorPreviewBadgeText}>Önizleme</Text>
                        </View>
                        <Text style={styles.textEditorPreviewActionText}>Paylaşım görünümü</Text>
                      </View>

                      <View style={styles.textEditorPreviewStage}>
                        {caption.trim().length ? (
                          <View style={[styles.textEditorPreviewBubble, textPostPreviewAppearance.bubbleStyle]}>
                            <Text style={[styles.textEditorPreviewText, textPostPreviewAppearance.textStyle]}>
                              {caption}
                            </Text>
                          </View>
                        ) : (
                          <Text style={styles.textEditorPreviewPlaceholder}>
                            Metni yazdığında burada paylaşım önizlemesi görünecek.
                          </Text>
                        )}
                      </View>
                    </View>
                  ) : null}
                </View>
              </>
            )}
          </>
        ) : null}

        {!isStoryMode && !isTextOnlyMode ? (
          <View style={styles.postComposeWrap}>
            <View style={styles.postPromptRow}>
              {currentUserAvatar ? (
                <Image source={{ uri: currentUserAvatar }} style={styles.postPromptAvatar} />
              ) : (
                <View style={styles.postPromptAvatarFallback}>
                  <Text style={styles.postPromptAvatarFallbackText}>{getAvatarInitials(currentUserLabel, "?")}</Text>
                </View>
              )}
              <View style={styles.postPromptBody}>
                <Text style={styles.postPromptName}>{currentUserLabel}</Text>
                <TextInput
                  placeholder="Bugün ne paylaşmak istiyorsun?"
                  placeholderTextColor="#94a3b8"
                  value={caption}
                  onChangeText={(value) => setCaption(value.slice(0, POST_CAPTION_MAX_LENGTH))}
                  style={styles.postPromptInput}
                  multiline
                  maxLength={POST_CAPTION_MAX_LENGTH}
                />
              </View>
            </View>

            <View style={styles.postQuickActionsRow}>
              <TouchableOpacity
                style={styles.postQuickActionCard}
                onPress={() =>
                  router.push(
                    shareType === "story"
                      ? "/post/story-camera"
                      : { pathname: "/post/select", params: { share_type: shareType } }
                  )
                }
              >
                <View style={styles.postQuickActionIcon}>
                  <Ionicons name="images-outline" size={20} color={PRIMARY} />
                </View>
                <View style={styles.postQuickActionCopy}>
                  <Text style={styles.postQuickActionTitle}>Medya ekle</Text>
                  <Text style={styles.postQuickActionSub}>
                    {assets.length ? `${assets.length} secili` : "Foto veya video sec"}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity style={styles.postQuickActionCard} onPress={openTagEditor}>
                <View style={styles.postQuickActionIcon}>
                  <Ionicons name="person-add-outline" size={18} color={PRIMARY} />
                </View>
                <View style={styles.postQuickActionCopy}>
                  <Text style={styles.postQuickActionTitle}>Etiketle</Text>
                  <Text style={styles.postQuickActionSub}>
                    {postUserTags.length ? `${postUserTags.length} kisi eklendi` : "Kisileri ekle"}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {assets.length ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.postSelectedRow}
                contentContainerStyle={styles.postSelectedContent}
              >
                {assets.map((a, idx) => {
                  const order = selectedOrderById[String(a?.id || a?.uri || idx)] || idx + 1;
                  return (
                    <TouchableOpacity key={String(a?.id || a?.uri || idx)} style={styles.postSelectedCard}>
                      <Image source={{ uri: a.uri }} style={styles.postSelectedImg} />
                      <View style={styles.postSelectedBadge}>
                        <Text style={styles.postSelectedBadgeText}>{order}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            <TouchableOpacity style={styles.postTagRow}>
              <View style={styles.postTagLeft}>
                <Ionicons name="albums-outline" size={20} color={PRIMARY} />
                <Text style={styles.postTagText}>Galeri</Text>
              </View>
              <Text style={styles.postTagCount}>{galleryAssets.length || 0} oge</Text>
            </TouchableOpacity>

            <View style={styles.postGalleryWrap}>
              <View style={styles.postGalleryHeader}>
                <Text style={styles.postGalleryTitle}>GALERİ</Text>
                <View style={styles.postGalleryFilter}>
                  <Text style={styles.postGalleryFilterText}>Son Kullanılanlar</Text>
                  <Ionicons name="chevron-down" size={14} color={PRIMARY} />
                </View>
              </View>

              {galleryDenied ? (
                <Text style={styles.postGalleryDenied}>Galeri izni verilmedi.</Text>
              ) : (
                <View style={styles.postGrid}>
                  {(galleryAssets || []).map((item) => {
                    const key = String(item?.id || item?.uri || "");
                    const order = selectedOrderById[key];
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[styles.postGridItem, order ? styles.postGridItemSelected : null]}
                        activeOpacity={0.85}
                        onPress={() => toggleGalleryAsset(item)}
                      >
                        <Image source={{ uri: item.uri }} style={styles.postGridImage} />
                        {order ? (
                          <View style={styles.postGridBadge}>
                            <Text style={styles.postGridBadgeText}>{order}</Text>
                          </View>
                        ) : (
                          <View style={styles.postGridUnselectedCircle} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {isTextOnlyMode ? (
        <View style={[styles.bottomPublishWrap, { marginBottom: 12 + keyboardHeight }]}>
          <TouchableOpacity
            style={[styles.bottomPublishBtn, (!canSubmit || sending) && { opacity: 0.6 }]}
            onPress={submitPost}
            disabled={!canSubmit || sending}
          >
            <Ionicons name="paper-plane-outline" size={18} color="#fff" />
            <Text style={styles.bottomPublishText}>
              {sending ? "Gönderiliyor..." : isStoryMode ? "Hikayeyi Gönder" : "Gönder"}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <Modal transparent visible={privacyOpen} animationType="fade" onRequestClose={() => setPrivacyOpen(false)}>
        <TouchableWithoutFeedback onPress={() => setPrivacyOpen(false)}>
          <View style={styles.privacyOverlay}>
            <SafeAreaView edges={["bottom"]} style={styles.bottomSheetSafeArea}>
              <View style={styles.privacyCard}>
                {privacyOptions.map((opt) => (
                  <TouchableOpacity
                    key={opt.key}
                    style={styles.privacyOption}
                    onPress={() => {
                      setPrivacy(opt.key);
                      setPrivacyOpen(false);
                    }}
                  >
                    <Text style={[styles.privacyOptionText, privacy === opt.key && { color: PRIMARY }]}>
                      {opt.label}
                    </Text>
                    {privacy === opt.key ? <Ionicons name="checkmark" size={18} color={PRIMARY} /> : null}
                  </TouchableOpacity>
                ))}
              </View>
            </SafeAreaView>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal
        transparent
        visible={anonymousPromptVisible}
        animationType="fade"
        onRequestClose={() => setAnonymousPromptVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setAnonymousPromptVisible(false)}>
          <View style={styles.anonymousPromptOverlay}>
            <TouchableWithoutFeedback>
              <SafeAreaView edges={["bottom"]} style={styles.anonymousPromptSafeArea}>
                <View style={styles.anonymousPromptCard}>
                  <View style={styles.anonymousPromptIconWrap}>
                    <Image
                      source={require("../../assets/images/icon-profile.png")}
                      style={styles.anonymousPromptIcon}
                      resizeMode="contain"
                    />
                  </View>
                  <Text style={styles.anonymousPromptTitle}>Rumuz ile paylaşmak ister misin?</Text>
                  <Text style={styles.anonymousPromptText}>
                    Evet dersen gönderin profiline bağlanmadan paylaşılır. Kart üzerinde adın yerine
                    Rumuz ve gölge sohbet ikonu görünür.
                  </Text>
                  <View style={styles.anonymousPromptActions}>
                    <TouchableOpacity
                      style={styles.anonymousPromptSecondaryBtn}
                      activeOpacity={0.86}
                      onPress={() => submitPost(false)}
                    >
                      <Text style={styles.anonymousPromptSecondaryText}>Hayır</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.anonymousPromptPrimaryBtn}
                      activeOpacity={0.86}
                      onPress={() => submitPost(true)}
                    >
                      <Text style={styles.anonymousPromptPrimaryText}>Evet</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </SafeAreaView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal
        visible={tagEditorOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={closeTagEditor}
      >
        <SafeAreaView style={styles.tagEditorScreen} edges={["top", "right", "bottom", "left"]}>
          <View style={styles.tagEditorSafeArea}>
            <View style={styles.tagEditorHeader}>
              <TouchableOpacity style={styles.tagEditorHeaderBtn} onPress={closeTagEditor}>
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
              <View style={styles.tagEditorHeaderCopy}>
                <Text style={styles.tagEditorTitle}>Kişileri Etiketle</Text>
                <Text style={styles.tagEditorSub}>
                  Görselin bir yerine dokun, sonra kişiyi seç.
                </Text>
              </View>
              <View style={styles.tagEditorCounter}>
                <Text style={styles.tagEditorCounterText}>
                  {assets.length ? `${tagEditorIndex + 1}/${assets.length}` : "0/0"}
                </Text>
              </View>
            </View>

            <ScrollView
              ref={tagEditorScrollRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(event) => {
                const offsetX = Number(event?.nativeEvent?.contentOffset?.x || 0);
                const nextIndex = Math.round(offsetX / Math.max(1, SCREEN.width));
                setTagEditorIndex(Math.max(0, Math.min(assets.length - 1, nextIndex)));
              }}
            >
              {assets.map((asset, index) => {
                const assetKey = getAssetTagKey(asset, index);
                const itemTags = postUserTags.filter((item) => item.assetKey === assetKey);
                return (
                  <View key={assetKey} style={styles.tagEditorSlide}>
                    <Pressable style={styles.tagEditorMediaFrame} onPress={(event) => handleTagMediaPress(assetKey, event)}>
                      <MediaZoomView
                        uri={asset.uri}
                        mediaType="image"
                        resizeMode="contain"
                        gesturesEnabled
                        minScale={1}
                        maxScale={5}
                        doubleTapScale={2.4}
                        containerStyle={styles.tagEditorMedia}
                        mediaStyle={styles.tagEditorMedia}
                      />
                      {itemTags.map((tag) => (
                        <Pressable
                          key={tag.id}
                          style={[
                            styles.tagEditorChip,
                            {
                              left: `${Math.max(6, Math.min(88, tag.x * 100))}%`,
                              top: `${Math.max(10, Math.min(84, tag.y * 100))}%`,
                            },
                          ]}
                          onLongPress={() => removeUserTag(tag.id)}
                        >
                          <View style={styles.tagEditorChipDot} />
                          <Text style={styles.tagEditorChipText}>@{tag.username || tag.name}</Text>
                        </Pressable>
                      ))}
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.tagEditorFooter}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tagEditorDotsRow}>
                {assets.map((asset, index) => {
                  const assetKey = getAssetTagKey(asset, index);
                  const tagCount = postUserTags.filter((item) => item.assetKey === assetKey).length;
                  const active = index === tagEditorIndex;
                  return (
                    <TouchableOpacity
                      key={`dot-${assetKey}`}
                      style={[styles.tagEditorDotCard, active && styles.tagEditorDotCardActive]}
                      onPress={() => {
                        tagEditorScrollRef.current?.scrollTo?.({ x: index * SCREEN.width, animated: true });
                        setTagEditorIndex(index);
                      }}
                    >
                      <View style={[styles.tagEditorDot, active && styles.tagEditorDotActive]} />
                      <Text style={[styles.tagEditorDotText, active && styles.tagEditorDotTextActive]}>
                        {tagCount ? `${tagCount} etiket` : `Görsel ${index + 1}`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <Text style={styles.tagEditorHint}>Etiketi kaldırmak için etiketin üstüne uzun bas.</Text>
            </View>

            <Modal transparent visible={tagPickerOpen} animationType="slide" onRequestClose={() => setTagPickerOpen(false)}>
              <TouchableWithoutFeedback
                onPress={() => {
                  setTagPickerOpen(false);
                  setTagPickerAnchor(null);
                  setMutualUsersQuery("");
                  setMutualUsersVisibleCount(10);
                }}
              >
                <View style={styles.tagPickerOverlay}>
                  <TouchableWithoutFeedback onPress={() => {}}>
                    <SafeAreaView edges={["right", "bottom", "left"]} style={styles.tagPickerSafeArea}>
                      <View style={styles.tagPickerSheet}>
                        <View style={styles.optionsHandle} />
                        <Text style={styles.tagPickerTitle}>Kişi Seç</Text>
                        <Text style={styles.tagPickerSub}>Sadece karşılıklı takipte olduğun kişiler listelenir.</Text>
                        <View style={styles.tagPickerSearchWrap}>
                          <Ionicons name="search-outline" size={18} color="#94A3B8" />
                          <TextInput
                            value={mutualUsersQuery}
                            onChangeText={(value) => {
                              setMutualUsersQuery(value);
                              setMutualUsersVisibleCount(10);
                            }}
                            placeholder="İsim veya kullanıcı adı ara"
                            placeholderTextColor="#94A3B8"
                            style={styles.tagPickerSearchInput}
                            autoCapitalize="none"
                          />
                        </View>

                        {mutualUsersLoading ? (
                          <ActivityIndicator style={{ marginVertical: 32 }} color={PRIMARY} />
                        ) : mutualUsersFiltered.length === 0 ? (
                          <View style={styles.tagPickerEmpty}>
                            <Ionicons name="people-outline" size={24} color={PRIMARY} />
                            <Text style={styles.tagPickerEmptyTitle}>Kişi bulunamadı</Text>
                            <Text style={styles.tagPickerEmptySub}>
                              Karşılıklı takipleştiğin kişiler burada görünecek.
                            </Text>
                          </View>
                        ) : (
                          <FlatList
                            data={mutualUsersVisible}
                            keyExtractor={(item) => String(item?.id || Math.random())}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.tagPickerListContent}
                            onEndReachedThreshold={0.35}
                            onEndReached={() => {
                              if (mutualUsersVisibleCount < mutualUsersFiltered.length) {
                                setMutualUsersVisibleCount((prev) => prev + 10);
                              }
                            }}
                            renderItem={({ item }) => {
                              const avatar = toMediaUrl(item?.profile_image || item?.avatar_url || item?.profile_photo || "");
                              const displayName = item?.name || item?.full_name || item?.username || "Kullanıcı";
                              return (
                                <TouchableOpacity style={styles.tagPickerUserRow} onPress={() => assignUserTag(item)}>
                                  {avatar ? (
                                    <Image source={{ uri: avatar }} style={styles.tagPickerAvatar} />
                                  ) : (
                                    <View style={styles.tagPickerAvatarFallback}>
                                      <Text style={styles.tagPickerAvatarText}>{getAvatarInitials(displayName, "?")}</Text>
                                    </View>
                                  )}
                                  <View style={styles.tagPickerUserCopy}>
                                    <Text style={styles.tagPickerUserName}>{displayName}</Text>
                                    <Text style={styles.tagPickerUserMeta}>@{item?.username || `user${item?.id}`}</Text>
                                  </View>
                                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                                </TouchableOpacity>
                              );
                            }}
                            ListFooterComponent={
                              mutualUsersVisibleCount < mutualUsersFiltered.length ? (
                                <View style={styles.tagPickerListFooter}>
                                  <Text style={styles.tagPickerListFooterText}>Kaydırdıkça daha fazlası yüklenir</Text>
                                </View>
                              ) : <View style={{ height: 8 }} />
                            }
                          />
                        )}
                      </View>
                    </SafeAreaView>
                  </TouchableWithoutFeedback>
                </View>
              </TouchableWithoutFeedback>
            </Modal>
          </View>
        </SafeAreaView>
      </Modal>

      <Modal
        transparent
        visible={storyLocationOpen}
        animationType="fade"
        onRequestClose={() => setStoryLocationOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setStoryLocationOpen(false)}>
          <View style={styles.privacyOverlay}>
            <TouchableWithoutFeedback onPress={() => {}}>
              <SafeAreaView edges={["bottom"]} style={styles.bottomSheetSafeArea}>
                <View style={styles.privacyCard}>
                  <View style={styles.optionsHandle} />
                  <Text style={styles.optionsTitle}>KONUM ETİKETİ</Text>
                  <TextInput
                    value={storyLocationDraft}
                    onChangeText={setStoryLocationDraft}
                    placeholder="Konum adı gir"
                    placeholderTextColor="#94a3b8"
                    style={styles.storyLocationInput}
                  />
                  <View style={styles.storyLocationPresetWrap}>
                    {["Nişantaşı", "Kadıköy", "Bebek", "Moda", "Galataport"].map((item) => (
                      <TouchableOpacity
                        key={item}
                        style={styles.storyLocationPresetChip}
                        onPress={() => setStoryLocationDraft(item)}
                      >
                        <Text style={styles.storyLocationPresetText}>{item}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TouchableOpacity style={styles.storyLocationSaveBtn} onPress={commitStoryLocation}>
                    <Text style={styles.storyLocationSaveText}>Etiketi Ekle</Text>
                  </TouchableOpacity>
                </View>
              </SafeAreaView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>


      <Modal
        transparent
        visible={storyGridOpen}
        animationType="fade"
        onRequestClose={() => setStoryGridOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setStoryGridOpen(false)}>
          <View style={styles.privacyOverlay}>
            <TouchableWithoutFeedback onPress={() => {}}>
              <SafeAreaView edges={["bottom"]} style={styles.bottomSheetSafeArea}>
                <View style={styles.privacyCard}>
                  <View style={styles.optionsHandle} />
                  <Text style={styles.optionsTitle}>GRID DÜZENİ</Text>
                  {!storyGridTemplates.length ? (
                    <Text style={styles.storyGridEmptyText}>Grid için en az 2 görsel seçmelisin.</Text>
                  ) : (
                    <View style={styles.storyGridPickerList}>
                      {storyGridTemplates.map((item) => (
                        <TouchableOpacity
                          key={item.id}
                          style={[
                            styles.storyGridPickerCard,
                            storyGridTemplateId === item.id && styles.storyGridPickerCardActive,
                          ]}
                          onPress={() => {
                            setStoryGridTemplateId(item.id);
                            setStoryGridOpen(false);
                          }}
                        >
                          <View style={styles.storyGridMiniFrame}>
                            {item.cells.map((cell, index) => (
                              <View
                                key={`${item.id}-mini-${index}`}
                                style={[
                                  styles.storyGridMiniCell,
                                  {
                                    left: `${cell.x * 100}%`,
                                    top: `${cell.y * 100}%`,
                                    width: `${cell.w * 100}%`,
                                    height: `${cell.h * 100}%`,
                                  },
                                ]}
                              />
                            ))}
                          </View>
                          <Text style={styles.storyGridPickerLabel}>{item.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              </SafeAreaView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal
        transparent
        visible={optionsOpen}
        animationType="fade"
        onRequestClose={() => setOptionsOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setOptionsOpen(false)}>
          <View style={styles.centerOptionsOverlay}>
            <TouchableWithoutFeedback onPress={() => {}}>
              <View style={styles.centerOptionsCard}>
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

                  <TouchableOpacity
                    style={styles.optionItem}
                    onPress={() => {
                      setOptionsOpen(false);
                      setPrivacyOpen(true);
                    }}
                  >
                    <View style={styles.optionItemIcon}>
                      <Ionicons name="settings-outline" size={22} color={PRIMARY} />
                    </View>
                    <Text style={styles.optionItemText}>Paylaşım Ayarları</Text>
                    <Ionicons name="chevron-forward" size={20} color="#d5a79e" />
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.centerOptionsCloseBtn} onPress={() => setOptionsOpen(false)}>
                    <Text style={styles.centerOptionsCloseText}>Vazgeç</Text>
                  </TouchableOpacity>
                </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <StoryTextEditorModal
        visible={storyTextEditorOpen}
        initialValue={
          activeStoryTextId
            ? (() => {
                const activeItem = storyTexts.find((item) => item.id === activeStoryTextId);
                return {
                  text: activeItem?.text || "",
                  color: activeItem?.color || "#FFFFFF",
                  bgColor: activeItem?.bgColor || "#000000",
                  canvasBgColor: activeItem?.canvasBgColor || "#000000",
                  mode:
                    activeItem?.mode ||
                    (activeItem?.styleMode === "filled"
                      ? "bg"
                      : activeItem?.styleMode === "outline"
                        ? "outline"
                        : "plain"),
                  align: activeItem?.align || "center",
                  fontSize: activeItem?.fontSize || 40,
                  preset: activeItem?.preset || activeItem?.fontPreset || DEFAULT_STORY_TEXT_PRESET?.key || "neo",
                  fontFamily: activeItem?.fontFamily || undefined,
                  fontWeight: activeItem?.fontWeight || undefined,
                  fontStyle: activeItem?.fontStyle || undefined,
                  letterSpacing: activeItem?.letterSpacing ?? undefined,
                };
              })()
            : {
                text: "",
                color: "#FFFFFF",
                bgColor: "#000000",
                canvasBgColor: "#000000",
                mode: "plain",
                align: "center",
                fontSize: 40,
                preset: DEFAULT_STORY_TEXT_PRESET?.key || "neo",
                ...(DEFAULT_STORY_TEXT_PRESET?.style || {}),
              }
        }
        keyboardScreenY={keyboardHeight > 0 ? SCREEN.height - keyboardHeight : 0}
        onCancel={() => {
          pendingStoryTextPositionRef.current = null;
          setActiveStoryTextId(null);
          setStoryTextEditorOpen(false);
        }}
        onMention={() => {}}
        onCommit={(payload) => {
          const cleaned = String(payload?.text || "").trim();
          if (!cleaned) {
            if (activeStoryTextId) {
              setStoryTexts((prev) => prev.filter((item) => item.id !== activeStoryTextId));
            }
            pendingStoryTextPositionRef.current = null;
            setActiveStoryTextId(null);
            setStoryTextEditorOpen(false);
            return;
          }

          const presetKey = payload?.preset || DEFAULT_STORY_TEXT_PRESET?.key || "neo";
          const presetStyle = STORY_TEXT_PRESETS.find((item) => item.key === presetKey)?.style || {};
          const nextPatch = {
            text: cleaned,
            color: payload?.color || "#FFFFFF",
            bgColor: payload?.bgColor || "#000000",
            canvasBgColor: payload?.canvasBgColor || "#000000",
            mode: payload?.mode || "plain",
            align: payload?.align || "center",
            fontSize: Number(payload?.fontSize || 40),
            preset: presetKey,
            fontPreset: presetKey,
            fontFamily: payload?.fontFamily || presetStyle.fontFamily,
            fontWeight: payload?.fontWeight || presetStyle.fontWeight,
            fontStyle: payload?.fontStyle || presetStyle.fontStyle,
            letterSpacing:
              payload?.letterSpacing != null ? payload.letterSpacing : presetStyle.letterSpacing,
            styleMode:
              payload?.mode === "bg" ? "filled" : payload?.mode === "outline" ? "outline" : "plain",
            sizeMode:
              Number(payload?.fontSize || 40) < 30 ? "sm" : Number(payload?.fontSize || 40) > 48 ? "lg" : "md",
            mentions: Array.isArray(payload?.mentions) ? payload.mentions : [],
            mentionsMeta: Array.isArray(payload?.mentionsMeta) ? payload.mentionsMeta : [],
          };

          if (activeStoryTextId) {
            setStoryTexts((prev) =>
              prev.map((item) => (item.id === activeStoryTextId ? { ...item, ...nextPatch } : item))
            );
          } else {
            const index = storyTexts.length;
            const pendingPos = pendingStoryTextPositionRef.current;
            setStoryTexts((prev) => [
              ...prev,
              {
                id: `story-text-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                x: Number(pendingPos?.x ?? 0),
                y: Number(pendingPos?.y ?? index * 44),
                scale: 1,
                ...nextPatch,
              },
            ]);
          }
          pendingStoryTextPositionRef.current = null;
          setActiveStoryTextId(null);
          setStoryTextEditorOpen(false);
        }}
      />

    </RootWrapper>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  storyScreenContainer: { backgroundColor: "#000000" },
  topBar: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#f1e7e3",
  },
  topTitle: { fontSize: 16, fontWeight: "700", color: "#1f2937" },
  shareBtn: {
    backgroundColor: PRIMARY,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
  },
  shareText: { color: "#fff", fontWeight: "700" },
  postTopShareText: {
    color: PRIMARY,
    fontSize: 16,
    fontWeight: "700",
  },
  postTopShareTextDisabled: {
    opacity: 0.45,
  },
  postComposeWrap: {
    marginHorizontal: -18,
    backgroundColor: "#fff",
  },
  postPromptRow: {
    flexDirection: "row",
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: "#f2e7e3",
    borderBottomWidth: 1,
    borderBottomColor: "#f2e7e3",
  },
  postPromptAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    marginTop: 2,
  },
  postPromptAvatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: `${PRIMARY}18`,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  postPromptAvatarFallbackText: {
    color: PRIMARY,
    fontSize: 15,
    fontWeight: "800",
  },
  postPromptBody: {
    flex: 1,
    minWidth: 0,
  },
  postPromptName: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 6,
  },
  postPromptInput: {
    minHeight: 82,
    color: "#1f2937",
    fontSize: 15,
    lineHeight: 24,
    paddingTop: 0,
  },
  postQuickActionsRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  postQuickActionCard: {
    flex: 1,
    minHeight: 64,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#f1e7e3",
    backgroundColor: "#fffaf8",
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  postQuickActionIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: `${PRIMARY}14`,
    alignItems: "center",
    justifyContent: "center",
  },
  postQuickActionCopy: {
    flex: 1,
  },
  postQuickActionTitle: {
    color: "#111827",
    fontSize: 13,
    fontWeight: "800",
  },
  postQuickActionSub: {
    marginTop: 2,
    color: "#8A94A6",
    fontSize: 11,
    fontWeight: "600",
  },
  postSelectedRow: {
    marginTop: 12,
  },
  postSelectedContent: {
    paddingHorizontal: 18,
    gap: 10,
    paddingBottom: 12,
  },
  postSelectedCard: {
    width: 116,
    height: 116,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#edd9d3",
    backgroundColor: "#fff",
  },
  postSelectedImg: {
    width: "100%",
    height: "100%",
  },
  postSelectedBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  postSelectedBadgeText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  postAddCard: {
    width: 116,
    height: 116,
    borderRadius: 14,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#e9c9c1",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    gap: 6,
  },
  postAddText: {
    color: "#cc8d80",
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 20,
  },
  postTagRow: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    minHeight: 54,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#f2e7e3",
  },
  postTagLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  postTagText: {
    color: "#1f2937",
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  postTagCount: {
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "700",
  },
  postGalleryWrap: {
    marginTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  postGalleryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  postGalleryTitle: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  postGalleryFilter: {
    borderWidth: 1,
    borderColor: "#e9d8d2",
    borderRadius: 20,
    height: 40,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  postGalleryFilterText: {
    color: PRIMARY,
    fontWeight: "600",
    fontSize: 14,
  },
  postGalleryDenied: {
    color: "#94a3b8",
    fontSize: 13,
    marginBottom: 10,
  },
  postGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  postGridItem: {
    width: (SCREEN.width - 18 * 2 - 6 * 2) / 3,
    height: (SCREEN.width - 18 * 2 - 6 * 2) / 3,
    borderRadius: 6,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e8e8e8",
  },
  postGridItemSelected: {
    borderColor: PRIMARY,
    borderWidth: 2,
  },
  postGridImage: {
    width: "100%",
    height: "100%",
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
    justifyContent: "center",
  },
  postGridBadgeText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 22,
    lineHeight: 22,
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
    backgroundColor: "rgba(255,255,255,0.24)",
  },
  tagEditorScreen: {
    flex: 1,
    backgroundColor: "#05070B",
  },
  tagEditorSafeArea: {
    flex: 1,
  },
  tagEditorHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
    gap: 12,
  },
  tagEditorHeaderBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  tagEditorHeaderCopy: {
    flex: 1,
  },
  tagEditorTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
  },
  tagEditorSub: {
    marginTop: 3,
    color: "rgba(255,255,255,0.72)",
    fontSize: 12,
  },
  tagEditorCounter: {
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  tagEditorCounterText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  tagEditorSlide: {
    width: SCREEN.width,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  tagEditorMediaFrame: {
    width: "100%",
    height: SCREEN.height * 0.68,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#0B1018",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  tagEditorMedia: {
    width: "100%",
    height: "100%",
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
    transform: [{ translateX: -14 }, { translateY: -18 }],
  },
  tagEditorChipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: PRIMARY,
  },
  tagEditorChipText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  tagEditorFooter: {
    paddingTop: 14,
    paddingBottom: 10,
  },
  tagEditorDotsRow: {
    paddingHorizontal: 16,
    gap: 10,
  },
  tagEditorDotCard: {
    minWidth: 92,
    height: 42,
    borderRadius: 21,
    paddingHorizontal: 14,
    backgroundColor: "rgba(255,255,255,0.08)",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tagEditorDotCardActive: {
    backgroundColor: "rgba(228,107,49,0.18)",
    borderWidth: 1,
    borderColor: "rgba(228,107,49,0.34)",
  },
  tagEditorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.38)",
  },
  tagEditorDotActive: {
    backgroundColor: PRIMARY,
  },
  tagEditorDotText: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 11,
    fontWeight: "700",
  },
  tagEditorDotTextActive: {
    color: "#FFFFFF",
  },
  tagEditorHint: {
    marginTop: 10,
    color: "rgba(255,255,255,0.56)",
    fontSize: 12,
    textAlign: "center",
    paddingHorizontal: 18,
  },
  tagPickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(3,7,18,0.42)",
    justifyContent: "flex-end",
  },
  tagPickerSafeArea: {
    width: "100%",
  },
  tagPickerSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 8,
    maxHeight: SCREEN.height * 0.72,
  },
  tagPickerTitle: {
    marginTop: 8,
    color: "#0F172A",
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
  },
  tagPickerSub: {
    marginTop: 4,
    marginBottom: 14,
    color: "#64748B",
    fontSize: 13,
    textAlign: "center",
  },
  tagPickerSearchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 48,
    borderRadius: 16,
    paddingHorizontal: 14,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  tagPickerSearchInput: {
    flex: 1,
    color: "#0F172A",
    fontSize: 14,
  },
  tagPickerEmpty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 36,
    gap: 8,
  },
  tagPickerEmptyTitle: {
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "800",
  },
  tagPickerEmptySub: {
    color: "#64748B",
    fontSize: 13,
    textAlign: "center",
  },
  tagPickerListContent: {
    paddingTop: 12,
    paddingBottom: 10,
  },
  tagPickerUserRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  tagPickerAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#E2E8F0",
  },
  tagPickerAvatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: `${PRIMARY}18`,
  },
  tagPickerAvatarText: {
    color: PRIMARY,
    fontSize: 15,
    fontWeight: "800",
  },
  tagPickerUserCopy: {
    flex: 1,
  },
  tagPickerUserName: {
    color: "#0F172A",
    fontSize: 14,
    fontWeight: "800",
  },
  tagPickerUserMeta: {
    marginTop: 2,
    color: "#64748B",
    fontSize: 12,
    fontWeight: "600",
  },
  tagPickerListFooter: {
    paddingVertical: 14,
    alignItems: "center",
  },
  tagPickerListFooterText: {
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "700",
  },
  content: { paddingHorizontal: 18, paddingBottom: 40 },
  contentStoryMode: { paddingHorizontal: 0, paddingBottom: 0, minHeight: SCREEN.height - 56, flexGrow: 1 },
  storyEditorStage: {
    flex: 1,
    justifyContent: "flex-start",
    position: "relative",
  },
  storyEmptyContent: { justifyContent: "center" },
  storyComposerWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    width: "100%",
    minHeight: 0,
    marginTop: 0,
    marginHorizontal: 0,
    borderRadius: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: "hidden",
    backgroundColor: "#0a0f18",
  },
  storyCanvasShot: {
    ...StyleSheet.absoluteFill,
    borderRadius: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: "hidden",
  },
  storyCanvasSurface: {
    flex: 1,
    backgroundColor: "#000000",
    borderRadius: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: "hidden",
  },
  storyGridCanvas: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#0a0f18",
    borderRadius: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: "hidden",
  },
  storyGridCell: {
    position: "absolute",
    overflow: "hidden",
    borderColor: "rgba(255,255,255,0.32)",
  },
  storyGridImage: {
    width: "100%",
    height: "100%",
  },
  storyComposerBg: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
    borderRadius: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  storyModuleCanvas: {
    ...StyleSheet.absoluteFill,
    borderRadius: 28,
    overflow: "hidden",
  },
  storyComposerOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(5, 8, 13, 0.24)",
    borderRadius: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  storyComposerFallback: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    backgroundColor: "#0f1724",
  },
  storyComposerTopRow: {
    position: "absolute",
    top: 14,
    left: 14,
    right: 14,
    height: 40,
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "center",
    zIndex: 30,
  },
  storyTopCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  storyTopActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  storyTopSpacer: {
    width: 40,
    height: 40,
  },
  storyTopDrawActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: "auto",
  },
  storyModeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.42)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    paddingTop: 1,
  },
  storyModeBadgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
  },
  storyRoundBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(32,24,20,0.58)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
    alignItems: "center",
    justifyContent: "center",
  },
  storyTopMiniBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(32,24,20,0.58)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
    alignItems: "center",
    justifyContent: "center",
  },
  storyTopDoneBtn: {
    minWidth: 66,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  storyTopDoneBtnText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "800",
  },
  storyRightRail: {
    position: "absolute",
    gap: 10,
    alignItems: "flex-end",
    zIndex: 20,
  },
  storyToolPill: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(32,24,20,0.58)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  storyToolPillActive: {
    backgroundColor: "rgba(64,44,34,0.72)",
    borderColor: "rgba(255,255,255,0.08)",
  },
  storyLocationWrap: {
    position: "absolute",
    left: 22,
    top: 118,
    zIndex: 8,
  },
  storyLocationPill: {
    minHeight: 42,
    borderRadius: 21,
    paddingHorizontal: 14,
    backgroundColor: "rgba(181,82,57,0.88)",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  storyLocationText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  storyComposerBottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexShrink: 0,
    zIndex: 21,
    paddingHorizontal: 12,
    paddingTop: 6,
    backgroundColor: "#000000",
  },
  storyDeleteZoneWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 5,
  },
  storyDeleteZone: {
    minWidth: 132,
    height: 54,
    borderRadius: 27,
    paddingHorizontal: 18,
    backgroundColor: "rgba(122,24,24,0.68)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  storyDeleteZoneActive: {
    backgroundColor: "#dc2626",
    transform: [{ scale: 1.06 }],
  },
  storyDeleteZoneText: {
    color: "#ffe7e2",
    fontSize: 14,
    fontWeight: "800",
  },
  storyDeleteZoneTextActive: {
    color: "#fff",
  },
  closeFriendsRow: {
    display: "none",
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
    borderColor: "rgba(255,255,255,0.10)",
  },
  closeFriendsStar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#2ec46a",
    alignItems: "center",
    justifyContent: "center",
  },
  closeFriendsTitle: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  closeFriendsSub: {
    marginTop: 2,
    color: "rgba(255,255,255,0.84)",
    fontSize: 11,
  },
  storyAudienceMeta: {
    alignItems: "flex-end",
    gap: 4,
  },
  storyAudienceMetaText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
  },
  storyManagerRow: {
    display: "none",
  },
  storyManagerIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  storyManagerTitle: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "800",
  },
  storyManagerSub: {
    marginTop: 2,
    color: "rgba(255,255,255,0.78)",
    fontSize: 11,
  },
  storyDrawTray: {
    borderRadius: 20,
    backgroundColor: "rgba(17,17,17,0.96)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 8,
    marginBottom: 4,
  },
  storyDrawColorRow: {
    gap: 9,
    paddingHorizontal: 2,
    paddingRight: 20,
  },
  storyDrawColorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
  },
  storyDrawColorDotActive: {
    borderWidth: 3,
    borderColor: "#fff",
  },
  storyDrawWidthRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    justifyContent: "center",
  },
  storyDrawWidthChip: {
    minWidth: 38,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 10,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  storyDrawWidthChipActive: {
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  storyDrawWidthPreview: {
    width: 18,
    backgroundColor: "#fff",
  },
  storyDrawActionChip: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  storyBottomActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  storyAudienceSelectBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    paddingHorizontal: 18,
    backgroundColor: "rgba(22,16,12,0.82)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  storyAudienceSelectText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },
  storyAudienceActiveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: PRIMARY,
  },
  storyAudienceDockBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(24,24,24,0.92)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
  },
  storyAudienceDockBtnActive: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "rgba(42,42,42,0.96)",
  },
  storyAudienceDockAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  storyAudienceDockAvatarImage: {
    width: "100%",
    height: "100%",
  },
  storyAudienceDockAvatarInitials: {
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "900",
  },
  storyAudienceDockStarWrap: {
    backgroundColor: "#18c84f",
  },
  storyAudienceDockStarWrapActive: {
    backgroundColor: "#18c84f",
  },
  storyAudienceDockText: {
    flex: 1,
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
  },
  storyAudienceDockTextActive: {
    color: "#fff",
  },
  storyShareArrow: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: PRIMARY,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  storyDrawCanvas: {
    ...StyleSheet.absoluteFill,
    zIndex: 7,
  },
  storyDrawTouchLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 9,
  },
  storyAudienceOptionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  storyAudienceIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f8efeb",
  },
  storyAudienceSub: {
    marginTop: 1,
    color: "#8a95a7",
    fontSize: 11,
  },
  storyAudienceManageBtn: {
    marginTop: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#f1e7e3",
    backgroundColor: "#fbf7f5",
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  storyAudienceManageIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#f6edea",
    alignItems: "center",
    justifyContent: "center",
  },
  storyAudienceManageTitle: {
    color: "#1f2937",
    fontSize: 13,
    fontWeight: "800",
  },
  storyAudienceManageSub: {
    marginTop: 2,
    color: "#8a95a7",
    fontSize: 11,
  },
  storyLocationInput: {
    marginTop: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#eadbd5",
    backgroundColor: "#fbf7f5",
    minHeight: 52,
    paddingHorizontal: 14,
    color: "#1f2937",
    fontSize: 15,
    fontWeight: "600",
  },
  storyLinkSecondaryInput: {
    marginTop: 10,
  },
  storyLocationPresetWrap: {
    marginTop: 14,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  storyLocationPresetChip: {
    minHeight: 34,
    borderRadius: 17,
    paddingHorizontal: 12,
    backgroundColor: "#f6edea",
    alignItems: "center",
    justifyContent: "center",
  },
  storyLocationPresetText: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "700",
  },
  storyLocationSaveBtn: {
    marginTop: 16,
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  storyLocationSaveText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  storyGridEmptyText: {
    marginTop: 12,
    color: "#64748b",
    fontSize: 13,
    textAlign: "center",
  },
  storyGridPickerList: {
    marginTop: 14,
    flexDirection: "row",
    gap: 12,
  },
  storyGridPickerCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#eadbd5",
    backgroundColor: "#fff8f6",
    padding: 12,
    alignItems: "center",
  },
  storyGridPickerCardActive: {
    borderColor: PRIMARY,
    backgroundColor: "#fdf0eb",
  },
  storyGridMiniFrame: {
    width: 94,
    height: 128,
    borderRadius: 16,
    backgroundColor: "#1f2937",
    overflow: "hidden",
    position: "relative",
  },
  storyGridMiniCell: {
    position: "absolute",
    padding: 2,
    backgroundColor: "transparent",
  },
  storyGridPickerLabel: {
    marginTop: 10,
    color: "#1f2937",
    fontSize: 12,
    fontWeight: "800",
  },
  storyModeWrap: {
    paddingTop: 0,
    alignItems: "center",
    width: "100%",
  },
  storyPreviewCard: {
    width: SCREEN.width,
    minHeight: Math.max(420, SCREEN.height * 0.66),
    borderRadius: 0,
    backgroundColor: "#F6F1EF",
    borderWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    paddingHorizontal: 20,
  },
  storyToolsTop: {
    position: "absolute",
    top: 12,
    right: 12,
    zIndex: 5,
  },
  storyToolBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  storyPreviewImg: {
    width: "100%",
    height: "100%",
  },
  storyIconCircle: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY,
    marginBottom: 18,
  },
  storyModeTitle: {
    color: "#1f2937",
    fontSize: 24,
    fontWeight: "800",
    textAlign: "center",
  },
  storyModeSub: {
    marginTop: 8,
    color: "#64748b",
    textAlign: "center",
    fontSize: 14,
  },
  storyDragTextWrap: {
    position: "absolute",
    left: STORY_TEXT_BASE_LEFT,
    top: STORY_TEXT_BASE_TOP,
    maxWidth: SCREEN.width - 64,
  },
  storyDragTextBubble: {
    borderRadius: 22,
    maxWidth: SCREEN.width - 92,
  },
  storyDragText: {
    fontSize: 34,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.22)",
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 2 },
  },
  storyPickBtn: {
    marginTop: 20,
    width: SCREEN.width - 36,
    backgroundColor: PRIMARY,
    height: 54,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  storyPickText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
  },
  storyCaptionInput: {
    width: "100%",
    marginTop: 12,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#efe5e1",
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    color: "#1f2937",
  },

  textTabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 16,
    marginTop: 10,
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
    borderColor: "#f1e1da",
  },
  textTabBtnActive: {
    borderColor: "#efc1ab",
    backgroundColor: "#fff0e7",
  },
  textTabText: { color: "#64748b", fontWeight: "700", fontSize: 14 },
  textTabTextActive: { color: PRIMARY },

  textIntroCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#efe3dc",
    backgroundColor: "#fffaf7",
    padding: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  textIntroCardBook: {
    backgroundColor: "#fffaf6",
    borderColor: "#ecdccf",
  },
  textIntroIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "#fff0e8",
    alignItems: "center",
    justifyContent: "center",
  },
  textIntroIconBook: {
    backgroundColor: "#fcecdf",
  },
  textIntroBody: {
    flex: 1,
  },
  textIntroTitle: {
    color: "#0f172a",
    fontSize: 18,
    fontWeight: "800",
  },
  textIntroSubtitle: {
    marginTop: 4,
    color: "#64748b",
    fontSize: 13,
    lineHeight: 20,
  },
  textFormSection: {
    marginTop: 14,
    gap: 12,
  },
  textFormSectionBook: {
    marginTop: 4,
    gap: 18,
  },
  topBarSpacer: {
    width: 22,
    height: 22,
  },
  formCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#efe7e2",
    backgroundColor: "#ffffff",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  bookFlatFormBlock: {
    borderWidth: 0,
    borderRadius: 0,
    backgroundColor: "transparent",
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  fieldLabel: {
    color: "#b97361",
    fontSize: 11,
    letterSpacing: 0.5,
    fontWeight: "700",
    marginBottom: 8,
  },
  bookFieldLabel: {
    color: "#111827",
    fontSize: 12,
    letterSpacing: 0.2,
    fontWeight: "800",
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
    paddingVertical: 12,
  },
  metaRow: { flexDirection: "row", alignItems: "stretch" },
  metaRowBook: {
    flexDirection: "column",
    gap: 18,
  },
  metaSpacerBook: {
    height: 0,
    width: 0,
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
    paddingHorizontal: 14,
  },
  privacyText: { color: "#0f172a", fontSize: 15, fontWeight: "600" },
  textareaHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  bookEditorHeader: {
    marginBottom: 8,
  },
  textareaCounter: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "700",
  },
  bookEditorToolbar: {
    marginBottom: 14,
    gap: 10,
  },
  poemAlignToolbar: {
    marginBottom: 12,
    gap: 8,
  },
  poemEditorToolbar: {
    marginBottom: 14,
    gap: 4,
  },
  poemChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingVertical: 2,
  },
  poemFontChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  poemFontChipActive: {
    borderColor: PRIMARY,
    backgroundColor: `${PRIMARY}12`,
  },
  poemFontChipText: {
    fontSize: 15,
    color: "#374151",
  },
  poemFontChipTextActive: {
    color: PRIMARY,
  },
  poemThemeChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "transparent",
  },
  poemThemeChipActive: {
    borderColor: PRIMARY,
  },
  poemThemeChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  bookEditorIconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  bookEditorIconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  bookEditorIconButtonActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  bookEditorIconButtonText: {
    color: "#111827",
    fontSize: 12,
    fontWeight: "700",
  },
  bookEditorIconButtonTextActive: {
    color: "#FFFFFF",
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
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 14,
  },
  bookSearchItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  bookSearchThumb: {
    width: 34,
    height: 48,
    borderRadius: 5,
    backgroundColor: "#F1E7E3",
  },
  bookSearchThumbEmpty: {
    width: 34,
    height: 48,
    borderRadius: 5,
    backgroundColor: "#F6EFEC",
    alignItems: "center",
    justifyContent: "center",
  },
  bookSearchTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1F2430",
  },
  bookSearchAuthor: {
    fontSize: 11,
    color: "#8A8F9C",
    marginTop: 1,
  },
  bookDetailsCard: {
    backgroundColor: "#FAF6F4",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F0E7E3",
    padding: 14,
    marginBottom: 12,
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
    justifyContent: "center",
  },
  bookDetailCoverImg: {
    width: "100%",
    height: "100%",
  },
  bookCoverHintMini: {
    fontSize: 9,
    fontWeight: "700",
    color: "#B6A29B",
    letterSpacing: 0.4,
  },
  bookManualToggle: {
    fontSize: 11,
    fontWeight: "700",
    color: PRIMARY,
  },
  bookCoverCamBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: `${PRIMARY}12`,
  },
  bookCoverCamText: {
    fontSize: 10,
    fontWeight: "800",
    color: PRIMARY,
  },
  bookMiniLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: `${PRIMARY}99`,
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  bookGenreSelect: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: `${PRIMARY}30`,
    paddingBottom: 5,
  },
  bookGenreText: {
    fontSize: 13,
    color: "#1F2430",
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
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.13,
    shadowRadius: 12,
    elevation: 12,
  },
  bookGenreMenuItem: {
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  bookGenreMenuText: {
    fontSize: 12.5,
    color: "#475569",
  },
  bookStatusChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F4F1EF",
    borderWidth: 1.5,
    borderColor: "#E8E0DC",
  },
  bookStatusChipActive: {
    backgroundColor: `${PRIMARY}12`,
    borderColor: `${PRIMARY}40`,
  },
  bookStatusChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94a3b8",
  },
  bookNoteToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
  },
  bookModeChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E8E0DC",
  },
  bookModeChipActive: {
    borderColor: PRIMARY,
    backgroundColor: `${PRIMARY}0E`,
  },
  bookModeChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748b",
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
    borderColor: "#E2E8F0",
  },
  bookFlagChipActive: {
    backgroundColor: `${PRIMARY}12`,
    borderColor: `${PRIMARY}30`,
  },
  bookFlagChipSpoiler: {
    backgroundColor: "#FFF7ED",
    borderColor: "#F59E0B",
  },
  bookFlagChipText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#64748b",
  },
  bookEditorPanelCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    padding: 12,
  },
  bookEditorControlGroup: {
    gap: 8,
  },
  bookEditorToolbarLabel: {
    color: "#111827",
    fontSize: 12,
    fontWeight: "800",
  },
  bookEditorControlRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  bookEditorIconOnlyRow: {
    flexDirection: "row",
    gap: 8,
  },
  bookEditorIconOnlyButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  bookEditorIconOnlyButtonActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  bookEditorSizeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bookEditorSizeButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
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
    paddingHorizontal: 12,
  },
  bookEditorSizeValueText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "800",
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
    backgroundColor: "#FFFFFF",
  },
  bookEditorToolbarChipActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  bookEditorToolbarChipText: {
    color: "#111827",
    fontSize: 12,
    fontWeight: "700",
  },
  bookEditorToolbarChipTextActive: {
    color: "#FFFFFF",
  },
  bookEditorColorRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  bookEditorColorSlider: {
    paddingRight: 8,
    gap: 10,
  },
  bookEditorColorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: "transparent",
  },
  bookEditorColorDotActive: {
    borderColor: "#111827",
  },
  bookEditorFontSlider: {
    paddingRight: 10,
    gap: 10,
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
    gap: 6,
  },
  bookEditorFontCardActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  bookEditorFontPreview: {
    color: "#111827",
    fontSize: 24,
    lineHeight: 28,
  },
  bookEditorFontPreviewActive: {
    color: "#FFFFFF",
  },
  bookEditorFontLabel: {
    color: "#111827",
    fontSize: 11,
    fontWeight: "700",
  },
  bookEditorFontLabelActive: {
    color: "#FFFFFF",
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
    lineHeight: 24,
  },
  bookEditorInput: {
    minHeight: 240,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 18,
    fontSize: 17,
    lineHeight: 28,
  },
  textareaHelper: {
    marginTop: 10,
    color: "#64748b",
    fontSize: 12,
    lineHeight: 18,
  },
  bookCoverHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  bookCoverHint: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "600",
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
    gap: 12,
  },
  bookCoverPickerIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(181,82,57,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  bookCoverPickerTextWrap: {
    flex: 1,
  },
  bookCoverPickerTitle: {
    color: "#1f2937",
    fontSize: 15,
    fontWeight: "700",
  },
  bookCoverPickerSub: {
    marginTop: 3,
    color: "#64748b",
    fontSize: 12,
  },
  bookCoverPreviewCard: {
    position: "relative",
    width: 132,
    height: 188,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#edd8d1",
    backgroundColor: "#f7efe9",
  },
  bookCoverPreviewImage: {
    width: "100%",
    height: "100%",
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
    justifyContent: "center",
  },
  bookCoverChangeBtn: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
  },
  bookCoverChangeText: {
    color: PRIMARY,
    fontSize: 13,
    fontWeight: "700",
  },
  editorCard: {
    marginTop: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#f0eceb",
    backgroundColor: "#fbfbfc",
    minHeight: 320,
    padding: 14,
  },
  textEditorPreviewCard: {
    overflow: "hidden",
  },
  textEditorPreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  textEditorPreviewBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.64)",
  },
  textEditorPreviewBadgeText: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "800",
  },
  textEditorPreviewActionText: {
    color: "#64748B",
    fontSize: 12,
    fontWeight: "700",
  },
  textEditorPreviewStage: {
    flex: 1,
    minHeight: 236,
    paddingTop: 18,
    justifyContent: "center",
  },
  textEditorPreviewBubble: {
    borderRadius: 22,
  },
  textEditorPreviewText: {
    color: "#FFFFFF",
  },
  textEditorPreviewPlaceholder: {
    color: "#94A3B8",
    fontSize: 15,
    lineHeight: 24,
    textAlign: "center",
    paddingHorizontal: 12,
  },
  voicePickBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
    backgroundColor: "#fff3ee",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  voicePickText: { color: PRIMARY, fontWeight: "600", flex: 1 },
  audioModeWrap: {
    alignItems: "center",
    paddingTop: 24,
    paddingBottom: 20,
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
    overflow: "visible",
  },
  audioPulseRing: {
    position: "absolute",
    width: 176,
    height: 176,
    borderRadius: 88,
    borderWidth: 12,
    borderColor: "rgba(231,121,54,0.20)",
    backgroundColor: "rgba(231,121,54,0.05)",
  },
  audioPulseRingSecondary: {
    position: "absolute",
    width: 204,
    height: 204,
    borderRadius: 102,
    borderWidth: 2,
    borderColor: "rgba(231,121,54,0.24)",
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
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  audioTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#1f2937",
    textAlign: "center",
  },
  audioSub: {
    marginTop: 8,
    fontSize: 14,
    color: "#64748b",
    textAlign: "center",
    marginBottom: 22,
  },
  audioRecordingTimerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff3ee",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 16,
  },
  audioRecordingTimerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#dc2626",
  },
  audioRecordingTimerText: {
    color: "#9a3412",
    fontSize: 13,
    fontWeight: "800",
  },
  audioTitleFieldWrap: {
    width: "100%",
    marginBottom: 12,
  },
  audioReadyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#f8f8f8",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  audioPreviewPlayBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  audioReadyText: {
    color: "#1f2937",
    fontWeight: "600",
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
    marginBottom: 10,
  },
  recordDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#fff",
  },
  audioRecordBtnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 18,
  },
  audioPickFileBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  audioPickFileText: {
    color: PRIMARY,
    fontWeight: "700",
  },
  canvasInput: {
    minHeight: 260,
    color: "#1f2937",
    fontSize: 17,
    lineHeight: 26,
  },

  mediaBlock: { marginTop: 16 },
  mediaTitle: {
    color: "#6b7280",
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 10,
  },
  imageRow: { marginTop: 0 },
  imageThumb: {
    width: 84,
    height: 84,
    borderRadius: 12,
    marginRight: 12,
    overflow: "hidden",
  },
  imageThumbImg: { width: "100%", height: "100%" },
  removeBtn: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
  },
  addThumb: {
    width: 84,
    height: 84,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#f0e5e0",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f8f1ee",
  },
  captionInput: {
    marginTop: 20,
    fontSize: 14,
    color: "#1f2937",
    minHeight: 80,
  },
  tagRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  tagPill: {
    backgroundColor: "#f6edea",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  tagText: { color: PRIMARY, fontWeight: "600" },
  optionRow: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  optionIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#f6edea",
    alignItems: "center",
    justifyContent: "center",
  },
  optionText: { color: "#1f2937", fontWeight: "600" },
  optionSub: { color: "#9ca3af", fontSize: 12, marginTop: 2 },
  musicActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  advanced: {
    marginTop: 30,
    textAlign: "center",
    color: PRIMARY,
    fontWeight: "600",
  },

  bottomPublishWrap: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 8,
    marginBottom: 12,
    borderTopWidth: 1,
    borderTopColor: "#f1e7e3",
    backgroundColor: "#fff",
  },
  bottomPublishBtn: {
    backgroundColor: PRIMARY,
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  bottomPublishText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
  },

  privacyOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.25)",
    justifyContent: "flex-end",
  },
  anonymousPromptOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.25)",
    justifyContent: "flex-end",
  },
  anonymousPromptSafeArea: {
    width: "100%",
  },
  bottomSheetSafeArea: {
    width: "100%",
  },
  privacyCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  anonymousPromptCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 18,
  },
  anonymousPromptIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#160F2A",
    marginBottom: 12,
  },
  anonymousPromptIcon: {
    width: 30,
    height: 30,
  },
  anonymousPromptTitle: {
    color: "#111827",
    textAlign: "center",
    fontSize: 18,
    fontFamily: "Roboto-Bold",
    marginBottom: 8,
  },
  anonymousPromptText: {
    color: "#6B7280",
    textAlign: "center",
    fontSize: 14,
    lineHeight: 21,
    fontFamily: "Roboto-Regular",
  },
  anonymousPromptActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  anonymousPromptSecondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9FAFB",
  },
  anonymousPromptSecondaryText: {
    color: "#374151",
    fontSize: 15,
    fontFamily: "Roboto-Bold",
  },
  anonymousPromptPrimaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY,
  },
  anonymousPromptPrimaryText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontFamily: "Roboto-Bold",
  },
  privacyOption: {
    paddingVertical: 13,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#f5f5f5",
  },
  privacyOptionText: {
    color: "#0f172a",
    fontSize: 15,
    fontWeight: "600",
  },
  optionsOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  centerOptionsOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.32)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  centerOptionsCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 26,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 14,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  centerOptionsTitle: {
    textAlign: "center",
    color: "#0F172A",
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 14,
  },
  optionsSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
  },
  optionsHandle: {
    width: 86,
    height: 8,
    borderRadius: 8,
    backgroundColor: "#e8d7d2",
    alignSelf: "center",
    marginBottom: 14,
  },
  optionsTitle: {
    textAlign: "center",
    color: PRIMARY,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 2.2,
    marginBottom: 14,
  },
  optionItem: {
    height: 86,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#eeded9",
    backgroundColor: "#fff",
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 12,
  },
  optionItemIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "#f8f8f8",
    alignItems: "center",
    justifyContent: "center",
  },
  optionItemText: {
    flex: 1,
    color: "#0f172a",
    fontSize: 18,
    fontWeight: "500",
  },
  cancelBtn: {
    marginTop: 8,
    height: 70,
    borderRadius: 16,
    backgroundColor: "#DFE6EF",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    color: "#1f3553",
    fontSize: 20,
    fontWeight: "500",
  },
  centerOptionsCloseBtn: {
    marginTop: 4,
    height: 50,
    borderRadius: 14,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  centerOptionsCloseText: {
    color: "#334155",
    fontSize: 15,
    fontWeight: "700",
  },
  textEditorScreen: {
    flex: 1,
    backgroundColor: "#151515",
  },
  textEditorBgImg: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  textEditorBgOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.46)",
  },
  textEditorLayer: {
    flex: 1,
    zIndex: 2,
  },
  textEditorTopRow: {
    paddingHorizontal: 14,
    paddingTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  textEditorIconBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(41,31,25,0.72)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  textEditorDoneTextBtn: {
    minHeight: 52,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  textEditorDoneInlineText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "800",
  },
  textEditorInputWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
    paddingBottom: 188,
  },
  textEditorInput: {
    width: "100%",
    color: "#fff",
    fontSize: 56,
    fontWeight: "700",
    textAlign: "center",
    minHeight: 120,
  },
  textEditorInputFilled: {
    alignSelf: "center",
    maxWidth: "94%",
    backgroundColor: "rgba(255,255,255,0.92)",
    color: "#111111",
    borderRadius: 24,
    overflow: "hidden",
    paddingHorizontal: 18,
    paddingVertical: 10,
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
    borderColor: "rgba(255,255,255,0.22)",
  },
  textEditorBottomDock: {
    position: "absolute",
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    gap: 12,
  },
  storyFontCarousel: {
    marginHorizontal: -16,
  },
  storyFontCarouselContent: {
    paddingHorizontal: 12,
    gap: 12,
  },
  storyFontChip: {
    minWidth: 136,
    height: 58,
    borderRadius: 18,
    backgroundColor: "rgba(22,22,22,0.54)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  storyFontChipActive: {
    backgroundColor: "#fff",
  },
  storyFontChipText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
  },
  storyFontChipTextActive: {
    color: "#0f172a",
  },
  storyTextToolRow: {
    height: 72,
    borderRadius: 20,
    backgroundColor: "rgba(44,37,34,0.88)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  storyTextToolBtn: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  storyTextToolAa: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "800",
  },
  storyTextColorStrip: {
    flex: 1,
  },
  storyTextColorStripContent: {
    alignItems: "center",
    gap: 8,
    paddingRight: 8,
  },
  colorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
  },
  colorDotActive: {
    borderWidth: 3,
    borderColor: "#ffffff",
  },
  storyTextQuickRow: {
    height: 56,
    borderRadius: 18,
    backgroundColor: "rgba(35,35,35,0.82)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
  },
  storyTextQuickBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  storyTextQuickDivider: {
    width: 1,
    height: 28,
    backgroundColor: "rgba(255,255,255,0.18)",
    marginHorizontal: 12,
  },
  storyTextQuickText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
});
