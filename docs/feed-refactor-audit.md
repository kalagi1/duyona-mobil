# Feed audit — 2026-11-01

## Architecture and inventory
Expo 57 / React 19 / React Native 0.86, Expo Router, native StyleSheet, Ionicons/MaterialIcons. Existing colors live in app/src/theme/colors.js; theme.js is a second legacy palette. Appearance settings only persist @duyona_theme; no feed theme consumer exists.

Home has an independent ~800-line renderPost branch; FeedPostCard (~2,100 lines) is shared by ProfileScreen, UserProfileScreen, hashtag search/discover, saved, archived, and detail. DiscoverLiked has a third, abbreviated renderer. Home uses paginated ScrollView with scroll-triggered loading; profiles mix ScrollView and FlatList. Preserve pagination, keys, loading/error/empty states and visibility-driven video registration.

Types: thought, poem, book, audio, ordinary image/text, video_path. Classification accepts legacy aliases/tags. Text layout metadata is encoded inside caption by textPostLayout; book metadata includes cover, author, genre, 0–5 fractional rating, status, summary, quote/spoiler flags and preview mode. Composer screens feed create.jsx; no payload changes needed.

Dependencies: feed → classification/text layout/book parser → HashtagText, BookNoteCard, PostVideo, RepostAction, avatar quick actions. Callers own optimistic like/save, menu actions, comment navigation and privacy filtering. Home owns a single audio player and stops audio on route/scroll transitions; shared cards own their own players. Keep that distinction with controlled audio presentation.

Reposts use permission-gated RepostAction and reposted_by banner. No quoted_post/original_post rendering or quote-composer contract exists in this checkout. DiscoverQuotes uses /daily-quotes/published (editorial quotes), and book isQuote is a text presentation flag, not a nested post relation. Do not invent nested-post API fields.

## Inconsistencies and regression risks
Home duplicates headers/content/actions; liked discovery uses decorative cards. Single images are tiny fixed thumbnails, media dimensions captured at module load. Metadata is 10 px; actions 28 px. Book media-cover branch bypasses BookNoteCard metadata and hides like/comment in shared cards. Poem rendering collapses stanza gaps and trims indentation. FeedPostCard references playing before its useState declaration. Theme preference is disconnected.

Existing uncommitted work spans frontend and backend: preserve it. Highest risk: home audio lifecycle, comment destinations, privacy flags, book spoilers, gallery gestures, optimistic action ownership. Do not touch backend, schemas, composer contracts or pagination.

## Plan
1. Central feed sizing/type/interaction tokens, retain brand colors and font defaults.
2. Extract shell/header/content/actions; keep FeedPostCard public API and state ownership.
3. Route home and liked discovery through shared presentation, preserve caller callbacks and home audio controller.
4. Responsive media and compact books, preserve poetry whitespace/alignment and quote decoration.
5. Accessible actions and media controls, targeted Node regression tests, lint and Expo bundle; report runtime/device gaps explicitly.
