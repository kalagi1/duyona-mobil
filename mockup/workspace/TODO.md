<instructions>
This file powers chat suggestion chips. Keep it focused and actionable.

# Be proactive
- Suggest ideas and things the user might want to add *soon*. 
- Important things the user might be overlooking (SEO, more features, bug fixes). 
- Look specifically for bugs and edge cases the user might be missing (e.g., what if no user has logged in).

# Rules
- Each task must be wrapped in a "<todo id="todo-id">" and "</todo>" tag pair.
- Inside each <todo> block:
  - First line: title (required)
  - Second line: description (optional)
- The id must be a short stable identifier for the task and must not change when you rewrite the title or description.
- You should proactively review this file after each response, even if the user did not explicitly ask, maintain it if there were meaningful changes (new requirement, task completion, reprioritization, or stale task cleanup).
- Think BIG: suggest ambitious features, UX improvements, technical enhancements, and creative possibilities.
- Balance quick wins with transformative ideas — include both incremental improvements and bold new features.
- Aim for 3-5 high-impact tasks that would genuinely excite the user.
- Tasks should be specific enough to act on, but visionary enough to inspire.
- Remove or rewrite stale tasks when completed, obsolete, or clearly lower-priority than current work.
- Re-rank by impact and user value, not just urgency.
- Draw inspiration from the project's existing features — what would make them 10x better?
- Don't be afraid to suggest features the user hasn't explicitly mentioned.
</instructions>

<todo id="routing">
Add React Router with dedicated screens for Gölge Sohbet ve Terapi Merkezi
Wire up bottom nav items to real routes instead of local state
</todo>

<todo id="audio-player">
Build a real audio recording + playback flow for the "Ses Kaydı" quick-share chip
Use Web Audio API visualizer for authentic waveform from mic input
</todo>

<todo id="shadow-chat">
Design the Gölge Sohbet (anonymous chat) screen with ghost branding, enter-anonymously flow, and blur-text reveal
This is the app&#39;s signature feature — make it feel distinct and premium
</todo>

<todo id="therapy-booking">
Build a therapist profile card + appointment booking sheet for Dr. Arzu
Show availability calendar, session type picker (online/in-person), and confirmation screen
</todo>

<todo id="onboarding">
Add a 3-step onboarding flow: mood check-in, interest picker (poetry/therapy/community), and profile setup
Gate the main feed behind it for a polished first-run experience
</todo>
