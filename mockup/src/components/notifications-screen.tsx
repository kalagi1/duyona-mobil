import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Bell,
  Users,
  Heart,
  ChatCircle,
  CalendarCheck,
  Microphone,
  HandWaving,
  CheckCircle,
  SpeakerHigh,
  ArrowsClockwise,
  BookmarkSimple,
  Star,
  Info,
  Trash,
  DotsThreeVertical,
  MagnifyingGlass,
} from "@phosphor-icons/react";

/* ── Status bar ── */
function StatusBar() {
  return (
    <div className="status-bar select-none">
      <span>9:41</span>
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

/* ── Types ── */
type NotifType =
  | "like"
  | "comment"
  | "follow"
  | "repost"
  | "room_invite"
  | "room_live"
  | "room_reminder"
  | "speaker_approved"
  | "speaker_rejected"
  | "session_reminder"
  | "session_confirmed"
  | "save"
  | "system";

type Notification = {
  id: string;
  type: NotifType;
  read: boolean;
  time: string;
  actor?: {
    name: string;
    avatar?: string;
    initials?: string;
    verified?: boolean;
  };
  content: string;
  subContent?: string;
  actionLabel?: string;
  metaLabel?: string;
};

/* ── Mock data ── */
const initialNotifs: Notification[] = [
  // Today
  {
    id: "n1",
    type: "room_live",
    read: false,
    time: "Az önce",
    content: "İş Hayatında Tükenmişlik odası şu an canlı!",
    subContent: "Dan. Mert Demir yönetiminde · 4/15 katılımcı",
    actionLabel: "Odaya Katıl",
    metaLabel: "Canlı",
  },
  {
    id: "n2",
    type: "speaker_approved",
    read: false,
    time: "5 dk önce",
    actor: { name: "Dan. Mert Demir", initials: "MD", verified: true },
    content: "Konuşma izni verildi",
    subContent:
      "İş Hayatında Tükenmişlik odasında artık mikrofonunu açabilirsin.",
    actionLabel: "Odaya Dön",
  },
  {
    id: "n3",
    type: "room_reminder",
    read: false,
    time: "12 dk önce",
    content: "Yas ve Kayıp Süreci odası 30 dakika sonra başlıyor.",
    subContent: "Yarın 20:00 · Dan. Selin Kaya yönetiminde",
    actionLabel: "Hazırlan",
    metaLabel: "Yaklaşan",
  },
  {
    id: "n4",
    type: "follow",
    read: false,
    time: "28 dk önce",
    actor: {
      name: "Zeynep Demir",
      avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_6.png",
    },
    content: "seni takip etmeye başladı.",
    actionLabel: "Takip Et",
  },
  {
    id: "n5",
    type: "like",
    read: false,
    time: "45 dk önce",
    actor: {
      name: "Emre Çelik",
      avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_7.png",
    },
    content: "paylaşımını beğendi.",
    subContent: '"Küçük adımlar büyük değişimlere yol açar."',
  },
  {
    id: "n6",
    type: "comment",
    read: false,
    time: "1 sa önce",
    actor: {
      name: "Nisan Aksoy",
      avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_8.png",
    },
    content: "paylaşımına yorum yaptı.",
    subContent: '"Bu sözü okuyunca içim ısındı, teşekkürler 🤍"',
    actionLabel: "Yanıtla",
  },
  {
    id: "n7",
    type: "session_confirmed",
    read: true,
    time: "2 sa önce",
    actor: {
      name: "Dr. Arzu Yılmaz",
      avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
      verified: true,
    },
    content: "seans randevunu onayladı.",
    subContent: "Bugün 15:00 · Online Seans",
    actionLabel: "Detaylar",
    metaLabel: "Onaylandı",
  },
  // Yesterday
  {
    id: "n8",
    type: "repost",
    read: true,
    time: "Dün 18:44",
    actor: {
      name: "Mert Aydın",
      avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_5.png",
    },
    content: "paylaşımını yeniden paylaştı.",
    subContent: '"Bugün kendine karşı nazik ol."',
  },
  {
    id: "n9",
    type: "room_invite",
    read: true,
    time: "Dün 15:22",
    actor: {
      name: "Selin Kaya",
      avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_4.png",
    },
    content: "seni Özgüven Atölyesi odasına davet etti.",
    subContent: "Cuma 21:00",
    actionLabel: "İncele",
  },
  {
    id: "n10",
    type: "save",
    read: true,
    time: "Dün 12:05",
    actor: { name: "Deniz K.", initials: "DK" },
    content: "paylaşımını kaydetti.",
    subContent: '"Her yeni gün yeni bir başlangıçtır."',
  },
  {
    id: "n11",
    type: "session_reminder",
    read: true,
    time: "Dün 09:30",
    actor: {
      name: "Dr. Arzu Yılmaz",
      avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
      verified: true,
    },
    content: "Yarınki seansına hazır mısın?",
    subContent: "15:00 · Online Seans · Bireysel Terapi",
    actionLabel: "Onayla",
    metaLabel: "Hatırlatıcı",
  },
  // Older
  {
    id: "n12",
    type: "system",
    read: true,
    time: "3 gün önce",
    content: "Duyona&#39;ya hoş geldin! 🌿",
    subContent: "İlk adımını attın. Topluluğu keşfetmek için akışa göz at.",
    actionLabel: "Keşfet",
  },
  {
    id: "n13",
    type: "follow",
    read: true,
    time: "4 gün önce",
    actor: { name: "Hakan Öz", initials: "HÖ" },
    content: "seni takip etmeye başladı.",
  },
  {
    id: "n14",
    type: "speaker_rejected",
    read: true,
    time: "5 gün önce",
    actor: { name: "Dan. Ayşe Kurt", initials: "AK", verified: true },
    content: "Bu sefer konuşma izni verilmedi.",
    subContent:
      "Sessiz Destek odasında dinleyici olarak kalmaya devam edebilirsin.",
  },
];

/* ── Notif icon config ── */
const notifConfig: Record<
  NotifType,
  { Icon: React.ElementType; bg: string; color: string }
> = {
  like: { Icon: Heart, bg: "hsl(0,80%,95%)", color: "hsl(0,68%,52%)" },
  comment: {
    Icon: ChatCircle,
    bg: "hsl(210,80%,95%)",
    color: "hsl(210,68%,52%)",
  },
  follow: { Icon: Users, bg: "hsl(260,60%,95%)", color: "hsl(260,52%,58%)" },
  repost: {
    Icon: ArrowsClockwise,
    bg: "hsl(152,55%,94%)",
    color: "hsl(152,50%,38%)",
  },
  room_invite: { Icon: Bell, bg: "hsl(17,68%,94%)", color: "hsl(17,68%,52%)" },
  room_live: {
    Icon: SpeakerHigh,
    bg: "hsl(152,55%,94%)",
    color: "hsl(152,46%,42%)",
  },
  room_reminder: {
    Icon: CalendarCheck,
    bg: "hsl(38,80%,94%)",
    color: "hsl(38,72%,44%)",
  },
  speaker_approved: {
    Icon: Microphone,
    bg: "hsl(152,55%,94%)",
    color: "hsl(152,46%,42%)",
  },
  speaker_rejected: {
    Icon: Microphone,
    bg: "hsl(220,12%,94%)",
    color: "hsl(220,8%,52%)",
  },
  session_reminder: {
    Icon: Bell,
    bg: "hsl(38,80%,94%)",
    color: "hsl(38,72%,44%)",
  },
  session_confirmed: {
    Icon: CheckCircle,
    bg: "hsl(152,55%,94%)",
    color: "hsl(152,46%,42%)",
  },
  save: {
    Icon: BookmarkSimple,
    bg: "hsl(17,68%,94%)",
    color: "hsl(17,68%,52%)",
  },
  system: { Icon: Info, bg: "hsl(215,60%,95%)", color: "hsl(215,60%,50%)" },
};

/* ── Meta pill ── */
function MetaPill({ label, type }: { label: string; type: NotifType }) {
  const lc = label.toLowerCase();
  let bg = "hsl(220,12%,94%)";
  let color = "hsl(220,8%,44%)";
  if (lc === "canlı") {
    bg = "hsl(152,55%,92%)";
    color = "hsl(152,46%,38%)";
  }
  if (lc === "yaklaşan") {
    bg = "hsl(38,80%,92%)";
    color = "hsl(38,72%,40%)";
  }
  if (lc === "onaylandı") {
    bg = "hsl(152,55%,92%)";
    color = "hsl(152,46%,38%)";
  }
  if (lc === "hatırlatıcı") {
    bg = "hsl(38,80%,92%)";
    color = "hsl(38,72%,40%)";
  }
  return (
    <span
      className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full"
      style={{ background: bg, color }}
    >
      {label}
    </span>
  );
}

/* ── Single notification row ── */
function NotifRow({
  notif,
  onRead,
  onDelete,
}: {
  notif: Notification;
  onRead: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [showActions, setShowActions] = useState(false);
  const cfg = notifConfig[notif.type];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -32, scale: 0.97 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="relative"
    >
      {/* Swipe-reveal / action overlay */}
      <AnimatePresence>
        {showActions && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-10 flex items-center justify-end gap-2 pr-4 rounded-2xl"
            style={{ background: "hsl(0,0%,98%)" }}
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                onRead(notif.id);
                setShowActions(false);
              }}
              className="flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold transition"
              style={{
                background: "hsl(152,50%,92%)",
                color: "hsl(152,46%,36%)",
              }}
            >
              <CheckCircle size={14} weight="fill" />
              Okundu
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                onDelete(notif.id);
                setShowActions(false);
              }}
              className="flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold transition"
              style={{ background: "hsl(0,80%,95%)", color: "hsl(0,60%,44%)" }}
            >
              <Trash size={14} weight="fill" />
              Sil
            </motion.button>
            <button
              type="button"
              onClick={() => setShowActions(false)}
              className="text-[12px] text-neutral-400 font-medium px-2"
            >
              İptal
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        whileTap={{ scale: 0.985 }}
        onClick={() => !showActions && onRead(notif.id)}
        className="flex items-start gap-3.5 px-4 py-4 cursor-pointer transition-colors"
        style={{
          background: notif.read ? "transparent" : "hsl(17,68%,52%,0.04)",
          borderBottom: "1px solid hsl(220,12%,96%)",
        }}
      >
        {/* Unread dot */}
        <div className="flex flex-col items-center gap-1.5 flex-shrink-0 pt-0.5">
          <div
            className="h-2 w-2 rounded-full transition-all"
            style={{
              background: notif.read ? "transparent" : "hsl(17,68%,52%)",
              boxShadow: notif.read ? "none" : "0 0 6px hsl(17,68%,52%,0.5)",
            }}
          />
        </div>

        {/* Icon or avatar */}
        {notif.actor?.avatar ? (
          <div className="relative flex-shrink-0">
            <img
              src={notif.actor.avatar}
              alt={notif.actor.name}
              className="h-11 w-11 rounded-full object-cover border border-neutral-100"
            />
            <div
              className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white"
              style={{ background: cfg.bg }}
            >
              <cfg.Icon size={10} weight="fill" style={{ color: cfg.color }} />
            </div>
          </div>
        ) : notif.actor?.initials ? (
          <div className="relative flex-shrink-0">
            <div
              className="h-11 w-11 rounded-full flex items-center justify-center border border-neutral-100"
              style={{
                background:
                  "linear-gradient(135deg, hsl(17,68%,92%), hsl(36,60%,88%))",
              }}
            >
              <span
                className="text-[14px] font-bold"
                style={{ color: "hsl(17,68%,40%)" }}
              >
                {notif.actor.initials}
              </span>
            </div>
            <div
              className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white"
              style={{ background: cfg.bg }}
            >
              <cfg.Icon size={10} weight="fill" style={{ color: cfg.color }} />
            </div>
          </div>
        ) : (
          <div
            className="h-11 w-11 flex-shrink-0 flex items-center justify-center rounded-2xl"
            style={{ background: cfg.bg }}
          >
            <cfg.Icon size={22} weight="duotone" style={{ color: cfg.color }} />
          </div>
        )}

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <p
                className="text-[13.5px] leading-snug"
                style={{
                  color: "hsl(220,12%,12%)",
                  fontWeight: notif.read ? 400 : 600,
                }}
              >
                {notif.actor && (
                  <span className="font-bold">
                    {notif.actor.name}
                    {notif.actor.verified && (
                      <CheckCircle
                        size={12}
                        weight="fill"
                        style={{
                          color: "hsl(17,68%,52%)",
                          display: "inline",
                          marginLeft: 3,
                          verticalAlign: "middle",
                        }}
                      />
                    )}{" "}
                  </span>
                )}
                <span dangerouslySetInnerHTML={{ __html: notif.content }} />
              </p>

              {notif.subContent && (
                <p
                  className="text-[12px] mt-0.5 leading-snug"
                  style={{ color: "hsl(220,8%,52%)" }}
                  dangerouslySetInnerHTML={{ __html: notif.subContent }}
                />
              )}

              {/* Pills row */}
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                <span
                  className="text-[11px]"
                  style={{ color: "hsl(220,8%,56%)" }}
                >
                  {notif.time}
                </span>
                {notif.metaLabel && (
                  <>
                    <span className="text-[9px] text-neutral-300">·</span>
                    <MetaPill label={notif.metaLabel} type={notif.type} />
                  </>
                )}
                {notif.actionLabel && (
                  <>
                    <span className="text-[9px] text-neutral-300">·</span>
                    <button
                      type="button"
                      className="text-[11px] font-bold transition hover:opacity-80"
                      style={{ color: "hsl(17,68%,52%)" }}
                    >
                      {notif.actionLabel}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 3-dot menu */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowActions((v) => !v);
              }}
              className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full hover:bg-neutral-100 transition"
              aria-label="Seçenekler"
            >
              <DotsThreeVertical
                size={16}
                style={{ color: "hsl(220,8%,56%)" }}
              />
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ── Section label ── */
function SectionLabel({ label }: { label: string }) {
  return (
    <div
      className="px-5 py-2.5 sticky top-0 z-10"
      style={{
        background: "rgba(255,255,255,0.96)",
        backdropFilter: "blur(12px)",
      }}
    >
      <span
        className="text-[11px] font-bold uppercase tracking-widest"
        style={{ color: "hsl(220,8%,52%)" }}
      >
        {label}
      </span>
    </div>
  );
}

/* ── Filter tabs ── */
const filterTabs = ["Tümü", "Okunmamış", "Odalar", "Sosyal", "Seans"];

/* ── Empty state ── */
function EmptyState({ filter }: { filter: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex flex-col items-center justify-center py-20 px-8 gap-4"
    >
      <div
        className="h-20 w-20 rounded-3xl flex items-center justify-center"
        style={{
          background:
            "linear-gradient(135deg, hsl(17,68%,95%), hsl(36,60%,92%))",
        }}
      >
        <Bell size={36} weight="duotone" style={{ color: "hsl(17,68%,52%)" }} />
      </div>
      <div className="text-center">
        <p className="text-[16px] font-bold text-neutral-800 mb-1">
          {filter === "Okunmamış" ? "Hepsi okundu!" : "Bildirim yok"}
        </p>
        <p className="text-[13px] text-neutral-400 leading-relaxed">
          {filter === "Okunmamış"
            ? "Tüm bildirimleri okudun. Harika! 🙌"
            : "Bu kategoride henüz bildirim bulunmuyor."}
        </p>
      </div>
    </motion.div>
  );
}

/* ── Main screen ── */
export function NotificationsScreen({ onClose }: { onClose: () => void }) {
  const [notifs, setNotifs] = useState<Notification[]>(initialNotifs);
  const [activeFilter, setActiveFilter] = useState("Tümü");
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  const unreadCount = notifs.filter((n) => !n.read).length;

  function markAllRead() {
    setNotifs((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  function markRead(id: string) {
    setNotifs((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
  }

  function deleteNotif(id: string) {
    setNotifs((prev) => prev.filter((n) => n.id !== id));
  }

  /* filter logic */
  let filtered = notifs;

  if (activeFilter === "Okunmamış") filtered = filtered.filter((n) => !n.read);
  else if (activeFilter === "Odalar")
    filtered = filtered.filter((n) =>
      [
        "room_invite",
        "room_live",
        "room_reminder",
        "speaker_approved",
        "speaker_rejected",
      ].includes(n.type),
    );
  else if (activeFilter === "Sosyal")
    filtered = filtered.filter((n) =>
      ["like", "comment", "follow", "repost", "save"].includes(n.type),
    );
  else if (activeFilter === "Seans")
    filtered = filtered.filter((n) =>
      ["session_reminder", "session_confirmed"].includes(n.type),
    );

  if (search.trim()) {
    const q = search.toLowerCase();
    filtered = filtered.filter(
      (n) =>
        n.content.toLowerCase().includes(q) ||
        (n.subContent ?? "").toLowerCase().includes(q) ||
        (n.actor?.name ?? "").toLowerCase().includes(q),
    );
  }

  /* group by date */
  const todayItems = filtered.filter(
    (n) => !n.time.includes("Dün") && !n.time.includes("gün"),
  );
  const yesterdayItems = filtered.filter((n) => n.time.startsWith("Dün"));
  const olderItems = filtered.filter((n) => n.time.includes("gün"));

  return (
    <div className="flex flex-col h-full bg-white">
      <StatusBar />

      {/* Header */}
      <div className="border-b border-neutral-100">
        <div className="flex items-center justify-between px-4 py-2.5">
          {/* Left */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-100 transition"
            >
              <ArrowLeft size={22} style={{ color: "hsl(220,12%,20%)" }} />
            </button>
            <div>
              <h1
                className="text-[15px] font-semibold text-neutral-900 leading-snug"
                style={{ fontFamily: "var(--font-sans)" }}
              >
                Bildirimler
              </h1>
              {unreadCount > 0 && (
                <p
                  className="text-[11px] font-medium"
                  style={{ color: "hsl(17,68%,52%)" }}
                >
                  {unreadCount} okunmamış
                </p>
              )}
            </div>
          </div>

          {/* Right pill — matches topbar style */}
          <div className="flex items-center gap-0.5 border border-neutral-200 rounded-full px-2.5 py-1.5">
            <button
              type="button"
              aria-label="Ara"
              onClick={() => setShowSearch((v) => !v)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 transition"
            >
              <MagnifyingGlass size={20} weight="regular" />
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                aria-label="Tümünü okundu işaretle"
                onClick={markAllRead}
                className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 transition"
              >
                <CheckCircle size={20} weight="regular" />
              </button>
            )}
          </div>
        </div>

        {/* Search bar */}
        <AnimatePresence>
          {showSearch && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeInOut" }}
              className="overflow-hidden px-4 pb-3"
            >
              <div
                className="flex items-center gap-2 rounded-2xl px-3 py-2.5"
                style={{
                  background: "hsl(220,12%,96%)",
                  border: "1px solid hsl(220,12%,91%)",
                }}
              >
                <MagnifyingGlass
                  size={15}
                  style={{ color: "hsl(220,8%,56%)", flexShrink: 0 }}
                />
                <input
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Bildirimlerde ara..."
                  className="flex-1 bg-transparent text-[14px] text-neutral-800 placeholder-neutral-400 outline-none"
                  style={{ fontFamily: "var(--font-sans)" }}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="text-neutral-400"
                  >
                    ✕
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Filter tabs */}
        <div
          className="flex gap-2 px-4 pb-3 overflow-x-auto"
          style={{ scrollbarWidth: "none" }}
        >
          {filterTabs.map((tab) => {
            const isActive = activeFilter === tab;
            const isUnread = tab === "Okunmamış" && unreadCount > 0;
            return (
              <motion.button
                key={tab}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setActiveFilter(tab)}
                className="flex-shrink-0 flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold transition"
                style={{
                  background: isActive ? "hsl(17,68%,52%)" : "hsl(220,12%,95%)",
                  color: isActive ? "#fff" : "hsl(220,8%,40%)",
                  border: isActive ? "none" : "1px solid hsl(220,12%,91%)",
                }}
              >
                {tab}
                {isUnread && !isActive && (
                  <span
                    className="h-4 min-w-[16px] flex items-center justify-center rounded-full text-[10px] font-bold text-white px-1"
                    style={{ background: "hsl(17,68%,52%)" }}
                  >
                    {unreadCount}
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* List */}
      <div
        className="flex-1 overflow-y-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {filtered.length === 0 ? (
          <EmptyState filter={activeFilter} />
        ) : (
          <AnimatePresence mode="popLayout">
            {todayItems.length > 0 && (
              <motion.div key="today" layout>
                <SectionLabel label="Bugün" />
                {todayItems.map((n) => (
                  <NotifRow
                    key={n.id}
                    notif={n}
                    onRead={markRead}
                    onDelete={deleteNotif}
                  />
                ))}
              </motion.div>
            )}
            {yesterdayItems.length > 0 && (
              <motion.div key="yesterday" layout>
                <SectionLabel label="Dün" />
                {yesterdayItems.map((n) => (
                  <NotifRow
                    key={n.id}
                    notif={n}
                    onRead={markRead}
                    onDelete={deleteNotif}
                  />
                ))}
              </motion.div>
            )}
            {olderItems.length > 0 && (
              <motion.div key="older" layout>
                <SectionLabel label="Daha Önce" />
                {olderItems.map((n) => (
                  <NotifRow
                    key={n.id}
                    notif={n}
                    onRead={markRead}
                    onDelete={deleteNotif}
                  />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        )}
        <div className="h-8" />
      </div>
    </div>
  );
}
