<instructions>
This file will be automatically added to your context. 
It serves multiple purposes:
  1. Storing frequently used tools so you can use them without searching each time
  2. Recording the user's code style preferences (naming conventions, preferred libraries, etc.)
  3. Maintaining useful information about the codebase structure and organization
  4. Remembering tricky quirks from this codebase

When you spend time searching for certain configuration files, tricky code coupled dependencies, or other codebase information, add that to this CODER.md file so you can remember it for next time.
Keep entries sorted in DESC order (newest first) so recent knowledge stays in prompt context if the file is truncated.
</instructions>

<coder>
## Project: Duyona — Turkish mental wellness social app

### Stack
- React 18 + TypeScript, Vite, Tailwind CSS, framer-motion, @phosphor-icons/react
- tailwindcss-animate plugin
- Fonts: DM Sans (sans), Source Serif 4 (serif), IBM Plex Mono (mono) via Google Fonts

### Key files
- `src/App.tsx` — main entry: assembles all screens, feed, nav, FAB
- `src/data/feed.ts` — all typed data (stories, tabs, quickShares, feedPosts)
- `src/components/` — Topbar, StoryCarousel, FeedTabs, QuickShareChips, AppShell
- `src/index.css` — CSS vars for color tokens, glass-panel utility classes
- `tailwind.config.js` — full color map, gradients, keyframes (waveform, ringSpin, floatPulse)

### Design tokens (post-redesign)
- Primary: `hsl(17 68% 52%)` — terracotta/kiremit orange
- Background: `hsl(0 0% 100%)` — pure white (Glimo-style)
- Border: `hsl(220 13% 92%)` — cool neutral thin divider
- Post cards: `border-b border-neutral-100` — flat divider rows (no glass)
- Active tab pill: `hsl(220,14%,14%)` — near-black charcoal (Glimo dark pill)
- Center FAB: terracotta with `box-shadow: 0 4px 18px rgba(205,94,60,0.38)`
- Promo card + appointment card: inset `mx-5 my-3` with `rounded-2xl`
- Status bar: custom SVG signal/wifi/battery icons inside Topbar

### Conventions
- All post types are discriminated unions in `FeedPost` (type field)
- Icons: @phosphor-icons/react, always pass `weight="duotone"` or `"fill"`
- Animations: framer-motion `motion.div` with `whileHover/whileTap`, AnimatePresence for conditional mounts
- `safe-top` / `safe-bottom` utility classes handle iOS notch/home-bar insets
</coder>
