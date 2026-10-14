import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence, PanInfo } from "framer-motion";
import {
  X,
  ArrowLeft,
  Camera,
  Image,
  TextT,
  Microphone,
  Lightning,
  ArrowsClockwise,
  Timer,
  SmileySticker,
  Palette,
  MusicNote,
  PencilSimple,
  Sticker,
  At,
  DownloadSimple,
  Globe,
  Users,
  Star,
  Lock,
  CheckCircle,
  Check,
  Play,
  Pause,
  Stop,
  Faders,
  Trash,
  ArrowCounterClockwise,
  ArrowClockwise,
  Plus,
  MagnifyingGlass,
  MapPin,
  Clock,
  BookOpen,
  Question,
  ChartBar,
  Smiley,
  Ghost,
  Heart,
  Sparkle,
  Warning,
  WifiHigh,
  WifiNone,
  Spinner,
  DotsThree,
  Eye,
  Share,
  PlusCircle,
  Sliders,
} from "@phosphor-icons/react";

/* ─────────────────────────────────────────────────
   TYPES
───────────────────────────────────────────────── */
type StoryCreationStep =
  | "source"
  | "camera"
  | "gallery"
  | "media-preview"
  | "editor"
  | "text-tool"
  | "draw-tool"
  | "sticker-panel"
  | "mention-panel"
  | "close-friends"
  | "preview"
  | "uploading"
  | "success"
  | "error"
  | "discard"
  | "text-story"
  | "viewer"
  | "privacy";

type AudienceType = "everyone" | "followers" | "close-friends" | "only-me";

interface StoryElement {
  id: string;
  type: "text" | "sticker" | "mention" | "mood";
  content: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  color?: string;
  style?: string;
}

interface StoryCreationFlowProps {
  onClose: () => void;
  initialStep?: StoryCreationStep;
}

/* ─────────────────────────────────────────────────
   CONSTANTS / MOCK DATA
───────────────────────────────────────────────── */
const ACCENT = "hsl(17,68%,52%)";
const ACCENT_DARK = "hsl(17,68%,40%)";
const BG_WARM = "hsl(36,40%,97%)";

const TEXT_STYLES = [
  "Minimal",
  "Serif",
  "Kalın",
  "Yumuşak",
  "Daktilo",
  "Alıntı",
];
const TEXT_COLORS = [
  "#FFFFFF",
  "#1a1a2e",
  "hsl(17,68%,52%)",
  "#f5f0e8",
  "#8e8e9a",
  "#4a7c59",
];
const TEXT_BG_STYLES = [
  { id: "none", label: "Yok" },
  { id: "glass", label: "Cam" },
  { id: "solid", label: "Dolu" },
  { id: "white", label: "Beyaz" },
  { id: "beige", label: "Bej" },
  { id: "underline", label: "Alt çizgi" },
];

const BRUSH_TYPES = ["Kalem", "Fosforlu", "Yumuşak Fırça", "Işıltı", "Silgi"];
const BRUSH_COLORS = [
  "hsl(17,68%,52%)",
  "#FFFFFF",
  "#1a1a2e",
  "#f5f0e8",
  "#f9a8d4",
  "#4a7c59",
  "#93c5fd",
  "#fde047",
];

const STICKER_CATEGORIES = [
  { id: "duygu", label: "Duygu", icon: "😊" },
  { id: "gunluk", label: "Günlük", icon: "📓" },
  { id: "psikoloji", label: "Psikoloji", icon: "🧠" },
  { id: "golge", label: "Gölge", icon: "👻" },
  { id: "soru", label: "Soru", icon: "❓" },
  { id: "anket", label: "Anket", icon: "📊" },
  { id: "konum", label: "Konum", icon: "📍" },
  { id: "etiket", label: "Etiket", icon: "🏷️" },
  { id: "saat", label: "Saat", icon: "⏰" },
  { id: "kitap", label: "Kitap", icon: "📚" },
  { id: "ses", label: "Ses", icon: "🎵" },
];

const MOOD_STICKERS = [
  { emoji: "😌", label: "İyi" },
  { emoji: "😴", label: "Yorgun" },
  { emoji: "😰", label: "Kaygılı" },
  { emoji: "🧘", label: "Sakin" },
  { emoji: "🌱", label: "Umutlu" },
  { emoji: "💔", label: "Kırgın" },
  { emoji: "🙏", label: "Minnettar" },
  { emoji: "🤔", label: "Kararsız" },
];

const WELLNESS_STICKERS = [
  "Bugün kendime iyi geldim",
  "Nefes al",
  "Yavaşla",
  "Kendine nazik ol",
  "Şu an buradayım",
];

const GHOST_STICKERS = [
  { icon: "👻", label: "Anonim his" },
  { icon: "🌫️", label: "İç ses" },
  { icon: "💭", label: "Söyleyemediklerim" },
];

const INTERACTIVE_STICKERS = [
  { icon: "❓", label: "Soru Sor" },
  { icon: "📊", label: "Anket" },
  { icon: "💯", label: "Duygu Ölçeği" },
  { icon: "😄", label: "Emoji Slider" },
  { icon: "⭐", label: "Yakın Arkadaşlar" },
  { icon: "🗒️", label: "Terapi Notu" },
];

const PEOPLE = [
  {
    id: "1",
    name: "Dr. Arzu Yılmaz",
    handle: "@drazuyilmaz",
    type: "Uzman",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png",
  },
  {
    id: "2",
    name: "Deniz",
    handle: "@deniz_k",
    type: "Arkadaş",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
  },
  {
    id: "3",
    name: "Selin",
    handle: "@selin_m",
    type: "Arkadaş",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_2.png",
  },
  {
    id: "4",
    name: "Öz Şefkat Topluluğu",
    handle: "@ozsefkat",
    type: "Topluluk",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_5.png",
  },
  {
    id: "5",
    name: "Mindfulness",
    handle: "@mindfulness_tr",
    type: "Topluluk",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_4.png",
  },
];

const CLOSE_FRIENDS = [
  {
    id: "1",
    name: "Deniz",
    handle: "@deniz_k",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
  },
  {
    id: "2",
    name: "Selin",
    handle: "@selin_m",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_2.png",
  },
  {
    id: "3",
    name: "Dr. Arzu",
    handle: "@drazuyilmaz",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png",
  },
  {
    id: "4",
    name: "Mert K.",
    handle: "@mert_k",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_5.png",
  },
  {
    id: "5",
    name: "İrem",
    handle: "@irem_s",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_4.png",
  },
  {
    id: "6",
    name: "Ali",
    handle: "@ali_y",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
  },
];

const TEXT_TEMPLATES = [
  "Bugün içimden geçen…",
  "Bir şey yaz…",
  "Kendime not:",
  "Bu gün içimde bir ses vardı…",
];

const TEXT_STORY_TEMPLATES = [
  {
    id: "sakin",
    label: "Sakin",
    bg: "linear-gradient(135deg, hsl(36,40%,97%) 0%, hsl(17,35%,92%) 100%)",
    textColor: "#1a1a2e",
  },
  {
    id: "golge",
    label: "Gölge",
    bg: "linear-gradient(135deg, hsl(240,20%,12%) 0%, hsl(250,18%,20%) 100%)",
    textColor: "#e8e0f5",
  },
  {
    id: "gunluk",
    label: "Günlük",
    bg: "linear-gradient(135deg, hsl(36,55%,94%) 0%, hsl(17,55%,88%) 100%)",
    textColor: "#4a2e1a",
  },
  { id: "minimal", label: "Minimal", bg: "#ffffff", textColor: "#1a1a2e" },
  {
    id: "kitap",
    label: "Kitap",
    bg: "linear-gradient(160deg, hsl(36,30%,95%) 0%, hsl(30,25%,88%) 100%)",
    textColor: "#2a1a0e",
  },
  {
    id: "siir",
    label: "Şiir",
    bg: "linear-gradient(160deg, hsl(280,30%,92%) 0%, hsl(300,20%,86%) 100%)",
    textColor: "#2a0e2e",
  },
];

const GALLERY_IMAGES = [
  "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png",
  "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_2.png",
  "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
  "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_4.png",
  "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_5.png",
  "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png",
  "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_2.png",
  "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
  "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_4.png",
];

/* ─────────────────────────────────────────────────
   SHARED COMPONENTS
───────────────────────────────────────────────── */

function StatusBar({ dark = false }: { dark?: boolean }) {
  const c = dark ? "rgba(255,255,255,0.85)" : "hsl(220,12%,10%)";
  return (
    <div
      className="flex items-center justify-between px-5 pt-3 pb-1 select-none"
      style={{ color: c }}
    >
      <span className="text-[12px] font-semibold">9:41</span>
      <div className="flex items-center gap-1">
        <svg width="14" height="10" viewBox="0 0 14 10" fill="none">
          <rect
            x="0"
            y="6"
            width="2.5"
            height="4"
            rx="0.8"
            fill="currentColor"
          />
          <rect
            x="4"
            y="4"
            width="2.5"
            height="6"
            rx="0.8"
            fill="currentColor"
          />
          <rect
            x="8"
            y="1.5"
            width="2.5"
            height="8.5"
            rx="0.8"
            fill="currentColor"
          />
          <rect
            x="12"
            y="0"
            width="2"
            height="10"
            rx="0.8"
            fill="currentColor"
            opacity="0.3"
          />
        </svg>
        <svg width="14" height="10" viewBox="0 0 14 10" fill="none">
          <circle cx="7" cy="8.5" r="1.2" fill="currentColor" />
          <path
            d="M3.8 5.5A4.5 4.5 0 017 4.2c1.22 0 2.33.48 3.14 1.27"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
            opacity="0.55"
          />
          <path
            d="M1 2.8A8 8 0 017 0.5c2.5 0 4.74 1 6.34 2.6"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
            opacity="0.3"
          />
        </svg>
        <svg width="22" height="11" viewBox="0 0 22 11" fill="none">
          <rect
            x="0.5"
            y="0.5"
            width="19"
            height="10"
            rx="3"
            stroke="currentColor"
            strokeOpacity="0.35"
          />
          <rect
            x="2"
            y="2"
            width="15"
            height="7"
            rx="1.5"
            fill="currentColor"
          />
          <path
            d="M21 3.5v4a1.8 1.8 0 000-4Z"
            fill="currentColor"
            fillOpacity="0.4"
          />
        </svg>
      </div>
    </div>
  );
}

function BottomSheet({
  children,
  onClose,
  title,
  height = "auto",
}: {
  children: React.ReactNode;
  onClose?: () => void;
  title?: string;
  height?: string | number;
}) {
  return (
    <motion.div
      className="fixed inset-0 z-[200]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        className="absolute bottom-0 left-0 right-0 rounded-t-3xl overflow-hidden"
        style={{ background: "#fff", maxHeight: "90vh" }}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 28, stiffness: 300 }}
      >
        <div className="w-10 h-1 rounded-full bg-neutral-200 mx-auto mt-3 mb-1" />
        {title && (
          <div className="flex items-center justify-between px-5 py-3 border-b border-neutral-100">
            <h3 className="text-[16px] font-bold text-neutral-900">{title}</h3>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 hover:bg-neutral-200 transition"
              >
                <X size={16} weight="bold" className="text-neutral-600" />
              </button>
            )}
          </div>
        )}
        <div
          className="overflow-y-auto"
          style={{ maxHeight: height === "auto" ? "80vh" : height }}
        >
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 1 — SOURCE SELECTION
───────────────────────────────────────────────── */
function SourceSelectionScreen({
  onSelect,
  onClose,
}: {
  onSelect: (src: "camera" | "gallery" | "text-story" | "voice-story") => void;
  onClose: () => void;
}) {
  const sources = [
    {
      key: "camera" as const,
      icon: Camera,
      label: "Kamera",
      sub: "Anlık bir hikaye yakala",
      gradient:
        "linear-gradient(135deg, hsl(17,68%,52%) 0%, hsl(24,78%,58%) 100%)",
    },
    {
      key: "gallery" as const,
      icon: Image,
      label: "Galeriden Seç",
      sub: "Fotoğraf veya video seç",
      gradient:
        "linear-gradient(135deg, hsl(220,70%,58%) 0%, hsl(260,65%,62%) 100%)",
    },
    {
      key: "text-story" as const,
      icon: TextT,
      label: "Yazı Hikayesi",
      sub: "Sadece düşünceni paylaş",
      gradient:
        "linear-gradient(135deg, hsl(280,55%,58%) 0%, hsl(310,50%,62%) 100%)",
    },
  ];

  return (
    <div className="flex flex-col h-full" style={{ background: BG_WARM }}>
      <StatusBar />
      <div className="flex items-center justify-between px-5 pt-2 pb-4">
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm border border-neutral-100"
        >
          <X size={18} weight="bold" className="text-neutral-600" />
        </button>
        <h2 className="text-[17px] font-bold text-neutral-900">Hikaye Ekle</h2>
        <div className="w-9" />
      </div>

      <div className="flex-1 flex flex-col gap-3 px-5 pb-8">
        {sources.map(({ key, icon: Icon, label, sub, gradient }) => (
          <motion.button
            key={key}
            type="button"
            onClick={() => onSelect(key)}
            whileTap={{ scale: 0.97 }}
            className="flex items-center gap-4 rounded-2xl p-4 text-left bg-white shadow-sm border border-neutral-100"
            style={{ border: "1px solid hsl(220,13%,93%)" }}
          >
            <div
              className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl shadow-md"
              style={{ background: gradient }}
            >
              <Icon size={24} weight="duotone" className="text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-neutral-900">{label}</p>
              <p className="text-[13px] text-neutral-500 mt-0.5">{sub}</p>
            </div>
            <ArrowClockwise
              size={16}
              className="ml-auto text-neutral-300 flex-shrink-0"
              style={{ transform: "rotate(-90deg)" }}
            />
          </motion.button>
        ))}

        <div
          className="mt-2 rounded-2xl p-4 flex items-start gap-3"
          style={{
            background: "hsl(17,68%,96%)",
            border: "1px solid hsl(17,55%,88%)",
          }}
        >
          <Sparkle
            size={20}
            style={{ color: ACCENT, flexShrink: 0, marginTop: 1 }}
            weight="fill"
          />
          <p
            className="text-[13px] leading-relaxed"
            style={{ color: "hsl(17,50%,38%)" }}
          >
            Hikayeler 24 saat sonra otomatik olarak silinir. Yakın arkadaşlar
            ile özel paylaşabilirsin.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 2 — CAMERA VIEW
───────────────────────────────────────────────── */
function CameraScreen({
  onCapture,
  onOpenGallery,
  onClose,
}: {
  onCapture: () => void;
  onOpenGallery: () => void;
  onClose: () => void;
}) {
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [flash, setFlash] = useState(false);
  const [mode, setMode] = useState<
    "Fotoğraf" | "Video" | "Yazı" | "Ses" | "Şablon"
  >("Fotoğraf");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const captured = useRef(false);

  const modes = ["Fotoğraf", "Video", "Yazı", "Ses", "Şablon"] as const;

  function startRecord() {
    if (mode !== "Video") {
      captured.current = true;
      onCapture();
      return;
    }
    setRecording(true);
    timerRef.current = setInterval(() => {
      setRecordSecs((s) => {
        if (s >= 15) {
          stopRecord();
          return s;
        }
        return s + 1;
      });
    }, 1000);
  }

  function stopRecord() {
    if (timerRef.current) clearInterval(timerRef.current);
    setRecording(false);
    setRecordSecs(0);
    onCapture();
  }

  const fmt = (s: number) => `00:${String(s).padStart(2, "0")}`;

  return (
    <div className="relative flex flex-col h-full bg-black">
      {/* Camera preview */}
      <div className="absolute inset-0 overflow-hidden">
        <img
          src="https://c.animaapp.com/mot34a6qtW1DZD/img/ai_2.png"
          alt="Camera preview"
          className="w-full h-full object-cover opacity-80"
        />
        <div
          className="absolute inset-0"
          style={{ background: "rgba(0,0,0,0.15)" }}
        />
      </div>

      {/* Top bar */}
      <div className="relative z-10">
        <StatusBar dark />
        <div className="flex items-center justify-between px-4 pt-1 pb-3">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full"
            style={{
              background: "rgba(0,0,0,0.35)",
              backdropFilter: "blur(8px)",
            }}
          >
            <X size={20} weight="bold" className="text-white" />
          </button>

          {recording ? (
            <div
              className="flex items-center gap-2 rounded-full px-3 py-1.5"
              style={{
                background: "rgba(0,0,0,0.4)",
                backdropFilter: "blur(8px)",
              }}
            >
              <span
                className="h-2 w-2 rounded-full animate-pulse"
                style={{ background: "hsl(0,72%,55%)" }}
              />
              <span className="text-white text-[14px] font-mono font-bold">
                {fmt(recordSecs)}
              </span>
              <span className="text-white/60 text-[11px]">/ 15 sn</span>
            </div>
          ) : (
            <span className="text-white/70 text-[14px] font-semibold">
              Hikaye
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFlash(!flash)}
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{
                background: "rgba(0,0,0,0.35)",
                backdropFilter: "blur(8px)",
              }}
            >
              <Lightning
                size={20}
                weight={flash ? "fill" : "regular"}
                className="text-white"
              />
            </button>
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{
                background: "rgba(0,0,0,0.35)",
                backdropFilter: "blur(8px)",
              }}
            >
              <ArrowsClockwise size={18} weight="bold" className="text-white" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom controls */}
      <div className="relative z-10 mt-auto pb-10">
        {/* Mode carousel */}
        <div className="flex justify-center gap-5 mb-6">
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className="text-[13px] font-semibold transition"
              style={{
                color: mode === m ? ACCENT : "rgba(255,255,255,0.55)",
                textShadow:
                  mode === m ? "0 0 12px rgba(205,94,60,0.6)" : "none",
              }}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between px-10">
          {/* Gallery thumb */}
          <button
            type="button"
            onClick={onOpenGallery}
            className="h-14 w-14 rounded-2xl overflow-hidden border-2 border-white/40 shadow-lg"
          >
            <img
              src="https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png"
              alt="Son fotoğraf"
              className="w-full h-full object-cover"
            />
          </button>

          {/* Capture */}
          <motion.button
            type="button"
            onTapStart={startRecord}
            onTap={() => {
              if (mode === "Video" && recording) stopRecord();
            }}
            whileTap={{ scale: 0.93 }}
            className="relative flex h-20 w-20 items-center justify-center rounded-full"
          >
            {/* Outer ring */}
            <div className="absolute inset-0 rounded-full border-[3px] border-white/80" />
            {/* Recording arc */}
            {recording && (
              <svg className="absolute inset-0" viewBox="0 0 80 80">
                <circle
                  cx="40"
                  cy="40"
                  r="37"
                  fill="none"
                  stroke={ACCENT}
                  strokeWidth="4"
                  strokeDasharray={`${(recordSecs / 15) * 232} 232`}
                  strokeLinecap="round"
                  style={{
                    transform: "rotate(-90deg)",
                    transformOrigin: "center",
                  }}
                />
              </svg>
            )}
            {/* Inner button */}
            <div
              className="h-15 w-15 rounded-full transition-all"
              style={{
                width: recording ? 28 : 60,
                height: recording ? 28 : 60,
                borderRadius: recording ? 8 : 9999,
                background: recording ? "hsl(0,72%,55%)" : "white",
              }}
            />
          </motion.button>

          {/* Flip */}
          <button
            type="button"
            className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/40"
            style={{
              background: "rgba(0,0,0,0.35)",
              backdropFilter: "blur(8px)",
            }}
          >
            <ArrowsClockwise size={22} weight="bold" className="text-white" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 3 — GALLERY
───────────────────────────────────────────────── */
function GalleryScreen({
  onSelect,
  onClose,
}: {
  onSelect: (img: string) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [multiSelect, setMultiSelect] = useState(false);

  function toggle(img: string) {
    if (!multiSelect) {
      setSelected([img]);
      return;
    }
    setSelected((prev) =>
      prev.includes(img) ? prev.filter((i) => i !== img) : [...prev, img],
    );
  }

  return (
    <div className="flex flex-col h-full bg-white">
      <StatusBar />
      <div className="flex items-center justify-between px-5 pt-2 pb-3 border-b border-neutral-100">
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100"
        >
          <X size={18} weight="bold" className="text-neutral-600" />
        </button>
        <h2 className="text-[16px] font-bold">Galeriden Seç</h2>
        <button
          type="button"
          onClick={() => {
            if (selected.length > 0) onSelect(selected[0]);
          }}
          disabled={selected.length === 0}
          className="rounded-full px-4 py-1.5 text-[13px] font-bold text-white transition disabled:opacity-40"
          style={{ background: ACCENT }}
        >
          İleri
        </button>
      </div>

      {/* Album + multi select */}
      <div className="flex items-center justify-between px-5 py-2.5 border-b border-neutral-100">
        <button
          type="button"
          className="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-700"
        >
          <span>Son Fotoğraflar</span>
          <ArrowClockwise size={14} style={{ transform: "rotate(90deg)" }} />
        </button>
        <button
          type="button"
          onClick={() => setMultiSelect(!multiSelect)}
          className="text-[12px] font-semibold px-3 py-1 rounded-full transition"
          style={{
            background: multiSelect ? ACCENT : "hsl(220,12%,95%)",
            color: multiSelect ? "white" : "hsl(220,8%,36%)",
          }}
        >
          {multiSelect ? "Tekli Seç" : "Çoklu Seç"}
        </button>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto">
        <div className="grid grid-cols-3 gap-0.5 p-0.5">
          {GALLERY_IMAGES.map((img, i) => {
            const isSelected = selected.includes(img + i);
            const order = selected.indexOf(img + i) + 1;
            return (
              <motion.button
                key={i}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => toggle(img + i)}
                className="relative aspect-square overflow-hidden"
              >
                <img
                  src={img}
                  alt={`Galeri ${i}`}
                  className="w-full h-full object-cover"
                />
                {isSelected && (
                  <div
                    className="absolute inset-0"
                    style={{ border: `3px solid ${ACCENT}`, borderRadius: 4 }}
                  >
                    <div
                      className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full flex items-center justify-center text-white text-[11px] font-bold"
                      style={{ background: ACCENT }}
                    >
                      {multiSelect ? order : <Check size={12} weight="bold" />}
                    </div>
                  </div>
                )}
                {/* Video badge mock */}
                {i % 4 === 0 && (
                  <div
                    className="absolute bottom-1.5 right-1.5 flex items-center gap-0.5 rounded px-1 py-0.5"
                    style={{ background: "rgba(0,0,0,0.55)" }}
                  >
                    <Play size={8} weight="fill" className="text-white" />
                    <span className="text-[9px] text-white font-medium">
                      0:18
                    </span>
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Bottom */}
      {selected.length > 0 && (
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="px-5 py-4 border-t border-neutral-100 flex items-center justify-between"
        >
          <span className="text-[13px] text-neutral-500 font-medium">
            {selected.length} medya seçildi
          </span>
          <button
            type="button"
            onClick={() => onSelect(GALLERY_IMAGES[0])}
            className="rounded-full px-6 py-2.5 text-[14px] font-bold text-white"
            style={{ background: ACCENT }}
          >
            İleri
          </button>
        </motion.div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 4 — MEDIA PREVIEW
───────────────────────────────────────────────── */
function MediaPreviewScreen({
  image,
  onConfirm,
  onBack,
}: {
  image: string;
  onConfirm: () => void;
  onBack: () => void;
}) {
  return (
    <div className="flex flex-col h-full bg-black">
      <div className="relative z-10">
        <StatusBar dark />
        <div className="flex items-center justify-between px-4 pb-2">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-full"
            style={{
              background: "rgba(0,0,0,0.4)",
              backdropFilter: "blur(8px)",
            }}
          >
            <ArrowLeft size={20} weight="bold" className="text-white" />
          </button>
          <span className="text-white/80 font-semibold text-[14px]">
            Önizleme
          </span>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-full px-4 py-1.5 text-[13px] font-bold text-white"
            style={{ background: ACCENT }}
          >
            Düzenle
          </button>
        </div>
      </div>

      {/* Full image */}
      <div className="flex-1 relative overflow-hidden">
        <img
          src={image}
          alt="Seçilen medya"
          className="w-full h-full object-contain"
        />
      </div>

      {/* Bottom */}
      <div
        className="relative z-10 flex gap-3 px-5 pb-10 pt-4"
        style={{
          background:
            "linear-gradient(to top, rgba(0,0,0,0.7) 0%, transparent 100%)",
        }}
      >
        <button
          type="button"
          onClick={onBack}
          className="flex-1 rounded-2xl py-3 text-[14px] font-bold text-white border border-white/20"
        >
          Değiştir
        </button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onConfirm}
          className="flex-1 rounded-2xl py-3 text-[14px] font-bold text-white"
          style={{
            background: ACCENT,
            boxShadow: "0 4px 18px rgba(205,94,60,0.45)",
          }}
        >
          Hikayeye Ekle
        </motion.button>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 5 — STORY EDITOR
───────────────────────────────────────────────── */
function StoryEditorScreen({
  image,
  onShare,
  onOpenText,
  onOpenDraw,
  onOpenStickers,
  onOpenMention,
  onOpenAudience,
  onClose,
  elements,
}: {
  image: string;
  onShare: () => void;
  onOpenText: () => void;
  onOpenDraw: () => void;
  onOpenStickers: () => void;
  onOpenMention: () => void;
  onOpenAudience: () => void;
  onClose: () => void;
  elements: StoryElement[];
}) {
  const [showDeleteZone, setShowDeleteZone] = useState(false);

  return (
    <div className="relative flex flex-col h-full bg-black">
      {/* Background */}
      <div className="absolute inset-0">
        <img src={image} alt="Story" className="w-full h-full object-cover" />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, rgba(0,0,0,0.2) 0%, transparent 30%, transparent 70%, rgba(0,0,0,0.3) 100%)",
          }}
        />
      </div>

      {/* Top toolbar */}
      <div className="relative z-10">
        <StatusBar dark />
        <div className="flex items-center justify-between px-4 pb-2">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full"
            style={{
              background: "rgba(0,0,0,0.35)",
              backdropFilter: "blur(8px)",
            }}
          >
            <X size={20} weight="bold" className="text-white" />
          </button>
          <span className="text-white/70 text-[14px] font-semibold">
            Hikaye
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenText}
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{
                background: "rgba(0,0,0,0.35)",
                backdropFilter: "blur(8px)",
              }}
            >
              <TextT size={20} weight="bold" className="text-white" />
            </button>
            <button
              type="button"
              onClick={onOpenDraw}
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{
                background: "rgba(0,0,0,0.35)",
                backdropFilter: "blur(8px)",
              }}
            >
              <PencilSimple size={20} weight="bold" className="text-white" />
            </button>
            <button
              type="button"
              onClick={onOpenStickers}
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{
                background: "rgba(0,0,0,0.35)",
                backdropFilter: "blur(8px)",
              }}
            >
              <SmileySticker size={20} weight="bold" className="text-white" />
            </button>
            <button
              type="button"
              onClick={onOpenMention}
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{
                background: "rgba(0,0,0,0.35)",
                backdropFilter: "blur(8px)",
              }}
            >
              <At size={20} weight="bold" className="text-white" />
            </button>
          </div>
        </div>
      </div>

      {/* Canvas elements */}
      <div className="relative z-10 flex-1 pointer-events-none">
        {elements.map((el) => (
          <motion.div
            key={el.id}
            className="absolute pointer-events-auto cursor-grab"
            style={{
              left: el.x,
              top: el.y,
              transform: `scale(${el.scale}) rotate(${el.rotation}deg)`,
            }}
            drag
            whileDrag={{ scale: el.scale * 1.05 }}
            onDragStart={() => setShowDeleteZone(true)}
            onDragEnd={() => setShowDeleteZone(false)}
          >
            {el.type === "text" && (
              <div
                className="px-3 py-1.5 rounded-xl text-[16px] font-bold"
                style={{
                  background: "rgba(0,0,0,0.45)",
                  backdropFilter: "blur(8px)",
                  color: el.color || "#fff",
                }}
              >
                {el.content}
              </div>
            )}
            {(el.type === "sticker" || el.type === "mood") && (
              <div className="text-3xl">{el.content}</div>
            )}
            {el.type === "mention" && (
              <div
                className="px-3 py-1.5 rounded-full text-[13px] font-bold text-white"
                style={{
                  background: "rgba(205,94,60,0.75)",
                  backdropFilter: "blur(8px)",
                }}
              >
                {el.content}
              </div>
            )}
          </motion.div>
        ))}
      </div>

      {/* Delete zone */}
      <AnimatePresence>
        {showDeleteZone && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full px-5 py-3"
            style={{
              background: "rgba(200,40,40,0.8)",
              backdropFilter: "blur(12px)",
            }}
          >
            <Trash size={18} className="text-white" weight="fill" />
            <span className="text-white text-[13px] font-semibold">Sil</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom: audience + share */}
      <div className="relative z-10 flex items-center justify-between px-4 pb-10 mt-auto">
        <motion.button
          type="button"
          onClick={onOpenAudience}
          whileTap={{ scale: 0.96 }}
          className="flex items-center gap-2 rounded-full px-4 py-2 text-white font-semibold text-[13px]"
          style={{
            background: "rgba(0,0,0,0.35)",
            backdropFilter: "blur(12px)",
            border: "1px solid rgba(255,255,255,0.2)",
          }}
        >
          <Users size={16} weight="fill" />
          Herkese Açık
        </motion.button>

        <motion.button
          type="button"
          onClick={onShare}
          whileTap={{ scale: 0.96 }}
          className="flex items-center gap-2.5 rounded-full px-6 py-3 text-white font-bold text-[14px] shadow-xl"
          style={{
            background: ACCENT,
            boxShadow: "0 4px 20px rgba(205,94,60,0.55)",
          }}
        >
          <Share size={18} weight="fill" />
          Hikayeni Paylaş
        </motion.button>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 6 — TEXT OVERLAY TOOL
───────────────────────────────────────────────── */
function TextOverlayTool({
  onAdd,
  onClose,
}: {
  onAdd: (text: string, color: string, style: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [selectedStyle, setSelectedStyle] = useState("Minimal");
  const [selectedColor, setSelectedColor] = useState("#FFFFFF");
  const [selectedBg, setSelectedBg] = useState("glass");
  const [showCrisisHint, setShowCrisisHint] = useState(false);

  const crisisWords = ["intihar", "ölmek", "kendime zarar", "dayanamıyorum"];

  function handleTextChange(val: string) {
    setText(val);
    const lower = val.toLowerCase();
    setShowCrisisHint(crisisWords.some((w) => lower.includes(w)));
  }

  return (
    <div
      className="absolute inset-0 z-30 flex flex-col"
      style={{ background: "rgba(0,0,0,0.88)" }}
    >
      <StatusBar dark />

      {/* Top toolbar */}
      <div className="flex items-center justify-between px-4 py-2">
        <button
          type="button"
          onClick={onClose}
          className="text-white/70 text-[14px] font-semibold"
        >
          İptal
        </button>
        <div className="flex gap-2">
          {TEXT_STYLES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSelectedStyle(s)}
              className="text-[12px] font-semibold transition px-2 py-0.5 rounded-full"
              style={{
                color: selectedStyle === s ? ACCENT : "rgba(255,255,255,0.5)",
                background:
                  selectedStyle === s ? "rgba(205,94,60,0.18)" : "transparent",
              }}
            >
              {s}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            if (text.trim()) onAdd(text, selectedColor, selectedStyle);
          }}
          className="text-[14px] font-bold"
          style={{ color: ACCENT }}
        >
          Ekle
        </button>
      </div>

      {/* Text input area */}
      <div className="flex-1 flex items-center justify-center px-8 relative">
        <div
          className="w-full rounded-2xl overflow-hidden"
          style={{
            background:
              selectedBg === "none"
                ? "transparent"
                : selectedBg === "glass"
                  ? "rgba(255,255,255,0.12)"
                  : selectedBg === "solid"
                    ? ACCENT
                    : selectedBg === "white"
                      ? "rgba(255,255,255,0.85)"
                      : selectedBg === "beige"
                        ? "rgba(245,240,232,0.75)"
                        : "transparent",
            backdropFilter: selectedBg === "glass" ? "blur(8px)" : "none",
            padding: selectedBg !== "none" ? "12px 16px" : "0",
          }}
        >
          <textarea
            autoFocus
            value={text}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder="Bir şey yaz…"
            rows={3}
            className="w-full bg-transparent resize-none text-center text-[20px] font-bold leading-snug outline-none placeholder:opacity-40"
            style={{
              color: selectedColor,
              fontFamily:
                selectedStyle === "Serif"
                  ? "var(--font-serif)"
                  : selectedStyle === "Daktilo"
                    ? "var(--font-mono)"
                    : "var(--font-sans)",
            }}
          />
        </div>

        {/* Crisis hint */}
        <AnimatePresence>
          {showCrisisHint && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="absolute bottom-4 left-4 right-4 rounded-2xl p-3 flex items-start gap-2"
              style={{
                background: "rgba(205,94,60,0.18)",
                border: "1px solid rgba(205,94,60,0.3)",
              }}
            >
              <Heart
                size={16}
                weight="fill"
                style={{ color: ACCENT, flexShrink: 0, marginTop: 1 }}
              />
              <p className="text-[12px] text-white/80 leading-relaxed">
                Zor bir şey paylaşıyor olabilirsin. İstersen destek kaynaklarına
                da ulaşabilirsin.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Color row */}
      <div className="px-4 pb-2">
        <div className="flex justify-center gap-3 mb-3">
          {TEXT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setSelectedColor(c)}
              className="h-8 w-8 rounded-full border-2 transition"
              style={{
                background: c,
                borderColor:
                  selectedColor === c ? "white" : "rgba(255,255,255,0.2)",
                transform: selectedColor === c ? "scale(1.2)" : "scale(1)",
              }}
            />
          ))}
        </div>

        {/* BG style row */}
        <div className="flex justify-center gap-2 pb-2">
          {TEXT_BG_STYLES.map((bg) => (
            <button
              key={bg.id}
              type="button"
              onClick={() => setSelectedBg(bg.id)}
              className="rounded-full px-3 py-1 text-[11px] font-semibold transition"
              style={{
                background:
                  selectedBg === bg.id ? ACCENT : "rgba(255,255,255,0.1)",
                color: "white",
              }}
            >
              {bg.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 7 — DRAW TOOL
───────────────────────────────────────────────── */
function DrawToolScreen({ onClose }: { onClose: () => void }) {
  const [selectedBrush, setSelectedBrush] = useState("Kalem");
  const [selectedColor, setSelectedColor] = useState(ACCENT);
  const [brushSize, setBrushSize] = useState(4);
  const [strokes, setStrokes] = useState(0);

  return (
    <div
      className="absolute inset-0 z-30 flex flex-col"
      style={{ background: "rgba(0,0,0,0.8)" }}
    >
      {/* Top */}
      <StatusBar dark />
      <div className="flex items-center justify-between px-4 py-2">
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full"
          style={{ background: "rgba(255,255,255,0.1)" }}
        >
          <ArrowLeft size={18} weight="bold" className="text-white" />
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStrokes(Math.max(0, strokes - 1))}
            className="flex h-9 w-9 items-center justify-center rounded-full transition"
            style={{
              background:
                strokes > 0
                  ? "rgba(255,255,255,0.15)"
                  : "rgba(255,255,255,0.05)",
              opacity: strokes > 0 ? 1 : 0.4,
            }}
          >
            <ArrowCounterClockwise
              size={16}
              weight="bold"
              className="text-white"
            />
          </button>
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-full"
            style={{ background: "rgba(255,255,255,0.08)", opacity: 0.4 }}
          >
            <ArrowClockwise size={16} weight="bold" className="text-white" />
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full px-4 py-1.5 text-[13px] font-bold text-white"
          style={{ background: ACCENT }}
        >
          Bitti
        </button>
      </div>

      {/* Canvas area */}
      <div className="flex-1 relative">
        <div
          className="absolute inset-4 rounded-2xl flex items-center justify-center"
          style={{
            background: "rgba(255,255,255,0.04)",
            border: "1px dashed rgba(255,255,255,0.12)",
          }}
        >
          <div className="text-center">
            <PencilSimple size={32} className="text-white/20 mx-auto mb-2" />
            <p className="text-white/25 text-[13px]">
              Parmağınla çizmeye başla
            </p>
          </div>
        </div>
      </div>

      {/* Bottom toolbar */}
      <div className="px-4 pb-10">
        {/* Brush size */}
        <div className="mb-4 px-2">
          <div className="flex items-center gap-3">
            <div className="h-[3px] w-4 rounded-full bg-white/60" />
            <input
              type="range"
              min={1}
              max={20}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="flex-1 accent-[hsl(17,68%,52%)]"
            />
            <div className="h-[10px] w-[10px] rounded-full bg-white/60" />
          </div>
        </div>

        {/* Brush types */}
        <div className="flex justify-center gap-2 mb-4">
          {BRUSH_TYPES.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setSelectedBrush(b)}
              className="rounded-full px-3 py-1.5 text-[11px] font-semibold transition"
              style={{
                background:
                  selectedBrush === b ? ACCENT : "rgba(255,255,255,0.1)",
                color: "white",
              }}
            >
              {b}
            </button>
          ))}
        </div>

        {/* Colors */}
        <div className="flex justify-center gap-3">
          {BRUSH_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setSelectedColor(c)}
              className="rounded-full border-2 transition"
              style={{
                width: selectedColor === c ? 34 : 28,
                height: selectedColor === c ? 34 : 28,
                background: c,
                borderColor:
                  selectedColor === c ? "white" : "rgba(255,255,255,0.15)",
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 8 — STICKER PANEL
───────────────────────────────────────────────── */
function StickerPanel({
  onAdd,
  onClose,
}: {
  onAdd: (sticker: string) => void;
  onClose: () => void;
}) {
  const [activeCat, setActiveCat] = useState("duygu");
  const [search, setSearch] = useState("");

  return (
    <BottomSheet onClose={onClose} title="Çıkartmalar">
      {/* Search */}
      <div className="px-4 py-2">
        <div
          className="flex items-center gap-2 rounded-2xl px-3 py-2.5"
          style={{
            background: "hsl(220,12%,96%)",
            border: "1px solid hsl(220,12%,91%)",
          }}
        >
          <MagnifyingGlass size={16} className="text-neutral-400" />
          <input
            type="text"
            placeholder="Çıkartma ara"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 bg-transparent text-[14px] outline-none text-neutral-700 placeholder:text-neutral-400"
          />
        </div>
      </div>

      {/* Category chips */}
      <div
        className="flex gap-2 overflow-x-auto px-4 pb-3"
        style={{ scrollbarWidth: "none" }}
      >
        {STICKER_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCat(cat.id)}
            className="flex-shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition"
            style={{
              background: activeCat === cat.id ? ACCENT : "hsl(220,12%,95%)",
              color: activeCat === cat.id ? "white" : "hsl(220,8%,36%)",
            }}
          >
            <span>{cat.icon}</span>
            <span>{cat.label}</span>
          </button>
        ))}
      </div>

      {/* Sticker grid */}
      <div className="px-4 pb-6">
        {activeCat === "duygu" && (
          <>
            <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400 mb-3">
              Ruh Hali
            </p>
            <div className="grid grid-cols-4 gap-3 mb-4">
              {MOOD_STICKERS.map((s) => (
                <motion.button
                  key={s.label}
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={() => {
                    onAdd(s.emoji);
                    onClose();
                  }}
                  className="flex flex-col items-center gap-1.5 rounded-2xl py-3 px-1"
                  style={{
                    background: "hsl(220,12%,97%)",
                    border: "1px solid hsl(220,12%,92%)",
                  }}
                >
                  <span className="text-3xl">{s.emoji}</span>
                  <span className="text-[10px] font-medium text-neutral-500">
                    {s.label}
                  </span>
                </motion.button>
              ))}
            </div>

            <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400 mb-3">
              Dayanıklılık
            </p>
            <div className="flex flex-col gap-2 mb-4">
              {WELLNESS_STICKERS.map((s) => (
                <motion.button
                  key={s}
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    onAdd(s);
                    onClose();
                  }}
                  className="flex items-center gap-3 rounded-2xl px-4 py-3 text-left"
                  style={{
                    background:
                      "linear-gradient(135deg, hsl(17,68%,96%) 0%, hsl(36,55%,94%) 100%)",
                    border: "1px solid hsl(17,55%,88%)",
                  }}
                >
                  <Sparkle
                    size={16}
                    style={{ color: ACCENT, flexShrink: 0 }}
                    weight="fill"
                  />
                  <span
                    className="text-[13px] font-semibold"
                    style={{ color: "hsl(17,40%,30%)" }}
                  >
                    {s}
                  </span>
                </motion.button>
              ))}
            </div>
          </>
        )}

        {activeCat === "golge" && (
          <>
            <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400 mb-3">
              Gölge
            </p>
            <div className="grid grid-cols-3 gap-3">
              {GHOST_STICKERS.map((s) => (
                <motion.button
                  key={s.label}
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={() => {
                    onAdd(s.icon);
                    onClose();
                  }}
                  className="flex flex-col items-center gap-2 rounded-2xl py-4 px-2"
                  style={{
                    background: "hsl(240,20%,14%)",
                    border: "1px solid hsl(240,15%,25%)",
                  }}
                >
                  <span className="text-3xl">{s.icon}</span>
                  <span className="text-[11px] font-medium text-white/60">
                    {s.label}
                  </span>
                </motion.button>
              ))}
            </div>
          </>
        )}

        {activeCat !== "duygu" && activeCat !== "golge" && (
          <>
            <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400 mb-3">
              Etkileşimli
            </p>
            <div className="grid grid-cols-3 gap-3">
              {INTERACTIVE_STICKERS.map((s) => (
                <motion.button
                  key={s.label}
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={() => {
                    onAdd(s.icon);
                    onClose();
                  }}
                  className="flex flex-col items-center gap-2 rounded-2xl py-4 px-2"
                  style={{
                    background: "hsl(220,12%,97%)",
                    border: "1px solid hsl(220,12%,92%)",
                  }}
                >
                  <span className="text-3xl">{s.icon}</span>
                  <span className="text-[11px] font-medium text-neutral-500">
                    {s.label}
                  </span>
                </motion.button>
              ))}
            </div>
          </>
        )}
      </div>
    </BottomSheet>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 9 — MENTION PANEL
───────────────────────────────────────────────── */
function MentionPanel({
  onMention,
  onClose,
}: {
  onMention: (handle: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const filtered = PEOPLE.filter(
    (p) =>
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      p.handle.includes(query),
  );

  return (
    <BottomSheet onClose={onClose} title="Kişi Etiketle">
      <div className="px-4 py-2">
        <div
          className="flex items-center gap-2 rounded-2xl px-3 py-2.5 mb-4"
          style={{
            background: "hsl(220,12%,96%)",
            border: "1px solid hsl(220,12%,91%)",
          }}
        >
          <MagnifyingGlass size={16} className="text-neutral-400" />
          <input
            autoFocus
            type="text"
            placeholder="Kişi, uzman veya topluluk ara"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-[14px] outline-none text-neutral-700 placeholder:text-neutral-400"
          />
        </div>

        <div className="flex flex-col">
          {filtered.map((person) => (
            <motion.button
              key={person.id}
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                onMention(person.handle);
                onClose();
              }}
              className="flex items-center gap-3 py-3 border-b border-neutral-50 last:border-0"
            >
              <img
                src={person.image}
                alt={person.name}
                className="h-11 w-11 rounded-full object-cover flex-shrink-0"
              />
              <div className="flex-1 min-w-0 text-left">
                <p className="text-[14px] font-semibold text-neutral-900">
                  {person.name}
                </p>
                <p className="text-[12px] text-neutral-400">{person.handle}</p>
              </div>
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white flex-shrink-0"
                style={{
                  background:
                    person.type === "Uzman"
                      ? "hsl(152,52%,40%)"
                      : person.type === "Topluluk"
                        ? "hsl(220,65%,55%)"
                        : ACCENT,
                }}
              >
                {person.type}
              </span>
            </motion.button>
          ))}
        </div>
      </div>
      <div className="h-6" />
    </BottomSheet>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 10 — AUDIENCE SELECTION
───────────────────────────────────────────────── */
function AudienceSheet({
  selected,
  onSelect,
  onClose,
  onOpenCloseFriends,
}: {
  selected: AudienceType;
  onSelect: (a: AudienceType) => void;
  onClose: () => void;
  onOpenCloseFriends: () => void;
}) {
  const options: {
    key: AudienceType;
    label: string;
    sub: string;
    icon: React.ElementType;
    color: string;
  }[] = [
    {
      key: "everyone",
      label: "Herkes",
      sub: "Profilini görebilen herkes hikayeni izleyebilir.",
      icon: Globe,
      color: "hsl(220,65%,55%)",
    },
    {
      key: "followers",
      label: "Takipçilerim",
      sub: "Seni takip eden kişiler görebilir.",
      icon: Users,
      color: ACCENT,
    },
    {
      key: "close-friends",
      label: "Yakın Arkadaşlar",
      sub: "Sadece seçtiğin kişiler görebilir.",
      icon: Star,
      color: "hsl(38,80%,52%)",
    },
    {
      key: "only-me",
      label: "Sadece Ben",
      sub: "Hikayeyi taslak gibi sakla.",
      icon: Lock,
      color: "hsl(152,52%,40%)",
    },
  ];

  return (
    <BottomSheet title="Kimler görebilsin?" onClose={onClose}>
      <div className="flex flex-col gap-2 px-4 py-3">
        {options.map(({ key, label, sub, icon: Icon, color }) => (
          <motion.button
            key={key}
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              onSelect(key);
              if (key === "close-friends") {
                onClose();
                onOpenCloseFriends();
              } else onClose();
            }}
            className="flex items-center gap-3 rounded-2xl p-4 text-left transition"
            style={{
              border:
                selected === key
                  ? `2px solid ${color}`
                  : "1px solid hsl(220,12%,93%)",
              background: selected === key ? `${color}0d` : "white",
            }}
          >
            <div
              className="h-11 w-11 flex-shrink-0 flex items-center justify-center rounded-2xl"
              style={{ background: `${color}18` }}
            >
              <Icon size={22} weight="fill" style={{ color }} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold text-neutral-900">{label}</p>
              <p className="text-[12px] text-neutral-500 mt-0.5 leading-snug">
                {sub}
              </p>
            </div>
            {selected === key && (
              <CheckCircle
                size={20}
                weight="fill"
                style={{ color, flexShrink: 0 }}
              />
            )}
          </motion.button>
        ))}

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={onClose}
          className="mt-1 rounded-2xl py-3.5 text-[14px] font-bold text-white"
          style={{ background: ACCENT }}
        >
          Seçimi Onayla
        </motion.button>

        <div className="h-2" />
      </div>
    </BottomSheet>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 11 — CLOSE FRIENDS
───────────────────────────────────────────────── */
function CloseFriendsScreen({
  onBack,
  onShare,
}: {
  onBack: () => void;
  onShare: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  const filtered = CLOSE_FRIENDS.filter((p) =>
    p.name.toLowerCase().includes(query.toLowerCase()),
  );

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  return (
    <div className="flex flex-col h-full bg-white">
      <StatusBar />
      <div className="flex items-center justify-between px-5 pt-2 pb-3 border-b border-neutral-100">
        <button
          type="button"
          onClick={onBack}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100"
        >
          <ArrowLeft size={18} weight="bold" className="text-neutral-600" />
        </button>
        <h2 className="text-[16px] font-bold">Yakın Arkadaşlar</h2>
        <button
          type="button"
          onClick={onBack}
          className="text-[14px] font-bold"
          style={{ color: ACCENT }}
        >
          Bitti
        </button>
      </div>

      {/* Search */}
      <div className="px-5 py-3">
        <div
          className="flex items-center gap-2 rounded-2xl px-3 py-2.5"
          style={{
            background: "hsl(220,12%,96%)",
            border: "1px solid hsl(220,12%,91%)",
          }}
        >
          <MagnifyingGlass size={16} className="text-neutral-400" />
          <input
            type="text"
            placeholder="Kişi ara"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-[14px] outline-none text-neutral-700 placeholder:text-neutral-400"
          />
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-5">
        {filtered.map((person) => {
          const isSel = selected.includes(person.id);
          return (
            <motion.button
              key={person.id}
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => toggle(person.id)}
              className="flex items-center gap-3 py-3 w-full border-b border-neutral-50 last:border-0"
            >
              <div className="relative">
                <img
                  src={person.image}
                  alt={person.name}
                  className="h-12 w-12 rounded-full object-cover"
                />
                {isSel && (
                  <div
                    className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full flex items-center justify-center"
                    style={{ background: ACCENT, border: "2px solid white" }}
                  >
                    <Check size={10} weight="bold" className="text-white" />
                  </div>
                )}
              </div>
              <div className="flex-1 text-left">
                <p className="text-[14px] font-semibold text-neutral-900">
                  {person.name}
                </p>
                <p className="text-[12px] text-neutral-400">{person.handle}</p>
              </div>
              <div
                className="h-6 w-6 rounded-full border-2 flex items-center justify-center transition"
                style={{
                  borderColor: isSel ? ACCENT : "hsl(220,12%,80%)",
                  background: isSel ? ACCENT : "transparent",
                }}
              >
                {isSel && (
                  <Check size={12} weight="bold" className="text-white" />
                )}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-neutral-100">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[13px] text-neutral-500">
            {selected.length > 0
              ? `${selected.length} kişi seçildi`
              : "Henüz seçim yapılmadı"}
          </p>
          <p className="text-[11px] text-neutral-400">
            Listeni sadece sen görebilirsin
          </p>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onShare}
          disabled={selected.length === 0}
          className="w-full rounded-2xl py-3.5 text-[14px] font-bold text-white transition disabled:opacity-40"
          style={{ background: ACCENT }}
        >
          Yakın Arkadaşlara Paylaş
        </motion.button>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 12 — STORY PREVIEW
───────────────────────────────────────────────── */
function StoryPreviewScreen({
  image,
  audience,
  elements,
  onBack,
  onShare,
  onSaveDraft,
}: {
  image: string;
  audience: AudienceType;
  elements: StoryElement[];
  onBack: () => void;
  onShare: () => void;
  onSaveDraft: () => void;
}) {
  const audienceLabel: Record<AudienceType, { label: string; color: string }> =
    {
      everyone: { label: "Herkes", color: "hsl(220,65%,55%)" },
      followers: { label: "Takipçilerim", color: ACCENT },
      "close-friends": { label: "Yakın Arkadaşlar", color: "hsl(38,80%,52%)" },
      "only-me": { label: "Sadece Ben", color: "hsl(152,52%,40%)" },
    };
  const aud = audienceLabel[audience];
  const taggedCount = elements.filter((e) => e.type === "mention").length;
  const stickerCount = elements.filter((e) => e.type === "sticker").length;

  return (
    <div className="flex flex-col h-full bg-black">
      {/* Story preview */}
      <div className="relative flex-1 overflow-hidden">
        <img
          src={image}
          alt="Story önizleme"
          className="w-full h-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, rgba(0,0,0,0.15) 0%, transparent 20%, transparent 75%, rgba(0,0,0,0.4) 100%)",
          }}
        />

        {/* Progress bar */}
        <div className="absolute top-0 left-0 right-0 z-10">
          <StatusBar dark />
          <div className="px-3 mt-1">
            <div
              className="h-1 rounded-full overflow-hidden"
              style={{ background: "rgba(255,255,255,0.25)" }}
            >
              <motion.div
                className="h-full rounded-full"
                style={{ background: "white" }}
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: 8, ease: "linear" }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between px-4 mt-2">
            <button
              type="button"
              onClick={onBack}
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{
                background: "rgba(0,0,0,0.35)",
                backdropFilter: "blur(8px)",
              }}
            >
              <ArrowLeft size={18} weight="bold" className="text-white" />
            </button>
            <span className="text-white/70 text-[14px] font-semibold">
              Önizleme
            </span>
            <div className="w-10" />
          </div>
        </div>

        {/* Canvas elements */}
        {elements.map((el) => (
          <div
            key={el.id}
            className="absolute"
            style={{
              left: el.x,
              top: el.y,
              transform: `scale(${el.scale}) rotate(${el.rotation}deg)`,
            }}
          >
            {el.type === "text" && (
              <div
                className="px-3 py-1.5 rounded-xl text-[16px] font-bold"
                style={{
                  background: "rgba(0,0,0,0.45)",
                  backdropFilter: "blur(8px)",
                  color: el.color || "#fff",
                }}
              >
                {el.content}
              </div>
            )}
            {(el.type === "sticker" || el.type === "mood") && (
              <div className="text-3xl">{el.content}</div>
            )}
            {el.type === "mention" && (
              <div
                className="px-3 py-1.5 rounded-full text-[13px] font-bold text-white"
                style={{
                  background: "rgba(205,94,60,0.75)",
                  backdropFilter: "blur(8px)",
                }}
              >
                {el.content}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Bottom */}
      <div
        className="relative z-10 px-5 py-4 flex flex-col gap-3"
        style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(12px)" }}
      >
        {/* Meta info */}
        <div className="flex items-center gap-3 flex-wrap">
          <div
            className="flex items-center gap-1.5 rounded-full px-3 py-1"
            style={{
              background: `${aud.color}25`,
              border: `1px solid ${aud.color}40`,
            }}
          >
            <Globe size={12} style={{ color: aud.color }} weight="fill" />
            <span
              className="text-[11px] font-bold"
              style={{ color: aud.color }}
            >
              {aud.label}
            </span>
          </div>
          {taggedCount > 0 && (
            <span className="text-[11px] text-white/60">
              {taggedCount} kişi etiketlendi
            </span>
          )}
          {stickerCount > 0 && (
            <span className="text-[11px] text-white/60">
              {stickerCount} çıkartma eklendi
            </span>
          )}
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onShare}
          className="w-full flex items-center justify-center gap-2 rounded-2xl py-4 text-[15px] font-bold text-white"
          style={{
            background: ACCENT,
            boxShadow: "0 4px 20px rgba(205,94,60,0.5)",
          }}
        >
          <Share size={18} weight="fill" />
          Hikayeni Paylaş
        </motion.button>

        <button
          type="button"
          onClick={onSaveDraft}
          className="text-[13px] font-semibold text-white/60 text-center py-1"
        >
          Taslak Olarak Kaydet
        </button>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 13 — UPLOADING / SUCCESS / ERROR
───────────────────────────────────────────────── */
function UploadingScreen({
  state,
  onRetry,
  onKeepDraft,
  onView,
  onClose,
}: {
  state: "uploading" | "success" | "error" | "offline";
  onRetry: () => void;
  onKeepDraft: () => void;
  onView: () => void;
  onClose: () => void;
}) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (state !== "uploading") return;
    const t = setInterval(() => setProgress((p) => Math.min(p + 4, 90)), 120);
    return () => clearInterval(t);
  }, [state]);

  return (
    <div
      className="flex flex-col h-full items-center justify-center px-8"
      style={{ background: BG_WARM }}
    >
      <StatusBar />

      <div className="flex-1 flex flex-col items-center justify-center gap-6 w-full">
        {state === "uploading" && (
          <>
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
              className="h-16 w-16 rounded-full border-4 border-neutral-200 border-t-[hsl(17,68%,52%)]"
            />
            <div className="text-center">
              <p className="text-[18px] font-bold text-neutral-900 mb-1">
                Hikaye paylaşılıyor…
              </p>
              <p className="text-[14px] text-neutral-500">
                Video hazırlanıyor…
              </p>
            </div>
            <div
              className="w-full rounded-full overflow-hidden h-1.5"
              style={{ background: "hsl(220,12%,90%)" }}
            >
              <motion.div
                className="h-full rounded-full"
                style={{ background: ACCENT, width: `${progress}%` }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
          </>
        )}

        {state === "success" && (
          <>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", damping: 12 }}
              className="h-20 w-20 rounded-full flex items-center justify-center"
              style={{ background: "hsl(152,52%,40%)" }}
            >
              <CheckCircle size={44} weight="fill" className="text-white" />
            </motion.div>
            <div className="text-center">
              <p className="text-[20px] font-bold text-neutral-900 mb-1">
                Hikayen paylaşıldı!
              </p>
              <p className="text-[14px] text-neutral-500">
                Takipçilerin görebilir.
              </p>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onView}
              className="w-full rounded-2xl py-4 text-[15px] font-bold text-white"
              style={{ background: ACCENT }}
            >
              Görüntüle
            </motion.button>
            <button
              type="button"
              onClick={onClose}
              className="text-[13px] font-semibold text-neutral-400"
            >
              Ana sayfaya dön
            </button>
          </>
        )}

        {state === "error" && (
          <>
            <div
              className="h-20 w-20 rounded-full flex items-center justify-center"
              style={{ background: "hsl(0,68%,95%)" }}
            >
              <Warning
                size={44}
                weight="fill"
                style={{ color: "hsl(0,68%,52%)" }}
              />
            </div>
            <div className="text-center">
              <p className="text-[20px] font-bold text-neutral-900 mb-1">
                Hikaye paylaşılamadı
              </p>
              <p className="text-[14px] text-neutral-500">
                Bir hata oluştu. Lütfen tekrar dene.
              </p>
            </div>
            <div className="flex flex-col gap-3 w-full">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={onRetry}
                className="w-full rounded-2xl py-4 text-[15px] font-bold text-white"
                style={{ background: ACCENT }}
              >
                Tekrar Dene
              </motion.button>
              <button
                type="button"
                onClick={onKeepDraft}
                className="w-full rounded-2xl py-3.5 text-[14px] font-semibold border border-neutral-200 text-neutral-700"
              >
                Taslakta Tut
              </button>
            </div>
          </>
        )}

        {state === "offline" && (
          <>
            <div
              className="h-20 w-20 rounded-full flex items-center justify-center"
              style={{ background: "hsl(220,12%,95%)" }}
            >
              <WifiNone size={44} weight="fill" className="text-neutral-400" />
            </div>
            <div className="text-center">
              <p className="text-[18px] font-bold text-neutral-900 mb-1">
                İnternet bağlantısı yok
              </p>
              <p className="text-[14px] text-neutral-500 leading-relaxed">
                Hikayen taslaklara kaydedildi. Bağlandığında paylaşılacak.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-2xl py-4 text-[14px] font-bold text-white"
              style={{ background: ACCENT }}
            >
              Tamam
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 14 — DISCARD CONFIRMATION
───────────────────────────────────────────────── */
function DiscardSheet({
  onDiscard,
  onSaveDraft,
  onContinue,
}: {
  onDiscard: () => void;
  onSaveDraft: () => void;
  onContinue: () => void;
}) {
  return (
    <BottomSheet>
      <div className="px-5 py-4">
        <div className="text-center mb-5">
          <h3 className="text-[18px] font-bold text-neutral-900 mb-1">
            Hikayeden çıkılsın mı?
          </h3>
          <p className="text-[14px] text-neutral-500 leading-relaxed">
            Yaptığın düzenlemeler kaybolabilir.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={onSaveDraft}
            className="w-full rounded-2xl py-4 text-[14px] font-bold text-white"
            style={{ background: ACCENT }}
          >
            Taslak Olarak Kaydet
          </motion.button>
          <button
            type="button"
            onClick={onContinue}
            className="w-full rounded-2xl py-3.5 text-[14px] font-semibold text-neutral-700 border border-neutral-200"
          >
            Düzenlemeye Devam Et
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="w-full rounded-2xl py-3.5 text-[14px] font-semibold"
            style={{ color: "hsl(0,65%,48%)" }}
          >
            Sil ve Çık
          </button>
        </div>
        <div className="h-2" />
      </div>
    </BottomSheet>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 15 — TEXT STORY MODE
───────────────────────────────────────────────── */
function TextStoryModeScreen({
  onContinue,
  onClose,
}: {
  onContinue: () => void;
  onClose: () => void;
}) {
  const [selectedTemplate, setSelectedTemplate] = useState("sakin");
  const [text, setText] = useState("");
  const [textColor, setTextColor] = useState("#1a1a2e");

  const tpl = TEXT_STORY_TEMPLATES.find((t) => t.id === selectedTemplate)!;

  return (
    <div className="flex flex-col h-full">
      {/* Canvas */}
      <div className="flex-1 relative" style={{ background: tpl.bg }}>
        <StatusBar dark={selectedTemplate === "golge"} />

        {/* Top controls */}
        <div className="flex items-center justify-between px-4 py-2">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full"
            style={{
              background: "rgba(0,0,0,0.12)",
              backdropFilter: "blur(8px)",
            }}
          >
            <X size={18} weight="bold" style={{ color: tpl.textColor }} />
          </button>
          <span
            className="text-[14px] font-semibold opacity-50"
            style={{ color: tpl.textColor }}
          >
            Yazı Hikayesi
          </span>
          <button
            type="button"
            onClick={onContinue}
            className="rounded-full px-4 py-1.5 text-[13px] font-bold text-white"
            style={{ background: ACCENT }}
          >
            Devam
          </button>
        </div>

        {/* Text area */}
        <div className="flex-1 flex items-center justify-center px-8 py-4">
          <textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={TEXT_TEMPLATES[0]}
            rows={5}
            className="w-full bg-transparent resize-none text-center text-[22px] font-bold leading-relaxed outline-none placeholder:opacity-30"
            style={{
              color: tpl.textColor,
              fontFamily:
                selectedTemplate === "kitap" || selectedTemplate === "siir"
                  ? "var(--font-serif)"
                  : "var(--font-sans)",
            }}
          />
        </div>

        {/* Color row */}
        <div className="flex justify-center gap-3 px-4 pb-4">
          {TEXT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setTextColor(c)}
              className="rounded-full border-[2px] transition"
              style={{
                width: textColor === c ? 30 : 24,
                height: textColor === c ? 30 : 24,
                background: c,
                borderColor:
                  textColor === c ? tpl.textColor : "rgba(0,0,0,0.12)",
              }}
            />
          ))}
        </div>
      </div>

      {/* Template selector */}
      <div
        className="flex gap-2.5 overflow-x-auto px-4 py-3 bg-white border-t border-neutral-100"
        style={{ scrollbarWidth: "none" }}
      >
        {TEXT_STORY_TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSelectedTemplate(t.id)}
            className="flex-shrink-0 flex flex-col items-center gap-1.5"
          >
            <div
              className="h-12 w-12 rounded-xl overflow-hidden"
              style={{
                background: t.bg,
                border:
                  selectedTemplate === t.id
                    ? `2px solid ${ACCENT}`
                    : "1px solid hsl(220,12%,88%)",
              }}
            />
            <span
              className="text-[11px] font-semibold"
              style={{
                color: selectedTemplate === t.id ? ACCENT : "hsl(220,8%,52%)",
              }}
            >
              {t.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 16 — VOICE STORY MODE
───────────────────────────────────────────────── */
function VoiceStoryModeScreen({
  onContinue,
  onClose,
}: {
  onContinue: () => void;
  onClose: () => void;
}) {
  const [recState, setRecState] = useState<
    "ready" | "recording" | "paused" | "done"
  >("ready");
  const [secs, setSecs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const bars = Array.from({ length: 32 });
  const bh = [
    40, 70, 55, 85, 45, 90, 60, 75, 35, 65, 80, 50, 40, 70, 95, 55, 45, 75, 85,
    60, 40, 70, 55, 80, 45, 65, 90, 50, 35, 75, 60, 45,
  ];

  function startRec() {
    setRecState("recording");
    timerRef.current = setInterval(() => setSecs((s) => s + 1), 1000);
  }
  function pauseRec() {
    if (timerRef.current) clearInterval(timerRef.current);
    setRecState("paused");
  }
  function stopRec() {
    if (timerRef.current) clearInterval(timerRef.current);
    setRecState("done");
  }
  function reRecord() {
    setRecState("ready");
    setSecs(0);
    setPlaying(false);
  }
  const fmt = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div
      className="flex flex-col h-full"
      style={{
        background:
          "linear-gradient(160deg, hsl(17,35%,12%) 0%, hsl(240,20%,10%) 100%)",
      }}
    >
      <StatusBar dark />

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-2">
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full"
          style={{ background: "rgba(255,255,255,0.1)" }}
        >
          <X size={18} weight="bold" className="text-white" />
        </button>
        <h2 className="text-[16px] font-bold text-white">Sesli Hikaye</h2>
        {recState === "done" ? (
          <button
            type="button"
            onClick={onContinue}
            className="rounded-full px-4 py-1.5 text-[13px] font-bold text-white"
            style={{ background: ACCENT }}
          >
            Devam
          </button>
        ) : (
          <div className="w-16" />
        )}
      </div>

      {/* Center */}
      <div className="flex-1 flex flex-col items-center justify-center gap-8 px-8">
        <p className="text-white/50 text-[13px] font-medium">
          {recState === "ready" && "Kayda başlamak için dokun"}
          {recState === "recording" && "Dinleniyorsun…"}
          {recState === "paused" && "Kayda devam et"}
          {recState === "done" && "Önizleme"}
        </p>

        {/* Mic button */}
        {recState !== "done" ? (
          <div className="relative">
            {recState === "recording" && (
              <>
                <motion.div
                  animate={{ scale: [1, 1.3, 1], opacity: [0.25, 0, 0.25] }}
                  transition={{ duration: 1.8, repeat: Infinity }}
                  className="absolute inset-0 rounded-full"
                  style={{ background: ACCENT, margin: -20 }}
                />
                <motion.div
                  animate={{ scale: [1, 1.2, 1], opacity: [0.15, 0, 0.15] }}
                  transition={{ duration: 1.8, repeat: Infinity, delay: 0.4 }}
                  className="absolute inset-0 rounded-full"
                  style={{ background: ACCENT, margin: -36 }}
                />
              </>
            )}
            <motion.button
              type="button"
              whileTap={{ scale: 0.93 }}
              onClick={recState === "ready" ? startRec : pauseRec}
              className="relative z-10 h-24 w-24 rounded-full flex items-center justify-center"
              style={{
                background:
                  recState === "recording" ? ACCENT : "rgba(255,255,255,0.12)",
                border: `2px solid ${recState === "recording" ? ACCENT : "rgba(255,255,255,0.2)"}`,
                boxShadow:
                  recState === "recording"
                    ? `0 0 30px rgba(205,94,60,0.45)`
                    : "none",
              }}
            >
              <Microphone
                size={40}
                weight={recState === "recording" ? "fill" : "regular"}
                className="text-white"
              />
            </motion.button>
          </div>
        ) : (
          /* Waveform preview */
          <div
            className="w-full rounded-2xl p-4 flex items-center gap-3"
            style={{
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            <button
              type="button"
              onClick={() => setPlaying(!playing)}
              className="h-12 w-12 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: ACCENT }}
            >
              {playing ? (
                <Pause size={20} weight="fill" className="text-white" />
              ) : (
                <Play size={20} weight="fill" className="text-white" />
              )}
            </button>
            <div className="flex flex-1 items-end justify-center gap-[2px] h-10">
              {bars.map((_, i) => (
                <motion.div
                  key={i}
                  className="flex-1 rounded-full"
                  style={{
                    height: `${bh[i % bh.length]}%`,
                    background: ACCENT,
                  }}
                  animate={
                    playing
                      ? { scaleY: [1, 0.35, 1], opacity: [0.7, 1, 0.7] }
                      : { scaleY: 0.5, opacity: 0.4 }
                  }
                  transition={{
                    duration: 0.7 + (i % 4) * 0.1,
                    repeat: Infinity,
                    delay: i * 0.03,
                    ease: "easeInOut",
                  }}
                />
              ))}
            </div>
            <span
              className="text-[12px] font-mono font-bold flex-shrink-0"
              style={{ color: ACCENT }}
            >
              {fmt(secs)}
            </span>
          </div>
        )}

        {/* Timer */}
        <div className="text-center">
          {recState !== "done" && (
            <p className="text-[32px] font-mono font-bold text-white">
              {fmt(secs)}
            </p>
          )}
          {recState === "recording" && (
            <button
              type="button"
              onClick={stopRec}
              className="mt-4 flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold text-white/70 border border-white/20"
            >
              <Stop size={14} weight="fill" />
              Kaydı Bitir
            </button>
          )}
        </div>

        {/* Done controls */}
        {recState === "done" && (
          <div className="flex gap-3 w-full">
            <button
              type="button"
              onClick={reRecord}
              className="flex-1 rounded-2xl py-3 text-[13px] font-semibold text-white border border-white/20"
            >
              Yeniden Kaydet
            </button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onContinue}
              className="flex-1 rounded-2xl py-3 text-[13px] font-bold text-white"
              style={{ background: ACCENT }}
            >
              Devam Et
            </motion.button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 17 — STORY VIEWER
───────────────────────────────────────────────── */
function StoryViewerScreen({
  image,
  isOwn,
  onClose,
}: {
  image: string;
  isOwn?: boolean;
  onClose: () => void;
}) {
  const [replyText, setReplyText] = useState("");
  const [reacted, setReacted] = useState(false);

  return (
    <div className="relative flex flex-col h-full bg-black">
      {/* Full bg */}
      <div className="absolute inset-0">
        <img src={image} alt="Story" className="w-full h-full object-cover" />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, rgba(0,0,0,0.35) 0%, transparent 25%, transparent 65%, rgba(0,0,0,0.5) 100%)",
          }}
        />
      </div>

      {/* Top */}
      <div className="relative z-10">
        <StatusBar dark />
        {/* Progress bars */}
        <div className="flex gap-1 px-4 mt-1">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex-1 h-0.5 rounded-full overflow-hidden"
              style={{ background: "rgba(255,255,255,0.3)" }}
            >
              {i === 0 && (
                <motion.div
                  className="h-full rounded-full bg-white"
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 8, ease: "linear" }}
                />
              )}
              {i < 0 && <div className="h-full bg-white w-full" />}
            </div>
          ))}
        </div>

        {/* User row */}
        <div className="flex items-center justify-between px-4 mt-3">
          <div className="flex items-center gap-2.5">
            <img
              src={image}
              alt="Avatar"
              className="h-9 w-9 rounded-full object-cover border-2 border-white/60"
            />
            <div>
              <p className="text-white text-[13px] font-bold leading-tight">
                Deniz
              </p>
              <p className="text-white/55 text-[11px]">14 dk önce</p>
            </div>
            {!isOwn && (
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                style={{ background: "hsl(38,80%,52%)" }}
              >
                Yakın Arkadaşlar
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{
                background: "rgba(0,0,0,0.35)",
                backdropFilter: "blur(8px)",
              }}
            >
              <DotsThree size={20} weight="bold" className="text-white" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{
                background: "rgba(0,0,0,0.35)",
                backdropFilter: "blur(8px)",
              }}
            >
              <X size={18} weight="bold" className="text-white" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom */}
      <div className="relative z-10 mt-auto px-4 pb-10">
        {isOwn ? (
          <div className="flex flex-col gap-3">
            {/* Viewer count */}
            <div className="flex items-center gap-2">
              <Eye size={16} className="text-white/70" />
              <span className="text-white/70 text-[13px] font-semibold">
                128 görüntüleme
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="flex-1 flex items-center justify-center gap-1.5 rounded-2xl py-3 text-[13px] font-semibold text-white border border-white/20"
              >
                <Eye size={16} />
                Görenler
              </button>
              <button
                type="button"
                className="flex-1 flex items-center justify-center gap-1.5 rounded-2xl py-3 text-[13px] font-semibold text-white border border-white/20"
              >
                <Star size={16} />
                Öne Çıkar
              </button>
              <button
                type="button"
                className="flex h-11 w-11 items-center justify-center rounded-2xl border border-red-400/40"
                style={{ background: "rgba(200,40,40,0.2)" }}
              >
                <Trash
                  size={16}
                  weight="fill"
                  style={{ color: "hsl(0,68%,65%)" }}
                />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <div
              className="flex-1 flex items-center gap-2 rounded-full px-4 py-3"
              style={{
                background: "rgba(255,255,255,0.12)",
                border: "1px solid rgba(255,255,255,0.2)",
                backdropFilter: "blur(12px)",
              }}
            >
              <input
                type="text"
                placeholder="Yanıt gönder…"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                className="flex-1 bg-transparent text-white text-[14px] outline-none placeholder:text-white/40"
              />
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setReacted(!reacted)}
              className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full transition"
              style={{
                background: reacted
                  ? "rgba(205,94,60,0.4)"
                  : "rgba(255,255,255,0.12)",
                border: "1px solid rgba(255,255,255,0.2)",
              }}
            >
              <Heart
                size={22}
                weight={reacted ? "fill" : "regular"}
                style={{ color: reacted ? ACCENT : "white" }}
              />
            </motion.button>
            <button
              type="button"
              className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full"
              style={{
                background: "rgba(255,255,255,0.12)",
                border: "1px solid rgba(255,255,255,0.2)",
              }}
            >
              <Share size={20} weight="regular" className="text-white" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   SCREEN 18 — STORY PRIVACY SETTINGS
───────────────────────────────────────────────── */
function StoryPrivacyScreen({ onBack }: { onBack: () => void }) {
  const [hidden, setHidden] = useState(false);
  const [replyMode, setReplyMode] = useState<"everyone" | "followers" | "off">(
    "everyone",
  );
  const [tagMode, setTagMode] = useState<"everyone" | "following" | "off">(
    "everyone",
  );
  const [allowShare, setAllowShare] = useState(true);

  function Toggle({ val, onToggle }: { val: boolean; onToggle: () => void }) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="relative h-7 w-12 rounded-full transition"
        style={{ background: val ? ACCENT : "hsl(220,12%,86%)" }}
      >
        <motion.div
          animate={{ x: val ? 22 : 2 }}
          transition={{ type: "spring", damping: 18, stiffness: 280 }}
          className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-sm"
        />
      </button>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white">
      <StatusBar />
      <div className="flex items-center gap-3 px-5 pt-2 pb-4 border-b border-neutral-100">
        <button
          type="button"
          onClick={onBack}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100"
        >
          <ArrowLeft size={18} weight="bold" className="text-neutral-600" />
        </button>
        <h2 className="text-[17px] font-bold">Hikaye Gizliliği</h2>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Hide story */}
        <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
          <div>
            <p className="text-[15px] font-semibold text-neutral-900">
              Hikayemi Gizle
            </p>
            <p className="text-[12px] text-neutral-400 mt-0.5 max-w-[240px]">
              Seçtiğin kişiler hikayeni göremez.
            </p>
          </div>
          <Toggle val={hidden} onToggle={() => setHidden(!hidden)} />
        </div>

        {/* Reply mode */}
        <div className="px-5 py-4 border-b border-neutral-100">
          <p className="text-[15px] font-semibold text-neutral-900 mb-3">
            Yanıtlar
          </p>
          {(["everyone", "followers", "off"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setReplyMode(m)}
              className="flex items-center justify-between w-full py-2.5"
            >
              <span className="text-[14px] text-neutral-700">
                {m === "everyone"
                  ? "Herkes"
                  : m === "followers"
                    ? "Takipçilerim"
                    : "Kapalı"}
              </span>
              <div
                className="h-5 w-5 rounded-full border-2 flex items-center justify-center transition"
                style={{
                  borderColor: replyMode === m ? ACCENT : "hsl(220,12%,80%)",
                  background: replyMode === m ? ACCENT : "transparent",
                }}
              >
                {replyMode === m && (
                  <Check size={10} weight="bold" className="text-white" />
                )}
              </div>
            </button>
          ))}
        </div>

        {/* Tag mode */}
        <div className="px-5 py-4 border-b border-neutral-100">
          <p className="text-[15px] font-semibold text-neutral-900 mb-3">
            Etiketler
          </p>
          {(["everyone", "following", "off"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setTagMode(m)}
              className="flex items-center justify-between w-full py-2.5"
            >
              <span className="text-[14px] text-neutral-700">
                {m === "everyone"
                  ? "Herkes beni etiketleyebilir"
                  : m === "following"
                    ? "Sadece takip ettiklerim"
                    : "Kapalı"}
              </span>
              <div
                className="h-5 w-5 rounded-full border-2 flex items-center justify-center transition"
                style={{
                  borderColor: tagMode === m ? ACCENT : "hsl(220,12%,80%)",
                  background: tagMode === m ? ACCENT : "transparent",
                }}
              >
                {tagMode === m && (
                  <Check size={10} weight="bold" className="text-white" />
                )}
              </div>
            </button>
          ))}
        </div>

        {/* Share toggle */}
        <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
          <div>
            <p className="text-[15px] font-semibold text-neutral-900">
              Hikayeyi Paylaşma
            </p>
            <p className="text-[12px] text-neutral-400 mt-0.5">
              Başkaları hikayeni paylaşabilsin.
            </p>
          </div>
          <Toggle
            val={allowShare}
            onToggle={() => setAllowShare(!allowShare)}
          />
        </div>

        {/* Close friends list */}
        <div className="px-5 py-4 flex items-center justify-between">
          <div>
            <p className="text-[15px] font-semibold text-neutral-900">
              Yakın Arkadaşlar Listesi
            </p>
            <p className="text-[12px] text-neutral-400 mt-0.5">
              5 kişi seçildi
            </p>
          </div>
          <button
            type="button"
            className="text-[13px] font-bold rounded-full px-3 py-1.5"
            style={{ color: ACCENT, background: "hsl(17,68%,96%)" }}
          >
            Düzenle
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────
   MAIN STORY CREATION FLOW ORCHESTRATOR
───────────────────────────────────────────────── */
export function StoryCreationFlow({
  onClose,
  initialStep = "source",
}: StoryCreationFlowProps) {
  const [step, setStep] = useState<StoryCreationStep>(initialStep);
  const [prevStep, setPrevStep] = useState<StoryCreationStep | null>(null);
  const [selectedImage, setSelectedImage] = useState(GALLERY_IMAGES[0]);
  const [audience, setAudience] = useState<AudienceType>("followers");
  const [elements, setElements] = useState<StoryElement[]>([]);
  const [uploadState, setUploadState] = useState<
    "uploading" | "success" | "error" | "offline"
  >("uploading");
  const [showAudienceSheet, setShowAudienceSheet] = useState(false);
  const [showTextTool, setShowTextTool] = useState(false);
  const [showDrawTool, setShowDrawTool] = useState(false);
  const [showStickerPanel, setShowStickerPanel] = useState(false);
  const [showMentionPanel, setShowMentionPanel] = useState(false);
  const [showDiscardSheet, setShowDiscardSheet] = useState(false);

  function go(s: StoryCreationStep) {
    setPrevStep(step);
    setStep(s);
  }

  function addElement(
    el: Omit<StoryElement, "id" | "x" | "y" | "scale" | "rotation">,
  ) {
    setElements((prev) => [
      ...prev,
      {
        ...el,
        id: `el-${Date.now()}`,
        x: 80 + Math.random() * 120,
        y: 200 + Math.random() * 100,
        scale: 1,
        rotation: 0,
      },
    ]);
  }

  function handleShare() {
    setUploadState("uploading");
    go("uploading");
    setTimeout(() => setUploadState("success"), 2800);
  }

  function handleClose() {
    if (step === "editor" || step === "text-story" || step === "voice-story") {
      setShowDiscardSheet(true);
    } else {
      onClose();
    }
  }

  const slideVariants = {
    enter: { x: "100%", opacity: 0 },
    center: { x: 0, opacity: 1 },
    exit: { x: "-40%", opacity: 0 },
  };

  // Demo nav tabs on top-level source screen
  const [demoTab, setDemoTab] = useState<"create" | "viewer" | "privacy">(
    "create",
  );

  if (step === "source" && demoTab !== "create") {
    if (demoTab === "viewer") {
      return (
        <div className="relative h-full">
          <StoryViewerScreen
            image={selectedImage}
            isOwn={false}
            onClose={onClose}
          />
        </div>
      );
    }
    if (demoTab === "privacy") {
      return (
        <div className="relative h-full">
          <StoryPrivacyScreen onBack={() => setDemoTab("create")} />
        </div>
      );
    }
  }

  return (
    <div
      className="relative h-full overflow-hidden"
      style={{ background: BG_WARM }}
    >
      {/* Demo tabs at very top */}
      {step === "source" && (
        <div className="absolute top-0 left-0 right-0 z-[300] flex justify-center pt-2 pointer-events-none">
          <div
            className="flex gap-1 rounded-full px-1.5 py-1.5 pointer-events-auto"
            style={{
              background: "rgba(255,255,255,0.95)",
              border: "1px solid hsl(220,12%,90%)",
              boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
            }}
          >
            {(
              [
                ["create", "Oluştur"],
                ["viewer", "İzleyici"],
                ["privacy", "Gizlilik"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setDemoTab(k)}
                className="rounded-full px-3 py-1 text-[11px] font-bold transition"
                style={{
                  background: demoTab === k ? ACCENT : "transparent",
                  color: demoTab === k ? "white" : "hsl(220,8%,52%)",
                }}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence mode="popLayout">
        <motion.div
          key={step}
          className="absolute inset-0"
          variants={step === "source" ? undefined : slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
        >
          {step === "source" && (
            <div className="pt-12 h-full">
              <SourceSelectionScreen
                onSelect={(src) => {
                  if (src === "camera") go("camera");
                  else if (src === "gallery") go("gallery");
                  else if (src === "text-story") go("text-story");
                  else go("voice-story");
                }}
                onClose={onClose}
              />
            </div>
          )}

          {step === "camera" && (
            <CameraScreen
              onCapture={() => go("editor")}
              onOpenGallery={() => go("gallery")}
              onClose={handleClose}
            />
          )}

          {step === "gallery" && (
            <GalleryScreen
              onSelect={(img) => {
                setSelectedImage(img.replace(/\d$/, "") || GALLERY_IMAGES[0]);
                go("media-preview");
              }}
              onClose={() => go("source")}
            />
          )}

          {step === "media-preview" && (
            <MediaPreviewScreen
              image={selectedImage}
              onConfirm={() => go("editor")}
              onBack={() => go("gallery")}
            />
          )}

          {step === "editor" && (
            <StoryEditorScreen
              image={selectedImage}
              elements={elements}
              onShare={() => go("preview")}
              onOpenText={() => setShowTextTool(true)}
              onOpenDraw={() => setShowDrawTool(true)}
              onOpenStickers={() => setShowStickerPanel(true)}
              onOpenMention={() => setShowMentionPanel(true)}
              onOpenAudience={() => setShowAudienceSheet(true)}
              onClose={() => setShowDiscardSheet(true)}
            />
          )}

          {step === "text-story" && (
            <TextStoryModeScreen
              onContinue={() => go("editor")}
              onClose={handleClose}
            />
          )}

          {step === "voice-story" && (
            <VoiceStoryModeScreen
              onContinue={() => go("editor")}
              onClose={handleClose}
            />
          )}

          {step === "preview" && (
            <StoryPreviewScreen
              image={selectedImage}
              audience={audience}
              elements={elements}
              onBack={() => go("editor")}
              onShare={handleShare}
              onSaveDraft={() => onClose()}
            />
          )}

          {step === "uploading" && (
            <UploadingScreen
              state={uploadState}
              onRetry={handleShare}
              onKeepDraft={onClose}
              onView={() => go("viewer")}
              onClose={onClose}
            />
          )}

          {step === "viewer" && (
            <StoryViewerScreen image={selectedImage} isOwn onClose={onClose} />
          )}

          {step === "close-friends" && (
            <CloseFriendsScreen
              onBack={() => go("editor")}
              onShare={() => {
                setAudience("close-friends");
                handleShare();
              }}
            />
          )}

          {step === "privacy" && (
            <StoryPrivacyScreen onBack={() => go("source")} />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Overlaying sheets / tools */}
      <AnimatePresence>
        {showTextTool && (
          <TextOverlayTool
            onAdd={(text, color, style) => {
              addElement({ type: "text", content: text, color, style });
              setShowTextTool(false);
            }}
            onClose={() => setShowTextTool(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDrawTool && (
          <DrawToolScreen onClose={() => setShowDrawTool(false)} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showStickerPanel && (
          <StickerPanel
            onAdd={(sticker) =>
              addElement({ type: "sticker", content: sticker })
            }
            onClose={() => setShowStickerPanel(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showMentionPanel && (
          <MentionPanel
            onMention={(handle) =>
              addElement({ type: "mention", content: handle })
            }
            onClose={() => setShowMentionPanel(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAudienceSheet && (
          <AudienceSheet
            selected={audience}
            onSelect={setAudience}
            onClose={() => setShowAudienceSheet(false)}
            onOpenCloseFriends={() => {
              setShowAudienceSheet(false);
              go("close-friends");
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDiscardSheet && (
          <DiscardSheet
            onDiscard={onClose}
            onSaveDraft={() => {
              setShowDiscardSheet(false);
              onClose();
            }}
            onContinue={() => setShowDiscardSheet(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
