import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  User,
  EnvelopeSimple,
  UsersThree,
  UserPlus,
  UserMinus,
  Bookmark,
  Star,
  Lock,
  BellSimple,
  Palette,
  Question,
  FileText,
  Info,
  SignOut,
  CaretRight,
  DiamondsFour,
  CheckCircle,
  ShieldCheck,
  UserCircleMinus,
  Sun,
  Moon,
  DeviceMobile,
  Warning,
} from "@phosphor-icons/react";

/* ── Status bar ── */
function StatusBar() {
  return (
    <div
      className="flex items-center justify-between px-5 py-2 text-neutral-800"
      style={{ fontSize: 13, fontWeight: 600, minHeight: 44 }}
    >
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

/* ── Design tokens ── */
const TC = "hsl(17,68%,52%)"; // terracotta
const TC_LIGHT = "hsl(17,68%,96%)"; // terracotta tint bg
const TC_BORDER = "hsl(17,55%,88%)";
const BEIGE = "hsl(36,55%,96%)"; // blush beige bg for icons
const BEIGE_BORDER = "hsl(36,40%,88%)";
const DANGER = "hsl(0,62%,52%)";
const DANGER_LIGHT = "hsl(0,62%,96%)";
const DANGER_BORDER = "hsl(0,55%,88%)";

/* ── Section label ── */
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="px-5 pt-6 pb-2 text-[11px] font-bold uppercase tracking-[0.12em]"
      style={{ color: "hsl(220,8%,56%)" }}
    >
      {children}
    </p>
  );
}

/* ── Settings Row ── */
type RowVariant = "default" | "danger" | "premium";

interface SettingsRowProps {
  icon: React.ReactNode;
  iconBg?: string;
  iconBorder?: string;
  label: string;
  sublabel?: string;
  rightText?: string;
  variant?: RowVariant;
  showDivider?: boolean;
  onClick?: () => void;
}

function SettingsRow({
  icon,
  iconBg = BEIGE,
  iconBorder = BEIGE_BORDER,
  label,
  sublabel,
  rightText,
  variant = "default",
  showDivider = true,
  onClick,
}: SettingsRowProps) {
  const textColor =
    variant === "danger"
      ? DANGER
      : variant === "premium"
        ? TC
        : "hsl(220,12%,14%)";

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.985, backgroundColor: "hsl(220,12%,98%)" }}
      transition={{ duration: 0.08 }}
      className="w-full flex items-center gap-3.5 px-4 py-3.5 text-left bg-white relative"
    >
      {/* Icon container */}
      <div
        className="flex h-[38px] w-[38px] flex-shrink-0 items-center justify-center rounded-[11px]"
        style={{ background: iconBg, border: `1px solid ${iconBorder}` }}
      >
        {icon}
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <p
          className="text-[15px] font-semibold leading-snug"
          style={{ color: textColor }}
        >
          {label}
        </p>
        {sublabel && (
          <p className="text-[12px] text-neutral-400 mt-0.5 leading-snug">
            {sublabel}
          </p>
        )}
      </div>

      {/* Right content */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {rightText && (
          <span
            className="text-[13px] font-medium"
            style={{ color: "hsl(220,8%,56%)" }}
          >
            {rightText}
          </span>
        )}
        <CaretRight
          size={14}
          weight="bold"
          style={{ color: variant === "danger" ? DANGER : "hsl(220,8%,68%)" }}
        />
      </div>

      {/* Divider */}
      {showDivider && (
        <div
          className="absolute bottom-0 right-0 h-[0.5px]"
          style={{
            left: 56 + 14,
            background: "hsl(220,10%,93%)",
          }}
        />
      )}
    </motion.button>
  );
}

/* ── Settings Card (grouped) ── */
function SettingsCard({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="mx-4 overflow-hidden rounded-[22px]"
      style={{
        background: "white",
        border: "1px solid hsl(220,10%,92%)",
        boxShadow: "0 2px 16px rgba(0,0,0,0.045), 0 0.5px 2px rgba(0,0,0,0.06)",
      }}
    >
      {children}
    </div>
  );
}

/* ── Premium card ── */
function PremiumCard({ isSubscribed }: { isSubscribed: boolean }) {
  return (
    <div className="mx-4">
      <motion.button
        type="button"
        whileTap={{ scale: 0.975 }}
        transition={{ duration: 0.1 }}
        className="w-full overflow-hidden rounded-[22px] relative"
        style={{
          background: isSubscribed
            ? `linear-gradient(130deg, hsl(17,68%,48%) 0%, hsl(36,78%,54%) 60%, hsl(17,68%,42%) 100%)`
            : `linear-gradient(130deg, hsl(17,68%,52%) 0%, hsl(36,78%,58%) 55%, hsl(17,58%,46%) 100%)`,
          boxShadow:
            "0 6px 28px rgba(205,94,60,0.30), 0 1px 4px rgba(205,94,60,0.24)",
        }}
      >
        {/* Gloss overlay */}
        <div
          className="absolute top-0 left-0 right-0 h-[46%] pointer-events-none"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0) 100%)",
            borderRadius: "22px 22px 0 0",
          }}
        />
        {/* Shimmer line */}
        <div
          className="absolute top-0 left-0 right-0 h-[1px] pointer-events-none"
          style={{ background: "rgba(255,255,255,0.38)" }}
        />

        <div className="relative z-10 flex items-center gap-4 px-5 py-4">
          <div
            className="flex h-[46px] w-[46px] flex-shrink-0 items-center justify-center rounded-2xl"
            style={{
              background: "rgba(255,255,255,0.2)",
              border: "1px solid rgba(255,255,255,0.3)",
              backdropFilter: "blur(8px)",
            }}
          >
            {isSubscribed ? (
              <CheckCircle size={24} weight="fill" className="text-white" />
            ) : (
              <DiamondsFour size={24} weight="duotone" className="text-white" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-[16px] font-bold text-white leading-snug">
              {isSubscribed ? "Premium Aktif" : "Abone Ol"}
            </p>
            <p className="text-[12px] text-white/75 mt-0.5 leading-snug">
              {isSubscribed
                ? "Tüm premium özellikler aktif · Yönet"
                : "Duyona Premium ile daha fazlasını keşfet"}
            </p>
          </div>

          <CaretRight
            size={16}
            weight="bold"
            className="text-white/70 flex-shrink-0"
          />
        </div>
      </motion.button>
    </div>
  );
}

/* ── Theme picker sheet ── */
type ThemeOption = "Açık" | "Koyu" | "Sistem";
const THEME_OPTIONS: {
  value: ThemeOption;
  icon: React.ReactNode;
  desc: string;
}[] = [
  {
    value: "Açık",
    icon: <Sun size={20} weight="duotone" style={{ color: TC }} />,
    desc: "Her zaman açık tema",
  },
  {
    value: "Koyu",
    icon: (
      <Moon size={20} weight="duotone" style={{ color: "hsl(250,60%,60%)" }} />
    ),
    desc: "Her zaman koyu tema",
  },
  {
    value: "Sistem",
    icon: (
      <DeviceMobile
        size={20}
        weight="duotone"
        style={{ color: "hsl(220,8%,56%)" }}
      />
    ),
    desc: "Cihaz ayarını takip et",
  },
];

function ThemeSheet({
  current,
  onSelect,
  onClose,
}: {
  current: ThemeOption;
  onSelect: (t: ThemeOption) => void;
  onClose: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] flex items-end"
      style={{ background: "rgba(0,0,0,0.36)" }}
      onClick={onClose}
    >
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 420, damping: 38 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full overflow-hidden"
        style={{
          background: "white",
          borderRadius: "28px 28px 0 0",
          paddingBottom: "env(safe-area-inset-bottom, 24px)",
        }}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-2">
          <div
            className="h-1 w-9 rounded-full"
            style={{ background: "hsl(220,10%,88%)" }}
          />
        </div>
        <p className="text-center text-[17px] font-bold text-neutral-900 pb-4 border-b border-neutral-100">
          Görünüm
        </p>
        <div className="p-4 flex flex-col gap-2">
          {THEME_OPTIONS.map(({ value, icon, desc }) => {
            const isActive = current === value;
            return (
              <motion.button
                key={value}
                type="button"
                whileTap={{ scale: 0.975 }}
                onClick={() => {
                  onSelect(value);
                  onClose();
                }}
                className="flex items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left transition"
                style={{
                  background: isActive ? TC_LIGHT : "hsl(220,12%,97%)",
                  border: `1px solid ${isActive ? TC_BORDER : "hsl(220,10%,92%)"}`,
                }}
              >
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{
                    background: isActive ? "rgba(205,94,60,0.12)" : BEIGE,
                    border: `1px solid ${isActive ? TC_BORDER : BEIGE_BORDER}`,
                  }}
                >
                  {icon}
                </div>
                <div className="flex-1">
                  <p
                    className="text-[15px] font-semibold"
                    style={{ color: isActive ? TC : "hsl(220,12%,14%)" }}
                  >
                    {value}
                  </p>
                  <p className="text-[12px] text-neutral-400 mt-0.5">{desc}</p>
                </div>
                {isActive && (
                  <CheckCircle size={20} weight="fill" style={{ color: TC }} />
                )}
              </motion.button>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ── Logout confirmation sheet ── */
function LogoutSheet({
  onConfirm,
  onClose,
}: {
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] flex items-end"
      style={{ background: "rgba(0,0,0,0.36)" }}
      onClick={onClose}
    >
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 420, damping: 38 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full overflow-hidden"
        style={{
          background: "white",
          borderRadius: "28px 28px 0 0",
          paddingBottom: "env(safe-area-inset-bottom, 24px)",
        }}
      >
        <div className="flex justify-center pt-3 pb-2">
          <div
            className="h-1 w-9 rounded-full"
            style={{ background: "hsl(220,10%,88%)" }}
          />
        </div>
        <div className="px-5 pt-2 pb-6 flex flex-col items-center gap-4">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-full mt-2"
            style={{
              background: DANGER_LIGHT,
              border: `1.5px solid ${DANGER_BORDER}`,
            }}
          >
            <SignOut size={28} weight="duotone" style={{ color: DANGER }} />
          </div>
          <div className="text-center">
            <p className="text-[18px] font-bold text-neutral-900">Çıkış Yap</p>
            <p className="text-[14px] text-neutral-500 mt-1.5 leading-relaxed max-w-[260px]">
              Hesabından çıkmak istediğine emin misin? Tekrar giriş
              yapabilirsin.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 w-full mt-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onConfirm}
              className="w-full rounded-2xl py-4 text-[15px] font-bold"
              style={{
                background: DANGER_LIGHT,
                border: `1.5px solid ${DANGER_BORDER}`,
                color: DANGER,
              }}
            >
              Evet, Çıkış Yap
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onClose}
              className="w-full rounded-2xl py-4 text-[15px] font-semibold"
              style={{
                background: "hsl(220,12%,96%)",
                border: "1.5px solid hsl(220,10%,91%)",
                color: "hsl(220,12%,40%)",
              }}
            >
              Vazgeç
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ── Main SettingsScreen ── */
export function SettingsScreen({ onClose }: { onClose: () => void }) {
  const [isPremium, setIsPremium] = useState(false);
  const [theme, setTheme] = useState<ThemeOption>("Açık");
  const [showTheme, setShowTheme] = useState(false);
  const [showLogout, setShowLogout] = useState(false);
  const notifStatus = "Tümü Açık";

  return (
    <div
      className="flex flex-col h-full"
      style={{ background: "hsl(36,30%,97%)", fontFamily: "var(--font-sans)" }}
    >
      <StatusBar />

      {/* Header */}
      <div
        className="flex items-center px-4 py-3"
        style={{
          background: "white",
          borderBottom: "1px solid hsl(220,10%,93%)",
        }}
      >
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full transition"
          style={{ background: "hsl(220,12%,96%)" }}
        >
          <ArrowLeft
            size={20}
            weight="bold"
            style={{ color: "hsl(220,12%,20%)" }}
          />
        </motion.button>
        <h1
          className="flex-1 text-center text-[17px] font-bold"
          style={{ color: "hsl(220,12%,10%)" }}
        >
          Ayarlar
        </h1>
        {/* Spacer for balance */}
        <div className="h-9 w-9" />
      </div>

      {/* Scrollable body */}
      <div
        className="flex-1 overflow-y-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {/* ── Premium ── */}
        <SectionLabel>Premium</SectionLabel>
        <PremiumCard isSubscribed={isPremium} />

        {/* Dev toggle for demo */}
        <button
          type="button"
          onClick={() => setIsPremium((v) => !v)}
          className="mx-auto block mt-2 text-[11px] text-neutral-300 px-3 py-1"
        >
          {isPremium ? "(demo: premium aktif)" : "(demo: abone ol)"}
        </button>

        {/* ── Hesap Ayarları ── */}
        <SectionLabel>Hesap Ayarları</SectionLabel>
        <SettingsCard>
          <SettingsRow
            icon={<User size={18} weight="duotone" style={{ color: TC }} />}
            iconBg={TC_LIGHT}
            iconBorder={TC_BORDER}
            label="Profil Bilgileri"
            sublabel="İsim, fotoğraf, biyografi"
          />
          <SettingsRow
            icon={
              <EnvelopeSimple
                size={18}
                weight="duotone"
                style={{ color: "hsl(220,60%,52%)" }}
              />
            }
            iconBg="hsl(220,60%,96%)"
            iconBorder="hsl(220,55%,88%)"
            label="E-posta ve Şifre"
          />
          <SettingsRow
            icon={
              <UsersThree
                size={18}
                weight="duotone"
                style={{ color: "hsl(152,48%,46%)" }}
              />
            }
            iconBg="hsl(152,48%,96%)"
            iconBorder="hsl(152,42%,86%)"
            label="Takip Ettiklerim"
          />
          <SettingsRow
            icon={
              <UsersThree
                size={18}
                weight="fill"
                style={{ color: "hsl(260,52%,60%)" }}
              />
            }
            iconBg="hsl(260,52%,96%)"
            iconBorder="hsl(260,44%,88%)"
            label="Takipçilerim"
          />
          <SettingsRow
            icon={<UserPlus size={18} weight="duotone" style={{ color: TC }} />}
            iconBg={TC_LIGHT}
            iconBorder={TC_BORDER}
            label="Yakın Arkadaşlar"
            sublabel="Özel paylaşım listesi"
          />
          <SettingsRow
            icon={
              <UserMinus size={18} weight="duotone" style={{ color: DANGER }} />
            }
            iconBg={DANGER_LIGHT}
            iconBorder={DANGER_BORDER}
            label="Hesabı Sil"
            variant="danger"
            showDivider={false}
          />
        </SettingsCard>

        {/* ── Kaydedilenler ve Favoriler ── */}
        <SectionLabel>Kaydedilenler ve Favoriler</SectionLabel>
        <SettingsCard>
          <SettingsRow
            icon={
              <Bookmark
                size={18}
                weight="duotone"
                style={{ color: "hsl(36,72%,46%)" }}
              />
            }
            iconBg="hsl(36,72%,96%)"
            iconBorder="hsl(36,60%,86%)"
            label="Kaydedilen Gönderiler"
          />
          <SettingsRow
            icon={
              <Star
                size={18}
                weight="duotone"
                style={{ color: "hsl(44,90%,48%)" }}
              />
            }
            iconBg="hsl(44,90%,96%)"
            iconBorder="hsl(44,80%,86%)"
            label="Favori Masa Yöneticileri"
            showDivider={false}
          />
        </SettingsCard>

        {/* ── Gizlilik ve Güvenlik ── */}
        <SectionLabel>Gizlilik ve Güvenlik</SectionLabel>
        <SettingsCard>
          <SettingsRow
            icon={
              <Lock
                size={18}
                weight="duotone"
                style={{ color: "hsl(220,60%,52%)" }}
              />
            }
            iconBg="hsl(220,60%,96%)"
            iconBorder="hsl(220,55%,88%)"
            label="Gizlilik Tercihleri"
            sublabel="Hesap görünürlüğü, veri paylaşımı"
          />
          <SettingsRow
            icon={
              <UserCircleMinus
                size={18}
                weight="duotone"
                style={{ color: DANGER }}
              />
            }
            iconBg={DANGER_LIGHT}
            iconBorder={DANGER_BORDER}
            label="Engellenen Kişiler"
            variant="danger"
            showDivider={false}
          />
        </SettingsCard>

        {/* ── Bildirimler ── */}
        <SectionLabel>Bildirimler</SectionLabel>
        <SettingsCard>
          <SettingsRow
            icon={
              <BellSimple
                size={18}
                weight="duotone"
                style={{ color: "hsl(36,72%,46%)" }}
              />
            }
            iconBg="hsl(36,72%,96%)"
            iconBorder="hsl(36,60%,86%)"
            label="Bildirim Ayarları"
            rightText={notifStatus}
            showDivider={false}
          />
        </SettingsCard>

        {/* ── Tema ── */}
        <SectionLabel>Tema</SectionLabel>
        <SettingsCard>
          <SettingsRow
            icon={
              <Palette
                size={18}
                weight="duotone"
                style={{ color: "hsl(260,52%,60%)" }}
              />
            }
            iconBg="hsl(260,52%,96%)"
            iconBorder="hsl(260,44%,88%)"
            label="Görünüm"
            rightText={theme}
            showDivider={false}
            onClick={() => setShowTheme(true)}
          />
        </SettingsCard>

        {/* ── Destek ── */}
        <SectionLabel>Destek</SectionLabel>
        <SettingsCard>
          <SettingsRow
            icon={
              <Question
                size={18}
                weight="duotone"
                style={{ color: "hsl(220,8%,56%)" }}
              />
            }
            iconBg="hsl(220,8%,96%)"
            iconBorder="hsl(220,8%,88%)"
            label="Yardım Merkezi"
          />
          <SettingsRow
            icon={
              <FileText
                size={18}
                weight="duotone"
                style={{ color: "hsl(220,8%,56%)" }}
              />
            }
            iconBg="hsl(220,8%,96%)"
            iconBorder="hsl(220,8%,88%)"
            label="Kullanım Koşulları"
          />
          <SettingsRow
            icon={<Info size={18} weight="duotone" style={{ color: TC }} />}
            iconBg={TC_LIGHT}
            iconBorder={TC_BORDER}
            label="Hakkımızda"
            showDivider={false}
          />
        </SettingsCard>

        {/* ── Çıkış Yap ── */}
        <div className="px-4 pt-6 pb-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.975 }}
            onClick={() => setShowLogout(true)}
            className="w-full flex items-center justify-center gap-2.5 rounded-2xl py-4"
            style={{
              background: DANGER_LIGHT,
              border: `1.5px solid ${DANGER_BORDER}`,
            }}
          >
            <SignOut size={20} weight="duotone" style={{ color: DANGER }} />
            <span className="text-[15px] font-bold" style={{ color: DANGER }}>
              Çıkış Yap
            </span>
          </motion.button>
        </div>

        {/* Version */}
        <p
          className="text-center text-[12px] pb-8 pt-3"
          style={{ color: "hsl(220,8%,68%)" }}
        >
          Versiyon 2.5.0 (2024)
        </p>
      </div>

      {/* ── Sheets ── */}
      <AnimatePresence>
        {showTheme && (
          <ThemeSheet
            current={theme}
            onSelect={(t) => setTheme(t)}
            onClose={() => setShowTheme(false)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showLogout && (
          <LogoutSheet
            onConfirm={() => {
              setShowLogout(false);
              onClose();
            }}
            onClose={() => setShowLogout(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
