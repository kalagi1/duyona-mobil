<instructions>
## 🚨 MANDATORY: CHANGELOG TRACKING 🚨

You MUST maintain this file to track your work across messages. This is NON-NEGOTIABLE.

---

## INSTRUCTIONS

- **MAX 5 lines** per entry - be concise but informative
- **Include file paths** of key files modified or discovered
- **Note patterns/conventions** found in the codebase
- **Sort entries by date** in DESCENDING order (most recent first)
- If this file gets corrupted, messy, or unsorted -> re-create it. 
- CRITICAL: Updating this file at the END of EVERY response is MANDATORY.
- CRITICAL: Keep this file under 300 lines. You are allowed to summarize, change the format, delete entries, etc., in order to keep it under the limit.

</instructions>

<changelog>
## 2026-05-06 (Fix SiirTab crash — wrong icon names)
- `content-creation-flow.tsx`: `AlignLeft/Center/Right` don't exist in @phosphor-icons/react v2
- Fixed by replacing with correct names: `TextAlignLeft`, `TextAlignCenter`, `TextAlignRight`
- Pattern: always use `TextAlign*` prefix for text alignment icons in Phosphor v2

## 2026-05-06 (ContentCreationFlow → App.tsx wiring)
- `src/App.tsx`: imported `ContentCreationFlow`, added `contentOpen` + `contentType` state
- FAB `onContentClick` prop added; clicking Düşünce/Gönderi opens content flow with correct initial type
- Story overlay got `bg-white` class; content overlay uses `y: "100%"` slide-up transition at z-[60]
- Full flow: 5 type chips, Düşünce/Şiir/Kitap/Ses/Gönderi composers, draft modal, publish toast all live

## 2026-05-06 (Profilim v4 — sıfırdan premium yeniden tasarım, tam brief uyumu)
## 2026-05-06 (ContentCreationFlow → App.tsx wiring)
- `src/App.tsx`: imported `ContentCreationFlow`, added `contentOpen` + `contentType` state
- FAB `onContentClick` prop added; clicking Düşünce/Gönderi opens content flow with correct initial type
- Story overlay got `bg-white` class; content overlay uses `y: "100%"` slide-up transition at z-[60]
- Full flow: 5 type chips, Düşünce/Şiir/Kitap/Ses/Gönderi composers, draft modal, publish toast all live

## 2026-05-06 (Profilim v4 — sıfırdan premium yeniden tasarım, tam brief uyumu)
- `profile-screen.tsx` tamamen yeniden yazıldı, eski tasarımdan hiçbir şey kopyalanmadı
- Yeni hero: gradient bant + avatar overlap + stats strip + bio — tek beyaz kart içinde
- ShortcutRail: 6-item yatay kaydırmalı chip ("Kişisel Alanım" başlıklı, her item ikon+etiket+alt metin)
- ContentTabs: pill tabanlı yatay kaydırmalı sekme (Tümü/Düşünceler/Kitap Notları/Sesler/Şiirler), aktif=TC
- SiirCard yeni eklendi; PrivateState + SkeletonRow + çok çeşitli EmptyState per-tab
- isOtherUser / isPrivate / isLoading props ile tüm durumlar destekleniyor; OtherUserActions butonu

## 2026-05-06 (Terapi Merkezi + Uzman Profili — home-screen tam uyumu)
- `therapy-screen.tsx` tamamen yeniden yazıldı: bg-white (cream BG kaldırıldı), header home topbar ile aynı (px-5 py-2 flex, sağda border pill), StatusBar SVG ikon tabanlı, BottomNav home ile aynı yapı
- `expert-profile-screen.tsx` tamamen yeniden yazıldı: bg-white, header back butonu home stili (h-9 w-9 rounded-full hover:bg-neutral-100), sağda border border-neutral-200 rounded-full px-2.5 py-1.5 pill, StatusBar SVG, BottomNavBar sticky bar dışına taşındı
- Tüm kartlar: bg-white border border-neutral-100/200 — cream/frosted glassmorphism kaldırıldı
- Tüm sheet overlay'ları: bg-white, border-t border-neutral-100 — tutarlı
- Chip/tag stilleri: bg-neutral-100 border border-neutral-200 (nötr) veya TC_LIGHT (aktif) — tutarlı
- Token BG = white, GRAY_LIGHT referansları neutral Tailwind class'larına taşındı

## 2026-05-06 (Uzman Profili — premium tam yeniden tasarım)
- Yeni `src/components/expert-profile-screen.tsx` oluşturuldu — tam sayfa premium uzman profil ekranı
- Hero: gradient arka plan + büyük köşeli avatar + SealCheck doğrulama rozeti + online göstergesi + güven rozet satırı
- Stats: cam-efekti kart içinde 3 sütun (Puan/Seans/Deneyim), ikon + animasyonlu barlar
- CTA: terracotta gradient "Randevu Al" + "Sor" yan yana, tanışma seansı şeridi, sticky alt bar
- 5 sekme animasyonlu: Hakkında (bio + yaklaşım kartı + kimlerle çalışır + video önizleme), Uzmanlık (skill barlar + destek topics), Eğitim (dikey zaman çizelgesi), Sertifikalar (emoji kartları), Yorumlar (puan özeti + 4 kart)
- "Neden bu uzman?" güven bloğu, AppointmentSheet entegrasyonu
- `therapy-screen.tsx`: Abdurrahman (id:1) için "Profili İncele" → ExpertProfileScreen slide-in overlay; diğerleri eski ProfileSheet'i açıyor

## 2026-05-06 (Profilim v3 — home-feed DNA, sıfırdan yeniden yazım)
- `profile-screen.tsx` tamamen sıfırdan yazıldı — home feed ile aynı görsel dile uyumlu
- Post kartları: `bg-white border-b border-neutral-100 px-5 py-4` — flat X-style akış satırları (kart kutusu yok)
- PostHeaderRow: home feed PostHeader ile aynı avatar + ad + @kullanıcı · tip · süre deseni
- EngagementRow: home feeddeki ile aynı simgeler (Heart/ChatCircle/ArrowsClockwise/BookmarkSimple, 19px)
- Cover: 230px gradyan + görüntü yer paylaşımı, alt beyaza soluk, glass action butonlar
- Avatar: beyaz halka + terracotta düzenle rozeti, -36px bottom offset → ProfileInfo pt-12
- ProfileInfo: tam beyaz levha, stats 3-sütun bölünmüş kenarlıklı kart (pano yok)
- Kısayollar: 3 esit düz beyaz kart, küçük simge + etiket + alt metin; sekmeler: terracotta underline layoutId animasyonu
- Kitap kartı: sol küçük kitap kapağı + meta + alıntı kutusu; Ses kartı: akış kaydırma çubuğu + dalga boylu waveform

## 2026-05-06 (Profilim — premium 2026 tam yeniden tasarım)
- `profile-screen.tsx` tamamen yeniden yazıldı — cover fotoğrafı 290px, status bar üzerinde, gradient fade
- Floating glass back/share/settings butonları cover üzerinde (dark translucent pill)
- Avatar: 80px beyaz halka + terracotta glow + edit badge; "Profili Düzenle" pill sağda
- Stats: 3 sütun beyaz kart (Gönderi 4 / Takipçi 248 / Takip 1); Shortcut kartları 3 grid (Oyunlar/Randevularım/Ruh Hali)
- Tablar: Düşüncelerim / Gönderilerim — yay animasyonlu beyaz kaydırıcı pill, dark text aktif
- KitapCard: kitap kapağı emoji renk, 5 yıldız amber, status pill (Bitti/Okuyorum/Okunacak), alıntı kutusu
- DüşünceCard: soft koyu arka plan blok + ikincil note kutusu; SesCard: waveform + progress bar tıklanabilir, skip butonlar
- Boş state: terracotta tintli emoji dairesel kart + "Paylaşım Oluştur" CTA

## 2026-05-06 (Terapi Merkezi — build fix: Heartbeat → Pulse, remove ChatsCircle)
- `therapy-screen.tsx`: `Heartbeat` doesn't exist in @phosphor-icons/react v2 → replaced with `Pulse`
- `therapy-screen.tsx`: `ChatsCircle` doesn't exist → removed (was unused dead import)
- Root cause of "Element type is invalid / Check render method of ExpertCard" crash
- Pattern: always cross-check new icon names against other working screens before adding

## 2026-05-06 (Terapi Merkezi — premium tam yeniden tasarım)
- Yeni `src/components/therapy-screen.tsx` oluşturuldu — 3 ana sekme (Psikologlar / Teklif Ver / Ödevlerim)
- PsychologistCard: avatar, rating pill, yıl/tag/güven rozetleri, çift CTA (Randevu Al + Profili İncele)
- AppointmentSheet: gün/saat/seans-türü seçici spring bottom sheet, onay sonrası başarı state
- ProfileSheet: istatistik grid, uzmanlık chips, uygunluk bandı, Randevuya geç butonu
- TeklifVerTab: idle hero → 3-adım form → gönderildi başarı ekranı
- OdevlerimTab: accordion ödev kartları, yaklaşan seans strip, tamamlanan listesi
- Arama + filtre chips + eşleşme yardımcı kartı; boş durum (sonuç yok) state
- App.tsx: `therapyOpen` state + AnimatePresence y-slide overlay, nav "therapy" → açılış

## 2026-05-06 (Ayarlar ekranı — premium ışık modlu tam yeniden tasarım)
- Yeni `src/components/settings-screen.tsx` oluşturuldu — 8 bölüm, 2 bottom sheet (tema + çıkış)
- PremiumCard: terracotta gradient, gloss line, shimmer — abone/aktif state toggle
- SettingsCard grouped rows: tinted icon containers, soft shadows, 22px radius, 0.5px dividers
- ThemeSheet: Açık/Koyu/Sistem seçici, animasyonlu spring bottom sheet
- LogoutSheet: muted red confirmation with vazgeç option
- ProfileScreen: GearSix butonu `onSettingsClick` prop'una bağlandı
- App.tsx: `settingsOpen` state + AnimatePresence x-slide overlay eklendi

## 2026-05-06 (Gölge Sohbet — full premium dark redesign, 11 screens)
- Complete visual redesign: #0E0B1F dark navy bg, violet/lavender accent, terracotta CTA, glassmorphism cards
- New screens added: MatchFoundScreen (safety checklist + countdown), RightsExhaustedScreen (live countdown timer)
- New flows added: camera request/approval sheet, safety sheet, report flow, question card, chat bottom sheet
- All original features preserved: mood picker, matching, active call (text/voice/video), post-call feedback, daily rights
- Design tokens exported as constants (BG_DARK, VIOLET, TERRACOTTA, TEXT_MUTED etc.) for cohesion
- Floating orbs background, shimmer button overlays, gloss lines, pulse rings on avatars all implemented

## 2026-05-06 (Gölge Sohbet build fix — undefined UserCircleDashed icon)
- `shadow-chat-screen.tsx`: Removed `UserCircleDashed` import (doesn't exist in installed @phosphor-icons/react)
- This was the root cause of "Element type is invalid: got undefined" in LandingScreen render
- No usages of `UserCircleDashed` existed in JSX, so removal is clean with no further changes needed

## 2026-05-06 (Font tutarlılığı — DM Sans her yerde)
- `index.html`: Google Fonts linki buraya taşındı, Playfair Display kaldırıldı, DM Sans 300–800 + italic yükleniyor
- `src/index.css`: @import kaldırıldı (index.html'den yükleniyor); `--font-serif` DM Sans'a eşitlendi; h1–h6 font-weight:700 + letter-spacing:-0.02em
- `tailwind.config.js`: `serif` font ailesi DM Sans olarak güncellendi (Source Serif 4 kaldırıldı)

## 2026-05-06 (Hikaye akışı App.tsx entegrasyonu)
- `StoryCreationFlow` import edildi, `storyOpen` state eklendi
- AnimatePresence overlay z-[60] ile tüm ekranların üstünde açılıyor
- StoryCarousel: `onAddStory` prop eklendi, "Hikayem" tile'a onClick bağlandı
- FAB: `onStoryClick` prop eklendi, "Hikaye Paylaş" menü item story'yi açıyor
- FAB artık `!storyOpen` koşuluna bağlı, story açıkken gizleniyor

## 2026-05-06 (Hikaye oluşturma akışı — 18 ekran tam premium)
- `src/components/story-creation-flow.tsx` oluşturuldu — 18 tam ekran
- Source selection, Camera, Gallery, MediaPreview, Editor, TextTool, DrawTool
- StickerPanel (mood/wellness/gölge/interactive), MentionPanel, AudienceSheet
- CloseFriends, Preview, Uploading/Success/Error/Offline, Discard, Privacy
- TextStoryMode (6 şablon), VoiceStoryMode (waveform + pulse rings), StoryViewer
- Demo tabs (Oluştur / İzleyici / Gizlilik) source ekranı üstünde

## 2026-05-06 (Bildirimler ekranı — tam premium tasarım)
## 2026-05-06 (Bildirimler ekranı — tam premium tasarım)
- Yeni `src/components/notifications-screen.tsx` oluşturuldu — 13 tip bildirim, 5 filtre tab
- NotifRow: okundu/sil aksiyonları, 3-dot menü, actor avatar + type icon badge, meta pill, action link
- Filtreler: Tümü / Okunmamış (badge sayaç) / Odalar / Sosyal / Seans
- Arama açılır input (AnimatePresence), "Tümünü Okundu" butonu, boş state per-filtre
- Bugün / Dün / Daha Önce bölüm etiketleri, sticky sticky header, scroll
- Topbar: `onNotifClick` + `unreadNotifCount` prop eklendi, bildirim noktası terracotta'ya döndü
- App.tsx: `notifOpen` state + AnimatePresence x-slide overlay, `NotificationsScreen` import edildi

## 2026-05-06 (UX clean-up: online/offline dev butonu ve FAB kısıtlaması)
- GroupChatScreen: dev-helper "Online/Offline" toggle butonu kaldırıldı
- App.tsx: FloatingActionButton yalnızca activeNav==="home" ve hiçbir overlay açık değilken görünür
- Tüm diğer ekranlarda (Grup, Gölge, Profil, DM) FAB artık görünmüyor

## 2026-05-06 (Grup Sohbetleri — tam premium yeniden tasarım, 12 ekran)
## 2026-05-06 (Grup Sohbetleri — tam premium yeniden tasarım, 12 ekran)
- RoomListScreen: filtreleme çubuğu (Tümü/Canlı/Yaklaşan/Favoriler/Katıldıklarım), offline kırmızı banner, arama, boş durum
- LiveRoomCard: renk bandı, canlı badge, onay gerekli badge, waveform, host satırı, tag chips, doluluk bar
- UpcomingRoomCard: accent bar, amber zaman pill, hatırlat butonu (toggle + yeşil onay)
- RoomDetailSheet: moderatör kartı, 3-stat grid, doluluk bar, oda kuralları satırları, footer CTA (canlı/yaklaşan/onay)
- ReminderModal: zaman seçici (15/30/1sa), takvim satırı, tık sonrası başarı state
- JoinApprovalSheet: 3 seçenek (dinleyici/konuşmacı/anonim), onay bekleme spinner, onaylandı/reddedildi state
- VoiceRoomScreen: mod büyük avatar + concentric rings, konuşmacı/dinleyici grid, sayaç, soru-anket-bağış-sohbet chip'leri, offline uyarı
- AskQuestionSheet: önceki sorular, yanıtlanıyor badge, boş→aktif send butonu
- PollsSheet: boş durum illüstrasyon, oy yüzdesi animasyonlu bar, admin yeni anket butonu
- DonateModal: 3 tutar tile + custom input, loading/success state, etik tasarım
- ChatSheet: system/mod/me mesaj tipleri, offline devre dışı input, scroll-to-bottom
- ModControlsSheet: 6 hızlı aksiyon grid, konuşma istekleri, katılımcı yönetim satırları
- MicPermissionSheet: izin ver / şimdilik değil / ayarlara git state makinesi
- Tüm değişiklikler `src/components/group-chat-screen.tsx` — tam yeniden yazım

## 2026-05-06 (Grup Sohbetleri — ikonsuz premium kartlar)
- LiveRoomCard: emoji+icon daire kaldırıldı; renkli gradient hero band + host satırı + inset glow CTA
- UpcomingRoomRow: emoji icon daire kaldırıldı; ince renkli accent bar + sade zaman pill
- Detay sayfası CTA butonu: gradient + inset gloss line, ikon yok
- Tüm değişiklikler `src/components/group-chat-screen.tsx` — sadece kart yapıları

## 2026-05-06 (Gölge Sohbet — premium card tasarımı)
- Stats card: gradient bg + shimmer top line + icon ve glow efekti eklendi
- Mood kartları: rounded-3xl, emoji glassmorphic circle, selected checkmark dot, inset shimmer
- CTA butonlar: derin gradient (258→230→210 hsl), inset top gloss line, shimmer sweep animasyonu
- Post-call rating emoji butonları: whileHover scale, gradient bg, inset glow
- Tüm değişiklikler `src/components/shadow-chat-screen.tsx` — sadece card/buton stilleri

## 2026-05-05 (Gölge Sohbet ekranı — dark anonim eşleşme + görüntülü/sesli chat)
- Created `src/components/shadow-chat-screen.tsx` — 5 akışlı tam Gölge Sohbet sistemi
- Landing (ghost hero + stats + badge row), MoodPicker (6 kart, çoklu seçim), Matching (progress + pulse rings)
- ActiveChatScreen: text/voice/video mod geçişi, sürüklenebilir PiP kamera, waveform, kimlik açma sheet
- PostCall: emoji rating, yeni eşleşme / ana sayfa CTA
- App.tsx: `shadowOpen` state + AnimatePresence overlay; bottom nav "shadow" nav item wired up

## 2026-05-05 (Grup Sohbetleri — tam DM/Profil header uyumu + tam sayfa detay)
- RoomListScreen header'ına ArrowLeft geri butonu eklendi; onClose prop yukarı iletiliyor
- Bottom sheet kaldırıldı → RoomDetailPage tam ekran sayfa oldu (DM/Profil ile aynı header)
- RoomDetailPage: StatusBar + ArrowLeft + sağ pill + banner gradient + stats card + CTA
- Ekran navigasyonu: list → detail → voice (3 state, AnimatePresence slide-in)
- VoiceRoomScreen onLeave artık detail sayfasına döner (liste yerine)

## 2026-05-05 (Grup Sohbetleri tam yeniden tasarım — eski)
- Öne çıkanlar: 2-sütun featured grid, canlı waveform animasyonu, üst-üste avatar yığını
- Tüm odalar: emoji rozet + canlı dot + avatar satırı + kiremit "Katıl" butonu
- Arama çubuğu eklendi, oda filtreleme canlı çalışıyor
- Oda içi sekme sayaçları kiremit tona alındı; sohbet tab'ında mesaj input + send butonu
- Tüm renkler kiremit (hsl 17 68% 52%) sistemiyle uyumlu; glassmorphism yok, flat white kart

## 2026-05-05 (Grup Sohbetleri ekranı — eski)
## 2026-05-05 (Grup Sohbetleri tam yeniden tasarım)
- Öne çıkanlar: 2-sütun featured grid, canlı waveform animasyonu, üst-üste avatar yığını
- Tüm odalar: emoji rozet + canlı dot + avatar satırı + kiremit "Katıl" butonu
- Arama çubuğu eklendi, oda filtreleme canlı çalışıyor
- Oda içi sekme sayaçları kiremit tona alındı; sohbet tab'ında mesaj input + send butonu
- Tüm renkler kiremit (hsl 17 68% 52%) sistemiyle uyumlu; glassmorphism yok, flat white kart
- Created `src/components/group-chat-screen.tsx` — full group voice room system
- Room list screen: 5 mock rooms w/ emoji, live badge, member count, join button
- Voice room screen: 3-tab layout (Oda / Anket / Sohbet), member grid w/ speaking pulse ring
- Controls: mic toggle, deafen, raise hand (söz iste), leave + admin menu sheet (mute/promote/kick)
- Poll card: animated vote bars, winner highlight, admin "Yeni Anket Oluştur" button
- Bottom nav "groups" key now opens GroupChatScreen overlay (slide up); icon → ChatCircle

## 2026-05-05 (Profilim ekranı)
- Created `src/components/profile-screen.tsx` — full profile screen matching homepage design system
- Cover gradient banner, terracotta avatar ring, bio+meta row, stats card (MotivationBanner style)
- Story highlights row with emoji rings, dark-pill tabs (Paylaşımlar/Kaydedilenler/Beğenilenler)
- Post list reuses same text/audio card patterns from App.tsx with mini engagement rows
- `App.tsx`: added `profileOpen` state + AnimatePresence overlay; bottom nav "profile" key opens it

## 2026-05-05 (DM screen tweaks)
- Removed "Şu an çevrimiçi" online strip from DM list screen
- Removed PencilSimpleLine (+) button from DM header pill
- `src/components/dm-screen.tsx` — targeted removals only

## 2026-05-05 (DM screen redesign v2)
- Full redesign of `src/components/dm-screen.tsx` to match homepage design system
- Status bar (DMStatusBar) identical to Topbar SVG icons added to both list + chat screens
- Header row mirrors Topbar: left avatar+title, right icon pill (same border/padding/rounding)
- Online strip now uses MotivationBanner card style (terracotta gradient bg, same tokens)
- Avatar rings use same terracotta gradient as story carousel; unread badge terracotta pill
- Chat header: Phone+VideoCamera+DotsThreeVertical in topbar pill; send button shadow matches FAB

## 2026-05-05 (DM screen)
## 2026-05-05 (DM screen)
- Created `src/components/dm-screen.tsx` — full DM list + chat detail screens
- DM list: online strip, search bar, unread badges, read receipts (Checks icons)
- Chat detail: message bubbles, animated send, textarea auto-resize, mic/send toggle
- Topbar PaperPlaneTilt icon wired to `onDMClick` → slide-in overlay from right
- `App.tsx`: added `dmOpen` state + AnimatePresence overlay wrapping `<DMScreen>`

## 2026-05-05 (motivation banner + icon resize)
- Added MotivationBanner component above StoryCarousel with daily rotating quote
- Banner: terracotta gradient bg, icon circle, "Günün Sözü" label
- Topbar right-pill icons enlarged: size 22→22px, h-8 w-8 hit targets, px-2.5 py-1.5 padding

## 2026-05-05 (topbar cleanup)
- Removed micro-badge ("DUYONA · iyi hisset") from topbar
- Removed "Sabahı bekle ☀️" subtitle from greeting
- FAB confirmed using Plus icon (Leaf was already replaced)

## 2026-05-05 (topbar refactor v4)
- Right pill: thinned to py-1 h-7 w-7 icons (18px), gap-0.5 — more minimal
- Added kiremit micro-badge row: dot + "DUYONA · iyi hisset" subtle pill between status bar and header
- Badge uses hsl(17 68% 52%) terracotta tones with low-opacity bg/border

## 2026-05-05 (topbar refactor v3)
- Left side: small avatar circle + "İyi geceler, Deniz 🌙" greeting side by side
- Right pill: search + bell (red dot) + DM (PaperPlaneTilt) — avatar moved to left, DM replaces it on right
- Minimal subtitle shortened to "Sabahı bekle ☀️"

## 2026-05-05 (story carousel redesign)
- StoryCarousel: rounded-2xl (rounded-square) avatar tiles, purple/indigo gradient rings
- "You/Hikayem" tile: dashed border + semi-transparent avatar + terracotta + icon
- Removed conic-gradient ring, circle shapes; matches screenshot with Instagram-like rounded squares
- RING_GRADIENTS array assigns per-slot purple→indigo gradients

## 2026-05-05 (logo update v2)
- Topbar: removed pill container and "Duyona" wordmark, logo shown standalone
- Applied CSS filter to tint white PNG logo into terracotta color (hsl 17 68% 52%)

## 2026-05-05 (nav + chips cleanup)
- Removed text labels from all bottom nav items (icons only)
- Removed QuickShareChips row (Ses Kaydı, Düşünce, Şiir, Kitap Notu) from feed

## 2026-05-05 (redesign)
- Full visual redesign: Glimo-inspired — crisp white base, no glass blur on feed, clean typography-driven layout
- Topbar: SVG status bar, large Playfair Display "Duyona" wordmark, bare icon buttons, profile avatar circle
- StoryCarousel: conic-gradient rings, LIVE badge, Glimo-exact proportions, divider line
- FeedTabs: dark charcoal pill active state (spring animation), light grey track — matches Glimo exactly
- QuickShareChips: filled icon chips, terracotta accent on hover
- Post cards: border-b divider style (no rounded glass), clean Semibold headers, dark "Takip Et" pill button
- AudioCard: waveform in light grey tray with terracotta bars and play button
- PromoCard: full-bleed dark overlay card with glass CTA button (mx-5 inset)
- AppointmentCard: warm gradient tray card (mx-5 inset)
- BottomNav: white bg, terracotta center ghost FAB pill raised with shadow, active terracotta icons
- AppShell: pure phone-frame with drop shadow, neutral-100 outer bg
- CSS tokens: background switched to pure white hsl(0 0% 100%), border color updated to cool neutral
</changelog>
