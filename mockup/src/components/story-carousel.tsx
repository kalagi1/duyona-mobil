import { motion } from "framer-motion";
import { Plus } from "@phosphor-icons/react";
import { StoryItem } from "@/data/feed";

type StoryCarouselProps = { stories: StoryItem[]; onAddStory?: () => void };

// per-story gradient ring colours matching the screenshot purple/blue palette
const RING_GRADIENTS = [
  null, // "You / Hikayem" — dashed, no gradient
  "linear-gradient(135deg,#a78bfa,#818cf8,#6366f1)",
  "linear-gradient(135deg,#c084fc,#818cf8,#6366f1)",
  "linear-gradient(135deg,#f472b6,#a78bfa,#6366f1)",
  "linear-gradient(135deg,#818cf8,#6366f1,#4f46e5)",
  "linear-gradient(135deg,#c084fc,#6366f1,#818cf8)",
];

export function StoryCarousel({ stories, onAddStory }: StoryCarouselProps) {
  return (
    <section aria-labelledby="stories-heading" className="bg-white pt-3 pb-1">
      <div
        className="flex gap-4 overflow-x-auto px-4 pb-3"
        style={{ scrollbarWidth: "none" }}
      >
        {stories.map((story, idx) => {
          const isOwn = !!story.isOwn;
          const ringGradient = RING_GRADIENTS[idx] ?? RING_GRADIENTS[1];

          return (
            <button
              key={story.id}
              type="button"
              aria-label={`${story.name} hikayesini aç`}
              onClick={isOwn ? onAddStory : undefined}
              className="flex flex-col items-center gap-1.5 flex-shrink-0"
            >
              <motion.div
                whileTap={{ scale: 0.93 }}
                className="relative"
                style={{ width: 66, height: 66 }}
              >
                {isOwn ? (
                  /* "You" tile — dashed border, no avatar ring */
                  <div
                    className="w-full h-full rounded-2xl flex items-center justify-center"
                    style={{
                      border: "2px dashed #cbd5e1",
                      background: "#f8fafc",
                    }}
                  >
                    <img
                      src={story.image}
                      alt={story.alt}
                      className="absolute inset-0 w-full h-full rounded-2xl object-cover opacity-40"
                    />
                    <span
                      className="relative z-10 flex h-6 w-6 items-center justify-center rounded-full text-white shadow"
                      style={{ background: "hsl(17,68%,52%)" }}
                    >
                      <Plus size={13} weight="bold" />
                    </span>
                  </div>
                ) : (
                  /* Regular story — gradient ring + rounded-2xl avatar */
                  <>
                    <div
                      className="absolute inset-0 rounded-2xl"
                      style={{ background: ringGradient!, padding: 2.5 }}
                    />
                    <div
                      className="absolute rounded-2xl bg-white"
                      style={{ inset: 2.5 }}
                    />
                    <img
                      src={story.image}
                      alt={story.alt}
                      className="absolute rounded-[14px] object-cover"
                      style={{
                        inset: 5,
                        width: "calc(100% - 10px)",
                        height: "calc(100% - 10px)",
                      }}
                    />
                    {/* LIVE badge */}
                    {story.isLive && (
                      <span
                        className="absolute -bottom-1 left-1/2 -translate-x-1/2 z-10 rounded-full px-1.5 py-[2px] text-[9px] font-bold uppercase tracking-wide text-white"
                        style={{ background: "hsl(17,68%,52%)" }}
                      >
                        LIVE
                      </span>
                    )}
                  </>
                )}
              </motion.div>

              <span className="max-w-[66px] truncate text-[11px] font-medium text-neutral-600 leading-none">
                {story.name}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mx-5 h-px bg-neutral-100" />
    </section>
  );
}
