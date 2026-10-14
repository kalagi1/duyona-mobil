import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Heart,
  ChatCircle,
  ArrowsClockwise,
  BookmarkSimple,
  Play,
  Pause,
  House,
  Users,
  Ghost,
  Pulse,
  UserCircle,
  Plus,
  ChatCenteredDots,
  PencilSimple,
  Newspaper,
  X,
  CheckCircle,
  Video,
} from "@phosphor-icons/react";
import { AppShell } from "@/components/app-shell";
import { Topbar } from "@/components/topbar";
import { StoryCarousel } from "@/components/story-carousel";
import { FeedTabs } from "@/components/feed-tabs";
import { QuickShareChips } from "@/components/quick-share-chips";
import { DMScreen } from "@/components/dm-screen";
import { ProfileScreen } from "@/components/profile-screen";
import { GroupChatScreen } from "@/components/group-chat-screen";
import { ShadowChatScreen } from "@/components/shadow-chat-screen";
import { NotificationsScreen } from "@/components/notifications-screen";
import { StoryCreationFlow } from "@/components/story-creation-flow";
import { ContentCreationFlow } from "@/components/content-creation-flow";
import { SettingsScreen } from "@/components/settings-screen";
import { TherapyScreen } from "@/components/therapy-screen";
import {
  stories,
  quickShares,
  feedPosts,
  TabKey,
  TextPost,
  AudioPost,
  PromoPost,
  LivePost,
  AppointmentPost,
} from "@/data/feed";

/* ── helpers ── */
function fmtCount(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

/* ── engagement row – Glimo style ── */
function EngagementRow({
  likes,
  comments,
  reposts,
  saves,
}: {
  likes: number;
  comments: number;
  reposts: number;
  saves: number;
}) {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);

  return (
    <div className="mt-3 flex items-center justify-between border-t border-neutral-100 pt-3">
      <div className="flex items-center gap-5">
        <button
          type="button"
          onClick={() => setLiked((v) => !v)}
          aria-label="Beğen"
          className="flex items-center gap-1.5 text-[13px] font-medium transition"
          style={{ color: liked ? "hsl(17,68%,52%)" : "hsl(220,8%,52%)" }}
        >
          <Heart
            size={19}
            weight={liked ? "fill" : "regular"}
            style={{ color: liked ? "hsl(17,68%,52%)" : "hsl(220,8%,52%)" }}
          />
          <span>{fmtCount(likes + (liked ? 1 : 0))}</span>
        </button>
        <button
          type="button"
          aria-label="Yorum"
          className="flex items-center gap-1.5 text-[13px] font-medium text-neutral-400 hover:text-neutral-600 transition"
        >
          <ChatCircle size={19} weight="regular" />
          <span>{fmtCount(comments)}</span>
        </button>
        <button
          type="button"
          aria-label="Paylaş"
          className="flex items-center gap-1.5 text-[13px] font-medium text-neutral-400 hover:text-neutral-600 transition"
        >
          <ArrowsClockwise size={19} weight="regular" />
          <span>{fmtCount(reposts)}</span>
        </button>
      </div>
      <button
        type="button"
        onClick={() => setSaved((v) => !v)}
        aria-label="Kaydet"
        className="flex items-center gap-1.5 text-[13px] font-medium transition"
        style={{ color: saved ? "hsl(17,68%,52%)" : "hsl(220,8%,52%)" }}
      >
        <BookmarkSimple
          size={19}
          weight={saved ? "fill" : "regular"}
          style={{ color: saved ? "hsl(17,68%,52%)" : "hsl(220,8%,52%)" }}
        />
        <span>{fmtCount(saves + (saved ? 1 : 0))}</span>
      </button>
    </div>
  );
}

/* ── Post header shared ── */
function PostHeader({
  image,
  alt,
  author,
  role,
  time,
  verified,
  following,
}: {
  image: string;
  alt: string;
  author: string;
  role?: string;
  time: string;
  verified?: boolean;
  following?: boolean;
}) {
  return (
    <div className="flex items-center justify-between mb-3">
      <div className="flex items-center gap-3 min-w-0">
        <img
          src={image}
          alt={alt}
          className="h-11 w-11 rounded-full object-cover border border-neutral-100 flex-shrink-0"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <span className="text-[14px] font-semibold text-neutral-900 truncate leading-snug">
              {author}
            </span>
            {verified && (
              <CheckCircle
                size={14}
                weight="fill"
                style={{ color: "hsl(17,68%,52%)", flexShrink: 0 }}
              />
            )}
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            {role && (
              <span className="text-[12px] text-neutral-400 truncate">
                {role}
              </span>
            )}
            {role && <span className="text-[10px] text-neutral-300">·</span>}
            <span className="text-[12px] text-neutral-400">{time}</span>
          </div>
        </div>
      </div>
      {!following && (
        <button
          type="button"
          className="flex-shrink-0 rounded-full px-4 py-[6px] text-[12px] font-bold text-white transition hover:opacity-90 active:scale-95"
          style={{ background: "hsl(220,14%,14%)" }}
        >
          Takip Et
        </button>
      )}
    </div>
  );
}

/* ── post: text ── */
function TextPostCard({ post }: { post: TextPost }) {
  return (
    <article className="bg-white border-b border-neutral-100 px-5 py-4">
      <PostHeader
        image={post.image}
        alt={post.alt}
        author={post.author}
        role={post.role}
        time={post.time}
        verified={post.verified}
        following={post.following}
      />
      <p
        className="text-[15px] leading-[1.65] text-neutral-800 mb-2"
        style={{ fontFamily: "var(--font-sans)" }}
      >
        &ldquo;{post.content}&rdquo;
      </p>
      <div className="flex flex-wrap gap-1.5 mb-1">
        {post.hashtags.map((tag) => (
          <span
            key={tag}
            className="text-[13px] font-medium cursor-pointer hover:opacity-80 transition"
            style={{ color: "hsl(17,68%,52%)" }}
          >
            {tag}
          </span>
        ))}
      </div>
      <EngagementRow {...post.reactions} />
    </article>
  );
}

/* ── post: audio ── */
function AudioPostCard({ post }: { post: AudioPost }) {
  const [playing, setPlaying] = useState(false);
  const bars = Array.from({ length: 40 });
  const heights = [
    30, 55, 70, 50, 85, 40, 65, 90, 45, 75, 35, 60, 80, 50, 40, 70, 95, 55, 45,
    75, 85, 60, 40, 70, 55, 80, 45, 65, 90, 50, 35, 75, 60, 45, 80, 55, 70, 40,
    60, 50,
  ];

  return (
    <article className="bg-white border-b border-neutral-100 px-5 py-4">
      <PostHeader
        image={post.image}
        alt={post.alt}
        author={post.author}
        role={post.role}
        time={post.time}
      />
      <p className="text-[14px] text-neutral-600 mb-3 leading-relaxed">
        {post.caption}
      </p>

      {/* Audio player card */}
      <div
        className="flex items-center gap-3 rounded-2xl px-4 py-3 mb-1"
        style={{
          background: "hsl(220,12%,97%)",
          border: "1px solid hsl(220,12%,91%)",
        }}
      >
        <button
          type="button"
          onClick={() => setPlaying((v) => !v)}
          aria-label={playing ? "Duraklat" : "Oynat"}
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-white shadow-md transition hover:opacity-90 active:scale-95"
          style={{ background: "hsl(17,68%,52%)" }}
        >
          {playing ? (
            <Pause size={18} weight="fill" />
          ) : (
            <Play size={18} weight="fill" />
          )}
        </button>

        {/* Waveform */}
        <div className="flex flex-1 items-end gap-[2px] h-9">
          {bars.map((_, i) => {
            const h = heights[i % heights.length];
            return (
              <motion.div
                key={i}
                className="flex-1 rounded-full"
                style={{ height: `${h}%`, background: "hsl(17,68%,52%)" }}
                animate={
                  playing
                    ? { scaleY: [1, 0.35, 1], opacity: [0.7, 1, 0.7] }
                    : { scaleY: 1, opacity: 0.35 }
                }
                transition={{
                  duration: 0.75 + (i % 5) * 0.12,
                  repeat: Infinity,
                  delay: i * 0.035,
                  ease: "easeInOut",
                }}
              />
            );
          })}
        </div>

        <span
          className="text-[12px] font-semibold flex-shrink-0"
          style={{ color: "hsl(17,68%,52%)", fontFamily: "var(--font-mono)" }}
        >
          {post.duration}
        </span>
      </div>

      <EngagementRow {...post.reactions} />
    </article>
  );
}

/* ── post: promo (Gölge Sohbet) ── */
function PromoPostCard({ post }: { post: PromoPost }) {
  return (
    <article
      className="mx-5 my-3 overflow-hidden rounded-2xl relative"
      style={{ minHeight: 180 }}
    >
      {/* bg image */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${post.image})` }}
        aria-hidden="true"
      />
      {/* dark overlay */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(160deg, rgba(20,18,30,0.82) 0%, rgba(40,28,20,0.70) 60%, rgba(17,68,52,0.3) 100%)",
        }}
        aria-hidden="true"
      />
      <div className="relative z-10 p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20"
            style={{
              background: "rgba(255,255,255,0.12)",
              backdropFilter: "blur(8px)",
            }}
          >
            <Ghost size={20} weight="duotone" className="text-white" />
          </div>
          <div>
            <p className="text-[16px] font-bold text-white leading-tight">
              {post.title}
            </p>
            <p className="text-[11px] text-white/60 font-medium uppercase tracking-widest mt-0.5">
              Anonim &amp; Güvenli
            </p>
          </div>
        </div>
        <p className="text-[13px] text-white/80 leading-relaxed max-w-[260px]">
          {post.description}
        </p>
        <button
          type="button"
          className="self-start rounded-full px-5 py-2.5 text-[13px] font-semibold text-white transition hover:opacity-90 active:scale-95 border border-white/25"
          style={{
            background: "rgba(255,255,255,0.15)",
            backdropFilter: "blur(12px)",
          }}
        >
          {post.cta}
        </button>
      </div>
    </article>
  );
}

/* ── post: live ── */
function LivePostCard({ post }: { post: LivePost }) {
  return (
    <article className="bg-white border-b border-neutral-100 px-5 py-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span
              className="rounded-full px-2 py-[3px] text-[10px] font-bold uppercase tracking-wider text-white animate-pulse"
              style={{ background: "hsl(0,68%,52%)" }}
            >
              CANLI
            </span>
            <span className="text-[12px] font-medium text-neutral-400">
              {post.liveCount}
            </span>
          </div>
          <p className="text-[15px] font-bold text-neutral-900 leading-snug">
            {post.title}
          </p>
          <p className="text-[12px] text-neutral-400 mt-0.5">{post.subtitle}</p>
        </div>
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[12px] font-bold text-white transition hover:opacity-90 active:scale-95 flex-shrink-0"
          style={{ background: "hsl(17,68%,52%)" }}
        >
          <Video size={14} weight="fill" />
          Katıl
        </button>
      </div>
      {/* Participants */}
      <div className="flex items-center gap-2">
        <div className="flex -space-x-2.5">
          {post.participants.slice(0, 4).map((p) => (
            <img
              key={p.id}
              src={p.image}
              alt={p.alt}
              className="h-8 w-8 rounded-full border-2 border-white object-cover"
            />
          ))}
          {post.participants.length > 4 && (
            <div
              className="h-8 w-8 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-bold text-white"
              style={{ background: "hsl(220,10%,52%)" }}
            >
              +{post.participants.length - 4}
            </div>
          )}
        </div>
        <span className="text-[12px] text-neutral-400">
          {post.participants
            .slice(0, 2)
            .map((p) => p.name)
            .join(", ")}{" "}
          ve diğerleri
        </span>
      </div>
    </article>
  );
}

/* ── post: appointment ── */
function AppointmentCard({ post }: { post: AppointmentPost }) {
  return (
    <article
      className="mx-5 my-3 rounded-2xl p-4 flex items-center justify-between"
      style={{
        background:
          "linear-gradient(135deg, hsl(36,55%,97%) 0%, hsl(17,55%,94%) 100%)",
        border: "1px solid hsl(17,55%,88%)",
      }}
    >
      <div>
        <p
          className="text-[11px] font-bold uppercase tracking-widest mb-1"
          style={{ color: "hsl(17,68%,52%)" }}
        >
          {post.title}
        </p>
        <p className="text-[15px] font-bold text-neutral-900 leading-snug">
          {post.therapist}
        </p>
        <div className="flex items-center gap-1.5 mt-1.5">
          <span
            className="rounded-full px-2.5 py-1 text-[12px] font-semibold text-white"
            style={{ background: "hsl(17,68%,52%)" }}
          >
            {post.time}
          </span>
          <span className="text-[12px] text-neutral-500">{post.note}</span>
        </div>
      </div>
      <button
        type="button"
        className="flex-shrink-0 rounded-full px-4 py-2.5 text-[12px] font-bold text-white transition hover:opacity-90 active:scale-95"
        style={{ background: "hsl(17,68%,52%)" }}
      >
        Görüntüle
      </button>
    </article>
  );
}

/* ── bottom nav ── */
const navItems = [
  { key: "home", label: "Ana Sayfa", Icon: House },
  { key: "groups", label: "Grup Sohbetleri", Icon: ChatCircle },
  { key: "shadow", label: "Gölge Sohbet", Icon: Ghost, isCenter: true },
  { key: "therapy", label: "Terapi", Icon: Pulse },
  { key: "profile", label: "Profilim", Icon: UserCircle },
] as const;

function BottomNav({
  active,
  setActive,
}: {
  active: string;
  setActive: (k: string) => void;
}) {
  return (
    <nav
      aria-label="Ana navigasyon"
      className="safe-bottom sticky bottom-0 z-40 flex items-end justify-around border-t border-neutral-100 bg-white px-3 pt-2 pb-2"
      style={{
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
      }}
    >
      {navItems.map(({ key, label, Icon, isCenter }) => {
        const isActive = active === key;
        if (isCenter) {
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActive(key)}
              aria-label={label}
              aria-current={isActive ? "page" : undefined}
              className="-mt-6 flex flex-col items-center gap-1"
            >
              <motion.div
                whileTap={{ scale: 0.9 }}
                className="flex h-[56px] w-[56px] items-center justify-center rounded-full shadow-lg"
                style={{
                  background: isActive ? "hsl(17,68%,46%)" : "hsl(17,68%,52%)",
                  boxShadow: "0 4px 18px rgba(205,94,60,0.38)",
                }}
              >
                <Icon size={26} weight="fill" className="text-white" />
              </motion.div>
            </button>
          );
        }
        return (
          <button
            key={key}
            type="button"
            onClick={() => setActive(key)}
            aria-label={label}
            aria-current={isActive ? "page" : undefined}
            className="flex flex-col items-center gap-1 px-2 py-1"
          >
            <Icon
              size={22}
              weight={isActive ? "fill" : "regular"}
              style={{
                color: isActive ? "hsl(17,68%,52%)" : "hsl(220,8%,56%)",
              }}
            />
          </button>
        );
      })}
    </nav>
  );
}

/* ── FAB ── */
const fabActions = [
  { label: "Düşünce Paylaş", Icon: PencilSimple, key: "dusunce" },
  { label: "Hikaye Paylaş", Icon: Newspaper, key: "hikaye" },
  { label: "Gönderi Paylaş", Icon: ChatCenteredDots, key: "gonderi" },
];

function FloatingActionButton({
  onStoryClick,
  onContentClick,
}: {
  onStoryClick: () => void;
  onContentClick: (type: "dusunce" | "gonderi") => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-24 right-4 z-50 flex flex-col items-end gap-2">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="flex flex-col gap-1 rounded-2xl p-1.5 shadow-2xl mb-1"
            style={{
              background: "rgba(255,255,255,0.96)",
              border: "1px solid hsl(220,12%,92%)",
              backdropFilter: "blur(20px)",
            }}
          >
            {fabActions.map(({ label, Icon, key }) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setOpen(false);
                  if (key === "hikaye") onStoryClick();
                  else onContentClick(key as "dusunce" | "gonderi");
                }}
                className="flex items-center gap-3 rounded-xl px-4 py-2.5 text-[13px] font-semibold text-neutral-800 transition hover:bg-neutral-50 whitespace-nowrap"
              >
                <Icon size={16} style={{ color: "hsl(17,68%,52%)" }} />
                {label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <motion.button
        type="button"
        onClick={() => setOpen((v) => !v)}
        whileTap={{ scale: 0.9 }}
        aria-label={open ? "Kapat" : "Paylaşım menüsü"}
        className="flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition"
        style={{
          background: "hsl(17,68%,52%)",
          boxShadow: "0 6px 20px rgba(205,94,60,0.4)",
        }}
      >
        <AnimatePresence mode="wait">
          {open ? (
            <motion.span
              key="x"
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              transition={{ duration: 0.14 }}
            >
              <X size={22} weight="bold" />
            </motion.span>
          ) : (
            <motion.span
              key="leaf"
              initial={{ rotate: 90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: -90, opacity: 0 }}
              transition={{ duration: 0.14 }}
            >
              <Plus size={22} weight="bold" />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </div>
  );
}

/* ── motivasyon banner ── */
const motivationQuotes = [
  { quote: "Küçük adımlar büyük değişimlere yol açar.", icon: "🌱" },
  { quote: "Bugün kendine karşı nazik ol.", icon: "🤍" },
  { quote: "Her yeni gün yeni bir başlangıçtır.", icon: "✨" },
  { quote: "Güçlü hissetmek için mükemmel olmana gerek yok.", icon: "💪" },
];

function MotivationBanner() {
  const today = new Date().getDay();
  const q = motivationQuotes[today % motivationQuotes.length];

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="mx-4 mt-3 mb-1 rounded-2xl px-4 py-3.5 flex items-center gap-3"
      style={{
        background:
          "linear-gradient(135deg, hsl(17,68%,96%) 0%, hsl(36,60%,94%) 100%)",
        border: "1px solid hsl(17,55%,88%)",
      }}
    >
      <div
        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-xl"
        style={{
          background: "hsl(17,68%,52%)",
          boxShadow: "0 3px 10px rgba(205,94,60,0.28)",
        }}
      >
        {q.icon}
      </div>
      <div className="min-w-0">
        <p
          className="text-[11px] font-bold uppercase tracking-widest mb-0.5"
          style={{ color: "hsl(17,68%,52%)" }}
        >
          Günün Sözü
        </p>
        <p className="text-[13px] font-medium text-neutral-700 leading-snug">
          &ldquo;{q.quote}&rdquo;
        </p>
      </div>
    </motion.div>
  );
}

/* ── main ── */
export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>("Senin için");
  const [activeNav, setActiveNav] = useState("home");
  const [scrolled, setScrolled] = useState(false);
  const [dmOpen, setDmOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [shadowOpen, setShadowOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [contentOpen, setContentOpen] = useState(false);
  const [contentType, setContentType] = useState<"dusunce" | "gonderi">(
    "dusunce",
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [therapyOpen, setTherapyOpen] = useState(false);

  function handleScroll(e: React.UIEvent<HTMLDivElement>) {
    setScrolled(e.currentTarget.scrollTop > 20);
  }

  return (
    <AppShell>
      <AnimatePresence>
        {dmOpen && (
          <motion.div
            key="dm-overlay"
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-50 bg-white"
          >
            <DMScreen onClose={() => setDmOpen(false)} />
          </motion.div>
        )}
        {profileOpen && (
          <motion.div
            key="profile-overlay"
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-50 bg-white"
          >
            <ProfileScreen
              onClose={() => setProfileOpen(false)}
              onSettingsClick={() => setSettingsOpen(true)}
            />
          </motion.div>
        )}
        {groupOpen && (
          <motion.div
            key="group-overlay"
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-50 bg-white"
          >
            <GroupChatScreen
              onClose={() => {
                setGroupOpen(false);
                setActiveNav("home");
              }}
            />
          </motion.div>
        )}
        {shadowOpen && (
          <motion.div
            key="shadow-overlay"
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-50"
            style={{ background: "hsl(240,20%,8%)" }}
          >
            <ShadowChatScreen
              onClose={() => {
                setShadowOpen(false);
                setActiveNav("home");
              }}
            />
          </motion.div>
        )}
        {notifOpen && (
          <motion.div
            key="notif-overlay"
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-50 bg-white"
          >
            <NotificationsScreen onClose={() => setNotifOpen(false)} />
          </motion.div>
        )}
        {settingsOpen && (
          <motion.div
            key="settings-overlay"
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-50 bg-white"
          >
            <SettingsScreen onClose={() => setSettingsOpen(false)} />
          </motion.div>
        )}
        {therapyOpen && (
          <motion.div
            key="therapy-overlay"
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-50 bg-white"
          >
            <TherapyScreen
              onClose={() => {
                setTherapyOpen(false);
                setActiveNav("home");
              }}
            />
          </motion.div>
        )}
        {storyOpen && (
          <motion.div
            key="story-overlay"
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-[60] bg-white"
          >
            <StoryCreationFlow onClose={() => setStoryOpen(false)} />
          </motion.div>
        )}
        {contentOpen && (
          <motion.div
            key="content-overlay"
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-[60] bg-white"
          >
            <ContentCreationFlow
              initialType={contentType}
              onClose={() => setContentOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <Topbar
        collapsed={scrolled}
        greeting="İyi akşamlar, Deniz 🌙"
        subtitle="Zihnini dinlendir, iyi geceler."
        onDMClick={() => setDmOpen(true)}
        onNotifClick={() => setNotifOpen(true)}
        unreadNotifCount={6}
      />

      <main
        id="main-content"
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto pb-4 focus:outline-none bg-white"
        tabIndex={-1}
        style={{ scrollbarWidth: "none" }}
      >
        <MotivationBanner />
        <StoryCarousel
          stories={stories}
          onAddStory={() => setStoryOpen(true)}
        />
        <FeedTabs activeTab={activeTab} onChange={setActiveTab} />
        {/* Feed */}
        <section aria-labelledby="feed-heading" className="flex flex-col">
          <h2 id="feed-heading" className="sr-only">
            Akış
          </h2>
          {feedPosts.map((post) => {
            if (post.type === "text")
              return <TextPostCard key={post.id} post={post} />;
            if (post.type === "audio")
              return <AudioPostCard key={post.id} post={post} />;
            if (post.type === "promo")
              return <PromoPostCard key={post.id} post={post} />;
            if (post.type === "live")
              return <LivePostCard key={post.id} post={post} />;
            if (post.type === "appointment")
              return <AppointmentCard key={post.id} post={post} />;
            return null;
          })}
          {/* bottom breathing room */}
          <div className="h-6" />
        </section>
      </main>

      <BottomNav
        active={activeNav}
        setActive={(k) => {
          setActiveNav(k);
          if (k === "profile") setProfileOpen(true);
          if (k === "groups") setGroupOpen(true);
          if (k === "shadow") setShadowOpen(true);
          if (k === "therapy") setTherapyOpen(true);
        }}
      />
      {activeNav === "home" &&
        !dmOpen &&
        !profileOpen &&
        !groupOpen &&
        !shadowOpen &&
        !storyOpen && (
          <FloatingActionButton
            onStoryClick={() => setStoryOpen(true)}
            onContentClick={(type) => {
              setContentType(type);
              setContentOpen(true);
            }}
          />
        )}
    </AppShell>
  );
}
