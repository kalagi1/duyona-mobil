import { motion } from "framer-motion";
import { Bell, MagnifyingGlass, PaperPlaneTilt } from "@phosphor-icons/react";

type TopbarProps = {
  collapsed: boolean;
  greeting: string;
  subtitle: string;
  onDMClick?: () => void;
  onNotifClick?: () => void;
  unreadNotifCount?: number;
};

export function Topbar({
  collapsed,
  greeting,
  subtitle,
  onDMClick,
  onNotifClick,
  unreadNotifCount = 0,
}: TopbarProps) {
  return (
    <header className="sticky top-0 z-40 w-full bg-white border-b border-neutral-100">
      {/* Status bar */}
      <div className="status-bar select-none">
        <span>9:41</span>
        <div className="flex items-center gap-1.5">
          {/* Signal bars */}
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
          {/* Wifi */}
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
          {/* Battery */}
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
            <rect
              x="2"
              y="2"
              width="17"
              height="8"
              rx="2"
              fill="currentColor"
            />
            <path
              d="M23 4v4a2 2 0 000-4Z"
              fill="currentColor"
              fillOpacity="0.4"
            />
          </svg>
        </div>
      </div>

      {/* Main header row */}
      <div className="flex items-center justify-between px-5 py-2">
        {/* Left: avatar + greeting */}
        <motion.div
          className="flex items-center gap-2.5"
          animate={{ opacity: collapsed ? 0.75 : 1, y: collapsed ? -2 : 0 }}
          transition={{ duration: 0.2, ease: "easeInOut" }}
        >
          <div className="h-9 w-9 rounded-full overflow-hidden flex-shrink-0">
            <img
              src="https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png"
              alt="Deniz"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <p className="text-[14px] font-semibold text-neutral-900 leading-snug">
              İyi geceler, Deniz 🌙
            </p>
          </div>
        </motion.div>

        {/* Right: search + bell + DM in slim bordered pill */}
        <div className="flex items-center gap-0.5 border border-neutral-200 rounded-full px-2.5 py-1.5">
          <button
            type="button"
            aria-label="Ara"
            className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 transition"
          >
            <MagnifyingGlass size={22} weight="regular" />
          </button>
          <button
            type="button"
            aria-label="Bildirimler"
            onClick={onNotifClick}
            className="relative flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 transition"
          >
            <Bell size={22} weight="regular" />
            {unreadNotifCount > 0 && (
              <span
                className="absolute right-1 top-1 h-[7px] w-[7px] rounded-full"
                style={{ background: "hsl(17,68%,52%)" }}
                aria-hidden="true"
              />
            )}
          </button>
          {/* DM */}
          <button
            type="button"
            aria-label="Mesajlar"
            onClick={onDMClick}
            className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 transition"
          >
            <PaperPlaneTilt size={21} weight="regular" />
          </button>
        </div>
      </div>
    </header>
  );
}
