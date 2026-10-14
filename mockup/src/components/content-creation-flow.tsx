import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  PencilSimpleLine,
  Quotes,
  BookOpen,
  Microphone,
  Image,
  MicrophoneStage,
  Smiley,
  Tag,
  Globe,
  Lock,
  UsersFour,
  ChatCircle,
  FloppyDisk,
  WarningCircle,
  Play,
  Pause,
  Stop,
  ArrowCounterClockwise,
  Scissors,
  Star,
  MagnifyingGlass,
  CheckCircle,
  Camera,
  Plus,
  ArrowLeft,
  Spinner,
  SealCheck,
  TextAlignLeft,
  TextAlignCenter,
  TextAlignRight,
} from "@phosphor-icons/react";

/* ─────────────────────────────────────────────
   TOKENS
───────────────────────────────────────────── */
const TC = "hsl(17,68%,52%)";
const TC_LIGHT = "hsl(17,68%,96%)";
const TC_BORDER = "hsl(17,55%,88%)";
const CHARCOAL = "hsl(220,14%,14%)";
const MUTED = "hsl(220,8%,56%)";
const BORDER = "hsl(220,13%,92%)";
const BG = "hsl(36,30%,98%)";

/* ─────────────────────────────────────────────
   TYPE CHIPS
───────────────────────────────────────────── */
type ContentType = "dusunce" | "siir" | "kitap" | "ses" | "gonderi";

const CHIPS: { key: ContentType; label: string; icon: React.ReactNode }[] = [
  {
    key: "dusunce",
    label: "Düşünce",
    icon: <PencilSimpleLine size={14} weight="bold" />,
  },
  { key: "siir", label: "Şiir", icon: <Quotes size={14} weight="bold" /> },
  {
    key: "kitap",
    label: "Kitap Notu",
    icon: <BookOpen size={14} weight="bold" />,
  },
  {
    key: "ses",
    label: "Ses Kaydı",
    icon: <Microphone size={14} weight="bold" />,
  },
  { key: "gonderi", label: "Gönderi", icon: <Image size={14} weight="bold" /> },
];

/* ─────────────────────────────────────────────
   PRIVACY SELECTOR
───────────────────────────────────────────── */
type Privacy = "public" | "friends" | "private";

const PRIVACY_OPTIONS: {
  key: Privacy;
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    key: "public",
    label: "Herkese Açık",
    icon: <Globe size={14} weight="bold" />,
  },
  {
    key: "friends",
    label: "Yakın Arkadaşlar",
    icon: <UsersFour size={14} weight="bold" />,
  },
  {
    key: "private",
    label: "Sadece Ben",
    icon: <Lock size={14} weight="bold" />,
  },
];

function PrivacySelector({
  value,
  onChange,
}: {
  value: Privacy;
  onChange: (v: Privacy) => void;
}) {
  return (
    <div className="flex gap-1.5 flex-wrap">
      {PRIVACY_OPTIONS.map(({ key, label, icon }) => {
        const active = value === key;
        return (
          <motion.button
            key={key}
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => onChange(key)}
            className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-all"
            style={{
              background: active ? TC : "hsl(220,12%,96%)",
              color: active ? "#fff" : MUTED,
              border: `1px solid ${active ? TC : BORDER}`,
            }}
          >
            {icon}
            {label}
          </motion.button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────────────────────────
   COMMENT SETTING
───────────────────────────────────────────── */
type CommentSetting = "open" | "following" | "closed";

/* ─────────────────────────────────────────────
   SHARING SETTINGS PANEL
───────────────────────────────────────────── */
function SharingSettings({
  privacy,
  setPrivacy,
  comments,
  setComments,
  contentWarning,
  setContentWarning,
}: {
  privacy: Privacy;
  setPrivacy: (v: Privacy) => void;
  comments: CommentSetting;
  setComments: (v: CommentSetting) => void;
  contentWarning: boolean;
  setContentWarning: (v: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{ border: `1px solid ${BORDER}` }}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 bg-white"
      >
        <div className="flex items-center gap-2">
          <div
            className="h-7 w-7 rounded-full flex items-center justify-center"
            style={{ background: TC_LIGHT }}
          >
            <Globe size={13} style={{ color: TC }} />
          </div>
          <span className="text-[13px] font-semibold text-neutral-700">
            Paylaşım Ayarları
          </span>
        </div>
        <motion.div
          animate={{ rotate: expanded ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path
              d="M3 5L7 9L11 5"
              stroke={MUTED}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </motion.div>
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div
              className="px-4 pb-4 pt-1 flex flex-col gap-4"
              style={{
                borderTop: `1px solid ${BORDER}`,
                background: "hsl(220,12%,98%)",
              }}
            >
              {/* Kimler Görebilir */}
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400 mb-2">
                  Kimler görebilir?
                </p>
                <PrivacySelector value={privacy} onChange={setPrivacy} />
              </div>

              {/* Yorumlar */}
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400 mb-2">
                  Yorumlar
                </p>
                <div className="flex gap-1.5 flex-wrap">
                  {[
                    { key: "open" as CommentSetting, label: "Açık" },
                    {
                      key: "following" as CommentSetting,
                      label: "Takip ettiklerim",
                    },
                    { key: "closed" as CommentSetting, label: "Kapalı" },
                  ].map(({ key, label }) => (
                    <motion.button
                      key={key}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setComments(key)}
                      className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-all"
                      style={{
                        background: comments === key ? TC : "hsl(220,12%,96%)",
                        color: comments === key ? "#fff" : MUTED,
                        border: `1px solid ${comments === key ? TC : BORDER}`,
                      }}
                    >
                      <ChatCircle size={12} weight="bold" />
                      {label}
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* İçerik Uyarısı */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <WarningCircle size={15} style={{ color: TC }} />
                  <div>
                    <p className="text-[13px] font-semibold text-neutral-700">
                      İçerik uyarısı
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      Hassas içerik etiketi ekle
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setContentWarning(!contentWarning)}
                  className="relative h-6 w-11 rounded-full transition-colors flex-shrink-0"
                  style={{ background: contentWarning ? TC : BORDER }}
                >
                  <motion.div
                    className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow"
                    animate={{
                      left: contentWarning ? "calc(100% - 22px)" : "2px",
                    }}
                    transition={{ type: "spring", stiffness: 500, damping: 30 }}
                  />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─────────────────────────────────────────────
   MOOD CHIPS
───────────────────────────────────────────── */
const MOODS = [
  "😌 Sakin",
  "😴 Yorgun",
  "🌱 Umutlu",
  "🌀 Karışık",
  "💪 Güçlü",
  "💙 Hüzünlü",
  "✨ Mutlu",
];
const TOPICS = [
  "Özşefkat",
  "Kaygı",
  "İlişkiler",
  "Günlük Düşünce",
  "Farkındalık",
  "Büyüme",
  "İyileşme",
];

function ChipGroup({
  items,
  selected,
  onToggle,
}: {
  items: string[];
  selected: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => {
        const active = selected.includes(item);
        return (
          <motion.button
            key={item}
            type="button"
            whileTap={{ scale: 0.93 }}
            onClick={() => onToggle(item)}
            className="rounded-full px-3 py-1.5 text-[12px] font-semibold transition-all"
            style={{
              background: active ? TC : "hsl(220,12%,96%)",
              color: active ? "#fff" : MUTED,
              border: `1px solid ${active ? TC : BORDER}`,
            }}
          >
            {item}
          </motion.button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────────────────────────
   SECTION LABEL
───────────────────────────────────────────── */
function SectionLabel({ label }: { label: string }) {
  return (
    <p
      className="text-[11px] font-bold uppercase tracking-widest mb-2"
      style={{ color: MUTED }}
    >
      {label}
    </p>
  );
}

/* ─────────────────────────────────────────────
   TEXTAREA with focus glow
───────────────────────────────────────────── */
function GlowTextarea({
  value,
  onChange,
  placeholder,
  rows = 5,
  maxLength,
  className = "",
  style = {},
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  rows?: number;
  maxLength?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div className="relative">
      <motion.div
        animate={{
          boxShadow: focused
            ? `0 0 0 3px hsl(17,68%,88%)`
            : "0 0 0 0px transparent",
        }}
        transition={{ duration: 0.2 }}
        className="rounded-2xl overflow-hidden"
        style={{ border: `1.5px solid ${focused ? TC : BORDER}` }}
      >
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={rows}
          maxLength={maxLength}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className={`w-full bg-white px-4 py-3.5 text-[15px] text-neutral-800 placeholder-neutral-300 outline-none resize-none leading-relaxed ${className}`}
          style={{ fontFamily: "var(--font-sans)", ...style }}
        />
      </motion.div>
      {maxLength && (
        <div className="flex justify-end mt-1.5 pr-1">
          <span
            className="text-[11px] font-medium"
            style={{ color: value.length > maxLength * 0.85 ? TC : MUTED }}
          >
            {value.length} / {maxLength}
          </span>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────
   CONTENT TYPE 1 — DÜŞÜNCE
───────────────────────────────────────────── */
function DusunceTab({
  canPublish,
  setCanPublish,
}: {
  canPublish: boolean;
  setCanPublish: (v: boolean) => void;
}) {
  const [text, setText] = useState("");
  const [moods, setMoods] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [privacy, setPrivacy] = useState<Privacy>("public");
  const [comments, setComments] = useState<CommentSetting>("open");
  const [contentWarning, setContentWarning] = useState(false);

  useEffect(() => {
    setCanPublish(text.trim().length >= 3);
  }, [text]);

  const toggleMood = (v: string) =>
    setMoods((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]));
  const toggleTag = (v: string) =>
    setTags((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]));

  return (
    <div className="flex flex-col gap-4">
      {/* Helper copy */}
      <p className="text-[13px] leading-relaxed" style={{ color: MUTED }}>
        Bazen tek bir cümle bile hafifletir.
      </p>

      {/* Main textarea */}
      <GlowTextarea
        value={text}
        onChange={setText}
        placeholder="Bugün aklından neler geçiyor?"
        rows={6}
        maxLength={500}
      />
      <p className="text-[12px] -mt-2" style={{ color: MUTED }}>
        Kendine karşı nazik ol. İstersen kısa, istersen derin bir şey paylaş.
      </p>

      {/* Mood */}
      <div>
        <SectionLabel label="Ruh hali" />
        <ChipGroup items={MOODS} selected={moods} onToggle={toggleMood} />
      </div>

      {/* Topics */}
      <div>
        <SectionLabel label="Konu etiketi" />
        <ChipGroup items={TOPICS} selected={tags} onToggle={toggleTag} />
      </div>

      {/* Sharing */}
      <SharingSettings
        privacy={privacy}
        setPrivacy={setPrivacy}
        comments={comments}
        setComments={setComments}
        contentWarning={contentWarning}
        setContentWarning={setContentWarning}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────
   CONTENT TYPE 2 — ŞİİR
───────────────────────────────────────────── */
const POETRY_GENRES = [
  "İçsel",
  "Romantik",
  "Yalnızlık",
  "Umut",
  "Gece",
  "İyileşme",
  "Özgürlük",
];
const POETRY_BG_TONES: { label: string; bg: string }[] = [
  { label: "Beyaz", bg: "#ffffff" },
  { label: "İnce Krem", bg: "hsl(36,40%,96%)" },
  { label: "Lavanta", bg: "hsl(258,40%,96%)" },
  { label: "Gece", bg: "hsl(240,20%,10%)" },
  { label: "Deniz", bg: "hsl(200,35%,95%)" },
];

function SiirTab({
  canPublish,
  setCanPublish,
}: {
  canPublish: boolean;
  setCanPublish: (v: boolean) => void;
}) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [genres, setGenres] = useState<string[]>([]);
  const [align, setAlign] = useState<"left" | "center" | "right">("left");
  const [bgTone, setBgTone] = useState(POETRY_BG_TONES[0]);
  const [privacy, setPrivacy] = useState<Privacy>("public");
  const [comments, setComments] = useState<CommentSetting>("open");
  const [contentWarning, setContentWarning] = useState(false);

  useEffect(() => {
    setCanPublish(text.trim().length >= 5);
  }, [text]);

  const toggleGenre = (v: string) =>
    setGenres((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] leading-relaxed" style={{ color: MUTED }}>
        Duygunu dizelere bırak.
      </p>

      {/* Title */}
      <div>
        <SectionLabel label="Başlık (isteğe bağlı)" />
        <motion.div
          className="rounded-2xl overflow-hidden"
          style={{ border: `1.5px solid ${BORDER}` }}
          whileFocusWithin={{ boxShadow: "0 0 0 3px hsl(17,68%,88%)" } as any}
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Şiirin başlığı..."
            className="w-full bg-white px-4 py-3 text-[15px] text-neutral-800 placeholder-neutral-300 outline-none"
            style={{ fontFamily: "var(--font-serif)" }}
          />
        </motion.div>
      </div>

      {/* Poem area */}
      <div>
        <SectionLabel label="Şiir" />
        <motion.div
          className="rounded-2xl overflow-hidden"
          style={{
            border: `1.5px solid ${BORDER}`,
            background: bgTone.bg,
          }}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={"Bir dizeyle başla..."}
            rows={8}
            className="w-full px-5 py-4 text-[15px] text-neutral-800 placeholder-neutral-300 outline-none resize-none leading-[2]"
            style={{
              fontFamily: "var(--font-serif)",
              background: "transparent",
              textAlign: align,
              color: bgTone.label === "Gece" ? "hsl(220,20%,90%)" : undefined,
            }}
          />
        </motion.div>
      </div>

      {/* Style controls */}
      <div className="flex items-center gap-3">
        <SectionLabel label="" />
        <div
          className="flex gap-1 rounded-xl p-1"
          style={{
            background: "hsl(220,12%,96%)",
            border: `1px solid ${BORDER}`,
          }}
        >
          {(["left", "center", "right"] as const).map((a) => {
            const Icon =
              a === "left"
                ? TextAlignLeft
                : a === "center"
                  ? TextAlignCenter
                  : TextAlignRight;
            return (
              <button
                key={a}
                type="button"
                onClick={() => setAlign(a)}
                className="h-8 w-8 rounded-lg flex items-center justify-center transition"
                style={{
                  background: align === a ? TC : "transparent",
                  color: align === a ? "#fff" : MUTED,
                }}
              >
                <Icon size={14} weight="bold" />
              </button>
            );
          })}
        </div>

        {/* BG tones */}
        <div className="flex gap-1.5 ml-auto">
          {POETRY_BG_TONES.map((tone) => (
            <button
              key={tone.label}
              type="button"
              onClick={() => setBgTone(tone)}
              title={tone.label}
              className="h-7 w-7 rounded-full border-2 transition"
              style={{
                background: tone.bg,
                borderColor: bgTone.label === tone.label ? TC : BORDER,
                boxShadow:
                  bgTone.label === tone.label ? `0 0 0 2px ${TC}33` : "none",
              }}
            />
          ))}
        </div>
      </div>

      {/* Genre */}
      <div>
        <SectionLabel label="Tür" />
        <ChipGroup
          items={POETRY_GENRES}
          selected={genres}
          onToggle={toggleGenre}
        />
      </div>

      <SharingSettings
        privacy={privacy}
        setPrivacy={setPrivacy}
        comments={comments}
        setComments={setComments}
        contentWarning={contentWarning}
        setContentWarning={setContentWarning}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────
   CONTENT TYPE 3 — KİTAP NOTU
───────────────────────────────────────────── */
const MOCK_BOOKS = [
  {
    id: 1,
    title: "Dönüşüm",
    author: "Franz Kafka",
    cover: "📕",
    genre: "Roman",
  },
  {
    id: 2,
    title: "Kendine Şefkat",
    author: "Kristin Neff",
    cover: "📗",
    genre: "Kişisel Gelişim",
  },
  {
    id: 3,
    title: "Ruhun Anatomisi",
    author: "Carl Jung",
    cover: "📘",
    genre: "Psikoloji",
  },
  { id: 4, title: "Kar", author: "Orhan Pamuk", cover: "📙", genre: "Roman" },
  {
    id: 5,
    title: "Beden Skoru Tutar",
    author: "Bessel van der Kolk",
    cover: "📓",
    genre: "Psikoloji",
  },
];

const STATUS_OPTIONS = [
  { key: "reading", label: "Okuyorum" },
  { key: "done", label: "Bitti" },
  { key: "stopped", label: "Bıraktım" },
];

function KitapTab({
  canPublish,
  setCanPublish,
}: {
  canPublish: boolean;
  setCanPublish: (v: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const [selectedBook, setSelectedBook] = useState<
    (typeof MOCK_BOOKS)[0] | null
  >(null);
  const [status, setStatus] = useState("reading");
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [note, setNote] = useState("");
  const [quote, setQuote] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const [privacy, setPrivacy] = useState<Privacy>("public");
  const [comments, setComments] = useState<CommentSetting>("open");
  const [contentWarning, setContentWarning] = useState(false);

  const filtered = MOCK_BOOKS.filter(
    (b) =>
      search.length > 0 &&
      (b.title.toLowerCase().includes(search.toLowerCase()) ||
        b.author.toLowerCase().includes(search.toLowerCase())),
  );

  useEffect(() => {
    setCanPublish(!!selectedBook && note.trim().length >= 3);
  }, [selectedBook, note]);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] leading-relaxed" style={{ color: MUTED }}>
        Bir kitap bazen insana aynadır.
      </p>

      {/* Book search */}
      {!selectedBook ? (
        <div>
          <SectionLabel label="Kitap Ara" />
          <div className="relative">
            <MagnifyingGlass
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: MUTED }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kitap adı veya yazar ara..."
              className="w-full rounded-2xl bg-white pl-9 pr-4 py-3.5 text-[14px] text-neutral-700 outline-none placeholder-neutral-300"
              style={{ border: `1.5px solid ${BORDER}` }}
            />
          </div>
          <AnimatePresence>
            {filtered.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mt-1.5 rounded-2xl overflow-hidden shadow-lg"
                style={{ border: `1px solid ${BORDER}`, background: "white" }}
              >
                {filtered.map((book, i) => (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => {
                      setSelectedBook(book);
                      setSearch("");
                    }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-neutral-50 transition"
                    style={{
                      borderBottom:
                        i < filtered.length - 1
                          ? `1px solid ${BORDER}`
                          : "none",
                    }}
                  >
                    <span className="text-2xl">{book.cover}</span>
                    <div>
                      <p className="text-[14px] font-semibold text-neutral-800">
                        {book.title}
                      </p>
                      <p className="text-[12px]" style={{ color: MUTED }}>
                        {book.author} · {book.genre}
                      </p>
                    </div>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          {/* Manual entry hint */}
          <p className="text-[12px] mt-2" style={{ color: MUTED }}>
            Bulamadıysan{" "}
            <button
              type="button"
              className="font-semibold underline"
              style={{ color: TC }}
            >
              manuel ekle
            </button>
          </p>
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 rounded-2xl p-3"
          style={{ background: TC_LIGHT, border: `1px solid ${TC_BORDER}` }}
        >
          <div
            className="h-14 w-11 rounded-xl flex items-center justify-center text-2xl flex-shrink-0"
            style={{ background: "white", border: `1px solid ${TC_BORDER}` }}
          >
            {selectedBook.cover}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-neutral-900 leading-snug truncate">
              {selectedBook.title}
            </p>
            <p className="text-[12px]" style={{ color: TC }}>
              {selectedBook.author}
            </p>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              {selectedBook.genre}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedBook(null)}
            className="h-7 w-7 rounded-full flex items-center justify-center transition hover:bg-white/60"
            style={{ color: MUTED }}
          >
            <X size={14} weight="bold" />
          </button>
        </motion.div>
      )}

      {/* Reading status */}
      <div>
        <SectionLabel label="Okuma Durumu" />
        <div className="flex gap-2">
          {STATUS_OPTIONS.map(({ key, label }) => (
            <motion.button
              key={key}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setStatus(key)}
              className="flex-1 rounded-xl py-2.5 text-[13px] font-semibold transition"
              style={{
                background: status === key ? TC : "hsl(220,12%,96%)",
                color: status === key ? "#fff" : MUTED,
                border: `1px solid ${status === key ? TC : BORDER}`,
              }}
            >
              {label}
            </motion.button>
          ))}
        </div>
      </div>

      {/* Rating */}
      <div>
        <SectionLabel label="Puan" />
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onMouseEnter={() => setHoverRating(n)}
              onMouseLeave={() => setHoverRating(0)}
              onClick={() => setRating(n)}
              className="transition"
            >
              <Star
                size={28}
                weight={(hoverRating || rating) >= n ? "fill" : "regular"}
                style={{
                  color:
                    (hoverRating || rating) >= n ? "hsl(38,92%,50%)" : BORDER,
                }}
              />
            </button>
          ))}
        </div>
      </div>

      {/* Note */}
      <div>
        <SectionLabel label="Notun" />
        <GlowTextarea
          value={note}
          onChange={setNote}
          placeholder="Bu kitap sende ne bıraktı?"
          rows={4}
          maxLength={600}
        />
      </div>

      {/* Quote */}
      <div>
        <SectionLabel label="Favori Alıntı (isteğe bağlı)" />
        <div
          className="flex gap-2 rounded-2xl px-3 py-2.5"
          style={{ border: `1.5px solid ${BORDER}`, background: "white" }}
        >
          <Quotes
            size={16}
            className="flex-shrink-0 mt-1"
            style={{ color: TC }}
          />
          <textarea
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            placeholder={"Alıntı ekle (isteğe bağlı)"}
            rows={2}
            className="flex-1 text-[14px] text-neutral-700 placeholder-neutral-300 outline-none resize-none bg-transparent leading-relaxed"
            style={{ fontFamily: "var(--font-serif)" }}
          />
        </div>
      </div>

      {/* Spoiler toggle */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[13px] font-semibold text-neutral-700">
            Spoiler içerir
          </p>
          <p className="text-[11px]" style={{ color: MUTED }}>
            Okuyucuları uyar
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSpoiler(!spoiler)}
          className="relative h-6 w-11 rounded-full transition-colors flex-shrink-0"
          style={{ background: spoiler ? TC : BORDER }}
        >
          <motion.div
            className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow"
            animate={{ left: spoiler ? "calc(100% - 22px)" : "2px" }}
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
          />
        </button>
      </div>

      <SharingSettings
        privacy={privacy}
        setPrivacy={setPrivacy}
        comments={comments}
        setComments={setComments}
        contentWarning={contentWarning}
        setContentWarning={setContentWarning}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────
   CONTENT TYPE 4 — SES KAYDI
───────────────────────────────────────────── */
const AUDIO_LABELS = [
  "Günlük Ses",
  "İçimi Döktüm",
  "Gece Notu",
  "Mini Podcast",
  "Şiir Seslendirmesi",
];

type RecordState = "idle" | "recording" | "recorded";

function SesTab({
  canPublish,
  setCanPublish,
}: {
  canPublish: boolean;
  setCanPublish: (v: boolean) => void;
}) {
  const [recState, setRecState] = useState<RecordState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [caption, setCaption] = useState("");
  const [labels, setLabels] = useState<string[]>([]);
  const [transcribe, setTranscribe] = useState(false);
  const [privacy, setPrivacy] = useState<Privacy>("public");
  const [comments, setComments] = useState<CommentSetting>("open");
  const [contentWarning, setContentWarning] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setCanPublish(recState === "recorded");
  }, [recState]);

  useEffect(() => {
    if (recState === "recording") {
      timerRef.current = setInterval(() => setElapsed((v) => v + 1), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [recState]);

  const fmt = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const toggleLabel = (v: string) =>
    setLabels((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]));

  const waveHeights = [
    18, 32, 48, 28, 55, 36, 62, 44, 30, 50, 38, 66, 24, 42, 58, 34, 46, 26, 54,
    40, 64, 30, 50, 36, 48, 22, 60, 42, 32, 56,
  ];

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] leading-relaxed" style={{ color: MUTED }}>
        Sesin de bir paylaşım biçimi.
      </p>

      {/* Recorder */}
      <div
        className="rounded-3xl p-6 flex flex-col items-center gap-5"
        style={{
          background:
            recState === "idle"
              ? "hsl(220,12%,97%)"
              : recState === "recording"
                ? "hsl(17,68%,97%)"
                : "hsl(220,12%,97%)",
          border: `1.5px solid ${recState === "recording" ? TC_BORDER : BORDER}`,
        }}
      >
        {/* Timer */}
        <div className="flex flex-col items-center gap-1">
          <span
            className="text-[32px] font-bold tracking-wider"
            style={{
              fontFamily: "var(--font-mono)",
              color: recState === "recording" ? TC : CHARCOAL,
            }}
          >
            {fmt(elapsed)}
          </span>
          <span className="text-[12px] font-medium" style={{ color: MUTED }}>
            {recState === "idle"
              ? "Kayıt başlatmaya hazır"
              : recState === "recording"
                ? "Kaydediliyor..."
                : "Kayıt tamamlandı"}
          </span>
        </div>

        {/* Waveform */}
        <div className="flex items-end gap-[3px] h-14 w-full max-w-[260px]">
          {waveHeights.map((h, i) => (
            <motion.div
              key={i}
              className="flex-1 rounded-full"
              style={{ background: recState === "recording" ? TC : BORDER }}
              animate={
                recState === "recording"
                  ? {
                      height: [`${h}%`, `${20 + Math.random() * 60}%`, `${h}%`],
                      opacity: [0.6, 1, 0.6],
                    }
                  : recState === "recorded"
                    ? { height: `${h}%`, opacity: 0.4 }
                    : { height: "20%", opacity: 0.25 }
              }
              transition={{
                duration: 0.6 + (i % 4) * 0.1,
                repeat: recState === "recording" ? Infinity : 0,
                delay: i * 0.04,
                ease: "easeInOut",
              }}
            />
          ))}
        </div>

        {/* Controls */}
        {recState === "idle" && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => {
              setElapsed(0);
              setRecState("recording");
            }}
            className="h-16 w-16 rounded-full flex items-center justify-center shadow-lg"
            style={{
              background: TC,
              boxShadow: `0 4px 20px rgba(205,94,60,0.38)`,
            }}
          >
            <Microphone size={26} weight="fill" className="text-white" />
          </motion.button>
        )}

        {recState === "recording" && (
          <div className="flex items-center gap-4">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setRecState("recorded")}
              className="h-16 w-16 rounded-full flex items-center justify-center shadow-lg"
              style={{
                background: TC,
                boxShadow: `0 4px 20px rgba(205,94,60,0.38)`,
              }}
            >
              <Stop size={22} weight="fill" className="text-white" />
            </motion.button>
          </div>
        )}

        {recState === "recorded" && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setRecState("idle");
                setElapsed(0);
                setPlaying(false);
              }}
              className="h-11 w-11 rounded-full flex items-center justify-center border transition hover:bg-neutral-100"
              style={{ borderColor: BORDER, color: MUTED }}
            >
              <ArrowCounterClockwise size={18} weight="bold" />
            </button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setPlaying((v) => !v)}
              className="h-16 w-16 rounded-full flex items-center justify-center shadow-lg"
              style={{
                background: TC,
                boxShadow: `0 4px 20px rgba(205,94,60,0.38)`,
              }}
            >
              {playing ? (
                <Pause size={22} weight="fill" className="text-white" />
              ) : (
                <Play size={22} weight="fill" className="text-white" />
              )}
            </motion.button>
            <button
              type="button"
              className="h-11 w-11 rounded-full flex items-center justify-center border transition hover:bg-neutral-100"
              style={{ borderColor: BORDER, color: MUTED }}
            >
              <Scissors size={18} weight="bold" />
            </button>
          </div>
        )}
      </div>

      {/* Caption */}
      <GlowTextarea
        value={caption}
        onChange={setCaption}
        placeholder="Sesine kısa bir not bırak..."
        rows={3}
        maxLength={200}
      />

      {/* Labels */}
      <div>
        <SectionLabel label="Etiket" />
        <ChipGroup
          items={AUDIO_LABELS}
          selected={labels}
          onToggle={toggleLabel}
        />
      </div>

      {/* Transcribe */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[13px] font-semibold text-neutral-700">
            Metne dönüştür
          </p>
          <p className="text-[11px]" style={{ color: MUTED }}>
            Konuşman otomatik yazıya çevrilsin
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTranscribe(!transcribe)}
          className="relative h-6 w-11 rounded-full transition-colors flex-shrink-0"
          style={{ background: transcribe ? TC : BORDER }}
        >
          <motion.div
            className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow"
            animate={{ left: transcribe ? "calc(100% - 22px)" : "2px" }}
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
          />
        </button>
      </div>

      <SharingSettings
        privacy={privacy}
        setPrivacy={setPrivacy}
        comments={comments}
        setComments={setComments}
        contentWarning={contentWarning}
        setContentWarning={setContentWarning}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────
   CONTENT TYPE 5 — GÖNDERİ
───────────────────────────────────────────── */
const POST_TAGS = [
  "Günlük",
  "Keşif",
  "İyileşme",
  "İlham",
  "Benim Anım",
  "Doğa",
  "Sanat",
];

const MOCK_MEDIA = [
  "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=400&q=80",
  "https://images.unsplash.com/photo-1494500764479-0c8f2919a3d8?w=400&q=80",
  "https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=400&q=80",
];

function GonderiTab({
  canPublish,
  setCanPublish,
}: {
  canPublish: boolean;
  setCanPublish: (v: boolean) => void;
}) {
  const [media, setMedia] = useState<string[]>([]);
  const [caption, setCaption] = useState("");
  const [postTags, setPostTags] = useState<string[]>([]);
  const [location, setLocation] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [privacy, setPrivacy] = useState<Privacy>("public");
  const [comments, setComments] = useState<CommentSetting>("open");
  const [contentWarning, setContentWarning] = useState(false);

  useEffect(() => {
    setCanPublish(media.length > 0 || caption.trim().length >= 3);
  }, [media, caption]);

  const toggleTag = (v: string) =>
    setPostTags((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]));

  const addMockMedia = () => {
    if (media.length < 3) {
      setMedia((p) => [...p, MOCK_MEDIA[p.length % MOCK_MEDIA.length]]);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] leading-relaxed" style={{ color: MUTED }}>
        Bir anını, bir hissini ya da bir keşfini paylaş.
      </p>

      {/* Media area */}
      {media.length === 0 ? (
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={addMockMedia}
          className="rounded-3xl flex flex-col items-center justify-center gap-3 py-10 transition"
          style={{
            border: `2px dashed ${BORDER}`,
            background: "hsl(220,12%,98%)",
          }}
        >
          <div
            className="h-14 w-14 rounded-2xl flex items-center justify-center"
            style={{ background: TC_LIGHT }}
          >
            <Camera size={26} style={{ color: TC }} />
          </div>
          <div className="text-center">
            <p className="text-[14px] font-semibold text-neutral-700">
              Fotoğraf veya Video Ekle
            </p>
            <p className="text-[12px] mt-0.5" style={{ color: MUTED }}>
              Galerinizden seçin
            </p>
          </div>
        </motion.button>
      ) : (
        <div className="flex flex-col gap-2">
          {/* Hero preview */}
          <div className="relative rounded-3xl overflow-hidden aspect-[4/3]">
            <img
              src={media[selectedIdx]}
              alt="Seçilen medya"
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setMedia((p) => p.filter((_, i) => i !== selectedIdx));
                setSelectedIdx(0);
              }}
              className="absolute top-3 right-3 h-8 w-8 rounded-full flex items-center justify-center"
              style={{
                background: "rgba(0,0,0,0.55)",
                backdropFilter: "blur(8px)",
              }}
            >
              <X size={14} weight="bold" className="text-white" />
            </button>
            <div
              className="absolute bottom-3 right-3 rounded-full px-2.5 py-1 text-[11px] font-bold text-white"
              style={{
                background: "rgba(0,0,0,0.55)",
                backdropFilter: "blur(8px)",
              }}
            >
              {selectedIdx + 1} / {media.length}
            </div>
          </div>
          {/* Thumbnails */}
          <div className="flex gap-2">
            {media.map((src, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSelectedIdx(i)}
                className="relative h-16 w-16 rounded-xl overflow-hidden flex-shrink-0 transition"
                style={{
                  border: `2px solid ${selectedIdx === i ? TC : "transparent"}`,
                }}
              >
                <img src={src} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
            {media.length < 3 && (
              <button
                type="button"
                onClick={addMockMedia}
                className="h-16 w-16 rounded-xl flex items-center justify-center flex-shrink-0 transition hover:bg-neutral-100"
                style={{
                  border: `2px dashed ${BORDER}`,
                  background: "hsl(220,12%,97%)",
                }}
              >
                <Plus size={18} style={{ color: MUTED }} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Caption */}
      <GlowTextarea
        value={caption}
        onChange={setCaption}
        placeholder="Bir şeyler yaz..."
        rows={3}
        maxLength={400}
      />

      {/* Location */}
      <div>
        <div
          className="flex items-center gap-2 rounded-2xl px-4 py-3"
          style={{ border: `1.5px solid ${BORDER}`, background: "white" }}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 15 15"
            fill="none"
            style={{ flexShrink: 0, color: MUTED }}
          >
            <path
              d="M7.5 1C5.01 1 3 3.01 3 5.5C3 8.5 7.5 14 7.5 14C7.5 14 12 8.5 12 5.5C12 3.01 9.99 1 7.5 1ZM7.5 7.25C6.535 7.25 5.75 6.465 5.75 5.5C5.75 4.535 6.535 3.75 7.5 3.75C8.465 3.75 9.25 4.535 9.25 5.5C9.25 6.465 8.465 7.25 7.5 7.25Z"
              fill="currentColor"
            />
          </svg>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Konum ekle (isteğe bağlı)"
            className="flex-1 text-[14px] text-neutral-700 placeholder-neutral-300 outline-none bg-transparent"
          />
        </div>
      </div>

      {/* Post tags */}
      <div>
        <SectionLabel label="Etiket" />
        <ChipGroup items={POST_TAGS} selected={postTags} onToggle={toggleTag} />
      </div>

      <SharingSettings
        privacy={privacy}
        setPrivacy={setPrivacy}
        comments={comments}
        setComments={setComments}
        contentWarning={contentWarning}
        setContentWarning={setContentWarning}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────
   DRAFT MODAL
───────────────────────────────────────────── */
function DraftModal({
  onSave,
  onDiscard,
  onContinue,
}: {
  onSave: () => void;
  onDiscard: () => void;
  onContinue: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-[80] flex items-end justify-center"
      style={{ background: "rgba(14,14,18,0.55)", backdropFilter: "blur(6px)" }}
    >
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 32 }}
        className="w-full rounded-t-3xl p-6 flex flex-col gap-3"
        style={{ background: "white", border: `1px solid ${BORDER}` }}
      >
        <div className="w-10 h-1 rounded-full bg-neutral-200 mx-auto mb-2" />
        <div className="flex items-center gap-3 mb-1">
          <div
            className="h-11 w-11 rounded-2xl flex items-center justify-center flex-shrink-0"
            style={{ background: TC_LIGHT }}
          >
            <FloppyDisk size={20} style={{ color: TC }} />
          </div>
          <div>
            <p className="text-[17px] font-bold text-neutral-900">
              Taslak kaydedilsin mi?
            </p>
            <p className="text-[13px] leading-snug" style={{ color: MUTED }}>
              İçeriğin kaybolmasın. İstersen taslak olarak saklayabilirsin.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 mt-1">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onSave}
            className="w-full py-3.5 rounded-2xl text-[15px] font-bold text-white transition"
            style={{ background: TC }}
          >
            Taslak Kaydet
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onContinue}
            className="w-full py-3.5 rounded-2xl text-[15px] font-semibold transition"
            style={{ background: "hsl(220,12%,96%)", color: CHARCOAL }}
          >
            Düzenlemeye Devam Et
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onDiscard}
            className="w-full py-3.5 rounded-2xl text-[15px] font-semibold transition"
            style={{ background: "transparent", color: "hsl(0,60%,52%)" }}
          >
            Vazgeç
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ─────────────────────────────────────────────
   PUBLISH TOAST
───────────────────────────────────────────── */
function Toast({ message, icon }: { message: string; icon: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.94 }}
      transition={{ type: "spring", stiffness: 400, damping: 28 }}
      className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2.5 rounded-2xl px-4 py-3 shadow-xl z-[100] whitespace-nowrap"
      style={{
        background: CHARCOAL,
        border: `1px solid rgba(255,255,255,0.08)`,
      }}
    >
      <span style={{ color: TC }}>{icon}</span>
      <span className="text-[13px] font-semibold text-white">{message}</span>
    </motion.div>
  );
}

/* ─────────────────────────────────────────────
   MAIN COMPONENT
───────────────────────────────────────────── */
export interface ContentCreationFlowProps {
  onClose: () => void;
  initialType?: ContentType;
}

export function ContentCreationFlow({
  onClose,
  initialType = "dusunce",
}: ContentCreationFlowProps) {
  const [activeType, setActiveType] = useState<ContentType>(initialType);
  const [canPublish, setCanPublish] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [showDraftModal, setShowDraftModal] = useState(false);
  const [toast, setToast] = useState<{
    msg: string;
    icon: React.ReactNode;
  } | null>(null);

  const showToast = (msg: string, icon: React.ReactNode) => {
    setToast({ msg, icon });
    setTimeout(() => setToast(null), 2800);
  };

  const handleClose = () => {
    setShowDraftModal(true);
  };

  const handlePublish = () => {
    if (!canPublish || publishing) return;
    setPublishing(true);
    setTimeout(() => {
      setPublishing(false);
      setPublished(true);
      showToast(
        "Paylaşımın yayınlandı 🎉",
        <CheckCircle size={16} weight="fill" />,
      );
      setTimeout(() => onClose(), 1800);
    }, 1800);
  };

  const handleSaveDraft = () => {
    setShowDraftModal(false);
    showToast("Taslaklara kaydedildi", <FloppyDisk size={16} weight="fill" />);
    setTimeout(() => onClose(), 1600);
  };

  const handleDiscard = () => {
    setShowDraftModal(false);
    onClose();
  };

  // Reset canPublish on type change
  const handleTypeChange = (t: ContentType) => {
    setActiveType(t);
    setCanPublish(false);
  };

  const chipsRef = useRef<HTMLDivElement>(null);

  // Scroll active chip into view
  useEffect(() => {
    const el = chipsRef.current?.querySelector(
      `[data-active="true"]`,
    ) as HTMLElement | null;
    el?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [activeType]);

  return (
    <div
      className="absolute inset-0 flex flex-col overflow-hidden"
      style={{ background: BG }}
    >
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-4 pt-4 pb-3"
        style={{ borderBottom: `1px solid ${BORDER}`, background: "white" }}
      >
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={handleClose}
          className="h-9 w-9 rounded-full flex items-center justify-center transition hover:bg-neutral-100"
        >
          <X size={20} weight="bold" style={{ color: CHARCOAL }} />
        </motion.button>

        <h1
          className="text-[17px] font-bold"
          style={{ color: CHARCOAL, fontFamily: "var(--font-sans)" }}
        >
          Paylaş
        </h1>

        <motion.button
          type="button"
          whileTap={{ scale: canPublish ? 0.95 : 1 }}
          onClick={handlePublish}
          disabled={!canPublish || publishing}
          className="flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-bold transition-all"
          style={{
            background: canPublish ? TC : "hsl(220,12%,94%)",
            color: canPublish ? "#fff" : MUTED,
            boxShadow: canPublish ? `0 3px 14px rgba(205,94,60,0.32)` : "none",
          }}
          animate={{ scale: canPublish && !publishing ? 1 : 0.98 }}
        >
          {publishing ? (
            <>
              <motion.span
                animate={{ rotate: 360 }}
                transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
              >
                <Spinner size={14} weight="bold" />
              </motion.span>
              Paylaşılıyor...
            </>
          ) : (
            "Yayınla"
          )}
        </motion.button>
      </div>

      {/* Type chips */}
      <div
        className="flex-shrink-0 py-3 px-4 overflow-x-auto"
        ref={chipsRef}
        style={{
          display: "flex",
          gap: 8,
          scrollbarWidth: "none",
          background: "white",
          borderBottom: `1px solid ${BORDER}`,
        }}
      >
        {CHIPS.map(({ key, label, icon }) => {
          const active = activeType === key;
          return (
            <motion.button
              key={key}
              type="button"
              data-active={active ? "true" : "false"}
              whileTap={{ scale: 0.93 }}
              onClick={() => handleTypeChange(key)}
              className="flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-bold flex-shrink-0 transition-all"
              style={{
                background: active ? TC : "hsl(220,12%,95%)",
                color: active ? "#fff" : MUTED,
                border: `1px solid ${active ? TC : BORDER}`,
                boxShadow: active ? `0 2px 10px rgba(205,94,60,0.22)` : "none",
              }}
            >
              {icon}
              {label}
            </motion.button>
          );
        })}
      </div>

      {/* Scrollable content area */}
      <div
        className="flex-1 overflow-y-auto"
        style={{ scrollbarWidth: "none" }}
      >
        <div className="px-4 py-5 pb-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeType}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              {activeType === "dusunce" && (
                <DusunceTab
                  canPublish={canPublish}
                  setCanPublish={setCanPublish}
                />
              )}
              {activeType === "siir" && (
                <SiirTab
                  canPublish={canPublish}
                  setCanPublish={setCanPublish}
                />
              )}
              {activeType === "kitap" && (
                <KitapTab
                  canPublish={canPublish}
                  setCanPublish={setCanPublish}
                />
              )}
              {activeType === "ses" && (
                <SesTab canPublish={canPublish} setCanPublish={setCanPublish} />
              )}
              {activeType === "gonderi" && (
                <GonderiTab
                  canPublish={canPublish}
                  setCanPublish={setCanPublish}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Draft modal */}
      <AnimatePresence>
        {showDraftModal && (
          <DraftModal
            onSave={handleSaveDraft}
            onDiscard={handleDiscard}
            onContinue={() => setShowDraftModal(false)}
          />
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && <Toast message={toast.msg} icon={toast.icon} />}
      </AnimatePresence>
    </div>
  );
}
