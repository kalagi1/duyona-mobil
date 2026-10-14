import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Ghost,
  Microphone,
  MicrophoneSlash,
  VideoCamera,
  VideoCameraSlash,
  PhoneDisconnect,
  PaperPlaneTilt,
  Smiley,
  ShieldCheck,
  Eye,
  EyeSlash,
  ArrowsClockwise,
  X,
  Warning,
  Sparkle,
  ChatCircle,
  Heart,
  Lock,
  LightbulbFilament,
  HandshakeIcon,
  Star,
  SpeakerHigh,
  SpeakerSlash,
  Question,
  Flag,
  Prohibit,
  ArrowCounterClockwise,
  CheckCircle,
  WifiSlash,
  Headphones,
  DotsThreeOutline,
  Clock,
} from "@phosphor-icons/react";

/* ─────────────────────────── design tokens ────────────────── */
const BG_DARK = "#0E0B1F";
const BG_MID = "#120F2A";
const BG_LIGHT = "#1A163A";
const VIOLET = "hsl(258,60%,58%)";
const VIOLET_DEEP = "hsl(258,55%,38%)";
const TERRACOTTA = "hsl(17,68%,52%)";
const LAVENDER = "rgba(180,160,255,0.7)";
const BORDER_SUBTLE = "rgba(180,160,255,0.12)";
const BORDER_MED = "rgba(180,160,255,0.22)";
const TEXT_MUTED = "rgba(200,190,230,0.45)";
const TEXT_DIM = "rgba(200,190,230,0.65)";
const TEXT_MAIN = "rgba(240,235,255,0.95)";

function gradBg(a = 0) {
  return `linear-gradient(${160 + a}deg, ${BG_DARK} 0%, ${BG_MID} 55%, hsl(255,18%,14%) 100%)`;
}

function violetBtn() {
  return {
    background: `linear-gradient(135deg, hsl(258,55%,48%) 0%, hsl(230,50%,40%) 60%, hsl(210,45%,35%) 100%)`,
    boxShadow: `0 10px 32px rgba(120,80,220,0.45), 0 2px 0 rgba(255,255,255,0.12) inset, 0 0 0 1px rgba(160,120,255,0.2)`,
  };
}

function terracottaBtn() {
  return {
    background: `linear-gradient(135deg, hsl(17,68%,52%) 0%, hsl(24,72%,54%) 100%)`,
    boxShadow: `0 8px 28px rgba(205,94,60,0.45), 0 2px 0 rgba(255,255,255,0.14) inset`,
  };
}

/* ─────────────────────────── status bar ────────────────────── */
function StatusBar() {
  return (
    <div
      className="status-bar select-none"
      style={{ color: "rgba(200,190,240,0.65)" }}
    >
      <span style={{ letterSpacing: "0.01em", fontWeight: 700 }}>9:41</span>
      <div className="flex items-center gap-1.5">
        <svg width="16" height="11" viewBox="0 0 16 11" fill="none">
          <rect x="0" y="7" width="3" height="4" rx="1" fill="currentColor" />
          <rect
            x="4.5"
            y="4.5"
            width="3"
            height="6.5"
            rx="1"
            fill="currentColor"
          />
          <rect x="9" y="2" width="3" height="9" rx="1" fill="currentColor" />
          <rect
            x="13.5"
            y="0"
            width="2.5"
            height="11"
            rx="1"
            fill="currentColor"
            opacity="0.3"
          />
        </svg>
        <svg width="16" height="11" viewBox="0 0 16 11" fill="none">
          <path
            d="M8 8.5C8.83 8.5 9.5 9.17 9.5 10S8.83 11.5 8 11.5 6.5 10.83 6.5 10 7.17 8.5 8 8.5Z"
            fill="currentColor"
          />
          <path
            d="M4.34 6.34A5.23 5.23 0 018 4.75c1.43 0 2.73.57 3.66 1.59l1.06-1.06A6.73 6.73 0 008 3.25a6.73 6.73 0 00-4.72 2.03l1.06 1.06Z"
            fill="currentColor"
            opacity="0.5"
          />
          <path
            d="M1.17 3.17A9.41 9.41 0 018 0c2.59 0 4.94 1.05 6.64 2.75l.96-.97A10.91 10.91 0 008-1.5C4.4-1.5 1.14-.04-.79 2.2l1.96.97Z"
            fill="currentColor"
            opacity="0.3"
          />
        </svg>
        <svg width="25" height="12" viewBox="0 0 25 12" fill="none">
          <rect
            x="0.5"
            y="0.5"
            width="21"
            height="11"
            rx="3.5"
            stroke="currentColor"
            strokeOpacity="0.35"
          />
          <rect x="2" y="2" width="17" height="8" rx="2" fill="currentColor" />
          <path
            d="M23 4v4a2 2 0 000-4Z"
            fill="currentColor"
            fillOpacity="0.4"
          />
        </svg>
      </div>
    </div>
  );
}

/* ─────────────────────────── shimmer button overlay ──────── */
function ShimmerOverlay() {
  return (
    <motion.div
      className="absolute inset-0 pointer-events-none"
      style={{
        background:
          "linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.1) 50%, transparent 65%)",
      }}
      animate={{ x: ["-100%", "100%"] }}
      transition={{ duration: 2.5, repeat: Infinity, ease: "linear" }}
    />
  );
}

function GlossLine() {
  return (
    <div
      className="absolute inset-x-8 top-0 h-px rounded-full pointer-events-none"
      style={{ background: "rgba(255,255,255,0.2)" }}
    />
  );
}

/* ─────────────────────────── floating orbs bg ──────────── */
function FloatingOrbs() {
  return (
    <div
      className="absolute inset-0 overflow-hidden pointer-events-none"
      aria-hidden="true"
    >
      {[
        { w: 280, top: "-10%", left: "-18%", hue: 258, sat: 45 },
        { w: 220, top: "58%", right: "-12%", hue: 230, sat: 40 },
        { w: 160, top: "28%", left: "38%", hue: 270, sat: 35 },
      ].map((orb, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full"
          style={{
            width: orb.w,
            height: orb.w,
            top: orb.top,
            left: (orb as any).left,
            right: (orb as any).right,
            background: `radial-gradient(circle, hsla(${orb.hue},${orb.sat}%,40%,0.16) 0%, transparent 70%)`,
            filter: "blur(36px)",
          }}
          animate={{ scale: [1, 1.14, 1], opacity: [0.65, 1, 0.65] }}
          transition={{
            duration: 5 + i * 1.8,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

/* ─────────────────────────── ghost avatar ──────────────── */
const GHOST_COLORS = [
  ["hsl(258,50%,42%)", "hsl(230,25%,16%)"],
  ["hsl(200,42%,34%)", "hsl(220,22%,14%)"],
  ["hsl(280,42%,38%)", "hsl(240,20%,14%)"],
];
const GHOST_NAMES = [
  "Ay Gölgesi",
  "Yalnız Kurt",
  "Sessiz Nehir",
  "Uzak Yıldız",
  "Gece Kuşu",
];

function GhostAvatar({
  size = 48,
  colorIdx = 0,
  ring = false,
  speaking = false,
}: {
  size?: number;
  colorIdx?: number;
  ring?: boolean;
  speaking?: boolean;
}) {
  const [c1, c2] = GHOST_COLORS[colorIdx % GHOST_COLORS.length];
  return (
    <div
      className="relative flex items-center justify-center flex-shrink-0"
      style={{ width: size, height: size }}
    >
      {ring &&
        [1, 2].map((r) => (
          <motion.div
            key={r}
            className="absolute rounded-full"
            style={{
              inset: -(r * 12),
              border: speaking
                ? `1.5px solid rgba(160,120,255,${0.35 - r * 0.1})`
                : `1px solid rgba(160,120,255,${0.18 - r * 0.06})`,
            }}
            animate={
              speaking
                ? { scale: [1, 1.08, 1], opacity: [0.7, 0.3, 0.7] }
                : { scale: [1, 1.04, 1], opacity: [0.4, 0.15, 0.4] }
            }
            transition={{
              duration: 1.8,
              delay: r * 0.3,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}
      <div
        className="rounded-full flex items-center justify-center"
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle at 35% 35%, ${c1}, ${c2})`,
          border: `1.5px solid ${BORDER_SUBTLE}`,
          boxShadow: `0 0 ${size * 0.6}px rgba(140,100,220,0.18)`,
        }}
      >
        <Ghost
          size={size * 0.46}
          weight="duotone"
          style={{ color: "rgba(230,220,255,0.82)" }}
        />
      </div>
    </div>
  );
}

/* ─────────────────────────── user avatar placeholder ──── */
function UserAvatar({
  size = 48,
  ring = false,
  speaking = false,
}: {
  size?: number;
  ring?: boolean;
  speaking?: boolean;
}) {
  return (
    <div
      className="relative flex items-center justify-center flex-shrink-0"
      style={{ width: size, height: size }}
    >
      {ring &&
        [1, 2].map((r) => (
          <motion.div
            key={r}
            className="absolute rounded-full"
            style={{
              inset: -(r * 12),
              border: speaking
                ? `1.5px solid rgba(${TERRACOTTA.includes("17") ? "205,94,60" : "160,120,255"},${0.35 - r * 0.1})`
                : `1px solid rgba(205,94,60,${0.2 - r * 0.06})`,
            }}
            animate={
              speaking
                ? { scale: [1, 1.08, 1], opacity: [0.7, 0.3, 0.7] }
                : { scale: [1, 1.04, 1], opacity: [0.4, 0.15, 0.4] }
            }
            transition={{
              duration: 1.8,
              delay: r * 0.3,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}
      <div
        className="rounded-full flex items-center justify-center overflow-hidden"
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle at 35% 35%, hsl(17,60%,38%), hsl(220,20%,14%))`,
          border: `1.5px solid rgba(205,120,60,0.3)`,
          boxShadow: `0 0 ${size * 0.5}px rgba(205,94,60,0.15)`,
        }}
      >
        <span style={{ fontSize: size * 0.42, lineHeight: 1 }}>🧑</span>
      </div>
    </div>
  );
}

/* ─────────────────────────── mood data ─────────────────── */
const MOOD_TAGS = [
  { id: "listen", label: "Dinlemek istiyorum", emoji: "👂" },
  { id: "talk", label: "Konuşmak istiyorum", emoji: "💬" },
  { id: "lonely", label: "Yalnız hissediyorum", emoji: "🌙" },
  { id: "anxious", label: "Kaygılıyım", emoji: "😮‍💨" },
  { id: "joy", label: "Neşe paylaşmak", emoji: "✨" },
  { id: "vent", label: "Sadece anlatmak", emoji: "🔥" },
];

/* ─────────────────────────── chat tips ─────────────────── */
const CHAT_TIPS = [
  "Karşındaki konuşurken sadece dinle — cevap hazırlamaya çalışma, o anı hisset.",
  "Bugün en çok neye ihtiyaç duyuyorsun? Bunu sormaktan çekinme.",
  "Seni en son ne rahatlattı? Küçük şeyleri paylaşmak büyük bağlar kurar.",
  "Kendine söylemek istediğin ama söyleyemediğin şey ne? Burada diyebilirsin.",
  "Şu an duygunu tek kelimeyle anlatacak olsan ne derdin?",
  "Affetmek mi zor — başkalarını mı, yoksa kendini mi?",
];

/* ─────────────────────────── question prompts ──────────── */
const QUESTIONS = [
  "Başkalarını affetmek mi zor, yoksa kendini mi?",
  "Bugün en çok neye ihtiyaç duyuyorsun?",
  "Seni en son ne rahatlattı?",
  "Kendine söylemek istediğin ama söyleyemediğin şey ne?",
  "Şu an duygunu tek kelimeyle anlatacak olsan ne derdin?",
  "Hayatında değiştirmek istediğin ama korktuğun şey ne?",
  "En son ne zaman gerçekten mutlu hissettin?",
];

/* ─────────────────────────── mock messages ─────────────── */
const INIT_MSGS = [
  {
    id: "sys1",
    text: "Görüşme başladı. Kimliğin korunuyor.",
    mine: false,
    time: "21:02",
    system: true,
  },
  {
    id: "a1",
    text: "Merhaba, bugün nasılsın?",
    mine: false,
    time: "21:02",
    system: false,
  },
  {
    id: "a2",
    text: "İyi sayılırım, biraz yorgunum. Sen?",
    mine: true,
    time: "21:03",
    system: false,
  },
  {
    id: "a3",
    text: "Benzer şeyler hissediyorum. Burada konuşmak biraz rahatlatıyor 🌙",
    mine: false,
    time: "21:04",
    system: false,
  },
];

/* ═══════════════════════════════════════════════════════════
   SCREEN 1 — LANDING
══════════════════════════════════════════════════════════ */
function LandingScreen({
  onEnter,
  rights,
  onRightsExhausted,
}: {
  onEnter: () => void;
  rights: number;
  onRightsExhausted: () => void;
}) {
  const [tipOpen, setTipOpen] = useState(false);
  const [tipIdx, setTipIdx] = useState(0);

  function handleEnter() {
    if (rights <= 0) {
      onRightsExhausted();
      return;
    }
    onEnter();
  }

  return (
    <div
      className="flex flex-col h-full relative"
      style={{ background: gradBg() }}
    >
      <FloatingOrbs />
      <StatusBar />

      <div
        className="relative z-10 flex flex-col flex-1 px-6 pt-2 pb-6 overflow-y-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {/* Daily rights row */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.4 }}
          className="flex items-center justify-between mb-6"
        >
          <div className="flex flex-col gap-0.5">
            <span
              className="text-[10px] font-bold uppercase tracking-[0.12em]"
              style={{ color: TEXT_MUTED }}
            >
              Bugünkü hakların
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {Array.from({ length: 3 }).map((_, i) => (
                <motion.div
                  key={i}
                  animate={i < rights ? { scale: [1, 1.15, 1] } : {}}
                  transition={{
                    duration: 1.4,
                    delay: i * 0.15,
                    repeat: Infinity,
                  }}
                >
                  <Heart
                    size={16}
                    weight={i < rights ? "fill" : "regular"}
                    style={{
                      color: i < rights ? TERRACOTTA : "rgba(255,255,255,0.18)",
                    }}
                  />
                </motion.div>
              ))}
              <span
                className="text-[11px] font-semibold ml-1"
                style={{ color: TEXT_DIM }}
              >
                {rights}/3 kaldı
              </span>
            </div>
          </div>

          {/* Section label */}
          <div className="flex flex-col items-end gap-0.5">
            <span
              className="text-[10px] font-black uppercase tracking-[0.18em]"
              style={{ color: "rgba(180,160,255,0.55)" }}
            >
              GÖLGE SOHBET
            </span>
          </div>
        </motion.div>

        {/* Hero avatar + headline */}
        <div className="flex flex-col items-center text-center gap-5 mb-6">
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="relative"
          >
            {/* Ghost avatar with pulse rings */}
            <div className="relative flex items-center justify-center">
              {[1, 2, 3].map((r) => (
                <motion.div
                  key={r}
                  className="absolute rounded-full"
                  style={{
                    border: `1px solid rgba(160,120,255,${0.22 - r * 0.05})`,
                  }}
                  animate={{
                    width: [88 + r * 30, 88 + r * 30 + 14, 88 + r * 30],
                    height: [88 + r * 30, 88 + r * 30 + 14, 88 + r * 30],
                    opacity: [0.7, 0.1, 0.7],
                  }}
                  transition={{
                    duration: 2.4,
                    delay: r * 0.5,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                />
              ))}
              {/* Ghost float animation */}
              <motion.div
                animate={{ y: [0, -6, 0] }}
                transition={{
                  duration: 3.5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              >
                <div
                  className="h-24 w-24 rounded-full flex items-center justify-center z-10 relative"
                  style={{
                    background: `radial-gradient(circle at 35% 35%, hsl(258,45%,40%), hsl(230,22%,16%))`,
                    border: `1.5px solid ${BORDER_MED}`,
                    boxShadow: `0 0 50px rgba(140,100,220,0.28), 0 0 100px rgba(100,70,200,0.12)`,
                  }}
                >
                  <Ghost
                    size={44}
                    weight="duotone"
                    style={{ color: "rgba(230,220,255,0.88)" }}
                  />
                </div>
              </motion.div>
            </div>

            {/* Floating ghost outline */}
            <motion.div
              className="absolute -inset-8 rounded-full pointer-events-none"
              style={{ opacity: 0.06 }}
              animate={{ rotate: [0, 360] }}
              transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
            >
              <Ghost size={160} weight="thin" style={{ color: LAVENDER }} />
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
          >
            <h1
              className="text-[32px] font-black leading-tight mb-2"
              style={{
                color: TEXT_MAIN,
                fontFamily: "var(--font-sans)",
                letterSpacing: "-0.025em",
              }}
            >
              Dert Ortağı Bul
            </h1>
            <p
              className="text-[14px] leading-relaxed"
              style={{ color: TEXT_DIM }}
            >
              Anonim olarak birisiyle bağlan, <br />
              içini döküp rahatla.
            </p>
          </motion.div>

          {/* Privacy badge */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.4 }}
          >
            <div
              className="flex items-center gap-2 rounded-full px-4 py-2"
              style={{
                background: "rgba(255,255,255,0.05)",
                border: `1px solid ${BORDER_SUBTLE}`,
              }}
            >
              <Lock
                size={12}
                weight="fill"
                style={{ color: "rgba(160,120,255,0.8)" }}
              />
              <span
                className="text-[12px] font-semibold"
                style={{ color: TEXT_DIM }}
              >
                Uçtan uca şifreli · Anonim
              </span>
            </div>
          </motion.div>
        </div>

        {/* Privacy / safety card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.38, duration: 0.45 }}
          className="rounded-3xl px-5 py-4 mb-4 relative overflow-hidden"
          style={{
            background:
              "linear-gradient(135deg, rgba(90,60,180,0.16) 0%, rgba(60,40,140,0.10) 100%)",
            border: `1px solid ${BORDER_SUBTLE}`,
          }}
        >
          <div
            className="absolute inset-x-0 top-0 h-px"
            style={{
              background:
                "linear-gradient(90deg, transparent, rgba(180,150,255,0.35), transparent)",
            }}
          />
          <div className="flex items-start gap-3">
            <div
              className="mt-0.5 h-8 w-8 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{
                background: "rgba(160,120,255,0.15)",
                border: `1px solid ${BORDER_SUBTLE}`,
              }}
            >
              <ShieldCheck
                size={16}
                weight="duotone"
                style={{ color: "rgba(180,150,255,0.9)" }}
              />
            </div>
            <div>
              <p
                className="text-[11px] font-black uppercase tracking-[0.12em] mb-1"
                style={{ color: "rgba(180,150,255,0.7)" }}
              >
                GİZLİLİK KORUMALI
              </p>
              <p
                className="text-[13px] leading-relaxed"
                style={{ color: TEXT_DIM }}
              >
                Eşleşmeler tamamen anonimdir. Sakin bir nefes alın, birazdan
                biriyle eşleşeceksiniz.
              </p>
            </div>
          </div>
        </motion.div>

        {/* Chat tip toggle */}
        <AnimatePresence>
          {tipOpen && (
            <motion.div
              key="tip-card"
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: "auto", marginBottom: 12 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
              className="relative overflow-hidden rounded-3xl"
            >
              <div
                className="px-5 py-4"
                style={{
                  background:
                    "linear-gradient(135deg, rgba(100,70,200,0.18), rgba(80,50,160,0.12))",
                  border: `1px solid ${BORDER_MED}`,
                }}
              >
                <div
                  className="absolute inset-x-0 top-0 h-px"
                  style={{
                    background:
                      "linear-gradient(90deg, transparent, rgba(200,170,255,0.5), transparent)",
                  }}
                />
                <div className="flex items-center gap-2 mb-3">
                  <LightbulbFilament
                    size={14}
                    weight="fill"
                    style={{ color: "rgba(220,190,255,0.8)" }}
                  />
                  <span
                    className="text-[10px] font-black uppercase tracking-[0.14em]"
                    style={{ color: "rgba(180,150,255,0.65)" }}
                  >
                    SOHBET İPUCU
                  </span>
                </div>
                <motion.p
                  key={tipIdx}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="text-[14px] leading-relaxed mb-4"
                  style={{ color: TEXT_DIM, fontStyle: "italic" }}
                >
                  &ldquo;{CHAT_TIPS[tipIdx % CHAT_TIPS.length]}&rdquo;
                </motion.p>
                <button
                  type="button"
                  onClick={() => setTipIdx((i) => (i + 1) % CHAT_TIPS.length)}
                  className="flex items-center gap-2 text-[12px] font-semibold"
                  style={{ color: "rgba(180,150,255,0.7)" }}
                >
                  <motion.span
                    animate={{ rotate: [0, 0] }}
                    whileTap={{ rotate: 180 }}
                    transition={{ duration: 0.3 }}
                  >
                    <ArrowsClockwise size={14} />
                  </motion.span>
                  Başka ipucu
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.48, duration: 0.4 }}
          className="flex flex-col gap-3 mt-auto"
        >
          {/* Tip toggle button */}
          <button
            type="button"
            onClick={() => setTipOpen((v) => !v)}
            className="w-full rounded-2xl py-3.5 text-[13px] font-semibold flex items-center justify-center gap-2 transition"
            style={{
              background: tipOpen
                ? "rgba(160,120,255,0.1)"
                : "rgba(255,255,255,0.05)",
              border: `1px solid ${tipOpen ? BORDER_MED : BORDER_SUBTLE}`,
              color: tipOpen ? "rgba(200,170,255,0.9)" : TEXT_DIM,
            }}
          >
            <LightbulbFilament
              size={16}
              weight={tipOpen ? "fill" : "regular"}
            />
            {tipOpen ? "İpucunu Kapat" : "Sohbet İpucu Al"}
          </button>

          {/* Main CTA */}
          <motion.button
            type="button"
            onClick={handleEnter}
            whileTap={{ scale: 0.97 }}
            className="w-full rounded-2xl py-4 text-[15px] font-black text-white flex items-center justify-center gap-2.5 relative overflow-hidden"
            style={terracottaBtn()}
          >
            <ShimmerOverlay />
            <GlossLine />
            <Ghost size={20} weight="duotone" />
            <span style={{ letterSpacing: "0.01em" }}>Beni Eşleştir</span>
          </motion.button>

          <p
            className="text-center text-[11px]"
            style={{ color: "rgba(255,255,255,0.18)" }}
          >
            Devam ederek Gizlilik Koşulları&#39;nı kabul etmiş olursun
          </p>
        </motion.div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SCREEN 2 — MOOD PICKER
══════════════════════════════════════════════════════════ */
function MoodPickerScreen({
  onMatch,
  onBack,
}: {
  onMatch: (moods: string[]) => void;
  onBack: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  return (
    <div
      className="flex flex-col h-full relative"
      style={{ background: gradBg() }}
    >
      <FloatingOrbs />
      <StatusBar />
      <div
        className="relative z-10 flex items-center px-5 py-2"
        style={{ minHeight: 52 }}
      >
        <button
          type="button"
          onClick={onBack}
          className="flex h-9 w-9 items-center justify-center rounded-full transition"
          style={{
            background: "rgba(255,255,255,0.06)",
            border: `1px solid ${BORDER_SUBTLE}`,
          }}
        >
          <ArrowLeft size={20} style={{ color: TEXT_DIM }} />
        </button>
        <span
          className="mx-auto text-[10px] font-black uppercase tracking-[0.2em]"
          style={{ color: "rgba(180,160,255,0.45)" }}
        >
          GÖLGE SOHBET
        </span>
        <div className="h-9 w-9" />
      </div>

      <div
        className="relative z-10 flex-1 px-6 pt-2 pb-8 flex flex-col overflow-y-auto"
        style={{ scrollbarWidth: "none" }}
      >
        <div className="mb-7">
          <h2
            className="text-[26px] font-black text-white mb-2 leading-snug"
            style={{ letterSpacing: "-0.02em" }}
          >
            Şu an ne <span style={{ color: LAVENDER }}>hissediyorsun?</span>
          </h2>
          <p className="text-[13px]" style={{ color: TEXT_MUTED }}>
            Seçimler anonimdir ve eşleşme sürecinde kullanılır.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-8">
          {MOOD_TAGS.map((mood, i) => {
            const isOn = selected.includes(mood.id);
            return (
              <motion.button
                key={mood.id}
                type="button"
                onClick={() => toggle(mood.id)}
                whileTap={{ scale: 0.94 }}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.07, duration: 0.32 }}
                className="rounded-3xl px-4 py-5 text-left flex flex-col gap-2.5 relative overflow-hidden"
                style={{
                  background: isOn
                    ? "linear-gradient(145deg, hsl(258,50%,28%) 0%, hsl(235,45%,22%) 100%)"
                    : `linear-gradient(145deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.02) 100%)`,
                  border: isOn
                    ? `1.5px solid ${BORDER_MED}`
                    : `1.5px solid ${BORDER_SUBTLE}`,
                  boxShadow: isOn
                    ? "0 6px 22px rgba(120,80,220,0.25), inset 0 1px 0 rgba(255,255,255,0.08)"
                    : "inset 0 1px 0 rgba(255,255,255,0.03)",
                }}
              >
                {isOn && (
                  <div
                    className="absolute inset-x-4 top-0 h-px"
                    style={{
                      background:
                        "linear-gradient(90deg, transparent, rgba(200,170,255,0.45), transparent)",
                    }}
                  />
                )}
                <div
                  className="h-9 w-9 rounded-2xl flex items-center justify-center text-xl"
                  style={{
                    background: isOn
                      ? "rgba(255,255,255,0.12)"
                      : "rgba(255,255,255,0.05)",
                    border: `1px solid ${isOn ? BORDER_MED : BORDER_SUBTLE}`,
                  }}
                >
                  {mood.emoji}
                </div>
                <span
                  className="text-[13px] font-bold leading-snug"
                  style={{ color: isOn ? TEXT_MAIN : TEXT_MUTED }}
                >
                  {mood.label}
                </span>
                {isOn && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="absolute top-3 right-3 h-4 w-4 rounded-full flex items-center justify-center"
                    style={{ background: "rgba(180,140,255,0.7)" }}
                  >
                    <svg width="8" height="6" viewBox="0 0 8 6" fill="none">
                      <path
                        d="M1 3l2 2 4-4"
                        stroke="white"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </motion.div>
                )}
              </motion.button>
            );
          })}
        </div>

        <motion.button
          type="button"
          onClick={() => onMatch(selected)}
          whileTap={{ scale: 0.97 }}
          className="w-full rounded-2xl py-4 text-[15px] font-black text-white flex items-center justify-center gap-2.5 relative overflow-hidden mt-auto"
          style={
            selected.length > 0
              ? terracottaBtn()
              : {
                  background: "rgba(255,255,255,0.06)",
                  border: `1px solid ${BORDER_SUBTLE}`,
                  color: TEXT_MUTED,
                }
          }
          transition={{ duration: 0.3, ease: "easeOut" } as any}
        >
          {selected.length > 0 && (
            <>
              <ShimmerOverlay />
              <GlossLine />
            </>
          )}
          <Sparkle
            size={18}
            weight="fill"
            style={{
              color:
                selected.length > 0
                  ? "rgba(255,255,255,0.85)"
                  : "rgba(255,255,255,0.2)",
            }}
          />
          {selected.length > 0 ? "Eşleşme Bul" : "Atlayarak Devam Et"}
        </motion.button>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SCREEN 3 — MATCHING
══════════════════════════════════════════════════════════ */
function MatchingScreen({
  onMatched,
  onCancel,
}: {
  onMatched: () => void;
  onCancel: () => void;
}) {
  const [secs, setSecs] = useState(0);
  const [progress, setProgress] = useState(0);
  const [noMatch, setNoMatch] = useState(false);

  useEffect(() => {
    const s = setInterval(() => setSecs((v) => v + 1), 1000);
    const p = setInterval(() => {
      setProgress((v) => {
        if (v >= 100) {
          clearInterval(p);
          setTimeout(onMatched, 500);
          return 100;
        }
        return v + 2.4;
      });
    }, 80);
    return () => {
      clearInterval(s);
      clearInterval(p);
    };
  }, [onMatched]);

  const timeStr = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;

  if (noMatch) {
    return (
      <div
        className="flex flex-col h-full relative"
        style={{ background: gradBg() }}
      >
        <FloatingOrbs />
        <StatusBar />
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-6 px-8 text-center">
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="h-20 w-20 rounded-full flex items-center justify-center"
            style={{
              background: "rgba(255,255,255,0.05)",
              border: `1.5px dashed rgba(255,255,255,0.15)`,
            }}
          >
            <Ghost
              size={36}
              weight="duotone"
              style={{ color: "rgba(200,180,255,0.5)" }}
            />
          </motion.div>
          <div>
            <h2
              className="text-[22px] font-black text-white mb-2 leading-snug"
              style={{ letterSpacing: "-0.02em" }}
            >
              Uygun eşleşme bulunamadı
            </h2>
            <p className="text-[14px]" style={{ color: TEXT_DIM }}>
              Biraz sonra tekrar deneyebilir veya sohbet ipucu alabilirsin.
            </p>
          </div>
          <div className="flex flex-col gap-3 w-full">
            <motion.button
              type="button"
              onClick={() => {
                setNoMatch(false);
                setProgress(0);
                setSecs(0);
              }}
              whileTap={{ scale: 0.97 }}
              className="w-full rounded-2xl py-4 text-[15px] font-black text-white flex items-center justify-center gap-2 relative overflow-hidden"
              style={terracottaBtn()}
            >
              <ShimmerOverlay />
              <GlossLine />
              <ArrowsClockwise size={18} weight="bold" />
              Tekrar Dene
            </motion.button>
            <button
              type="button"
              onClick={onCancel}
              className="w-full rounded-2xl py-3.5 text-[14px] font-semibold"
              style={{
                background: "rgba(255,255,255,0.05)",
                border: `1px solid ${BORDER_SUBTLE}`,
                color: TEXT_DIM,
              }}
            >
              Geri Dön
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col h-full relative"
      style={{ background: gradBg() }}
    >
      <FloatingOrbs />
      <StatusBar />

      {/* Status pill */}
      <div className="relative z-10 flex items-center justify-center px-5 pt-4 pb-2">
        <div
          className="flex items-center gap-2.5 rounded-full px-4 py-2"
          style={{
            background: "rgba(100,70,200,0.18)",
            border: `1px solid ${BORDER_MED}`,
          }}
        >
          <motion.div
            className="h-2 w-2 rounded-full"
            style={{ background: VIOLET }}
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 1.2, repeat: Infinity }}
          />
          <span
            className="text-[12px] font-bold"
            style={{ color: "rgba(200,170,255,0.85)" }}
          >
            Aranıyor ··· {timeStr}
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full transition"
            style={{ background: "rgba(255,255,255,0.08)" }}
          >
            <X
              size={10}
              weight="bold"
              style={{ color: "rgba(255,255,255,0.55)" }}
            />
          </button>
        </div>
      </div>

      <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-8 px-8">
        {/* Two avatar connectors */}
        <div className="flex items-center gap-0 w-full justify-center">
          {/* User */}
          <div className="flex flex-col items-center gap-2">
            <UserAvatar size={72} ring speaking />
            <span
              className="text-[11px] font-semibold"
              style={{ color: TEXT_MUTED }}
            >
              Sen
            </span>
          </div>

          {/* Dotted connecting line with ghost */}
          <div className="flex-1 flex flex-col items-center gap-1 relative px-2">
            <div className="flex items-center w-full gap-0">
              {Array.from({ length: 8 }).map((_, i) => (
                <motion.div
                  key={i}
                  className="flex-1 h-0.5 rounded-full"
                  style={{ background: BORDER_MED }}
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{
                    duration: 1.2,
                    delay: i * 0.1,
                    repeat: Infinity,
                  }}
                />
              ))}
            </div>
            <motion.div
              className="absolute -translate-y-1/2"
              style={{ top: "50%" }}
              animate={{ y: ["-50%", "-58%", "-50%"] }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <div
                className="h-10 w-10 rounded-full flex items-center justify-center"
                style={{
                  background:
                    "radial-gradient(circle at 35% 35%, hsl(258,45%,36%), hsl(230,22%,14%))",
                  border: `1.5px solid ${BORDER_MED}`,
                  boxShadow: `0 0 20px rgba(140,100,220,0.3)`,
                }}
              >
                <Ghost
                  size={20}
                  weight="duotone"
                  style={{ color: "rgba(230,220,255,0.8)" }}
                />
              </div>
            </motion.div>
          </div>

          {/* Unknown partner */}
          <div className="flex flex-col items-center gap-2">
            <motion.div
              animate={{ opacity: [0.5, 0.85, 0.5] }}
              transition={{ duration: 2, repeat: Infinity }}
              className="relative"
            >
              <div
                className="h-[72px] w-[72px] rounded-full flex items-center justify-center"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: `1.5px dashed rgba(200,180,255,0.2)`,
                }}
              >
                <Question
                  size={30}
                  weight="duotone"
                  style={{ color: "rgba(200,180,255,0.4)" }}
                />
              </div>
            </motion.div>
            <span
              className="text-[11px] font-semibold"
              style={{ color: TEXT_MUTED }}
            >
              Partner
            </span>
          </div>
        </div>

        <div className="text-center">
          <h2
            className="text-[22px] font-black text-white mb-2 leading-snug"
            style={{ letterSpacing: "-0.02em" }}
          >
            Bağlantı Aranıyor
          </h2>
          <p className="text-[13px]" style={{ color: TEXT_DIM }}>
            Sana en uygun kişi bulunana kadar <br />
            güvenli bir şekilde bekliyoruz.
          </p>
        </div>

        {/* Anonymous badge */}
        <div
          className="flex items-center gap-2 rounded-full px-4 py-2"
          style={{
            background: "rgba(255,255,255,0.04)",
            border: `1px solid ${BORDER_SUBTLE}`,
          }}
        >
          <EyeSlash
            size={13}
            weight="fill"
            style={{ color: "rgba(160,120,255,0.8)" }}
          />
          <span
            className="text-[11px] font-bold uppercase tracking-[0.1em]"
            style={{ color: TEXT_MUTED }}
          >
            TAMAMEN ANONİM
          </span>
        </div>

        {/* Progress */}
        <div
          className="w-full max-w-[240px] rounded-full overflow-hidden"
          style={{ height: 3, background: "rgba(255,255,255,0.07)" }}
        >
          <motion.div
            className="h-full rounded-full"
            style={{
              width: `${progress}%`,
              background: `linear-gradient(90deg, ${VIOLET}, hsl(280,45%,62%))`,
            }}
            transition={{ duration: 0.1 }}
          />
        </div>

        {/* Dev test button */}
        <button
          type="button"
          onClick={onMatched}
          className="rounded-full px-4 py-2 text-[11px] font-bold border"
          style={{
            background: "rgba(255,200,60,0.08)",
            borderColor: "rgba(255,200,60,0.2)",
            color: "rgba(255,200,100,0.6)",
          }}
        >
          ⚡ Hemen Eşleştir (Test)
        </button>

        <button
          type="button"
          onClick={onCancel}
          className="rounded-full px-6 py-2.5 text-[13px] font-semibold"
          style={{
            background: "rgba(255,255,255,0.05)",
            border: `1px solid ${BORDER_SUBTLE}`,
            color: TEXT_MUTED,
          }}
        >
          Aramayı İptal Et
        </button>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SCREEN 4 — MATCH FOUND
══════════════════════════════════════════════════════════ */
function MatchFoundScreen({
  onStart,
  onDecline,
}: {
  onStart: () => void;
  onDecline: () => void;
}) {
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    const t = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(t);
          onStart();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [onStart]);

  return (
    <div
      className="flex flex-col h-full relative"
      style={{ background: gradBg() }}
    >
      <FloatingOrbs />
      <StatusBar />
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center">
        {/* Avatars with connection */}
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, type: "spring" }}
          className="flex items-center gap-4"
        >
          <GhostAvatar size={68} colorIdx={1} ring speaking />
          <motion.div
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ duration: 1.5, repeat: Infinity }}
            className="flex h-12 w-12 items-center justify-center rounded-full"
            style={{
              background:
                "linear-gradient(135deg, rgba(205,94,60,0.2), rgba(160,120,255,0.2))",
              border: `1.5px solid ${BORDER_MED}`,
            }}
          >
            <Heart size={20} weight="fill" style={{ color: TERRACOTTA }} />
          </motion.div>
          <UserAvatar size={68} ring speaking />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h2
            className="text-[28px] font-black text-white mb-1 leading-tight"
            style={{ letterSpacing: "-0.025em" }}
          >
            Eşleşme Bulundu!
          </h2>
          <p className="text-[14px]" style={{ color: TEXT_DIM }}>
            Sohbet{" "}
            <span style={{ color: TERRACOTTA, fontWeight: 700 }}>
              {countdown}
            </span>{" "}
            saniye içinde başlıyor...
          </p>
        </motion.div>

        {/* Safety checklist card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="w-full rounded-3xl px-5 py-4 relative overflow-hidden"
          style={{
            background:
              "linear-gradient(135deg, rgba(90,60,180,0.14), rgba(60,40,140,0.08))",
            border: `1px solid ${BORDER_SUBTLE}`,
          }}
        >
          <div
            className="absolute inset-x-0 top-0 h-px"
            style={{
              background:
                "linear-gradient(90deg, transparent, rgba(180,150,255,0.3), transparent)",
            }}
          />
          {[
            "Karşı tarafı tanımıyorsun — kişisel bilgilerini paylaşma.",
            "Derin bir nefes al, sakin ol.",
            "İlk adımı sen at, konuşmayı sen başlat.",
            "Sohbet şifreli ve anonimdir.",
          ].map((item, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.4 + i * 0.1 }}
              className="flex items-start gap-3 py-2 border-b last:border-b-0"
              style={{ borderColor: BORDER_SUBTLE }}
            >
              <CheckCircle
                size={16}
                weight="fill"
                style={{
                  color: "rgba(160,120,255,0.7)",
                  flexShrink: 0,
                  marginTop: 1,
                }}
              />
              <span
                className="text-[13px] leading-relaxed"
                style={{ color: TEXT_DIM }}
              >
                {item}
              </span>
            </motion.div>
          ))}
        </motion.div>

        {/* Actions */}
        <div className="flex flex-col gap-3 w-full">
          <motion.button
            type="button"
            onClick={onStart}
            whileTap={{ scale: 0.97 }}
            className="w-full rounded-2xl py-4 text-[15px] font-black text-white flex items-center justify-center gap-2.5 relative overflow-hidden"
            style={terracottaBtn()}
          >
            <ShimmerOverlay />
            <GlossLine />
            Hazırım
          </motion.button>
          <button
            type="button"
            onClick={onDecline}
            className="w-full rounded-2xl py-3.5 text-[14px] font-semibold"
            style={{
              background: "rgba(255,255,255,0.05)",
              border: `1px solid ${BORDER_SUBTLE}`,
              color: TEXT_DIM,
            }}
          >
            Vazgeç
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SCREEN 5 — ACTIVE CALL
══════════════════════════════════════════════════════════ */
type ChatMode = "text" | "voice" | "video";

function ActiveChatScreen({ onEnd }: { onEnd: () => void }) {
  const [mode, setMode] = useState<ChatMode>("text");
  const [messages, setMessages] = useState<typeof INIT_MSGS>(INIT_MSGS);
  const [input, setInput] = useState("");
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [showRevealSheet, setShowRevealSheet] = useState(false);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [showCameraSheet, setShowCameraSheet] = useState(false);
  const [cameraRequestSent, setCameraRequestSent] = useState(false);
  const [showQuestion, setShowQuestion] = useState(false);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [showSafety, setShowSafety] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [partnerSpeaking, setPartnerSpeaking] = useState(false);
  const [connectionState, setConnectionState] = useState<
    "ok" | "weak" | "lost"
  >("ok");
  const [showChat, setShowChat] = useState(false);
  const [timer, setTimer] = useState(0);
  const messagesEnd = useRef<HTMLDivElement>(null);
  const matchName = GHOST_NAMES[1];

  useEffect(() => {
    const t = setInterval(() => setTimer((s) => s + 1), 1000);
    const ps = setInterval(() => setPartnerSpeaking((v) => !v), 2800);
    return () => {
      clearInterval(t);
      clearInterval(ps);
    };
  }, []);

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function fmt(s: number) {
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function send() {
    const t = input.trim();
    if (!t) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `m${Date.now()}`,
        text: t,
        mine: true,
        time: new Date().toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        system: false,
      },
    ]);
    setInput("");
  }

  function sendQuestion() {
    const q = QUESTIONS[questionIdx % QUESTIONS.length];
    setMessages((prev) => [
      ...prev,
      {
        id: `q${Date.now()}`,
        text: `❓ ${q}`,
        mine: true,
        time: new Date().toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        system: true,
      },
    ]);
    setShowQuestion(false);
  }

  const isAV = mode === "voice" || mode === "video";

  return (
    <div
      className="flex flex-col h-full relative"
      style={{ background: isAV ? BG_DARK : gradBg() }}
    >
      {!isAV && <FloatingOrbs />}
      <StatusBar />

      {/* ── Header ── */}
      <div
        className="relative z-10 flex items-center justify-between px-4 py-2 border-b"
        style={{ borderColor: BORDER_SUBTLE, minHeight: 52 }}
      >
        <div className="flex items-center gap-2.5">
          <GhostAvatar
            size={36}
            colorIdx={1}
            ring={isAV}
            speaking={partnerSpeaking}
          />
          <div>
            <p
              className="text-[13px] font-bold leading-snug"
              style={{ color: TEXT_MAIN }}
            >
              {matchName}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <motion.span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: "#4ade80" }}
                animate={{ opacity: [1, 0.4, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              />
              <span
                className="text-[11px] font-medium"
                style={{ color: TEXT_MUTED }}
              >
                Anonim · {fmt(timer)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Section label */}
          <span
            className="text-[9px] font-black uppercase tracking-[0.15em] mr-1"
            style={{ color: "rgba(180,160,255,0.35)" }}
          >
            GÖLGE SOHBET
          </span>

          {/* Mode switcher pill */}
          <div
            className="flex items-center gap-0.5 rounded-full px-1.5 py-1"
            style={{
              background: "rgba(255,255,255,0.05)",
              border: `1px solid ${BORDER_SUBTLE}`,
            }}
          >
            {(
              [
                ["text", ChatCircle],
                ["voice", Microphone],
                ["video", VideoCamera],
              ] as [ChatMode, any][]
            ).map(([m, Icon]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className="flex h-7 w-7 items-center justify-center rounded-full transition"
                style={{
                  background:
                    mode === m ? "rgba(255,255,255,0.14)" : "transparent",
                  color: mode === m ? "white" : "rgba(255,255,255,0.35)",
                }}
              >
                <Icon size={15} weight="fill" />
              </button>
            ))}
          </div>

          {/* Safety / more */}
          <button
            type="button"
            onClick={() => setShowSafety(true)}
            className="flex h-8 w-8 items-center justify-center rounded-full"
            style={{
              background: "rgba(255,255,255,0.05)",
              border: `1px solid ${BORDER_SUBTLE}`,
            }}
          >
            <DotsThreeOutline
              size={15}
              weight="fill"
              style={{ color: TEXT_DIM }}
            />
          </button>

          {/* End */}
          <button
            type="button"
            onClick={() => setShowEndConfirm(true)}
            className="flex h-8 w-8 items-center justify-center rounded-full"
            style={{
              background: "hsl(0,60%,38%)",
              boxShadow: "0 2px 10px rgba(180,40,40,0.35)",
            }}
          >
            <X size={14} weight="bold" style={{ color: "white" }} />
          </button>
        </div>
      </div>

      {/* ── Connection warning banner ── */}
      <AnimatePresence>
        {connectionState === "weak" && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="relative z-10 flex items-center gap-2 px-4 py-2"
            style={{
              background: "rgba(255,160,40,0.1)",
              borderBottom: "1px solid rgba(255,160,40,0.15)",
            }}
          >
            <WifiSlash size={13} style={{ color: "rgba(255,180,60,0.8)" }} />
            <span
              className="text-[12px] font-semibold"
              style={{ color: "rgba(255,180,60,0.8)" }}
            >
              Bağlantı zayıf
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── VIDEO MODE ── */}
      {mode === "video" && (
        <div className="flex-1 flex flex-col relative">
          {/* Remote video area */}
          <div
            className="flex-1 flex items-center justify-center relative overflow-hidden"
            style={{ background: BG_MID }}
          >
            <motion.div
              animate={{ scale: [1, 1.03, 1] }}
              transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            >
              <GhostAvatar
                size={100}
                colorIdx={1}
                ring
                speaking={partnerSpeaking}
              />
            </motion.div>
            <div
              className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full px-3 py-1.5"
              style={{
                background: "rgba(0,0,0,0.55)",
                backdropFilter: "blur(12px)",
                border: `1px solid ${BORDER_SUBTLE}`,
              }}
            >
              <motion.span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: "#4ade80" }}
                animate={{ opacity: [1, 0.4, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              />
              <span className="text-[12px] font-bold text-white">
                {matchName}
              </span>
              {partnerSpeaking && (
                <div className="flex items-end gap-[2px] h-3 ml-1">
                  {[50, 90, 60, 80, 45].map((h, i) => (
                    <motion.div
                      key={i}
                      className="w-[2px] rounded-full"
                      style={{ height: `${h}%`, background: "#4ade80" }}
                      animate={{ scaleY: [1, 0.3, 1] }}
                      transition={{ duration: 0.5 + i * 0.1, repeat: Infinity }}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Camera approval strip */}
            {!camOn && (
              <div
                className="absolute bottom-14 left-4 right-4 flex items-center gap-2 rounded-2xl px-3 py-2.5"
                style={{
                  background: "rgba(0,0,0,0.55)",
                  backdropFilter: "blur(12px)",
                  border: `1px solid ${BORDER_SUBTLE}`,
                }}
              >
                <Lock
                  size={12}
                  weight="fill"
                  style={{ color: "rgba(160,120,255,0.7)" }}
                />
                <span
                  className="text-[11px] flex-1"
                  style={{ color: TEXT_DIM }}
                >
                  Kamera açmak için karşılıklı onay gereklidir
                </span>
                <button
                  type="button"
                  onClick={() => setShowCameraSheet(true)}
                  className="rounded-full px-3 py-1 text-[11px] font-bold"
                  style={{
                    background: "rgba(160,120,255,0.18)",
                    border: `1px solid ${BORDER_MED}`,
                    color: "rgba(200,170,255,0.9)",
                  }}
                >
                  İstek Gönder
                </button>
              </div>
            )}
          </div>

          {/* Self PiP */}
          <motion.div
            drag
            dragConstraints={{ top: 0, bottom: 200, left: -120, right: 20 }}
            className="absolute top-4 right-4 rounded-2xl overflow-hidden cursor-grab active:cursor-grabbing z-20"
            style={{
              width: 90,
              height: 120,
              background: "hsl(280,25%,14%)",
              border: `2px solid ${BORDER_MED}`,
              boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
            }}
          >
            <div className="w-full h-full flex items-center justify-center">
              {camOn ? (
                <UserAvatar size={48} />
              ) : (
                <div className="flex flex-col items-center gap-1">
                  <VideoCameraSlash
                    size={20}
                    style={{ color: "rgba(255,255,255,0.35)" }}
                  />
                  <span
                    className="text-[10px]"
                    style={{ color: "rgba(255,255,255,0.25)" }}
                  >
                    Kapalı
                  </span>
                </div>
              )}
            </div>
          </motion.div>

          {/* Video controls */}
          <div
            className="flex items-center justify-around px-6 py-4"
            style={{
              background: "rgba(0,0,0,0.5)",
              backdropFilter: "blur(18px)",
            }}
          >
            {[
              {
                label: micOn ? "Mikrofon" : "Kapalı",
                icon: micOn ? Microphone : MicrophoneSlash,
                on: micOn,
                onClick: () => setMicOn((v) => !v),
                danger: !micOn,
              },
              {
                label: camOn ? "Kamera" : "Kapalı",
                icon: camOn ? VideoCamera : VideoCameraSlash,
                on: camOn,
                onClick: () =>
                  camOn ? setCamOn(false) : setShowCameraSheet(true),
                danger: !camOn,
              },
              {
                label: speakerOn ? "Hoparlör" : "Kapalı",
                icon: speakerOn ? SpeakerHigh : SpeakerSlash,
                on: speakerOn,
                onClick: () => setSpeakerOn((v) => !v),
                danger: false,
              },
              {
                label: "Bitir",
                icon: PhoneDisconnect,
                on: false,
                onClick: () => setShowEndConfirm(true),
                danger: true,
              },
            ].map(({ label, icon: Icon, on, onClick, danger }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                className="flex flex-col items-center gap-1.5"
              >
                <div
                  className="h-12 w-12 rounded-full flex items-center justify-center"
                  style={{
                    background:
                      danger && !on
                        ? "hsl(0,60%,40%)"
                        : on
                          ? "rgba(255,255,255,0.1)"
                          : "rgba(255,255,255,0.06)",
                    boxShadow:
                      danger && !on ? "0 4px 12px rgba(180,40,40,0.4)" : "none",
                  }}
                >
                  <Icon size={22} weight="fill" className="text-white" />
                </div>
                <span className="text-[10px]" style={{ color: TEXT_MUTED }}>
                  {label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── VOICE MODE ── */}
      {mode === "voice" && (
        <div className="flex-1 flex flex-col items-center justify-center gap-6 px-8 pb-4 relative z-10">
          {/* Two participant panels */}
          <div className="flex items-end gap-8 w-full justify-center">
            <div className="flex flex-col items-center gap-2">
              <div
                className="rounded-3xl p-5 flex flex-col items-center gap-3"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: `1px solid ${BORDER_SUBTLE}`,
                  minWidth: 120,
                }}
              >
                <GhostAvatar
                  size={64}
                  colorIdx={1}
                  ring
                  speaking={partnerSpeaking}
                />
                <span
                  className="text-[12px] font-bold"
                  style={{ color: TEXT_DIM }}
                >
                  PARTNER
                </span>
                <div
                  className="flex items-center gap-1 rounded-full px-2.5 py-1"
                  style={{
                    background: partnerSpeaking
                      ? "rgba(80,200,120,0.1)"
                      : "rgba(255,255,255,0.05)",
                    border: `1px solid ${partnerSpeaking ? "rgba(80,200,120,0.2)" : BORDER_SUBTLE}`,
                  }}
                >
                  {partnerSpeaking ? (
                    <div className="flex items-end gap-[2px] h-3">
                      {[60, 90, 50, 80, 40].map((h, i) => (
                        <motion.div
                          key={i}
                          className="w-[2px] rounded-full"
                          style={{ height: `${h}%`, background: "#4ade80" }}
                          animate={{ scaleY: [1, 0.3, 1] }}
                          transition={{
                            duration: 0.5 + i * 0.1,
                            repeat: Infinity,
                          }}
                        />
                      ))}
                    </div>
                  ) : (
                    <MicrophoneSlash size={12} style={{ color: TEXT_MUTED }} />
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center gap-2">
              <div
                className="rounded-3xl p-5 flex flex-col items-center gap-3"
                style={{
                  background: "rgba(205,94,60,0.05)",
                  border: `1px solid rgba(205,94,60,0.15)`,
                  minWidth: 120,
                }}
              >
                <UserAvatar size={64} ring speaking={micOn} />
                <span
                  className="text-[12px] font-bold"
                  style={{ color: TEXT_DIM }}
                >
                  SEN
                </span>
                <div
                  className="flex items-center gap-1 rounded-full px-2.5 py-1"
                  style={{
                    background: micOn
                      ? "rgba(205,94,60,0.1)"
                      : "rgba(255,255,255,0.05)",
                    border: `1px solid ${micOn ? "rgba(205,94,60,0.25)" : BORDER_SUBTLE}`,
                  }}
                >
                  {micOn ? (
                    <div className="flex items-end gap-[2px] h-3">
                      {[40, 70, 55, 90, 65].map((h, i) => (
                        <motion.div
                          key={i}
                          className="w-[2px] rounded-full"
                          style={{ height: `${h}%`, background: TERRACOTTA }}
                          animate={{ scaleY: [1, 0.3, 1] }}
                          transition={{
                            duration: 0.5 + i * 0.1,
                            repeat: Infinity,
                          }}
                        />
                      ))}
                    </div>
                  ) : (
                    <MicrophoneSlash size={12} style={{ color: TEXT_MUTED }} />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Security strip */}
          <div
            className="w-full flex items-center gap-2 rounded-2xl px-4 py-2.5"
            style={{
              background: "rgba(100,70,200,0.1)",
              border: `1px solid ${BORDER_SUBTLE}`,
            }}
          >
            <Lock
              size={12}
              weight="fill"
              style={{ color: "rgba(160,120,255,0.7)" }}
            />
            <span className="text-[11px]" style={{ color: TEXT_DIM }}>
              Kamera açmak için karşılıklı onay gereklidir
            </span>
          </div>

          {/* Controls row */}
          <div className="flex items-center justify-around w-full">
            {/* Camera request */}
            <button
              type="button"
              onClick={() => setShowCameraSheet(true)}
              className="flex flex-col items-center gap-2"
            >
              <div
                className="h-14 w-14 rounded-full flex items-center justify-center"
                style={{
                  background: "rgba(255,255,255,0.07)",
                  border: `1px solid ${BORDER_SUBTLE}`,
                }}
              >
                <VideoCamera
                  size={24}
                  weight="fill"
                  style={{ color: "rgba(255,255,255,0.45)" }}
                />
              </div>
              <span className="text-[10px]" style={{ color: TEXT_MUTED }}>
                Kamera
              </span>
            </button>

            {/* Mic — largest */}
            <button
              type="button"
              onClick={() => setMicOn((v) => !v)}
              className="flex flex-col items-center gap-2"
            >
              <motion.div
                className="h-16 w-16 rounded-full flex items-center justify-center"
                style={{
                  background: micOn
                    ? "linear-gradient(135deg, hsl(258,55%,44%), hsl(230,50%,36%))"
                    : "hsl(0,60%,40%)",
                  boxShadow: micOn
                    ? "0 6px 24px rgba(120,80,220,0.45)"
                    : "0 6px 24px rgba(180,40,40,0.4)",
                }}
                animate={
                  micOn
                    ? {
                        boxShadow: [
                          "0 6px 24px rgba(120,80,220,0.3)",
                          "0 6px 28px rgba(120,80,220,0.55)",
                          "0 6px 24px rgba(120,80,220,0.3)",
                        ],
                      }
                    : {}
                }
                transition={{ duration: 1.8, repeat: Infinity }}
              >
                {micOn ? (
                  <Microphone size={28} weight="fill" className="text-white" />
                ) : (
                  <MicrophoneSlash
                    size={28}
                    weight="fill"
                    className="text-white"
                  />
                )}
              </motion.div>
              <span className="text-[10px]" style={{ color: TEXT_MUTED }}>
                {micOn ? "Ses Açık" : "Sessiz"}
              </span>
            </button>

            {/* Speaker */}
            <button
              type="button"
              onClick={() => setSpeakerOn((v) => !v)}
              className="flex flex-col items-center gap-2"
            >
              <div
                className="h-14 w-14 rounded-full flex items-center justify-center"
                style={{
                  background: "rgba(255,255,255,0.07)",
                  border: `1px solid ${BORDER_SUBTLE}`,
                }}
              >
                {speakerOn ? (
                  <SpeakerHigh
                    size={24}
                    weight="fill"
                    style={{ color: "rgba(255,255,255,0.65)" }}
                  />
                ) : (
                  <SpeakerSlash
                    size={24}
                    weight="fill"
                    style={{ color: "rgba(255,255,255,0.35)" }}
                  />
                )}
              </div>
              <span className="text-[10px]" style={{ color: TEXT_MUTED }}>
                Hoparlör
              </span>
            </button>
          </div>

          {/* Lower row: chat + question + end */}
          <div className="flex items-center gap-3 w-full">
            <button
              type="button"
              onClick={() => setShowChat(true)}
              className="flex h-12 w-12 items-center justify-center rounded-full flex-shrink-0"
              style={{
                background: "rgba(255,255,255,0.07)",
                border: `1px solid ${BORDER_SUBTLE}`,
              }}
            >
              <ChatCircle
                size={22}
                weight="fill"
                style={{ color: "rgba(255,255,255,0.5)" }}
              />
            </button>
            <motion.button
              type="button"
              onClick={() => setShowQuestion(true)}
              whileTap={{ scale: 0.97 }}
              className="flex-1 rounded-2xl py-3 text-[13px] font-black flex items-center justify-center gap-2 relative overflow-hidden"
              style={violetBtn()}
            >
              <ShimmerOverlay />
              <GlossLine />
              <LightbulbFilament size={16} weight="fill" />
              Soru Çek
            </motion.button>
            <button
              type="button"
              onClick={() => setShowEndConfirm(true)}
              className="flex h-12 w-12 items-center justify-center rounded-full flex-shrink-0"
              style={{
                background: "hsl(0,60%,38%)",
                boxShadow: "0 4px 14px rgba(180,40,40,0.4)",
              }}
            >
              <PhoneDisconnect size={22} weight="fill" className="text-white" />
            </button>
          </div>

          {/* Safety text */}
          <p className="text-[11px] text-center" style={{ color: TEXT_MUTED }}>
            🔒 Herkese güvenme, güvenliğini ön planda tut.
          </p>
        </div>
      )}

      {/* ── TEXT MODE ── */}
      {mode === "text" && (
        <>
          <div
            className="relative z-10 mx-4 my-2 flex items-center gap-2 rounded-2xl px-3 py-2.5"
            style={{
              background: "rgba(100,70,200,0.1)",
              border: `1px solid ${BORDER_SUBTLE}`,
            }}
          >
            <ShieldCheck
              size={14}
              weight="fill"
              style={{ color: "rgba(120,200,140,0.8)" }}
            />
            <p className="text-[12px] flex-1" style={{ color: TEXT_DIM }}>
              Kimliğin gizli. Kişisel bilgi paylaşmaktan kaçın.
            </p>
            <button type="button" onClick={() => setShowQuestion(true)}>
              <LightbulbFilament
                size={16}
                weight="fill"
                style={{ color: "rgba(200,170,255,0.55)" }}
              />
            </button>
            <button type="button" onClick={() => setShowChat(false)} />
          </div>

          <div
            className="relative z-10 flex-1 overflow-y-auto px-4 py-2 flex flex-col gap-2"
            style={{ scrollbarWidth: "none" }}
          >
            <div className="flex justify-center mb-2">
              <span
                className="text-[11px] font-medium rounded-full px-3 py-1"
                style={{
                  background: "rgba(255,255,255,0.05)",
                  color: TEXT_MUTED,
                }}
              >
                Bugün
              </span>
            </div>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.18 }}
                className={`flex ${msg.mine ? "justify-end" : "justify-start"} gap-2 ${msg.system ? "justify-center" : ""}`}
              >
                {msg.system ? (
                  <span
                    className="text-[11px] font-medium rounded-full px-3 py-1.5"
                    style={{
                      background: "rgba(255,255,255,0.05)",
                      color: TEXT_MUTED,
                      border: `1px solid ${BORDER_SUBTLE}`,
                    }}
                  >
                    {msg.text}
                  </span>
                ) : (
                  <>
                    {!msg.mine && <GhostAvatar size={28} colorIdx={1} />}
                    <div className="max-w-[75%]">
                      <div
                        className="rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed"
                        style={
                          msg.mine
                            ? {
                                background: `linear-gradient(135deg, hsl(258,50%,36%), hsl(230,42%,30%))`,
                                color: TEXT_MAIN,
                                borderBottomRightRadius: 6,
                              }
                            : {
                                background: "rgba(255,255,255,0.06)",
                                color: TEXT_MAIN,
                                border: `1px solid ${BORDER_SUBTLE}`,
                                borderBottomLeftRadius: 6,
                              }
                        }
                      >
                        {msg.text}
                      </div>
                      <div
                        className={`flex mt-0.5 ${msg.mine ? "justify-end" : "justify-start"}`}
                      >
                        <span
                          className="text-[11px]"
                          style={{ color: "rgba(255,255,255,0.2)" }}
                        >
                          {msg.time}
                        </span>
                      </div>
                    </div>
                    {msg.mine && <UserAvatar size={28} />}
                  </>
                )}
              </motion.div>
            ))}
            <div ref={messagesEnd} />
          </div>

          {/* Text input */}
          <div
            className="relative z-10 px-4 py-3 flex items-end gap-2"
            style={{
              borderTop: `1px solid ${BORDER_SUBTLE}`,
              paddingBottom: "max(12px, env(safe-area-inset-bottom))",
            }}
          >
            <div
              className="flex flex-1 items-end gap-2 rounded-2xl px-3 py-2"
              style={{
                background: "rgba(255,255,255,0.06)",
                border: `1px solid ${BORDER_SUBTLE}`,
              }}
            >
              <textarea
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 90)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder="Bir şey yaz..."
                rows={1}
                className="flex-1 resize-none bg-transparent text-[14px] outline-none leading-relaxed"
                style={{
                  color: TEXT_MAIN,
                  maxHeight: 90,
                  fontFamily: "var(--font-sans)",
                  caretColor: VIOLET,
                }}
              />
              <button type="button" className="flex-shrink-0 mb-0.5">
                <Smiley size={18} style={{ color: TEXT_MUTED }} />
              </button>
            </div>
            <motion.button
              type="button"
              onClick={send}
              whileTap={{ scale: 0.9 }}
              className="h-10 w-10 flex items-center justify-center rounded-full flex-shrink-0"
              style={
                input.trim()
                  ? {
                      background: `linear-gradient(135deg, hsl(258,55%,48%), hsl(280,45%,55%))`,
                      boxShadow: "0 4px 14px rgba(120,80,200,0.4)",
                    }
                  : { background: "rgba(255,255,255,0.07)" }
              }
            >
              <PaperPlaneTilt
                size={18}
                weight="fill"
                style={{ color: input.trim() ? "white" : TEXT_MUTED }}
              />
            </motion.button>
          </div>
        </>
      )}

      {/* ─── CAMERA REQUEST SHEET ─── */}
      <AnimatePresence>
        {showCameraSheet && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-end"
            style={{ background: "rgba(0,0,0,0.7)" }}
            onClick={() => setShowCameraSheet(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              className="w-full rounded-t-[32px] px-6 pt-5 pb-10 flex flex-col gap-4 relative overflow-hidden"
              style={{
                background: BG_LIGHT,
                border: `1px solid ${BORDER_SUBTLE}`,
                borderBottomWidth: 0,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="absolute inset-x-0 top-0 h-px"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(180,150,255,0.3), transparent)",
                }}
              />
              <div className="flex justify-center">
                <div
                  className="h-1 w-10 rounded-full"
                  style={{ background: "rgba(255,255,255,0.12)" }}
                />
              </div>
              <div className="flex items-center gap-3">
                <div
                  className="h-10 w-10 rounded-2xl flex items-center justify-center"
                  style={{
                    background: "rgba(160,120,255,0.15)",
                    border: `1px solid ${BORDER_MED}`,
                  }}
                >
                  <VideoCamera
                    size={20}
                    weight="duotone"
                    style={{ color: "rgba(200,170,255,0.9)" }}
                  />
                </div>
                <div>
                  <p className="text-[16px] font-black text-white">
                    Kamera Açma İsteği
                  </p>
                  <p className="text-[12px]" style={{ color: TEXT_MUTED }}>
                    Karşılıklı onay gereklidir
                  </p>
                </div>
              </div>
              {!cameraRequestSent ? (
                <>
                  <p
                    className="text-[14px] leading-relaxed"
                    style={{ color: TEXT_DIM }}
                  >
                    Kameranı açmak için karşı tarafın da onay vermesi gerekiyor.
                  </p>
                  <p className="text-[12px]" style={{ color: TEXT_MUTED }}>
                    🔒 Kendini rahat hissetmiyorsan kameranı açmak zorunda
                    değilsin.
                  </p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setCameraRequestSent(true)}
                      className="w-full rounded-2xl py-3.5 text-[14px] font-black text-white relative overflow-hidden"
                      style={violetBtn()}
                    >
                      <ShimmerOverlay />
                      <GlossLine />
                      İstek Gönder
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCameraSheet(false)}
                      className="w-full rounded-2xl py-3.5 text-[14px] font-semibold"
                      style={{
                        background: "rgba(255,255,255,0.05)",
                        border: `1px solid ${BORDER_SUBTLE}`,
                        color: TEXT_DIM,
                      }}
                    >
                      Vazgeç
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 py-4">
                  <motion.div
                    animate={{ rotate: [0, 360] }}
                    transition={{
                      duration: 1.5,
                      repeat: Infinity,
                      ease: "linear",
                    }}
                  >
                    <ArrowsClockwise
                      size={28}
                      style={{ color: "rgba(180,150,255,0.7)" }}
                    />
                  </motion.div>
                  <p
                    className="text-[14px] font-semibold text-center"
                    style={{ color: TEXT_DIM }}
                  >
                    Karşı tarafın onayı bekleniyor…
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCameraRequestSent(false);
                      setShowCameraSheet(false);
                    }}
                    className="rounded-full px-5 py-2 text-[13px] font-semibold"
                    style={{
                      background: "rgba(255,255,255,0.06)",
                      border: `1px solid ${BORDER_SUBTLE}`,
                      color: TEXT_DIM,
                    }}
                  >
                    Vazgeç
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── QUESTION CARD ─── */}
      <AnimatePresence>
        {showQuestion && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-end"
            style={{ background: "rgba(0,0,0,0.65)" }}
            onClick={() => setShowQuestion(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              className="w-full rounded-t-[32px] px-6 pt-5 pb-10 flex flex-col gap-4 relative overflow-hidden"
              style={{
                background: BG_LIGHT,
                border: `1px solid ${BORDER_SUBTLE}`,
                borderBottomWidth: 0,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="absolute inset-x-0 top-0 h-px"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(200,170,255,0.4), transparent)",
                }}
              />
              <div className="flex justify-center">
                <div
                  className="h-1 w-10 rounded-full"
                  style={{ background: "rgba(255,255,255,0.12)" }}
                />
              </div>
              <div className="flex items-center gap-2 mb-1">
                <LightbulbFilament
                  size={14}
                  weight="fill"
                  style={{ color: "rgba(220,190,255,0.7)" }}
                />
                <span
                  className="text-[10px] font-black uppercase tracking-[0.14em]"
                  style={{ color: TEXT_MUTED }}
                >
                  SORU ÇEK
                </span>
              </div>
              <motion.div
                key={questionIdx}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl px-5 py-4 relative overflow-hidden"
                style={{
                  background:
                    "linear-gradient(135deg, rgba(100,70,200,0.16), rgba(80,50,160,0.1))",
                  border: `1px solid ${BORDER_MED}`,
                }}
              >
                <div
                  className="absolute inset-x-0 top-0 h-px"
                  style={{
                    background:
                      "linear-gradient(90deg, transparent, rgba(200,170,255,0.4), transparent)",
                  }}
                />
                <p
                  className="text-[16px] font-bold leading-relaxed"
                  style={{ color: TEXT_MAIN, fontStyle: "italic" }}
                >
                  &ldquo;{QUESTIONS[questionIdx % QUESTIONS.length]}&rdquo;
                </p>
              </motion.div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setQuestionIdx((i) => (i + 1) % QUESTIONS.length)
                  }
                  className="flex h-11 w-11 items-center justify-center rounded-full"
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    border: `1px solid ${BORDER_SUBTLE}`,
                  }}
                >
                  <ArrowsClockwise size={18} style={{ color: TEXT_DIM }} />
                </button>
                <motion.button
                  type="button"
                  onClick={sendQuestion}
                  whileTap={{ scale: 0.97 }}
                  className="flex-1 rounded-2xl py-3.5 text-[14px] font-black text-white flex items-center justify-center gap-2 relative overflow-hidden"
                  style={violetBtn()}
                >
                  <ShimmerOverlay />
                  <GlossLine />
                  <PaperPlaneTilt size={16} weight="fill" />
                  Sohbete Gönder
                </motion.button>
              </div>
              <button
                type="button"
                onClick={() => setShowQuestion(false)}
                className="w-full rounded-2xl py-3 text-[13px] font-semibold"
                style={{ color: TEXT_MUTED }}
              >
                Kapat
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── REVEAL IDENTITY SHEET ─── */}
      <AnimatePresence>
        {showRevealSheet && !revealed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-end"
            style={{ background: "rgba(0,0,0,0.7)" }}
            onClick={() => setShowRevealSheet(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              className="w-full rounded-t-[32px] px-6 pt-5 pb-10 flex flex-col gap-4 relative overflow-hidden"
              style={{
                background: BG_LIGHT,
                border: `1px solid ${BORDER_SUBTLE}`,
                borderBottomWidth: 0,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center">
                <div
                  className="h-1 w-10 rounded-full"
                  style={{ background: "rgba(255,255,255,0.12)" }}
                />
              </div>
              <div className="flex items-center gap-3">
                <div
                  className="h-10 w-10 rounded-2xl flex items-center justify-center"
                  style={{
                    background: "hsl(36,70%,28%)",
                    border: "1.5px solid hsl(36,65%,48%)",
                  }}
                >
                  <Warning
                    size={20}
                    weight="fill"
                    style={{ color: "hsl(36,80%,68%)" }}
                  />
                </div>
                <div>
                  <p className="text-[16px] font-black text-white">
                    Kimliğini Açmak
                  </p>
                  <p className="text-[12px]" style={{ color: TEXT_MUTED }}>
                    Bu işlem geri alınamaz
                  </p>
                </div>
              </div>
              <p
                className="text-[14px] leading-relaxed"
                style={{ color: TEXT_DIM }}
              >
                Kimliğini açarsan karşı taraf senin profilini görebilir. Emin
                misin?
              </p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRevealed(true);
                    setShowRevealSheet(false);
                  }}
                  className="w-full rounded-2xl py-3.5 text-[14px] font-black text-white relative overflow-hidden"
                  style={terracottaBtn()}
                >
                  <ShimmerOverlay />
                  <GlossLine />
                  Evet, Kimliğimi Aç
                </button>
                <button
                  type="button"
                  onClick={() => setShowRevealSheet(false)}
                  className="w-full rounded-2xl py-3.5 text-[14px] font-semibold"
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    border: `1px solid ${BORDER_SUBTLE}`,
                    color: TEXT_DIM,
                  }}
                >
                  İptal
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── CHAT BOTTOM SHEET ─── */}
      <AnimatePresence>
        {showChat && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-end"
            style={{ background: "rgba(0,0,0,0.55)" }}
            onClick={() => setShowChat(false)}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
              className="w-full rounded-t-[32px] flex flex-col relative overflow-hidden"
              style={{
                background: BG_LIGHT,
                border: `1px solid ${BORDER_SUBTLE}`,
                borderBottomWidth: 0,
                maxHeight: "75vh",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="absolute inset-x-0 top-0 h-px"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(180,150,255,0.3), transparent)",
                }}
              />
              <div
                className="flex items-center justify-between px-5 pt-4 pb-2 border-b"
                style={{ borderColor: BORDER_SUBTLE }}
              >
                <div className="flex justify-center w-10">
                  <div
                    className="h-1 w-10 rounded-full"
                    style={{ background: "rgba(255,255,255,0.12)" }}
                  />
                </div>
                <span
                  className="text-[15px] font-black"
                  style={{ color: TEXT_MAIN }}
                >
                  Sohbet
                </span>
                <button
                  type="button"
                  onClick={() => setShowChat(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full"
                  style={{ background: "rgba(255,255,255,0.07)" }}
                >
                  <X size={14} weight="bold" style={{ color: TEXT_DIM }} />
                </button>
              </div>
              <div
                className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2"
                style={{ scrollbarWidth: "none" }}
              >
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.mine ? "justify-end" : msg.system ? "justify-center" : "justify-start"} gap-2`}
                  >
                    {msg.system ? (
                      <span
                        className="text-[11px] rounded-full px-3 py-1.5"
                        style={{
                          background: "rgba(255,255,255,0.05)",
                          color: TEXT_MUTED,
                        }}
                      >
                        {msg.text}
                      </span>
                    ) : (
                      <>
                        {!msg.mine && <GhostAvatar size={26} colorIdx={1} />}
                        <div className="max-w-[75%]">
                          <div
                            className="rounded-2xl px-3 py-2 text-[13px] leading-relaxed"
                            style={
                              msg.mine
                                ? {
                                    background: `linear-gradient(135deg, hsl(258,50%,36%), hsl(230,42%,30%))`,
                                    color: TEXT_MAIN,
                                  }
                                : {
                                    background: "rgba(255,255,255,0.06)",
                                    color: TEXT_MAIN,
                                    border: `1px solid ${BORDER_SUBTLE}`,
                                  }
                            }
                          >
                            {msg.text}
                          </div>
                          <div
                            className={`flex mt-0.5 ${msg.mine ? "justify-end" : "justify-start"}`}
                          >
                            <span
                              className="text-[10px]"
                              style={{ color: "rgba(255,255,255,0.2)" }}
                            >
                              {msg.time}
                            </span>
                          </div>
                        </div>
                        {msg.mine && <UserAvatar size={26} />}
                      </>
                    )}
                  </div>
                ))}
                <div ref={messagesEnd} />
              </div>
              <div
                className="px-4 py-3 flex items-end gap-2 border-t"
                style={{
                  borderColor: BORDER_SUBTLE,
                  paddingBottom: "max(12px, env(safe-area-inset-bottom))",
                }}
              >
                <div
                  className="flex flex-1 items-end gap-2 rounded-2xl px-3 py-2"
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    border: `1px solid ${BORDER_SUBTLE}`,
                  }}
                >
                  <textarea
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      e.target.style.height = "auto";
                      e.target.style.height = `${Math.min(e.target.scrollHeight, 80)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    placeholder="Bir şey yaz..."
                    rows={1}
                    className="flex-1 resize-none bg-transparent text-[13px] outline-none"
                    style={{
                      color: TEXT_MAIN,
                      maxHeight: 80,
                      fontFamily: "var(--font-sans)",
                      caretColor: VIOLET,
                    }}
                  />
                </div>
                <motion.button
                  type="button"
                  onClick={send}
                  whileTap={{ scale: 0.9 }}
                  className="h-10 w-10 flex items-center justify-center rounded-full"
                  style={
                    input.trim()
                      ? {
                          background: `linear-gradient(135deg, hsl(258,55%,48%), hsl(280,45%,55%))`,
                          boxShadow: "0 4px 14px rgba(120,80,200,0.4)",
                        }
                      : { background: "rgba(255,255,255,0.07)" }
                  }
                >
                  <PaperPlaneTilt
                    size={17}
                    weight="fill"
                    style={{ color: input.trim() ? "white" : TEXT_MUTED }}
                  />
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── SAFETY SHEET ─── */}
      <AnimatePresence>
        {showSafety && !showReport && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-end"
            style={{ background: "rgba(0,0,0,0.7)" }}
            onClick={() => setShowSafety(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              className="w-full rounded-t-[32px] px-6 pt-5 pb-10 flex flex-col gap-3 relative overflow-hidden"
              style={{
                background: BG_LIGHT,
                border: `1px solid ${BORDER_SUBTLE}`,
                borderBottomWidth: 0,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="absolute inset-x-0 top-0 h-px"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(180,150,255,0.3), transparent)",
                }}
              />
              <div className="flex justify-center mb-1">
                <div
                  className="h-1 w-10 rounded-full"
                  style={{ background: "rgba(255,255,255,0.12)" }}
                />
              </div>
              <p
                className="text-[16px] font-black"
                style={{ color: TEXT_MAIN }}
              >
                Güvenlik
              </p>
              {[
                {
                  icon: Flag,
                  label: "Kullanıcıyı Raporla",
                  onClick: () => setShowReport(true),
                  color: "rgba(255,90,90,0.7)",
                },
                {
                  icon: Prohibit,
                  label: "Kullanıcıyı Engelle",
                  onClick: () => {
                    setShowSafety(false);
                  },
                  color: "rgba(255,120,80,0.7)",
                },
                {
                  icon: PhoneDisconnect,
                  label: "Sohbeti Bitir",
                  onClick: () => {
                    setShowSafety(false);
                    setShowEndConfirm(true);
                  },
                  color: "rgba(255,80,80,0.7)",
                },
                {
                  icon: micOn ? MicrophoneSlash : Microphone,
                  label: micOn ? "Mikrofonu Kapat" : "Mikrofonu Aç",
                  onClick: () => {
                    setMicOn((v) => !v);
                    setShowSafety(false);
                  },
                  color: TEXT_DIM,
                },
                {
                  icon: camOn ? VideoCameraSlash : VideoCamera,
                  label: camOn ? "Kamerayı Kapat" : "Kamerayı Aç",
                  onClick: () => {
                    setCamOn((v) => !v);
                    setShowSafety(false);
                  },
                  color: TEXT_DIM,
                },
              ].map(({ icon: Icon, label, onClick, color }) => (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  className="flex items-center gap-3 rounded-2xl px-4 py-3.5 transition"
                  style={{
                    background: "rgba(255,255,255,0.04)",
                    border: `1px solid ${BORDER_SUBTLE}`,
                  }}
                >
                  <Icon size={20} weight="fill" style={{ color }} />
                  <span
                    className="text-[14px] font-semibold"
                    style={{ color: TEXT_DIM }}
                  >
                    {label}
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowSafety(false)}
                className="w-full rounded-2xl py-3.5 text-[14px] font-semibold mt-2"
                style={{ color: TEXT_MUTED }}
              >
                Vazgeç
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── REPORT SHEET ─── */}
      <AnimatePresence>
        {showReport && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-end"
            style={{ background: "rgba(0,0,0,0.75)" }}
            onClick={() => setShowReport(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              className="w-full rounded-t-[32px] px-6 pt-5 pb-10 flex flex-col gap-3 relative overflow-hidden"
              style={{
                background: BG_LIGHT,
                border: `1px solid ${BORDER_SUBTLE}`,
                borderBottomWidth: 0,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="absolute inset-x-0 top-0 h-px"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(255,100,100,0.25), transparent)",
                }}
              />
              <div className="flex justify-center mb-1">
                <div
                  className="h-1 w-10 rounded-full"
                  style={{ background: "rgba(255,255,255,0.12)" }}
                />
              </div>
              <p
                className="text-[16px] font-black"
                style={{ color: TEXT_MAIN }}
              >
                Bu kullanıcıyı bildir
              </p>
              <div className="flex flex-col gap-2">
                {[
                  "Rahatsız edici davranış",
                  "Uygunsuz konuşma",
                  "Kişisel bilgi isteme",
                  "Taciz / hakaret",
                  "Güvensiz hissettirdi",
                  "Diğer",
                ].map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setReportReason(reason)}
                    className="flex items-center justify-between rounded-2xl px-4 py-3 transition"
                    style={{
                      background:
                        reportReason === reason
                          ? "rgba(255,80,80,0.1)"
                          : "rgba(255,255,255,0.04)",
                      border: `1px solid ${reportReason === reason ? "rgba(255,80,80,0.25)" : BORDER_SUBTLE}`,
                    }}
                  >
                    <span
                      className="text-[13px] font-semibold"
                      style={{ color: TEXT_DIM }}
                    >
                      {reason}
                    </span>
                    {reportReason === reason && (
                      <CheckCircle
                        size={16}
                        weight="fill"
                        style={{ color: "rgba(255,100,100,0.8)" }}
                      />
                    )}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-2 mt-1">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    setShowReport(false);
                    setShowSafety(false);
                    setReportReason("");
                  }}
                  className="w-full rounded-2xl py-3.5 text-[14px] font-black text-white relative overflow-hidden"
                  style={{
                    background:
                      "linear-gradient(135deg, hsl(0,65%,44%), hsl(10,65%,50%))",
                    boxShadow: "0 6px 20px rgba(180,40,40,0.35)",
                  }}
                >
                  <ShimmerOverlay />
                  <GlossLine />
                  Raporla
                </motion.button>
                <button
                  type="button"
                  onClick={() => {
                    setShowReport(false);
                  }}
                  className="w-full rounded-2xl py-3.5 text-[14px] font-semibold"
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: `1px solid ${BORDER_SUBTLE}`,
                    color: TEXT_DIM,
                  }}
                >
                  Vazgeç
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── END CONFIRM MODAL ─── */}
      <AnimatePresence>
        {showEndConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center px-6"
            style={{
              background: "rgba(0,0,0,0.75)",
              backdropFilter: "blur(4px)",
            }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
              className="w-full rounded-[28px] px-6 py-6 flex flex-col gap-4 relative overflow-hidden"
              style={{
                background: BG_LIGHT,
                border: `1px solid ${BORDER_SUBTLE}`,
                maxWidth: 340,
              }}
            >
              <div
                className="absolute inset-x-0 top-0 h-px"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(255,100,100,0.25), transparent)",
                }}
              />
              <div className="flex items-center gap-3">
                <div
                  className="h-12 w-12 rounded-2xl flex items-center justify-center"
                  style={{
                    background: "rgba(255,60,60,0.1)",
                    border: "1px solid rgba(255,60,60,0.2)",
                  }}
                >
                  <PhoneDisconnect
                    size={24}
                    weight="fill"
                    style={{ color: "rgba(255,100,100,0.9)" }}
                  />
                </div>
                <div>
                  <p className="text-[16px] font-black text-white">
                    Sohbeti Bitir
                  </p>
                  <p className="text-[12px]" style={{ color: TEXT_MUTED }}>
                    Partnerin hâlâ bağlı
                  </p>
                </div>
              </div>
              <p
                className="text-[14px] leading-relaxed"
                style={{ color: TEXT_DIM }}
              >
                Sohbeti bitirmek istediğine emin misin? Mesajlar kayıt edilmez.
              </p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onEnd}
                  className="w-full rounded-2xl py-3.5 text-[14px] font-black text-white"
                  style={{
                    background: "hsl(0,60%,40%)",
                    boxShadow: "0 4px 14px rgba(180,40,40,0.4)",
                  }}
                >
                  Evet, Bitir
                </button>
                <button
                  type="button"
                  onClick={() => setShowEndConfirm(false)}
                  className="w-full rounded-2xl py-3.5 text-[14px] font-semibold"
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    border: `1px solid ${BORDER_SUBTLE}`,
                    color: TEXT_DIM,
                  }}
                >
                  Devam Et
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SCREEN 10 — POST-CALL FEEDBACK
══════════════════════════════════════════════════════════ */
function PostCallScreen({
  onNewMatch,
  onHome,
}: {
  onNewMatch: () => void;
  onHome: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [chips, setChips] = useState<string[]>([]);
  const feedbackChips = [
    "Rahatlatıcıydı",
    "Samimiydi",
    "Kısa Kaldı",
    "Yardımcı Oldu",
    "Tekrar İsterim",
  ];

  function toggleChip(c: string) {
    setChips((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
    );
  }

  return (
    <div
      className="flex flex-col h-full relative"
      style={{ background: gradBg() }}
    >
      <FloatingOrbs />
      <StatusBar />
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center">
        {/* Hero */}
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, type: "spring" }}
          className="text-5xl"
        >
          🌙
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h2
            className="text-[26px] font-black text-white mb-2 leading-snug"
            style={{ letterSpacing: "-0.025em" }}
          >
            Sohbet Nasıldı?
          </h2>
          <p
            className="text-[14px] leading-relaxed"
            style={{ color: TEXT_DIM }}
          >
            Geri bildirimin tamamen anonim.
          </p>
        </motion.div>

        {/* Star rating */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="flex gap-2"
        >
          {[1, 2, 3, 4, 5].map((s) => (
            <motion.button
              key={s}
              type="button"
              onClick={() => setRating(s)}
              whileTap={{ scale: 0.82 }}
              animate={s <= rating ? { scale: [1, 1.25, 1] } : { scale: 1 }}
              transition={{ duration: 0.25 }}
            >
              <Star
                size={32}
                weight={s <= rating ? "fill" : "regular"}
                style={{
                  color: s <= rating ? TERRACOTTA : "rgba(255,255,255,0.2)",
                }}
              />
            </motion.button>
          ))}
        </motion.div>

        {/* Feedback chips */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.38 }}
          className="flex flex-wrap gap-2 justify-center"
        >
          {feedbackChips.map((c) => (
            <motion.button
              key={c}
              type="button"
              onClick={() => toggleChip(c)}
              whileTap={{ scale: 0.94 }}
              className="rounded-full px-4 py-2 text-[12px] font-bold transition"
              style={{
                background: chips.includes(c)
                  ? "rgba(160,120,255,0.15)"
                  : "rgba(255,255,255,0.05)",
                border: `1px solid ${chips.includes(c) ? BORDER_MED : BORDER_SUBTLE}`,
                color: chips.includes(c) ? "rgba(200,170,255,0.9)" : TEXT_DIM,
              }}
            >
              {c}
            </motion.button>
          ))}
        </motion.div>

        {/* Actions */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45 }}
          className="flex flex-col gap-3 w-full"
        >
          <motion.button
            type="button"
            onClick={onHome}
            whileTap={{ scale: 0.97 }}
            className="w-full rounded-2xl py-4 text-[15px] font-black text-white flex items-center justify-center gap-2.5 relative overflow-hidden"
            style={terracottaBtn()}
          >
            <ShimmerOverlay />
            <GlossLine />
            Gönder
          </motion.button>
          <button
            type="button"
            onClick={onHome}
            className="w-full rounded-2xl py-3.5 text-[14px] font-semibold"
            style={{
              background: "rgba(255,255,255,0.05)",
              border: `1px solid ${BORDER_SUBTLE}`,
              color: TEXT_DIM,
            }}
          >
            Atla
          </button>
          <motion.button
            type="button"
            onClick={onNewMatch}
            whileTap={{ scale: 0.97 }}
            className="w-full rounded-2xl py-3.5 text-[14px] font-black flex items-center justify-center gap-2 relative overflow-hidden"
            style={violetBtn()}
          >
            <ShimmerOverlay />
            <GlossLine />
            <ArrowsClockwise size={16} weight="bold" className="text-white" />
            <span className="text-white">Yeni Eşleşme</span>
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SCREEN 11 — DAILY RIGHTS EXHAUSTED
══════════════════════════════════════════════════════════ */
function RightsExhaustedScreen({ onBack }: { onBack: () => void }) {
  const [hh, setHh] = useState(7);
  const [mm, setMm] = useState(42);
  const [ss, setSs] = useState(18);

  useEffect(() => {
    const t = setInterval(() => {
      setSs((s) => {
        if (s > 0) return s - 1;
        setMm((m) => {
          if (m > 0) return m - 1;
          setHh((h) => (h > 0 ? h - 1 : 0));
          return 59;
        });
        return 59;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div
      className="flex flex-col h-full relative"
      style={{ background: gradBg() }}
    >
      <FloatingOrbs />
      <StatusBar />
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-6 px-8 text-center">
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, type: "spring" }}
          className="flex gap-3"
        >
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              size={32}
              weight="regular"
              style={{ color: "rgba(255,255,255,0.15)" }}
            />
          ))}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h2
            className="text-[26px] font-black text-white mb-2 leading-snug"
            style={{ letterSpacing: "-0.025em" }}
          >
            Bugünkü hakların bitti
          </h2>
          <p
            className="text-[14px] leading-relaxed"
            style={{ color: TEXT_DIM }}
          >
            Yeni eşleşme hakların yarın yenilenecek.
          </p>
        </motion.div>

        {/* Countdown */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="rounded-3xl px-8 py-5 relative overflow-hidden"
          style={{
            background:
              "linear-gradient(135deg, rgba(90,60,180,0.16), rgba(60,40,140,0.1))",
            border: `1px solid ${BORDER_SUBTLE}`,
          }}
        >
          <div
            className="absolute inset-x-0 top-0 h-px"
            style={{
              background:
                "linear-gradient(90deg, transparent, rgba(180,150,255,0.35), transparent)",
            }}
          />
          <p
            className="text-[11px] font-black uppercase tracking-[0.14em] mb-2"
            style={{ color: TEXT_MUTED }}
          >
            Yenilenmesine kalan süre
          </p>
          <div className="flex items-center gap-2">
            {[
              String(hh).padStart(2, "0"),
              String(mm).padStart(2, "0"),
              String(ss).padStart(2, "0"),
            ].map((v, i) => (
              <React.Fragment key={i}>
                <div className="flex flex-col items-center gap-0.5">
                  <span
                    className="text-[32px] font-black tabular-nums leading-none"
                    style={{ color: TEXT_MAIN, fontFamily: "var(--font-mono)" }}
                  >
                    {v}
                  </span>
                  <span className="text-[10px]" style={{ color: TEXT_MUTED }}>
                    {["saat", "dk", "sn"][i]}
                  </span>
                </div>
                {i < 2 && (
                  <span
                    className="text-[24px] font-black mb-3"
                    style={{ color: TEXT_MUTED }}
                  >
                    :
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45 }}
          className="flex flex-col gap-3 w-full"
        >
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            className="w-full rounded-2xl py-4 text-[15px] font-black text-white flex items-center justify-center gap-2.5 relative overflow-hidden"
            style={violetBtn()}
          >
            <ShimmerOverlay />
            <GlossLine />
            <Clock size={18} weight="fill" />
            Yarın Hatırlat
          </motion.button>
          <button
            type="button"
            onClick={onBack}
            className="w-full rounded-2xl py-3.5 text-[14px] font-semibold"
            style={{
              background: "rgba(255,255,255,0.05)",
              border: `1px solid ${BORDER_SUBTLE}`,
              color: TEXT_DIM,
            }}
          >
            Ana Sayfaya Dön
          </button>
        </motion.div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN EXPORT
══════════════════════════════════════════════════════════ */
type ShadowScreen =
  | "landing"
  | "mood"
  | "matching"
  | "matchfound"
  | "chat"
  | "postcall"
  | "exhausted";

export function ShadowChatScreen({ onClose }: { onClose: () => void }) {
  const [screen, setScreen] = useState<ShadowScreen>("landing");
  const [rights, setRights] = useState(3);

  const slide = {
    initial: { opacity: 0, x: 40 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -40 },
    transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] as const },
  };

  function handleEnter() {
    setScreen("mood");
  }

  function handleMatch(moods: string[]) {
    setScreen("matching");
  }

  function handleMatched() {
    setRights((r) => Math.max(0, r - 1));
    setScreen("matchfound");
  }

  return (
    <div className="flex flex-col h-full relative overflow-hidden">
      <AnimatePresence mode="wait">
        {screen === "landing" && (
          <motion.div key="landing" {...slide} className="absolute inset-0">
            <LandingScreen
              onEnter={handleEnter}
              rights={rights}
              onRightsExhausted={() => setScreen("exhausted")}
            />
          </motion.div>
        )}
        {screen === "mood" && (
          <motion.div key="mood" {...slide} className="absolute inset-0">
            <MoodPickerScreen
              onMatch={handleMatch}
              onBack={() => setScreen("landing")}
            />
          </motion.div>
        )}
        {screen === "matching" && (
          <motion.div key="matching" {...slide} className="absolute inset-0">
            <MatchingScreen
              onMatched={handleMatched}
              onCancel={() => setScreen("mood")}
            />
          </motion.div>
        )}
        {screen === "matchfound" && (
          <motion.div key="matchfound" {...slide} className="absolute inset-0">
            <MatchFoundScreen
              onStart={() => setScreen("chat")}
              onDecline={() => setScreen("landing")}
            />
          </motion.div>
        )}
        {screen === "chat" && (
          <motion.div key="chat" {...slide} className="absolute inset-0">
            <ActiveChatScreen onEnd={() => setScreen("postcall")} />
          </motion.div>
        )}
        {screen === "postcall" && (
          <motion.div key="postcall" {...slide} className="absolute inset-0">
            <PostCallScreen
              onNewMatch={() => setScreen("mood")}
              onHome={onClose}
            />
          </motion.div>
        )}
        {screen === "exhausted" && (
          <motion.div key="exhausted" {...slide} className="absolute inset-0">
            <RightsExhaustedScreen onBack={onClose} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
