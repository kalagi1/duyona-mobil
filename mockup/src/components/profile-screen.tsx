import React, { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  GearSix,
  ShareNetwork,
  DotsThreeVertical,
  Heart,
  ChatCircle,
  BookmarkSimple,
  ArrowsClockwise,
  Play,
  Pause,
  PencilSimple,
  Star,
  GameController,
  CalendarBlank,
  Smiley,
  BookOpen,
  Headphones,
  Quotes,
  Note,
  CheckCircle,
  Users,
  SealCheck,
  MusicNote,
  Flower,
  UserPlus,
  ChatCenteredDots,
  ArrowSquareOut,
  Lock,
  SmileySad,
  Spinner,
} from "@phosphor-icons/react";

/* ─────────────────────────────────────────
   DESIGN TOKENS
───────────────────────────────────────── */
const TC = "hsl(17,68%,52%)";
const TC_LIGHT = "hsl(17,68%,96%)";
const TC_BORDER = "hsl(17,55%,88%)";
const CHARCOAL = "hsl(220,14%,14%)";
const MUTED = "hsl(220,8%,52%)";
const BG = "hsl(36,20%,98%)"; // warm ivory
const CARD = "#ffffff";
const BORDER = "hsl(220,13%,92%)";
const SHADOW = "0 1px 8px rgba(0,0,0,0.05)";

/* ─────────────────────────────────────────
   STATUS BAR
───────────────────────────────────────── */
function StatusBar() {
  return (
    <div className="flex items-center justify-between px-5 pt-3 pb-1 select-none bg-transparent">
      <span className="text-[13px] font-semibold text-neutral-900">9:41</span>
      <div className="flex items-center gap-1.5">
        <svg width="16" height="11" viewBox="0 0 16 11" fill="none">
          <rect
            x="0"
            y="7"
            width="3"
            height="4"
            rx="1"
            fill="hsl(220,14%,14%)"
          />
          <rect
            x="4.5"
            y="4.5"
            width="3"
            height="6.5"
            rx="1"
            fill="hsl(220,14%,14%)"
          />
          <rect
            x="9"
            y="2"
            width="3"
            height="9"
            rx="1"
            fill="hsl(220,14%,14%)"
          />
          <rect
            x="13.5"
            y="0"
            width="2.5"
            height="11"
            rx="1"
            fill="hsl(220,14%,14%)"
            opacity="0.3"
          />
        </svg>
        <svg width="15" height="11" viewBox="0 0 15 11" fill="none">
          <path
            d="M7.5 8.5c.83 0 1.5.67 1.5 1.5S8.33 11.5 7.5 11.5 6 10.83 6 10s.67-1.5 1.5-1.5Z"
            fill="hsl(220,14%,14%)"
          />
          <path
            d="M3.84 6.34A5.23 5.23 0 017.5 4.75c1.43 0 2.73.57 3.66 1.59l1.06-1.06A6.73 6.73 0 007.5 3.25a6.73 6.73 0 00-4.72 2.03l1.06 1.06Z"
            fill="hsl(220,14%,14%)"
            opacity="0.55"
          />
          <path
            d="M.67 3.17A9.41 9.41 0 017.5 0c2.59 0 4.94 1.05 6.64 2.75l-1.06 1.06A7.91 7.91 0 007.5 1.5a7.91 7.91 0 00-5.77 2.73L.67 3.17Z"
            fill="hsl(220,14%,14%)"
            opacity="0.25"
          />
        </svg>
        <svg width="25" height="12" viewBox="0 0 25 12" fill="none">
          <rect
            x="0.5"
            y="0.5"
            width="21"
            height="11"
            rx="3.5"
            stroke="hsl(220,14%,14%)"
            strokeOpacity="0.35"
          />
          <rect
            x="2"
            y="2"
            width="17"
            height="8"
            rx="2"
            fill="hsl(220,14%,14%)"
          />
          <path
            d="M23 4v4a2 2 0 000-4Z"
            fill="hsl(220,14%,14%)"
            opacity="0.4"
          />
        </svg>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   TYPES
───────────────────────────────────────── */
type BookStatus = "Bitti" | "Okuyorum" | "Okunacak";
type ContentTab =
  | "Tümü"
  | "Düşünceler"
  | "Kitap Notları"
  | "Sesler"
  | "Şiirler";

interface BasePost {
  id: string;
  time: string;
  likes: number;
  comments: number;
  saves: number;
  reposts: number;
}
interface KitapPost extends BasePost {
  type: "kitap";
  bookTitle: string;
  bookAuthor: string;
  bookGenre: string;
  bookRating: number;
  bookStatus: BookStatus;
  userNote: string;
  quote?: string;
  bookCoverColor: string;
  bookCoverEmoji: string;
}
interface DusuncePost extends BasePost {
  type: "dusunce";
  content: string;
  note?: string;
}
interface SesPost extends BasePost {
  type: "ses";
  caption: string;
  duration: string;
}
interface SiirPost extends BasePost {
  type: "siir";
  title: string;
  lines: string[];
}
type ProfilePost = KitapPost | DusuncePost | SesPost | SiirPost;

/* ─────────────────────────────────────────
   DATA
───────────────────────────────────────── */
const ALL_POSTS: ProfilePost[] = [
  {
    id: "k1",
    type: "kitap",
    bookTitle: "KÜÇÜK PRENS",
    bookAuthor: "Antoine De Saint Exupery",
    bookGenre: "Roman",
    bookRating: 5,
    bookStatus: "Bitti",
    userNote: "güzeldi",
    quote: "Gülü seven dikenine katlanır",
    bookCoverColor: "hsl(250,55%,58%)",
    bookCoverEmoji: "🌹",
    time: "2 gün önce",
    likes: 0,
    comments: 0,
    saves: 0,
    reposts: 0,
  },
  {
    id: "d1",
    type: "dusunce",
    content: "dbebeen",
    note: "eheheh",
    time: "2 gün önce",
    likes: 0,
    comments: 0,
    saves: 0,
    reposts: 0,
  },
  {
    id: "s1",
    type: "ses",
    caption: "bu şarkı çok iyi değil mi",
    duration: "0:12",
    time: "2 gün önce",
    likes: 0,
    comments: 0,
    saves: 0,
    reposts: 0,
  },
  {
    id: "k2",
    type: "kitap",
    bookTitle: "BİR ŞEFTALİ BİN ŞEFTALİ",
    bookAuthor: "Samed Behrengi",
    bookGenre: "Roman",
    bookRating: 4,
    bookStatus: "Okuyorum",
    userNote: "",
    bookCoverColor: "hsl(17,68%,52%)",
    bookCoverEmoji: "🍑",
    time: "5 gün önce",
    likes: 3,
    comments: 1,
    saves: 2,
    reposts: 0,
  },
  {
    id: "p1",
    type: "siir",
    title: "Kendime Bir Mektup",
    lines: [
      "Sevgili ben,",
      "Bugün yine yoruldun, biliyorum.",
      "Ama bak — hâlâ buradasın.",
    ],
    time: "1 hafta önce",
    likes: 14,
    comments: 3,
    saves: 7,
    reposts: 1,
  },
];

function filterPosts(tab: ContentTab): ProfilePost[] {
  if (tab === "Tümü") return ALL_POSTS;
  if (tab === "Düşünceler")
    return ALL_POSTS.filter((p) => p.type === "dusunce");
  if (tab === "Kitap Notları")
    return ALL_POSTS.filter((p) => p.type === "kitap");
  if (tab === "Sesler") return ALL_POSTS.filter((p) => p.type === "ses");
  if (tab === "Şiirler") return ALL_POSTS.filter((p) => p.type === "siir");
  return ALL_POSTS;
}

/* ─────────────────────────────────────────
   HELPERS
───────────────────────────────────────── */
function fmtN(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

function bookStatusStyle(s: BookStatus): { bg: string; color: string } {
  if (s === "Bitti")
    return { bg: "hsl(152,45%,91%)", color: "hsl(152,50%,28%)" };
  if (s === "Okuyorum")
    return { bg: "hsl(205,80%,91%)", color: "hsl(205,70%,32%)" };
  return { bg: "hsl(36,75%,91%)", color: "hsl(36,70%,32%)" };
}

/* ─────────────────────────────────────────
   ENGAGEMENT ROW
───────────────────────────────────────── */
function EngagementRow({ post }: { post: ProfilePost }) {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <div className="flex items-center justify-between pt-3 mt-3 border-t border-neutral-100">
      <div className="flex items-center gap-5">
        <motion.button
          whileTap={{ scale: 0.82 }}
          type="button"
          onClick={() => setLiked((v) => !v)}
          className="flex items-center gap-1.5 text-[13px] font-medium transition-colors"
          style={{ color: liked ? TC : MUTED }}
        >
          <Heart size={18} weight={liked ? "fill" : "regular"} />
          <span>{fmtN(post.likes + (liked ? 1 : 0))}</span>
        </motion.button>
        <button
          type="button"
          className="flex items-center gap-1.5 text-[13px] font-medium transition-colors hover:text-neutral-700"
          style={{ color: MUTED }}
        >
          <ChatCircle size={18} weight="regular" />
          <span>{fmtN(post.comments)}</span>
        </button>
        <button
          type="button"
          className="flex items-center gap-1.5 text-[13px] font-medium transition-colors hover:text-neutral-700"
          style={{ color: MUTED }}
        >
          <ArrowsClockwise size={18} weight="regular" />
          <span>{fmtN(post.reposts)}</span>
        </button>
      </div>
      <motion.button
        whileTap={{ scale: 0.82 }}
        type="button"
        onClick={() => setSaved((v) => !v)}
        className="flex items-center gap-1.5 text-[13px] font-medium transition-colors"
        style={{ color: saved ? TC : MUTED }}
      >
        <BookmarkSimple size={18} weight={saved ? "fill" : "regular"} />
        <span>{fmtN(post.saves + (saved ? 1 : 0))}</span>
      </motion.button>
    </div>
  );
}

/* ─────────────────────────────────────────
   POST HEADER ROW
───────────────────────────────────────── */
function PostHeaderRow({
  label,
  icon,
  time,
}: {
  label: string;
  icon: React.ReactNode;
  time: string;
}) {
  return (
    <div className="flex items-center justify-between mb-3">
      <div className="flex items-center gap-2.5">
        <img
          src="https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png"
          alt="avatar"
          className="h-10 w-10 rounded-full object-cover border border-neutral-100 flex-shrink-0"
        />
        <div>
          <div className="flex items-center gap-1">
            <span
              className="text-[14px] font-semibold leading-snug"
              style={{ color: CHARCOAL }}
            >
              Abdurrahman İslamoğlu
            </span>
            <SealCheck size={13} weight="fill" style={{ color: TC }} />
          </div>
          <div className="flex items-center gap-1 mt-[1px]">
            <span className="text-[12px]" style={{ color: MUTED }}>
              @ayseyilmaz
            </span>
            <span className="text-[10px] text-neutral-300">·</span>
            <span
              className="flex items-center gap-[3px] text-[11px] font-semibold"
              style={{ color: TC }}
            >
              {icon}
              {label}
            </span>
            <span className="text-[10px] text-neutral-300">·</span>
            <span className="text-[12px]" style={{ color: MUTED }}>
              {time}
            </span>
          </div>
        </div>
      </div>
      <button
        type="button"
        className="p-1 rounded-full hover:bg-neutral-100 transition-colors"
        style={{ color: MUTED }}
      >
        <DotsThreeVertical size={17} />
      </button>
    </div>
  );
}

/* ─────────────────────────────────────────
   POST: KITAP NOTU
───────────────────────────────────────── */
function KitapCard({ post }: { post: KitapPost }) {
  const ss = bookStatusStyle(post.bookStatus);
  return (
    <article className="bg-white border-b border-neutral-100 px-5 py-4">
      <PostHeaderRow
        label="Kitap Notu"
        icon={<BookOpen size={11} weight="fill" />}
        time={post.time}
      />
      <div className="flex gap-3 mb-3">
        <div
          className="w-[52px] h-[70px] rounded-xl flex-shrink-0 flex items-center justify-center text-[22px] shadow-sm"
          style={{
            background: `linear-gradient(145deg,${post.bookCoverColor},${post.bookCoverColor}bb)`,
          }}
        >
          {post.bookCoverEmoji}
        </div>
        <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
          <div>
            <p
              className="text-[14px] font-bold tracking-tight leading-snug"
              style={{ color: CHARCOAL }}
            >
              {post.bookTitle}
            </p>
            <p className="text-[12px] mt-0.5" style={{ color: MUTED }}>
              {post.bookAuthor}
            </p>
            <p className="text-[11px] text-neutral-400">{post.bookGenre}</p>
          </div>
          <div className="flex items-center gap-2 mt-1.5">
            <div className="flex gap-0.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  size={11}
                  weight={i < post.bookRating ? "fill" : "regular"}
                  style={{
                    color:
                      i < post.bookRating
                        ? "hsl(38,90%,52%)"
                        : "hsl(220,8%,78%)",
                  }}
                />
              ))}
            </div>
            <span
              className="text-[10px] font-bold rounded-full px-2 py-[2px]"
              style={{ background: ss.bg, color: ss.color }}
            >
              {post.bookStatus}
            </span>
          </div>
        </div>
      </div>
      {post.userNote && (
        <p
          className="text-[14px] leading-relaxed mb-2"
          style={{ color: "hsl(220,10%,30%)" }}
        >
          {post.userNote}
        </p>
      )}
      {post.quote && (
        <div
          className="rounded-[14px] px-3.5 py-3 flex gap-2.5 items-start"
          style={{
            background: "hsl(36,45%,97%)",
            border: "1px solid hsl(36,30%,90%)",
          }}
        >
          <Quotes
            size={13}
            weight="fill"
            style={{ color: TC, flexShrink: 0, marginTop: 2 }}
          />
          <p className="text-[13px] italic leading-relaxed text-neutral-600">
            {post.quote}
          </p>
        </div>
      )}
      <EngagementRow post={post} />
    </article>
  );
}

/* ─────────────────────────────────────────
   POST: DÜŞÜNCE
───────────────────────────────────────── */
function DusunceCard({ post }: { post: DusuncePost }) {
  return (
    <article className="bg-white border-b border-neutral-100 px-5 py-4">
      <PostHeaderRow
        label="Düşünce"
        icon={<Note size={11} weight="fill" />}
        time={post.time}
      />
      <p
        className="text-[15px] leading-[1.7] mb-2"
        style={{ color: "hsl(220,12%,22%)" }}
      >
        &ldquo;{post.content}&rdquo;
      </p>
      {post.note && (
        <div
          className="rounded-[14px] px-3.5 py-3 flex gap-2.5 items-start"
          style={{
            background: "hsl(220,14%,97%)",
            border: "1px solid hsl(220,12%,92%)",
          }}
        >
          <Quotes
            size={13}
            weight="fill"
            style={{ color: MUTED, flexShrink: 0, marginTop: 2 }}
          />
          <p className="text-[13px] italic leading-relaxed text-neutral-500">
            {post.note}
          </p>
        </div>
      )}
      <EngagementRow post={post} />
    </article>
  );
}

/* ─────────────────────────────────────────
   POST: SES KAYDI
───────────────────────────────────────── */
const WAVE = [
  30, 55, 70, 50, 85, 40, 65, 90, 45, 75, 35, 60, 80, 50, 40, 70, 95, 55, 45,
  75, 85, 60, 40, 70, 55, 80, 45, 65, 90, 50, 35, 75,
];

function SesCard({ post }: { post: SesPost }) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  return (
    <article className="bg-white border-b border-neutral-100 px-5 py-4">
      <PostHeaderRow
        label="Ses Kaydı"
        icon={<Headphones size={11} weight="fill" />}
        time={post.time}
      />
      {post.caption && (
        <p
          className="text-[14px] leading-relaxed mb-3"
          style={{ color: "hsl(220,10%,32%)" }}
        >
          {post.caption}
        </p>
      )}
      <div
        className="flex items-center gap-3 rounded-[18px] px-4 py-3.5"
        style={{
          background: "hsl(220,14%,97%)",
          border: "1px solid hsl(220,12%,91%)",
        }}
      >
        <motion.button
          whileTap={{ scale: 0.9 }}
          type="button"
          onClick={() => setPlaying((v) => !v)}
          className="flex h-11 w-11 items-center justify-center rounded-full text-white shadow-md flex-shrink-0"
          style={{ background: TC }}
        >
          {playing ? (
            <Pause size={18} weight="fill" />
          ) : (
            <Play size={18} weight="fill" />
          )}
        </motion.button>
        <div className="flex-1 flex flex-col gap-1.5">
          <div className="flex items-end gap-[2px] h-8">
            {WAVE.map((h, i) => (
              <motion.div
                key={i}
                className="flex-1 rounded-full"
                style={{
                  height: `${h}%`,
                  background:
                    i / WAVE.length < progress ? TC : "hsl(17,50%,80%)",
                }}
                animate={
                  playing
                    ? { scaleY: [1, 0.4, 1], opacity: [0.7, 1, 0.7] }
                    : { scaleY: 1 }
                }
                transition={{
                  duration: 0.65 + (i % 4) * 0.15,
                  repeat: Infinity,
                  delay: i * 0.04,
                  ease: "easeInOut",
                }}
              />
            ))}
          </div>
          <div
            className="h-1 rounded-full overflow-hidden cursor-pointer"
            style={{ background: "hsl(17,40%,86%)" }}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setProgress((e.clientX - r.left) / r.width);
            }}
          >
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${progress * 100}%`, background: TC }}
            />
          </div>
        </div>
        <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
          <span
            className="text-[11px] font-semibold"
            style={{ color: TC, fontFamily: "var(--font-mono)" }}
          >
            0:00
          </span>
          <span
            className="text-[10px] text-neutral-400"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {post.duration}
          </span>
        </div>
      </div>
      <EngagementRow post={post} />
    </article>
  );
}

/* ─────────────────────────────────────────
   POST: ŞİİR
───────────────────────────────────────── */
function SiirCard({ post }: { post: SiirPost }) {
  return (
    <article className="bg-white border-b border-neutral-100 px-5 py-4">
      <PostHeaderRow
        label="Şiir"
        icon={<Flower size={11} weight="fill" />}
        time={post.time}
      />
      <div
        className="rounded-[18px] px-5 py-4 mt-1 mb-1"
        style={{
          background:
            "linear-gradient(135deg,hsl(36,45%,97%) 0%,hsl(17,45%,96%) 100%)",
          border: `1px solid ${TC_BORDER}`,
        }}
      >
        <p
          className="text-[12px] font-bold uppercase tracking-widest mb-2"
          style={{ color: TC }}
        >
          {post.title}
        </p>
        {post.lines.map((line, i) => (
          <p
            key={i}
            className="text-[15px] leading-[1.85]"
            style={{ color: CHARCOAL, fontStyle: i > 0 ? "italic" : "normal" }}
          >
            {line}
          </p>
        ))}
      </div>
      <EngagementRow post={post} />
    </article>
  );
}

function RenderPost({ post }: { post: ProfilePost }) {
  if (post.type === "kitap") return <KitapCard post={post} />;
  if (post.type === "dusunce") return <DusunceCard post={post} />;
  if (post.type === "ses") return <SesCard post={post} />;
  if (post.type === "siir") return <SiirCard post={post} />;
  return null;
}

/* ─────────────────────────────────────────
   EMPTY STATE
───────────────────────────────────────── */
function EmptyState({ tab }: { tab: ContentTab }) {
  const msgs: Record<
    ContentTab,
    { emoji: string; title: string; sub: string }
  > = {
    Tümü: {
      emoji: "🌿",
      title: "Henüz paylaşım yok",
      sub: "İlk düşünceni, sesini veya kitap notunu paylaş.",
    },
    Düşünceler: {
      emoji: "💭",
      title: "Henüz düşünce yok",
      sub: "Aklından geçenleri buraya yaz.",
    },
    "Kitap Notları": {
      emoji: "📖",
      title: "Henüz kitap notu yok",
      sub: "Okuduğun kitaplar burada görünecek.",
    },
    Sesler: {
      emoji: "🎵",
      title: "Henüz ses kaydı yok",
      sub: "İlk ses paylaşımını oluştur.",
    },
    Şiirler: {
      emoji: "🌸",
      title: "Henüz şiir yok",
      sub: "Kelimelerini şiire dönüştür.",
    },
  };
  const m = msgs[tab];
  return (
    <div className="flex flex-col items-center justify-center py-16 px-8 gap-3">
      <div
        className="h-14 w-14 rounded-full flex items-center justify-center text-2xl"
        style={{ background: TC_LIGHT }}
      >
        {m.emoji}
      </div>
      <p className="text-[15px] font-bold text-neutral-800 text-center">
        {m.title}
      </p>
      <p
        className="text-[13px] text-center leading-relaxed"
        style={{ color: MUTED }}
      >
        {m.sub}
      </p>
      <motion.button
        whileTap={{ scale: 0.96 }}
        type="button"
        className="rounded-full px-6 py-2.5 text-[13px] font-bold text-white mt-1"
        style={{ background: TC }}
      >
        Paylaşım Oluştur
      </motion.button>
    </div>
  );
}

/* ─────────────────────────────────────────
   PRIVATE STATE
───────────────────────────────────────── */
function PrivateState() {
  return (
    <div className="flex flex-col items-center justify-center py-20 px-8 gap-3">
      <div
        className="h-16 w-16 rounded-full flex items-center justify-center"
        style={{ background: TC_LIGHT }}
      >
        <Lock size={28} style={{ color: TC }} />
      </div>
      <p className="text-[16px] font-bold text-neutral-900 text-center">
        Bu profil gizli
      </p>
      <p
        className="text-[13px] text-center leading-relaxed"
        style={{ color: MUTED }}
      >
        Bu kullanıcı&#39;nın paylaşımlarını görmek için takip et.
      </p>
      <motion.button
        whileTap={{ scale: 0.96 }}
        type="button"
        className="flex items-center gap-2 rounded-full px-6 py-2.5 text-[13px] font-bold text-white mt-1"
        style={{ background: TC }}
      >
        <UserPlus size={16} weight="bold" />
        Takip İsteği Gönder
      </motion.button>
    </div>
  );
}

/* ─────────────────────────────────────────
   LOADING SKELETON
───────────────────────────────────────── */
function SkeletonRow() {
  return (
    <div className="px-5 py-4 border-b border-neutral-100 animate-pulse">
      <div className="flex items-center gap-2.5 mb-3">
        <div className="h-10 w-10 rounded-full bg-neutral-100 flex-shrink-0" />
        <div className="flex-1">
          <div className="h-3 w-32 rounded-full bg-neutral-100 mb-1.5" />
          <div className="h-2.5 w-20 rounded-full bg-neutral-100" />
        </div>
      </div>
      <div className="h-3 w-full rounded-full bg-neutral-100 mb-1.5" />
      <div className="h-3 w-4/5 rounded-full bg-neutral-100 mb-1.5" />
      <div className="h-3 w-3/5 rounded-full bg-neutral-100" />
    </div>
  );
}

/* ─────────────────────────────────────────
   SHORTCUTS RAIL
───────────────────────────────────────── */
const SHORTCUTS = [
  {
    key: "oyunlar",
    label: "Oyunlar",
    icon: <GameController size={17} weight="duotone" />,
    iconColor: "hsl(250,55%,48%)",
  },
  {
    key: "randevu",
    label: "Randevularım",
    icon: <CalendarBlank size={17} weight="duotone" />,
    iconColor: "hsl(205,70%,38%)",
  },
  {
    key: "ruh",
    label: "Ruh Hali",
    icon: <Smiley size={17} weight="duotone" />,
    iconColor: "hsl(17,68%,44%)",
  },
  {
    key: "kayit",
    label: "Kaydedilenler",
    icon: <BookmarkSimple size={17} weight="duotone" />,
    iconColor: "hsl(152,50%,30%)",
  },
  {
    key: "arkadaslar",
    label: "Yakın Arkadaşlar",
    icon: <Users size={17} weight="duotone" />,
    iconColor: "hsl(36,70%,36%)",
  },
  {
    key: "ayarlar",
    label: "Ayarlar",
    icon: <GearSix size={17} weight="duotone" />,
    iconColor: "hsl(220,10%,40%)",
  },
];

function ShortcutRail({ onSettingsClick }: { onSettingsClick?: () => void }) {
  return (
    <div
      className="px-5 py-3"
      style={{
        borderTop: `1px solid ${BORDER}`,
        borderBottom: `1px solid ${BORDER}`,
      }}
    >
      <div
        className="flex gap-0 overflow-x-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {SHORTCUTS.map((s, i) => (
          <motion.button
            key={s.key}
            type="button"
            whileTap={{ scale: 0.93 }}
            onClick={s.key === "ayarlar" ? onSettingsClick : undefined}
            className="flex flex-col items-center gap-1.5 flex-shrink-0 px-3 py-2 rounded-xl transition-colors hover:bg-neutral-50"
            style={{ minWidth: 64 }}
          >
            <span style={{ color: s.iconColor }}>{s.icon}</span>
            <span
              className="text-[10.5px] font-medium leading-tight text-center"
              style={{ color: CHARCOAL }}
            >
              {s.label}
            </span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   IDENTITY CARD (hero — no card wrapper)
───────────────────────────────────────── */
function IdentityCard({
  onClose,
  onSettingsClick,
  isOtherUser = false,
}: {
  onClose: () => void;
  onSettingsClick?: () => void;
  isOtherUser?: boolean;
}) {
  return (
    <div>
      {/* ── Topbar ── */}
      <div className="flex items-center justify-between px-4 pt-1 pb-3">
        <motion.button
          whileTap={{ scale: 0.9 }}
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-100 transition-colors"
        >
          <ArrowLeft size={20} weight="bold" style={{ color: CHARCOAL }} />
        </motion.button>
        <span className="text-[15px] font-bold" style={{ color: CHARCOAL }}>
          {isOtherUser ? "Profil" : "Profilim"}
        </span>
        <div className="flex gap-1">
          <motion.button
            whileTap={{ scale: 0.9 }}
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-100 transition-colors"
          >
            <ShareNetwork size={19} style={{ color: CHARCOAL }} />
          </motion.button>
          {!isOtherUser && (
            <motion.button
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={onSettingsClick}
              className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-100 transition-colors"
            >
              <GearSix size={19} style={{ color: CHARCOAL }} />
            </motion.button>
          )}
        </div>
      </div>

      {/* ── Gradient band (full-width, no card) ── */}
      <div
        className="relative h-[80px] w-full"
        style={{
          background:
            "linear-gradient(135deg,hsl(250,55%,68%) 0%,hsl(17,68%,55%) 50%,hsl(36,78%,62%) 100%)",
        }}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 50%, white 1px, transparent 1px), radial-gradient(circle at 80% 20%, white 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
      </div>

      {/* ── Avatar + actions row ── */}
      <div className="px-5 -mt-9">
        <div className="flex items-end justify-between mb-3">
          <div className="relative">
            <div
              className="rounded-full p-[3px]"
              style={{
                background: "white",
                boxShadow: "0 0 0 3px white, 0 2px 14px rgba(0,0,0,0.14)",
              }}
            >
              <img
                src="https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png"
                alt="Abdurrahman İslamoğlu"
                className="h-[72px] w-[72px] rounded-full object-cover"
              />
            </div>
            {!isOtherUser && (
              <motion.button
                whileTap={{ scale: 0.88 }}
                type="button"
                className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full shadow"
                style={{ background: TC, border: "2px solid white" }}
              >
                <PencilSimple size={10} weight="bold" className="text-white" />
              </motion.button>
            )}
          </div>
          {isOtherUser ? (
            <div className="flex gap-2">
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="button"
                className="flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12px] font-bold text-white"
                style={{ background: TC }}
              >
                <UserPlus size={13} weight="bold" />
                Takip Et
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-full"
                style={{ border: `1.5px solid ${BORDER}` }}
              >
                <ChatCenteredDots size={15} style={{ color: CHARCOAL }} />
              </motion.button>
            </div>
          ) : (
            <motion.button
              whileTap={{ scale: 0.95 }}
              type="button"
              className="mb-1 rounded-full px-4 py-1.5 text-[12px] font-semibold"
              style={{
                background: "white",
                border: `1.5px solid ${BORDER}`,
                color: CHARCOAL,
              }}
            >
              Profili Düzenle
            </motion.button>
          )}
        </div>

        {/* Name + verified + badge */}
        <div className="flex items-center gap-1.5 mb-0.5">
          <h1
            className="text-[18px] font-bold tracking-tight leading-tight"
            style={{ color: CHARCOAL }}
          >
            Abdurrahman İslamoğlu
          </h1>
          <SealCheck size={16} weight="fill" style={{ color: TC }} />
        </div>
        <div className="flex items-center gap-2 mb-3">
          <span className="text-[13px]" style={{ color: MUTED }}>
            @ayseyilmaz
          </span>
          <span
            className="text-[10px] font-bold rounded-full px-2 py-[2px]"
            style={{ background: TC_LIGHT, color: "hsl(17,68%,40%)" }}
          >
            Duyona Üyesi
          </span>
        </div>

        {/* Bio */}
        <p
          className="text-[13.5px] leading-[1.7] mb-4"
          style={{ color: "hsl(220,10%,36%)" }}
        >
          Kendimi keşfetme yolculuğundayım. Küçük adımlar, büyük değişimler
          getirir. Nezaket en büyük gücümüz.
        </p>

        {/* Stats strip */}
        <div
          className="flex rounded-[14px] overflow-hidden mb-2"
          style={{ border: `1px solid ${BORDER}` }}
        >
          {[
            { label: "Gönderi", value: "4" },
            { label: "Takipçi", value: "248" },
            { label: "Takip", value: "1" },
          ].map((s, i, a) => (
            <motion.button
              key={s.label}
              type="button"
              whileTap={{ scale: 0.97 }}
              className="flex-1 flex flex-col items-center py-3"
              style={
                i < a.length - 1 ? { borderRight: `1px solid ${BORDER}` } : {}
              }
            >
              <span
                className="text-[17px] font-bold leading-none"
                style={{ color: CHARCOAL }}
              >
                {s.value}
              </span>
              <span className="text-[11px] mt-1" style={{ color: MUTED }}>
                {s.label}
              </span>
            </motion.button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   CONTENT TABS
───────────────────────────────────────── */
const CONTENT_TABS: ContentTab[] = [
  "Tümü",
  "Düşünceler",
  "Kitap Notları",
  "Sesler",
  "Şiirler",
];

function ContentTabs({
  active,
  onChange,
}: {
  active: ContentTab;
  onChange: (t: ContentTab) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  return (
    <div className="border-b border-neutral-100 bg-white sticky top-0 z-20">
      <div
        ref={scrollRef}
        className="flex gap-1 px-4 py-2 overflow-x-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {CONTENT_TABS.map((tab) => {
          const isActive = tab === active;
          return (
            <motion.button
              key={tab}
              type="button"
              onClick={() => onChange(tab)}
              className="relative flex-shrink-0 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors"
              style={{
                background: isActive ? TC : "transparent",
                color: isActive ? "white" : MUTED,
              }}
              whileTap={{ scale: 0.95 }}
              layout
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
            >
              {tab}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   OTHER USER ACTIONS (non-own profile)
───────────────────────────────────────── */
function OtherUserActions() {
  return (
    <div className="flex gap-2 px-5 py-3">
      <motion.button
        whileTap={{ scale: 0.95 }}
        type="button"
        className="flex-1 flex items-center justify-center gap-2 rounded-full py-2.5 text-[13px] font-bold text-white"
        style={{ background: TC }}
      >
        <UserPlus size={15} weight="bold" />
        Takip Et
      </motion.button>
      <motion.button
        whileTap={{ scale: 0.95 }}
        type="button"
        className="flex-1 flex items-center justify-center gap-2 rounded-full py-2.5 text-[13px] font-bold"
        style={{ border: `1.5px solid ${BORDER}`, color: CHARCOAL }}
      >
        <ChatCenteredDots size={15} />
        Mesaj Gönder
      </motion.button>
      <motion.button
        whileTap={{ scale: 0.95 }}
        type="button"
        className="flex h-[42px] w-[42px] items-center justify-center rounded-full flex-shrink-0"
        style={{ border: `1.5px solid ${BORDER}` }}
      >
        <ArrowSquareOut size={17} style={{ color: CHARCOAL }} />
      </motion.button>
    </div>
  );
}

/* ─────────────────────────────────────────
   BOTTOM NAV
───────────────────────────────────────── */
const NAV_ITEMS = [
  {
    key: "home",
    label: "Ana Sayfa",
    IconEl: (p: any) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path
          d="M3 9.5L12 3l9 6.5V20a1 1 0 01-1 1H5a1 1 0 01-1-1V9.5z"
          stroke={p.color}
          strokeWidth={p.active ? 2.2 : 1.8}
          fill={p.active ? p.color : "none"}
          strokeLinejoin="round"
        />
        <path
          d="M9 21V12h6v9"
          stroke={p.active ? "white" : p.color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    key: "groups",
    label: "Grup Sohbetleri",
    IconEl: (p: any) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <circle
          cx="9"
          cy="8"
          r="3.5"
          stroke={p.color}
          strokeWidth={p.active ? 2.2 : 1.8}
          fill={p.active ? p.color : "none"}
        />
        <circle
          cx="17"
          cy="9"
          r="2.5"
          stroke={p.color}
          strokeWidth="1.6"
          fill="none"
        />
        <path
          d="M2 19c0-3 3-5 7-5s7 2 7 5"
          stroke={p.color}
          strokeWidth={p.active ? 2.2 : 1.8}
          strokeLinecap="round"
        />
        <path
          d="M19 14c2 .5 3 2 3 4"
          stroke={p.color}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    key: "shadow",
    label: "Gölge Sohbet",
    isCenter: true,
    IconEl: (p: any) => (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="10" r="5" fill="white" opacity="0.9" />
        <path
          d="M5 19c0-4 3-7 7-7s7 3 7 7"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.7"
        />
        <circle cx="18" cy="7" r="2.5" fill="white" opacity="0.5" />
      </svg>
    ),
  },
  {
    key: "therapy",
    label: "Terapi",
    IconEl: (p: any) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path
          d="M3 12 q3-8 6 0 q3 8 6 0 q3-8 6 0"
          stroke={p.color}
          strokeWidth={p.active ? 2.2 : 1.8}
          strokeLinecap="round"
          fill="none"
        />
      </svg>
    ),
  },
  {
    key: "profile",
    label: "Profilim",
    IconEl: (p: any) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <circle
          cx="12"
          cy="8"
          r="4"
          stroke={p.color}
          strokeWidth={p.active ? 2.2 : 1.8}
          fill={p.active ? p.color : "none"}
        />
        <path
          d="M4 20c0-4 3.6-7 8-7s8 3 8 7"
          stroke={p.color}
          strokeWidth={p.active ? 2.2 : 1.8}
          strokeLinecap="round"
        />
      </svg>
    ),
  },
] as const;

function ProfileBottomNav({ onClose }: { onClose: () => void }) {
  return (
    <nav className="sticky bottom-0 z-30 flex items-end justify-around border-t border-neutral-100 bg-white px-3 pt-2 pb-3">
      {NAV_ITEMS.map(({ key, label, isCenter, IconEl }) => {
        const isActive = key === "profile";
        if (isCenter) {
          return (
            <button
              key={key}
              type="button"
              aria-label={label}
              className="-mt-6 flex flex-col items-center gap-1"
            >
              <div
                className="flex h-[52px] w-[52px] items-center justify-center rounded-full shadow-lg"
                style={{
                  background: TC,
                  boxShadow: "0 4px 18px rgba(205,94,60,0.38)",
                }}
              >
                <IconEl color={TC} active={false} />
              </div>
            </button>
          );
        }
        return (
          <button
            key={key}
            type="button"
            aria-label={label}
            onClick={key === "home" ? onClose : undefined}
            className="flex flex-col items-center gap-1 px-2 py-1"
          >
            <IconEl color={isActive ? TC : MUTED} active={isActive} />
            {isActive && (
              <span className="text-[9px] font-bold" style={{ color: TC }}>
                {label}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

/* ─────────────────────────────────────────
   MAIN EXPORT
───────────────────────────────────────── */
export function ProfileScreen({
  onClose,
  onSettingsClick,
  isOtherUser = false,
  isPrivate = false,
  isLoading = false,
}: {
  onClose: () => void;
  onSettingsClick?: () => void;
  isOtherUser?: boolean;
  isPrivate?: boolean;
  isLoading?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<ContentTab>("Tümü");
  const posts = filterPosts(activeTab);

  return (
    <div className="flex flex-col h-full" style={{ background: BG }}>
      {/* Status bar */}
      <div className="bg-white" style={{ borderBottom: `1px solid ${BORDER}` }}>
        <StatusBar />
      </div>

      {/* Scrollable content */}
      <div
        className="flex-1 overflow-y-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {/* White header + identity card section */}
        <div className="bg-white pb-2">
          <IdentityCard
            onClose={onClose}
            onSettingsClick={onSettingsClick}
            isOtherUser={isOtherUser}
          />
        </div>

        {/* Other user action buttons */}
        {isOtherUser && !isPrivate && (
          <div className="bg-white border-b border-neutral-100">
            <OtherUserActions />
          </div>
        )}

        {/* Shortcuts rail — own profile only */}
        {!isOtherUser && (
          <div className="bg-white mt-2 border-t border-b border-neutral-100 pt-5">
            <ShortcutRail onSettingsClick={onSettingsClick} />
          </div>
        )}

        {/* Content tabs */}
        <div className="mt-2 bg-white">
          <ContentTabs active={activeTab} onChange={setActiveTab} />
        </div>

        {/* Feed / state */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            {isLoading ? (
              <div className="bg-white mt-1">
                {[0, 1, 2].map((i) => (
                  <SkeletonRow key={i} />
                ))}
              </div>
            ) : isPrivate && isOtherUser ? (
              <div className="bg-white mt-1">
                <PrivateState />
              </div>
            ) : posts.length === 0 ? (
              <div className="bg-white mt-1">
                <EmptyState tab={activeTab} />
              </div>
            ) : (
              <div className="bg-white mt-1 pb-6">
                {posts.map((post) => (
                  <RenderPost key={post.id} post={post} />
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Bottom breathing room */}
        <div className="h-4" />
      </div>

      {/* Bottom nav */}
      <ProfileBottomNav onClose={onClose} />
    </div>
  );
}
