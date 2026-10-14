import { motion } from "framer-motion";
import { TabKey, tabs } from "@/data/feed";

type FeedTabsProps = { activeTab: TabKey; onChange: (tab: TabKey) => void };

export function FeedTabs({ activeTab, onChange }: FeedTabsProps) {
  return (
    <section
      aria-labelledby="feed-tabs-heading"
      className="bg-white px-5 pt-3 pb-3"
    >
      <h2 id="feed-tabs-heading" className="sr-only">
        Akış sekmeleri
      </h2>
      {/* Track */}
      <div
        className="relative grid grid-cols-3 rounded-full p-[4px]"
        style={{ background: "hsl(220,12%,95%)" }}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onChange(tab)}
              aria-pressed={isActive}
              className="relative z-10 min-h-[38px] rounded-full text-[13px] font-semibold transition-colors duration-150"
              style={{ color: isActive ? "#ffffff" : "hsl(220,10%,46%)" }}
            >
              {isActive && (
                <motion.span
                  layoutId="active-tab"
                  className="absolute inset-0 rounded-full"
                  style={{ background: "hsl(220,14%,14%)" }}
                  transition={{ type: "spring", stiffness: 380, damping: 34 }}
                  aria-hidden="true"
                />
              )}
              <span className="relative">{tab}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
