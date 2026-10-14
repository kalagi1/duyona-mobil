import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Users,
  Microphone,
  MicrophoneSlash,
  PhoneDisconnect,
  Hand,
  ChartBar,
  Crown,
  ChatCircle,
  DotsThreeVertical,
  Plus,
  Check,
  X,
  SpeakerHigh,
  SpeakerSlash,
  MagnifyingGlass,
  PaperPlaneTilt,
  Radio,
  Smiley,
  Warning,
  Lock,
  Globe,
  Bell,
  CalendarBlank,
  CaretDown,
  Heart,
  Money,
  Question,
  ArrowRight,
  WifiSlash,
  CheckCircle,
  Spinner,
  Eye,
  EyeSlash,
  Star,
  Info,
  Trash,
} from "@phosphor-icons/react";

/* ══════════════════════════════════════════════════════════════
   TYPES
══════════════════════════════════════════════════════════════ */
type PollOption = { id: string; text: string; votes: number };
type Poll = {
  id: string;
  question: string;
  options: PollOption[];
  total: number;
  voted: string | null;
};
type RoomMember = {
  id: string;
  name: string;
  avatar: string;
  isSpeaking: boolean;
  isMuted: boolean;
  isAdmin: boolean;
  handRaised: boolean;
  isAnon: boolean;
  isListener: boolean;
};
type GroupRoom = {
  id: string;
  name: string;
  subtitle: string;
  host: string;
  hostRole: string;
  memberCount: number;
  maxMembers: number;
  listenerCount: number;
  isLive: boolean;
  emojiColor: string;
  accentColor: string;
  description: string;
  members: { avatar: string; initials: string; color: string }[];
  tags: string[];
  isPrivate?: boolean;
  scheduledTime?: string;
  scheduledDay?: string;
  progressColor?: string;
  requiresApproval?: boolean;
  isFull?: boolean;
  hasJoined?: boolean;
  allowAnon?: boolean;
  rules?: { label: string; value: string }[];
};

type FilterTab = "Tümü" | "Canlı" | "Yaklaşan" | "Favoriler" | "Katıldıklarım";
type JoinChoice = "listener" | "speaker" | "anon" | null;
type ApprovalState = "pending" | "approved" | "rejected" | null;
type BottomSheet =
  | "none"
  | "detail"
  | "reminder"
  | "join"
  | "question"
  | "polls"
  | "donate"
  | "chat"
  | "modControls";
type Screen = "list" | "voice";

/* ══════════════════════════════════════════════════════════════
   MOCK DATA
══════════════════════════════════════════════════════════════ */
const rooms: GroupRoom[] = [
  {
    id: "r1",
    name: "İş Hayatında Tükenmişlik",
    subtitle: "İş stresini paylaş, tükenmişliğin üstesinden gel.",
    host: "Dan. Mert Demir",
    hostRole: "Psikolojik Danışman",
    memberCount: 4,
    maxMembers: 15,
    listenerCount: 0,
    isLive: true,
    emojiColor: "hsl(17,68%,52%)",
    accentColor: "hsl(17,68%,52%)",
    description:
      "İş hayatındaki tükenmişlik, yorgunluk ve motivasyon kaybını birlikte konuşuyoruz. Güvenli, yargısız bir alan.",
    members: [
      { avatar: "", initials: "MD", color: "hsl(350,65%,62%)" },
      { avatar: "", initials: "AL", color: "hsl(200,55%,62%)" },
      {
        avatar: "https://i.pravatar.cc/80?img=12",
        initials: "T",
        color: "hsl(220,12%,82%)",
      },
      { avatar: "", initials: "İR", color: "hsl(145,50%,52%)" },
    ],
    tags: ["#Kariyer", "#Burnout"],
    isPrivate: false,
    requiresApproval: true,
    allowAnon: true,
    progressColor: "hsl(17,68%,52%)",
    rules: [
      { label: "Anonim Katılım", value: "Açık" },
      { label: "Serbest Mikrofon", value: "Onaylı" },
      { label: "Soru Sor", value: "Açık" },
      { label: "Anket", value: "Açık" },
      { label: "Bağış", value: "Açık" },
    ],
  },
  {
    id: "r2",
    name: "Yas ve Kayıp Süreci",
    subtitle: "Kaybın ardından gelen duyguları güvenli alanda paylaş.",
    host: "Uzm. Psk. Deniz Kara",
    hostRole: "Uzman Psikolog",
    memberCount: 0,
    maxMembers: 20,
    listenerCount: 0,
    isLive: false,
    emojiColor: "hsl(195,65%,42%)",
    accentColor: "hsl(195,65%,42%)",
    description:
      "Kaybın farklı boyutlarını birlikte işleyelim. Güvenli bir alan, açık kalpler.",
    members: [{ avatar: "", initials: "DK", color: "hsl(195,65%,52%)" }],
    tags: ["#Yas", "#Kayıp", "#Destek"],
    scheduledTime: "Yarın 20:00",
    scheduledDay: "Yarın",
    progressColor: "hsl(195,65%,42%)",
    allowAnon: true,
    rules: [
      { label: "Anonim Katılım", value: "Açık" },
      { label: "Serbest Mikrofon", value: "Kapalı" },
      { label: "Soru Sor", value: "Açık" },
      { label: "Anket", value: "Kapalı" },
      { label: "Bağış", value: "Açık" },
    ],
  },
  {
    id: "r3",
    name: "Özgüven Atölyesi",
    subtitle: "Kendine güveni küçük pratiklerle güçlendir.",
    host: "Uzm. Psk. Elif Tan",
    hostRole: "Uzman Psikolog",
    memberCount: 0,
    maxMembers: 30,
    listenerCount: 0,
    isLive: false,
    emojiColor: "hsl(145,50%,42%)",
    accentColor: "hsl(145,50%,42%)",
    description:
      "Özgüvenini artırmak için pratik teknikler ve grup çalışmaları.",
    members: [{ avatar: "", initials: "ET", color: "hsl(145,50%,52%)" }],
    tags: ["#Özgüven", "#Atölye"],
    scheduledTime: "Cuma 21:00",
    scheduledDay: "Cuma",
    progressColor: "hsl(145,50%,42%)",
  },
  {
    id: "r4",
    name: "Sessiz Destek",
    subtitle: "Sadece dinlemek isteyenler için sakin oda.",
    host: "Uzm. Psk. Canan Yılmaz",
    hostRole: "Klinik Psikolog",
    memberCount: 12,
    maxMembers: 15,
    listenerCount: 8,
    isLive: true,
    emojiColor: "hsl(250,50%,55%)",
    accentColor: "hsl(250,50%,55%)",
    description:
      "Güvenli, sakin bir alan. Mikrofon zorunluluğu yok, sadece dinleyebilirsin.",
    members: [
      {
        avatar: "https://i.pravatar.cc/80?img=44",
        initials: "C",
        color: "hsl(250,50%,65%)",
      },
      { avatar: "", initials: "AK", color: "hsl(350,55%,62%)" },
      { avatar: "", initials: "BT", color: "hsl(36,70%,54%)" },
    ],
    tags: ["#Dinleyici", "#Anonim"],
    allowAnon: true,
    progressColor: "hsl(250,50%,55%)",
    rules: [
      { label: "Anonim Katılım", value: "Açık" },
      { label: "Serbest Mikrofon", value: "Kapalı" },
      { label: "Soru Sor", value: "Kapalı" },
      { label: "Anket", value: "Açık" },
      { label: "Bağış", value: "Açık" },
    ],
  },
];

const mockMembers: RoomMember[] = [
  {
    id: "m0",
    name: "Mert D.",
    avatar: "https://i.pravatar.cc/80?img=52",
    isSpeaking: true,
    isMuted: false,
    isAdmin: true,
    handRaised: false,
    isAnon: false,
    isListener: false,
  },
  {
    id: "m1",
    name: "Ali K.",
    avatar: "https://i.pravatar.cc/80?img=5",
    isSpeaking: false,
    isMuted: false,
    isAdmin: false,
    handRaised: false,
    isAnon: false,
    isListener: false,
  },
  {
    id: "m2",
    name: "Anonim",
    avatar: "",
    isSpeaking: false,
    isMuted: true,
    isAdmin: false,
    handRaised: false,
    isAnon: true,
    isListener: false,
  },
  {
    id: "m3",
    name: "Tarık S.",
    avatar: "https://i.pravatar.cc/80?img=12",
    isSpeaking: false,
    isMuted: true,
    isAdmin: false,
    handRaised: true,
    isAnon: false,
    isListener: false,
  },
  {
    id: "m4",
    name: "İrem A.",
    avatar: "https://i.pravatar.cc/80?img=23",
    isSpeaking: false,
    isMuted: false,
    isAdmin: false,
    handRaised: false,
    isAnon: false,
    isListener: false,
  },
  {
    id: "m5",
    name: "Hakan T.",
    avatar: "https://i.pravatar.cc/80?img=33",
    isSpeaking: false,
    isMuted: true,
    isAdmin: false,
    handRaised: false,
    isAnon: false,
    isListener: true,
  },
  {
    id: "m6",
    name: "Sen",
    avatar: "https://i.pravatar.cc/80?img=9",
    isSpeaking: false,
    isMuted: false,
    isAdmin: false,
    handRaised: false,
    isAnon: false,
    isListener: false,
  },
];

const mockPolls: Poll[] = [
  {
    id: "p1",
    question: "Bugün kendini nasıl hissediyorsun?",
    options: [
      { id: "o1", text: "Sakin", votes: 41 },
      { id: "o2", text: "Gergin", votes: 31 },
      { id: "o3", text: "Yorgun", votes: 36 },
      { id: "o4", text: "Umutlu", votes: 20 },
    ],
    total: 128,
    voted: null,
  },
];

const initialChat = [
  { id: "sys1", type: "system", text: "Sohbet başladı · 10:39" },
  {
    id: "sys2",
    type: "system-mod",
    text: "Moderatör konuşma izni verdi. Artık mikrofonunu açabilirsin.",
  },
  {
    id: "c1",
    type: "mod",
    name: "Mert D.",
    text: "Herkese hoş geldiniz! Bu odada kendinizi güvende hissedebilirsiniz.",
    time: "10:40",
    avatar: "https://i.pravatar.cc/80?img=52",
  },
  {
    id: "c2",
    type: "other",
    name: "Ali K.",
    text: "Teşekkürler, uzun zamandır bunu bekliyordum 🙌",
    time: "10:41",
    avatar: "https://i.pravatar.cc/80?img=5",
  },
  {
    id: "c3",
    type: "me",
    name: "Sen",
    text: "Ben de! İş stresi hakkında konuşmak istiyorum.",
    time: "10:42",
    avatar: "https://i.pravatar.cc/80?img=9",
  },
];

const prevQuestions = [
  {
    id: "q1",
    user: "DENİZ SORDU",
    text: "İşe yeni başladım, iş arkadaşlarımla öğle yemeğine çıkmak beni çok geriyor. Ne yapmalıyım?",
    isAnswering: false,
  },
  {
    id: "q2",
    user: "ANONİM SORDU",
    text: "Panik atak belirtileri başladığında ilk ne yapılmalı?",
    isAnswering: true,
  },
];

/* ══════════════════════════════════════════════════════════════
   SHARED PRIMITIVES
══════════════════════════════════════════════════════════════ */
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
            d="M1.17 3.17A9.41 9.41 0 018 0c2.59 0 4.94 1.05 6.64 2.75l.96-.97A10.91 10.91 0 008-1.5"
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

function AvatarBubble({
  avatar,
  initials,
  color,
  size = 32,
}: {
  avatar?: string;
  initials: string;
  color: string;
  size?: number;
}) {
  if (avatar)
    return (
      <img
        src={avatar}
        alt={initials}
        className="rounded-full object-cover border-2 border-white"
        style={{ width: size, height: size, flexShrink: 0 }}
      />
    );
  return (
    <div
      className="rounded-full border-2 border-white flex items-center justify-center"
      style={{ width: size, height: size, background: color, flexShrink: 0 }}
    >
      <span className="text-white font-bold" style={{ fontSize: size * 0.35 }}>
        {initials}
      </span>
    </div>
  );
}

function SheetHandle() {
  return (
    <div className="flex justify-center mb-2 pt-3">
      <div className="h-1 w-10 rounded-full bg-neutral-200" />
    </div>
  );
}

function OfflineBanner({ visible }: { visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="overflow-hidden"
        >
          <div
            className="flex items-center justify-center gap-2 px-4 py-2"
            style={{ background: "hsl(0,70%,48%)" }}
          >
            <WifiSlash size={14} weight="fill" className="text-white" />
            <span className="text-[12px] font-semibold text-white">
              İnternet bağlantısı yok
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ══════════════════════════════════════════════════════════════
   ROOM LIST SCREEN
══════════════════════════════════════════════════════════════ */
function RoomListScreen({
  onPreview,
  onClose,
  offline,
}: {
  onPreview: (r: GroupRoom) => void;
  onClose: () => void;
  offline: boolean;
}) {
  const [filter, setFilter] = useState<FilterTab>("Tümü");
  const [search, setSearch] = useState("");
  const [reminders, setReminders] = useState<Set<string>>(new Set());

  const filters: FilterTab[] = [
    "Tümü",
    "Canlı",
    "Yaklaşan",
    "Favoriler",
    "Katıldıklarım",
  ];
  const liveRooms = rooms.filter((r) => r.isLive);

  const filtered = rooms.filter((r) => {
    const matchSearch =
      !search ||
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.subtitle.toLowerCase().includes(search.toLowerCase());
    const matchFilter =
      filter === "Tümü"
        ? true
        : filter === "Canlı"
          ? r.isLive
          : filter === "Yaklaşan"
            ? !r.isLive
            : false;
    return matchSearch && matchFilter;
  });

  return (
    <div
      className="flex flex-col h-full"
      style={{ background: "hsl(36,20%,97%)" }}
    >
      <div style={{ background: "white" }}>
        <StatusBar />
        <OfflineBanner visible={offline} />

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-3 pb-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full"
              style={{
                background: "hsl(220,12%,96%)",
                border: "1px solid hsl(220,12%,91%)",
              }}
            >
              <ArrowLeft size={20} style={{ color: "hsl(220,12%,25%)" }} />
            </button>
            <div>
              <h1
                className="text-[20px] font-bold text-neutral-900"
                style={{ letterSpacing: "-0.02em" }}
              >
                Grup Sohbetleri
              </h1>
              <p
                className="text-[12px] font-medium"
                style={{ color: "hsl(17,68%,52%)" }}
              >
                {liveRooms.length} oda canlı yayında
              </p>
            </div>
          </div>
          <div
            className="flex items-center gap-1 rounded-full px-2.5 py-1.5"
            style={{
              background: "hsl(220,12%,96%)",
              border: "1px solid hsl(220,12%,91%)",
            }}
          >
            <button
              type="button"
              className="h-8 w-8 flex items-center justify-center rounded-full"
            >
              <MagnifyingGlass
                size={18}
                style={{ color: "hsl(220,10%,42%)" }}
              />
            </button>
            <div className="relative">
              <button
                type="button"
                className="h-8 w-8 flex items-center justify-center rounded-full"
              >
                <Bell size={18} style={{ color: "hsl(220,10%,42%)" }} />
              </button>
              <span
                className="absolute top-1 right-1 h-2 w-2 rounded-full"
                style={{ background: "hsl(17,68%,52%)" }}
              />
            </div>
            <button
              type="button"
              className="h-8 w-8 flex items-center justify-center rounded-full"
            >
              <PaperPlaneTilt size={18} style={{ color: "hsl(220,10%,42%)" }} />
            </button>
          </div>
        </div>

        {/* Filter tabs */}
        <div
          className="flex items-center gap-2 px-5 pb-3 overflow-x-auto"
          style={{ scrollbarWidth: "none" }}
        >
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className="flex-shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition"
              style={
                filter === f
                  ? {
                      background: "hsl(17,68%,52%)",
                      color: "white",
                      boxShadow: "0 2px 8px rgba(205,94,60,0.30)",
                    }
                  : {
                      background: "hsl(220,12%,94%)",
                      color: "hsl(220,10%,46%)",
                      border: "1px solid hsl(220,12%,90%)",
                    }
              }
            >
              {f}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="px-4 pb-3">
          <div
            className="flex items-center gap-2 rounded-2xl px-4 py-2.5"
            style={{
              background: "hsl(220,12%,96%)",
              border: "1px solid hsl(220,12%,91%)",
            }}
          >
            <MagnifyingGlass size={15} style={{ color: "hsl(220,8%,60%)" }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Oda ara..."
              className="flex-1 bg-transparent text-[13px] text-neutral-800 outline-none placeholder-neutral-400"
            />
            {search && (
              <button type="button" onClick={() => setSearch("")}>
                <X size={14} style={{ color: "hsl(220,8%,60%)" }} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div
        className="flex-1 overflow-y-auto px-4 pt-2 pb-8"
        style={{ scrollbarWidth: "none" }}
      >
        {filtered.length === 0 ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center py-20 text-center px-6">
            <div className="text-5xl mb-4">🏡</div>
            <h3 className="text-[16px] font-bold text-neutral-800 mb-1.5">
              Henüz oda yok
            </h3>
            <p className="text-[13px] text-neutral-400 leading-relaxed mb-6">
              İlgi alanlarına uygun odalar açıldığında burada görünecek.
            </p>
            <button
              type="button"
              className="rounded-2xl px-6 py-3 text-[14px] font-bold text-white"
              style={{
                background: "hsl(17,68%,52%)",
                boxShadow: "0 4px 14px rgba(205,94,60,0.32)",
              }}
            >
              Oda Öner
            </button>
          </div>
        ) : (
          <>
            {/* Live rooms */}
            {filtered.filter((r) => r.isLive).length > 0 && (
              <div className="mb-5">
                <div className="flex items-center gap-2 mb-3">
                  <span
                    className="h-1.5 w-1.5 rounded-full animate-pulse"
                    style={{ background: "hsl(145,55%,45%)" }}
                  />
                  <span
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: "hsl(145,55%,40%)" }}
                  >
                    Şu An Canlı
                  </span>
                </div>
                <div className="flex flex-col gap-3">
                  {filtered
                    .filter((r) => r.isLive)
                    .map((room) => (
                      <LiveRoomCard
                        key={room.id}
                        room={room}
                        hasReminder={reminders.has(room.id)}
                        onPress={() => onPreview(room)}
                      />
                    ))}
                </div>
              </div>
            )}

            {/* Upcoming rooms */}
            {filtered.filter((r) => !r.isLive).length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <CalendarBlank
                    size={13}
                    style={{ color: "hsl(38,80%,48%)" }}
                  />
                  <span
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: "hsl(38,70%,42%)" }}
                  >
                    Yaklaşan Odalar
                  </span>
                </div>
                <div className="flex flex-col gap-3">
                  {filtered
                    .filter((r) => !r.isLive)
                    .map((room) => (
                      <UpcomingRoomCard
                        key={room.id}
                        room={room}
                        hasReminder={reminders.has(room.id)}
                        onPress={() => onPreview(room)}
                        onReminder={() =>
                          setReminders((s) => {
                            const n = new Set(s);
                            n.has(room.id) ? n.delete(room.id) : n.add(room.id);
                            return n;
                          })
                        }
                      />
                    ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ── Live room card ── */
function LiveRoomCard({
  room,
  onPress,
  hasReminder,
}: {
  room: GroupRoom;
  onPress: () => void;
  hasReminder: boolean;
}) {
  const pct = Math.round((room.memberCount / room.maxMembers) * 100);
  return (
    <motion.div
      whileTap={{ scale: 0.985 }}
      className="overflow-hidden rounded-3xl"
      style={{
        background: "white",
        border: "1px solid hsl(220,12%,92%)",
        boxShadow: "0 2px 16px rgba(0,0,0,0.07), 0 1px 3px rgba(0,0,0,0.04)",
      }}
    >
      {/* color band */}
      <div
        className="h-1.5 w-full"
        style={{
          background: `linear-gradient(90deg, ${room.accentColor} 0%, ${room.accentColor}88 100%)`,
        }}
      />
      <div className="px-4 pt-3.5 pb-4">
        {/* top row */}
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <div
                className="flex items-center gap-1.5 rounded-full px-2.5 py-0.5"
                style={{
                  background: "hsl(145,55%,94%)",
                  border: "1px solid hsl(145,55%,82%)",
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full animate-pulse"
                  style={{ background: "hsl(145,55%,42%)" }}
                />
                <span
                  className="text-[10px] font-bold"
                  style={{ color: "hsl(145,55%,38%)" }}
                >
                  CANLI
                </span>
              </div>
              {room.requiresApproval && (
                <div
                  className="flex items-center gap-1 rounded-full px-2 py-0.5"
                  style={{
                    background: "hsl(36,80%,94%)",
                    border: "1px solid hsl(36,70%,82%)",
                  }}
                >
                  <Lock
                    size={9}
                    weight="fill"
                    style={{ color: "hsl(36,70%,42%)" }}
                  />
                  <span
                    className="text-[10px] font-bold"
                    style={{ color: "hsl(36,70%,42%)" }}
                  >
                    Onay Gerekli
                  </span>
                </div>
              )}
            </div>
            <h3
              className="text-[16px] font-bold text-neutral-900 leading-snug"
              style={{ letterSpacing: "-0.01em" }}
            >
              {room.name}
            </h3>
            <p className="text-[12px] text-neutral-500 mt-0.5 leading-snug">
              {room.subtitle}
            </p>
          </div>
          {/* waveform */}
          <div className="flex items-end gap-[2px] h-6 pt-1 flex-shrink-0">
            {[55, 90, 40, 75, 50, 85, 35].map((h, i) => (
              <motion.div
                key={i}
                className="w-[2.5px] rounded-full"
                style={{ height: `${h}%`, background: room.accentColor }}
                animate={{ scaleY: [1, 0.3, 1] }}
                transition={{
                  duration: 0.6 + i * 0.09,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
            ))}
          </div>
        </div>

        {/* host row */}
        <div className="flex items-center gap-2 mb-3">
          <div
            className="h-6 w-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold"
            style={{ background: room.accentColor }}
          >
            {room.host
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)}
          </div>
          <span
            className="text-[12px] font-semibold"
            style={{ color: room.accentColor }}
          >
            {room.host}
          </span>
          <span className="text-[11px] text-neutral-400">
            · {room.hostRole}
          </span>
        </div>

        {/* tags */}
        <div className="flex flex-wrap gap-1.5 mb-3.5">
          {room.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                background: `${room.accentColor}12`,
                color: room.accentColor,
                border: `1px solid ${room.accentColor}25`,
              }}
            >
              {tag}
            </span>
          ))}
        </div>

        {/* stats row */}
        <div className="flex items-center gap-3 mb-3">
          <div className="flex -space-x-2">
            {room.members.slice(0, 3).map((m, i) => (
              <AvatarBubble
                key={i}
                avatar={m.avatar || undefined}
                initials={m.initials}
                color={m.color}
                size={26}
              />
            ))}
          </div>
          <span
            className="text-[12px] font-semibold"
            style={{ color: room.accentColor }}
          >
            {room.memberCount}/{room.maxMembers}
          </span>
          {room.listenerCount > 0 && (
            <span className="text-[12px] text-neutral-400">
              {room.listenerCount} dinleyici
            </span>
          )}
          <div
            className="flex-1 rounded-full overflow-hidden h-1"
            style={{ background: "hsl(220,12%,92%)" }}
          >
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              className="h-full rounded-full"
              style={{ background: room.accentColor }}
            />
          </div>
        </div>

        {/* CTA */}
        <motion.button
          type="button"
          onClick={onPress}
          whileTap={{ scale: 0.97 }}
          className="w-full rounded-2xl py-3 text-[14px] font-bold text-white"
          style={{
            background: `linear-gradient(135deg, ${room.accentColor} 0%, hsl(17,68%,42%) 100%)`,
            boxShadow: `0 4px 14px ${room.accentColor}44, inset 0 1px 0 rgba(255,255,255,0.15)`,
          }}
        >
          {room.allowAnon ? "Dinleyici Olarak Katıl" : "Odaya Katıl"}
        </motion.button>
        <button
          type="button"
          onClick={onPress}
          className="w-full text-center mt-2 text-[12px] font-medium"
          style={{ color: "hsl(220,10%,54%)" }}
        >
          Detaylar
        </button>
      </div>
    </motion.div>
  );
}

/* ── Upcoming room card ── */
function UpcomingRoomCard({
  room,
  onPress,
  hasReminder,
  onReminder,
}: {
  room: GroupRoom;
  onPress: () => void;
  hasReminder: boolean;
  onReminder: () => void;
}) {
  return (
    <motion.div
      whileTap={{ scale: 0.985 }}
      className="overflow-hidden rounded-2xl"
      style={{
        background: "white",
        border: "1px solid hsl(220,12%,92%)",
        boxShadow: "0 2px 10px rgba(0,0,0,0.05)",
      }}
    >
      <div className="flex items-stretch gap-0">
        <div
          className="w-1 rounded-l-2xl flex-shrink-0"
          style={{
            background: `linear-gradient(180deg, ${room.accentColor} 0%, ${room.accentColor}44 100%)`,
          }}
        />
        <div className="flex-1 px-4 py-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1">
              <h3
                className="text-[15px] font-bold text-neutral-900 leading-snug"
                style={{ letterSpacing: "-0.01em" }}
              >
                {room.name}
              </h3>
              <p className="text-[12px] text-neutral-500 mt-0.5">{room.host}</p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {room.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{
                      background: `${room.accentColor}10`,
                      color: room.accentColor,
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-end gap-2 flex-shrink-0">
              <span
                className="rounded-full px-2.5 py-1 text-[11px] font-bold"
                style={{
                  background: "hsl(38,80%,94%)",
                  color: "hsl(38,70%,38%)",
                  border: "1px solid hsl(38,70%,82%)",
                }}
              >
                {room.scheduledTime}
              </span>
              <motion.button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onReminder();
                }}
                whileTap={{ scale: 0.9 }}
                className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition"
                style={
                  hasReminder
                    ? {
                        background: "hsl(145,55%,94%)",
                        color: "hsl(145,55%,38%)",
                        border: "1px solid hsl(145,55%,80%)",
                      }
                    : {
                        background: "hsl(220,12%,94%)",
                        color: "hsl(220,10%,46%)",
                        border: "1px solid hsl(220,12%,88%)",
                      }
                }
              >
                {hasReminder ? (
                  <Check size={10} weight="bold" />
                ) : (
                  <Bell size={10} weight="fill" />
                )}
                {hasReminder ? "Hatırlatılıyor" : "Hatırlat"}
              </motion.button>
            </div>
          </div>
          <button
            type="button"
            onClick={onPress}
            className="mt-3 text-[12px] font-semibold"
            style={{ color: room.accentColor }}
          >
            Detaylar →
          </button>
        </div>
      </div>
    </motion.div>
  );
}

/* ══════════════════════════════════════════════════════════════
   ROOM DETAIL BOTTOM SHEET
══════════════════════════════════════════════════════════════ */
function RoomDetailSheet({
  room,
  onClose,
  onEnter,
  onReminder,
}: {
  room: GroupRoom;
  onClose: () => void;
  onEnter: () => void;
  onReminder: () => void;
}) {
  const pct = Math.round((room.memberCount / room.maxMembers) * 100);
  const [saved, setSaved] = useState(false);

  return (
    <div className="flex flex-col h-full bg-white rounded-t-[32px] overflow-hidden">
      <SheetHandle />
      <div className="flex items-center justify-between px-5 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {room.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                background: `${room.accentColor}12`,
                color: room.accentColor,
                border: `1px solid ${room.accentColor}22`,
              }}
            >
              {tag}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-8 flex items-center justify-center rounded-full"
          style={{ background: "hsl(220,12%,94%)" }}
        >
          <X size={16} style={{ color: "hsl(220,10%,42%)" }} />
        </button>
      </div>

      <div
        className="flex-1 overflow-y-auto px-5 pb-6"
        style={{ scrollbarWidth: "none" }}
      >
        <h2
          className="text-[22px] font-bold text-neutral-900 mb-1.5"
          style={{ letterSpacing: "-0.02em" }}
        >
          {room.name}
        </h2>
        <p className="text-[14px] text-neutral-500 leading-relaxed mb-5">
          {room.subtitle}
        </p>

        {/* Moderator card */}
        <div
          className="rounded-2xl p-4 mb-4"
          style={{
            background:
              "linear-gradient(135deg, hsl(36,30%,97%) 0%, hsl(17,20%,96%) 100%)",
            border: "1px solid hsl(36,20%,90%)",
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="h-12 w-12 rounded-2xl flex items-center justify-center text-white text-[16px] font-bold flex-shrink-0"
              style={{
                background: `linear-gradient(135deg, ${room.accentColor} 0%, hsl(17,68%,42%) 100%)`,
              }}
            >
              {room.host
                .split(" ")
                .map((w) => w[0])
                .join("")
                .slice(0, 2)}
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: "hsl(220,10%,60%)" }}
                >
                  MODERATÖR
                </span>
                <span
                  className="rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white"
                  style={{ background: "hsl(145,55%,45%)" }}
                >
                  Aktif
                </span>
              </div>
              <p className="text-[14px] font-bold text-neutral-900">
                {room.host}
              </p>
              <p className="text-[12px] text-neutral-500">{room.hostRole}</p>
            </div>
            <motion.button
              type="button"
              onClick={() => setSaved((v) => !v)}
              whileTap={{ scale: 0.85 }}
              className="h-9 w-9 flex items-center justify-center rounded-full"
              style={{
                background: saved ? "hsl(17,68%,96%)" : "hsl(220,12%,94%)",
              }}
            >
              <Heart
                size={16}
                weight={saved ? "fill" : "regular"}
                style={{
                  color: saved ? "hsl(17,68%,52%)" : "hsl(220,10%,52%)",
                }}
              />
            </motion.button>
          </div>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          {[
            { value: `${room.memberCount}`, label: "Katılımcı" },
            { value: `${room.maxMembers}`, label: "Kapasite" },
            { value: `${room.listenerCount}`, label: "Dinleyici" },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-2xl p-3 text-center"
              style={{
                background: "hsl(220,12%,97%)",
                border: "1px solid hsl(220,12%,91%)",
              }}
            >
              <p className="text-[18px] font-bold text-neutral-900">
                {s.value}
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Doluluk bar */}
        {room.isLive && (
          <div className="mb-4">
            <div className="flex justify-between mb-1.5">
              <span className="text-[12px] font-medium text-neutral-500">
                Doluluk
              </span>
              <span className="text-[12px] font-bold text-neutral-700">
                {pct}%
              </span>
            </div>
            <div
              className="h-2 rounded-full overflow-hidden"
              style={{ background: "hsl(220,12%,92%)" }}
            >
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.8 }}
                className="h-full rounded-full"
                style={{ background: room.accentColor }}
              />
            </div>
          </div>
        )}

        {/* Rules */}
        {room.rules && (
          <div className="mb-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-2.5">
              ODA KURALLARI
            </p>
            <div
              className="rounded-2xl overflow-hidden"
              style={{ border: "1px solid hsl(220,12%,91%)" }}
            >
              {room.rules.map((rule, i) => (
                <div
                  key={rule.label}
                  className={`flex items-center justify-between px-4 py-3 ${i < room.rules!.length - 1 ? "border-b border-neutral-100" : ""}`}
                  style={{ background: "white" }}
                >
                  <span className="text-[13px] text-neutral-700">
                    {rule.label}
                  </span>
                  <span
                    className="text-[12px] font-semibold"
                    style={{
                      color:
                        rule.value === "Açık" || rule.value === "Onaylı"
                          ? "hsl(145,55%,42%)"
                          : "hsl(220,10%,58%)",
                    }}
                  >
                    {rule.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="text-[13px] text-neutral-500 leading-relaxed mb-5">
          {room.description}
        </p>
      </div>

      {/* Footer CTA */}
      <div className="px-5 pb-8 pt-3 border-t border-neutral-100 bg-white">
        {room.isLive ? (
          <>
            <motion.button
              type="button"
              onClick={onEnter}
              whileTap={{ scale: 0.97 }}
              className="w-full rounded-2xl py-4 text-[15px] font-bold text-white mb-2"
              style={{
                background: `linear-gradient(135deg, ${room.accentColor} 0%, hsl(17,68%,42%) 100%)`,
                boxShadow: `0 4px 18px ${room.accentColor}44, inset 0 1px 0 rgba(255,255,255,0.15)`,
              }}
            >
              {room.requiresApproval ? "Katılım İsteği Gönder" : "Odaya Katıl"}
            </motion.button>
            {room.requiresApproval && (
              <p className="text-center text-[12px] text-neutral-400">
                Katılmadan önce moderatör onayı gerekebilir.
              </p>
            )}
          </>
        ) : (
          <>
            <motion.button
              type="button"
              onClick={onReminder}
              whileTap={{ scale: 0.97 }}
              className="w-full rounded-2xl py-4 text-[15px] font-bold text-white mb-2"
              style={{
                background:
                  "linear-gradient(135deg, hsl(38,80%,50%) 0%, hsl(36,70%,44%) 100%)",
                boxShadow:
                  "0 4px 14px rgba(200,150,50,0.32), inset 0 1px 0 rgba(255,255,255,0.15)",
              }}
            >
              Hatırlatıcı Kur
            </motion.button>
            <button
              type="button"
              className="w-full rounded-2xl py-3 text-[14px] font-semibold"
              style={{
                background: "hsl(220,12%,96%)",
                color: "hsl(220,10%,40%)",
                border: "1px solid hsl(220,12%,90%)",
              }}
            >
              Takvime Ekle
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   REMINDER MODAL
══════════════════════════════════════════════════════════════ */
type ReminderTime = "15 dk önce" | "30 dk önce" | "1 saat önce";
function ReminderModal({
  room,
  onClose,
  onConfirm,
}: {
  room: GroupRoom;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [selected, setSelected] = useState<ReminderTime>("30 dk önce");
  const [confirmed, setConfirmed] = useState(false);
  const opts: ReminderTime[] = ["15 dk önce", "30 dk önce", "1 saat önce"];

  function confirm() {
    setConfirmed(true);
    setTimeout(() => {
      onConfirm();
      onClose();
    }, 1800);
  }

  return (
    <div
      className="rounded-[32px] overflow-hidden bg-white mx-4"
      style={{ boxShadow: "0 24px 60px rgba(0,0,0,0.24)" }}
    >
      {/* Top icon */}
      <div className="flex flex-col items-center pt-7 pb-5 px-6">
        <div
          className="h-14 w-14 rounded-full flex items-center justify-center mb-4"
          style={{
            background:
              "linear-gradient(135deg, hsl(17,68%,52%) 0%, hsl(36,78%,58%) 100%)",
            boxShadow: "0 6px 20px rgba(205,94,60,0.35)",
          }}
        >
          <Bell size={24} weight="fill" className="text-white" />
        </div>

        {!confirmed ? (
          <>
            <h3
              className="text-[20px] font-bold text-neutral-900 mb-1.5 text-center"
              style={{ letterSpacing: "-0.02em" }}
            >
              Hatırlatıcı Kur
            </h3>
            <p className="text-[13px] text-neutral-500 text-center leading-relaxed mb-5">
              <span className="font-semibold text-neutral-700">
                {room.name}
              </span>{" "}
              odası başlamadan önce seni bilgilendirelim mi?
            </p>

            <div
              className="flex items-center gap-2 rounded-2xl px-3.5 py-2.5 mb-5 w-full"
              style={{
                background: "hsl(38,80%,97%)",
                border: "1px solid hsl(38,70%,86%)",
              }}
            >
              <CalendarBlank size={16} style={{ color: "hsl(38,70%,42%)" }} />
              <span
                className="text-[13px] font-semibold"
                style={{ color: "hsl(38,60%,38%)" }}
              >
                {room.scheduledTime}
              </span>
            </div>

            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-2.5 self-start">
              Ne zaman hatırlatalım?
            </p>
            <div className="flex gap-2 mb-6 w-full justify-center">
              {opts.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setSelected(o)}
                  className="flex-1 rounded-xl py-2.5 text-[12px] font-semibold transition"
                  style={
                    selected === o
                      ? {
                          background: "hsl(17,68%,52%)",
                          color: "white",
                          boxShadow: "0 2px 10px rgba(205,94,60,0.28)",
                        }
                      : {
                          background: "hsl(220,12%,95%)",
                          color: "hsl(220,10%,50%)",
                          border: "1px solid hsl(220,12%,89%)",
                        }
                  }
                >
                  {o}
                </button>
              ))}
            </div>

            <motion.button
              type="button"
              onClick={confirm}
              whileTap={{ scale: 0.97 }}
              className="w-full rounded-2xl py-3.5 text-[15px] font-bold text-white mb-3"
              style={{
                background:
                  "linear-gradient(135deg, hsl(17,68%,52%) 0%, hsl(17,68%,44%) 100%)",
                boxShadow: "0 4px 14px rgba(205,94,60,0.32)",
              }}
            >
              Hatırlat
            </motion.button>
            <button
              type="button"
              onClick={onClose}
              className="text-[13px] font-medium"
              style={{ color: "hsl(220,10%,56%)" }}
            >
              Vazgeç
            </button>
          </>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center pb-2"
          >
            <CheckCircle
              size={32}
              weight="fill"
              style={{ color: "hsl(145,55%,45%)" }}
            />
            <h3 className="text-[18px] font-bold text-neutral-900 mt-3 mb-1">
              Hatırlatıcı kuruldu
            </h3>
            <p className="text-[13px] text-neutral-500 text-center">
              {room.scheduledDay} sana bildirim göndereceğiz.
            </p>
          </motion.div>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   JOIN APPROVAL FLOW
══════════════════════════════════════════════════════════════ */
function JoinApprovalSheet({
  room,
  onClose,
  onEnterAsListener,
  onEnterFull,
}: {
  room: GroupRoom;
  onClose: () => void;
  onEnterAsListener: () => void;
  onEnterFull: () => void;
}) {
  const [choice, setChoice] = useState<JoinChoice>(null);
  const [approval, setApproval] = useState<ApprovalState>(null);

  function proceed() {
    if (!choice) return;
    if (choice === "listener" || choice === "anon") {
      onEnterFull();
      return;
    }
    // speaker request
    setApproval("pending");
    setTimeout(() => setApproval("approved"), 3000);
  }

  if (approval === "pending") {
    return (
      <div className="bg-white rounded-t-[32px] px-6 pb-10 pt-3 flex flex-col items-center">
        <SheetHandle />
        <div
          className="h-16 w-16 rounded-full flex items-center justify-center my-6"
          style={{
            background: "hsl(220,12%,96%)",
            border: "2px solid hsl(220,12%,88%)",
          }}
        >
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
          >
            <Spinner size={28} style={{ color: "hsl(17,68%,52%)" }} />
          </motion.div>
        </div>
        <h3 className="text-[18px] font-bold text-neutral-900 mb-1.5">
          Moderatör onayı bekleniyor…
        </h3>
        <p className="text-[13px] text-neutral-500 text-center mb-8">
          Onaylandığında mikrofonunu açabileceksin.
        </p>
        <button
          type="button"
          onClick={onEnterFull}
          className="w-full rounded-2xl py-3.5 text-[14px] font-bold text-white mb-3"
          style={{
            background:
              "linear-gradient(135deg, hsl(17,68%,52%) 0%, hsl(17,68%,44%) 100%)",
            boxShadow: "0 4px 14px rgba(205,94,60,0.30)",
          }}
        >
          Dinleyici Olarak Bekle
        </button>
        <button
          type="button"
          onClick={onClose}
          className="text-[13px] font-medium"
          style={{ color: "hsl(220,10%,56%)" }}
        >
          İptal Et
        </button>
      </div>
    );
  }

  if (approval === "approved") {
    return (
      <div className="bg-white rounded-t-[32px] px-6 pb-10 pt-3 flex flex-col items-center">
        <SheetHandle />
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="h-16 w-16 rounded-full flex items-center justify-center my-6"
          style={{
            background: "hsl(145,55%,94%)",
            border: "2px solid hsl(145,55%,72%)",
          }}
        >
          <CheckCircle
            size={32}
            weight="fill"
            style={{ color: "hsl(145,55%,42%)" }}
          />
        </motion.div>
        <h3 className="text-[18px] font-bold text-neutral-900 mb-1.5">
          Moderatör konuşma izni verdi.
        </h3>
        <p className="text-[13px] text-neutral-500 text-center mb-8">
          Artık mikrofonunu açabilirsin.
        </p>
        <button
          type="button"
          onClick={onEnterFull}
          className="w-full rounded-2xl py-3.5 text-[14px] font-bold text-white"
          style={{
            background:
              "linear-gradient(135deg, hsl(17,68%,52%) 0%, hsl(17,68%,44%) 100%)",
            boxShadow: "0 4px 14px rgba(205,94,60,0.30)",
          }}
        >
          Odaya Gir
        </button>
      </div>
    );
  }

  if (approval === "rejected") {
    return (
      <div className="bg-white rounded-t-[32px] px-6 pb-10 pt-3 flex flex-col items-center">
        <SheetHandle />
        <div
          className="h-16 w-16 rounded-full flex items-center justify-center my-6"
          style={{
            background: "hsl(220,12%,96%)",
            border: "2px solid hsl(220,12%,88%)",
          }}
        >
          <Info size={28} style={{ color: "hsl(220,10%,52%)" }} />
        </div>
        <h3 className="text-[18px] font-bold text-neutral-900 mb-1.5">
          Bu sefer konuşma izni verilmedi.
        </h3>
        <p className="text-[13px] text-neutral-500 text-center mb-8">
          Dinleyici olarak odada kalabilirsin.
        </p>
        <button
          type="button"
          onClick={onEnterFull}
          className="w-full rounded-2xl py-3.5 text-[14px] font-bold text-white mb-3"
          style={{
            background:
              "linear-gradient(135deg, hsl(220,14%,16%) 0%, hsl(220,14%,10%) 100%)",
          }}
        >
          Dinleyici Olarak Devam Et
        </button>
        <button
          type="button"
          onClick={onClose}
          className="text-[13px] font-medium"
          style={{ color: "hsl(220,10%,56%)" }}
        >
          Odadan Ayrıl
        </button>
      </div>
    );
  }

  const options: { key: JoinChoice; title: string; sub: string }[] = [
    {
      key: "listener",
      title: "Dinleyici Olarak Katıl",
      sub: "Sadece dinlersin, mikrofon kapalı olur.",
    },
    {
      key: "speaker",
      title: "Konuşmacı İsteği Gönder",
      sub: "Moderatör onaylarsa mikrofon açabilirsin.",
    },
    {
      key: "anon",
      title: "Anonim Katıl",
      sub: "Adın görünmez, güvenli şekilde katılırsın.",
    },
  ];

  return (
    <div className="bg-white rounded-t-[32px] px-5 pb-8 pt-2">
      <SheetHandle />
      <div className="flex items-center justify-between mb-4 mt-1">
        <h3
          className="text-[18px] font-bold text-neutral-900"
          style={{ letterSpacing: "-0.01em" }}
        >
          Odaya Katılma İsteği
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-8 flex items-center justify-center rounded-full"
          style={{ background: "hsl(220,12%,94%)" }}
        >
          <X size={15} style={{ color: "hsl(220,10%,42%)" }} />
        </button>
      </div>
      <p className="text-[13px] text-neutral-500 leading-relaxed mb-5">
        Bu odada konuşmak için moderatör onayı gerekiyor. İstersen dinleyici
        olarak hemen katılabilir veya konuşmacı olmak için istek
        gönderebilirsin.
      </p>

      <div className="flex flex-col gap-2.5 mb-6">
        {options.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setChoice(opt.key)}
            className="flex items-center gap-3 rounded-2xl p-4 text-left transition"
            style={
              choice === opt.key
                ? {
                    background: "hsl(17,68%,97%)",
                    border: "1.5px solid hsl(17,68%,62%)",
                  }
                : {
                    background: "hsl(220,12%,97%)",
                    border: "1.5px solid hsl(220,12%,91%)",
                  }
            }
          >
            <div
              className="h-5 w-5 rounded-full border-2 flex items-center justify-center flex-shrink-0"
              style={{
                borderColor:
                  choice === opt.key ? "hsl(17,68%,52%)" : "hsl(220,12%,72%)",
              }}
            >
              {choice === opt.key && (
                <div
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: "hsl(17,68%,52%)" }}
                />
              )}
            </div>
            <div>
              <p className="text-[14px] font-semibold text-neutral-800">
                {opt.title}
              </p>
              <p className="text-[12px] text-neutral-500 mt-0.5">{opt.sub}</p>
            </div>
          </button>
        ))}
      </div>

      <motion.button
        type="button"
        onClick={proceed}
        whileTap={{ scale: 0.97 }}
        disabled={!choice}
        className="w-full rounded-2xl py-4 text-[15px] font-bold text-white"
        style={
          choice
            ? {
                background:
                  "linear-gradient(135deg, hsl(17,68%,52%) 0%, hsl(17,68%,44%) 100%)",
                boxShadow: "0 4px 14px rgba(205,94,60,0.30)",
              }
            : { background: "hsl(220,12%,90%)", color: "hsl(220,10%,62%)" }
        }
      >
        Devam Et
      </motion.button>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   MEMBER TILE (voice room)
══════════════════════════════════════════════════════════════ */
function MemberTile({
  member,
  isAdmin,
  onAdminMenu,
}: {
  member: RoomMember;
  isAdmin: boolean;
  onAdminMenu: (id: string) => void;
}) {
  const ringColor = member.isAdmin ? "hsl(145,55%,45%)" : "hsl(17,68%,52%)";
  return (
    <motion.div
      className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-2xl relative"
      style={{
        background: member.isSpeaking
          ? "hsl(17,68%,97%)"
          : member.isListener
            ? "hsl(220,12%,98%)"
            : "hsl(220,12%,96%)",
        border: member.isSpeaking
          ? `1.5px solid hsl(17,55%,82%)`
          : "1.5px solid transparent",
      }}
    >
      {member.isAdmin && (
        <Crown
          size={11}
          weight="fill"
          className="absolute top-1.5 right-1.5"
          style={{ color: "hsl(36,80%,52%)" }}
        />
      )}
      <div className="relative">
        {member.isAnon ? (
          <div
            className="h-12 w-12 rounded-full flex items-center justify-center"
            style={{ background: "hsl(220,12%,88%)" }}
          >
            <EyeSlash
              size={22}
              style={{ color: "hsl(220,10%,56%)" }}
              weight="fill"
            />
          </div>
        ) : (
          <img
            src={member.avatar}
            alt={member.name}
            className="h-12 w-12 rounded-full object-cover"
            style={{
              outline: member.isSpeaking ? `2.5px solid ${ringColor}` : "none",
              outlineOffset: 2,
            }}
          />
        )}
        {member.isSpeaking && (
          <motion.div
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ duration: 1.3, repeat: Infinity }}
            className="absolute -inset-2 rounded-full"
            style={{ border: `2px solid ${ringColor}`, opacity: 0.3 }}
          />
        )}
        {member.isMuted && (
          <div
            className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full flex items-center justify-center border-2 border-white"
            style={{ background: "hsl(0,60%,55%)" }}
          >
            <MicrophoneSlash size={10} weight="fill" className="text-white" />
          </div>
        )}
        {member.handRaised && !member.isMuted && (
          <div
            className="absolute -top-1 -right-1 h-5 w-5 rounded-full flex items-center justify-center border-2 border-white text-[10px]"
            style={{ background: "hsl(38,80%,52%)" }}
          >
            ✋
          </div>
        )}
        {member.isListener && (
          <div
            className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full flex items-center justify-center border-2 border-white"
            style={{ background: "hsl(220,12%,60%)" }}
          >
            <SpeakerHigh size={10} weight="fill" className="text-white" />
          </div>
        )}
      </div>
      <span className="text-[11px] font-semibold text-neutral-700 text-center leading-tight truncate w-full">
        {member.name.split(" ")[0]}
      </span>
      {isAdmin && !member.isAdmin && (
        <button
          type="button"
          onClick={() => onAdminMenu(member.id)}
          className="flex h-5 w-5 items-center justify-center rounded-full"
          style={{ background: "hsl(220,12%,90%)" }}
        >
          <DotsThreeVertical size={11} style={{ color: "hsl(220,8%,52%)" }} />
        </button>
      )}
    </motion.div>
  );
}

/* ══════════════════════════════════════════════════════════════
   ASK QUESTION SHEET
══════════════════════════════════════════════════════════════ */
function AskQuestionSheet({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  function send() {
    if (!text.trim()) return;
    setSent(true);
    setTimeout(() => {
      onClose();
    }, 1800);
  }
  return (
    <div className="bg-white rounded-t-[32px] px-5 pb-8 pt-2">
      <SheetHandle />
      <div className="flex items-center justify-between mb-4 mt-1">
        <h3 className="text-[18px] font-bold text-neutral-900">Soru Sor</h3>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-8 flex items-center justify-center rounded-full"
          style={{ background: "hsl(220,12%,94%)" }}
        >
          <X size={15} style={{ color: "hsl(220,10%,42%)" }} />
        </button>
      </div>

      {!sent ? (
        <>
          <p className="text-[12px] font-bold uppercase tracking-wider text-neutral-400 mb-2.5">
            Önceki Sorular
          </p>
          <div className="flex flex-col gap-2.5 mb-5">
            {prevQuestions.map((q) => (
              <div
                key={q.id}
                className="rounded-2xl p-3.5"
                style={{
                  background: "hsl(220,12%,97%)",
                  border: "1px solid hsl(220,12%,91%)",
                }}
              >
                {q.isAnswering && (
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ background: "hsl(17,68%,52%)" }}
                    >
                      Yanıtlanıyor
                    </span>
                  </div>
                )}
                <p className="text-[13px] text-neutral-700 leading-snug mb-1.5">
                  {q.text}
                </p>
                <p
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: "hsl(220,10%,60%)" }}
                >
                  {q.user}
                </p>
              </div>
            ))}
          </div>

          <div className="flex items-end gap-2">
            <div
              className="flex-1 rounded-2xl px-4 py-3"
              style={{
                background: "hsl(220,12%,96%)",
                border: "1px solid hsl(220,12%,91%)",
              }}
            >
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Sorunuzu yazın…"
                rows={3}
                className="w-full bg-transparent text-[13px] text-neutral-800 outline-none resize-none placeholder-neutral-400 leading-relaxed"
              />
            </div>
            <motion.button
              type="button"
              onClick={send}
              whileTap={{ scale: 0.9 }}
              className="h-11 w-11 flex items-center justify-center rounded-full text-white flex-shrink-0"
              style={
                text.trim()
                  ? {
                      background: "hsl(17,68%,52%)",
                      boxShadow: "0 3px 10px rgba(205,94,60,0.32)",
                    }
                  : { background: "hsl(220,12%,88%)" }
              }
            >
              <PaperPlaneTilt
                size={18}
                weight="fill"
                style={{ color: text.trim() ? "white" : "hsl(220,10%,62%)" }}
              />
            </motion.button>
          </div>
        </>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center py-8"
        >
          <CheckCircle
            size={36}
            weight="fill"
            style={{ color: "hsl(145,55%,45%)" }}
          />
          <h4 className="text-[16px] font-bold text-neutral-900 mt-3 mb-1">
            Sorun iletildi
          </h4>
          <p className="text-[13px] text-neutral-500 text-center">
            Sorun moderatöre iletildi.
          </p>
        </motion.div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   POLLS SHEET
══════════════════════════════════════════════════════════════ */
function PollsSheet({
  onClose,
  isAdmin,
}: {
  onClose: () => void;
  isAdmin: boolean;
}) {
  const [polls, setPolls] = useState(mockPolls);
  function vote(pollId: string, optId: string) {
    setPolls((prev) =>
      prev.map((p) =>
        p.id !== pollId || p.voted
          ? p
          : {
              ...p,
              voted: optId,
              total: p.total + 1,
              options: p.options.map((o) =>
                o.id === optId ? { ...o, votes: o.votes + 1 } : o,
              ),
            },
      ),
    );
  }
  return (
    <div className="bg-white rounded-t-[32px] px-5 pb-8 pt-2">
      <SheetHandle />
      <div className="flex items-center justify-between mb-5 mt-1">
        <h3 className="text-[18px] font-bold text-neutral-900">Anketler</h3>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-8 flex items-center justify-center rounded-full"
          style={{ background: "hsl(220,12%,94%)" }}
        >
          <X size={15} style={{ color: "hsl(220,10%,42%)" }} />
        </button>
      </div>
      {polls.length === 0 ? (
        <div className="flex flex-col items-center py-10">
          <ChartBar size={36} style={{ color: "hsl(220,12%,82%)" }} />
          <p className="text-[15px] font-semibold text-neutral-600 mt-3 mb-1">
            Henüz anket yok
          </p>
          <p className="text-[13px] text-neutral-400 text-center">
            Moderatör anket başlattığında burada görünecek.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 rounded-2xl px-6 py-2.5 text-[13px] font-semibold"
            style={{
              background: "hsl(220,12%,94%)",
              color: "hsl(220,10%,46%)",
            }}
          >
            Kapat
          </button>
        </div>
      ) : (
        polls.map((poll) => {
          const max = Math.max(...poll.options.map((o) => o.votes));
          return (
            <div
              key={poll.id}
              className="rounded-2xl p-4 mb-3"
              style={{
                background: "hsl(220,12%,97%)",
                border: "1px solid hsl(220,12%,91%)",
              }}
            >
              <p className="text-[15px] font-bold text-neutral-900 mb-4">
                {poll.question}
              </p>
              <div className="flex flex-col gap-2.5">
                {poll.options.map((opt) => {
                  const pct =
                    poll.total > 0
                      ? Math.round((opt.votes / poll.total) * 100)
                      : 0;
                  const isWinner = poll.voted !== null && opt.votes === max;
                  const isVoted = poll.voted === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => vote(poll.id, opt.id)}
                      className="relative overflow-hidden rounded-xl px-4 py-3 text-left"
                      style={{
                        background: "white",
                        border: isVoted
                          ? "1.5px solid hsl(17,68%,52%)"
                          : "1.5px solid hsl(220,12%,90%)",
                      }}
                    >
                      {poll.voted && (
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.7, ease: "easeOut" }}
                          className="absolute left-0 top-0 h-full rounded-xl"
                          style={{
                            background: isWinner
                              ? "hsl(17,68%,52%)"
                              : "hsl(220,12%,82%)",
                            opacity: 0.12,
                          }}
                        />
                      )}
                      <div className="relative flex items-center justify-between">
                        <span className="text-[14px] font-medium text-neutral-800">
                          {opt.text}
                        </span>
                        <div className="flex items-center gap-2">
                          {poll.voted && (
                            <span
                              className="text-[13px] font-bold"
                              style={{
                                color: isWinner
                                  ? "hsl(17,68%,52%)"
                                  : "hsl(220,8%,52%)",
                              }}
                            >
                              %{pct}
                            </span>
                          )}
                          {isVoted && (
                            <Check
                              size={14}
                              weight="bold"
                              style={{ color: "hsl(17,68%,52%)" }}
                            />
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              {poll.voted && (
                <p className="text-[12px] text-neutral-400 mt-3 text-right">
                  {poll.total} kişi oy verdi
                </p>
              )}
            </div>
          );
        })
      )}
      {isAdmin && (
        <button
          type="button"
          className="w-full rounded-2xl py-3.5 flex items-center justify-center gap-2 text-[14px] font-semibold"
          style={{
            border: "1.5px dashed hsl(17,55%,72%)",
            color: "hsl(17,68%,52%)",
            background: "hsl(17,68%,98%)",
          }}
        >
          <Plus size={16} weight="bold" />
          Yeni Anket Oluştur
        </button>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   DONATION MODAL
══════════════════════════════════════════════════════════════ */
function DonateModal({
  room,
  onClose,
}: {
  room: GroupRoom;
  onClose: () => void;
}) {
  const amts = [20, 50, 100];
  const [selected, setSelected] = useState(50);
  const [custom, setCustom] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">(
    "idle",
  );

  function donate() {
    setState("loading");
    setTimeout(() => setState("success"), 2000);
  }

  const amt = custom ? parseInt(custom) || 0 : selected;

  return (
    <div className="bg-white rounded-t-[32px] px-5 pb-8 pt-2">
      <SheetHandle />
      <div className="flex items-center justify-between mb-5 mt-1">
        <h3 className="text-[18px] font-bold text-neutral-900">
          Masa Yöneticisine Destek Ol
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-8 flex items-center justify-center rounded-full"
          style={{ background: "hsl(220,12%,94%)" }}
        >
          <X size={15} style={{ color: "hsl(220,10%,42%)" }} />
        </button>
      </div>

      {state === "success" ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center py-8"
        >
          <Heart size={40} weight="fill" style={{ color: "hsl(17,68%,52%)" }} />
          <h4 className="text-[18px] font-bold text-neutral-900 mt-3 mb-1">
            Desteğin iletildi 🎉
          </h4>
          <p className="text-[13px] text-neutral-500">
            Katkın için teşekkürler.
          </p>
        </motion.div>
      ) : (
        <>
          {/* Moderator */}
          <div
            className="flex items-center gap-3 rounded-2xl p-4 mb-5"
            style={{
              background: "hsl(220,12%,97%)",
              border: "1px solid hsl(220,12%,91%)",
            }}
          >
            <div
              className="h-12 w-12 rounded-2xl flex items-center justify-center text-white text-[15px] font-bold"
              style={{
                background: `linear-gradient(135deg, ${room.accentColor} 0%, hsl(17,68%,42%) 100%)`,
              }}
            >
              MD
            </div>
            <div>
              <p className="text-[14px] font-bold text-neutral-900">Mert D.</p>
              <p className="text-[12px] text-neutral-500">{room.hostRole}</p>
            </div>
          </div>

          {/* Amount tiles */}
          <div className="grid grid-cols-3 gap-2.5 mb-4">
            {amts.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => {
                  setSelected(a);
                  setCustom("");
                }}
                className="rounded-2xl py-4 text-center transition"
                style={
                  selected === a && !custom
                    ? {
                        background: "hsl(17,68%,52%)",
                        boxShadow: "0 4px 14px rgba(205,94,60,0.30)",
                      }
                    : {
                        background: "hsl(220,12%,96%)",
                        border: "1px solid hsl(220,12%,90%)",
                      }
                }
              >
                <p
                  className="text-[18px] font-bold"
                  style={{
                    color:
                      selected === a && !custom ? "white" : "hsl(220,10%,28%)",
                  }}
                >
                  {a}
                </p>
                <p
                  className="text-[11px] font-medium mt-0.5"
                  style={{
                    color:
                      selected === a && !custom
                        ? "rgba(255,255,255,0.75)"
                        : "hsl(220,10%,58%)",
                  }}
                >
                  TL
                </p>
              </button>
            ))}
          </div>

          {/* Custom amount */}
          <div
            className="flex items-center gap-2 rounded-2xl px-4 py-3 mb-5"
            style={{
              background: "hsl(220,12%,96%)",
              border: `1.5px solid ${custom ? "hsl(17,68%,52%)" : "hsl(220,12%,90%)"}`,
            }}
          >
            <input
              type="number"
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value);
              }}
              placeholder="Farklı Bir Tutar"
              className="flex-1 bg-transparent text-[14px] text-neutral-800 outline-none placeholder-neutral-400"
            />
            <span className="text-[14px] font-semibold text-neutral-500">
              TL
            </span>
          </div>

          <motion.button
            type="button"
            onClick={donate}
            whileTap={{ scale: 0.97 }}
            disabled={state === "loading" || amt <= 0}
            className="w-full rounded-2xl py-4 text-[15px] font-bold text-white mb-3"
            style={
              amt > 0
                ? {
                    background: `linear-gradient(135deg, ${room.accentColor} 0%, hsl(17,68%,44%) 100%)`,
                    boxShadow: "0 4px 14px rgba(205,94,60,0.30)",
                  }
                : { background: "hsl(220,12%,88%)", color: "hsl(220,10%,62%)" }
            }
          >
            {state === "loading"
              ? "İşleniyor…"
              : `${amt > 0 ? amt + " TL " : ""}Bağış Yap`}
          </motion.button>
          <p className="text-center text-[12px] text-neutral-400">
            Desteğiniz için teşekkürler!
          </p>
        </>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   CHAT SHEET
══════════════════════════════════════════════════════════════ */
function ChatSheet({
  onClose,
  offline,
}: {
  onClose: () => void;
  offline: boolean;
}) {
  const [messages, setMessages] = useState(initialChat);
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function send() {
    if (!text.trim() || offline) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `m${Date.now()}`,
        type: "me",
        name: "Sen",
        text: text.trim(),
        time: new Date().toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        avatar: "https://i.pravatar.cc/80?img=9",
      },
    ]);
    setText("");
  }

  return (
    <div
      className="bg-white rounded-t-[32px] flex flex-col"
      style={{ height: "78vh" }}
    >
      <SheetHandle />
      <div className="flex items-center justify-between px-5 pb-3 flex-shrink-0">
        <h3 className="text-[18px] font-bold text-neutral-900">Grup Sohbeti</h3>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-8 flex items-center justify-center rounded-full"
          style={{ background: "hsl(220,12%,94%)" }}
        >
          <X size={15} style={{ color: "hsl(220,10%,42%)" }} />
        </button>
      </div>
      {offline && (
        <div
          className="mx-5 mb-3 flex items-center gap-2 rounded-xl px-3 py-2"
          style={{
            background: "hsl(0,70%,96%)",
            border: "1px solid hsl(0,60%,86%)",
          }}
        >
          <WifiSlash
            size={13}
            weight="fill"
            style={{ color: "hsl(0,65%,52%)" }}
          />
          <span
            className="text-[12px] font-medium"
            style={{ color: "hsl(0,65%,42%)" }}
          >
            Bağlantı geri geldiğinde mesaj gönderebilirsin.
          </span>
        </div>
      )}

      <div
        className="flex-1 overflow-y-auto px-5 pb-3"
        style={{ scrollbarWidth: "none" }}
      >
        {messages.map((msg) => {
          if (msg.type === "system")
            return (
              <div key={msg.id} className="flex justify-center my-3">
                <span className="text-[11px] text-neutral-400">{msg.text}</span>
              </div>
            );
          if (msg.type === "system-mod")
            return (
              <div key={msg.id} className="flex justify-center my-2">
                <span
                  className="rounded-full px-3 py-1 text-[11px] font-medium text-center"
                  style={{
                    background: "hsl(145,55%,94%)",
                    color: "hsl(145,55%,38%)",
                    border: "1px solid hsl(145,55%,82%)",
                  }}
                >
                  {msg.text}
                </span>
              </div>
            );
          const isMe = msg.type === "me";
          const isMod = msg.type === "mod";
          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 mb-3 ${isMe ? "flex-row-reverse" : ""}`}
            >
              {!isMe && (
                <img
                  src={"avatar" in msg ? msg.avatar : ""}
                  alt={msg.name}
                  className="h-8 w-8 rounded-full object-cover flex-shrink-0 self-end"
                />
              )}
              <div
                className={`max-w-[72%] flex flex-col gap-0.5 ${isMe ? "items-end" : "items-start"}`}
              >
                {!isMe && (
                  <div className="flex items-center gap-1 px-1">
                    <span className="text-[11px] font-semibold text-neutral-600">
                      {msg.name}
                    </span>
                    {isMod && (
                      <span
                        className="rounded-full px-1.5 py-px text-[9px] font-bold text-white"
                        style={{ background: "hsl(145,55%,45%)" }}
                      >
                        MOD
                      </span>
                    )}
                  </div>
                )}
                <div
                  className="rounded-2xl px-3.5 py-2.5 text-[13px] leading-snug"
                  style={
                    isMe
                      ? { background: "hsl(17,68%,52%)", color: "white" }
                      : {
                          background: "hsl(220,12%,95%)",
                          color: "hsl(220,14%,14%)",
                        }
                  }
                >
                  {msg.text}
                </div>
                <span className="text-[11px] text-neutral-400 px-1">
                  {"time" in msg ? msg.time : ""}
                </span>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="px-4 py-3 border-t border-neutral-100 flex items-end gap-2 flex-shrink-0">
        <div
          className="flex-1 rounded-2xl px-3.5 py-2.5 flex items-end gap-2"
          style={{
            background: "hsl(220,12%,96%)",
            border: "1px solid hsl(220,12%,91%)",
          }}
        >
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Mesajınızı buraya yazın…"
            disabled={offline}
            className="flex-1 bg-transparent text-[13px] text-neutral-800 outline-none placeholder-neutral-400"
          />
          <Smiley size={18} style={{ color: "hsl(220,8%,60%)" }} />
        </div>
        <motion.button
          type="button"
          onClick={send}
          whileTap={{ scale: 0.9 }}
          className="h-10 w-10 flex items-center justify-center rounded-full flex-shrink-0"
          style={
            text && !offline
              ? {
                  background: "hsl(17,68%,52%)",
                  boxShadow: "0 3px 10px rgba(205,94,60,0.30)",
                }
              : { background: "hsl(220,12%,88%)" }
          }
        >
          <PaperPlaneTilt
            size={18}
            weight="fill"
            style={{ color: text && !offline ? "white" : "hsl(220,10%,62%)" }}
          />
        </motion.button>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   MODERATOR CONTROLS SHEET
══════════════════════════════════════════════════════════════ */
function ModControlsSheet({
  members,
  onClose,
  onToggleMute,
  onApprove,
}: {
  members: RoomMember[];
  onClose: () => void;
  onToggleMute: (id: string) => void;
  onApprove: (id: string) => void;
}) {
  const raisedHands = members.filter((m) => m.handRaised);
  const actions = [
    {
      label: "Mikrofon İzinleri",
      icon: <Microphone size={18} style={{ color: "hsl(17,68%,52%)" }} />,
    },
    {
      label: "Katılımcıları Yönet",
      icon: <Users size={18} style={{ color: "hsl(17,68%,52%)" }} />,
    },
    {
      label: "Anket Başlat",
      icon: <ChartBar size={18} style={{ color: "hsl(17,68%,52%)" }} />,
    },
    {
      label: "Soruları Gör",
      icon: <Question size={18} style={{ color: "hsl(17,68%,52%)" }} />,
    },
    {
      label: "Odayı Kilitle",
      icon: <Lock size={18} style={{ color: "hsl(38,70%,46%)" }} />,
    },
    {
      label: "Odayı Bitir",
      icon: <PhoneDisconnect size={18} style={{ color: "hsl(0,65%,52%)" }} />,
    },
  ];
  return (
    <div
      className="bg-white rounded-t-[32px] px-5 pb-8 pt-2 max-h-[85vh] overflow-y-auto"
      style={{ scrollbarWidth: "none" }}
    >
      <SheetHandle />
      <div className="flex items-center justify-between mb-4 mt-1">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <Crown
              size={14}
              weight="fill"
              style={{ color: "hsl(36,80%,52%)" }}
            />
            <span
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: "hsl(36,70%,42%)" }}
            >
              MASA YÖNETİCİSİ
            </span>
          </div>
          <h3 className="text-[18px] font-bold text-neutral-900">
            Masa Yönetimi
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-8 flex items-center justify-center rounded-full"
          style={{ background: "hsl(220,12%,94%)" }}
        >
          <X size={15} style={{ color: "hsl(220,10%,42%)" }} />
        </button>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-2 mb-5">
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            className="flex items-center gap-2.5 rounded-2xl px-4 py-3.5 text-left"
            style={{
              background: "hsl(220,12%,97%)",
              border: "1px solid hsl(220,12%,91%)",
            }}
          >
            {a.icon}
            <span className="text-[13px] font-semibold text-neutral-700">
              {a.label}
            </span>
          </button>
        ))}
      </div>

      {/* Pending requests */}
      {raisedHands.length > 0 && (
        <>
          <p className="text-[12px] font-bold uppercase tracking-wider text-neutral-400 mb-2.5">
            Konuşma İstekleri
          </p>
          <div className="flex flex-col gap-2 mb-5">
            {raisedHands.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-2xl p-3.5"
                style={{
                  background: "hsl(38,80%,97%)",
                  border: "1px solid hsl(38,70%,86%)",
                }}
              >
                <div className="flex items-center gap-2.5">
                  <img
                    src={m.avatar}
                    alt={m.name}
                    className="h-9 w-9 rounded-full object-cover"
                  />
                  <div>
                    <p className="text-[13px] font-semibold text-neutral-800">
                      {m.name}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      konuşmak istiyor
                    </p>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onApprove(m.id)}
                    className="rounded-xl px-3 py-1.5 text-[12px] font-bold text-white"
                    style={{ background: "hsl(17,68%,52%)" }}
                  >
                    Onayla
                  </button>
                  <button
                    type="button"
                    className="h-8 w-8 flex items-center justify-center rounded-xl"
                    style={{ background: "hsl(0,65%,92%)" }}
                  >
                    <X
                      size={13}
                      weight="bold"
                      style={{ color: "hsl(0,65%,52%)" }}
                    />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Participants */}
      <p className="text-[12px] font-bold uppercase tracking-wider text-neutral-400 mb-2.5">
        Katılımcılar
      </p>
      <div className="flex flex-col gap-1.5">
        {members.map((m) => (
          <div
            key={m.id}
            className="flex items-center justify-between rounded-2xl px-4 py-3"
            style={{
              background: "hsl(220,12%,97%)",
              border: "1px solid hsl(220,12%,91%)",
            }}
          >
            <div className="flex items-center gap-2.5">
              {m.isAnon ? (
                <div
                  className="h-9 w-9 rounded-full flex items-center justify-center"
                  style={{ background: "hsl(220,12%,88%)" }}
                >
                  <EyeSlash
                    size={16}
                    style={{ color: "hsl(220,10%,56%)" }}
                    weight="fill"
                  />
                </div>
              ) : (
                <img
                  src={m.avatar}
                  alt={m.name}
                  className="h-9 w-9 rounded-full object-cover"
                />
              )}
              <div>
                <p className="text-[13px] font-semibold text-neutral-800">
                  {m.name}
                </p>
                <p className="text-[11px] text-neutral-400">
                  {m.isAdmin
                    ? "Moderatör"
                    : m.isListener
                      ? "Dinleyici"
                      : "Konuşmacı"}
                </p>
              </div>
            </div>
            {!m.isAdmin && (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleMute(m.id)}
                  className="rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
                  style={
                    m.isMuted
                      ? {
                          background: "hsl(17,68%,97%)",
                          color: "hsl(17,68%,52%)",
                          border: "1px solid hsl(17,55%,84%)",
                        }
                      : {
                          background: "hsl(0,65%,94%)",
                          color: "hsl(0,65%,52%)",
                          border: "1px solid hsl(0,55%,84%)",
                        }
                  }
                >
                  {m.isMuted ? "Mikrofon Ver" : "Sustur"}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   MIC PERMISSION SHEET
══════════════════════════════════════════════════════════════ */
function MicPermissionSheet({
  onClose,
  onGrant,
}: {
  onClose: () => void;
  onGrant: () => void;
}) {
  const [denied, setDenied] = useState(false);
  return (
    <div className="bg-white rounded-t-[32px] px-6 pb-10 pt-2 flex flex-col items-center">
      <SheetHandle />
      <div
        className="h-16 w-16 rounded-full flex items-center justify-center my-6"
        style={{
          background: denied
            ? "hsl(0,65%,96%)"
            : "linear-gradient(135deg, hsl(17,68%,52%) 0%, hsl(36,78%,58%) 100%)",
          boxShadow: denied ? "none" : "0 6px 20px rgba(205,94,60,0.30)",
        }}
      >
        {denied ? (
          <MicrophoneSlash
            size={28}
            weight="fill"
            style={{ color: "hsl(0,65%,52%)" }}
          />
        ) : (
          <Microphone size={28} weight="fill" className="text-white" />
        )}
      </div>
      <h3 className="text-[20px] font-bold text-neutral-900 mb-2 text-center">
        {denied ? "Mikrofon izni kapalı" : "Mikrofon İzni Gerekli"}
      </h3>
      <p className="text-[13px] text-neutral-500 text-center leading-relaxed mb-8">
        {denied
          ? "Uygulamanın mikrofona erişmesine izin vermek için ayarlara git."
          : "Sesli odalarda konuşabilmek için mikrofon erişimine izin vermen gerekiyor."}
      </p>
      {!denied ? (
        <>
          <button
            type="button"
            onClick={onGrant}
            className="w-full rounded-2xl py-4 text-[15px] font-bold text-white mb-3"
            style={{
              background:
                "linear-gradient(135deg, hsl(17,68%,52%) 0%, hsl(17,68%,44%) 100%)",
              boxShadow: "0 4px 14px rgba(205,94,60,0.30)",
            }}
          >
            İzin Ver
          </button>
          <button
            type="button"
            onClick={() => setDenied(true)}
            className="text-[13px] font-medium"
            style={{ color: "hsl(220,10%,56%)" }}
          >
            Şimdilik Değil
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="w-full rounded-2xl py-4 text-[15px] font-bold text-white mb-3"
            style={{
              background:
                "linear-gradient(135deg, hsl(220,14%,16%) 0%, hsl(220,14%,10%) 100%)",
            }}
          >
            Ayarlara Git
          </button>
          <button
            type="button"
            onClick={onClose}
            className="text-[13px] font-medium"
            style={{ color: "hsl(220,10%,56%)" }}
          >
            Kapat
          </button>
        </>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   LIVE VOICE ROOM
══════════════════════════════════════════════════════════════ */
function VoiceRoomScreen({
  room,
  onLeave,
  offline,
}: {
  room: GroupRoom;
  onLeave: () => void;
  offline: boolean;
}) {
  const [members, setMembers] = useState(mockMembers);
  const [selfMuted, setSelfMuted] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [sheet, setSheet] = useState<BottomSheet>("none");
  const [adminMenu, setAdminMenu] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const isAdmin = true;

  useEffect(() => {
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  function toggleMute(id: string) {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, isMuted: !m.isMuted } : m)),
    );
  }
  function approveHand(id: string) {
    setMembers((prev) =>
      prev.map((m) =>
        m.id === id
          ? { ...m, handRaised: false, isMuted: false, isSpeaking: false }
          : m,
      ),
    );
  }

  const moderator = members.find((m) => m.isAdmin)!;
  const speakers = members.filter((m) => !m.isAdmin && !m.isListener);
  const listeners = members.filter((m) => m.isListener);
  const raised = members.filter((m) => m.handRaised);

  return (
    <div
      className="flex flex-col h-full relative"
      style={{ background: "hsl(220,14%,98%)" }}
    >
      <div style={{ background: "white" }}>
        <StatusBar />
        <OfflineBanner visible={offline} />
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3">
          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-2 rounded-full pl-2 pr-3.5 py-1.5"
            style={{
              background: "hsl(220,12%,96%)",
              border: "1px solid hsl(220,12%,91%)",
            }}
          >
            <ArrowLeft size={16} style={{ color: "hsl(220,12%,28%)" }} />
            <span className="text-[13px] font-semibold text-neutral-700">
              Geri
            </span>
          </button>
          <button type="button" className="flex-1 mx-4 text-center">
            <p
              className="text-[15px] font-bold text-neutral-900 leading-snug truncate"
              style={{ letterSpacing: "-0.01em" }}
            >
              {room.name}
            </p>
            <p className="text-[11px] text-neutral-400">Detaylar için dokun</p>
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 rounded-full px-3.5 py-2"
            style={{
              background: "hsl(0,65%,96%)",
              border: "1px solid hsl(0,55%,86%)",
            }}
          >
            <PhoneDisconnect
              size={14}
              weight="fill"
              style={{ color: "hsl(0,65%,52%)" }}
            />
            <span
              className="text-[13px] font-bold"
              style={{ color: "hsl(0,65%,52%)" }}
            >
              Ayrıl
            </span>
          </button>
        </div>

        {/* Status bar */}
        <div className="flex items-center gap-3 px-5 pb-3">
          <div
            className="flex items-center gap-1.5 rounded-full px-2.5 py-1"
            style={{
              background: "hsl(145,55%,94%)",
              border: "1px solid hsl(145,55%,82%)",
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full animate-pulse"
              style={{ background: "hsl(145,55%,42%)" }}
            />
            <span
              className="text-[11px] font-bold"
              style={{ color: "hsl(145,55%,38%)" }}
            >
              Canlı
            </span>
          </div>
          <span className="text-[12px] font-semibold text-neutral-500">
            {members.length}/15 katılımcı
          </span>
          <span className="text-[12px] text-neutral-400">
            {listeners.length} dinleyici
          </span>
          <div className="ml-auto text-[12px] font-mono font-bold text-neutral-500">
            {mm}:{ss}
          </div>
        </div>
      </div>

      {/* Scrollable body */}
      <div
        className="flex-1 overflow-y-auto px-5 pt-4 pb-4"
        style={{ scrollbarWidth: "none" }}
      >
        {/* Offline warning in room */}
        {offline && (
          <div
            className="flex items-center gap-2 rounded-2xl px-4 py-3 mb-4"
            style={{
              background: "hsl(38,80%,97%)",
              border: "1px solid hsl(38,70%,86%)",
            }}
          >
            <WifiSlash
              size={16}
              weight="fill"
              style={{ color: "hsl(38,70%,42%)" }}
            />
            <div className="flex-1">
              <p
                className="text-[12px] font-semibold"
                style={{ color: "hsl(38,60%,38%)" }}
              >
                Bağlantı geri geldiğinde odaya otomatik bağlanacaksın.
              </p>
            </div>
            <button
              type="button"
              className="rounded-xl px-2.5 py-1 text-[11px] font-bold"
              style={{
                background: "hsl(38,70%,86%)",
                color: "hsl(38,70%,36%)",
              }}
            >
              Tekrar Dene
            </button>
          </div>
        )}

        {/* Raised hands (admin) */}
        {isAdmin && raised.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl p-3.5 mb-4"
            style={{
              background: "hsl(36,80%,97%)",
              border: "1px solid hsl(36,70%,86%)",
            }}
          >
            <p
              className="text-[11px] font-bold uppercase tracking-wider mb-2"
              style={{ color: "hsl(36,70%,42%)" }}
            >
              ✋ Söz İsteyenler · {raised.length}
            </p>
            {raised.map((m) => (
              <div key={m.id} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img
                    src={m.avatar}
                    alt={m.name}
                    className="h-7 w-7 rounded-full object-cover"
                  />
                  <span className="text-[13px] font-medium text-neutral-800">
                    {m.name}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => approveHand(m.id)}
                    className="rounded-full px-3 py-1 text-[12px] font-bold text-white"
                    style={{ background: "hsl(17,68%,52%)" }}
                  >
                    Onayla
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMembers((p) =>
                        p.map((x) =>
                          x.id === m.id ? { ...x, handRaised: false } : x,
                        ),
                      )
                    }
                    className="h-7 w-7 flex items-center justify-center rounded-full"
                    style={{ background: "hsl(0,65%,92%)" }}
                  >
                    <X
                      size={12}
                      weight="bold"
                      style={{ color: "hsl(0,65%,52%)" }}
                    />
                  </button>
                </div>
              </div>
            ))}
          </motion.div>
        )}

        {/* Moderator (primary speaker) */}
        <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-3">
          Masa Yöneticisi
        </p>
        <div className="flex flex-col items-center mb-6">
          <div className="relative mb-3">
            {moderator.isSpeaking &&
              [1, 2, 3].map((i) => (
                <motion.div
                  key={i}
                  className="absolute rounded-full"
                  style={{
                    inset: -(i * 10),
                    border: "1.5px solid hsl(145,55%,45%)",
                    opacity: 0.15 + (3 - i) * 0.1,
                  }}
                  animate={{ scale: [1, 1.04, 1] }}
                  transition={{
                    duration: 1.6,
                    repeat: Infinity,
                    delay: i * 0.2,
                  }}
                />
              ))}
            <img
              src={moderator.avatar}
              alt={moderator.name}
              className="h-20 w-20 rounded-full object-cover border-4 border-white"
              style={{
                boxShadow: `0 0 0 3px hsl(145,55%,45%)`,
                outline: "none",
              }}
            />
            {moderator.isAdmin && (
              <div
                className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full px-2.5 py-0.5 text-[9px] font-bold text-white"
                style={{ background: "hsl(145,55%,42%)", whiteSpace: "nowrap" }}
              >
                MASA YÖNETİCİSİ
              </div>
            )}
          </div>
          <p className="text-[15px] font-bold text-neutral-900 mt-2">
            {moderator.name}
          </p>
          <p className="text-[12px] text-neutral-400">{room.hostRole}</p>
        </div>

        {/* Speakers grid */}
        {speakers.length > 0 && (
          <>
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
              Konuşmacılar · {speakers.length}
            </p>
            <div className="grid grid-cols-3 gap-3 mb-5">
              {speakers.map((m) => (
                <MemberTile
                  key={m.id}
                  member={m}
                  isAdmin={isAdmin}
                  onAdminMenu={setAdminMenu}
                />
              ))}
            </div>
          </>
        )}

        {/* Listeners */}
        {listeners.length > 0 && (
          <>
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
              Dinleyiciler · {listeners.length}
            </p>
            <div className="grid grid-cols-3 gap-3 mb-5">
              {listeners.map((m) => (
                <MemberTile
                  key={m.id}
                  member={m}
                  isAdmin={isAdmin}
                  onAdminMenu={setAdminMenu}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Bottom action chips */}
      <div className="bg-white border-t border-neutral-100 px-5 pt-3 pb-2">
        <div className="flex gap-2 mb-3">
          {[
            {
              label: "Soru Sor",
              id: "question" as BottomSheet,
              icon: <Question size={14} />,
            },
            {
              label: "Anket",
              id: "polls" as BottomSheet,
              icon: <ChartBar size={14} />,
            },
            {
              label: "Bağış",
              id: "donate" as BottomSheet,
              icon: <Heart size={14} />,
            },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSheet(c.id)}
              className="flex items-center gap-1.5 rounded-full py-2 px-3.5 text-[12px] font-semibold transition"
              style={{
                background: "hsl(220,12%,95%)",
                color: "hsl(220,10%,42%)",
                border: "1px solid hsl(220,12%,90%)",
              }}
            >
              {c.icon}
              {c.label}
            </button>
          ))}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setSheet("modControls")}
              className="flex items-center gap-1.5 rounded-full py-2 px-3.5 text-[12px] font-semibold ml-auto transition"
              style={{
                background: "hsl(17,68%,96%)",
                color: "hsl(17,68%,44%)",
                border: "1px solid hsl(17,55%,86%)",
              }}
            >
              <Crown size={14} weight="fill" />
              Yönet
            </button>
          )}
        </div>

        {/* Message row */}
        <div className="flex items-center gap-2 mb-3">
          <button
            type="button"
            onClick={() => setSheet("chat")}
            className="flex-1 flex items-center gap-2 rounded-full px-4 py-2.5"
            style={{
              background: "hsl(220,12%,96%)",
              border: "1px solid hsl(220,12%,91%)",
            }}
          >
            <ChatCircle size={15} style={{ color: "hsl(220,10%,62%)" }} />
            <span className="text-[13px] text-neutral-400">
              Bir mesaj yazın…
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSheet("chat")}
            className="h-10 w-10 flex items-center justify-center rounded-full"
            style={{
              background: "hsl(220,12%,96%)",
              border: "1px solid hsl(220,12%,91%)",
            }}
          >
            <ChatCircle
              size={18}
              style={{ color: "hsl(220,10%,52%)" }}
              weight="fill"
            />
          </button>
        </div>

        {/* Mic controls */}
        <div className="flex items-center justify-around pb-2">
          <button
            type="button"
            onClick={() => setDeafened((v) => !v)}
            className="flex flex-col items-center gap-1.5"
          >
            <div
              className="h-12 w-12 rounded-full flex items-center justify-center transition"
              style={{
                background: deafened ? "hsl(0,65%,92%)" : "hsl(220,12%,96%)",
                border: deafened
                  ? "1.5px solid hsl(0,55%,78%)"
                  : "1.5px solid hsl(220,12%,90%)",
              }}
            >
              {deafened ? (
                <SpeakerSlash
                  size={22}
                  weight="fill"
                  style={{ color: "hsl(0,65%,52%)" }}
                />
              ) : (
                <SpeakerHigh
                  size={22}
                  weight="fill"
                  style={{ color: "hsl(220,8%,52%)" }}
                />
              )}
            </div>
            <span className="text-[11px] font-medium text-neutral-500">
              {deafened ? "Sesi Aç" : "Sessiz"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (offline) return;
              setSelfMuted((v) => !v);
            }}
            className="flex flex-col items-center gap-1.5"
          >
            <motion.div
              whileTap={{ scale: 0.9 }}
              className="h-16 w-16 rounded-full flex items-center justify-center transition"
              style={
                offline
                  ? {
                      background: "hsl(220,12%,88%)",
                      border: "2px solid hsl(220,12%,82%)",
                    }
                  : {
                      background: selfMuted
                        ? "hsl(0,65%,52%)"
                        : "hsl(17,68%,52%)",
                      boxShadow: selfMuted
                        ? "0 4px 18px rgba(200,50,50,0.35)"
                        : "0 4px 18px rgba(205,94,60,0.38)",
                    }
              }
            >
              {selfMuted || offline ? (
                <MicrophoneSlash
                  size={26}
                  weight="fill"
                  className="text-white"
                />
              ) : (
                <Microphone size={26} weight="fill" className="text-white" />
              )}
            </motion.div>
            <span className="text-[11px] font-medium text-neutral-500">
              {offline ? "Bağlantı Yok" : selfMuted ? "Kapalı" : "Konuşuyor"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setHandRaised((v) => !v)}
            className="flex flex-col items-center gap-1.5"
          >
            <motion.div
              whileTap={{ scale: 0.9 }}
              animate={handRaised ? { rotate: [0, -15, 15, -8, 0] } : {}}
              transition={{ duration: 0.4 }}
              className="h-12 w-12 rounded-full flex items-center justify-center transition"
              style={{
                background: handRaised ? "hsl(36,80%,90%)" : "hsl(220,12%,96%)",
                border: handRaised
                  ? "1.5px solid hsl(36,70%,68%)"
                  : "1.5px solid hsl(220,12%,90%)",
              }}
            >
              <Hand
                size={22}
                weight="fill"
                style={{
                  color: handRaised ? "hsl(36,70%,42%)" : "hsl(220,8%,52%)",
                }}
              />
            </motion.div>
            <span className="text-[11px] font-medium text-neutral-500">
              {handRaised ? "İptal" : "Söz İste"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSheet("micPerm")}
            className="flex flex-col items-center gap-1.5"
          >
            <div
              className="h-12 w-12 rounded-full flex items-center justify-center"
              style={{
                background: "hsl(220,12%,96%)",
                border: "1.5px solid hsl(220,12%,90%)",
              }}
            >
              <DotsThreeVertical
                size={22}
                style={{ color: "hsl(220,8%,52%)" }}
              />
            </div>
            <span className="text-[11px] font-medium text-neutral-500">
              Daha Fazla
            </span>
          </button>
        </div>
      </div>

      {/* Per-member admin menu */}
      <AnimatePresence>
        {adminMenu && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-end"
            style={{ background: "rgba(0,0,0,0.40)" }}
            onClick={() => setAdminMenu(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              className="w-full rounded-t-3xl bg-white px-5 pt-3 pb-10"
              onClick={(e) => e.stopPropagation()}
            >
              <SheetHandle />
              {(() => {
                const m = members.find((x) => x.id === adminMenu);
                if (!m) return null;
                return (
                  <>
                    <div className="flex items-center gap-3 pb-4 mb-2 border-b border-neutral-100">
                      {m.isAnon ? (
                        <div
                          className="h-11 w-11 rounded-full flex items-center justify-center"
                          style={{ background: "hsl(220,12%,88%)" }}
                        >
                          <EyeSlash
                            size={18}
                            style={{ color: "hsl(220,10%,56%)" }}
                            weight="fill"
                          />
                        </div>
                      ) : (
                        <img
                          src={m.avatar}
                          alt={m.name}
                          className="h-11 w-11 rounded-full object-cover"
                        />
                      )}
                      <div>
                        <p className="text-[15px] font-bold text-neutral-900">
                          {m.name}
                        </p>
                        <p className="text-[12px] text-neutral-400">
                          {m.isListener ? "Dinleyici" : "Konuşmacı"}
                        </p>
                      </div>
                    </div>
                    {[
                      {
                        label: m.isMuted ? "Mikrofon Ver" : "Sustur",
                        icon: m.isMuted ? (
                          <Microphone
                            size={18}
                            style={{ color: "hsl(17,68%,52%)" }}
                          />
                        ) : (
                          <MicrophoneSlash
                            size={18}
                            style={{ color: "hsl(0,65%,52%)" }}
                          />
                        ),
                        fn: () => {
                          toggleMute(m.id);
                          setAdminMenu(null);
                        },
                      },
                      {
                        label: "Yönetici Yap",
                        icon: (
                          <Crown
                            size={18}
                            style={{ color: "hsl(36,80%,52%)" }}
                          />
                        ),
                        fn: () => setAdminMenu(null),
                      },
                      {
                        label: "Dinleyici Yap",
                        icon: (
                          <SpeakerHigh
                            size={18}
                            style={{ color: "hsl(220,10%,52%)" }}
                          />
                        ),
                        fn: () => setAdminMenu(null),
                      },
                      {
                        label: "Uyar",
                        icon: (
                          <Warning
                            size={18}
                            style={{ color: "hsl(38,80%,46%)" }}
                          />
                        ),
                        fn: () => setAdminMenu(null),
                      },
                      {
                        label: "Odadan Çıkar",
                        icon: (
                          <PhoneDisconnect
                            size={18}
                            style={{ color: "hsl(0,65%,52%)" }}
                          />
                        ),
                        fn: () => setAdminMenu(null),
                      },
                    ].map((a) => (
                      <button
                        key={a.label}
                        type="button"
                        onClick={a.fn}
                        className="flex items-center gap-3 w-full rounded-xl px-4 py-3 text-[14px] font-medium text-neutral-800 hover:bg-neutral-50 transition"
                      >
                        {a.icon}
                        {a.label}
                      </button>
                    ))}
                  </>
                );
              })()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom sheets */}
      <AnimatePresence>
        {sheet !== "none" && sheet !== "detail" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 flex items-end"
            style={{
              background: "rgba(0,0,0,0.45)",
              backdropFilter: "blur(3px)",
            }}
            onClick={() => setSheet("none")}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={{ duration: 0.26, ease: [0.32, 0.72, 0, 1] }}
              className="w-full"
              onClick={(e) => e.stopPropagation()}
            >
              {sheet === "question" && (
                <AskQuestionSheet onClose={() => setSheet("none")} />
              )}
              {sheet === "polls" && (
                <PollsSheet
                  onClose={() => setSheet("none")}
                  isAdmin={isAdmin}
                />
              )}
              {sheet === "donate" && (
                <DonateModal room={room} onClose={() => setSheet("none")} />
              )}
              {sheet === "chat" && (
                <ChatSheet onClose={() => setSheet("none")} offline={offline} />
              )}
              {sheet === "modControls" && (
                <ModControlsSheet
                  members={members}
                  onClose={() => setSheet("none")}
                  onToggleMute={toggleMute}
                  onApprove={approveHand}
                />
              )}
              {sheet === "micPerm" && (
                <MicPermissionSheet
                  onClose={() => setSheet("none")}
                  onGrant={() => setSheet("none")}
                />
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   MAIN EXPORT
══════════════════════════════════════════════════════════════ */
export function GroupChatScreen({ onClose }: { onClose: () => void }) {
  const [screen, setScreen] = useState<Screen>("list");
  const [selectedRoom, setSelectedRoom] = useState<GroupRoom | null>(null);
  const [sheet, setSheet] = useState<BottomSheet>("none");
  const [offline, setOffline] = useState(false);

  function openDetail(room: GroupRoom) {
    setSelectedRoom(room);
    setSheet("detail");
  }
  function enterRoom() {
    setSheet("none");
    setScreen("voice");
  }
  function backToList() {
    setScreen("list");
    setSelectedRoom(null);
    setSheet("none");
  }

  const needsApproval = selectedRoom?.requiresApproval && selectedRoom?.isLive;

  return (
    <div className="flex flex-col h-full bg-white relative overflow-hidden">
      <AnimatePresence mode="wait">
        {screen === "list" && (
          <motion.div
            key="list"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.22 }}
            className="absolute inset-0"
          >
            <RoomListScreen
              onPreview={openDetail}
              onClose={onClose}
              offline={offline}
            />
          </motion.div>
        )}
        {screen === "voice" && selectedRoom && (
          <motion.div
            key="voice"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ duration: 0.24 }}
            className="absolute inset-0"
          >
            <VoiceRoomScreen
              room={selectedRoom}
              onLeave={backToList}
              offline={offline}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Room detail bottom sheet ── */}
      <AnimatePresence>
        {sheet === "detail" && selectedRoom && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 flex items-end"
            style={{
              background: "rgba(0,0,0,0.45)",
              backdropFilter: "blur(4px)",
            }}
            onClick={() => setSheet("none")}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
              className="w-full"
              style={{ maxHeight: "90vh", overflowY: "auto" }}
              onClick={(e) => e.stopPropagation()}
            >
              <RoomDetailSheet
                room={selectedRoom}
                onClose={() => setSheet("none")}
                onEnter={() => {
                  if (needsApproval) setSheet("join");
                  else enterRoom();
                }}
                onReminder={() => setSheet("reminder")}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Reminder modal ── */}
      <AnimatePresence>
        {sheet === "reminder" && selectedRoom && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 flex items-center justify-center px-4"
            style={{
              background: "rgba(0,0,0,0.50)",
              backdropFilter: "blur(4px)",
            }}
            onClick={() => setSheet("detail")}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <ReminderModal
                room={selectedRoom}
                onClose={() => setSheet("detail")}
                onConfirm={() => setSheet("none")}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Join approval sheet ── */}
      <AnimatePresence>
        {sheet === "join" && selectedRoom && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 flex items-end"
            style={{
              background: "rgba(0,0,0,0.45)",
              backdropFilter: "blur(4px)",
            }}
            onClick={() => setSheet("detail")}
          >
            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
              className="w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <JoinApprovalSheet
                room={selectedRoom}
                onClose={() => setSheet("detail")}
                onEnterAsListener={enterRoom}
                onEnterFull={enterRoom}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
