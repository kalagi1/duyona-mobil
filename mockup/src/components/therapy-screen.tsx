import React, { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CalendarBlank,
  MagnifyingGlass,
  SlidersHorizontal,
  Heart,
  Star,
  CheckCircle,
  X,
  BookOpen,
  CaretRight,
  House,
  ChatCircle,
  Ghost,
  Pulse,
  UserCircle,
  Check,
  ArrowLeft,
  Sparkle,
  HandHeart,
  Brain,
  Users,
  Baby,
  Leaf,
  Clock,
  WifiHigh,
  MapPin,
} from "@phosphor-icons/react";
import { ExpertProfileScreen } from "./expert-profile-screen";

const TC = "hsl(17,68%,52%)";
const TC_LIGHT = "hsl(17,68%,97%)";
const TC_MID = "hsl(17,55%,88%)";
const CHARCOAL = "hsl(220,12%,12%)";
const GRAY = "hsl(220,8%,52%)";
const GRAY_LIGHT = "hsl(220,10%,94%)";
const BG = "hsl(36,30%,98%)";
const WHITE = "#ffffff";
const AMBER = "#F59E0B";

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

const NAV = [
  { key: "home", label: "Ana Sayfa", Icon: House },
  { key: "groups", label: "Grup Sohbetleri", Icon: ChatCircle },
  { key: "shadow", label: "Gölge Sohbet", Icon: Ghost, isCenter: true },
  { key: "therapy", label: "Terapi", Icon: Pulse },
  { key: "profile", label: "Profilim", Icon: UserCircle },
] as const;

interface Psychologist {
  id: string;
  name: string;
  shortName: string;
  title: string;
  expertise: string;
  tagline: string;
  rating: number;
  reviews: number;
  years: number;
  tags: string[];
  trustBadge?: string;
  trustColor?: string;
  available: boolean;
  availableText: string;
  isFavorite?: boolean;
  avatarBg: string;
  avatarText: string;
  sessionType: string;
}

const PSYCHOLOGISTS: Psychologist[] = [
  {
    id: "1",
    name: "Uzm. Psk. Abdurrahman İslamoğlu",
    shortName: "Abdurrahman İ.",
    title: "Uzman Psikolog",
    expertise: "Yetişkin, Çift ve Aile Terapisi",
    tagline: "Duygusal denge ve ilişki dinamiklerinde uzman destek sunar.",
    rating: 4.9,
    reviews: 214,
    years: 8,
    tags: ["Tanışma", "Online"],
    trustBadge: "En çok tercih edilen",
    trustColor: "hsl(38,70%,40%)",
    available: true,
    availableText: "Bugün müsait",
    isFavorite: true,
    sessionType: "Online · Yüz Yüze",
    avatarBg: "hsl(17,55%,88%)",
    avatarText: "Aİ",
  },
  {
    id: "2",
    name: "Uzm. Psk. Esra Yılmaz",
    shortName: "Esra Y.",
    title: "Uzman Psikolog",
    expertise: "Çocuk ve Ergen Psikolojisi",
    tagline: "Çocuk gelişimi ve ergenlik döneminde güvenli destek.",
    rating: 5.0,
    reviews: 189,
    years: 6,
    tags: ["Tanışma", "Online"],
    trustBadge: "Yüksek puanlı",
    trustColor: "hsl(152,50%,36%)",
    available: true,
    availableText: "Yarın müsait",
    isFavorite: false,
    sessionType: "Online",
    avatarBg: "hsl(210,55%,88%)",
    avatarText: "EY",
  },
  {
    id: "3",
    name: "Dr. Psk. Mehmet Akın",
    shortName: "Mehmet A.",
    title: "Doktor Psikolog",
    expertise: "Klinik Psikoloji, OKB",
    tagline: "Kaygı ve obsesif düşüncelerle başa çıkmada klinik yaklaşım.",
    rating: 4.7,
    reviews: 143,
    years: 7,
    tags: ["Tanışma"],
    trustBadge: "Doğrulandı",
    trustColor: "hsl(220,60%,45%)",
    available: false,
    availableText: "Bu hafta müsait",
    isFavorite: false,
    sessionType: "Yüz Yüze · Online",
    avatarBg: "hsl(158,40%,86%)",
    avatarText: "MA",
  },
  {
    id: "4",
    name: "Uzm. Psk. Leyla Şahin",
    shortName: "Leyla Ş.",
    title: "Uzman Psikolog",
    expertise: "Travma, TSSB ve Yas Terapisi",
    tagline: "Travma sonrası iyileşme sürecinde empatik ve güvenli rehberlik.",
    rating: 4.8,
    reviews: 97,
    years: 9,
    tags: ["Online"],
    trustBadge: "Bugün müsait",
    trustColor: "hsl(152,50%,36%)",
    available: true,
    availableText: "Bugün müsait",
    isFavorite: false,
    sessionType: "Online",
    avatarBg: "hsl(280,38%,88%)",
    avatarText: "LŞ",
  },
];

const CATEGORY_CHIPS = [
  { label: "Bugün Müsait", icon: "🟢" },
  { label: "Online", icon: "💻" },
  { label: "Tanışma", icon: "☕" },
  { label: "Kaygı", icon: "🧘" },
  { label: "Çift Terapisi", icon: "💑" },
  { label: "Çocuk & Ergen", icon: "🧒" },
  { label: "Aile", icon: "🏠" },
  { label: "OKB", icon: "🔄" },
  { label: "Travma", icon: "🌿" },
];

function AppointmentSheet({
  psy,
  onClose,
}: {
  psy: Psychologist;
  onClose: () => void;
}) {
  const DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"] as const;
  const TIMES = ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00"];
  const SESSION_TYPES = [
    { label: "Online", icon: "🖥" },
    { label: "Yüz Yüze", icon: "🏛" },
  ];
  const today = new Date();
  const [selDay, setSelDay] = useState(0);
  const [selTime, setSelTime] = useState<string | null>(null);
  const [selSession, setSelSession] = useState<string>("Online");
  const [booked, setBooked] = useState(false);

  return (
    <motion.div
      className="absolute inset-0 z-[90] flex flex-col justify-end"
      style={{ background: "rgba(15,12,22,0.55)", backdropFilter: "blur(4px)" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="rounded-t-[28px] flex flex-col overflow-hidden"
        style={{ background: WHITE, maxHeight: "90vh" }}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 34, stiffness: 340 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-2 flex-shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ background: GRAY_LIGHT }}
          />
        </div>

        <div
          className="flex items-center gap-3 px-5 pb-4 flex-shrink-0"
          style={{ borderBottom: `1px solid ${GRAY_LIGHT}` }}
        >
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center font-bold text-[15px]"
            style={{ background: psy.avatarBg, color: CHARCOAL }}
          >
            {psy.avatarText}
          </div>
          <div className="flex-1 min-w-0">
            <p
              className="text-[15px] font-bold leading-tight"
              style={{ color: CHARCOAL }}
            >
              Randevu Al
            </p>
            <p className="text-[12px] mt-0.5" style={{ color: GRAY }}>
              {psy.shortName} · {psy.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ background: GRAY_LIGHT }}
          >
            <X size={16} style={{ color: GRAY }} />
          </button>
        </div>

        {!booked ? (
          <div
            className="flex-1 overflow-y-auto"
            style={{ scrollbarWidth: "none" }}
          >
            <div className="px-5 pt-5">
              <p
                className="text-[11px] font-bold uppercase tracking-widest mb-3"
                style={{ color: GRAY }}
              >
                Gün Seçin
              </p>
              <div
                className="flex gap-2 overflow-x-auto pb-1"
                style={{ scrollbarWidth: "none" }}
              >
                {DAYS.map((d, i) => {
                  const date = new Date(today);
                  date.setDate(today.getDate() + i);
                  const active = selDay === i;
                  return (
                    <motion.button
                      key={d}
                      type="button"
                      whileTap={{ scale: 0.93 }}
                      onClick={() => {
                        setSelDay(i);
                        setSelTime(null);
                      }}
                      className="flex-shrink-0 flex flex-col items-center gap-1 rounded-2xl px-4 py-2.5 min-w-[54px]"
                      style={{
                        background: active ? TC : GRAY_LIGHT,
                        border: `1.5px solid ${active ? TC : "hsl(220,10%,88%)"}`,
                      }}
                    >
                      <span
                        className="text-[11px] font-semibold"
                        style={{
                          color: active ? "rgba(255,255,255,0.75)" : GRAY,
                        }}
                      >
                        {d}
                      </span>
                      <span
                        className="text-[17px] font-bold"
                        style={{ color: active ? WHITE : CHARCOAL }}
                      >
                        {date.getDate()}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="px-5 pt-5">
              <p
                className="text-[11px] font-bold uppercase tracking-widest mb-3"
                style={{ color: GRAY }}
              >
                Saat Seçin
              </p>
              <div className="grid grid-cols-3 gap-2">
                {TIMES.map((t) => {
                  const active = selTime === t;
                  return (
                    <motion.button
                      key={t}
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => setSelTime(t)}
                      className="rounded-2xl py-3 text-[14px] font-bold"
                      style={{
                        background: active ? TC_LIGHT : GRAY_LIGHT,
                        border: `1.5px solid ${active ? TC : "hsl(220,10%,89%)"}`,
                        color: active ? TC : CHARCOAL,
                      }}
                    >
                      {t}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="px-5 pt-5 pb-8">
              <p
                className="text-[11px] font-bold uppercase tracking-widest mb-3"
                style={{ color: GRAY }}
              >
                Seans Türü
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {SESSION_TYPES.map(({ label, icon }) => {
                  const active = selSession === label;
                  return (
                    <motion.button
                      key={label}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setSelSession(label)}
                      className="rounded-2xl py-3.5 flex items-center justify-center gap-2"
                      style={{
                        background: active ? TC_LIGHT : GRAY_LIGHT,
                        border: `1.5px solid ${active ? TC : "hsl(220,10%,89%)"}`,
                      }}
                    >
                      <span className="text-lg">{icon}</span>
                      <span
                        className="text-[14px] font-bold"
                        style={{ color: active ? TC : CHARCOAL }}
                      >
                        {label}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center px-8 py-10 gap-4">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", delay: 0.08 }}
              className="w-20 h-20 rounded-full flex items-center justify-center"
              style={{ background: TC_LIGHT }}
            >
              <CheckCircle size={44} weight="fill" style={{ color: TC }} />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="flex flex-col items-center gap-2 text-center"
            >
              <p className="text-[22px] font-bold" style={{ color: CHARCOAL }}>
                Randevu Oluşturuldu!
              </p>
              <p
                className="text-[14px] leading-relaxed"
                style={{ color: GRAY }}
              >
                {DAYS[selDay]} günü {selTime} seansınız onaylandı. İyi
                görüşmeler!
              </p>
            </motion.div>
          </div>
        )}

        <div
          className="px-5 pb-8 pt-2 flex-shrink-0"
          style={{ borderTop: `1px solid ${GRAY_LIGHT}` }}
        >
          {!booked ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={!selTime}
              onClick={() => setBooked(true)}
              className="w-full rounded-2xl py-4 text-[16px] font-bold"
              style={{
                background: selTime ? TC : "hsl(220,10%,88%)",
                color: selTime ? WHITE : GRAY,
                boxShadow: selTime ? `0 8px 24px rgba(205,94,60,0.28)` : "none",
                transition: "all 0.2s",
              }}
            >
              Randevuyu Onayla
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onClose}
              className="w-full rounded-2xl py-4 text-[16px] font-bold text-white"
              style={{
                background: TC,
                boxShadow: `0 8px 24px rgba(205,94,60,0.28)`,
              }}
            >
              Harika, Tamam!
            </motion.button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

function ProfileSheet({
  psy,
  onClose,
  onBook,
}: {
  psy: Psychologist;
  onClose: () => void;
  onBook: () => void;
}) {
  return (
    <motion.div
      className="absolute inset-0 z-[90] flex flex-col justify-end"
      style={{ background: "rgba(15,12,22,0.55)", backdropFilter: "blur(4px)" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="rounded-t-[28px] flex flex-col overflow-hidden"
        style={{ background: WHITE, maxHeight: "92vh" }}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 34, stiffness: 340 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ background: GRAY_LIGHT }}
          />
        </div>

        <div
          className="flex-1 overflow-y-auto"
          style={{ scrollbarWidth: "none" }}
        >
          <div
            className="flex flex-col items-center px-5 pt-4 pb-6"
            style={{ borderBottom: `1px solid ${GRAY_LIGHT}` }}
          >
            <div
              className="w-[76px] h-[76px] rounded-3xl flex items-center justify-center text-[26px] font-bold mb-3 shadow-sm"
              style={{ background: psy.avatarBg, color: CHARCOAL }}
            >
              {psy.avatarText}
            </div>
            <p
              className="text-[19px] font-bold text-center leading-tight"
              style={{ color: CHARCOAL }}
            >
              {psy.name}
            </p>
            <p className="text-[13px] mt-1" style={{ color: GRAY }}>
              {psy.title}
            </p>
            <div className="flex items-center gap-1.5 mt-2.5">
              <Star size={14} weight="fill" style={{ color: AMBER }} />
              <span
                className="text-[15px] font-bold"
                style={{ color: CHARCOAL }}
              >
                {psy.rating}
              </span>
              <span className="text-[13px]" style={{ color: GRAY }}>
                ({psy.reviews} değerlendirme)
              </span>
            </div>
          </div>

          <div
            className="grid grid-cols-3"
            style={{ borderBottom: `1px solid ${GRAY_LIGHT}` }}
          >
            {[
              { label: "Deneyim", val: `${psy.years} yıl` },
              { label: "Danışan", val: `${psy.reviews}+` },
              { label: "Puan", val: `${psy.rating}` },
            ].map((s, i) => (
              <div
                key={s.label}
                className="flex flex-col items-center py-4 gap-0.5"
                style={{
                  borderRight: i < 2 ? `1px solid ${GRAY_LIGHT}` : "none",
                }}
              >
                <span className="text-[19px] font-bold" style={{ color: TC }}>
                  {s.val}
                </span>
                <span className="text-[11px]" style={{ color: GRAY }}>
                  {s.label}
                </span>
              </div>
            ))}
          </div>

          <div className="px-5 pt-5 pb-4">
            <p
              className="text-[14px] leading-relaxed rounded-2xl p-4"
              style={{
                color: "hsl(220,8%,34%)",
                background: BG,
                border: `1px solid hsl(220,12%,92%)`,
                fontStyle: "italic",
              }}
            >
              &#8220;{psy.tagline}&#8221;
            </p>
          </div>

          <div className="px-5 pb-4">
            <p
              className="text-[11px] font-bold uppercase tracking-widest mb-3"
              style={{ color: GRAY }}
            >
              Uzmanlık Alanları
            </p>
            <div className="flex flex-wrap gap-2">
              {psy.expertise.split(", ").map((e) => (
                <span
                  key={e}
                  className="rounded-full px-3.5 py-1.5 text-[13px] font-medium"
                  style={{
                    background: TC_LIGHT,
                    color: TC,
                    border: `1px solid ${TC_MID}`,
                  }}
                >
                  {e}
                </span>
              ))}
            </div>
          </div>

          <div className="px-5 pb-8">
            <p
              className="text-[11px] font-bold uppercase tracking-widest mb-2"
              style={{ color: GRAY }}
            >
              Uygunluk Durumu
            </p>
            <div
              className="rounded-2xl p-3.5 flex items-center gap-3"
              style={{
                background: psy.available ? "hsl(152,40%,96%)" : GRAY_LIGHT,
                border: `1px solid ${psy.available ? "hsl(152,40%,82%)" : "hsl(220,10%,88%)"}`,
              }}
            >
              <div
                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{
                  background: psy.available ? "hsl(152,50%,44%)" : GRAY,
                }}
              />
              <p
                className="text-[13px] font-semibold"
                style={{ color: psy.available ? "hsl(152,50%,28%)" : GRAY }}
              >
                {psy.available
                  ? "Bu hafta müsait randevular mevcut"
                  : "Bu hafta randevu saati bulunmuyor"}
              </p>
            </div>
          </div>
        </div>

        <div
          className="px-5 pb-8 pt-3 flex gap-2.5 flex-shrink-0"
          style={{ borderTop: `1px solid ${GRAY_LIGHT}` }}
        >
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl py-3.5 text-[14px] font-semibold"
            style={{ background: GRAY_LIGHT, color: CHARCOAL }}
          >
            Geri Dön
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onBook}
            className="flex-[2] rounded-2xl py-3.5 text-[14px] font-bold text-white"
            style={{
              background: TC,
              boxShadow: `0 6px 20px rgba(205,94,60,0.28)`,
            }}
          >
            Randevu Al
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function FilterSheet({ onClose }: { onClose: () => void }) {
  const [sessionType, setSessionType] = useState<string[]>([]);
  const [availability, setAvailability] = useState<string[]>([]);
  const [experience, setExperience] = useState<string | null>(null);
  const [rating, setRating] = useState<string | null>(null);
  const [intro, setIntro] = useState(false);

  function toggleArr<T>(arr: T[], val: T): T[] {
    return arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];
  }

  return (
    <motion.div
      className="absolute inset-0 z-[90] flex flex-col justify-end"
      style={{ background: "rgba(15,12,22,0.55)", backdropFilter: "blur(4px)" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="rounded-t-[28px] flex flex-col overflow-hidden"
        style={{ background: WHITE, maxHeight: "88vh" }}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 34, stiffness: 340 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ background: GRAY_LIGHT }}
          />
        </div>
        <div
          className="flex items-center justify-between px-5 py-4 flex-shrink-0"
          style={{ borderBottom: `1px solid ${GRAY_LIGHT}` }}
        >
          <p className="text-[18px] font-bold" style={{ color: CHARCOAL }}>
            Filtrele
          </p>
          <button type="button" onClick={onClose}>
            <X size={20} style={{ color: GRAY }} />
          </button>
        </div>

        <div
          className="flex-1 overflow-y-auto px-5 pt-4 pb-4"
          style={{ scrollbarWidth: "none" }}
        >
          <div className="mb-5">
            <p
              className="text-[12px] font-bold uppercase tracking-widest mb-3"
              style={{ color: GRAY }}
            >
              Görüşme Türü
            </p>
            <div className="flex gap-2 flex-wrap">
              {["Online", "Yüz yüze"].map((opt) => {
                const active = sessionType.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSessionType(toggleArr(sessionType, opt))}
                    className="rounded-full px-4 py-2 text-[13px] font-semibold"
                    style={{
                      background: active ? TC_LIGHT : GRAY_LIGHT,
                      color: active ? TC : CHARCOAL,
                      border: `1.5px solid ${active ? TC : "hsl(220,10%,88%)"}`,
                    }}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mb-5">
            <p
              className="text-[12px] font-bold uppercase tracking-widest mb-3"
              style={{ color: GRAY }}
            >
              Uygunluk
            </p>
            <div className="flex gap-2 flex-wrap">
              {["Bugün müsait", "Bu hafta müsait"].map((opt) => {
                const active = availability.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      setAvailability(toggleArr(availability, opt))
                    }
                    className="rounded-full px-4 py-2 text-[13px] font-semibold"
                    style={{
                      background: active ? TC_LIGHT : GRAY_LIGHT,
                      color: active ? TC : CHARCOAL,
                      border: `1.5px solid ${active ? TC : "hsl(220,10%,88%)"}`,
                    }}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mb-5">
            <p
              className="text-[12px] font-bold uppercase tracking-widest mb-3"
              style={{ color: GRAY }}
            >
              Deneyim
            </p>
            <div className="flex gap-2 flex-wrap">
              {["0–3 yıl", "3–7 yıl", "7+ yıl"].map((opt) => {
                const active = experience === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setExperience(active ? null : opt)}
                    className="rounded-full px-4 py-2 text-[13px] font-semibold"
                    style={{
                      background: active ? TC_LIGHT : GRAY_LIGHT,
                      color: active ? TC : CHARCOAL,
                      border: `1.5px solid ${active ? TC : "hsl(220,10%,88%)"}`,
                    }}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mb-5">
            <p
              className="text-[12px] font-bold uppercase tracking-widest mb-3"
              style={{ color: GRAY }}
            >
              Puan
            </p>
            <div className="flex gap-2 flex-wrap">
              {["4.5+", "4.8+"].map((opt) => {
                const active = rating === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setRating(active ? null : opt)}
                    className="rounded-full px-4 py-2 text-[13px] font-semibold flex items-center gap-1"
                    style={{
                      background: active ? TC_LIGHT : GRAY_LIGHT,
                      color: active ? TC : CHARCOAL,
                      border: `1.5px solid ${active ? TC : "hsl(220,10%,88%)"}`,
                    }}
                  >
                    <Star size={12} weight="fill" style={{ color: AMBER }} />
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mb-5">
            <button
              type="button"
              onClick={() => setIntro((v) => !v)}
              className="w-full flex items-center justify-between rounded-2xl p-4"
              style={{
                background: intro ? TC_LIGHT : GRAY_LIGHT,
                border: `1.5px solid ${intro ? TC : "hsl(220,10%,88%)"}`,
              }}
            >
              <div>
                <p
                  className="text-[14px] font-bold text-left"
                  style={{ color: CHARCOAL }}
                >
                  Tanışma Seçeneği Var
                </p>
                <p
                  className="text-[12px] mt-0.5 text-left"
                  style={{ color: GRAY }}
                >
                  Yalnızca ilk tanışma seansı olan uzmanlar
                </p>
              </div>
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
                style={{ background: intro ? TC : "hsl(220,10%,82%)" }}
              >
                {intro && (
                  <Check size={13} weight="bold" className="text-white" />
                )}
              </div>
            </button>
          </div>
        </div>

        <div
          className="px-5 pb-8 pt-3 flex gap-2.5 flex-shrink-0"
          style={{ borderTop: `1px solid ${GRAY_LIGHT}` }}
        >
          <button
            type="button"
            onClick={() => {
              setSessionType([]);
              setAvailability([]);
              setExperience(null);
              setRating(null);
              setIntro(false);
            }}
            className="flex-1 rounded-2xl py-3.5 text-[14px] font-semibold"
            style={{ background: GRAY_LIGHT, color: CHARCOAL }}
          >
            Temizle
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onClose}
            className="flex-[2] rounded-2xl py-3.5 text-[14px] font-bold text-white"
            style={{
              background: TC,
              boxShadow: `0 6px 20px rgba(205,94,60,0.28)`,
            }}
          >
            Filtreleri Uygula
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function ExpertCard({
  psy,
  onBook,
  onProfile,
}: {
  psy: Psychologist;
  onBook: () => void;
  onProfile: () => void;
}) {
  const [fav, setFav] = useState(psy.isFavorite ?? false);

  return (
    <motion.div
      layout
      whileTap={{ scale: 0.985 }}
      className="mb-2.5 overflow-hidden"
      style={{
        background: WHITE,
        borderBottom: "1px solid hsl(220,12%,93%)",
      }}
    >
      <div className="py-3.5">
        {/* Top row: avatar + info + fav */}
        <div className="flex items-center gap-3">
          <div
            className="w-[46px] h-[46px] rounded-2xl flex items-center justify-center text-[15px] font-bold flex-shrink-0"
            style={{ background: psy.avatarBg, color: CHARCOAL }}
          >
            {psy.avatarText}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-1">
              <div className="min-w-0">
                <p
                  className="text-[14px] font-bold leading-tight truncate"
                  style={{ color: CHARCOAL }}
                >
                  {psy.name}
                </p>
                <p className="text-[11.5px] mt-0.5" style={{ color: GRAY }}>
                  {psy.expertise}
                </p>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.8 }}
                onClick={() => setFav((v) => !v)}
                className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center"
                style={{ background: fav ? "hsl(350,80%,96%)" : GRAY_LIGHT }}
                aria-label="Favorilere ekle"
              >
                <Heart
                  size={13}
                  weight={fav ? "fill" : "regular"}
                  style={{ color: fav ? "hsl(350,65%,52%)" : GRAY }}
                />
              </motion.button>
            </div>

            {/* Meta row */}
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <div className="flex items-center gap-0.5">
                <Star size={11} weight="fill" style={{ color: AMBER }} />
                <span
                  className="text-[12px] font-bold"
                  style={{ color: CHARCOAL }}
                >
                  {psy.rating}
                </span>
              </div>
              <span style={{ color: "hsl(220,10%,82%)", fontSize: 6 }}>●</span>
              <span className="text-[11.5px]" style={{ color: GRAY }}>
                {psy.years} yıl
              </span>
              <span style={{ color: "hsl(220,10%,82%)", fontSize: 6 }}>●</span>
              <div className="flex items-center gap-1">
                <div
                  className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                  style={{
                    background: psy.available ? "hsl(152,50%,44%)" : GRAY,
                  }}
                />
                <span
                  className="text-[11.5px] font-medium"
                  style={{ color: psy.available ? "hsl(152,50%,36%)" : GRAY }}
                >
                  {psy.availableText}
                </span>
              </div>
              {psy.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                  style={{
                    background: TC_LIGHT,
                    color: TC,
                    border: `1px solid ${TC_MID}`,
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* CTA row */}
        <div className="flex gap-2 mt-3">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={onBook}
            className="flex-[3] rounded-xl py-2 text-[13px] font-bold text-white"
            style={{
              background: TC,
              boxShadow: `0 3px 12px rgba(205,94,60,0.22)`,
            }}
          >
            Randevu Al
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={onProfile}
            className="flex-[2] rounded-xl py-2 text-[13px] font-semibold"
            style={{
              background: GRAY_LIGHT,
              color: CHARCOAL,
              border: "1px solid hsl(220,10%,88%)",
            }}
          >
            Profili İncele
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}

function FavoriteCard({
  psy,
  onBook,
}: {
  psy: Psychologist;
  onBook: () => void;
}) {
  return (
    <motion.div
      whileTap={{ scale: 0.97 }}
      className="flex-shrink-0 rounded-2xl p-3 flex flex-col gap-1.5"
      style={{
        background: WHITE,
        border: "1px solid hsl(220,12%,92%)",
        width: 148,
      }}
    >
      <div className="flex items-center justify-between">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[13px] font-bold"
          style={{ background: psy.avatarBg, color: CHARCOAL }}
        >
          {psy.avatarText}
        </div>
        <div className="flex items-center gap-0.5">
          <Star size={10} weight="fill" style={{ color: AMBER }} />
          <span className="text-[11.5px] font-bold" style={{ color: CHARCOAL }}>
            {psy.rating}
          </span>
        </div>
      </div>
      <div>
        <p
          className="text-[12.5px] font-bold leading-tight"
          style={{ color: CHARCOAL }}
        >
          {psy.shortName}
        </p>
        <p
          className="text-[10.5px] mt-0.5 leading-snug"
          style={{ color: GRAY }}
        >
          {psy.expertise.split(",")[0]}
        </p>
      </div>
      <div className="flex items-center gap-1">
        <div
          className="w-1.5 h-1.5 rounded-full flex-shrink-0"
          style={{ background: psy.available ? "hsl(152,50%,44%)" : GRAY }}
        />
        <span
          className="text-[10.5px] font-medium"
          style={{ color: psy.available ? "hsl(152,50%,36%)" : GRAY }}
        >
          {psy.availableText}
        </span>
      </div>
      <motion.button
        type="button"
        whileTap={{ scale: 0.94 }}
        onClick={onBook}
        className="w-full rounded-lg py-1.5 text-[11.5px] font-bold text-white mt-0.5"
        style={{ background: TC }}
      >
        Randevu Al
      </motion.button>
    </motion.div>
  );
}

function PsychologistTab() {
  const [search, setSearch] = useState("");
  const [activeChip, setActiveChip] = useState<string | null>(null);
  const [bookTarget, setBookTarget] = useState<Psychologist | null>(null);
  const [profileTarget, setProfileTarget] = useState<Psychologist | null>(null);
  const [showFilter, setShowFilter] = useState(false);
  const [showExpertProfile, setShowExpertProfile] = useState(false);

  const favorites = PSYCHOLOGISTS.filter((p) => p.isFavorite);

  const filtered = PSYCHOLOGISTS.filter((p) => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.expertise.toLowerCase().includes(q) ||
      p.tagline.toLowerCase().includes(q);
    const matchChip =
      !activeChip ||
      p.tags.some((t) => t.toLowerCase().includes(activeChip.toLowerCase())) ||
      p.expertise.toLowerCase().includes(activeChip.toLowerCase()) ||
      p.availableText.toLowerCase().includes(activeChip.toLowerCase()) ||
      p.sessionType.toLowerCase().includes(activeChip.toLowerCase());
    return matchSearch && matchChip;
  });

  const mainList = filtered.filter((p) => !p.isFavorite);

  return (
    <>
      <AnimatePresence>
        {showExpertProfile && (
          <motion.div
            key="expert-profile"
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ duration: 0.26, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-[80]"
          >
            <ExpertProfileScreen onClose={() => setShowExpertProfile(false)} />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="pb-28">
        {!search && !activeChip && (
          <div
            className="mx-4 mt-4 mb-5 rounded-3xl overflow-hidden"
            style={{
              background: `linear-gradient(130deg, hsl(17,68%,95%) 0%, hsl(36,55%,92%) 55%, hsl(17,60%,90%) 100%)`,
              border: `1px solid ${TC_MID}`,
              boxShadow: `0 4px 22px rgba(205,94,60,0.10)`,
            }}
          >
            <div className="p-5 flex items-start gap-4">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-md"
                style={{
                  background: `linear-gradient(135deg, ${TC}, hsl(24,78%,54%))`,
                  boxShadow: `0 6px 18px rgba(205,94,60,0.32)`,
                }}
              >
                <HandHeart size={26} weight="duotone" className="text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p
                  className="text-[16px] font-bold leading-tight"
                  style={{ color: CHARCOAL }}
                >
                  Hangi destek sana uygun?
                </p>
                <p
                  className="text-[13px] mt-1.5 leading-relaxed"
                  style={{ color: "hsl(220,8%,38%)" }}
                >
                  Kısa birkaç soruyla ihtiyacına en yakın uzmanlık alanını
                  birlikte bulalım.
                </p>
                <div className="flex items-center gap-2 mt-3.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    className="rounded-xl px-4 py-2 text-[13px] font-bold text-white"
                    style={{
                      background: TC,
                      boxShadow: `0 4px 14px rgba(205,94,60,0.32)`,
                    }}
                  >
                    Bana Yol Göster
                  </motion.button>
                  <button
                    type="button"
                    className="rounded-xl px-4 py-2 text-[13px] font-semibold"
                    style={{
                      color: TC,
                      border: `1px solid ${TC_MID}`,
                      background: "rgba(255,255,255,0.65)",
                    }}
                  >
                    Uzmanları Keşfet
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="px-4 flex gap-2 mb-3">
          <div
            className="flex-1 flex items-center gap-2.5 rounded-2xl px-3.5 h-12"
            style={{
              background: WHITE,
              border: "1px solid hsl(220,12%,90%)",
              boxShadow: "0 1px 8px rgba(0,0,0,0.05)",
            }}
          >
            <MagnifyingGlass
              size={17}
              weight="regular"
              style={{ color: GRAY, flexShrink: 0 }}
            />
            <input
              type="text"
              placeholder="Uzman, konu veya terapi türü ara"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 text-[14px] bg-transparent outline-none placeholder:text-neutral-400"
              style={{ color: CHARCOAL, fontFamily: "var(--font-sans)" }}
            />
            {search && (
              <button type="button" onClick={() => setSearch("")}>
                <X size={15} style={{ color: GRAY }} />
              </button>
            )}
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => setShowFilter(true)}
            className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
            style={{
              background: WHITE,
              border: "1px solid hsl(220,12%,90%)",
              boxShadow: "0 1px 8px rgba(0,0,0,0.05)",
            }}
          >
            <SlidersHorizontal
              size={19}
              weight="regular"
              style={{ color: CHARCOAL }}
            />
          </motion.button>
        </div>

        <div
          className="flex gap-2 px-4 pb-4 overflow-x-auto"
          style={{ scrollbarWidth: "none" }}
        >
          {CATEGORY_CHIPS.map(({ label, icon }) => {
            const active = activeChip === label;
            return (
              <motion.button
                key={label}
                type="button"
                whileTap={{ scale: 0.93 }}
                onClick={() => setActiveChip(active ? null : label)}
                className="flex-shrink-0 flex items-center gap-1.5 rounded-full px-3.5 py-[9px] text-[13px] font-semibold"
                style={{
                  background: active ? TC : WHITE,
                  color: active ? WHITE : "hsl(220,8%,36%)",
                  border: active
                    ? `1.5px solid ${TC}`
                    : "1.5px solid hsl(220,12%,90%)",
                  boxShadow: active
                    ? `0 3px 12px rgba(205,94,60,0.22)`
                    : "none",
                  transition: "all 0.16s ease",
                }}
              >
                <span className="text-[13px]">{icon}</span>
                <span>{label}</span>
              </motion.button>
            );
          })}
        </div>

        {favorites.length > 0 && !search && !activeChip && (
          <div className="mb-6">
            <div className="flex items-center justify-between px-4 mb-3">
              <div className="flex items-center gap-2">
                <div
                  className="w-6 h-6 rounded-full flex items-center justify-center"
                  style={{ background: TC_LIGHT }}
                >
                  <Sparkle size={12} weight="fill" style={{ color: TC }} />
                </div>
                <p
                  className="text-[14px] font-bold"
                  style={{ color: CHARCOAL }}
                >
                  Senin İçin Öne Çıkanlar
                </p>
              </div>
              <button
                type="button"
                className="text-[12.5px] font-semibold"
                style={{ color: TC }}
              >
                Tümünü Gör
              </button>
            </div>
            <div
              className="flex gap-3 px-4 overflow-x-auto pb-1"
              style={{ scrollbarWidth: "none" }}
            >
              {favorites.map((p) => (
                <FavoriteCard
                  key={p.id}
                  psy={p}
                  onBook={() => {
                    if (p.id === "1") {
                      setShowExpertProfile(true);
                    } else {
                      setBookTarget(p);
                    }
                  }}
                />
              ))}
              <div
                className="flex-shrink-0 rounded-3xl p-3.5 flex flex-col items-center justify-center gap-2"
                style={{
                  background: `linear-gradient(135deg, ${TC_LIGHT}, hsl(36,55%,94%))`,
                  border: `1.5px dashed ${TC_MID}`,
                  width: 140,
                  minHeight: 160,
                }}
              >
                <Heart size={22} weight="duotone" style={{ color: TC }} />
                <p
                  className="text-[12px] font-semibold text-center leading-snug"
                  style={{ color: TC }}
                >
                  Favori uzman ekle
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="px-4">
          <div className="flex items-center justify-between mb-3">
            <p
              className="text-[13px] font-bold uppercase tracking-widest"
              style={{ color: GRAY }}
            >
              {search || activeChip ? "Arama Sonuçları" : "Tüm Uzmanlar"}
            </p>
            <p className="text-[12.5px]" style={{ color: GRAY }}>
              {filtered.length} uzman
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center py-16 gap-4">
              <div
                className="w-16 h-16 rounded-3xl flex items-center justify-center"
                style={{ background: TC_LIGHT }}
              >
                <MagnifyingGlass size={28} style={{ color: TC }} />
              </div>
              <p className="text-[17px] font-bold" style={{ color: CHARCOAL }}>
                Sonuç bulunamadı
              </p>
              <p
                className="text-[13px] text-center max-w-[240px] leading-relaxed"
                style={{ color: GRAY }}
              >
                Farklı bir konu, uzmanlık alanı veya isim deneyebilirsin.
              </p>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  setSearch("");
                  setActiveChip(null);
                }}
                className="rounded-full px-6 py-2.5 text-[13px] font-bold text-white mt-1"
                style={{ background: TC }}
              >
                Filtreleri Temizle
              </motion.button>
            </div>
          ) : (
            <>
              {(search || activeChip) &&
                filtered
                  .filter((p) => p.isFavorite)
                  .map((p) => (
                    <ExpertCard
                      key={p.id}
                      psy={p}
                      onBook={() => setBookTarget(p)}
                      onProfile={() => setProfileTarget(p)}
                    />
                  ))}
              {mainList.map((p) => (
                <ExpertCard
                  key={p.id}
                  psy={p}
                  onBook={() => setBookTarget(p)}
                  onProfile={() => {
                    if (p.id === "1") {
                      setShowExpertProfile(true);
                    } else {
                      setProfileTarget(p);
                    }
                  }}
                />
              ))}
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {bookTarget && (
          <AppointmentSheet
            psy={bookTarget}
            onClose={() => setBookTarget(null)}
          />
        )}
        {profileTarget && (
          <ProfileSheet
            psy={profileTarget}
            onClose={() => setProfileTarget(null)}
            onBook={() => {
              const p = profileTarget;
              setProfileTarget(null);
              setBookTarget(p);
            }}
          />
        )}
        {showFilter && <FilterSheet onClose={() => setShowFilter(false)} />}
      </AnimatePresence>
    </>
  );
}

function TeklifVerTab() {
  const [step, setStep] = useState<"idle" | "form" | "sent">("idle");

  if (step === "sent") {
    return (
      <div className="flex flex-col items-center justify-center px-8 py-20 gap-5">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", delay: 0.05 }}
          className="w-20 h-20 rounded-full flex items-center justify-center"
          style={{ background: TC_LIGHT }}
        >
          <CheckCircle size={44} weight="fill" style={{ color: TC }} />
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="flex flex-col items-center gap-2 text-center"
        >
          <p className="text-[22px] font-bold" style={{ color: CHARCOAL }}>
            Teklif İsteğin Gönderildi!
          </p>
          <p
            className="text-[14px] leading-relaxed max-w-[262px]"
            style={{ color: GRAY }}
          >
            Uygun uzmanlar 24 saat içinde sana ulaşacak. Teklifler burada
            görünecek.
          </p>
        </motion.div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => setStep("idle")}
          className="rounded-2xl px-8 py-3.5 text-[15px] font-bold text-white"
          style={{
            background: TC,
            boxShadow: `0 6px 22px rgba(205,94,60,0.28)`,
          }}
        >
          Yeni Teklif Al
        </motion.button>
      </div>
    );
  }

  if (step === "form") {
    return (
      <div className="px-4 pt-6 pb-28">
        <div className="mb-6">
          <p
            className="text-[22px] font-bold mb-1.5"
            style={{ color: CHARCOAL }}
          >
            İhtiyacını Anlat
          </p>
          <p className="text-[14px] leading-relaxed" style={{ color: GRAY }}>
            Seni anlayan uzmanlara kısaca nasıl hissettiğini anlat. Her şey
            gizli kalır.
          </p>
        </div>

        {[
          {
            label: "Hangi konuyu konuşmak istiyorsun?",
            placeholder: "Örn: Kaygı, ilişki sorunları, iş stresi...",
            rows: 3,
          },
          {
            label: "Daha önce terapi aldın mı?",
            placeholder: "Evet / Hayır ve kısaca deneyimin...",
            rows: 2,
          },
        ].map(({ label, placeholder, rows }) => (
          <div
            key={label}
            className="mb-3.5 rounded-3xl p-4"
            style={{
              background: WHITE,
              border: "1px solid hsl(220,12%,92%)",
              boxShadow: "0 1px 8px rgba(0,0,0,0.04)",
            }}
          >
            <p
              className="text-[13px] font-bold mb-2.5"
              style={{ color: CHARCOAL }}
            >
              {label}
            </p>
            <textarea
              rows={rows}
              placeholder={placeholder}
              className="w-full text-[14px] bg-transparent resize-none outline-none placeholder:text-neutral-400 leading-relaxed"
              style={{ color: CHARCOAL, fontFamily: "var(--font-sans)" }}
            />
          </div>
        ))}

        <div
          className="mb-5 rounded-3xl p-4"
          style={{
            background: WHITE,
            border: "1px solid hsl(220,12%,92%)",
            boxShadow: "0 1px 8px rgba(0,0,0,0.04)",
          }}
        >
          <p className="text-[13px] font-bold mb-3" style={{ color: CHARCOAL }}>
            Tercih ettiğin görüşme türü
          </p>
          <div className="flex gap-2">
            {["Online", "Yüz Yüze", "Fark etmez"].map((opt) => (
              <button
                key={opt}
                type="button"
                className="flex-1 rounded-2xl py-2.5 text-[12px] font-semibold"
                style={{
                  background: TC_LIGHT,
                  color: TC,
                  border: `1px solid ${TC_MID}`,
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => setStep("sent")}
          className="w-full rounded-2xl py-4 text-[16px] font-bold text-white"
          style={{
            background: TC,
            boxShadow: `0 6px 22px rgba(205,94,60,0.28)`,
          }}
        >
          Teklif Oluştur
        </motion.button>
        <button
          type="button"
          onClick={() => setStep("idle")}
          className="w-full py-3 text-[14px] font-semibold text-center mt-1"
          style={{ color: GRAY }}
        >
          Geri Dön
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center px-6 pt-12 pb-28 gap-7">
      <div
        className="w-24 h-24 rounded-3xl flex items-center justify-center"
        style={{
          background: `linear-gradient(135deg, ${TC_LIGHT}, hsl(36,55%,90%))`,
          border: `1px solid ${TC_MID}`,
        }}
      >
        <HandHeart size={46} weight="duotone" style={{ color: TC }} />
      </div>

      <div className="flex flex-col items-center gap-2.5 text-center">
        <p className="text-[24px] font-bold" style={{ color: CHARCOAL }}>
          İhtiyacını Anlat
        </p>
        <p
          className="text-[14px] leading-relaxed max-w-[280px]"
          style={{ color: GRAY }}
        >
          Kısaca nasıl bir destek aradığını yaz, sana uygun uzmanlardan
          kişiselleştirilmiş dönüş al.
        </p>
      </div>

      <div className="w-full flex flex-col gap-2.5 max-w-[320px]">
        {[
          { icon: "🔒", text: "Cevapların tamamen gizli kalır" },
          { icon: "⚡", text: "24 saat içinde teklifler ulaşır" },
          { icon: "✨", text: "Sana özel uzman önerileri" },
        ].map(({ icon, text }) => (
          <div
            key={text}
            className="flex items-center gap-3 rounded-2xl px-4 py-3.5"
            style={{ background: WHITE, border: "1px solid hsl(220,12%,92%)" }}
          >
            <span className="text-xl flex-shrink-0">{icon}</span>
            <span
              className="text-[13.5px] font-medium"
              style={{ color: "hsl(220,8%,32%)" }}
            >
              {text}
            </span>
          </div>
        ))}
      </div>

      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        onClick={() => setStep("form")}
        className="w-full rounded-2xl py-4 text-[16px] font-bold text-white max-w-[320px]"
        style={{ background: TC, boxShadow: `0 6px 22px rgba(205,94,60,0.28)` }}
      >
        Teklif Oluştur
      </motion.button>
    </div>
  );
}

const HOMEWORK = [
  {
    id: "hw1",
    title: "Duygu Günlüğü",
    from: "Uzm. Psk. Abdurrahman İslamoğlu",
    due: "Bu hafta",
    status: "devam" as const,
    desc: "Her gün 5 dakika, o günün en baskın duygusunu yaz. Yargılama olmadan, sadece hisset ve yaz.",
    tag: "Günlük",
    avatarBg: TC_LIGHT,
    iconColor: TC,
  },
  {
    id: "hw2",
    title: "Nefes Egzersizi",
    from: "Uzm. Psk. Abdurrahman İslamoğlu",
    due: "Bugün",
    status: "bekliyor" as const,
    desc: "4-7-8 nefes tekniğini sabah ve akşam 3 kez uygula.",
    tag: "Egzersiz",
    avatarBg: "hsl(210,55%,94%)",
    iconColor: "hsl(210,60%,46%)",
  },
  {
    id: "hw3",
    title: "Kaygı Tetikleyicileri",
    from: "Uzm. Psk. Abdurrahman İslamoğlu",
    due: "2 gün önce",
    status: "tamamlandi" as const,
    desc: "Geçen hafta seni kaygılandıran 3 durumu listele ve duygunu değerlendir.",
    tag: "Analiz",
    avatarBg: "hsl(152,40%,93%)",
    iconColor: "hsl(152,50%,38%)",
  },
];

const STATUS_LABELS: Record<string, string> = {
  devam: "Devam Ediyor",
  bekliyor: "Bekliyor",
  tamamlandi: "Tamamlandı",
};
const STATUS_COLOR: Record<string, string> = {
  devam: TC,
  bekliyor: "hsl(38,65%,42%)",
  tamamlandi: "hsl(152,50%,38%)",
};
const STATUS_BG: Record<string, string> = {
  devam: TC_LIGHT,
  bekliyor: "hsl(38,70%,94%)",
  tamamlandi: "hsl(152,40%,93%)",
};

function OdevlerimTab() {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="px-4 pt-5 pb-28">
      <div
        className="mb-5 rounded-3xl p-4 flex items-center gap-3.5"
        style={{
          background: `linear-gradient(130deg, hsl(17,68%,96%), hsl(36,55%,93%))`,
          border: `1px solid ${TC_MID}`,
        }}
      >
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-sm"
          style={{
            background: `linear-gradient(135deg, ${TC}, hsl(24,78%,54%))`,
            boxShadow: `0 4px 14px rgba(205,94,60,0.32)`,
          }}
        >
          <CalendarBlank size={22} weight="duotone" className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p
            className="text-[11px] font-bold uppercase tracking-widest mb-0.5"
            style={{ color: TC }}
          >
            Yaklaşan Seans
          </p>
          <p
            className="text-[14px] font-bold leading-tight"
            style={{ color: CHARCOAL }}
          >
            Uzm. Psk. Abdurrahman İslamoğlu
          </p>
          <p className="text-[12px] mt-0.5" style={{ color: GRAY }}>
            Perşembe, 15:00 · Online
          </p>
        </div>
        <button
          type="button"
          className="flex-shrink-0 rounded-full px-3 py-1.5 text-[12px] font-bold text-white"
          style={{ background: TC }}
        >
          Detay
        </button>
      </div>

      <div className="flex items-center justify-between mb-4">
        <p
          className="text-[12px] font-bold uppercase tracking-widest"
          style={{ color: GRAY }}
        >
          Aktif Ödevler
        </p>
        <span className="text-[12px]" style={{ color: GRAY }}>
          {HOMEWORK.filter((h) => h.status !== "tamamlandi").length} ödev
        </span>
      </div>

      {HOMEWORK.filter((h) => h.status !== "tamamlandi").map((hw) => (
        <motion.div
          key={hw.id}
          layout
          className="rounded-3xl mb-3 overflow-hidden"
          style={{
            background: WHITE,
            border: "1px solid hsl(220,12%,92%)",
            boxShadow: "0 2px 12px rgba(0,0,0,0.05)",
          }}
        >
          <button
            type="button"
            className="w-full flex items-center gap-3.5 p-4"
            onClick={() => setExpanded(expanded === hw.id ? null : hw.id)}
          >
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{ background: hw.avatarBg }}
            >
              <BookOpen
                size={20}
                weight="duotone"
                style={{ color: hw.iconColor }}
              />
            </div>
            <div className="flex-1 text-left min-w-0">
              <p
                className="text-[15px] font-bold leading-tight"
                style={{ color: CHARCOAL }}
              >
                {hw.title}
              </p>
              <p className="text-[12px] mt-0.5" style={{ color: GRAY }}>
                {hw.due}
              </p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span
                className="rounded-full px-2.5 py-1 text-[11.5px] font-bold"
                style={{
                  background: STATUS_BG[hw.status],
                  color: STATUS_COLOR[hw.status],
                }}
              >
                {STATUS_LABELS[hw.status]}
              </span>
              <motion.div
                animate={{ rotate: expanded === hw.id ? 90 : 0 }}
                transition={{ duration: 0.2 }}
              >
                <CaretRight size={15} style={{ color: GRAY }} />
              </motion.div>
            </div>
          </button>

          <AnimatePresence>
            {expanded === hw.id && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22 }}
                style={{ overflow: "hidden" }}
              >
                <div
                  className="px-4 pb-4"
                  style={{ borderTop: `1px solid ${GRAY_LIGHT}` }}
                >
                  <p
                    className="text-[13.5px] leading-relaxed mt-3 mb-3"
                    style={{ color: "hsl(220,8%,36%)" }}
                  >
                    {hw.desc}
                  </p>
                  <div className="flex gap-2">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      className="flex-1 rounded-2xl py-2.5 text-[13px] font-bold text-white"
                      style={{ background: TC }}
                    >
                      Tamamlandı İşaretle
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      className="flex-[1.2] rounded-2xl py-2.5 text-[13px] font-semibold"
                      style={{ background: GRAY_LIGHT, color: CHARCOAL }}
                    >
                      Detaylar
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}

      <div className="mt-5 mb-3 flex items-center justify-between">
        <p
          className="text-[12px] font-bold uppercase tracking-widest"
          style={{ color: GRAY }}
        >
          Tamamlananlar
        </p>
      </div>
      {HOMEWORK.filter((h) => h.status === "tamamlandi").map((hw) => (
        <div
          key={hw.id + "-done"}
          className="rounded-3xl mb-3 p-4 flex items-center gap-3.5"
          style={{
            background: WHITE,
            border: "1px solid hsl(220,12%,93%)",
            opacity: 0.6,
          }}
        >
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
            style={{ background: hw.avatarBg }}
          >
            <Check size={18} weight="bold" style={{ color: hw.iconColor }} />
          </div>
          <div className="flex-1 min-w-0">
            <p
              className="text-[14px] font-bold line-through"
              style={{ color: CHARCOAL }}
            >
              {hw.title}
            </p>
            <p className="text-[12px]" style={{ color: GRAY }}>
              Tamamlandı
            </p>
          </div>
        </div>
      ))}

      <div
        className="mt-4 rounded-3xl p-5 flex flex-col items-center gap-3 text-center"
        style={{
          background: `linear-gradient(135deg, ${TC_LIGHT}, hsl(36,55%,94%))`,
          border: `1px solid ${TC_MID}`,
        }}
      >
        <Brain size={28} weight="duotone" style={{ color: TC }} />
        <p className="text-[14px] font-bold" style={{ color: CHARCOAL }}>
          Daha fazla ödev için randevu al
        </p>
        <p
          className="text-[12.5px] leading-relaxed max-w-[220px]"
          style={{ color: GRAY }}
        >
          Uzmanından kişisel ödevler ve egzersizler al, ilerlemeni takip et.
        </p>
        <button
          type="button"
          className="rounded-xl px-5 py-2.5 text-[13px] font-bold text-white"
          style={{ background: TC }}
        >
          Uzman Bul
        </button>
      </div>
    </div>
  );
}

function BottomNav({ onClose }: { onClose: () => void }) {
  const [active, setActive] = useState("therapy");
  return (
    <nav
      className="safe-bottom sticky bottom-0 z-40 flex items-end justify-around border-t border-neutral-100 bg-white/95 px-3 pt-2 pb-2"
      style={{
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
      }}
    >
      {NAV.map(({ key, label, Icon, isCenter }: any) => {
        const isActive = active === key;
        if (isCenter) {
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setActive(key);
                onClose();
              }}
              aria-label={label}
              className="-mt-6 flex flex-col items-center"
            >
              <motion.div
                whileTap={{ scale: 0.9 }}
                className="flex h-[56px] w-[56px] items-center justify-center rounded-full"
                style={{
                  background: isActive ? "hsl(17,68%,46%)" : TC,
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
            onClick={() => {
              setActive(key);
              if (key !== "therapy") onClose();
            }}
            aria-label={label}
            className="flex flex-col items-center gap-1 px-2 py-1"
          >
            <Icon
              size={22}
              weight={isActive ? "fill" : "regular"}
              style={{ color: isActive ? TC : "hsl(220,8%,56%)" }}
            />
            {isActive && (
              <motion.div
                layoutId="tnav-dot"
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: TC }}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}

export interface TherapyScreenProps {
  onClose: () => void;
}

export function TherapyScreen({ onClose }: TherapyScreenProps) {
  const TABS = ["Psikologlar", "Teklif Ver", "Ödevlerim"] as const;
  type TabT = (typeof TABS)[number];
  const [tab, setTab] = useState<TabT>("Psikologlar");

  const BADGES: Record<string, string | null> = {
    Psikologlar: null,
    "Teklif Ver": "Yeni",
    Ödevlerim: "2",
  };

  return (
    <div
      className="absolute inset-0 flex flex-col"
      style={{ background: BG, fontFamily: "var(--font-sans)" }}
    >
      <StatusBar />

      <div
        className="flex-shrink-0 px-4 pt-2 pb-0"
        style={{
          background: WHITE,
          borderBottom: `1px solid hsl(220,12%,94%)`,
          boxShadow: "0 1px 10px rgba(0,0,0,0.035)",
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div>
              <h1
                className="text-[20px] font-bold tracking-tight leading-tight"
                style={{ color: CHARCOAL }}
              >
                Terapi Merkezi
              </h1>
              <p
                className="text-[12px] mt-0.5 leading-snug"
                style={{ color: "hsl(152,50%,36%)" }}
              >
                <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 mb-[1px] bg-green-500 align-middle" />
                Online uzmanlar şu an müsait
              </p>
            </div>
          </div>
          <div className="flex items-center gap-0.5 border border-neutral-200 rounded-full px-2.5 py-1.5">
            <button
              type="button"
              aria-label="Randevularım"
              className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 transition"
            >
              <CalendarBlank size={20} weight="regular" />
            </button>
          </div>
        </div>

        <div className="flex items-end">
          {TABS.map((t) => {
            const isActive = tab === t;
            const badge = BADGES[t];
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className="flex-1 flex items-center justify-center gap-1.5 py-3 relative text-[14px] font-bold transition"
                style={{ color: isActive ? CHARCOAL : GRAY }}
              >
                <span>{t}</span>
                {badge && (
                  <span
                    className="text-[10px] font-bold rounded-full px-1.5 py-0.5 leading-none"
                    style={{
                      background: isActive ? TC : GRAY_LIGHT,
                      color: isActive ? WHITE : GRAY,
                    }}
                  >
                    {badge}
                  </span>
                )}
                {isActive && (
                  <motion.div
                    layoutId="therapy-tab-line"
                    className="absolute bottom-0 left-4 right-4 h-[2.5px] rounded-full"
                    style={{ background: TC }}
                    transition={{ type: "spring", damping: 32, stiffness: 380 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="flex-1 overflow-y-auto"
        style={{ scrollbarWidth: "none" }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            {tab === "Psikologlar" && <PsychologistTab />}
            {tab === "Teklif Ver" && <TeklifVerTab />}
            {tab === "Ödevlerim" && <OdevlerimTab />}
          </motion.div>
        </AnimatePresence>
      </div>

      <BottomNav onClose={onClose} />
    </div>
  );
}
