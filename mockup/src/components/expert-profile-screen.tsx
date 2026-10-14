import {
  ArrowLeft,
  BookmarkSimple,
  CalendarBlank,
  CaretDown,
  Certificate,
  ChatCircle,
  CheckCircle,
  Ghost,
  GraduationCap,
  Heart,
  House,
  Play,
  Pulse,
  Quotes,
  SealCheck,
  ShareNetwork,
  ShieldCheck,
  Sparkle,
  Star,
  UserCircle,
  Users,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "framer-motion";
import { useRef, useState } from "react";

/* ─────────────────────────────────────────────────────────
   DESIGN TOKENS — mirrors home screen exactly
───────────────────────────────────────────────────────── */
const TC = "hsl(17,68%,52%)";
const TC_LIGHT = "hsl(17,68%,97%)";
const TC_MID = "hsl(17,55%,88%)";
const CHARCOAL = "hsl(220,12%,12%)";
const GRAY = "hsl(220,8%,52%)";
const GRAY_LIGHT = "hsl(220,10%,94%)";
const WHITE = "#ffffff";
const AMBER = "#F59E0B";

/* ─────────────────────────────────────────────────────────
   STATUS BAR — mirrors home Topbar
───────────────────────────────────────────────────────── */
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

/* ─────────────────────────────────────────────────────────
   BOTTOM NAV — exact home-screen structure
───────────────────────────────────────────────────────── */
const NAV_ITEMS = [
  { key: "home", label: "Ana Sayfa", Icon: House },
  { key: "groups", label: "Grup Sohbetleri", Icon: ChatCircle },
  { key: "shadow", label: "Gölge Sohbet", Icon: Ghost, isCenter: true },
  { key: "therapy", label: "Terapi", Icon: Pulse },
  { key: "profile", label: "Profilim", Icon: UserCircle },
] as const;

function BottomNavBar({ onBack }: { onBack: () => void }) {
  return (
    <nav
      aria-label="Ana navigasyon"
      className="safe-bottom flex items-end justify-around border-t border-neutral-100 bg-white px-3 pt-2 pb-2"
      style={{
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
      }}
    >
      {NAV_ITEMS.map(({ key, label, Icon, isCenter }: any) => {
        const isActive = key === "therapy";
        if (isCenter) {
          return (
            <div key={key} className="-mt-6 flex flex-col items-center gap-1">
              <motion.div
                whileTap={{ scale: 0.9 }}
                className="flex h-[56px] w-[56px] items-center justify-center rounded-full shadow-lg"
                style={{
                  background: TC,
                  boxShadow: "0 4px 18px rgba(205,94,60,0.38)",
                }}
              >
                <Icon size={26} weight="fill" className="text-white" />
              </motion.div>
            </div>
          );
        }
        return (
          <button
            key={key}
            type="button"
            onClick={() => (key === "home" ? onBack() : undefined)}
            aria-label={label}
            aria-current={isActive ? "page" : undefined}
            className="flex flex-col items-center gap-1 px-2 py-1"
          >
            <Icon
              size={22}
              weight={isActive ? "fill" : "regular"}
              style={{ color: isActive ? TC : "hsl(220,8%,56%)" }}
            />
          </button>
        );
      })}
    </nav>
  );
}

/* ─────────────────────────────────────────────────────────
   STAR ROW
───────────────────────────────────────────────────────── */
function Stars({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={13}
          weight={i <= Math.round(rating) ? "fill" : "regular"}
          style={{ color: i <= Math.round(rating) ? AMBER : "hsl(220,8%,78%)" }}
        />
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   APPOINTMENT SHEET
───────────────────────────────────────────────────────── */
function AppointmentSheet({ onClose }: { onClose: () => void }) {
  const DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"] as const;
  const TIMES = ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00"];
  const today = new Date();
  const [selDay, setSelDay] = useState(0);
  const [selTime, setSelTime] = useState<string | null>(null);
  const [selSession, setSelSession] = useState("Online");
  const [booked, setBooked] = useState(false);

  return (
    <motion.div
      className="absolute inset-0 z-[95] flex flex-col justify-end"
      style={{ background: "rgba(12,10,20,0.6)", backdropFilter: "blur(6px)" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="rounded-t-[30px] flex flex-col overflow-hidden bg-white"
        style={{ maxHeight: "90vh" }}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 34, stiffness: 340 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
          <div className="w-10 h-1 rounded-full bg-neutral-200" />
        </div>
        <div className="flex items-center justify-between px-5 pb-4 pt-2 flex-shrink-0 border-b border-neutral-100">
          <div>
            <p className="text-[17px] font-bold text-neutral-900">Randevu Al</p>
            <p className="text-[12px] mt-0.5 text-neutral-500">
              Uzm. Psk. Abdurrahman İslamoğlu
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-neutral-100 hover:bg-neutral-200 transition"
          >
            <span className="text-neutral-500 text-[16px] leading-none">✕</span>
          </button>
        </div>

        {!booked ? (
          <div
            className="flex-1 overflow-y-auto"
            style={{ scrollbarWidth: "none" }}
          >
            <div className="px-5 pt-5">
              <p className="text-[11px] font-bold uppercase tracking-widest mb-3 text-neutral-500">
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
              <p className="text-[11px] font-bold uppercase tracking-widest mb-3 text-neutral-500">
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
              <p className="text-[11px] font-bold uppercase tracking-widest mb-3 text-neutral-500">
                Seans Türü
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: "Online", icon: "🖥" },
                  { label: "Yüz Yüze", icon: "🏛" },
                ].map(({ label, icon }) => {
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
              <p className="text-[22px] font-bold text-neutral-900">
                Randevu Oluşturuldu!
              </p>
              <p className="text-[14px] leading-relaxed text-neutral-500">
                Seçtiğiniz seans onaylandı. İyi görüşmeler!
              </p>
            </motion.div>
          </div>
        )}

        <div className="px-5 pb-8 pt-2 flex-shrink-0 border-t border-neutral-100">
          {!booked ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={!selTime}
              onClick={() => setBooked(true)}
              className="w-full rounded-2xl py-4 text-[16px] font-bold transition"
              style={{
                background: selTime ? TC : "hsl(220,10%,88%)",
                color: selTime ? WHITE : GRAY,
                boxShadow: selTime ? `0 8px 24px rgba(205,94,60,0.28)` : "none",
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

/* ─────────────────────────────────────────────────────────
   TABS
───────────────────────────────────────────────────────── */
const TABS = [
  "Hakkında",
  "Uzmanlık",
  "Eğitim",
  "Sertifikalar",
  "Yorumlar",
] as const;
type TabT = (typeof TABS)[number];

/* ─────────────────────────────────────────────────────────
   MAIN SCREEN
───────────────────────────────────────────────────────── */
export interface ExpertProfileScreenProps {
  onClose: () => void;
}

export function ExpertProfileScreen({ onClose }: ExpertProfileScreenProps) {
  const [activeTab, setActiveTab] = useState<TabT>("Hakkında");
  const [saved, setSaved] = useState(false);
  const [showAppt, setShowAppt] = useState(false);
  const [following, setFollowing] = useState(false);
  const tabScrollRef = useRef<HTMLDivElement>(null);

  return (
    <div
      className="absolute inset-0 flex flex-col overflow-hidden bg-white"
      style={{ fontFamily: "var(--font-sans)" }}
    >
      <StatusBar />

      <div className="flex-shrink-0 bg-white border-b border-neutral-100 px-5 py-2 flex items-center justify-between">
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 transition"
          aria-label="Geri"
        >
          <ArrowLeft size={20} weight="bold" />
        </motion.button>

        <span className="text-[16px] font-bold text-neutral-900 tracking-tight">
          Profil
        </span>

        <div className="flex items-center gap-0.5 border border-neutral-200 rounded-full px-2.5 py-1.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={() => setSaved((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-full transition"
            style={{ color: saved ? "hsl(350,65%,52%)" : "hsl(220,8%,44%)" }}
            aria-label="Kaydet"
          >
            <BookmarkSimple size={19} weight={saved ? "fill" : "regular"} />
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 transition"
            aria-label="Paylaş"
          >
            <ShareNetwork size={19} weight="regular" />
          </motion.button>
        </div>
      </div>

      <div
        className="flex-1 overflow-y-auto"
        style={{ scrollbarWidth: "none" }}
      >
        <div className="bg-white px-5 pt-6 pb-4">
          <div className="flex flex-col items-center">
            <div className="relative mb-4">
              <div
                className="w-24 h-24 rounded-full flex items-center justify-center text-[30px] font-black overflow-hidden"
                style={{
                  background: `linear-gradient(145deg, hsl(17,55%,78%), hsl(17,68%,62%))`,
                  color: WHITE,
                  boxShadow: `0 8px 24px rgba(205,94,60,0.26)`,
                  letterSpacing: "-.04em",
                }}
              >
                Aİ
              </div>
              <div
                className="absolute -bottom-1.5 right-0 w-7 h-7 rounded-full flex items-center justify-center bg-white"
                style={{ border: `2px solid ${WHITE}` }}
              >
                <SealCheck size={18} weight="fill" style={{ color: TC }} />
              </div>
            </div>

            <h1 className="text-[21px] font-black text-center leading-tight tracking-tight text-neutral-900">
              Uzm. Psk. Abdurrahman İslamoğlu
            </h1>
            <p className="text-[14px] font-medium text-center mt-1 text-neutral-500">
              @abdurrahmanislamoglu
            </p>
            <p className="text-[13px] font-semibold text-center mt-2" style={{ color: TC }}>
              Klinik Psikolog • Yetişkin
            </p>
            <p className="text-[13px] leading-6 text-center mt-3 text-neutral-500 max-w-[320px]">
              Kaygı, ilişkiler ve duygusal denge üzerine çalışan; güvenli ve yapılandırılmış bir terapi alanı sunan uzman.
            </p>
          </div>
        </div>

        <div className="px-4 pt-1 pb-2 bg-white">
          <div className="flex gap-2.5 mb-3">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setFollowing((v) => !v)}
              className="flex-1 rounded-2xl py-3.5 text-[14px] font-black flex items-center justify-center gap-2 transition"
              style={
                following
                  ? {
                      background: TC_LIGHT,
                      color: TC,
                      border: `1px solid ${TC_MID}`,
                    }
                  : {
                      background: `linear-gradient(135deg, ${TC}, hsl(24,75%,54%))`,
                      color: WHITE,
                      boxShadow: `0 6px 22px rgba(205,94,60,0.28)`,
                    }
              }
            >
              <Heart size={16} weight={following ? "fill" : "regular"} />
              {following ? "Takip Ediliyor" : "Takip Et"}
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              className="flex-1 rounded-2xl py-3.5 text-[14px] font-bold flex items-center justify-center gap-2 bg-white text-neutral-800 border border-neutral-200"
              style={{ boxShadow: "0 2px 10px rgba(0,0,0,0.05)" }}
            >
              <ChatCircle size={16} weight="regular" />
              Mesaj Gönder
            </motion.button>
          </div>

          <div
            className="w-full rounded-3xl overflow-hidden bg-white border border-neutral-100 mb-3"
            style={{ boxShadow: "0 4px 24px rgba(0,0,0,0.06)" }}
          >
            <div className="grid grid-cols-2">
              {[
                { val: "4.9", sub: "Puan (98 yorum)", Icon: Star, iconColor: AMBER },
                { val: "980+", sub: "Başarılı Seans", Icon: CalendarBlank, iconColor: TC },
              ].map((s, i) => (
                <div
                  key={s.sub}
                  className="flex flex-col items-center py-4 gap-1.5"
                  style={{ borderRight: i === 0 ? "1px solid hsl(220,12%,93%)" : "none" }}
                >
                  <s.Icon size={16} weight="fill" style={{ color: s.iconColor }} />
                  <span className="text-[18px] font-black leading-none tracking-tight text-neutral-900">
                    {s.val}
                  </span>
                  <span className="text-[10.5px] font-medium text-center leading-tight px-1 text-neutral-500">
                    {s.sub}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            className="flex items-center gap-2.5 rounded-2xl px-4 py-3 mb-3"
            style={{ background: TC_LIGHT, border: `1px solid ${TC_MID}` }}
          >
            <Sparkle size={14} weight="fill" style={{ color: TC }} />
            <div className="flex-1 min-w-0">
              <span className="text-[13px] font-bold" style={{ color: TC }}>
                Tanışma seansı mevcut
              </span>
              <span className="text-[12px] ml-1.5" style={{ color: "hsl(17,50%,52%)" }}>
                — Ücretsiz 20 dakika
              </span>
            </div>
          </div>
        </div>

        <div className="sticky top-0 z-30 bg-white border-b border-neutral-100">
          <div
            ref={tabScrollRef}
            className="flex overflow-x-auto px-2"
            style={{ scrollbarWidth: "none" }}
          >
            {TABS.map((t) => {
              const isActive = activeTab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setActiveTab(t)}
                  className="flex-shrink-0 relative py-3.5 px-3 text-[14px] font-bold transition mr-1"
                  style={{ color: isActive ? CHARCOAL : GRAY }}
                >
                  {t}
                  {isActive && (
                    <motion.div
                      layoutId="expert-tab-indicator"
                      className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-full"
                      style={{ background: TC }}
                      transition={{
                        type: "spring",
                        damping: 32,
                        stiffness: 400,
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              {activeTab === "Hakkında" && <HakkindaTab />}
              {activeTab === "Uzmanlık" && <UzmanlikTab />}
              {activeTab === "Eğitim" && <EgitimTab />}
              {activeTab === "Sertifikalar" && <SertifikalarTab />}
              {activeTab === "Yorumlar" && <YorumlarTab />}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="px-4 pt-2 pb-6 bg-white">
          <div
            className="rounded-3xl p-5"
            style={{
              background: `linear-gradient(135deg, hsl(17,68%,96%) 0%, hsl(36,50%,94%) 100%)`,
              border: `1px solid ${TC_MID}`,
            }}
          >
            <div className="flex items-center gap-2.5 mb-4">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center"
                style={{ background: TC }}
              >
                <ShieldCheck size={16} weight="fill" className="text-white" />
              </div>
              <p className="text-[15px] font-black text-neutral-900">
                Neden bu uzman?
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              {[
                "8+ yıl profesyonel terapi deneyimi",
                "980+ başarıyla tamamlanan seans",
                "4.9 kullanıcı puanı, 98 değerlendirme",
                "Yetişkin ve çift terapisi uzmanı",
                "Online ve yüz yüze seans seçeneği",
              ].map((item) => (
                <div key={item} className="flex items-center gap-3">
                  <div
                    className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
                    style={{ background: TC }}
                  >
                    <CheckCircle
                      size={12}
                      weight="fill"
                      className="text-white"
                    />
                  </div>
                  <span className="text-[13.5px] font-medium text-neutral-700">
                    {item}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="h-28" />
      </div>

      <div
        className="flex-shrink-0 px-4 pt-3 bg-white border-t border-neutral-100"
        style={{ boxShadow: "0 -4px 24px rgba(0,0,0,0.07)" }}
      >
        <div className="flex items-center gap-3 mb-0">
          <div className="flex flex-col justify-center">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Seans Ücreti
            </span>
            <span className="text-[22px] font-black leading-tight tracking-tight text-neutral-900">
              ₺950
            </span>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => setShowAppt(true)}
            className="flex-1 rounded-2xl py-4 text-[16px] font-black text-white flex items-center justify-center gap-2"
            style={{
              background: `linear-gradient(135deg, ${TC}, hsl(24,75%,54%))`,
              boxShadow: `0 6px 22px rgba(205,94,60,0.36)`,
            }}
          >
            <CalendarBlank size={18} weight="fill" />
            Randevu Al
          </motion.button>
        </div>
        <BottomNavBar onBack={onClose} />
      </div>

      <AnimatePresence>
        {showAppt && <AppointmentSheet onClose={() => setShowAppt(false)} />}
      </AnimatePresence>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   TAB: HAKKINDA
───────────────────────────────────────────────────────── */
function HakkindaTab() {
  const [expanded, setExpanded] = useState(false);
  const fullText =
    "8 yılı aşkın deneyimiyle yetişkin bireyler ve çiftlerle çalışmaktadır. Bilişsel Davranışçı Terapi ve Çift Terapisi alanlarında sertifikaya sahiptir. Danışanlarına empatik, yapılandırılmış ve güven temelli bir çalışma ortamı sunmaktadır. Her bireyin benzersiz olduğuna inanarak kişiselleştirilmiş terapi süreçleri yürütmektedir.";
  const shortText = fullText.slice(0, 140) + "...";

  return (
    <div className="px-4 pt-5 pb-2 flex flex-col gap-4">
      <div
        className="rounded-3xl p-5 bg-white border border-neutral-100"
        style={{ boxShadow: "0 2px 16px rgba(0,0,0,0.05)" }}
      >
        <div className="flex items-center gap-2 mb-3">
          <Quotes size={16} weight="fill" style={{ color: TC }} />
          <span className="text-[12px] font-black uppercase tracking-widest text-neutral-500">
            Hakkında
          </span>
        </div>
        <p className="text-[14.5px] leading-[1.75] text-neutral-700">
          {expanded ? fullText : shortText}
        </p>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1 mt-2.5 text-[13px] font-bold"
          style={{ color: TC }}
        >
          {expanded ? "Daha Az Göster" : "Devamını Oku"}
          <motion.span
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={{ duration: 0.2 }}
          >
            <CaretDown size={13} weight="bold" />
          </motion.span>
        </button>
      </div>

      <div
        className="rounded-3xl p-5 bg-white border border-neutral-100"
        style={{ boxShadow: "0 2px 16px rgba(0,0,0,0.05)" }}
      >
        <p className="text-[12px] font-black uppercase tracking-widest mb-3.5 text-neutral-500">
          Çalışma Yaklaşımı
        </p>
        <div className="flex flex-col gap-3">
          {[
            {
              emoji: "🤝",
              title: "Güven Odaklı",
              desc: "Her seansta güvenli ve yargılamayan bir alan yaratır.",
            },
            {
              emoji: "🧭",
              title: "Yapılandırılmış",
              desc: "Net hedefler ve somut adımlarla ilerleme sağlar.",
            },
            {
              emoji: "💚",
              title: "Empatik",
              desc: "Danışanının duygusal deneyimini tam olarak anlamaya çalışır.",
            },
          ].map(({ emoji, title, desc }) => (
            <div key={title} className="flex items-start gap-3.5">
              <div
                className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 text-[18px]"
                style={{ background: TC_LIGHT, border: `1px solid ${TC_MID}` }}
              >
                {emoji}
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <p className="text-[14px] font-bold leading-tight text-neutral-900">
                  {title}
                </p>
                <p className="text-[12.5px] mt-0.5 leading-relaxed text-neutral-500">
                  {desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div
        className="rounded-3xl p-5 bg-white border border-neutral-100"
        style={{ boxShadow: "0 2px 16px rgba(0,0,0,0.05)" }}
      >
        <div className="flex items-center gap-2 mb-3.5">
          <Users size={15} weight="fill" style={{ color: TC }} />
          <p className="text-[12px] font-black uppercase tracking-widest text-neutral-500">
            Kimlerle Çalışır?
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            "Yetişkinler",
            "Çiftler",
            "Kariyer stresindekiler",
            "Kaygı yaşayanlar",
            "İlişki sorunları olanlar",
            "Özgüven geliştirmek isteyenler",
          ].map((item) => (
            <motion.span
              key={item}
              whileTap={{ scale: 0.94 }}
              className="rounded-full px-3.5 py-1.5 text-[13px] font-semibold bg-neutral-100 text-neutral-700 border border-neutral-200"
            >
              {item}
            </motion.span>
          ))}
        </div>
      </div>

      <div
        className="rounded-3xl overflow-hidden relative"
        style={{
          background: `linear-gradient(135deg, hsl(220,14%,14%) 0%, hsl(220,12%,22%) 100%)`,
          minHeight: 110,
        }}
      >
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            className="w-14 h-14 rounded-full flex items-center justify-center"
            style={{
              background: "rgba(255,255,255,0.18)",
              border: "1.5px solid rgba(255,255,255,0.3)",
              backdropFilter: "blur(8px)",
            }}
          >
            <Play size={22} weight="fill" className="text-white ml-1" />
          </motion.button>
          <p className="text-[13px] font-bold text-white">Tanıtım Videosu</p>
          <p className="text-[11px] text-white/50">2:14 dakika</p>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   TAB: UZMANLIK
───────────────────────────────────────────────────────── */
function UzmanlikTab() {
  const AREAS = [
    { label: "Bilişsel Davranışçı Terapi", emoji: "🧠", level: 95 },
    { label: "Yetişkin Terapisi", emoji: "🌿", level: 90 },
    { label: "Çift Terapisi", emoji: "💑", level: 88 },
    { label: "Kaygı Bozuklukları", emoji: "🌊", level: 85 },
    { label: "İlişki Problemleri", emoji: "🔗", level: 82 },
    { label: "Özgüven Çalışmaları", emoji: "⭐", level: 78 },
  ];
  const TOPICS = [
    "Kaygı",
    "İlişki sorunları",
    "Özgüven",
    "Duygusal denge",
    "İş stresi",
    "Aile dinamikleri",
    "Kendilik algısı",
    "Sınır koyma",
    "Yas",
  ];

  return (
    <div className="px-4 pt-5 pb-2 flex flex-col gap-4">
      <div
        className="rounded-3xl p-5 bg-white border border-neutral-100"
        style={{ boxShadow: "0 2px 16px rgba(0,0,0,0.05)" }}
      >
        <p className="text-[12px] font-black uppercase tracking-widest mb-4 text-neutral-500">
          Uzmanlık Alanları
        </p>
        <div className="flex flex-col gap-4">
          {AREAS.map(({ label, emoji, level }, i) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.06 }}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2.5">
                  <span className="text-[16px]">{emoji}</span>
                  <span className="text-[14px] font-bold text-neutral-900">
                    {label}
                  </span>
                </div>
                <span className="text-[12px] font-bold" style={{ color: TC }}>
                  {level}%
                </span>
              </div>
              <div className="h-2 rounded-full overflow-hidden bg-neutral-100">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${level}%` }}
                  transition={{
                    duration: 0.7,
                    delay: i * 0.08,
                    ease: "easeOut",
                  }}
                  className="h-full rounded-full"
                  style={{
                    background: `linear-gradient(90deg, ${TC}, hsl(24,75%,54%))`,
                  }}
                />
              </div>
            </motion.div>
          ))}
        </div>
      </div>
      <div
        className="rounded-3xl p-5 bg-white border border-neutral-100"
        style={{ boxShadow: "0 2px 16px rgba(0,0,0,0.05)" }}
      >
        <p className="text-[12px] font-black uppercase tracking-widest mb-3.5 text-neutral-500">
          Destek Sunduğu Başlıklar
        </p>
        <div className="flex flex-wrap gap-2">
          {TOPICS.map((t) => (
            <motion.span
              key={t}
              whileTap={{ scale: 0.93 }}
              className="rounded-full px-3.5 py-1.5 text-[13px] font-semibold"
              style={{
                background: TC_LIGHT,
                color: TC,
                border: `1px solid ${TC_MID}`,
              }}
            >
              {t}
            </motion.span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   TAB: EĞİTİM
───────────────────────────────────────────────────────── */
function EgitimTab() {
  const ITEMS = [
    {
      year: "2014 – 2016",
      title: "Klinik Psikoloji Yüksek Lisans",
      place: "Hacettepe Üniversitesi",
      note: "Tez: Bilişsel davranışçı terapi etkinliği",
      icon: "🎓",
    },
    {
      year: "2010 – 2014",
      title: "Psikoloji Lisans",
      place: "Orta Doğu Teknik Üniversitesi",
      note: "Bölüm birincisi",
      icon: "📘",
    },
    {
      year: "2017 – 2018",
      title: "Süpervizyon Eğitimi",
      place: "Türk Psikologlar Derneği",
      note: "Çift terapisi odaklı",
      icon: "🧑‍🏫",
    },
    {
      year: "2019",
      title: "BDT İleri Uygulamalar",
      place: "Beck Institute – Online",
      note: "Uluslararası sertifikalı",
      icon: "🌐",
    },
  ];

  return (
    <div className="px-4 pt-5 pb-2">
      <div
        className="rounded-3xl p-5 bg-white border border-neutral-100"
        style={{ boxShadow: "0 2px 16px rgba(0,0,0,0.05)" }}
      >
        <div className="flex items-center gap-2 mb-5">
          <GraduationCap size={16} weight="fill" style={{ color: TC }} />
          <p className="text-[12px] font-black uppercase tracking-widest text-neutral-500">
            Eğitim Geçmişi
          </p>
        </div>
        <div className="relative">
          <div
            className="absolute left-[19px] top-4 bottom-4 w-[2px] rounded-full"
            style={{
              background: `linear-gradient(to bottom, ${TC}, ${TC_MID})`,
            }}
          />
          <div className="flex flex-col gap-6">
            {ITEMS.map(({ year, title, place, note, icon }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.08 }}
                className="flex items-start gap-4"
              >
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 z-10 text-[18px]"
                  style={{
                    background: TC_LIGHT,
                    border: `2px solid ${TC_MID}`,
                  }}
                >
                  {icon}
                </div>
                <div className="flex-1 min-w-0 pt-0.5">
                  <p
                    className="text-[11px] font-bold uppercase tracking-wider mb-0.5"
                    style={{ color: TC }}
                  >
                    {year}
                  </p>
                  <p className="text-[15px] font-black leading-tight text-neutral-900">
                    {title}
                  </p>
                  <p className="text-[13px] font-semibold mt-0.5 text-neutral-500">
                    {place}
                  </p>
                  <p className="text-[12px] mt-0.5 italic text-neutral-400">
                    {note}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   TAB: SERTİFİKALAR
───────────────────────────────────────────────────────── */
function SertifikalarTab() {
  const CERTS = [
    {
      title: "Bilişsel Davranışçı Terapi",
      issuer: "Beck Institute, Philadelphia",
      year: "2019",
      emoji: "🧠",
    },
    {
      title: "Çift Terapisi Uygulayıcısı",
      issuer: "Türk Psikologlar Derneği",
      year: "2018",
      emoji: "💑",
    },
    {
      title: "Yetişkin Terapisi",
      issuer: "Hacettepe Üniversitesi",
      year: "2016",
      emoji: "🌿",
    },
    {
      title: "Travma Çalışmaları",
      issuer: "EMDR Türkiye Derneği",
      year: "2021",
      emoji: "🌊",
    },
  ];

  return (
    <div className="px-4 pt-5 pb-2 flex flex-col gap-3">
      {CERTS.map(({ title, issuer, year, emoji }, i) => (
        <motion.div
          key={title}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.07 }}
          className="rounded-3xl p-[1.125rem] flex items-center gap-4 bg-white border border-neutral-100"
          style={{ boxShadow: "0 2px 14px rgba(0,0,0,0.05)" }}
        >
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 text-[22px]"
            style={{ background: TC_LIGHT, border: `1px solid ${TC_MID}` }}
          >
            {emoji}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[15px] font-black leading-tight text-neutral-900">
              {title}
            </p>
            <p className="text-[12px] mt-0.5 font-semibold text-neutral-500">
              {issuer}
            </p>
            <div className="flex items-center gap-2 mt-1.5">
              <Certificate size={12} weight="fill" style={{ color: TC }} />
              <span className="text-[11.5px] font-bold" style={{ color: TC }}>
                {year}
              </span>
            </div>
          </div>
          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 bg-neutral-100">
            <SealCheck size={16} weight="fill" style={{ color: TC }} />
          </div>
        </motion.div>
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   TAB: YORUMLAR
───────────────────────────────────────────────────────── */
function YorumlarTab() {
  const REVIEWS = [
    {
      initials: "A.K.",
      name: "Ayşe K.",
      rating: 5,
      date: "2 hafta önce",
      text: "İlk görüşmeden itibaren çok güvende hissettim. Abdurrahman Bey dinlemesini ve doğru soruları sormayı gerçekten biliyor.",
      bg: "hsl(210,55%,90%)",
      color: "hsl(210,55%,40%)",
    },
    {
      initials: "M.T.",
      name: "Mehmet T.",
      rating: 5,
      date: "1 ay önce",
      text: "Anlaşılır, sakin ve çok destekleyici bir yaklaşımı var. Seanslardan sonra gerçekten daha hafif hissediyorum.",
      bg: "hsl(152,40%,88%)",
      color: "hsl(152,50%,36%)",
    },
    {
      initials: "S.Ç.",
      name: "Selin & Emre Ç.",
      rating: 5,
      date: "6 hafta önce",
      text: "Çift terapisi sürecimizde bize gerçekten yardımcı oldu. İletişimimiz inanılmaz derecede gelişti.",
      bg: "hsl(280,35%,88%)",
      color: "hsl(280,40%,42%)",
    },
    {
      initials: "B.D.",
      name: "Büşra D.",
      rating: 4,
      date: "2 ay önce",
      text: "Kaygıyla başa çıkma konusunda çok somut araçlar öğrendim. Sabırlı ve anlayışlı bir terapist.",
      bg: "hsl(38,60%,88%)",
      color: "hsl(38,60%,38%)",
    },
  ];

  return (
    <div className="px-4 pt-5 pb-2">
      <div
        className="rounded-3xl p-5 mb-4 flex items-center gap-5 bg-white border border-neutral-100"
        style={{ boxShadow: "0 2px 16px rgba(0,0,0,0.05)" }}
      >
        <div className="flex flex-col items-center">
          <span className="text-[40px] font-black leading-none tracking-tight text-neutral-900">
            4.9
          </span>
          <Stars rating={4.9} />
          <span className="text-[11px] mt-1 font-medium text-neutral-500">
            98 yorum
          </span>
        </div>
        <div className="flex-1 flex flex-col gap-1.5">
          {[5, 4, 3, 2, 1].map((star) => {
            const pct =
              star === 5
                ? 88
                : star === 4
                  ? 9
                  : star === 3
                    ? 2
                    : star === 2
                      ? 1
                      : 0;
            return (
              <div key={star} className="flex items-center gap-2">
                <span className="text-[11px] font-bold w-3 text-right text-neutral-500">
                  {star}
                </span>
                <Star size={10} weight="fill" style={{ color: AMBER }} />
                <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-neutral-100">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    className="h-full rounded-full"
                    style={{ background: AMBER }}
                  />
                </div>
                <span className="text-[11px] w-6 text-neutral-500">{pct}%</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {REVIEWS.map(({ initials, name, rating, date, text, bg, color }, i) => (
          <motion.div
            key={name}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07 }}
            className="rounded-3xl p-5 bg-white border border-neutral-100"
            style={{ boxShadow: "0 2px 14px rgba(0,0,0,0.05)" }}
          >
            <div className="flex items-center gap-3 mb-3">
              <div
                className="w-10 h-10 rounded-2xl flex items-center justify-center text-[14px] font-black flex-shrink-0"
                style={{ background: bg, color }}
              >
                {initials}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-bold text-neutral-900">{name}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <Stars rating={rating} />
                  <span className="text-[11px] text-neutral-500">{date}</span>
                </div>
              </div>
              <CheckCircle
                size={16}
                weight="fill"
                style={{ color: TC, flexShrink: 0 }}
              />
            </div>
            <p className="text-[13.5px] leading-relaxed text-neutral-600">
              &#8220;{text}&#8221;
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
