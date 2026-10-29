import { useState, useEffect, useRef, createContext, useContext, lazy, Suspense } from 'react'
import { motion, useScroll, useTransform, useInView, AnimatePresence } from 'framer-motion'
import { Ably, LiveKitRoom, RoomEvent, Track, loadRealtimeLibs } from './lib/realtimeLibs'
import iconChat from '/icon-chat.png'
import EtbisVerification from './components/EtbisVerification'

// Giriş sonrası paneller ayrı dosyada; sadece giriş yapılınca indirilir
const yuklePaneller = () => import('./Panels.jsx')
const Dashboard = lazy(() => yuklePaneller().then(m => ({ default: m.Dashboard })))
const UserPanel = lazy(() => yuklePaneller().then(m => ({ default: m.UserPanel })))

/* ───── Auto Token Refresh Fetch ───── */
let _refreshing = null
const REMOTE_API_BASE_URL = 'https://test.gumrukapp.com.tr/duyona/public/api'
export const API_BASE_URL = 'https://test.gumrukapp.com.tr/duyona/public/api'.replace(/\/$/, '')
// Doğrudan bağlantı: duyona.com/?git=seans → girişten sonra ilgili panel sayfası açılır
try {
  const sp = new URLSearchParams(window.location.search)
  const g = sp.get('git')
  if (g) {
    sessionStorage.setItem('@duyona_git', g)
    sp.delete('git')
    const q = sp.toString()
    window.history.replaceState({}, '', window.location.pathname + (q ? `?${q}` : '') + window.location.hash)
  }
} catch (e) { console.error(e) }
const APP_STORE_URL = 'https://apps.apple.com/tr/app/duyona-apps/id6766045251?l=tr'
export async function apiFetch(url, options = {}) {
  const token = localStorage.getItem('@duyona_token')
  const headers = { 'Accept': 'application/json', ...options.headers }
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(url, { ...options, headers })
  if (res.status === 401) {
    const refreshToken = localStorage.getItem('@duyona_refresh_token')
    if (refreshToken) {
      if (!_refreshing) {
        _refreshing = fetch(`${API_BASE_URL}/refresh-token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
        }).then(async r => {
          if (r.ok) {
            const d = await r.json()
            localStorage.setItem('@duyona_token', d.access_token || d.token)
            if (d.refresh_token) localStorage.setItem('@duyona_refresh_token', d.refresh_token)
            return d.access_token || d.token
          }
          localStorage.removeItem('@duyona_token')
          localStorage.removeItem('@duyona_refresh_token')
          return null
        }).finally(() => { _refreshing = null })
      }
      const newToken = await _refreshing
      if (newToken) {
        headers['Authorization'] = `Bearer ${newToken}`
        return fetch(url, { ...options, headers })
      }
      // Refresh failed - clear tokens, login ekranına düşecek
      localStorage.removeItem('@duyona_token')
      localStorage.removeItem('@duyona_refresh_token')
      localStorage.removeItem('@duyona_user')
      return res
    }
  }
  return res
}

// Ably bağlantısı teardown sırasında "Connection closed" promise reject'i fırlatıyor;
// zararsız — konsolu kirletmesin diye yutuyoruz. Başka hataları etkilemez.
if (typeof window !== 'undefined' && !window.__duyonaAblyRejectYutuldu) {
  window.__duyonaAblyRejectYutuldu = true
  window.addEventListener('unhandledrejection', (e) => {
    const msg = String(e?.reason?.message || e?.reason || '')
    if (/Connection closed|Connection to server lost|channel is being (closed|released)/i.test(msg)) e.preventDefault()
  })
}

export const MEDIA_BASE_URL = API_BASE_URL.replace(/\/api\/?$/, '')

// YYYY-MM-DD — YEREL güne göre (toISOString UTC'ye kaydırır, TR'de gece yarısı yanlış güne düşer)
export function yerelGunTarihi(d = new Date()) {
  const x = d instanceof Date ? d : new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

export function normalizeMediaUrl(url, cacheKey = '') {
  const raw = String(url || '').trim()
  if (!raw) return ''
  const absolute = /^(https?:)?\/\//i.test(raw) || raw.startsWith('blob:') || raw.startsWith('data:')
    ? raw
    : `${MEDIA_BASE_URL}/${raw.replace(/^\/+/, '')}`
  if (!cacheKey || /^(blob:|data:)/i.test(absolute)) return absolute
  return `${absolute}${absolute.includes('?') ? '&' : '?'}v=${encodeURIComponent(cacheKey)}`
}

export function getVideoType(url) {
  const value = String(url || '').toLowerCase()
  if (!value) return 'link'
  if (value.includes('youtube.com') || value.includes('youtu.be')) return 'youtube'
  if (value.includes('vimeo.com')) return 'vimeo'
  if (value.match(/\.(mp4|webm|ogg|mov|m3u8)(\?.*)?$/i)) return 'dosya'
  return 'link'
}

/* ───── Dark Mode Context ───── */
const DarkModeContext = createContext(false)
const useDarkMode = () => useContext(DarkModeContext)

/* ───── Language / i18n ───── */
const translations = {
  tr: {
    nav: { about: 'Hakkımızda', howItWorks: 'Nasıl Çalışır', faq: 'SSS', manager: 'Masa Yöneticiliği', blog: 'Blog', download: 'İndir', login: 'Giriş Yap', register: 'Kayıt Ol' },
    aboutDropdown: { whatWeDo: 'Ne yapıyoruz?', whatWeBelieve: 'Neye inanıyoruz?' },
    hero: {
      badge: 'Beta Sürecinde — Uzmanlarla Geliştiriliyor',
      heading: 'Artık',
      words: ['Yalnız Değilsin', 'Duyuluyorsun', 'Nefes Alabilirsin', 'Güçlenebilirsin', 'Kendin Olabilirsin', 'Yanında Birisi Var', 'Dinleniyorsun'],
      desc: 'Herkes iyiymiş gibi yapıyor. Burada yapmak zorunda değilsin.\nGrup sohbetlerine katıl, uzmanlarla birebir konuş.\nKendin olabildiğin bir yerdesin.',
      howItWorks: 'Nasıl Çalışır',
      metrics: { status: 'Seanslar', experts: 'Uzman', free: 'Grup sohbet' },
    },
    features: { badge: 'Özellikler', title: 'Neden Duyona?', subtitle: 'Ruh sağlığın için ihtiyacın olan her şey tek bir uygulamada.' },
    download: { title: 'Hemen İndir', subtitle: 'Duyona\'yı indir, ruh sağlığın için ilk adımı bugün at. Binlerce kişi çoktan başladı.' },
    blog: { badge: 'Blog', title: 'Ruh Sağlığı Rehberi', subtitle: 'Uzmanlarımızın kaleminden, ruh sağlığın için faydalı yazılar.', readMore: 'Devamını Oku', readTime: 'dk okuma' },
    cookie: { text: 'Deneyiminizi iyileştirmek için çerez kullanıyoruz. KVKK bilgi: info@duyona.com', accept: 'Kabul Et', reject: 'Reddet' },
    howSection: {
      badge: 'Uygulamayı Keşfet',
      title: 'Her Şey Bir Arada',
      subtitle: 'Hisset, paylaş, büyü. Her şey seninle birlikte.',
      fabLabel: '+ Butonu ile:',
      tabs: ['Ana Sayfa', 'Grup', 'Profil'],
      titles: ['Ana Sayfa', 'Grup Sohbeti', 'Profil'],
      subtitles: ['Her şey burada başlıyor', 'Birlikte daha güçlüyüz', 'Kendinle ilgilenmeye başla.'],
      descs: [
        'Hikayeler, paylaşımlar, gönderiler ve uzman içerikleriyle sana özel akış.\n+ butonuyla hızlıca içerik oluştur.',
        'Seninle benzer şeyler yaşayan insanlarla bir araya gel.\nSesli odalarda konuş, yazış veya söz alarak düşüncelerini paylaş.',
        'Ruh halini takip et, gizliliğini yönet. Snake, 2048, Sudoku ve daha fazla mini oyunla kendine zaman ayır. Her şey seninle birlikte burada.',
      ],
      fabItems: ['Şiir Paylaş', 'Hikaye Paylaş', 'Düşünce Paylaş', 'Kişi Ara'],
    },
    footer: {
      about: 'Anlatamadıkların için buradayız. Duyona, profesyonel kulaklarla kalbiniz arasındaki en güvenli köprüdür. Sadece destek değil, duyulma hakkı sunar.',
      support: 'Destek',
      howItWorks: 'Nasıl Çalışır?',
      contactUs: 'Bize Ulaşın',
      psychologist: 'Psikolog Başvurusu',
      manager: 'Masa Yöneticisi Başvurusu',
      legal: 'Yasal',
      terms: 'Kullanım Şartları',
      privacy: 'Gizlilik Politikası',
      kvkk: 'KVKK',
      cookiePolicy: 'Çerez Politikası',
      disclaimer: 'Sorumluluk Reddi',
      contact: 'İletişim',
      etbis: 'ETBİS',
      etbisSubtitle: 'Resmi karekod doğrulama alanı',
      copyright: 'Telif Hakkı © 2026 DUYONA — Tüm Hakları Saklıdır.',
    },
  },
  en: {
    nav: { about: 'About', howItWorks: 'How It Works', faq: 'FAQ', manager: 'Become a Manager', blog: 'Blog', download: 'Download', login: 'Sign In', register: 'Sign Up' },
    aboutDropdown: { whatWeDo: 'What we do', whatWeBelieve: 'What we believe' },
    hero: {
      badge: 'In Beta — Built with Experts',
      heading: 'You Are',
      words: ['Not Alone', 'Being Heard', 'Able to Breathe', 'Getting Stronger', 'Free to Be You', 'Supported', 'Being Listened To'],
      desc: 'Everyone pretends they\'re fine. You don\'t have to here.\nJoin group chats or talk one-on-one with experts.\nThis is a place where you can be yourself.',
      howItWorks: 'How It Works',
      metrics: { status: 'Sessions', experts: 'Experts', free: 'Group chat' },
    },
    features: { badge: 'Features', title: 'Why Duyona?', subtitle: 'Everything you need for your mental health in one app.' },
    download: { title: 'Download Now', subtitle: 'Download Duyona and take the first step for your mental health today. Thousands have already started.' },
    blog: { badge: 'Blog', title: 'Mental Health Guide', subtitle: 'Helpful articles from our experts for your mental health.', readMore: 'Read More', readTime: 'min read' },
    cookie: { text: 'We use cookies to improve your experience. KVKK info: info@duyona.com', accept: 'Accept', reject: 'Reject' },
    howSection: {
      badge: 'Explore the App',
      title: 'All in One Place',
      subtitle: 'Feel, share, grow. Everything is here with you.',
      fabLabel: 'With the + Button:',
      tabs: ['Home', 'Group', 'Profile'],
      titles: ['Home', 'Group Chat', 'Profile'],
      subtitles: ['Everything starts here', 'Stronger together', 'Start taking care of yourself.'],
      descs: [
        'Stories, shares, posts, and expert content — a feed personalized for you.\nQuickly create content with the + button.',
        'Connect with people who go through similar experiences.\nSpeak in voice rooms, text, or raise your hand to share your thoughts.',
        'Track your mood, manage your privacy. Play Snake, 2048, Sudoku and more mini games. Everything is here with you.',
      ],
      fabItems: ['Share Poem', 'Share Story', 'Share Thought', 'Search People'],
    },
    footer: {
      about: "We're here for what you can't put into words. Duyona is the safest bridge between professional ears and your heart. Not just support — the right to be heard.",
      support: 'Support',
      howItWorks: 'How It Works?',
      contactUs: 'Contact Us',
      psychologist: 'Psychologist Application',
      manager: 'Table Manager Application',
      legal: 'Legal',
      terms: 'Terms of Use',
      privacy: 'Privacy Policy',
      kvkk: 'KVKK',
      cookiePolicy: 'Cookie Policy',
      disclaimer: 'Disclaimer',
      contact: 'Contact',
      etbis: 'ETBIS',
      etbisSubtitle: 'Official verification QR area',
      copyright: 'Copyright © 2026 DUYONA — All Rights Reserved.',
    },
  },
}
const LangContext = createContext('tr')
const SiteContentContext = createContext(null)
const useSiteContent = () => useContext(SiteContentContext)
const useLang = () => {
  const lang = useContext(LangContext)
  const siteContent = useSiteContent()
  if (siteContent && lang === 'tr') {
    const t = { ...translations[lang] }
    const d = siteContent
    if (d.hero) {
      t.hero = {
        ...t.hero,
        badge: d.hero.heroBadge ?? t.hero.badge,
        heading: d.hero.heroBaslik ?? t.hero.heading,
        words: d.hero.heroKelimeler ? d.hero.heroKelimeler.split(',').map(w => w.trim()) : t.hero.words,
        desc: d.hero.heroAciklama ?? t.hero.desc,
        howItWorks: d.hero.heroButonText ?? t.hero.howItWorks,
      }
    }
    if (d.ozellikler) {
      t.features = {
        ...t.features,
        badge: d.ozellikler.ozelBadge ?? t.features.badge,
        title: d.ozellikler.ozelBaslik ?? t.features.title,
        subtitle: d.ozellikler.ozelAltBaslik ?? t.features.subtitle,
      }
    }
    if (d.indir) {
      t.download = {
        ...t.download,
        title: d.indir.indirBaslik ?? t.download.title,
        subtitle: d.indir.indirAciklama ?? t.download.subtitle,
      }
    }
    if (d.how) {
      t.howSection = {
        ...t.howSection,
        badge: d.how.howBadge ?? t.howSection.badge,
        title: d.how.howBaslik ?? t.howSection.title,
        subtitle: d.how.howAltBaslik ?? t.howSection.subtitle,
        fabLabel: d.how.howFabLabel ?? t.howSection.fabLabel,
        tabs: Array.isArray(d.how.howTabs) ? d.how.howTabs.map(h => h.tab) : t.howSection.tabs,
        titles: Array.isArray(d.how.howTabs) ? d.how.howTabs.map(h => h.baslik) : t.howSection.titles,
        subtitles: Array.isArray(d.how.howTabs) ? d.how.howTabs.map(h => h.altBaslik) : t.howSection.subtitles,
        descs: Array.isArray(d.how.howTabs) ? d.how.howTabs.map(h => h.aciklama) : t.howSection.descs,
        fabItems: Array.isArray(d.how.howFabItems) ? d.how.howFabItems : t.howSection.fabItems,
      }
    }
    if (d.blog) {
      t.blog = { ...t.blog, badge: d.blog.blogBadge ?? t.blog.badge, title: d.blog.blogBaslik ?? t.blog.title, subtitle: d.blog.blogAltBaslik ?? t.blog.subtitle }
    }
    if (d.footer) {
      t.footer = {
        ...t.footer,
        about: d.footer.footerAciklama ?? t.footer.about,
        copyright: d.footer.footerCopyright ?? t.footer.copyright,
      }
    }
    if (d.navbar) {
      t.nav = {
        ...t.nav,
        about: d.navbar.navHakkimizda ?? t.nav.about,
        howItWorks: d.navbar.navNasilCalisir ?? t.nav.howItWorks,
        faq: d.navbar.navSss ?? t.nav.faq,
        blog: d.navbar.navBlog ?? t.nav.blog,
        download: d.navbar.navIndir ?? t.nav.download,
        login: d.navbar.navGiris ?? t.nav.login,
        register: d.navbar.navKayit ?? t.nav.register,
      }
      t.aboutDropdown = {
        ...t.aboutDropdown,
        whatWeDo: d.navbar.navNeYapiyoruz ?? t.aboutDropdown.whatWeDo,
        whatWeBelieve: d.navbar.navNeyeInaniyoruz ?? t.aboutDropdown.whatWeBelieve,
      }
    }
    return { lang, t }
  }
  return { lang, t: translations[lang] }
}

/* ───── Animation Variants ───── */
const fadeUp = {
  hidden: { opacity: 0, y: 40 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.12, ease: [0.25, 0.46, 0.45, 0.94] },
  }),
}


const scaleUp = {
  hidden: { opacity: 0, scale: 0.8 },
  visible: (i = 0) => ({
    opacity: 1,
    scale: 1,
    transition: { duration: 0.5, delay: i * 0.1, type: 'spring', stiffness: 100 },
  }),
}

const stagger = {
  visible: { transition: { staggerChildren: 0.1 } },
}


/* ───── Data ───── */
const features = [
  {
    icon: '🧠',
    title: { tr: 'Uzman Psikologlar', en: 'Expert Psychologists' },
    desc: { tr: 'Alanında deneyimli, lisanslı psikologlarla güvenli ve gizli görüşmeler yapın.', en: 'Have safe and confidential sessions with experienced, licensed psychologists.' },
    color: 'from-purple-50 to-purple-100/50',
  },
  {
    icon: '🎨',
    title: { tr: 'Renk Terapisi', en: 'Color Therapy' },
    desc: { tr: '8 yönlü simetrik desenler çizerek zihnini rahatlatacak yaratıcı terapi deneyimi.', en: 'A creative therapy experience that relaxes your mind by drawing 8-way symmetric patterns.' },
    color: 'from-pink-50 to-pink-100/50',
  },
  {
    icon: '📊',
    title: { tr: 'Ruh Hali Takibi', en: 'Mood Tracking' },
    desc: { tr: 'Günlük ruh halini kaydet, çiçek streak oluştur, haftalık ve aylık gelişimini gör.', en: 'Log your daily mood, build flower streaks, and see your weekly and monthly progress.' },
    color: 'from-blue-50 to-blue-100/50',
  },
  {
    icon: '🎮',
    title: { tr: 'Terapi Oyunları', en: 'Therapy Games' },
    desc: { tr: 'Snake, 2048 ve daha fazlası — oyun oynayarak stresini azalt, eğlenerek rahatlat.', en: 'Snake, 2048 and more — reduce stress and relax by playing games.' },
    color: 'from-green-50 to-green-100/50',
  },
  {
    icon: '🤝',
    title: { tr: 'Teklif Sistemi', en: 'Offer System' },
    desc: { tr: 'İhtiyacını anlat, uzman psikologlar sana özel teklifler göndersin.', en: 'Describe your needs and let expert psychologists send you personalized offers.' },
    color: 'from-amber-50 to-amber-100/50',
  },
  {
    icon: '🔒',
    title: { tr: 'Tam Gizlilik', en: 'Full Privacy' },
    desc: { tr: 'Anonim kullanım seçeneği ile tamamen güvenli ve özel bir terapi deneyimi.', en: 'A completely safe and private therapy experience with anonymous usage option.' },
    color: 'from-slate-50 to-slate-100/50',
  },
]

const stats = [
  { value: 20, suffix: '+', label: { tr: 'Uzman Psikolog', en: 'Expert Psychologists' } },
  { value: 3, suffix: '', label: { tr: 'Terapi Aracı', en: 'Therapy Tools' } },
  { value: 5, suffix: '', label: { tr: 'Uygulama Ekranı', en: 'App Screens' } },
  { value: 7, suffix: '/24', label: { tr: 'Destek', en: 'Support' } },
]

const steps = [
  { num: '01', title: { tr: 'Başla', en: 'Start' }, desc: { tr: 'Birkaç dakikada hesabını oluştur, ihtiyacına uygun destek alanlarını seç ve Duyona topluluğuna katıl.', en: 'Create your account in minutes, choose the support areas that fit you and join the Duyona community.' }, icon: '✨' },
  { num: '02', title: { tr: 'Keşfet', en: 'Explore' }, desc: { tr: 'İnsanların düşüncelerini, yaşadıklarını ve sorunlarını gör. Senin hissettiklerini yaşayan pek çok kişi var, burada yalnız değilsin.', en: 'See what others think, experience and struggle with. Many people feel exactly what you feel — you are not alone here.' }, icon: '🔍' },
  { num: '03', title: { tr: 'Paylaş', en: 'Share' }, desc: { tr: 'Kendi hikâyeni anlat, sohbetlere katıl ve seni anlayan insanlarla bağ kur.', en: 'Tell your own story, join the conversations and connect with people who understand you.' }, icon: '💬' },
  { num: '04', title: { tr: 'Yaşa', en: 'Live' }, desc: { tr: 'Sana en uygun psikologla bireysel terapi seansını web üzerinden planla; ücretsiz grup sohbetleri için Duyona mobil uygulamasını kullan.', en: 'Plan your one-on-one therapy session with the right psychologist on the web; use the Duyona mobile app for free group chats.' }, icon: '🚀' },
]

const testimonials = [
  {
    name: 'Elif K.',
    role: { tr: 'Öğretmen', en: 'Teacher' },
    text: { tr: 'Duyona sayesinde ilk kez bir psikologla görüşmeye cesaret ettim. Anonim olabilmek çok güven verici.', en: 'Thanks to Duyona, I dared to talk to a psychologist for the first time. Being anonymous is very reassuring.' },
    avatar: '👩‍🏫',
    rating: 5,
  },
  {
    name: 'Ahmet Y.',
    role: { tr: 'Yazılım Geliştirici', en: 'Software Developer' },
    text: { tr: 'Ruh hali takibi özelliği harika. Kendimi daha iyi tanımaya başladım. Streak sistemi motivasyon veriyor.', en: 'The mood tracking feature is amazing. I started to know myself better. The streak system is motivating.' },
    avatar: '👨‍💻',
    rating: 5,
  },
  {
    name: 'Zeynep M.',
    role: { tr: 'Üniversite Öğrencisi', en: 'University Student' },
    text: { tr: 'Renk terapisi benim için meditasyon gibi. Sınavlardan önce mutlaka kullanıyorum, çok rahatlatıcı.', en: 'Color therapy is like meditation for me. I always use it before exams, very relaxing.' },
    avatar: '👩‍🎓',
    rating: 5,
  },
]

const faqs = [
  {
    q: { tr: 'Duyona ücretsiz mi?', en: 'Is Duyona free?' },
    a: { tr: 'Evet! Duyona\'yı ücretsiz indirebilir, ruh hali takibi, terapi oyunları ve renk terapisi gibi birçok özelliği ücretsiz kullanabilirsiniz. Psikolog görüşmeleri ayrıca ücretlendirilir.', en: 'Yes! You can download Duyona for free and use many features like mood tracking, therapy games and color therapy for free. Psychologist sessions are charged separately.' },
  },
  {
    q: { tr: 'Bilgilerim güvende mi?', en: 'Is my data safe?' },
    a: { tr: 'Kesinlikle. Tüm verileriniz şifreli olarak saklanır. Anonim kullanım seçeneği ile kimliğinizi gizli tutabilirsiniz. Gizlilik bizim önceliğimiz.', en: 'Absolutely. All your data is stored encrypted. You can keep your identity hidden with the anonymous usage option. Privacy is our priority.' },
  },
  {
    q: { tr: 'Nasıl psikolog seçebilirim?', en: 'How can I choose a psychologist?' },
    a: { tr: 'Uzmanlık alanı, deneyim ve kullanıcı yorumlarına göre filtreleyebilir veya teklif sistemi ile ihtiyacınızı anlatıp psikologların size ulaşmasını sağlayabilirsiniz.', en: 'You can filter by specialty, experience and user reviews, or use the offer system to describe your needs and let psychologists reach out to you.' },
  },
  {
    q: { tr: 'Terapi oyunları gerçekten işe yarıyor mu?', en: 'Do therapy games really work?' },
    a: { tr: 'Evet! Bilişsel terapi oyunları dikkat dağıtma, odaklanma ve stres azaltma konusunda bilimsel olarak desteklenmektedir. Snake ve 2048 gibi oyunlar zihinsel rahatlama sağlar.', en: 'Yes! Cognitive therapy games are scientifically supported for distraction, focus and stress reduction. Games like Snake and 2048 provide mental relaxation.' },
  },
]

export const blogPosts = [
  {
    id: 1,
    category: { tr: 'Anksiyete', en: 'Anxiety' },
    title: { tr: 'Anksiyete ile Başa Çıkmanın 5 Etkili Yolu', en: '5 Effective Ways to Cope with Anxiety' },
    excerpt: { tr: 'Günlük hayatta anksiyeteyi azaltmak için uygulayabileceğiniz bilimsel temelli stratejiler.', en: 'Evidence-based strategies you can apply in daily life to reduce anxiety.' },
    readTime: '5 dk',
    gradient: 'from-violet-500 to-purple-600',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456z" /></svg>,
    content: {
      tr: [
        { type: 'p', text: 'Anksiyete, modern yaşamın en yaygın ruhsal sağlık sorunlarından biridir. Türkiye\'de her 4 kişiden 1\'i hayatının bir döneminde anksiyete bozukluğu yaşamaktadır. Peki bu durumla nasıl başa çıkabiliriz?' },
        { type: 'h', text: '1. Derin Nefes Egzersizleri' },
        { type: 'p', text: '4-7-8 tekniği ile nefes alın: 4 saniye burundan nefes alın, 7 saniye tutun, 8 saniye ağızdan verin. Bu teknik parasempatik sinir sistemini aktive ederek kalp atış hızını düşürür ve sakinleşmenizi sağlar.' },
        { type: 'h', text: '2. Bilişsel Yeniden Yapılandırma' },
        { type: 'p', text: 'Olumsuz düşüncelerinizi fark edin ve sorgulayın. "Her şey kötü olacak" yerine "Bu düşünce gerçeği yansıtıyor mu?" diye kendinize sorun. Düşünce günlüğü tutmak bu konuda çok etkilidir.' },
        { type: 'h', text: '3. Düzenli Fiziksel Aktivite' },
        { type: 'p', text: 'Haftada en az 150 dakika orta yoğunlukta egzersiz, anksiyete belirtilerini %30-40 oranında azaltabilir. Yürüyüş, yüzme veya yoga tercih edebilirsiniz.' },
        { type: 'h', text: '4. Mindfulness Meditasyonu' },
        { type: 'p', text: 'Günde 10 dakika farkındalık meditasyonu yaparak zihninizi "şu an"a odaklayın. Araştırmalar, 8 haftalık düzenli meditasyonun beyin yapısında kalıcı değişiklikler oluşturduğunu göstermektedir.' },
        { type: 'h', text: '5. Profesyonel Destek' },
        { type: 'p', text: 'Anksiyete günlük yaşamınızı olumsuz etkiliyorsa, bir psikologdan destek almaktan çekinmeyin. Bilişsel Davranışçı Terapi (BDT), anksiyete tedavisinde en etkili yöntemlerden biridir.' },
        { type: 'tip', text: 'Duyona uygulamasından uzman psikologlarla güvenli ve anonim görüşmeler yapabilirsiniz.' },
      ],
      en: [
        { type: 'p', text: 'Anxiety is one of the most common mental health issues of modern life. 1 in 4 people experience an anxiety disorder at some point. So how can we cope with it?' },
        { type: 'h', text: '1. Deep Breathing Exercises' },
        { type: 'p', text: 'Use the 4-7-8 technique: inhale through your nose for 4 seconds, hold for 7 seconds, exhale through your mouth for 8 seconds. This activates the parasympathetic nervous system, lowering heart rate and promoting calm.' },
        { type: 'h', text: '2. Cognitive Restructuring' },
        { type: 'p', text: 'Notice and challenge negative thoughts. Instead of "Everything will go wrong," ask yourself "Does this thought reflect reality?" Keeping a thought journal is very effective.' },
        { type: 'h', text: '3. Regular Physical Activity' },
        { type: 'p', text: 'At least 150 minutes of moderate exercise per week can reduce anxiety symptoms by 30-40%. Walking, swimming, or yoga are great options.' },
        { type: 'h', text: '4. Mindfulness Meditation' },
        { type: 'p', text: 'Spend 10 minutes daily on mindfulness meditation to anchor your mind in the present. Studies show 8 weeks of regular meditation creates lasting brain changes.' },
        { type: 'h', text: '5. Professional Support' },
        { type: 'p', text: 'If anxiety negatively impacts your daily life, don\'t hesitate to seek help from a psychologist. Cognitive Behavioral Therapy (CBT) is one of the most effective treatments.' },
        { type: 'tip', text: 'You can have safe and anonymous sessions with expert psychologists through the Duyona app.' },
      ],
    },
  },
  {
    id: 2,
    category: { tr: 'Tükenmişlik', en: 'Burnout' },
    title: { tr: 'Tükenmişlik Sendromu Nedir? Belirtileri ve Çözümleri', en: 'What is Burnout Syndrome? Signs and Solutions' },
    excerpt: { tr: 'İş hayatında tükenmişliği tanıma ve profesyonel destek alma rehberi.', en: 'A guide to recognizing burnout at work and getting professional support.' },
    readTime: '7 dk',
    gradient: 'from-amber-500 to-orange-500',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21 10.5h.375c.621 0 1.125.504 1.125 1.125v2.25c0 .621-.504 1.125-1.125 1.125H21M4.5 10.5H18V15H4.5v-4.5zM3.75 18h15A2.25 2.25 0 0021 15.75v-6a2.25 2.25 0 00-2.25-2.25h-15A2.25 2.25 0 001.5 9.75v6A2.25 2.25 0 003.75 18z" /></svg>,
    content: {
      tr: [
        { type: 'p', text: 'Tükenmişlik sendromu, Dünya Sağlık Örgütü tarafından "iş yerinde kronik stresin başarılı bir şekilde yönetilememesi sonucu ortaya çıkan bir sendrom" olarak tanımlanmıştır.' },
        { type: 'h', text: 'Belirtileri Nelerdir?' },
        { type: 'p', text: 'Sürekli yorgunluk ve enerji kaybı, işe karşı ilgisizlik ve motivasyon düşüklüğü, verimlilikte belirgin azalma, uyku bozuklukları, baş ağrısı ve kas gerginliği gibi fiziksel belirtiler.' },
        { type: 'h', text: '3 Temel Boyutu' },
        { type: 'p', text: '1) Duygusal tükenme — kendinizi boşalmış hissedersiniz. 2) Duyarsızlaşma — işe ve insanlara mesafeli yaklaşırsınız. 3) Kişisel başarı hissinde azalma — "Yeterince iyi değilim" düşüncesi hakim olur.' },
        { type: 'h', text: 'Ne Yapmalı?' },
        { type: 'p', text: 'Sınır koymayı öğrenin, düzenli mola verin, hobiler edinin, sosyal destek ağınızı güçlendirin. Gerekirse iş yükünüzü yöneticinizle konuşun.' },
        { type: 'tip', text: 'Duyona\'daki grup sohbetlerinde benzer deneyimleri yaşayan kişilerle destek ağı oluşturabilirsiniz.' },
      ],
      en: [
        { type: 'p', text: 'Burnout syndrome is defined by the WHO as "a syndrome resulting from chronic workplace stress that has not been successfully managed."' },
        { type: 'h', text: 'What Are the Symptoms?' },
        { type: 'p', text: 'Constant fatigue and energy loss, disinterest and low motivation at work, significant decrease in productivity, sleep disorders, headaches, and muscle tension.' },
        { type: 'h', text: '3 Core Dimensions' },
        { type: 'p', text: '1) Emotional exhaustion — feeling drained. 2) Depersonalization — becoming distant from work and people. 3) Reduced personal accomplishment — "I\'m not good enough" becomes dominant.' },
        { type: 'h', text: 'What Should You Do?' },
        { type: 'p', text: 'Learn to set boundaries, take regular breaks, find hobbies, and strengthen your social support network. If needed, discuss your workload with your manager.' },
        { type: 'tip', text: 'Join group chats on Duyona to build a support network with people who share similar experiences.' },
      ],
    },
  },
  {
    id: 3,
    category: { tr: 'İlişkiler', en: 'Relationships' },
    title: { tr: 'Sağlıklı İlişki Kurmanın Psikolojik Temelleri', en: 'Psychological Foundations of Healthy Relationships' },
    excerpt: { tr: 'Bağlanma stilleri, iletişim becerileri ve ilişkilerde duygusal zeka üzerine.', en: 'On attachment styles, communication skills, and emotional intelligence in relationships.' },
    readTime: '6 dk',
    gradient: 'from-pink-500 to-rose-500',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" /></svg>,
    content: {
      tr: [
        { type: 'p', text: 'Sağlıklı ilişkiler kurmak, psikolojik iyi oluşun temel taşlarından biridir. Araştırmalar, güçlü sosyal bağların yaşam kalitesini ve hatta ömrü artırdığını göstermektedir.' },
        { type: 'h', text: 'Bağlanma Stilleri' },
        { type: 'p', text: 'Güvenli bağlanma, kaçıngan bağlanma, kaygılı bağlanma ve dezorganize bağlanma olmak üzere 4 temel stil vardır. Kendi bağlanma stilinizi anlamak, ilişki kalıplarınızı değiştirmenin ilk adımıdır.' },
        { type: 'h', text: 'Etkili İletişim' },
        { type: 'p', text: '"Sen" dili yerine "Ben" dilini kullanın. "Sen hiç dinlemiyorsun" yerine "Ben dinlenmediğimi hissediyorum" demek çatışmayı azaltır ve empatiyi artırır.' },
        { type: 'h', text: 'Duygusal Zeka' },
        { type: 'p', text: 'Kendi duygularınızı tanıma, yönetme ve karşınızdakinin duygularını anlama becerisi ilişkilerin kalitesini doğrudan etkiler.' },
        { type: 'tip', text: 'Duyona\'da çift terapisi konusunda uzman psikologlarla görüşme yapabilirsiniz.' },
      ],
      en: [
        { type: 'p', text: 'Building healthy relationships is fundamental to psychological well-being. Research shows strong social bonds increase quality of life and even lifespan.' },
        { type: 'h', text: 'Attachment Styles' },
        { type: 'p', text: 'There are 4 main styles: secure, avoidant, anxious, and disorganized. Understanding your attachment style is the first step to changing relationship patterns.' },
        { type: 'h', text: 'Effective Communication' },
        { type: 'p', text: 'Use "I" language instead of "You" language. Saying "I feel unheard" instead of "You never listen" reduces conflict and increases empathy.' },
        { type: 'h', text: 'Emotional Intelligence' },
        { type: 'p', text: 'The ability to recognize and manage your emotions and understand others\' feelings directly impacts relationship quality.' },
        { type: 'tip', text: 'You can consult expert psychologists specializing in couples therapy on Duyona.' },
      ],
    },
  },
  {
    id: 4,
    category: { tr: 'Mindfulness', en: 'Mindfulness' },
    title: { tr: 'Günlük Meditasyon: 10 Dakikada Zihninizi Dinlendirin', en: 'Daily Meditation: Rest Your Mind in 10 Minutes' },
    excerpt: { tr: 'Başlangıç seviyesinden ileri düzeye meditasyon teknikleri ve günlük rutininize nasıl eklersiniz.', en: 'Meditation techniques from beginner to advanced and how to add them to your daily routine.' },
    readTime: '4 dk',
    gradient: 'from-cyan-500 to-blue-500',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
    content: {
      tr: [
        { type: 'p', text: 'Meditasyon, binlerce yıldır uygulanan ve modern bilimin de desteklediği güçlü bir zihinsel sağlık aracıdır. Her gün sadece 10 dakika ayırarak bile önemli faydalar elde edebilirsiniz.' },
        { type: 'h', text: 'Nefes Meditasyonu (Başlangıç)' },
        { type: 'p', text: 'Rahat bir pozisyonda oturun, gözlerinizi kapatın. Sadece nefesinize odaklanın. Düşünceler geldiğinde yargılamadan fark edin ve tekrar nefese dönün. 5 dakika ile başlayın.' },
        { type: 'h', text: 'Vücut Taraması (Orta Seviye)' },
        { type: 'p', text: 'Ayak parmaklarınızdan başlayarak vücudunuzun her bölgesine sırayla dikkatinizi yöneltin. Gerginlik hissettiğiniz bölgeleri fark edin ve nefesle gevşetin.' },
        { type: 'h', text: 'Günlük Rutininize Nasıl Eklersiniz?' },
        { type: 'p', text: 'Sabah uyanır uyanmaz veya yatmadan önce 10 dakika ayırın. Telefon hatırlatıcısı kurun. Aynı saatte, aynı yerde yapın. İlk 21 gün alışkanlık oluşturma sürecidir — sabırlı olun.' },
        { type: 'tip', text: 'Duyona\'daki Renk Terapisi özelliği, meditasyonla birleştirilmiş yaratıcı bir rahatlama deneyimi sunar.' },
      ],
      en: [
        { type: 'p', text: 'Meditation is a powerful mental health tool practiced for thousands of years and supported by modern science. Just 10 minutes a day can yield significant benefits.' },
        { type: 'h', text: 'Breath Meditation (Beginner)' },
        { type: 'p', text: 'Sit comfortably, close your eyes. Focus only on your breath. When thoughts arise, notice them without judgment and return to the breath. Start with 5 minutes.' },
        { type: 'h', text: 'Body Scan (Intermediate)' },
        { type: 'p', text: 'Starting from your toes, direct attention to each part of your body in sequence. Notice areas of tension and relax them with your breath.' },
        { type: 'h', text: 'How to Add It to Your Routine?' },
        { type: 'p', text: 'Set aside 10 minutes right after waking up or before bed. Set a phone reminder. Same time, same place. The first 21 days are habit-forming — be patient.' },
        { type: 'tip', text: 'Duyona\'s Color Therapy feature offers a creative relaxation experience combined with meditation.' },
      ],
    },
  },
  {
    id: 5,
    category: { tr: 'Özsaygı', en: 'Self-Esteem' },
    title: { tr: 'Kendine Değer Vermeyi Öğrenmek', en: 'Learning to Value Yourself' },
    excerpt: { tr: 'Özsaygını güçlendirmek için atabileceğin küçük ama etkili adımlar.', en: 'Small but effective steps you can take to strengthen your self-esteem.' },
    readTime: '5 dk',
    gradient: 'from-emerald-500 to-teal-500',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" /></svg>,
    content: {
      tr: [
        { type: 'p', text: 'Özsaygı, kendimize olan değer biçimimizdir. Düşük özsaygı, hayatın her alanını olumsuz etkiler — ilişkilerden kariyer kararlarına kadar.' },
        { type: 'h', text: 'Olumsuz İç Sesi Fark Et' },
        { type: 'p', text: '"Ben yetersizim", "Bunu hak etmiyorum" gibi düşünceler otomatik olarak gelir. İlk adım bunları fark etmek ve sorgulamaktır. Bu düşünceler gerçek mi, yoksa alışkanlık mı?' },
        { type: 'h', text: 'Küçük Başarıları Kutla' },
        { type: 'p', text: 'Her gün yaptığın bir şeyi takdir et. Bugün bir arkadaşına destek oldun mu? Bir görevi tamamladın mı? Bunlar kutlanmayı hak ediyor.' },
        { type: 'h', text: 'Sınır Koymayı Öğren' },
        { type: 'p', text: 'Hayır diyebilmek özsaygının temelidir. Başkalarının beklentilerine sürekli evet demek, kendi değerini aşındırır.' },
        { type: 'h', text: 'Kendine Şefkat Göster' },
        { type: 'p', text: 'Hata yaptığında kendine en iyi arkadaşına davranır gibi davran. Mükemmel olmak zorunda değilsin — insan olmak yeterli.' },
        { type: 'tip', text: 'Duyona\'da ruh hali takibi yaparak kendinle ilgili farkındalığını artırabilirsin.' },
      ],
      en: [
        { type: 'p', text: 'Self-esteem is how we value ourselves. Low self-esteem negatively affects every area of life — from relationships to career decisions.' },
        { type: 'h', text: 'Notice Your Negative Inner Voice' },
        { type: 'p', text: '"I\'m not enough", "I don\'t deserve this" — these thoughts come automatically. The first step is noticing and questioning them. Are they true or just habits?' },
        { type: 'h', text: 'Celebrate Small Wins' },
        { type: 'p', text: 'Appreciate something you did today. Did you support a friend? Complete a task? These deserve celebration.' },
        { type: 'h', text: 'Learn to Set Boundaries' },
        { type: 'p', text: 'Being able to say no is the foundation of self-esteem. Constantly saying yes to others\' expectations erodes your own value.' },
        { type: 'h', text: 'Show Yourself Compassion' },
        { type: 'p', text: 'When you make a mistake, treat yourself like you would your best friend. You don\'t have to be perfect — being human is enough.' },
        { type: 'tip', text: 'Track your mood on Duyona to increase your self-awareness.' },
      ],
    },
  },
  {
    id: 6,
    category: { tr: 'Uyku', en: 'Sleep' },
    title: { tr: 'Uyku ve Ruh Sağlığı Arasındaki Bağlantı', en: 'The Connection Between Sleep and Mental Health' },
    excerpt: { tr: 'Kaliteli uykunun psikolojik sağlığın üzerindeki etkisi ve uyku hijyeni önerileri.', en: 'The impact of quality sleep on psychological health and sleep hygiene tips.' },
    readTime: '6 dk',
    gradient: 'from-indigo-500 to-blue-600',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" /></svg>,
    content: {
      tr: [
        { type: 'p', text: 'Uyku, beynin kendini onarma ve duyguları düzenleme zamanıdır. Yetersiz uyku, anksiyete, depresyon ve odaklanma güçlüğüne yol açar.' },
        { type: 'h', text: 'Uyku Hijyeni Nedir?' },
        { type: 'p', text: 'Uyku hijyeni, kaliteli uyku için oluşturulan alışkanlıklardır. Düzenli uyku saati, karanlık oda ve ekransız son 30 dakika bunların başında gelir.' },
        { type: 'h', text: '7-9 Saat Kuralı' },
        { type: 'p', text: 'Yetişkinlerin günde 7-9 saat uyuması önerilir. 6 saatten az uyku, bilişsel fonksiyonları %25 oranında düşürür.' },
        { type: 'h', text: 'Uyku ve Duygusal Düzenleme' },
        { type: 'p', text: 'Araştırmalar, bir gece uykusuz kalmanın amigdala aktivitesini %60 artırdığını gösteriyor. Bu, duygusal tepkilerin kontrolsüzleşmesi demek.' },
        { type: 'h', text: 'Pratik Öneriler' },
        { type: 'p', text: 'Yatmadan 2 saat önce kafein almayın. Odanızı 18-20°C\'de tutun. Lavanta veya papatya çayı rahatlatıcı etki yapar.' },
        { type: 'tip', text: 'Duyona\'daki Renk Terapisi, yatmadan önce zihninizi sakinleştirmek için ideal bir araç.' },
      ],
      en: [
        { type: 'p', text: 'Sleep is the brain\'s time to repair itself and regulate emotions. Insufficient sleep leads to anxiety, depression, and difficulty concentrating.' },
        { type: 'h', text: 'What is Sleep Hygiene?' },
        { type: 'p', text: 'Sleep hygiene is the set of habits for quality sleep. Regular sleep schedule, dark room, and screen-free last 30 minutes are the essentials.' },
        { type: 'h', text: 'The 7-9 Hour Rule' },
        { type: 'p', text: 'Adults are recommended to sleep 7-9 hours daily. Less than 6 hours reduces cognitive functions by 25%.' },
        { type: 'h', text: 'Sleep and Emotional Regulation' },
        { type: 'p', text: 'Research shows that one night without sleep increases amygdala activity by 60%. This means emotional responses become uncontrolled.' },
        { type: 'h', text: 'Practical Tips' },
        { type: 'p', text: 'Avoid caffeine 2 hours before bed. Keep your room at 18-20°C. Lavender or chamomile tea has a calming effect.' },
        { type: 'tip', text: 'Duyona\'s Color Therapy is an ideal tool to calm your mind before bed.' },
      ],
    },
  },
  {
    id: 7,
    category: { tr: 'Dijital Sağlık', en: 'Digital Health' },
    title: { tr: 'Sosyal Medyanın Mental Sağlığa Etkisi', en: 'The Impact of Social Media on Mental Health' },
    excerpt: { tr: 'Sosyal medya kullanımını bilinçli hale getirmek için bilmen gerekenler.', en: 'What you need to know to make your social media use more mindful.' },
    readTime: '5 dk',
    gradient: 'from-sky-500 to-cyan-500',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" /></svg>,
    content: {
      tr: [
        { type: 'p', text: 'Sosyal medya hayatımızın ayrılmaz bir parçası haline geldi. Ancak araştırmalar, aşırı kullanımın özsaygı, kaygı ve yalnızlık hissini artırdığını gösteriyor.' },
        { type: 'h', text: 'Karşılaştırma Tuzağı' },
        { type: 'p', text: 'İnsanlar sosyal medyada en iyi anlarını paylaşır. Başkalarının "mükemmel" hayatlarıyla kendini karşılaştırmak, gerçekçi olmayan beklentiler yaratır.' },
        { type: 'h', text: 'FOMO — Kaçırma Korkusu' },
        { type: 'p', text: '"Herkes eğleniyor, ben dışarıdayım" hissi sosyal medyanın en yaygın yan etkisidir. Bu his sürekli telefona bakma dürtüsünü tetikler.' },
        { type: 'h', text: 'Dijital Detoks Nasıl Yapılır?' },
        { type: 'p', text: 'Günde 1 saat ekransız zaman ayırın. Bildirim ayarlarını sadeleştirin. Yatmadan 1 saat önce telefonu bırakın. Hafta sonları sosyal medya molası verin.' },
        { type: 'h', text: 'Bilinçli Kullanım' },
        { type: 'p', text: 'Takip ettiğiniz hesapları gözden geçirin. Size iyi hissettiren içerikleri tercih edin. Pasif kaydırma yerine aktif etkileşim kurun.' },
        { type: 'tip', text: 'Duyona\'da anonim paylaşım yaparak yargılanma kaygısı olmadan kendini ifade edebilirsin.' },
      ],
      en: [
        { type: 'p', text: 'Social media has become an integral part of our lives. However, research shows that excessive use increases self-esteem issues, anxiety, and feelings of loneliness.' },
        { type: 'h', text: 'The Comparison Trap' },
        { type: 'p', text: 'People share their best moments on social media. Comparing yourself to others\' "perfect" lives creates unrealistic expectations.' },
        { type: 'h', text: 'FOMO — Fear of Missing Out' },
        { type: 'p', text: '"Everyone is having fun, I\'m left out" is the most common side effect of social media. This feeling triggers the urge to constantly check your phone.' },
        { type: 'h', text: 'How to Do a Digital Detox?' },
        { type: 'p', text: 'Set aside 1 screen-free hour daily. Simplify notification settings. Put your phone away 1 hour before bed. Take social media breaks on weekends.' },
        { type: 'h', text: 'Mindful Usage' },
        { type: 'p', text: 'Review the accounts you follow. Choose content that makes you feel good. Engage actively instead of passive scrolling.' },
        { type: 'tip', text: 'Share anonymously on Duyona to express yourself without fear of judgment.' },
      ],
    },
  },
  {
    id: 8,
    category: { tr: 'Öfke Yönetimi', en: 'Anger Management' },
    title: { tr: 'Öfkeyle Sağlıklı Başa Çıkma Yolları', en: 'Healthy Ways to Deal with Anger' },
    excerpt: { tr: 'Öfke duygusunu anlamak, kabul etmek ve sağlıklı şekilde ifade etmek için rehber.', en: 'A guide to understanding, accepting, and expressing anger in a healthy way.' },
    readTime: '6 dk',
    gradient: 'from-red-500 to-rose-600',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z" /><path strokeLinecap="round" strokeLinejoin="round" d="M12 18a3.75 3.75 0 00.495-7.467 5.99 5.99 0 00-1.925 3.546 5.974 5.974 0 01-2.133-1.001A3.75 3.75 0 0012 18z" /></svg>,
    content: {
      tr: [
        { type: 'p', text: 'Öfke, doğal ve sağlıklı bir duygudur. Sorun öfkenin kendisi değil, onu nasıl ifade ettiğimizdir. Kontrol edilemeyen öfke ilişkileri, sağlığı ve iş hayatını ciddi şekilde etkiler.' },
        { type: 'h', text: 'Öfkenin Kaynağını Anla' },
        { type: 'p', text: 'Öfke genellikle ikincil bir duygudur. Altında korku, hayal kırıklığı, haksızlığa uğramışlık veya çaresizlik yatar. Gerçek duyguyu bulmak, çözümün ilk adımıdır.' },
        { type: 'h', text: 'STOP Tekniği' },
        { type: 'p', text: 'Dur (Stop) — Bir adım geri çekil. Nefes Al (Take a breath) — 4-7-8 tekniğini uygula. Gözlemle (Observe) — Bedeninde ne hissediyorsun? İlerle (Proceed) — Bilinçli bir yanıt ver.' },
        { type: 'h', text: 'Fiziksel Boşalma' },
        { type: 'p', text: 'Öfke bedende birikim yapar. Hızlı yürüyüş, boks, veya sadece buz gibi su ile yüz yıkamak bile stres hormonlarını düşürür.' },
        { type: 'h', text: 'İletişimde "Ben" Dili' },
        { type: 'p', text: '"Sen hep böyle yapıyorsun!" yerine "Bu durum beni üzüyor" demek, karşı tarafı savunmaya itmek yerine empatiyi tetikler.' },
        { type: 'tip', text: 'Duyona\'daki terapi oyunları, anlık öfke anlarında dikkatini dağıtarak sakinleşmene yardımcı olabilir.' },
      ],
      en: [
        { type: 'p', text: 'Anger is a natural and healthy emotion. The problem isn\'t anger itself, but how we express it. Uncontrolled anger seriously affects relationships, health, and work life.' },
        { type: 'h', text: 'Understand the Source of Anger' },
        { type: 'p', text: 'Anger is usually a secondary emotion. Beneath it lies fear, disappointment, injustice, or helplessness. Finding the real emotion is the first step to the solution.' },
        { type: 'h', text: 'The STOP Technique' },
        { type: 'p', text: 'Stop — Step back. Take a breath — Use the 4-7-8 technique. Observe — What do you feel in your body? Proceed — Give a conscious response.' },
        { type: 'h', text: 'Physical Release' },
        { type: 'p', text: 'Anger accumulates in the body. A brisk walk, boxing, or even washing your face with ice-cold water lowers stress hormones.' },
        { type: 'h', text: '"I" Language in Communication' },
        { type: 'p', text: 'Saying "This situation upsets me" instead of "You always do this!" triggers empathy rather than pushing the other person to be defensive.' },
        { type: 'tip', text: 'Duyona\'s therapy games can help you calm down by distracting your attention during moments of anger.' },
      ],
    },
  },
]


/* ───── CountUp Component ───── */
function CountUp({ end, suffix = '', duration = 1800 }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true })
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (!isInView) return
    let startTime = null
    let rafId
    const animate = (timestamp) => {
      if (!startTime) startTime = timestamp
      const progress = Math.min((timestamp - startTime) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setCount(Math.floor(eased * end))
      if (progress < 1) {
        rafId = requestAnimationFrame(animate)
      } else {
        setCount(end)
      }
    }
    rafId = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(rafId)
  }, [end, duration, isInView])

  return <span ref={ref}>{count}{suffix}</span>
}

/* ───── Logo Component ───── */
export function DuyonaLogo({ size = 32 }) {
  const radius = size < 40 ? 'rounded-lg' : 'rounded-2xl'
  return (
    <div
      className={`bg-primary flex items-center justify-center ${radius} overflow-hidden`}
      style={{ width: size, height: size }}
    >
      <img
        src="/logo.png"
        alt="Duyona"
        className="object-contain"
        style={{ width: size * 0.75, height: size * 0.75 }}
      />
    </div>
  )
}

/* ───── Components ───── */

/* ───── Dropdown İçerikleri ───── */
const dropdownData = {
  'Hakkımızda': {
    type: 'about',
    intro: { tr: 'Duyona, psikolojik desteğin bir lüks değil, bir ihtiyaç olduğunu bilen bir ekip tarafından kuruldu. Maddi gücü olmayan, kendini yalnız hisseden, nereden yardım alacağını bilemeyen herkes için bir nefes alanı oluşturmak istedik.', en: 'Duyona was founded by a team that believes psychological support is a necessity, not a luxury. We wanted to create a breathing space for those who can\'t afford it, feel alone, or don\'t know where to turn.' },
    slogan: { tr: 'Biz bir uygulama değiliz. Biz bir umut, bir adım, bir omuzuz.', en: 'We are not just an app. We are hope, a step, a shoulder to lean on.' },
    neYapiyoruz: {
      tr: ['Grup sohbetleri ile yalnız olmadığını hatırlatıyoruz', 'Birebir danışmanlık ile seni gerçekten dinliyoruz', 'Ruh hâli takibi ve küçük deneyimlerle her gün kendine zaman ayırmana yardım ediyoruz', 'Psikoloji mezunları ve öğrencilerini bir araya getirerek bir iyilik ağı kuruyoruz'],
      en: ['We remind you that you are not alone through group chats', 'We truly listen to you with one-on-one counseling', 'We help you take time for yourself every day with mood tracking and small experiences', 'We build a kindness network by bringing psychology graduates and students together'],
    },
    neyeInaniyoruz: {
      tr: ['Psikolojik destek, tatil gibi lüks olmamalı', 'İnsan, sadece maddi değil manevi olarak da desteklenmeli', 'Empati, paylaşım ve anlayış bir topluluğu iyileştirir', '"Bir hiç" olmadığını hissettirmek bile, en büyük adımdır'],
      en: ['Psychological support should not be a luxury like a vacation', 'People should be supported not only materially but spiritually', 'Empathy, sharing and understanding heals a community', 'Even making someone feel they are not "nothing" is the greatest step'],
    },
    outro: { tr: 'Çünkü bazen bir mesaj, bir sohbet ya da bir ses "yalnız değilsin" demek için yeterlidir. Duyona, hiçbir zaman yalnız kalmaman için burada. Üstelik tamamen ücretsiz.', en: 'Because sometimes a message, a chat or a voice is enough to say "you are not alone." Duyona is here so you never feel alone. And it\'s completely free.' },
    items: [],
  },
  'Nasıl Çalışır': {
    items: {
      tr: [
        { title: '1. Başla', desc: 'Birkaç dakikada hesabını oluştur, ihtiyacına uygun destek alanlarını seç ve Duyona topluluğuna katıl.', href: '#how' },
        { title: '2. Keşfet', desc: 'İnsanların düşüncelerini, yaşadıklarını ve sorunlarını gör. Senin hissettiklerini yaşayan pek çok kişi var, burada yalnız değilsin.', href: '#how' },
        { title: '3. Paylaş', desc: 'Kendi hikâyeni anlat, sohbetlere katıl ve seni anlayan insanlarla bağ kur.', href: '#how' },
        { title: '4. Yaşa', desc: 'Sana en uygun psikologla bireysel terapi seansını web üzerinden planla; ücretsiz grup sohbetleri için Duyona mobil uygulamasını kullan.', href: '#how' },
      ],
      en: [
        { title: '1. Start', desc: 'Create your account in minutes, choose the support areas that fit you and join the Duyona community.', href: '#how' },
        { title: '2. Explore', desc: 'See what others think, experience and struggle with. Many people feel exactly what you feel — you are not alone here.', href: '#how' },
        { title: '3. Share', desc: 'Tell your own story, join the conversations and connect with people who understand you.', href: '#how' },
        { title: '4. Live', desc: 'Plan your one-on-one therapy session with the right psychologist on the web; use the Duyona mobile app for free group chats.', href: '#how' },
      ],
    },
  },
  'SSS': {
    items: {
      tr: [
        { title: 'Duyona nedir?', desc: 'Psikolojik desteği herkes için ulaşılabilir kılan bir dijital platform. Grup sohbetleri ve birebir danışmanlık sunar.', href: '#faq' },
        { title: 'Kimler kullanabilir?', desc: '18 yaş ve üzerindeki herkes destek alabilir. Masa yöneticisi olmak için psikoloji öğrencisi veya mezunu olma şartı vardır.', href: '#faq' },
        { title: 'Görüşmeler gizli mi?', desc: 'Evet. Hem birebir hem grup görüşmeleri KVKK kapsamında korunur. Kayıt alınmaz, üçüncü kişilerle paylaşılmaz.', href: '#faq' },
        { title: 'Masa yöneticisi kimdir?', desc: 'Grup odalarını yöneten, psikoloji eğitimi almış gönüllü kişilerdir. Başvuru sonrası belgeleri onaylananlar kabul edilir.', href: '#faq' },
        { title: 'Anonim kullanılabilir mi?', desc: 'Tabii ki. Anonim modu aktif ettiğinde kullanıcı adın ve fotoğrafın tamamen gizlenir.', href: '#faq' },
        { title: 'Psikolog nasıl başvurur?', desc: 'Kayıt ol kısmından başvurabilirsiniz. Başvurunuz ekibimiz tarafından incelendikten sonra sizinle iletişime geçilir.', href: '#faq' },
        { title: 'Randevu ücretleri nasıl?', desc: 'Ücretler psikolog tarafından belirlenir. Teklif Ver özelliğiyle bütçene uygun psikologlardan teklif alabilirsin.', href: '#faq' },
        { title: 'Grup sohbetine nasıl katılırım?', desc: 'Grup sekmesinden aktif odaları görebilir, masa yöneticisi eşliğinde grup sohbetine dahil olabilirsin.', href: '#faq' },
      ],
      en: [
        { title: 'What is Duyona?', desc: 'A digital platform that makes psychological support accessible to everyone. Offers group chats and one-on-one counseling.', href: '#faq' },
        { title: 'Who can use it?', desc: 'Anyone 18 and over can get support. To be a table manager, you must be a psychology student or graduate.', href: '#faq' },
        { title: 'Are sessions confidential?', desc: 'Yes. Both one-on-one and group sessions are protected under KVKK law. No recordings, no third-party sharing.', href: '#faq' },
        { title: 'Who is a table manager?', desc: 'Volunteer individuals with psychology training who manage group rooms. Applications are reviewed and approved.', href: '#faq' },
        { title: 'Can I use it anonymously?', desc: 'Absolutely. When you activate anonymous mode, your username and photo are completely hidden.', href: '#faq' },
        { title: 'How do psychologists apply?', desc: 'You can apply from the Sign Up section. Your application will be reviewed and we will get back to you.', href: '#faq' },
        { title: 'How are session fees determined?', desc: 'Fees are set by the psychologist. Use the Offer feature to receive proposals that fit your budget.', href: '#faq' },
        { title: 'How do I join a group chat?', desc: 'You can view active rooms from the Group tab and join a group chat with a table manager.', href: '#faq' },
      ],
    },
  },
  'Masa Yöneticiliği': {
    items: {
      tr: [
        { title: 'Masa yöneticisi kimdir?', desc: 'Psikoloji öğrencisi veya mezunu; Duyona’daki grup sohbet odalarını yöneten, katılımcılara rehberlik eden ve güvenli bir iletişim ortamı oluşturan gönüllüdür.', href: '#faq' },
        { title: 'Neden başvurmalısın?', desc: 'Gerçek insanların farklı deneyimlerini dinleyerek empati ve aktif dinleme becerilerini geliştirir, grup yönetimi konusunda deneyim kazanırsın. Eğitim ve sınav sürecini başarıyla tamamladığında Duyona sertifikanı alabilir, yönettiğin odalardan gelen bağışlardan gelir elde edebilirsin.', href: '#faq' },
        { title: 'Nasıl olunur?', desc: 'Kayıt olduktan sonra başvurun ve gerekli belgelerin incelenir. Onaylandığında ücretsiz eğitim programına erişirsin. Eğitimi ve sınavı başarıyla tamamladığında sertifikanı alarak kendi odalarını açmaya başlayabilirsin.', href: '#faq' },
        { title: 'Sorumlulukların nelerdir?', desc: 'Odalarda güvenli, saygılı ve destekleyici bir iletişim ortamı oluşturmak; katılımcıları dinlemek, sohbeti sağlıklı şekilde yönlendirmek ve Duyona topluluk kurallarının uygulanmasını sağlamaktır.', href: '#faq' },
        { title: 'Nereden yönetilir?', desc: 'Oda açma ve grup sohbetlerine katılma işlemleri Duyona mobil uygulamasından yapılır. Eğitimlerini, kazançlarını ve yönettiğin odaların geçmişini ise web panelinden takip edebilirsin.', href: '#faq' },
        { title: 'Kariyerine nasıl katkı sağlar?', desc: 'Grup yönetimi, aktif dinleme ve iletişim becerilerini geliştirirken gerçek bir topluluk deneyimi kazanırsın. Tamamladığın eğitim ve yönettiğin odalar, psikoloji alanındaki profesyonel gelişimine katkı sağlar.', href: '#faq' },
      ],
      en: [
        { title: 'Who is a table manager?', desc: 'A psychology student or graduate volunteer who runs Duyona’s group chat rooms, guides participants and creates a safe communication environment.', href: '#faq' },
        { title: 'Why apply?', desc: 'By listening to the different experiences of real people, you develop empathy and active-listening skills and gain experience in group facilitation. Once you complete the training and exam successfully, you can receive your Duyona certificate and earn income from the donations your rooms attract.', href: '#faq' },
        { title: 'How to become one?', desc: 'After you sign up, your application and required documents are reviewed. Once approved, you get access to the free training program. When you complete the training and exam successfully, you receive your certificate and can start opening your own rooms.', href: '#faq' },
        { title: 'What are your responsibilities?', desc: 'Creating a safe, respectful and supportive communication environment in the rooms; listening to participants, steering the conversation in a healthy way and ensuring the Duyona community guidelines are upheld.', href: '#faq' },
        { title: 'Where is it managed?', desc: 'Opening rooms and joining group chats are done in the Duyona mobile app. You can track your training, earnings and the history of the rooms you manage from the web panel.', href: '#faq' },
        { title: 'How does it help your career?', desc: 'You gain real community experience while improving your group facilitation, active listening and communication skills. The training you complete and the rooms you manage contribute to your professional development in psychology.', href: '#faq' },
      ],
    },
  },
  'Blog': {
    type: 'blog',
    items: { tr: [], en: [] },
  },
  'İndir': {
    badge: true,
    items: {
      tr: [
        { title: 'App Store', desc: 'iPhone ve iPad için ücretsiz indir', href: APP_STORE_URL, icon: 'apple' },
        { title: 'Google Play', desc: 'Android cihazlar için ücretsiz indir', href: 'https://play.google.com/store/apps/details?id=com.duyonaPsyApp', icon: 'play' },
      ],
      en: [
        { title: 'App Store', desc: 'Free download for iPhone and iPad', href: APP_STORE_URL, icon: 'apple' },
        { title: 'Google Play', desc: 'Free download for Android devices', href: 'https://play.google.com/store/apps/details?id=com.duyonaPsyApp', icon: 'play' },
      ],
    },
  },
}

function DarkModeToggle({ onToggle }) {
  const dark = useDarkMode()
  return (
    <motion.button
      onClick={onToggle}
      whileTap={{ scale: 0.85 }}
      className="w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
      aria-label={dark ? 'Açık temaya geç' : 'Koyu temaya geç'}
    >
      <AnimatePresence mode="wait" initial={false}>
        {dark ? (
          <motion.svg
            key="sun"
            initial={{ rotate: -90, opacity: 0 }}
            animate={{ rotate: 0, opacity: 1 }}
            exit={{ rotate: 90, opacity: 0 }}
            transition={{ duration: 0.25 }}
            xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="5" />
            <line x1="12" y1="1" x2="12" y2="3" />
            <line x1="12" y1="21" x2="12" y2="23" />
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
            <line x1="1" y1="12" x2="3" y2="12" />
            <line x1="21" y1="12" x2="23" y2="12" />
            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
          </motion.svg>
        ) : (
          <motion.svg
            key="moon"
            initial={{ rotate: 90, opacity: 0 }}
            animate={{ rotate: 0, opacity: 1 }}
            exit={{ rotate: -90, opacity: 0 }}
            transition={{ duration: 0.25 }}
            xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          >
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </motion.svg>
        )}
      </AnimatePresence>
    </motion.button>
  )
}

function Navbar({ onLogin, onRegister, onBlogClick, onToggleDark, lang, onToggleLang }) {
  const { t } = useLang()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [activeDropdown, setActiveDropdown] = useState(null)
  const [mobileAccordion, setMobileAccordion] = useState(null)
  const closeTimer = useRef(null)

  const isOpen = activeDropdown !== null || mobileOpen

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  const handleEnter = (label) => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    setActiveDropdown(label)
  }

  const handleLeave = () => {
    closeTimer.current = setTimeout(() => setActiveDropdown(null), 200)
  }

  const handleDropdownEnter = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
  }

  const closeAll = () => {
    setActiveDropdown(null)
    setMobileOpen(false)
    setMobileAccordion(null)
  }

  // Keys must stay Turkish for dropdownData lookup; labels are translated
  const navLinkKeys = ['Hakkımızda', 'Nasıl Çalışır', 'SSS', 'Masa Yöneticiliği', 'Blog', 'İndir']
  const navLinkLabels = [t.nav.about, t.nav.howItWorks, t.nav.faq, t.nav.manager, t.nav.blog, t.nav.download]

  return (
    <>
      {/* Arka plan karartma overlay — Tesla tarzı */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={closeAll}
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      <motion.nav
        initial={false}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="fixed top-0 left-0 right-0 z-50"
        style={{ background: 'linear-gradient(to right, #b55340, #8a3d2e, transparent)' }}
      >
        <div className="max-w-6xl mx-auto px-6 h-12 flex items-center justify-between">
          {/* Logo */}
          <a href="#" onClick={closeAll} className="group flex items-center">
            <img
              src="/navbar-bg.png"
              alt="Duyona"
              className="h-8 object-contain group-hover:opacity-80 transition-opacity"
            />
          </a>

          {/* Desktop links */}
          <div className="hidden md:flex items-center gap-1">
            {navLinkKeys.map((key, idx) => (
              <button
                key={key}
                data-nav={key}
                onMouseEnter={() => handleEnter(key)}
                onMouseLeave={handleLeave}
                onClick={() => setActiveDropdown(activeDropdown === key ? null : key)}
                className={`text-xs px-4 py-1.5 rounded-full transition-all font-medium cursor-pointer ${
                  activeDropdown === key
                    ? 'bg-white/20 text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {navLinkLabels[idx]}
              </button>
            ))}
          </div>

          {/* Desktop auth */}
          <div className="hidden md:flex items-center gap-3">
            <DarkModeToggle onToggle={onToggleDark} />
            <button
              onClick={onToggleLang}
              className="text-[10px] px-2.5 py-1 rounded-full bg-white/15 text-white font-bold tracking-wider hover:bg-white/25 transition-colors cursor-pointer"
              title={lang === 'tr' ? 'Switch to English' : 'Türkçeye geç'}
            >
              {lang === 'tr' ? 'EN' : 'TR'}
            </button>
            <button
              onClick={() => { closeAll(); onLogin?.() }}
              className="text-xs transition-colors font-medium cursor-pointer text-white/70 hover:text-white"
            >
              {t.nav.login}
            </button>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => { closeAll(); onRegister?.() }}
              className="text-xs px-5 py-2 rounded-full transition-colors font-medium cursor-pointer bg-white text-primary hover:bg-white/90"
            >
              {t.nav.register}
            </motion.button>
          </div>

          {/* Mobile dark mode + lang + hamburger */}
          <div className="md:hidden flex items-center gap-1">
            <DarkModeToggle onToggle={onToggleDark} />
            <button
              onClick={onToggleLang}
              className="text-[10px] px-2 py-0.5 rounded-full bg-white/15 text-white font-bold tracking-wider hover:bg-white/25 transition-colors cursor-pointer"
            >
              {lang === 'tr' ? 'EN' : 'TR'}
            </button>
          <button
            onClick={() => { setActiveDropdown(null); setMobileOpen(!mobileOpen) }}
            className="md:hidden relative w-9 h-9 flex items-center justify-center"
            aria-label="Menü"
          >
            <motion.span animate={mobileOpen ? { rotate: 45, y: 0 } : { rotate: 0, y: -4 }} className="absolute w-[18px] h-[1.5px] block bg-white" transition={{ duration: 0.25 }} />
            <motion.span animate={mobileOpen ? { opacity: 0, scaleX: 0 } : { opacity: 1, scaleX: 1 }} className="absolute w-[18px] h-[1.5px] block bg-white" transition={{ duration: 0.2 }} />
            <motion.span animate={mobileOpen ? { rotate: -45, y: 0 } : { rotate: 0, y: 4 }} className="absolute w-[18px] h-[1.5px] block bg-white" transition={{ duration: 0.25 }} />
          </button>
          </div>
        </div>

        {/* ═══ Desktop Mega Dropdown ═══ */}
        {activeDropdown && dropdownData[activeDropdown] && (
          <>
            <div
              className="fixed inset-0 top-12 bg-black/20 backdrop-blur-sm hidden md:block"
              onClick={closeAll}
              style={{ zIndex: -1 }}
            />
            <div
              className="hidden md:block bg-white/95 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.1)]"
              onMouseEnter={handleDropdownEnter}
              onMouseLeave={handleLeave}
            >
              <div className="max-w-5xl mx-auto px-6 py-8">
                {dropdownData[activeDropdown].type === 'blog' ? (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {blogPosts.map((post, i) => (
                      <div
                        key={i}
                        onClick={() => { closeAll(); onBlogClick?.(post) }}
                        className="group p-4 rounded-2xl hover:bg-gray-50 transition-colors cursor-pointer"
                      >
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${post.gradient} flex items-center justify-center text-white mb-3`}>
                          {post.icon}
                        </div>
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">{post.category[lang]}</p>
                        <p className="text-sm font-semibold text-gray-900 group-hover:text-primary transition-colors leading-snug mb-1.5">{post.title[lang]}</p>
                        <p className="text-xs text-gray-400 leading-relaxed">{post.excerpt[lang]}</p>
                      </div>
                    ))}
                  </div>
                ) : dropdownData[activeDropdown].type === 'about' ? (
                  <div className="grid md:grid-cols-2 gap-8">
                    <div>
                      <p className="text-sm text-gray-600 leading-relaxed">{dropdownData[activeDropdown].intro[lang]}</p>
                      <p className="text-sm font-semibold text-primary mt-4 italic">{dropdownData[activeDropdown].slogan[lang]}</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                      <div>
                        <p className="text-xs font-bold text-gray-800 mb-2 uppercase tracking-wide">{t.aboutDropdown.whatWeDo}</p>
                        {dropdownData[activeDropdown].neYapiyoruz[lang].map((item, i) => (
                          <p key={i} className="text-xs text-gray-500 mb-1.5 flex items-start gap-1.5">
                            <span className="text-primary mt-0.5">&#10003;</span> {item}
                          </p>
                        ))}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-gray-800 mb-2 uppercase tracking-wide">{t.aboutDropdown.whatWeBelieve}</p>
                        {dropdownData[activeDropdown].neyeInaniyoruz[lang].map((item, i) => (
                          <p key={i} className="text-xs text-gray-500 mb-1.5 flex items-start gap-1.5">
                            <span className="text-primary mt-0.5">&#9829;</span> {item}
                          </p>
                        ))}
                      </div>
                    </div>
                    <p className="md:col-span-2 text-xs text-gray-400 text-center border-t border-gray-100 pt-3">{dropdownData[activeDropdown].outro[lang]}</p>
                  </div>
                ) : (
                  <div className={`grid gap-3 ${
                    (dropdownData[activeDropdown].items[lang] || dropdownData[activeDropdown].items).length <= 2
                      ? 'grid-cols-2 max-w-lg mx-auto'
                      : (dropdownData[activeDropdown].items[lang] || dropdownData[activeDropdown].items).length <= 3
                      ? 'grid-cols-3'
                      : (dropdownData[activeDropdown].items[lang] || dropdownData[activeDropdown].items).length === 4
                      ? 'grid-cols-4'
                      : 'grid-cols-3'
                  }`}>
                    {(dropdownData[activeDropdown].items[lang] || dropdownData[activeDropdown].items).map((item, i) => (
                      <a
                        key={i}
                        href={item.href}
                        target={item.href.startsWith('http') ? '_blank' : undefined}
                        rel={item.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                        onClick={closeAll}
                        className={`block p-4 rounded-2xl hover:bg-gray-50 transition-colors group ${item.icon ? 'flex items-center gap-4' : ''}`}
                      >
                        {item.icon === 'apple' && (
                          <svg className="w-10 h-10 text-gray-800 group-hover:text-primary transition-colors shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/></svg>
                        )}
                        {item.icon === 'play' && (
                          <svg className="w-10 h-10 text-gray-800 group-hover:text-primary transition-colors shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M3 20.5v-17c0-.59.34-1.11.84-1.35.5-.24 1.1-.14 1.5.26l12.5 8.5c.3.2.47.53.47.89s-.18.69-.47.89l-12.5 8.5c-.25.17-.54.26-.84.26-.22 0-.45-.05-.66-.15-.5-.25-.84-.77-.84-1.35z"/></svg>
                        )}
                        <div>
                          <p className="text-sm font-semibold text-gray-900 group-hover:text-primary transition-colors">{item.title}</p>
                          <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">{item.desc}</p>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* ═══ Mobile menu ═══ */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] }}
              className="md:hidden overflow-hidden border-t border-gray-100 bg-white max-h-[80vh] overflow-y-auto"
            >
              <div className="px-6 py-5">
                {navLinkKeys.map((key, i) => {
                  const label = navLinkLabels[i]
                  const data = dropdownData[key]
                  return (
                    <motion.div
                      key={key}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.06, duration: 0.3 }}
                      className="border-b border-gray-100 last:border-0"
                    >
                      {/* Accordion başlık */}
                      <button
                        onClick={() => setMobileAccordion(mobileAccordion === key ? null : key)}
                        className="flex items-center justify-between w-full py-3.5 text-base font-semibold text-gray-800 hover:text-primary transition-colors cursor-pointer"
                      >
                        {label}
                        <motion.svg
                          animate={{ rotate: mobileAccordion === key ? 180 : 0 }}
                          transition={{ duration: 0.3 }}
                          className="w-4 h-4 text-gray-400"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2.5}
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </motion.svg>
                      </button>

                      {/* Accordion içerik */}
                      <AnimatePresence>
                        {mobileAccordion === key && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.3, ease: 'easeInOut' }}
                            className="overflow-hidden"
                          >
                            {/* Hakkımızda — özel about içeriği */}
                            {data.type === 'about' && (
                              <div className="pb-3 space-y-2">
                                <p className="text-xs text-gray-500 leading-relaxed px-2">{data.intro}</p>
                                <p className="text-xs font-semibold text-primary italic px-2">{data.slogan}</p>
                                <div className="grid grid-cols-2 gap-2 px-2 mt-2">
                                  <div>
                                    <p className="text-[10px] font-bold text-gray-700 uppercase tracking-wide mb-1">{t.aboutDropdown.whatWeDo}</p>
                                    {data.neYapiyoruz.map((t, j) => (
                                      <p key={j} className="text-[11px] text-gray-500 mb-1 flex items-start gap-1">
                                        <span className="text-primary text-[10px] mt-px">✓</span> {t}
                                      </p>
                                    ))}
                                  </div>
                                  <div>
                                    <p className="text-[10px] font-bold text-gray-700 uppercase tracking-wide mb-1">{t.aboutDropdown.whatWeBelieve}</p>
                                    {data.neyeInaniyoruz.map((t, j) => (
                                      <p key={j} className="text-[11px] text-gray-500 mb-1 flex items-start gap-1">
                                        <span className="text-primary text-[10px] mt-px">♥</span> {t}
                                      </p>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* İndir — store butonları */}
                            {key === 'İndir' && (
                              <div className="grid grid-cols-2 gap-2 pb-3">
                                {data.items.map((item, j) => (
                                  <a
                                    key={j}
                                    href={item.href}
                                    target={item.href.startsWith('http') ? '_blank' : undefined}
                                    rel={item.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                                    onClick={closeAll}
                                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-gray-50 hover:bg-gray-100 transition-colors"
                                  >
                                    {item.icon === 'apple' && (
                                      <svg className="w-6 h-6 text-gray-800 shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/></svg>
                                    )}
                                    {item.icon === 'play' && (
                                      <svg className="w-6 h-6 text-gray-800 shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M3 20.5v-17c0-.59.34-1.11.84-1.35.5-.24 1.1-.14 1.5.26l12.5 8.5c.3.2.47.53.47.89s-.18.69-.47.89l-12.5 8.5c-.25.17-.54.26-.84.26-.22 0-.45-.05-.66-.15-.5-.25-.84-.77-.84-1.35z"/></svg>
                                    )}
                                    <div>
                                      <p className="text-xs font-semibold text-gray-800">{item.title}</p>
                                      <p className="text-[10px] text-gray-400">{item.desc}</p>
                                    </div>
                                  </a>
                                ))}
                              </div>
                            )}

                            {/* Blog — makale kartları */}
                            {data.type === 'blog' && (
                              <div className="grid grid-cols-1 gap-2 pb-3">
                                {blogPosts.map((post, j) => (
                                  <div
                                    key={j}
                                    onClick={() => { closeAll(); onBlogClick?.(post) }}
                                    className="flex items-start gap-3 px-2 py-2.5 rounded-xl hover:bg-gray-50 transition-colors cursor-pointer"
                                  >
                                    <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${post.gradient} flex items-center justify-center text-white shrink-0`}>
                                      {post.icon}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-gray-800 leading-snug">{post.title[lang]}</p>
                                      <p className="text-[10px] text-gray-400 mt-0.5">{post.category[lang]}</p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Diğer menüler — tüm itemları göster */}
                            {data.type !== 'about' && data.type !== 'blog' && key !== 'İndir' && (
                              <div className="grid grid-cols-1 gap-1 pb-3">
                                {data.items.map((item, j) => (
                                  <a
                                    key={j}
                                    href={item.href}
                                    onClick={closeAll}
                                    className="block px-2 py-2 rounded-xl hover:bg-gray-50 transition-colors"
                                  >
                                    <p className="text-xs font-medium text-gray-700">{item.title}</p>
                                    <p className="text-[11px] text-gray-400">{item.desc}</p>
                                  </a>
                                ))}
                              </div>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  )
                })}
                <div className="flex flex-col gap-3 mt-4 pt-4 border-t border-gray-100">
                  <button
                    onClick={() => { closeAll(); onLogin?.() }}
                    className="text-center py-3 text-gray-700 font-semibold text-base hover:text-primary transition-colors cursor-pointer rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-primary/30 active:scale-[0.98]"
                  >
                    {t.nav.login}
                  </button>
                  <button
                    onClick={() => { closeAll(); onRegister?.() }}
                    className="bg-primary text-white text-center py-3.5 rounded-full font-semibold text-base cursor-pointer shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 active:scale-[0.98]"
                  >
                    {t.nav.register}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.nav>
    </>
  )
}

function Hero() {
  const { t: tr, lang } = useLang()

  const words = tr.hero.words
  const [wordIdx, setWordIdx] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setWordIdx(p => (p + 1) % words.length), 7000)
    return () => clearInterval(t)
  }, [words.length])

  const [device, setDevice] = useState('mobil')

  return (
    <section className="relative flex items-start overflow-hidden bg-cream">
      {/* Subtle background */}
      {/* Soft gradients avoid large filtered layers during Safari's first paint. */}
      <div aria-hidden="true" className="hero-backdrop absolute inset-0 pointer-events-none" />

      {/* Grid pattern overlay */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.015]" style={{ backgroundImage: 'radial-gradient(circle, #b55340 1px, transparent 1px)', backgroundSize: '48px 48px' }} />

      <div className="max-w-7xl mx-auto px-6 sm:px-10 pt-20 sm:pt-24 pb-16 relative z-10 w-full">
        <div className="grid lg:grid-cols-[1fr_auto] gap-8 sm:gap-12 lg:gap-24 items-start">

          {/* Left — Content */}
          <motion.div initial={false} animate="visible" variants={stagger} className="max-w-2xl">
            <motion.h1
              variants={fadeUp}
              custom={1}
              className="text-[1.75rem] sm:text-[2.5rem] md:text-5xl lg:text-[4.2rem] font-bold text-gray-900 font-[family-name:var(--font-heading)] tracking-tight leading-[1.1] mb-8"
            >
              {tr.hero.heading}{' '}
              <br className="hidden sm:block" />
              <span className="relative inline-block min-w-[180px] sm:min-w-[280px] md:min-w-[400px]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={wordIdx}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: 0.8, ease: 'easeInOut' }}
                    className="text-primary"
                  >
                    {words[wordIdx]}
                  </motion.span>
                </AnimatePresence>
                <span className="absolute -bottom-1.5 left-0 w-full h-[3px] bg-gradient-to-r from-primary/40 to-transparent rounded-full" />
              </span>
            </motion.h1>

            <motion.p
              variants={fadeUp}
              custom={2}
              className="text-lg text-gray-500 leading-relaxed mb-10 max-w-lg"
            >
              {tr.hero.desc.split('\n').map((line, i) => (
                <span key={i} className={i === 0 ? 'block text-gray-800 font-semibold text-xl mb-2' : ''}>
                  {i > 0 && <br />}{line}
                </span>
              ))}
            </motion.p>

            <motion.div variants={fadeUp} custom={3} className="flex flex-col sm:flex-row gap-3.5 mb-12">
              <motion.a
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-gray-900 text-white px-5 sm:px-7 py-3 sm:py-3.5 rounded-xl text-sm font-semibold hover:bg-gray-800 transition-all flex items-center justify-center gap-2.5 shadow-lg shadow-gray-900/10"
              >
                <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/></svg>
                App Store
              </motion.a>
              <motion.a
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                href="https://play.google.com/store/apps/details?id=com.duyonaPsyApp"
                target="_blank"
                rel="noopener noreferrer"
                className="bg-gray-900 text-white px-5 sm:px-7 py-3 sm:py-3.5 rounded-xl text-sm font-semibold hover:bg-gray-800 transition-all flex items-center justify-center gap-2.5 shadow-lg shadow-gray-900/10"
              >
                <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor"><path d="M3 20.5v-17c0-.59.34-1.11.84-1.35.5-.24 1.1-.14 1.5.26l12.5 8.5c.3.2.47.53.47.89s-.18.69-.47.89l-12.5 8.5c-.25.17-.54.26-.84.26-.22 0-.45-.05-.66-.15-.5-.25-.84-.77-.84-1.35z"/></svg>
                Google Play
              </motion.a>
              <motion.a
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                href="#how"
                className="border border-gray-200 text-gray-600 px-5 sm:px-7 py-3 sm:py-3.5 rounded-xl text-sm font-medium hover:border-gray-300 hover:text-gray-900 transition-all flex items-center justify-center gap-2"
              >
                {tr.hero.howItWorks}
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
              </motion.a>
            </motion.div>

            {/* Metrics row */}
            <motion.div variants={fadeUp} custom={4} className="flex items-center gap-5 sm:gap-8">
              {[
                { val: 'Online', label: tr.hero.metrics.status, countUp: false },
                { val: '5+', label: tr.hero.metrics.experts, countUp: true, end: 5, suffix: '+' },
                { val: lang === 'en' ? 'Free' : 'Ücretsiz', label: tr.hero.metrics.free, countUp: false },
              ].map((m, i) => (
                <div key={i} className={`${i > 0 ? 'border-l border-gray-200 pl-5 sm:pl-8' : ''}`}>
                  <p className="text-xl sm:text-2xl font-bold text-gray-900 font-[family-name:var(--font-heading)]">
                    {m.countUp ? <CountUp end={m.end} suffix={m.suffix} duration={1800} /> : m.val}
                  </p>
                  <p className="text-[10px] sm:text-xs text-gray-400 mt-0.5">{m.label}</p>
                </div>
              ))}
            </motion.div>
          </motion.div>

          {/* Right — Device showcase (Mobil / Web) */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="relative flex flex-col items-center gap-5 mt-10 lg:mt-0"
          >
            {/* Mobil / Web toggle */}
            <div className="relative flex w-[196px] p-1 rounded-full bg-white/80 backdrop-blur-sm border border-gray-200/70 shadow-sm z-20">
              <motion.span
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-1 w-[94px] rounded-full bg-primary shadow-sm"
                initial={false}
                animate={{ x: device === 'web' ? 94 : 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
              {[
                { k: 'mobil', label: 'Mobil', d: 'M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3' },
                { k: 'web', label: 'Web', d: 'M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25A2.25 2.25 0 015.25 3h13.5A2.25 2.25 0 0121 5.25z' },
              ].map(o => (
                <button
                  key={o.k}
                  type="button"
                  onClick={() => setDevice(o.k)}
                  className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 py-1.5 rounded-full text-xs font-semibold transition-colors duration-200 ${device === o.k ? 'text-white' : 'text-gray-500 hover:text-gray-800'}`}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={1.7} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d={o.d} /></svg>
                  <span>{o.label}</span>
                </button>
              ))}
            </div>

            <div className="relative">
              <div className="flex items-center justify-center h-[400px] sm:h-[530px] lg:h-[590px]">
              <AnimatePresence mode="wait" initial={false}>
              {device === 'mobil' ? (
              <motion.div
                key="mobil"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.35 }}
              >
              {/* Phone */}
              <a href="#how" className="block relative w-[200px] h-[400px] sm:w-[260px] sm:h-[530px] lg:w-[290px] lg:h-[590px] bg-gray-900 rounded-[3rem] p-[6px] shadow-[0_40px_100px_-20px_rgba(0,0,0,0.2)] cursor-pointer hover:shadow-[0_50px_140px_-10px_rgba(181,83,64,0.45)] transition-shadow duration-500">
                <div className="w-full h-full bg-white rounded-[2.5rem] overflow-hidden relative phone-screen">
                  <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-[90px] h-[26px] bg-gray-900 rounded-full z-20" />

                  <div className="w-full h-full bg-gradient-to-b from-cream to-white flex flex-col pt-12">
                    {/* Header */}
                    <div className="px-5 pb-3">
                      <div className="flex items-center justify-between">
                        <p className="text-[15px] text-gray-800" style={{ fontFamily: "'TAN Pearl', serif" }}>Duyona</p>
                        <div className="flex gap-1.5">
                          <div className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center">
                            <svg className="w-3.5 h-3.5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                          </div>
                          <div className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center relative">
                            <svg className="w-3.5 h-3.5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                            <motion.div animate={{ scale: [1, 1.3, 1] }} transition={{ duration: 2, repeat: Infinity }} className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white" />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* iOS-style push notification — slides from top */}
                    <motion.div
                      initial={{ y: -60, opacity: 0 }}
                      animate={{ y: [-60, 6, 6, 6, -60], opacity: [0, 1, 1, 1, 0] }}
                      transition={{ duration: 5, repeat: Infinity, repeatDelay: 5, times: [0, 0.1, 0.4, 0.85, 1], ease: 'easeInOut' }}
                      className="absolute top-1.5 left-2 right-2 z-30 bg-white/95 backdrop-blur-md rounded-2xl px-3 py-2 shadow-xl border border-gray-200/60 flex items-center gap-2"
                    >
                      <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center flex-shrink-0 shadow-sm">
                        <img src="/logo.png" alt="" className="w-4.5 h-4.5 object-contain" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <p className="text-[8px] font-bold text-gray-900">Duyona</p>
                          <p className="text-[6px] text-gray-400">şimdi</p>
                        </div>
                        <p className="text-[7px] text-gray-600 truncate">Randevun onaylandı! Dr. Ayşe — Bugün 14:00</p>
                      </div>
                    </motion.div>

                    {/* Mood card with emoji + streak */}
                    <div className="px-4 mb-2">
                      <div className="bg-gradient-to-r from-primary/8 to-primary-light/8 rounded-2xl p-3 border border-primary/5">
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[10px] font-semibold text-gray-700">Bugün nasıl hissediyorsun?</p>
                          <div className="flex items-center gap-1 bg-amber-50 rounded-full px-2 py-0.5">
                            <motion.span animate={{ rotate: [0, 15, -15, 0] }} transition={{ duration: 2, repeat: Infinity, repeatDelay: 3 }} className="inline-block text-[8px]">🌸</motion.span>
                            <span className="text-[7px] font-bold text-amber-600">7 gün</span>
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          {[
                            { emoji: '😊', label: 'Harika', active: true },
                            { emoji: '🙂', label: 'İyi' },
                            { emoji: '😐', label: 'Normal' },
                            { emoji: '😔', label: 'Kötü' },
                          ].map((m, i) => (
                            <motion.div
                              key={i}
                              initial={{ opacity: 0, scale: 0.5 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ delay: 1.5 + i * 0.1, type: 'spring', stiffness: 200 }}
                              whileHover={{ scale: 1.1, y: -2 }}
                              className={`flex-1 py-1.5 rounded-xl text-center transition-all cursor-pointer ${m.active ? 'bg-primary shadow-sm' : 'bg-white/80'}`}
                            >
                              <span className="text-sm block">{m.emoji}</span>
                              <span className={`text-[7px] font-semibold ${m.active ? 'text-white' : 'text-gray-400'}`}>{m.label}</span>
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Stories with gradient rings */}
                    <div className="px-4 mb-2">
                      <div className="flex gap-2.5">
                        {[
                          { letter: '+', gradient: null },
                          { letter: 'E', gradient: 'from-pink-400 to-rose-500' },
                          { letter: 'A', gradient: 'from-purple-400 to-indigo-500' },
                          { letter: 'M', gradient: 'from-blue-400 to-cyan-500' },
                          { letter: 'S', gradient: 'from-amber-400 to-orange-500' },
                        ].map((s, i) => (
                          <div key={i} className="flex flex-col items-center gap-0.5">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${s.gradient ? `bg-gradient-to-br ${s.gradient} p-[1.5px]` : 'border-2 border-dashed border-gray-300'}`}>
                              <div className={`w-full h-full rounded-full flex items-center justify-center ${s.gradient ? 'bg-white' : ''}`}>
                                <span className={`font-semibold ${s.gradient ? 'text-[11px] text-gray-600' : 'text-gray-400 text-base'}`}>{s.letter}</span>
                              </div>
                            </div>
                            <span className="text-[6px] text-gray-400">{i === 0 ? 'Sen' : ['Elif','Ayşe','Mert','Seda'][i-1]}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Posts */}
                    <div className="px-4 flex-1 overflow-hidden space-y-2">
                      {/* Post 1 */}
                      <div className="bg-white rounded-2xl p-3 border border-gray-100/80 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-pink-100 to-rose-50 flex items-center justify-center">
                            <span className="text-[9px] font-bold text-rose-500">AD</span>
                          </div>
                          <div className="flex-1">
                            <p className="text-[10px] font-semibold text-gray-800">Ayberk Doğru</p>
                            <p className="text-[7px] text-gray-400">2 saat önce</p>
                          </div>
                          <svg className="w-3.5 h-3.5 text-gray-300" fill="currentColor" viewBox="0 0 20 20"><path d="M6 10a2 2 0 11-4 0 2 2 0 014 0zM12 10a2 2 0 11-4 0 2 2 0 014 0zM16 12a2 2 0 100-4 2 2 0 000 4z" /></svg>
                        </div>
                        <p className="text-[9px] text-gray-600 leading-relaxed mb-2">İlk kez bir psikologla görüşmeye cesaret ettim. Buradaki sıcak ortam çok güven verici.</p>
                        <div className="flex items-center gap-3 pt-2 border-t border-gray-50">
                          <span className="flex items-center gap-1 text-[8px] text-gray-400">
                            <motion.svg animate={{ scale: [1, 1.25, 1] }} transition={{ duration: 1.5, repeat: Infinity, repeatDelay: 2 }} className="w-3 h-3 text-red-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" /></motion.svg>
                            24
                          </span>
                          <span className="flex items-center gap-1 text-[8px] text-gray-400">💬 8</span>
                        </div>
                      </div>
                      {/* Post 2 */}
                      <div className="bg-white rounded-2xl p-3 border border-gray-100/80 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-purple-100 to-indigo-50 flex items-center justify-center">
                            <span className="text-[9px] font-bold text-indigo-500">SD</span>
                          </div>
                          <div className="flex-1">
                            <p className="text-[10px] font-semibold text-gray-800">Sevgi Doğan</p>
                            <p className="text-[7px] text-gray-400">5 saat önce</p>
                          </div>
                        </div>
                        <p className="text-[9px] text-gray-600 leading-relaxed mb-2">Grup sohbetinde tanıştığım insanlar sayesinde artık yalnız hissetmiyorum 🌿</p>
                        <div className="flex items-center gap-3 pt-2 border-t border-gray-50">
                          <span className="flex items-center gap-1 text-[8px] text-gray-400">
                            <svg className="w-3 h-3 text-red-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" /></svg>
                            37
                          </span>
                          <span className="flex items-center gap-1 text-[8px] text-gray-400">💬 12</span>
                        </div>
                      </div>
                    </div>

                    {/* FAB button */}
                    <motion.div
                      animate={{ scale: [1, 1.1, 1] }}
                      transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                      whileHover={{ rotate: 45, scale: 1.2 }}
                      className="absolute bottom-16 right-5 w-9 h-9 bg-primary rounded-full flex items-center justify-center text-white text-lg shadow-lg shadow-primary/30 z-10 cursor-pointer"
                    >+</motion.div>

                    {/* Nav bar — uygulamadaki gibi ikonlarla */}
                    <div className="px-3 py-2.5 flex justify-around items-center bg-white border-t border-gray-100">
                      {[
                        { label: 'Ana Sayfa', active: true, img: 'home' },
                        { label: 'Grup', img: '/icon-search.png' },
                        { label: 'Profil', img: 'logo' },
                      ].map((tab, i) => (
                        <div key={i} className="flex flex-col items-center gap-0.5 relative">
                          {tab.img === 'home' ? (
                            <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill={tab.active ? '#b55340' : '#94a3b8'}><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
                          ) : tab.img === 'logo' ? (
                            <div className="w-4.5 h-4.5 rounded-full flex items-center justify-center" style={{ backgroundColor: '#94a3b8', border: '1.5px solid transparent' }}>
                              <img src="/logo.png" alt="" className="w-3 h-3 object-contain" />
                            </div>
                          ) : (
                            <img src={tab.img} alt="" className="w-4.5 h-4.5 object-contain" style={{ filter: 'brightness(0) saturate(0%) invert(45%)' }} />
                          )}
                          <span className={`text-[6px] font-semibold ${tab.active ? 'text-primary' : 'text-gray-400'}`}>{tab.label}</span>
                          {tab.active && <div className="absolute -bottom-1 w-4 h-[1.5px] rounded-full bg-primary" />}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </a>
              </motion.div>
              ) : (
              <motion.div
                key="web"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.35 }}
              >
                {/* Web — Danışan Paneli mockup */}
                <a href="#how" className="block w-[260px] sm:w-[340px] lg:w-[460px] max-w-full bg-gray-900 rounded-2xl p-[5px] shadow-[0_40px_100px_-20px_rgba(0,0,0,0.25)] cursor-pointer hover:shadow-[0_50px_140px_-10px_rgba(181,83,64,0.4)] transition-shadow duration-500">
                  <div className="rounded-xl overflow-hidden bg-white">
                    {/* Browser chrome */}
                    <div className="flex items-center gap-2 px-3 py-2 bg-gray-100 border-b border-gray-200/70">
                      <div className="flex gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                        <span className="w-2.5 h-2.5 rounded-full bg-green-400" />
                      </div>
                      <div className="flex-1 flex items-center gap-1.5 bg-white rounded-md px-2 py-1 border border-gray-200/70">
                        <svg className="w-2.5 h-2.5 text-gray-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg>
                        <span className="text-[8px] text-gray-500">duyona.com/panel</span>
                      </div>
                    </div>
                    {/* Panel body */}
                    <div className="flex h-[300px] sm:h-[360px] lg:h-[420px] bg-cream">
                      {/* Sidebar */}
                      <div className="w-[86px] lg:w-[116px] bg-white border-r border-gray-100 flex flex-col py-3 px-2 flex-shrink-0">
                        <p className="text-[12px] lg:text-[15px] text-gray-800 px-1.5 mb-3" style={{ fontFamily: "'TAN Pearl', serif" }}>Duyona</p>
                        <div className="space-y-0.5 flex-1">
                          {[
                            ['Ana Sayfa', true], ['Psikologlar', false], ['Randevularım', false],
                            ['Ödevlerim', false], ['Testler', false], ['Teklif Al', false], ['Profilim', false],
                          ].map(([label, active], i) => (
                            <div key={i} className={`flex items-center gap-1.5 px-1.5 py-1 rounded-md ${active ? 'bg-primary/10' : ''}`}>
                              <span className={`w-1.5 h-1.5 rounded-sm flex-shrink-0 ${active ? 'bg-primary' : 'bg-gray-300'}`} />
                              <span className={`text-[8px] lg:text-[9px] font-medium truncate ${active ? 'text-primary' : 'text-gray-400'}`}>{label}</span>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5 px-1.5 pt-2 border-t border-gray-100">
                          <div className="w-5 h-5 rounded-full bg-primary/15 flex items-center justify-center text-[8px] font-bold text-primary flex-shrink-0">U</div>
                          <span className="text-[8px] text-gray-500 truncate">Umut</span>
                        </div>
                      </div>
                      {/* Main content */}
                      <div className="flex-1 p-3 overflow-hidden">
                        <p className="text-[11px] lg:text-[13px] font-bold text-gray-800">İyi akşamlar, Umut</p>
                        <p className="text-[8px] text-gray-400 mb-2.5">Panelinde bugün her şey hazır.</p>
                        <div className="grid grid-cols-2 gap-2 mb-2">
                          <div className="bg-white rounded-xl p-2 border border-gray-100">
                            <p className="text-[7px] text-gray-400">Bekleyen ödev</p>
                            <p className="text-[13px] font-bold text-gray-800">2</p>
                          </div>
                          <div className="bg-white rounded-xl p-2 border border-gray-100">
                            <p className="text-[7px] text-gray-400">Gelen teklif</p>
                            <p className="text-[13px] font-bold text-primary">3</p>
                          </div>
                        </div>
                        <div className="bg-gradient-to-r from-primary/10 to-primary-light/10 rounded-xl p-2.5 border border-primary/10 mb-2 flex items-center justify-between">
                          <div className="min-w-0">
                            <p className="text-[6.5px] text-primary/70 font-bold uppercase tracking-wide">Yaklaşan Seans</p>
                            <p className="text-[10px] font-bold text-gray-800 truncate">Dr. Ayşe Yılmaz</p>
                            <p className="text-[7px] text-gray-400">Bugün 14:00 · 2 sa 15 dk kaldı</p>
                          </div>
                          <motion.div animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 2.5, repeat: Infinity }} className="bg-primary text-white text-[8px] font-semibold px-2.5 py-1 rounded-lg flex-shrink-0">Katıl</motion.div>
                        </div>
                        <p className="text-[8px] font-semibold text-gray-500 mb-1.5">Önerilen Psikologlar</p>
                        <div className="space-y-1.5">
                          {[
                            ['ZK', 'Zeynep Kaya', 'Kaygı · İlişkiler', '4.9'],
                            ['MD', 'Mert Demir', 'Depresyon · Stres', '4.8'],
                          ].map(([ini, name, spec, rating], i) => (
                            <div key={i} className="bg-white rounded-lg p-1.5 border border-gray-100 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-primary/20 to-primary-light/20 flex items-center justify-center text-[7px] font-bold text-primary flex-shrink-0">{ini}</div>
                              <div className="flex-1 min-w-0">
                                <p className="text-[9px] font-semibold text-gray-800 truncate">{name}</p>
                                <p className="text-[7px] text-gray-400 truncate">{spec}</p>
                              </div>
                              <span className="text-[7px] text-amber-500 font-bold flex-shrink-0">★ {rating}</span>
                              <div className="text-[7px] bg-primary/10 text-primary font-semibold px-1.5 py-0.5 rounded flex-shrink-0">Randevu</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </a>
              </motion.div>
              )}
              </AnimatePresence>
              </div>

              {/* Floating cards */}
              {device === 'mobil' && (<>
              <motion.div
                initial={{ opacity: 0, x: -40 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 1.2, duration: 0.7, ease: [0.25, 0.46, 0.45, 0.94] }}
                className="absolute -left-28 top-32 bg-white rounded-2xl px-4 py-3 shadow-[0_8px_30px_rgba(0,0,0,0.06)] border border-gray-100/80 hidden xl:block"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-green-50 flex items-center justify-center">
                    <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-gray-800">{lang === 'en' ? "Don't Miss Your Session!" : 'Seans Almayı Unutma!'}</p>
                    <p className="text-[9px] text-gray-400">{lang === 'en' ? 'duyona.com is waiting for you' : 'duyona.com seni bekliyor'}</p>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 1.6, duration: 0.7, ease: [0.25, 0.46, 0.45, 0.94] }}
                className="absolute -right-24 top-64 bg-white rounded-2xl px-4 py-3 shadow-[0_8px_30px_rgba(0,0,0,0.06)] border border-gray-100/80 hidden xl:block"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-50 flex items-center justify-center">
                    <svg className="w-4 h-4 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-gray-800">Grup Sohbeti</p>
                    <p className="text-[9px] text-gray-400">12 kişi aktif</p>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 2, duration: 0.7, ease: [0.25, 0.46, 0.45, 0.94] }}
                className="absolute -left-20 bottom-36 bg-white rounded-2xl px-4 py-3 shadow-[0_8px_30px_rgba(0,0,0,0.06)] border border-gray-100/80 hidden xl:block"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-primary/8 flex items-center justify-center">
                    <svg className="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-gray-800">{lang === 'en' ? '7 day streak!' : '7 gün streak!'}</p>
                    <p className="text-[9px] text-gray-400">{lang === 'en' ? 'Mood tracking' : 'Ruh hali takibi'}</p>
                  </div>
                </div>
              </motion.div>
              </>)}
            </div>
          </motion.div>
        </div>
      </div>

      {/* Scroll down indicator */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.5 }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 hidden md:flex flex-col items-center gap-2"
      >
        <motion.a
          href="#how"
          animate={{ y: [0, 8, 0] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="text-gray-400 hover:text-primary transition-colors"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
        </motion.a>
      </motion.div>
    </section>
  )
}

function Stats() {
  const { lang } = useLang()
  const sc = useSiteContent()
  const statsRef = useRef(null)
  const { scrollYProgress: statsProgress } = useScroll({ target: statsRef, offset: ['start end', 'end start'] })
  const statsDecoY1 = useTransform(statsProgress, [0, 1], [-40, 40])
  const statsDecoY2 = useTransform(statsProgress, [0, 1], [30, -30])

  return (
    <section ref={statsRef} className="py-16 px-6 bg-white border-y border-warm-dark/20 relative overflow-hidden">
      {/* Parallax decorative elements */}
      <motion.div style={{ y: statsDecoY1 }} className="absolute -top-20 -left-20 w-72 h-72 bg-primary/[0.03] rounded-full blur-[80px] pointer-events-none" />
      <motion.div style={{ y: statsDecoY2 }} className="absolute -bottom-20 -right-20 w-64 h-64 bg-primary/[0.03] rounded-full blur-[80px] pointer-events-none" />

      <div className="max-w-5xl mx-auto relative z-10">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-50px' }}
          variants={stagger}
          className="grid grid-cols-2 md:grid-cols-4 gap-8"
        >
          {(sc?.istatistikler && lang === 'tr' ? sc.istatistikler.map(s => ({ value: parseInt(s.deger) || 0, suffix: s.sonek || '', label: { tr: s.etiket } })) : stats).map((s, i) => (
              <motion.div
                key={i}
                variants={scaleUp}
                custom={i}
                className="text-center"
              >
                <p className="text-4xl md:text-5xl font-bold text-primary font-[family-name:var(--font-heading)]">
                  <CountUp end={s.value} suffix={s.suffix} duration={1800} />
                </p>
                <p className="text-gray-500 mt-2 font-medium">{s.label[lang]}</p>
              </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}

function Features() {
  const { lang, t: tr } = useLang()
  const sc = useSiteContent()
  const featuresRef = useRef(null)
  const { scrollYProgress: featuresProgress } = useScroll({ target: featuresRef, offset: ['start end', 'end start'] })
  const featuresHeadingY = useTransform(featuresProgress, [0, 1], [30, -30])
  const featuresBgY = useTransform(featuresProgress, [0, 1], [-20, 40])

  return (
    <section id="features" ref={featuresRef} className="py-24 px-6 relative">
      {/* Background accent with parallax */}
      <motion.div style={{ y: featuresBgY }} className="absolute top-0 right-0 w-96 h-96 bg-primary/[0.02] rounded-full blur-[100px] -translate-y-1/2" />

      <div className="max-w-6xl mx-auto relative z-10">
        <motion.div
          style={{ y: featuresHeadingY }}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-100px' }}
          variants={stagger}
          className="text-center mb-16"
        >
          <motion.p variants={fadeUp} className="text-primary font-semibold text-sm tracking-[0.2em] uppercase mb-3">
            {tr.features.badge}
          </motion.p>
          <motion.h2 variants={fadeUp} className="text-4xl md:text-5xl font-bold text-gray-900 font-[family-name:var(--font-heading)]">
            {tr.features.title}
          </motion.h2>
          <motion.p variants={fadeUp} className="text-gray-500 mt-4 max-w-xl mx-auto text-lg">
            {tr.features.subtitle}
          </motion.p>
        </motion.div>

        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-50px' }}
          variants={stagger}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {(sc?.ozellikler?.items && lang === 'tr' ? sc.ozellikler.items.map((o, i) => ({ icon: o.icon, title: { tr: o.baslik }, desc: { tr: o.aciklama }, color: features[i]?.color || 'from-gray-50 to-gray-100/50' })) : features).map((f, i) => (
            <motion.div
              key={i}
              variants={fadeUp}
              custom={i}
              whileHover={{ y: -8, scale: 1.02 }}
              transition={{ type: 'spring', stiffness: 300 }}
              className={`bg-gradient-to-br ${f.color} rounded-3xl p-8 hover:shadow-xl hover:shadow-primary/5 transition-shadow border border-white/60 cursor-default group`}
            >
              <motion.span
                className="text-5xl block mb-5"
                whileHover={{ rotate: [0, -10, 10, 0], scale: 1.2 }}
                transition={{ duration: 0.5 }}
              >
                {f.icon}
              </motion.span>
              <h3 className="text-xl font-bold text-gray-900 mb-3 group-hover:text-primary transition-colors">{f.title[lang]}</h3>
              <p className="text-gray-500 leading-relaxed">{f.desc[lang]}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}

/* ───── App Screens Data ───── */
const appScreens = [
  {
    id: 'home',
    tab: 'Ana Sayfa',
    tabIcon: '🏠',
    tabImg: 'home',
    title: 'Ana Sayfa',
    subtitle: 'Her şey burada başlıyor',
    desc: 'Hikayeler, gönderiler ve uzman avatarları ile beslenme akışın. + butonuyla hızlıca içerik oluştur.',
    color: 'from-orange-50 to-amber-50',
    screenContent: <HomeScreenContent />,
    fabItems: [
      {
        text: 'Şiir Paylaş',
        gradient: 'from-primary to-primary-dark',
        svg: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zM19.5 7.125L16.862 4.487M12 15.75h6.75" /></svg>,
      },
      {
        text: 'Hikaye Paylaş',
        gradient: 'from-pink-500 to-rose-500',
        svg: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" /><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" /></svg>,
      },
      {
        text: 'Düşünce Paylaş',
        gradient: 'from-violet-500 to-purple-600',
        svg: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" /></svg>,
      },
      {
        text: 'Kişi Ara',
        gradient: 'from-amber-500 to-orange-500',
        svg: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" strokeLinecap="round" strokeLinejoin="round" /><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35" /></svg>,
      },
    ],
  },
  {
    id: 'grup',
    tab: 'Grup',
    tabIcon: '👥',
    tabImg: '/icon-search.png',
    title: 'Grup Sohbeti',
    subtitle: 'Birlikte daha güçlüyüz',
    desc: 'Ortak konularda grup sohbetlerine katıl. Sesli oda, mesajlaşma ve el kaldırma özellikleriyle etkileşimli sohbet grupları.',
    color: 'from-blue-50 to-indigo-50',
    screenContent: <GrupScreenContent />,
  },
  {
    id: 'profil',
    tab: 'Profil',
    tabIcon: '⚙️',
    tabImg: 'logo',
    title: 'Profil',
    subtitle: 'Kendinle ilgilenmeye başla.',
    desc: 'Ruh halini takip et, gizliliğini yönet. Snake, 2048, Sudoku ve daha fazla mini oyunla kendine zaman ayır. Her şey seninle birlikte burada.',
    color: 'from-violet-50 to-purple-50',
    screenContent: <ProfilScreenContent />,
  },
]

function HomeScreenContent() {
  const { lang } = useLang()
  const isEn = lang === 'en'
  return (
    <div className="space-y-2 w-full">
      <div className="flex gap-1.5 justify-between">
        {[null, 'EK', 'AY', 'SD'].map((a, i) => (
          <div key={i} className="flex flex-col items-center gap-1 flex-shrink-0">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${i === 0 ? 'bg-primary/10 border-2 border-dashed border-primary/40' : 'border-2 border-primary'}`}
              style={i > 0 ? { background: ['#f0d9b5','#c4b5e0','#b5d8f0'][i-1] } : undefined}
            >
              {i === 0 ? <span className="text-primary text-sm font-bold">+</span> : <span className="text-[7px] font-bold text-white">{a}</span>}
            </div>
            <span className="text-[7px] text-gray-400">{i === 0 ? (isEn ? 'You' : 'Sen') : ['Elif','Ayşe','Seda'][i-1]}</span>
          </div>
        ))}
      </div>
      <div className="bg-white rounded-xl p-2.5 shadow-sm border border-gray-100">
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-6 h-6 rounded-full flex items-center justify-center text-[7px] font-bold text-white" style={{ background: '#b55340' }}>UBD</div>
          <div><p className="text-[8px] font-bold text-gray-800">Umut Berk D.</p><p className="text-[6px] text-gray-400">{isEn ? '2h ago' : '2 saat önce'}</p></div>
        </div>
        <p className="text-[8px] text-gray-600 leading-relaxed">{isEn ? 'I feel great today! Thanks to Duyona I get a little better every day 🌿' : 'Bugün kendimi çok iyi hissediyorum! Duyona sayesinde her gün biraz daha iyiye gidiyorum'}</p>
        <div className="flex gap-3 mt-1.5"><span className="text-[7px] text-gray-400">♥ 24</span><span className="text-[7px] text-gray-400">💬 8</span></div>
      </div>
      <div className="bg-white rounded-xl p-2.5 shadow-sm border border-gray-100">
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-6 h-6 rounded-full flex items-center justify-center text-[7px] font-bold text-white" style={{ background: '#c4b5e0' }}>SD</div>
          <div><p className="text-[8px] font-bold text-gray-800">Sevgi Doğan</p><p className="text-[6px] text-gray-400">{isEn ? '5h ago' : '5 saat önce'}</p></div>
        </div>
        <p className="text-[8px] text-gray-600 leading-relaxed">{isEn ? "Thanks to the people I met in group chats, I no longer feel alone 🌱" : 'Grup sohbetinde tanıştığım insanlar sayesinde artık yalnız hissetmiyorum'}</p>
        <div className="flex gap-3 mt-1.5"><span className="text-[7px] text-gray-400">♥ 37</span><span className="text-[7px] text-gray-400">💬 12</span></div>
      </div>
    </div>
  )
}

function GrupScreenContent() {
  const { lang } = useLang()
  const isEn = lang === 'en'
  const rooms = isEn ? [
    { initials: 'SY', color: '#8b5cf6', title: 'Coping with Social Anxiety', expert: 'Exp. Psk. Selin Yılmaz', avatars: ['SY','MD','?','CA','EL'], aColors: ['#8b5cf6','#f59e0b','#94a3b8','#b55340','#06b6d4'], tags: ['Anxiety','Support'], tagColor: 'purple', extra: '+7' },
    { initials: 'MD', color: '#f59e0b', title: 'Burnout in Work Life', expert: 'Cns. Mert Demir', avatars: ['MD','AL','?','TR'], aColors: ['#f59e0b','#3b82f6','#94a3b8','#22c55e'], tags: ['Career','Burnout'], tagColor: 'amber' },
    { initials: 'AA', color: '#ec4899', title: 'Trust in Relationships', expert: 'Dr. Ayşe Aksoy', avatars: ['AA','BK','?','EM','GZ'], aColors: ['#ec4899','#22c55e','#94a3b8','#f59e0b','#06b6d4'], tags: ['Relations','Trust'], tagColor: 'pink', extra: '+13' },
  ] : [
    { initials: 'SY', color: '#8b5cf6', title: 'Sosyal Kaygı ile Baş Etme', expert: 'Uzm. Psk. Selin Yılmaz', avatars: ['SY','MD','?','CA','EL'], aColors: ['#8b5cf6','#f59e0b','#94a3b8','#b55340','#06b6d4'], tags: ['Anksiyete','Destek'], tagColor: 'purple', extra: '+7' },
    { initials: 'MD', color: '#f59e0b', title: 'İş Hayatında Tükenmişlik', expert: 'Dan. Mert Demir', avatars: ['MD','AL','?','TR'], aColors: ['#f59e0b','#3b82f6','#94a3b8','#22c55e'], tags: ['Kariyer','Burnout'], tagColor: 'amber' },
    { initials: 'AA', color: '#ec4899', title: 'İkili İlişkilerde Güven', expert: 'Dr. Ayşe Aksoy', avatars: ['AA','BK','?','EM','GZ'], aColors: ['#ec4899','#22c55e','#94a3b8','#f59e0b','#06b6d4'], tags: ['İlişkiler','Güven'], tagColor: 'pink', extra: '+13' },
  ]
  const tagClasses = { purple: 'bg-purple-50 text-purple-600', amber: 'bg-amber-50 text-amber-600', pink: 'bg-pink-50 text-pink-600' }
  return (
    <div className="space-y-2 w-full">
      {rooms.map((r, idx) => (
        <div key={idx} className="bg-white rounded-xl p-2.5 shadow-sm border border-gray-100">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-full flex items-center justify-center text-[8px] font-bold text-white" style={{ background: r.color }}>{r.initials}</div>
            <div className="flex-1 min-w-0"><p className="text-[8px] font-bold text-gray-800 truncate">{r.title}</p><p className="text-[6px] text-gray-400">{r.expert}</p></div>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex">
              {r.avatars.map((a, i) => (
                <div key={i} className="rounded-full flex items-center justify-center text-[5px] font-bold text-white border border-white" style={{ width: 16, height: 16, background: r.aColors[i], marginLeft: i > 0 ? -4 : 0 }}>
                  {a === '?' ? <svg className="w-1.5 h-1.5" viewBox="0 0 24 24" fill="white"><path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27z"/></svg> : a}
                </div>
              ))}
              {r.extra && <div className="flex items-center justify-center text-[5px] text-gray-500 font-bold" style={{ width: 16, height: 16, borderRadius: 8, background: '#f1f5f9', marginLeft: -4 }}>{r.extra}</div>}
            </div>
            <div className="flex gap-1">{r.tags.map((tag, ti) => <span key={ti} className={`text-[5px] px-1 py-0.5 rounded font-medium ${tagClasses[r.tagColor]}`}>{tag}</span>)}</div>
          </div>
        </div>
      ))}
      <div className="bg-white rounded-xl p-2.5 shadow-sm border border-gray-100 opacity-75">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full flex items-center justify-center text-[8px] font-bold text-white" style={{ background: '#06b6d4' }}>DK</div>
          <div className="flex-1 min-w-0"><p className="text-[8px] font-bold text-gray-800 truncate">{isEn ? 'Grief and Loss Process' : 'Yas ve Kayıp Süreci'}</p><p className="text-[6px] text-gray-400">Uzm. Psk. Deniz Kara</p></div>
          <div className="flex items-center gap-0.5 bg-cyan-50 px-1.5 py-0.5 rounded-full">
            <svg className="w-2 h-2 text-cyan-600" viewBox="0 0 24 24" fill="currentColor"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/></svg>
            <span className="text-[5px] font-bold text-cyan-600">{isEn ? 'Tomorrow 8PM' : 'Yarın 20:00'}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function ProfilScreenContent() {
  const { lang } = useLang()
  const isEn = lang === 'en'
  return (
    <div className="w-full flex flex-col items-center">
      {/* Header */}
      <div className="w-full flex items-center justify-between mb-2">
        <div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center">
          <svg className="w-2.5 h-2.5 text-primary" viewBox="0 0 24 24" fill="currentColor"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg>
        </div>
        <p className="text-[8px] font-bold text-gray-800">{isEn ? 'My Profile' : 'Profilim'}</p>
        <div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center">
          <svg className="w-2.5 h-2.5 text-primary" viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.49.49 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg>
        </div>
      </div>
      {/* Avatar */}
      <div className="relative mb-1">
        <div className="w-14 h-14 rounded-full border-2 border-primary overflow-hidden flex items-center justify-center" style={{ background: '#b5534020' }}>
          <svg className="w-7 h-7 text-primary/60" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
        </div>
        <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
          <svg className="w-2 h-2 text-white" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
        </div>
      </div>
      <p className="text-[10px] font-bold text-gray-900">{isEn ? 'Username' : 'Kullanıcı Adı'}</p>
      <p className="text-[7px] text-gray-400">@kullanici</p>
      {/* Stats */}
      <div className="flex items-center gap-4 mt-1.5 mb-1.5">
        <div className="text-center"><p className="text-[9px] font-bold text-gray-900">12</p><p className="text-[6px] text-gray-400">{isEn ? 'Posts' : 'Gönderi'}</p></div>
        <div className="text-center"><p className="text-[9px] font-bold text-gray-900">248</p><p className="text-[6px] text-gray-400">{isEn ? 'Followers' : 'Takipçi'}</p></div>
        <div className="text-center"><p className="text-[9px] font-bold text-gray-900">186</p><p className="text-[6px] text-gray-400">{isEn ? 'Following' : 'Takip'}</p></div>
      </div>
      {/* Streak */}
      <div className="w-full bg-orange-50 rounded-xl p-2 mt-1.5 flex items-center gap-2 border border-orange-100">
        <span className="text-base">🔥</span>
        <div>
          <p className="text-[8px] font-bold text-orange-600">{isEn ? '7 day streak!' : '7 günlük seri!'}</p>
          <p className="text-[6px] text-orange-400">{isEn ? 'Keep tracking your mood' : 'Ruh hali takibini sürdürüyorsun'}</p>
        </div>
      </div>
      {/* Mini Games */}
      <div className="w-full mt-1.5">
        <p className="text-[7px] font-bold text-gray-700 mb-1">{isEn ? 'Mini Experiences' : 'Mini Deneyimler'}</p>
        <div className="grid grid-cols-4 gap-1">
          {[{ icon: '🐍', label: 'Snake' }, { icon: '🔢', label: '2048' }, { icon: '🎨', label: isEn ? 'Color' : 'Renk' }, { icon: '🧩', label: 'Sudoku' }].map((g, i) => (
            <div key={i} className="bg-white rounded-lg p-1.5 flex flex-col items-center gap-0.5 shadow-sm border border-gray-100">
              <span className="text-sm">{g.icon}</span>
              <p className="text-[5px] font-medium text-gray-500">{g.label}</p>
            </div>
          ))}
        </div>
      </div>
      {/* Privacy */}
      <div className="w-full bg-white rounded-xl p-2 mt-1.5 shadow-sm border border-gray-100 flex items-center justify-between">
        <div>
          <p className="text-[7px] font-bold text-gray-800 uppercase tracking-wide">{isEn ? 'PREFERENCE' : 'TERCİH'}</p>
          <p className="text-[6px] text-gray-400">{isEn ? 'Take care of yourself' : 'Kendine iyi bak'}</p>
        </div>
        <div className="w-7 h-4 bg-primary rounded-full flex items-center justify-end pr-0.5">
          <div className="w-3 h-3 bg-white rounded-full shadow-sm" />
        </div>
      </div>
    </div>
  )
}

function PhoneMockup({ screen, isActive }) {
  const { lang } = useLang()
  const isEn = lang === 'en'
  const [fabOpen, setFabOpen] = useState(false)

  const createItems = [
    { t: isEn ? 'Share Story' : 'Hikaye Paylaş', s: isEn ? 'Share your moment' : 'Anını paylaş' },
    { t: isEn ? 'Create Post' : 'Gönderi Oluştur', s: isEn ? 'Share your idea' : 'Fikrini paylaş' },
    { t: isEn ? 'Share Thought' : 'Düşünce Paylaş', s: isEn ? 'Write what you feel' : 'İçinden geçenleri yaz' },
    { t: isEn ? 'Share Voice' : 'Ses Paylaş', s: isEn ? 'Tell it with your voice' : 'Sesinle anlat' },
    { t: isEn ? 'Share Poem' : 'Şiir Paylaş', s: isEn ? 'Turn feelings into verses' : 'Duygularını dizelere dök' },
    { t: isEn ? 'Book Note' : 'Kitap Notu', s: isEn ? 'Share what you read' : 'Okuduklarını paylaş' },
  ]

  // Ana sayfa aktifken menü kendi kendine açılıp kapansın
  useEffect(() => {
    if (screen.id !== 'home') { setFabOpen(false); return }
    let alive = true
    const open = () => alive && setFabOpen(true)
    const close = () => alive && setFabOpen(false)
    const t1 = setTimeout(open, 1100)
    const t2 = setTimeout(close, 4200)
    const iv = setInterval(() => { open(); setTimeout(close, 3100) }, 7000)
    return () => { alive = false; clearTimeout(t1); clearTimeout(t2); clearInterval(iv) }
  }, [screen.id])

  return (
    <motion.div
      animate={{ y: isActive ? [0, -6, 0] : 0 }}
      transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      className="relative mx-auto w-[180px] h-[360px] sm:w-[220px] sm:h-[440px] bg-white rounded-[2.2rem] shadow-2xl shadow-gray-900/10 border-[4px] border-gray-200 p-2 flex-shrink-0"
    >
      <div className={`w-full h-full bg-gradient-to-b ${screen.color} rounded-[1.7rem] flex flex-col p-3 pt-12 relative overflow-hidden phone-screen`}>
        {screen.screenContent}

        {/* FAB paylaşım menüsü */}
        {screen.id === 'home' && (
          <AnimatePresence>
            {fabOpen && (
              <motion.div key="fabmenu" className="absolute inset-0 z-20">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setFabOpen(false)}
                  className="absolute inset-0 bg-gray-900/25 backdrop-blur-[1px]"
                />
                <div className="absolute right-3 left-8 bottom-[104px] flex flex-col gap-1.5">
                  {createItems.map((it, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: 24, scale: 0.8 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      exit={{ opacity: 0, x: 24, scale: 0.8, transition: { delay: (createItems.length - 1 - i) * 0.025 } }}
                      transition={{ delay: i * 0.04, type: 'spring', stiffness: 400, damping: 26 }}
                      className="bg-white rounded-lg shadow-md shadow-gray-900/10 border border-gray-100 px-2.5 py-1.5"
                    >
                      <p className="text-[7.5px] font-bold text-gray-800 leading-tight">{it.t}</p>
                      <p className="text-[6px] text-gray-400 leading-tight">{it.s}</p>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>
      {/* Notch */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 w-20 h-5 bg-gray-900 rounded-full" />
      {/* FAB — sadece ana sayfa */}
      {screen.id === 'home' && (
        <motion.button
          type="button"
          onClick={() => setFabOpen(o => !o)}
          animate={{ rotate: fabOpen ? 135 : 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className="absolute bottom-[62px] right-4 w-9 h-9 bg-primary rounded-full flex items-center justify-center text-white text-lg shadow-lg shadow-primary/30 z-30 cursor-pointer"
          aria-label={isEn ? 'Create' : 'Oluştur'}
        >+</motion.button>
      )}
      {/* Bottom nav — uygulamadaki gibi */}
      <div className={`absolute bottom-2 left-2 right-2 h-12 rounded-b-[1.5rem] flex items-center justify-around px-1 ${
        screen.id === 'golge' ? 'bg-[#1e1a3a]' : 'bg-white border-t border-gray-100'
      }`}>
        {appScreens.map((s, i) => {
          const isGolge = screen.id === 'golge'
          const isActive = s.id === screen.id
          const color = isActive
            ? (isGolge && s.id === 'golge' ? '#7c6aff' : '#b55340')
            : (isGolge ? 'rgba(255,255,255,0.4)' : '#64748b')
          const activeLineColor = isGolge && s.id === 'golge' ? '#7c6aff' : '#b55340'
          // Gölge ekranında ikon filtreleri
          const iconFilter = isActive
            ? (isGolge && s.id === 'golge'
              ? 'brightness(0) saturate(100%) invert(44%) sepia(60%) saturate(2000%) hue-rotate(230deg)'
              : 'brightness(0) saturate(100%) invert(35%) sepia(30%) saturate(800%) hue-rotate(340deg)')
            : (isGolge ? 'brightness(0) invert(1) opacity(0.4)' : 'brightness(0) saturate(0%) invert(45%)')
          return (
            <div key={i} className="flex flex-col items-center gap-0.5 relative" style={{ transform: isActive ? 'translateY(-2px) scale(1.15)' : 'none', transition: 'all 0.2s' }}>
              {s.tabImg === 'home' ? (
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill={color}><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
              ) : s.tabImg === 'logo' ? (
                <div className="w-4 h-4 rounded-full flex items-center justify-center" style={{ backgroundColor: isActive ? '#b55340' : (isGolge ? 'rgba(255,255,255,0.3)' : '#94a3b8'), border: isActive ? '1.5px solid #b55340' : '1.5px solid transparent' }}>
                  <img src="/logo.png" alt="" className="w-2.5 h-2.5 object-contain" />
                </div>
              ) : s.tabImg ? (
                <img src={s.tabImg} alt="" className="w-4 h-4 object-contain" style={{ filter: iconFilter }} />
              ) : (
                <span className="text-[10px]">{s.tabIcon}</span>
              )}
              <span className="text-[5px] font-semibold" style={{ color }}>{s.tab}</span>
              {isActive && <div className="absolute -bottom-1 w-4 h-[1.5px] rounded-full" style={{ backgroundColor: activeLineColor }} />}
            </div>
          )
        })}
      </div>
    </motion.div>
  )
}

function WebPhoneMockup() {
  const { lang } = useLang()
  const isEn = lang === 'en'
  const url = 'duyona.com/panel'
  const [typed, setTyped] = useState('')
  useEffect(() => {
    setTyped('')
    let i = 0
    const iv = setInterval(() => {
      i++
      setTyped(url.slice(0, i))
      if (i >= url.length) clearInterval(iv)
    }, 55)
    return () => clearInterval(iv)
  }, [])
  return (
    <motion.div
      animate={{ y: [0, -6, 0] }}
      transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      className="relative mx-auto w-[180px] h-[360px] sm:w-[220px] sm:h-[440px] bg-white rounded-[2.2rem] shadow-2xl shadow-gray-900/10 border-[4px] border-gray-200 p-2 flex-shrink-0"
    >
      <div className="w-full h-full rounded-[1.7rem] overflow-hidden flex flex-col bg-gray-100 phone-screen pt-9">
        {/* Mobil tarayıcı adres çubuğu */}
        <div className="bg-gray-200/90 px-2 pb-1.5 pt-1 flex items-center gap-1.5">
          <svg className="w-2.5 h-2.5 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg>
          <div className="flex-1 bg-white rounded-md px-2 py-0.5 text-[7px] text-gray-600 truncate">
            {typed}<span className="inline-block w-px h-2 -mb-0.5 bg-gray-400 animate-pulse" />
          </div>
        </div>
        {/* Panel içeriği */}
        <div className="flex-1 bg-cream overflow-hidden p-2.5 space-y-2">
          <div>
            <p className="text-[9px] font-bold text-gray-800 leading-tight">{isEn ? 'Good evening, Umut' : 'İyi akşamlar, Umut'}</p>
            <p className="text-[6px] text-gray-400">{isEn ? 'Everything is ready in your panel.' : 'Panelinde her şey hazır.'}</p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="bg-white rounded-lg p-1.5 border border-gray-100">
              <p className="text-[5.5px] text-gray-400">{isEn ? 'Pending homework' : 'Bekleyen ödev'}</p>
              <p className="text-[11px] font-bold text-gray-800">2</p>
            </div>
            <div className="bg-white rounded-lg p-1.5 border border-gray-100">
              <p className="text-[5.5px] text-gray-400">{isEn ? 'New offers' : 'Gelen teklif'}</p>
              <p className="text-[11px] font-bold text-primary">3</p>
            </div>
          </div>
          <div className="bg-gradient-to-r from-primary/10 to-primary-light/10 rounded-lg p-2 border border-primary/10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[5px] text-primary/70 font-bold uppercase tracking-wide">{isEn ? 'Upcoming session' : 'Yaklaşan seans'}</p>
              <p className="text-[8px] font-bold text-gray-800 truncate">Dr. Ayşe Yılmaz</p>
              <p className="text-[6px] text-gray-400">{isEn ? 'Today 14:00' : 'Bugün 14:00'}</p>
            </div>
            <span className="bg-primary text-white text-[6.5px] font-semibold px-2 py-1 rounded-md flex-shrink-0">{isEn ? 'Join' : 'Katıl'}</span>
          </div>
          <div className="bg-white rounded-lg p-1.5 border border-gray-100">
            <p className="text-[5.5px] font-bold text-gray-400 uppercase tracking-wide mb-1">{isEn ? "Today's homework" : 'Bugünün ödevleri'}</p>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-primary flex items-center justify-center flex-shrink-0">
                  <svg className="w-1.5 h-1.5 text-white" fill="none" stroke="currentColor" strokeWidth={4} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                </span>
                <span className="text-[6.5px] text-gray-400 line-through truncate">{isEn ? 'Breathing exercise (5 min)' : 'Nefes egzersizi (5 dk)'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px] border border-gray-300 flex-shrink-0" />
                <span className="text-[6.5px] text-gray-700 truncate">{isEn ? 'Write an emotion journal' : 'Duygu günlüğü yaz'}</span>
              </div>
            </div>
          </div>
          <div>
            <p className="text-[5.5px] font-bold text-gray-400 uppercase tracking-wide mb-1">{isEn ? 'Recommended psychologists' : 'Önerilen psikologlar'}</p>
            <div className="space-y-1">
              {[
                { ini: 'ZK', ad: 'Zeynep Kaya', alan: isEn ? 'Anxiety · Relationships' : 'Kaygı · İlişkiler', puan: '4.9' },
                { ini: 'MD', ad: 'Mert Demir', alan: isEn ? 'Depression · Stress' : 'Depresyon · Stres', puan: '4.8' },
              ].map((p, i) => (
                <div key={i} className="bg-white rounded-lg p-1.5 border border-gray-100 flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-full bg-primary/15 flex items-center justify-center text-[6px] font-bold text-primary flex-shrink-0">{p.ini}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[7px] font-semibold text-gray-800 truncate">{p.ad}</p>
                    <p className="text-[5.5px] text-gray-400 truncate">{p.alan}</p>
                  </div>
                  <span className="text-[5.5px] text-amber-500 font-bold flex-shrink-0">★ {p.puan}</span>
                  <span className="text-[5.5px] bg-primary/10 text-primary font-semibold px-1.5 py-0.5 rounded flex-shrink-0">{isEn ? 'Book' : 'Randevu'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      {/* Notch */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 w-20 h-5 bg-gray-900 rounded-full" />
      {/* Home indicator */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-16 h-1 bg-gray-800/60 rounded-full" />
    </motion.div>
  )
}

function HowItWorks() {
  const { t: tr, lang } = useLang()
  const isEn = lang === 'en'
  const hw = tr.howSection
  const [activeIndex, setActiveIndex] = useState(0)
  const scrollRef = useRef(null)
  const isWebTab = activeIndex === appScreens.length
  const activeScreen = appScreens[activeIndex] || appScreens[0]

  const scrollToIndex = (index) => {
    setActiveIndex(index)
    if (scrollRef.current) {
      const cardWidth = 260
      scrollRef.current.scrollTo({ left: index * cardWidth, behavior: 'smooth' })
    }
  }

  return (
    <section id="how" className="py-24 bg-gradient-to-b from-warm/40 to-cream relative overflow-hidden cv-auto">
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/20 to-transparent" />

      <div className="max-w-6xl mx-auto px-6">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-100px' }}
          variants={stagger}
          className="text-center mb-16"
        >
          <motion.p variants={fadeUp} className="text-primary font-semibold text-sm tracking-[0.2em] uppercase mb-3">
            {hw.badge}
          </motion.p>
          <motion.h2 variants={fadeUp} className="text-4xl md:text-5xl font-bold text-gray-900 font-[family-name:var(--font-heading)]">
            {hw.title}
          </motion.h2>
          <motion.p variants={fadeUp} className="text-gray-500 mt-4 max-w-xl mx-auto text-lg">
            {hw.subtitle}
          </motion.p>
        </motion.div>

        {/* Tab selector */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={fadeUp}
          className="flex justify-start md:justify-center gap-2 mb-12 overflow-x-auto pb-2 scrollbar-hide px-2"
        >
          {appScreens.map((s, i) => (
            <button
              key={s.id}
              onClick={() => scrollToIndex(i)}
              className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap flex-shrink-0 ${
                activeIndex === i
                  ? 'bg-primary text-white shadow-lg shadow-primary/20'
                  : 'bg-white text-gray-500 hover:bg-gray-50 border border-gray-200'
              }`}
            >
              {s.tabImg === 'home' ? (
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill={activeIndex === i ? 'white' : '#b55340'}><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
              ) : s.tabImg === 'logo' ? (
                <span className="w-5 h-5 rounded-md bg-primary flex items-center justify-center">
                  <img src="/logo.png" alt="" className="w-3.5 h-3.5 object-contain" />
                </span>
              ) : s.tabImg ? (
                <img
                  src={s.tabImg}
                  alt=""
                  className="w-5 h-5 object-contain"
                  style={activeIndex === i ? { filter: 'brightness(0) invert(1)' } : { filter: 'brightness(0) saturate(100%) invert(35%) sepia(30%) saturate(800%) hue-rotate(340deg)' }}
                />
              ) : (
                <span>{s.tabIcon}</span>
              )}
              <span>{hw.tabs[i]}</span>
            </button>
          ))}
          <button
            key="web"
            onClick={() => scrollToIndex(appScreens.length)}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap flex-shrink-0 ${
              isWebTab
                ? 'bg-primary text-white shadow-lg shadow-primary/20'
                : 'bg-white text-gray-500 hover:bg-gray-50 border border-gray-200'
            }`}
          >
            <svg className="w-5 h-5" fill="none" stroke={isWebTab ? 'white' : '#b55340'} strokeWidth={1.7} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25A2.25 2.25 0 015.25 3h13.5A2.25 2.25 0 0121 5.25z" /></svg>
            <span>Web</span>
          </button>
        </motion.div>

        {/* Content: Phone + Description */}
        <div className="flex flex-col lg:flex-row items-center gap-12 lg:gap-20">
          {/* Phone mockup */}
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={fadeUp}
            className="flex-shrink-0"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={isWebTab ? 'web' : activeScreen.id}
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -30 }}
                transition={{ duration: 0.35 }}
              >
                {isWebTab ? <WebPhoneMockup /> : <PhoneMockup screen={activeScreen} isActive={true} />}
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {/* Description */}
          <AnimatePresence mode="wait">
            <motion.div
              key={isWebTab ? 'web' : activeScreen.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.35 }}
              className="flex-1 text-center lg:text-left"
            >
              {/* ikon kaldırıldı */}
              <h3 className="text-3xl md:text-4xl font-bold text-gray-900 font-[family-name:var(--font-heading)] mb-2">
                {isWebTab ? (isEn ? 'Your whole support journey, in one place.' : 'Psikolojik destek sürecin, tek yerde.') : hw.titles[activeIndex]}
              </h3>
              <p className="text-primary font-semibold text-sm uppercase tracking-wider mb-4">
                {isWebTab ? 'DUYONA.COM' : hw.subtitles[activeIndex]}
              </p>
              <p className="text-gray-500 text-lg leading-relaxed mb-6">
                {(isWebTab
                  ? (isEn
                      ? "Phone or computer, it doesn't matter. Find a psychologist that fits your needs and budget, plan your sessions, track your tests and homework, and manage your progress through Duyona."
                      : 'Telefon veya bilgisayar fark etmez. İhtiyacına ve bütçene uygun psikoloğu bul, seanslarını planla, test ve ödevlerini takip et, gelişim sürecini Duyona üzerinden yönet.')
                  : hw.descs[activeIndex]
                ).split('\n').map((line, i) => <span key={i}>{i > 0 && <br />}{line}</span>)}
              </p>

              {/* FAB items for Ana Sayfa */}
              {!isWebTab && activeScreen.fabItems && (
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-gray-700 mb-3">{hw.fabLabel}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {activeScreen.fabItems.map((item, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.08, type: 'spring', stiffness: 200 }}
                        whileHover={{ y: -3, scale: 1.03 }}
                        className="flex items-center gap-3 bg-white rounded-2xl px-4 py-3.5 border border-gray-100/80 shadow-sm hover:shadow-md transition-shadow cursor-default group"
                      >
                        <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${item.gradient} flex items-center justify-center text-white shadow-sm shrink-0 group-hover:scale-110 transition-transform`}>
                          {item.svg}
                        </div>
                        <span className="text-sm text-gray-700 font-medium">{hw.fabItems[i]}</span>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}

function TestimonialCard({ t, i, lang }) {
  return (
    <motion.div
      variants={fadeUp}
      custom={i}
      whileHover={{ y: -6 }}
      className="bg-white rounded-3xl p-8 shadow-sm hover:shadow-lg transition-all border border-warm-dark/20 relative"
    >
      <span className="absolute top-6 right-8 text-6xl text-primary/10 font-serif leading-none">"</span>
      <div className="flex gap-1 mb-4">
        {[...Array(t.rating)].map((_, j) => (
          <motion.span
            key={j}
            initial={{ opacity: 0, scale: 0 }}
            whileInView={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 + j * 0.1 }}
            viewport={{ once: true }}
            className="text-amber-400 text-lg"
          >
            ★
          </motion.span>
        ))}
      </div>
      <p className="text-gray-600 leading-relaxed mb-6 relative z-10">"{t.text[lang]}"</p>
      <div className="flex items-center gap-3">
        <span className="text-3xl">{t.avatar}</span>
        <div>
          <p className="font-semibold text-gray-900">{t.name}</p>
          <p className="text-gray-400 text-sm">{t.role[lang]}</p>
        </div>
      </div>
    </motion.div>
  )
}

function MobileTestimonialCarousel() {
  const { lang } = useLang()
  const sc = useSiteContent()
  const activeTestimonials = sc?.yorumlar && lang === 'tr' ? sc.yorumlar.map(y => ({ name: y.isim, role: { tr: y.rol }, text: { tr: y.yorum }, avatar: y.avatar, rating: y.puan })) : testimonials
  const [activeIndex, setActiveIndex] = useState(0)
  const [direction, setDirection] = useState(0)
  const timerRef = useRef(null)

  const resetTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setDirection(1)
      setActiveIndex((prev) => (prev + 1) % activeTestimonials.length)
    }, 5000)
  }

  useEffect(() => {
    resetTimer()
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [])

  const swipeConfidenceThreshold = 10000
  const swipePower = (offset, velocity) => Math.abs(offset) * velocity

  const handleDragEnd = (e, { offset, velocity }) => {
    const swipe = swipePower(offset.x, velocity.x)
    if (swipe < -swipeConfidenceThreshold) {
      setDirection(1)
      setActiveIndex((prev) => (prev + 1) % activeTestimonials.length)
      resetTimer()
    } else if (swipe > swipeConfidenceThreshold) {
      setDirection(-1)
      setActiveIndex((prev) => (prev - 1 + activeTestimonials.length) % activeTestimonials.length)
      resetTimer()
    }
  }

  const goTo = (idx) => {
    setDirection(idx > activeIndex ? 1 : -1)
    setActiveIndex(idx)
    resetTimer()
  }

  const slideVariants = {
    enter: (dir) => ({ x: dir > 0 ? 300 : -300, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir) => ({ x: dir > 0 ? -300 : 300, opacity: 0 }),
  }

  const t = activeTestimonials[activeIndex]

  return (
    <div className="md:hidden">
      <div className="relative overflow-hidden min-h-[280px]">
        <AnimatePresence initial={false} custom={direction} mode="wait">
          <motion.div
            key={activeIndex}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={1}
            onDragEnd={handleDragEnd}
            className="w-full cursor-grab active:cursor-grabbing"
          >
            <div className="bg-white rounded-3xl p-8 shadow-sm border border-warm-dark/20 relative">
              <span className="absolute top-6 right-8 text-6xl text-primary/10 font-serif leading-none">"</span>
              <div className="flex gap-1 mb-4">
                {[...Array(t.rating)].map((_, j) => (
                  <span key={j} className="text-amber-400 text-lg">★</span>
                ))}
              </div>
              <p className="text-gray-600 leading-relaxed mb-6 relative z-10">"{t.text[lang]}"</p>
              <div className="flex items-center gap-3">
                <span className="text-3xl">{t.avatar}</span>
                <div>
                  <p className="font-semibold text-gray-900">{t.name}</p>
                  <p className="text-gray-400 text-sm">{t.role[lang]}</p>
                </div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Dot indicators */}
      <div className="flex justify-center gap-2 mt-6">
        {activeTestimonials.map((_, i) => (
          <button
            key={i}
            onClick={() => goTo(i)}
            aria-label={`Yorum ${i + 1}`}
            className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
              i === activeIndex
                ? 'bg-primary scale-125'
                : 'bg-gray-300 hover:bg-gray-400'
            }`}
          />
        ))}
      </div>
    </div>
  )
}

function Testimonials() {
  const { lang } = useLang()
  const sc = useSiteContent()
  const activeTestimonials = sc?.yorumlar && lang === 'tr' ? sc.yorumlar.map(y => ({ name: y.isim, role: { tr: y.rol }, text: { tr: y.yorum }, avatar: y.avatar, rating: y.puan })) : testimonials
  return (
    <section id="testimonials" className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-100px' }}
          variants={stagger}
          className="text-center mb-16"
        >
          <motion.p variants={fadeUp} className="text-primary font-semibold text-sm tracking-[0.2em] uppercase mb-3">
            Kullanıcı Yorumları
          </motion.p>
          <motion.h2 variants={fadeUp} className="text-4xl md:text-5xl font-bold text-gray-900 font-[family-name:var(--font-heading)]">
            Onlar Ne Diyor?
          </motion.h2>
        </motion.div>

        {/* Desktop: grid layout (unchanged) */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-50px' }}
          variants={stagger}
          className="hidden md:grid grid-cols-3 gap-6"
        >
          {activeTestimonials.map((t, i) => (
            <TestimonialCard key={i} t={t} i={i} lang={lang} />
          ))}
        </motion.div>

        {/* Mobile: swipeable carousel */}
        <MobileTestimonialCarousel />
      </div>
    </section>
  )
}

function FAQ() {
  const { lang } = useLang()
  const sc = useSiteContent()
  const activeFaqs = sc?.sss && lang === 'tr' ? sc.sss.map(s => ({ q: { tr: s.soru }, a: { tr: s.cevap } })) : faqs
  const [open, setOpen] = useState(null)

  return (
    <section id="faq" className="py-24 px-6 bg-gradient-to-b from-warm/30 to-cream">
      <div className="max-w-3xl mx-auto">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-100px' }}
          variants={stagger}
          className="text-center mb-16"
        >
          <motion.p variants={fadeUp} className="text-primary font-semibold text-sm tracking-[0.2em] uppercase mb-3">
            Sıkça Sorulan Sorular
          </motion.p>
          <motion.h2 variants={fadeUp} className="text-4xl md:text-5xl font-bold text-gray-900 font-[family-name:var(--font-heading)]">
            Merak Ettiklerin
          </motion.h2>
        </motion.div>

        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={stagger}
          className="space-y-4"
        >
          {activeFaqs.map((f, i) => (
            <motion.div
              key={i}
              variants={fadeUp}
              custom={i}
              className="bg-white rounded-2xl border border-warm-dark/20 overflow-hidden"
            >
              <button
                onClick={() => setOpen(open === i ? null : i)}
                className="w-full flex items-center justify-between p-6 text-left hover:bg-warm/30 transition-colors"
              >
                <span className="font-semibold text-gray-900 pr-4">{f.q[lang]}</span>
                <motion.span
                  animate={{ rotate: open === i ? 45 : 0 }}
                  className="text-primary text-2xl flex-shrink-0 font-light"
                >
                  +
                </motion.span>
              </button>
              <AnimatePresence>
                {open === i && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="overflow-hidden"
                  >
                    <p className="px-6 pb-6 text-gray-500 leading-relaxed">{f.a[lang]}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}

function Download() {
  const { t: tr } = useLang()
  const downloadRef = useRef(null)
  const { scrollYProgress: downloadProgress } = useScroll({ target: downloadRef, offset: ['start end', 'end start'] })
  const dlCircle1Y = useTransform(downloadProgress, [0, 1], [-25, 25])
  const dlCircle2Y = useTransform(downloadProgress, [0, 1], [20, -20])
  const dlCircle3Y = useTransform(downloadProgress, [0, 1], [-15, 35])

  return (
    <section id="download" ref={downloadRef} className="py-24 px-6 cv-auto">
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: '-100px' }}
        variants={stagger}
        className="max-w-4xl mx-auto text-center"
      >
        <motion.div
          variants={fadeUp}
          className="bg-gradient-to-br from-primary via-primary-dark to-primary rounded-[2.5rem] p-6 sm:p-10 md:p-20 text-white relative overflow-hidden"
        >
          {/* Decorations with parallax */}
          <motion.div style={{ y: dlCircle1Y }} className="absolute top-0 right-0 w-80 h-80 bg-white/[0.05] rounded-full -translate-y-1/2 translate-x-1/3" />
          <motion.div style={{ y: dlCircle2Y }} className="absolute bottom-0 left-0 w-60 h-60 bg-white/[0.05] rounded-full translate-y-1/2 -translate-x-1/3" />
          <motion.div style={{ y: dlCircle3Y }} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-white/[0.03] rounded-full" />

          <div className="relative z-10">
            <motion.div variants={scaleUp} className="mb-6 flex justify-center">
              <div className="bg-white/20 backdrop-blur-sm flex items-center justify-center rounded-2xl overflow-hidden" style={{ width: 56, height: 56 }}>
                <img src="/logo.png" alt="Duyona" className="object-contain" style={{ width: 42, height: 42 }} />
              </div>
            </motion.div>
            <motion.h2
              variants={fadeUp}
              className="text-4xl md:text-5xl font-bold font-[family-name:var(--font-heading)] mb-5"
            >
              {tr.download.title}
            </motion.h2>
            <motion.p
              variants={fadeUp}
              className="text-white/80 text-lg mb-10 max-w-lg mx-auto leading-relaxed"
            >
              {tr.download.subtitle}
            </motion.p>
            <motion.div
              variants={fadeUp}
              className="flex flex-col sm:flex-row gap-4 justify-center"
            >
              <motion.a
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-white text-primary font-semibold px-6 sm:px-8 py-3 sm:py-4 rounded-full text-lg hover:shadow-2xl transition-shadow flex items-center justify-center gap-3 cursor-pointer"
              >
                <svg className="w-7 h-7" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
                </svg>
                App Store
              </motion.a>
              <motion.button
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                className="bg-white text-primary font-semibold px-6 sm:px-8 py-3 sm:py-4 rounded-full text-lg hover:shadow-2xl transition-shadow flex items-center justify-center gap-3 cursor-pointer"
              >
                <svg className="w-7 h-7" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3.609 1.814L13.792 12 3.61 22.186a.996.996 0 01-.61-.92V2.734a1 1 0 01.609-.92zm10.89 10.893l2.302 2.302-10.937 6.333 8.635-8.635zm3.199-3.199l2.302 2.302L16.2 14.112l-2.302-2.302 3.8-2.302zM5.864 2.658L16.8 8.99l-2.302 2.302-8.635-8.635z"/>
                </svg>
                Google Play
              </motion.button>
            </motion.div>
          </div>
        </motion.div>
      </motion.div>
    </section>
  )
}

function Footer({ onPsikolog, onYonetici }) {
  const { t: tr } = useLang()
  const sc = useSiteContent()
  const f = tr.footer
  const footerData = sc?.footer || {}
  const [showPrivacy, setShowPrivacy] = useState(false)
  const [showKvkk, setShowKvkk] = useState(false)
  const [showTerms, setShowTerms] = useState(false)
  const [showCookie, setShowCookie] = useState(false)
  const [showDisclaimer, setShowDisclaimer] = useState(false)
  return (
    <>
    <footer className="relative bg-[#0a0a0f] text-white overflow-hidden cv-auto">
      {/* Gölge sohbet tarzı arka plan efektleri */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary/[0.03] rounded-full blur-[150px]" />
        <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-cyan-500/[0.03] rounded-full blur-[120px]" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] bg-purple-500/[0.02] rounded-full blur-[100px]" />
      </div>

      {/* Üst çizgi gradient */}
      <div className="h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent" />

      <div className="relative z-10 max-w-6xl mx-auto px-6">
        {/* Ana footer grid */}
        <div className="py-14 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 md:gap-8 border-b border-white/[0.06]">
          {/* Duyona — Logo + Hakkında */}
          <div>
            <div className="mb-4">
              <img src="/navbar-bg.png" alt="Duyona" className="h-10 object-contain" />
            </div>
            <p className="text-[#9aa6ad] text-sm leading-relaxed">
              {f.about}
            </p>
          </div>

          {/* Destek */}
          <div>
            <h4 className="text-xs font-semibold text-white/50 uppercase tracking-wider mb-4">{f.support}</h4>
            <ul className="space-y-3">
              <li><a href="#how" className="text-sm text-[#b7c0c8] hover:text-white transition-colors">{f.howItWorks}</a></li>
              <li><a href="mailto:info@duyona.com?subject=Destek%20Talebi" className="text-sm text-[#b7c0c8] hover:text-white transition-colors">{f.contactUs}</a></li>
              <li><button onClick={onPsikolog} className="text-sm text-[#b7c0c8] hover:text-white transition-colors cursor-pointer">{f.psychologist}</button></li>
              <li><button onClick={onYonetici} className="text-sm text-[#b7c0c8] hover:text-white transition-colors cursor-pointer">{f.manager}</button></li>
            </ul>
          </div>

          {/* Yasal */}
          <div>
            <h4 className="text-xs font-semibold text-white/50 uppercase tracking-wider mb-4">{f.legal}</h4>
            <ul className="space-y-3">
              <li><button onClick={() => setShowTerms(true)} className="text-sm text-[#b7c0c8] hover:text-white transition-colors cursor-pointer">{f.terms}</button></li>
              <li><a href="/gizlilik-sozlesmesi" target="_blank" rel="noopener noreferrer" className="text-sm text-[#b7c0c8] hover:text-white transition-colors">{f.privacy}</a></li>
              <li><button onClick={() => setShowKvkk(true)} className="text-sm text-[#b7c0c8] hover:text-white transition-colors cursor-pointer">{f.kvkk}</button></li>
              <li><button onClick={() => setShowCookie(true)} className="text-sm text-[#b7c0c8] hover:text-white transition-colors cursor-pointer">{f.cookiePolicy}</button></li>
              <li><button onClick={() => setShowDisclaimer(true)} className="text-sm text-[#b7c0c8] hover:text-white transition-colors cursor-pointer">{f.disclaimer}</button></li>
            </ul>
          </div>

          {/* İletişim */}
          <div>
            <h4 className="text-xs font-semibold text-white/50 uppercase tracking-wider mb-4">{f.contact}</h4>
            <ul className="space-y-3">
              <li>
                <a href={`mailto:${footerData.footerEmail || 'info@duyona.com'}`} className="flex items-center gap-2 text-sm text-[#b7c0c8] hover:text-white transition-colors">
                  <svg className="w-4 h-4 text-emerald-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" /></svg>
                  {footerData.footerEmail || 'info@duyona.com'}
                </a>
              </li>
              <li>
                <a href={`tel:+90 544 155 89 13`} className="flex items-center gap-2 text-sm text-[#b7c0c8] hover:text-white transition-colors">
                  <svg className="w-4 h-4 text-emerald-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" /></svg>
                  { '+90 544 155 89 13'}
                </a>
              </li>
              <li>
                <div className="flex items-center gap-2 text-sm text-[#b7c0c8]">
                  <svg className="w-4 h-4 text-emerald-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" /></svg>
                  {'MESCİT MAH. FASIL SK. TOKI KONUTLARI SİTESİ B1 BLOK NO: 11  İÇ KAPI NO: 6 TUZLA / İSTANBUL'}
                </div>
              </li>
            </ul>
            <div className="mt-6">
              <EtbisVerification title={f.etbis} subtitle={f.etbisSubtitle} />
            </div>
          </div>
        </div>

        {/* Copyright + Sosyal medya */}
        <div className="py-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-xs text-[#8f9ca6]">{f.copyright}</p>
          <div className="flex items-center gap-3">
            <a href="https://www.instagram.com/duyonatr" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-[#9fb0c0] hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>
            </a>
            <a href="https://www.linkedin.com/company/duyona/" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-[#9fb0c0] hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
            </a>
          </div>
        </div>
      </div>
    </footer>

    {/* Gizlilik Politikası Modal */}
    <AnimatePresence>
      {showPrivacy && (
        <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowPrivacy(false)}>
          <motion.div initial={{opacity:0,scale:0.95,y:20}} animate={{opacity:1,scale:1,y:0}} exit={{opacity:0,scale:0.95,y:20}} transition={{type:'spring',damping:25,stiffness:300}} onClick={e => e.stopPropagation()} className="relative bg-white dark:bg-[#1a1a24] rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white font-heading">Gizlilik Politikası</h2>
              <button onClick={() => setShowPrivacy(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer">
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            {/* Body */}
            <div className="overflow-y-auto px-6 py-5 text-sm text-gray-700 dark:text-gray-300 leading-relaxed space-y-4">
              <p className="text-xs text-gray-400">Son Güncelleme: 27.03.2025</p>
              <p>Bu Gizlilik Politikası, Duyona mobil uygulamasını ("Platform") kullanan kullanıcıların kişisel verilerinin nasıl toplandığını, işlendiğini ve korunduğunu açıklar.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">1. Veri Sorumlusu</h3>
              <p>6698 sayılı KVKK kapsamında veri sorumlusu: <strong>Duyona</strong><br/>İletişim: info@duyona.com</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">2. Toplanan Veri Türleri</h3>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.1 Kimlik ve Hesap Verileri</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Ad, kullanıcı adı</li><li>Profil fotoğrafı</li><li>Biyografi bilgisi</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.2 İletişim Verileri</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Telefon numarası</li><li>SMS doğrulama kayıtları</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.3 Kullanıcı İçerikleri</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Yazılı gönderiler (düşünce, şiir, not)</li><li>Ses kayıtları</li><li>Fotoğraf ve medya içerikleri</li><li>Story içerikleri</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.4 Sohbet ve İletişim Verileri</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Sesli sohbet odası verileri</li><li>Anonim iletişim verileri</li><li>Görüntülü görüşme meta verileri (bağlantı süresi, katılım)</li></ul>
              <p className="text-xs text-gray-500 italic">Not: Görüşme içerikleri güvenlik, kötüye kullanım tespiti ve yasal zorunluluklar kapsamında sınırlı şekilde işlenebilir.</p>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.5 Psikolog Görüşme Verileri</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Randevu bilgileri</li><li>Görüşme süresi</li><li>Görüşmeye katılım verisi</li></ul>
              <p className="text-xs text-gray-500 italic">Platform, içeriklerin sahibi değildir; yalnızca altyapı sağlar.</p>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.6 Teknik Veriler</h4>
              <ul className="list-disc pl-5 space-y-1"><li>IP adresi</li><li>Cihaz modeli</li><li>İşletim sistemi</li><li>Uygulama kullanım verileri</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">3. Verilerin İşlenme Amaçları</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcı hesabı oluşturma ve doğrulama</li><li>Anonim ve açık sohbet hizmetlerini sağlama</li><li>Psikolog randevu sistemi yönetimi</li><li>Güvenlik ve kötüye kullanım önleme</li><li>Kullanıcı deneyimini geliştirme</li><li>Yasal yükümlülüklerin yerine getirilmesi</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">4. Anonim Sistemler</h3>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">Anonim İletişim</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcılar anonim eşleştirilir</li><li>Kimlik bilgileri karşı tarafa gösterilmez</li><li>Görüntülü görüşme için çift taraflı onay gerekir</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">Riskler</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcı davranışları tamamen kontrol edilemez</li><li>Platform moderasyon sağlar ancak garanti vermez</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">5. Veri Paylaşımı</h3>
              <p>Veriler aşağıdaki durumlarda paylaşılabilir:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Hukuki zorunluluk (mahkeme, savcılık)</li><li>Hizmet sağlayıcılar: SMS servisleri, Sunucu altyapısı (AWS, GCP vb.), Video altyapısı (WebRTC / LiveKit vb.)</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">6. Uluslararası Veri Aktarımı</h3>
              <p>Veriler yurt dışı sunucularda işlenebilir. Kullanıcı bu durumu kabul eder.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">7. Veri Saklama Süreleri</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Hesap verileri: Hesap aktif olduğu sürece</li><li>Log kayıtları: 6-24 ay</li><li>Yasal kayıtlar: mevzuata göre</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">8. Güvenlik</h3>
              <ul className="list-disc pl-5 space-y-1"><li>TLS/SSL şifreleme</li><li>Yetkilendirme sistemleri</li><li>Veri minimizasyonu</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">9. Kullanıcı Hakları</h3>
              <p>KVKK madde 11 kapsamında:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Veri öğrenme</li><li>Düzeltme</li><li>Silme</li><li>İşlemeyi kısıtlama</li></ul>
              <p>Başvuru: <a href="mailto:info@duyona.com" className="text-primary hover:underline">info@duyona.com</a></p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">10. Değişiklikler</h3>
              <p>Bu politika güncellenebilir.</p>
            </div>
            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 shrink-0">
              <button onClick={() => setShowPrivacy(false)} className="w-full py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary-dark transition-colors cursor-pointer">Tamam</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    {/* KVKK Aydınlatma Metni Modal */}
    <AnimatePresence>
      {showKvkk && (
        <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowKvkk(false)}>
          <motion.div initial={{opacity:0,scale:0.95,y:20}} animate={{opacity:1,scale:1,y:0}} exit={{opacity:0,scale:0.95,y:20}} transition={{type:'spring',damping:25,stiffness:300}} onClick={e => e.stopPropagation()} className="relative bg-white dark:bg-[#1a1a24] rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white font-heading">KVKK Aydınlatma Metni</h2>
              <button onClick={() => setShowKvkk(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer">
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            {/* Body */}
            <div className="overflow-y-auto px-6 py-5 text-sm text-gray-700 dark:text-gray-300 leading-relaxed space-y-4">
              <p className="text-xs text-gray-400">Son Güncelleme: 27.03.2026</p>
              <p>Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") kapsamında Duyona uygulaması tarafından işlenen kişisel verilere ilişkin kullanıcıları bilgilendirmek amacıyla hazırlanmıştır.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">1. Veri Sorumlusu</h3>
              <p>KVKK kapsamında veri sorumlusu: <strong>Duyona</strong><br/>İletişim: <a href="mailto:info@duyona.com" className="text-primary hover:underline">info@duyona.com</a></p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">2. İşlenen Kişisel Veriler</h3>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.1 Kimlik ve Hesap Verileri</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcı adı</li><li>Profil bilgileri</li><li>Profil fotoğrafı</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.2 İletişim Verileri</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Telefon numarası</li><li>SMS doğrulama verileri</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.3 Kullanım ve Teknik Veriler</h4>
              <ul className="list-disc pl-5 space-y-1"><li>IP adresi</li><li>Cihaz bilgisi</li><li>Uygulama kullanım verileri</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.4 İçerik Verileri</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Yazılı içerikler (düşünce, şiir, not)</li><li>Ses kayıtları</li><li>Görsel içerikler</li><li>Story içerikleri</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.5 İletişim ve Sohbet Verileri</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Sesli sohbet odası verileri</li><li>Anonim iletişim verileri</li><li>Görüntülü görüşme bağlantı bilgileri</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">2.6 Özel Nitelikli Kişisel Veriler</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Psikolog görüşmelerine ilişkin içerikler</li><li>Ruh sağlığına ilişkin paylaşımlar</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">3. Verilerin İşlenme Amaçları</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcı hesabı oluşturma ve doğrulama</li><li>Platform hizmetlerinin sağlanması</li><li>Anonim ve açık sohbet sistemlerinin yürütülmesi</li><li>Psikolog randevu ve görüşme sisteminin işletilmesi</li><li>Güvenlik ve kötüye kullanımın önlenmesi</li><li>Yasal yükümlülüklerin yerine getirilmesi</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">4. Hukuki Sebepler</h3>
              <p>Kişisel veriler aşağıdaki hukuki sebepler kapsamında işlenmektedir:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Açık rıza</li><li>Sözleşmenin ifası</li><li>Hukuki yükümlülükler</li><li>Meşru menfaat</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">5. Veri Aktarımı</h3>
              <p>Kişisel veriler aşağıdaki taraflarla paylaşılabilir:</p>
              <ul className="list-disc pl-5 space-y-1"><li>SMS servis sağlayıcıları</li><li>Sunucu hizmet sağlayıcıları</li><li>Video görüşme altyapıları</li></ul>
              <p>Yasal durumlarda resmi kurumlarla paylaşılabilir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">6. Yurt Dışına Aktarım</h3>
              <p>Veriler yurt dışı sunucularda işlenebilir. Kullanıcı bunu kabul eder.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">7. Veri Saklama Süresi</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Hesap verileri: Hesap aktif olduğu sürece</li><li>Log verileri: 6–24 ay</li><li>Yasal veriler: Mevzuata uygun süre</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">8. Kullanıcı Hakları</h3>
              <p>KVKK madde 11 kapsamında kullanıcı:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Verilerine erişme</li><li>Düzeltme</li><li>Silme</li><li>İşlemeye itiraz etme</li></ul>
              <p>Başvuru: <a href="mailto:info@duyona.com" className="text-primary hover:underline">info@duyona.com</a></p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">9. Güvenlik</h3>
              <ul className="list-disc pl-5 space-y-1"><li>SSL/TLS şifreleme</li><li>Yetki kontrol sistemleri</li><li>Veri minimizasyonu uygulanmaktadır</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">10. Değişiklikler</h3>
              <p>Bu metin güncellenebilir.</p>
            </div>
            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 shrink-0">
              <button onClick={() => setShowKvkk(false)} className="w-full py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary-dark transition-colors cursor-pointer">Tamam</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    {/* Kullanım Şartları Modal */}
    <AnimatePresence>
      {showTerms && (
        <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowTerms(false)}>
          <motion.div initial={{opacity:0,scale:0.95,y:20}} animate={{opacity:1,scale:1,y:0}} exit={{opacity:0,scale:0.95,y:20}} transition={{type:'spring',damping:25,stiffness:300}} onClick={e => e.stopPropagation()} className="relative bg-white dark:bg-[#1a1a24] rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white font-heading">Kullanım Şartları</h2>
              <button onClick={() => setShowTerms(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer">
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            {/* Body */}
            <div className="overflow-y-auto px-6 py-5 text-sm text-gray-700 dark:text-gray-300 leading-relaxed space-y-4">
              <p className="text-xs text-gray-400">Son Güncelleme: 20.03.2026</p>
              <p>İşbu Kullanım Şartları ("Sözleşme"), Duyona mobil uygulaması, web sitesi, bağlı hizmetleri, içerikleri ve tüm dijital servislerinin ("Platform") kullanımına ilişkin koşulları düzenler. Platformu kullanan her kullanıcı ("Kullanıcı"), bu Sözleşme'yi okuduğunu, anladığını ve kabul ettiğini beyan eder.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">1. Tanımlar</h3>
              <ul className="list-disc pl-5 space-y-1"><li><strong>Platform:</strong> Duyona mobil uygulaması ve tüm dijital hizmetleri</li><li><strong>Kullanıcı:</strong> Platforma kayıt olan veya kullanan kişi</li><li><strong>İçerik:</strong> Metin, ses, görsel, video, story, mesaj vb. tüm paylaşımlar</li><li><strong>Uzman/Psikolog:</strong> Platform üzerinden hizmet veren profesyoneller</li><li><strong>Hizmet:</strong> Platform tarafından sunulan tüm özellikler</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">2. Hizmetin Kapsamı</h3>
              <p>Duyona aşağıdaki hizmetleri sunar:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Gönderi paylaşımı (yazı, şiir, düşünce, kitap notu)</li><li>Sesli içerik paylaşımı</li><li>Görsel ve story paylaşımı</li><li>Sesli sohbet odaları (anonim veya public)</li><li>Anonim iletişim özellikleri</li><li>Sesli ve görüntülü görüşme</li><li>Psikolog randevu ve görüşme sistemi</li><li>Profil yönetimi</li></ul>
              <p>Platform, bu hizmetleri değiştirme, geliştirme, durdurma veya kaldırma hakkını saklı tutar.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">3. Üyelik ve Hesap</h3>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">3.1 Kayıt</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcı, doğru ve güncel bilgi vermek zorundadır</li><li>Telefon doğrulama zorunludur</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">3.2 Hesap Güvenliği</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcı hesap bilgilerini korumakla yükümlüdür</li><li>Hesap üzerinden yapılan işlemler kullanıcıya aittir</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">3.3 Tek Hesap Kuralı</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Aynı kullanıcı birden fazla sahte hesap açamaz</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">4. Yaş Sınırı</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Platformu kullanmak için minimum yaş: <strong>18</strong></li><li>Kullanıcı, bu şartı sağladığını beyan eder</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">5. Kullanıcı Yükümlülükleri</h3>
              <p>Kullanıcı:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Hukuka uygun davranmak zorundadır</li><li>Başkalarının haklarını ihlal edemez</li><li>Platformu kötüye kullanamaz</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">6. Yasaklı Davranışlar</h3>
              <p>Aşağıdaki davranışlar kesinlikle yasaktır:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Taciz, tehdit, zorbalık</li><li>Cinsel içerik ve uygunsuz davranışlar</li><li>Nefret söylemi</li><li>Dolandırıcılık</li><li>Spam</li><li>Sahte kimlik kullanımı</li><li>İzinsiz kayıt alma (ses/görüntü)</li><li>Başkasının verilerini paylaşma</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">7. İçerik Paylaşımı</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcı içeriklerinden kendisi sorumludur</li><li>İçerikler hukuka uygun olmalıdır</li><li>Platform içerikleri kaldırma hakkına sahiptir</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">8. Anonim İletişim</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcı anonim iletişim risklerini kabul eder</li><li>Platform eşleşme kalitesini garanti etmez</li><li>Kullanıcı davranışlarından kullanıcı sorumludur</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">9. Sesli ve Görüntülü Görüşme</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Görüşmeler kullanıcı onayı ile gerçekleşir</li><li>Platform iletişim içeriğinden sorumlu değildir</li><li>Teknik sorunlar yaşanabilir</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">10. Psikolog Hizmetleri</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Platform yalnızca aracıdır</li><li>Sağlık hizmeti sağlayıcısı değildir</li><li>Uzmanların görüşlerinden platform sorumlu değildir</li></ul>
              <p className="text-xs font-semibold text-red-500 dark:text-red-400">ÖNEMLİ: Bu hizmet tıbbi acil durum hizmeti değildir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">11. Ödeme ve Randevu</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Ödemeler üçüncü taraf sistemlerle yapılabilir</li><li>İptal/iade kuralları ayrıca belirlenir</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">12. Fikri Mülkiyet</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcı içerik sahibi olmaya devam eder</li><li>Platform kullanım lisansı alır</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">13. Hesap Askıya Alma / Kapatma</h3>
              <p>Platform aşağıdaki durumlarda hesabı kapatabilir:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Kural ihlali</li><li>Şikayet</li><li>Güvenlik riski</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">14. Platformun Sorumluluk Sınırı</h3>
              <p>Duyona; kullanıcı davranışlarından, içeriklerden, görüşmelerden ve teknik hatalardan sorumlu değildir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">15. Teknik Sorunlar</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Kesinti olabilir</li><li>Veri kaybı yaşanabilir</li><li>Performans değişebilir</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">16. Üçüncü Taraf Servisler</h3>
              <ul className="list-disc pl-5 space-y-1"><li>SMS servisleri</li><li>Video altyapıları</li><li>Sunucu servisleri</li></ul>
              <p>Bu servislerden kaynaklı sorunlardan platform sorumlu değildir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">17. KVKK ve Gizlilik</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcı verileri gizlilik politikasına göre işlenir</li><li>Kullanıcı KVKK haklarını kullanabilir</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">18. Sözleşme Değişiklikleri</h3>
              <p>Platform sözleşmeyi değiştirebilir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">19. Uygulanacak Hukuk</h3>
              <p>Bu sözleşme Türkiye Cumhuriyeti hukukuna tabidir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">20. Yürürlük</h3>
              <p>Platformu kullanan herkes bu sözleşmeyi kabul etmiş sayılır.</p>
            </div>
            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 shrink-0">
              <button onClick={() => setShowTerms(false)} className="w-full py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary-dark transition-colors cursor-pointer">Tamam</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    {/* Çerez Politikası Modal */}
    <AnimatePresence>
      {showCookie && (
        <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowCookie(false)}>
          <motion.div initial={{opacity:0,scale:0.95,y:20}} animate={{opacity:1,scale:1,y:0}} exit={{opacity:0,scale:0.95,y:20}} transition={{type:'spring',damping:25,stiffness:300}} onClick={e => e.stopPropagation()} className="relative bg-white dark:bg-[#1a1a24] rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white font-heading">Çerez Politikası</h2>
              <button onClick={() => setShowCookie(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer">
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            {/* Body */}
            <div className="overflow-y-auto px-6 py-5 text-sm text-gray-700 dark:text-gray-300 leading-relaxed space-y-4">
              <p className="text-xs text-gray-400">Son Güncelleme: 27.03.2026</p>
              <p>Bu Çerez Politikası ("Politika"), Duyona mobil uygulaması, web sitesi ve bağlı dijital hizmetlerde ("Platform") kullanılan çerezler, benzer teknolojiler ve bu teknolojiler aracılığıyla toplanan veriler hakkında kullanıcıları bilgilendirmek amacıyla hazırlanmıştır.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">1. Genel Açıklama</h3>
              <p>Duyona, kullanıcı deneyimini geliştirmek, hizmetlerin güvenliğini sağlamak, performansı artırmak ve belirli analizler yapmak amacıyla çerezler ve benzeri teknolojiler kullanabilir. Çerezler, kullanıcıların cihazlarına (bilgisayar, telefon, tablet vb.) kaydedilen küçük veri dosyalarıdır. Mobil uygulamalarda ise çerezlere benzer işlev gören SDK, local storage, device identifier, token sistemleri kullanılabilir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">2. Çerez Nedir?</h3>
              <p>Çerezler:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcının cihazına kaydedilen küçük veri parçalarıdır</li><li>Kullanıcıyı tanımaya yardımcı olur</li><li>Oturum yönetimi sağlar</li><li>Tercihleri hatırlar</li></ul>
              <p>Mobil uygulamalarda çerez yerine:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Firebase Instance ID</li><li>Device Token</li><li>Session Token</li><li>Local Storage verileri</li></ul>
              <p>kullanılabilir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">3. Hangi Veriler Toplanır?</h3>
              <p>Çerezler ve benzeri teknolojiler aracılığıyla aşağıdaki veriler işlenebilir:</p>
              <ul className="list-disc pl-5 space-y-1"><li>IP adresi</li><li>Cihaz türü</li><li>İşletim sistemi</li><li>Uygulama versiyonu</li><li>Kullanım davranışları</li><li>Oturum bilgileri</li><li>Tıklama ve etkileşim verileri</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">4. Çerez Kullanım Amaçları</h3>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">4.1 Zorunlu Amaçlar</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Oturum yönetimi</li><li>Giriş işlemleri</li><li>Güvenlik</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">4.2 Performans ve Analitik</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Uygulama kullanımını analiz etme</li><li>Hata takibi</li><li>Performans iyileştirme</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">4.3 Kullanıcı Deneyimi</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Tercihlerin hatırlanması</li><li>Kişiselleştirme</li></ul>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">4.4 Güvenlik</h4>
              <ul className="list-disc pl-5 space-y-1"><li>Sahte hesap tespiti</li><li>Şüpheli aktivitelerin izlenmesi</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">5. Çerez Türleri</h3>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">5.1 Zorunlu Çerezler</h4>
              <p>Platformun çalışması için gereklidir. Devre dışı bırakılamaz.</p>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">5.2 Analitik Çerezler</h4>
              <p>Kullanım verilerini analiz eder.</p>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">5.3 Fonksiyonel Çerezler</h4>
              <p>Kullanıcı tercihlerini saklar.</p>
              <h4 className="font-semibold text-gray-800 dark:text-gray-200">5.4 Pazarlama Çerezleri (varsa)</h4>
              <p>Reklam ve kampanya optimizasyonu için kullanılır.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">6. Üçüncü Taraf Çerezler</h3>
              <p>Platform aşağıdaki üçüncü taraf servisleri kullanabilir:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Firebase Analytics</li><li>Google Analytics</li><li>Mixpanel</li><li>Crashlytics</li><li>Push Notification servisleri</li></ul>
              <p>Bu servisler kendi çerezlerini kullanabilir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">7. Mobil Uygulamalarda Durum</h3>
              <p>Mobil uygulamalarda klasik çerezler yerine SDK'lar, cihaz ID'leri ve token sistemleri kullanılır. Kullanıcı, uygulamayı kullanarak bu teknolojileri kabul etmiş sayılır.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">8. Çerezlerin Saklanma Süresi</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Oturum çerezleri: oturum süresince</li><li>Kalıcı çerezler: belirli süre boyunca</li><li>Analitik veriler: 6–24 ay</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">9. Kullanıcı Kontrolü</h3>
              <p>Kullanıcılar:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Tarayıcı ayarlarından çerezleri silebilir</li><li>Çerezleri engelleyebilir</li><li>Uygulama izinlerini yönetebilir</li></ul>
              <p>Ancak bu durumda bazı özellikler çalışmayabilir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">10. KVKK Kapsamında Değerlendirme</h3>
              <p>Çerezler aracılığıyla işlenen veriler, KVKK kapsamında kişisel veri olarak değerlendirilebilir. Bu veriler açık rıza ve meşru menfaat kapsamında işlenebilir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">11. Güvenlik</h3>
              <ul className="list-disc pl-5 space-y-1"><li>Veri güvenliğini sağlamak için teknik önlemler alır</li><li>Yetkisiz erişimi engeller</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">12. Değişiklikler</h3>
              <p>Bu politika güncellenebilir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">13. İletişim</h3>
              <p>E-posta: <a href="mailto:info@duyona.com" className="text-primary hover:underline">info@duyona.com</a><br/>Şirket: Duyona</p>
            </div>
            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 shrink-0">
              <button onClick={() => setShowCookie(false)} className="w-full py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary-dark transition-colors cursor-pointer">Tamam</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    {/* Sorumluluk Reddi Beyanı Modal */}
    <AnimatePresence>
      {showDisclaimer && (
        <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowDisclaimer(false)}>
          <motion.div initial={{opacity:0,scale:0.95,y:20}} animate={{opacity:1,scale:1,y:0}} exit={{opacity:0,scale:0.95,y:20}} transition={{type:'spring',damping:25,stiffness:300}} onClick={e => e.stopPropagation()} className="relative bg-white dark:bg-[#1a1a24] rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white font-heading">Sorumluluk Reddi Beyanı</h2>
              <button onClick={() => setShowDisclaimer(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer">
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            {/* Body */}
            <div className="overflow-y-auto px-6 py-5 text-sm text-gray-700 dark:text-gray-300 leading-relaxed space-y-4">
              <p className="text-xs text-gray-400">Son Güncelleme: 20.03.2026</p>
              <p>İşbu Sorumluluk Reddi Beyanı ("Beyan"), Duyona mobil uygulaması, internet sitesi, bağlı hizmetleri, içerikleri, iletişim araçları, sesli/görüntülü görüşme altyapıları, randevu modülleri ve ilgili tüm dijital hizmetlerin ("Platform") kullanımına ilişkin esasları düzenler. Platformu kullanan her kullanıcı, işbu Beyan'ı okuduğunu, anladığını ve kabul ettiğini beyan eder.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">1. Genel Bilgilendirme</h3>
              <p>Duyona; kullanıcıların içerik paylaşabildiği, sesli sohbet odalarına katılabildiği, anonim veya açık iletişim kurabildiği, belirli koşullarda görüntülü görüşme gerçekleştirebildiği ve psikologlarla çevrim içi randevu oluşturabildiği dijital bir platformdur.</p>
              <p>Platform üzerinde yer alan hiçbir içerik, açıklama, kullanıcı paylaşımı, yorum, ses kaydı, görsel, story, mesaj, eşleşme sonucu oluşan iletişim, psikolog profili, değerlendirme, öneri, yönlendirme veya sistem çıktısı; aksi açıkça belirtilmedikçe resmî, tıbbî, psikiyatrik, psikolojik, hukuki, finansal veya profesyonel danışmanlık niteliğinde değildir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">2. Platformun Aracılık Niteliği</h3>
              <p>Duyona, kullanıcılar arasında gerçekleşen etkileşimlerin doğrudan tarafı değildir. Platform; kullanıcıların birbirleriyle iletişim kurmasına, içerik paylaşmasına, belirli odalara katılmasına, eşleşmesine veya uzman profilleriyle bağlantı kurmasına teknik altyapı sağlayan bir aracı hizmettir.</p>
              <p>Bu kapsamda Duyona:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Kullanıcılar arasında kurulan iletişimin tarafı değildir</li><li>Kullanıcıların beyanlarının doğruluğunu garanti etmez</li><li>Kullanıcıların gerçek kimliklerini, niyetlerini, psikolojik durumlarını veya davranış biçimlerini garanti etmez</li><li>Eşleşme, sohbet, sesli oda, anonim görüşme veya görüntülü görüşme sonucunda doğabilecek sonuçlardan doğrudan sorumlu değildir</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">3. Kullanıcı Tarafından Oluşturulan İçerikler</h3>
              <p>Platform üzerinde yayımlanan her türlü kullanıcı içeriği (düşünce yazıları, şiirler, kitap notları, ses kayıtları, görseller, story içerikleri, profil açıklamaları, oda içi konuşmalar, anonim veya açık iletişim sırasında verilen beyanlar) paylaşımı yapan kullanıcının kendi iradesiyle oluşturduğu içeriktir.</p>
              <p>Bu içeriklerin hukuka uygunluğu, doğruluğu, güncelliği ve etik niteliği hususunda birincil sorumluluk içeriği paylaşan kullanıcıya aittir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">4. Anonim İletişim</h3>
              <p>Anonim iletişim ve eşleşme özellikleri, kullanıcı mahremiyetini ve ifade alanını genişletmek amacıyla sunulan opsiyonel hizmetlerdir. Kullanıcı, anonim veya kısmen anonim iletişimin aşağıdaki riskleri içerebileceğini kabul eder:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Karşı tarafın gerçek kimliğinin doğrulanamaması</li><li>Yanıltıcı, manipülatif veya uygunsuz davranışlarla karşılaşılması</li><li>Sözlü taciz, rahatsız edici iletişim veya psikolojik baskı oluşması</li><li>Duygusal etkilenme, yanlış güven ilişkisi veya bağımlılık benzeri bağlar oluşması</li></ul>
              <p>Duyona, eşleşme sonucu oluşan iletişimin niteliğini, uyumunu, güvenliğini veya sonucunu garanti etmez.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">5. Sesli ve Görüntülü Görüşmeler</h3>
              <p>Kullanıcı kabul eder ki:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Sesli veya görüntülü görüşme sırasında verilen sözlü beyanlardan, vaatlerden veya yönlendirmelerden Duyona sorumlu değildir</li><li>Bağlantı sorunları, ses-görüntü kesintileri, senkronizasyon hataları yaşanabilir</li><li>Kullanıcıların kendi cihaz, ağ ve bağlantı güvenliğinden bizzat kendileri sorumludur</li></ul>
              <p>Duyona, izinsiz kayıt alma, ekran görüntüsü alma veya mahremiyet ihlali oluşturan davranışları yasaklayabilir; ancak bunların her durumda önlenebileceğini garanti etmez.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">6. Psikolog Randevu ve Görüşme Hizmetleri</h3>
              <p>Duyona'nın rolü, ilgili profesyoneller ile kullanıcı arasında dijital aracılık, takvimleme, teknik bağlantı ve iletişim altyapısı sağlamakla sınırlıdır. Bu kapsamda Duyona:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Doğrudan sağlık hizmeti sunan kurum niteliğinde değildir</li><li>Hekim, hastane, acil müdahale merkezi veya kriz hattı değildir</li><li>Psikolog tarafından verilen değerlendirme ve önerilerin doğrudan sahibi değildir</li><li>Uzmanların mesleki uygulamalarından birincil derecede sorumlu değildir</li></ul>
              <p className="text-xs font-semibold text-red-500 dark:text-red-400">ÖNEMLİ: Platform üzerinden alınan psikolojik destek, tıbbi acil durum hizmeti değildir ve kriz müdahalesi yerine geçmez. Acil durumlarda 112 Acil'e başvurunuz.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">7. Tıbbi ve Ruh Sağlığı Sınırlandırması</h3>
              <p>Platformda yer alan içerikler; kişiye özel teşhis, reçete, tedavi planı, ilaç önerisi veya kesin klinik değerlendirme yerine geçmez. Kullanıcı, kendi sağlık durumu ve ruh sağlığını etkileyen ciddi konularda yalnızca platforma dayanarak karar vermemelidir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">8. Kullanıcılar Arası Uyuşmazlıklar</h3>
              <p>Kullanıcılar arasında doğabilecek her türlü ihtilaf, hakaret, taciz, tehdit, manipülasyon, dolandırıcılık veya benzeri uyuşmazlıklarda Duyona doğrudan taraf değildir. Duyona; şikâyet, engelleme, raporlama ve moderasyon araçları sunabilir ancak bu araçların sunulması hukuken sorumlu olacağı anlamına gelmez.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">9. Üçüncü Taraf Hizmetler</h3>
              <p>Platformun bazı özellikleri üçüncü taraf servis sağlayıcılar aracılığıyla çalışabilir:</p>
              <ul className="list-disc pl-5 space-y-1"><li>SMS doğrulama servisleri</li><li>Görüntülü/sesli iletişim altyapıları</li><li>Bildirim servisleri</li><li>Bulut barındırma sistemleri</li><li>Analitik ve hata takip servisleri</li><li>Ödeme altyapıları</li></ul>
              <p>Bu hizmetlerde yaşanabilecek kesinti, veri gecikmesi veya güvenlik açığı gibi durumlarda Duyona, kendi doğrudan kontrolü dışında gelişen arızalardan sınırsız biçimde sorumlu tutulamaz.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">10. Teknik Kesinti ve Veri Kaybı Riski</h3>
              <p>Duyona, platformun sürekli, kesintisiz, hatasız çalışacağını garanti etmez. Sunucu bakım çalışmaları, internet erişim sorunları, cihaz kaynaklı hatalar, veri kaybı veya bozulması yaşanabilir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">11. İçeriklerin Doğruluğu</h3>
              <p>Platform üzerinde sunulan açıklamalar, öneriler ve yönlendirmeler her zaman eksiksiz, hatasız veya güncel olmayabilir. Kullanıcılar, kişisel hayat, sağlık, güvenlik ve hukuki süreçler bakımından yalnızca platformdaki içeriklere dayanarak işlem yapmamalıdır.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">12. Fikri Mülkiyet</h3>
              <p>Kullanıcılar, platforma yükledikleri her türlü içerik için gerekli haklara sahip olduklarını kabul ederler. İzinsiz içerik paylaşımından doğan sorumluluk, ihlali gerçekleştiren kullanıcıya aittir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">13. Kötüye Kullanım ve Cezai Riskler</h3>
              <p>Kullanıcı, platformu aşağıdaki amaçlarla kullanmayacağını kabul eder:</p>
              <ul className="list-disc pl-5 space-y-1"><li>Hakaret, tehdit, şantaj veya taciz</li><li>Cinsel istismar, çocukların korunmasına aykırı davranışlar</li><li>Müstehcenlik veya hukuka aykırı içerik yayma</li><li>Kişisel verileri izinsiz ifşa etme</li><li>Sahte hesap oluşturma, dolandırıcılık veya manipülasyon</li><li>Nefret söylemi veya şiddet çağrısı</li><li>İzinsiz kayıt alma veya mahremiyet ihlali</li></ul>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">14. Reşit Olmayanların Kullanımı</h3>
              <p>Platformun belirli özellikleri yaş sınırına tabi olabilir. Kullanıcı, platformu yürürlükteki yaş ve ehliyet şartlarına uygun şekilde kullandığını beyan eder. Yanlış yaş beyanının sonuçlarından Duyona doğrudan sorumlu değildir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">15. Ödeme, Randevu ve İptal Süreçleri</h3>
              <p>Psikolog randevuları veya ücretli hizmetler bakımından ödeme, iptal, iade, erteleme gibi süreçlere ayrıca özel kurallar uygulanabilir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">16. Garantilerin Reddi</h3>
              <p>Platform, "olduğu gibi" ve "mevcut olduğu ölçüde" sunulmaktadır. Duyona, kullanıcıların platformu kullanarak belirli bir psikolojik iyilik haline ulaşacağını, doğru kişiyle eşleşeceğini veya kesin fayda sağlayacağını garanti etmez.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">17. Sorumluluğun Sınırlandırılması</h3>
              <p>Yürürlükteki mevzuatın izin verdiği azami ölçüde Duyona; doğrudan, dolaylı, arızi, özel, cezai veya sonuç olarak ortaya çıkan zararlardan (kâr kaybı, veri kaybı, itibar kaybı, duygusal zarar, fırsat kaybı vb.) sorumlu tutulamaz.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">18. Acil Durum Uyarısı</h3>
              <p className="text-xs font-semibold text-red-500 dark:text-red-400">Duyona, acil yardım, kriz müdahalesi, intiharı önleme hattı, ambulans hizmeti veya acil psikiyatrik müdahale sistemi değildir. Acil durumlarda derhal 112 Acil'e ve en yakın sağlık kuruluşuna başvurunuz.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">19. Kullanıcının Kendi Yükümlülüğü</h3>
              <p>Kullanıcı, Platform'u kullanırken kişisel güvenliğini gözetmek, özel bilgilerini korumak, gerektiğinde iletişimi sonlandırmak, engelleme ve şikâyet mekanizmalarını kullanmak, kendi cihaz güvenliğini sağlamak ve hukuki/etik sınırları gözetmek yükümlülüğündedir.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">20. Değişiklik Hakkı</h3>
              <p>Duyona, işbu Beyan'ı güncelleme hakkını saklı tutar. Güncel metin platform üzerinde yayımlandığı tarihten itibaren geçerli olur.</p>

              <h3 className="text-base font-bold text-gray-900 dark:text-white mt-4">21. İletişim</h3>
              <p><strong>Şirket/Marka:</strong> Duyona</p>
              <p><strong>E-posta:</strong> <a href="mailto:info@duyona.com" className="text-primary hover:underline">info@duyona.com</a></p>
              <p><strong>Adres:</strong><br/>Mescit Mah. Fasıl Sk. TOKİ Konutları<br/>Sitesi B1 Blok No: 11 İç Kapı No: 6<br/>Tuzla / İstanbul</p>
              <p><strong>Destek:</strong> duyona.com</p>

              <p className="text-xs text-gray-400 mt-4 border-t border-gray-200 dark:border-gray-700 pt-4">Platformu kullanmaya devam eden her kullanıcı, işbu Sorumluluk Reddi Beyanı hükümlerini okuduğunu, anladığını ve kabul ettiğini beyan eder.</p>
            </div>
            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 shrink-0">
              <button onClick={() => setShowDisclaimer(false)} className="w-full py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary-dark transition-colors cursor-pointer">Tamam</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  )
}

/* ───── Auth Modal ───── */
const GENDERS = ['Erkek', 'Kadın', 'Diğer', 'Belirtmek İstemiyorum']
const MONTHS = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık']
const STEP_TITLES = ['Kişisel Bilgiler', 'Hakkında', 'Hesap Bilgileri', 'Güvenlik']

function getPasswordStrength(pw) {
  if (!pw) return { level: 0, label: '', color: '#e2e8f0' }
  let score = 0
  if (pw.length >= 6) score++
  if (pw.length >= 10) score++
  if (/[A-Z]/.test(pw)) score++
  if (/[0-9]/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++
  if (score <= 1) return { level: 1, label: 'Zayıf', color: '#ef4444' }
  if (score <= 2) return { level: 2, label: 'Orta', color: '#f59e0b' }
  if (score <= 3) return { level: 3, label: 'İyi', color: '#3b82f6' }
  return { level: 4, label: 'Güçlü', color: '#22c55e' }
}

function AuthModal({ isOpen, onClose, initialView = 'login', initialRole = 'user', onLoginSuccess, onShowTerms, onShowPrivacy }) {
  const [view, setView] = useState(initialView)
  const [step, setStep] = useState(0)

  // Login state
  const [identifier, setIdentifier] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPw, setShowLoginPw] = useState(false)
  const [loginLoading, setLoginLoading] = useState(false)

  // Register state
  const [name, setName] = useState('')
  const [role, setRole] = useState(initialRole)
  const [birthDay, setBirthDay] = useState('')
  const [birthMonth, setBirthMonth] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [gender, setGender] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [psychologistAgreementAccepted, setPsychologistAgreementAccepted] = useState(false)
  const [psychologistAgreementLoading, setPsychologistAgreementLoading] = useState(false)
  const [psychologistAgreementVisible, setPsychologistAgreementVisible] = useState(false)
  const [psychologistAgreementVersion, setPsychologistAgreementVersion] = useState('')
  const [psychologistAgreementContent, setPsychologistAgreementContent] = useState('')

  // Forgot password state
  const [forgotStep, setForgotStep] = useState(0) // 0: method select, 1: input, 2: code, 3: new password
  const [forgotMethod, setForgotMethod] = useState(null) // 'sms' | 'email'
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotPhone, setForgotPhone] = useState('')
  const [forgotCode, setForgotCode] = useState('')
  const [forgotNewPw, setForgotNewPw] = useState('')
  const [forgotConfirmPw, setForgotConfirmPw] = useState('')
  const [showForgotPw, setShowForgotPw] = useState(false)
  const [showForgotConfirmPw, setShowForgotConfirmPw] = useState(false)
  const [forgotTimer, setForgotTimer] = useState(0)
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotMasked, setForgotMasked] = useState('')
  const [taxNumber, setTaxNumber] = useState('')
  const [belgeName, setBelgeName] = useState(null)
  const [belgeFile, setBelgeFile] = useState(null)
  const [criminalRecordName, setCriminalRecordName] = useState(null)
  const [criminalRecordFile, setCriminalRecordFile] = useState(null)
  // idle | checking | available | taken | invalid | error
  const [usernameStatus, setUsernameStatus] = useState('idle')
  const [error, setError] = useState(null)
  const [registerLoading, setRegisterLoading] = useState(false)
  const [smsCode, setSmsCode] = useState('')
  const [smsSent, setSmsSent] = useState(false)
  const [smsVerified, setSmsVerified] = useState(false)
  const [smsTimer, setSmsTimer] = useState(0)
  const [smsLoading, setSmsLoading] = useState(false)
  const [showOnay, setShowOnay] = useState(false)
  const [showBasarili, setShowBasarili] = useState(false)
  const [showAuthTerms, setShowAuthTerms] = useState(false) // 'terms' | 'privacy' | false

  useEffect(() => {
    setView(initialView)
    setRole(initialRole)
    setStep(0)
    setError(null)
  }, [initialView, initialRole, isOpen])

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  const switchView = (v) => {
    setView(v)
    setStep(0)
    setForgotStep(0)
    setForgotMethod(null)
    setForgotPhone('')
    setForgotMasked('')
    setForgotLoading(false)
    setError(null)
    setSmsCode('')
    setSmsSent(false)
    setSmsVerified(false)
    setSmsTimer(0)
    setTaxNumber('')
    setBelgeName(null)
    setBelgeFile(null)
    setCriminalRecordName(null)
    setCriminalRecordFile(null)
    setRegisterLoading(false)
    setPsychologistAgreementAccepted(false)
    setPsychologistAgreementLoading(false)
    setPsychologistAgreementVisible(false)
    setPsychologistAgreementVersion('')
    setPsychologistAgreementContent('')
  }

  useEffect(() => {
    setPsychologistAgreementAccepted(false)
    setPsychologistAgreementVisible(false)
    setPsychologistAgreementVersion('')
    setPsychologistAgreementContent('')
  }, [role, name, email, phone, taxNumber])

  const openPsychologistAgreement = async () => {
    setPsychologistAgreementLoading(true)
    setError(null)
    try {
      const res = await apiFetch(`${API_BASE_URL}/agreements/psychologist/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          tax_number: taxNumber.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.message || 'Psikolog sözleşmesi yüklenemedi.')
        return false
      }
      setPsychologistAgreementVersion(data.version || '')
      setPsychologistAgreementContent(data.content || '')
      setPsychologistAgreementVisible(true)
      return true
    } catch {
      setError('Psikolog sözleşmesi yüklenemedi.')
      return false
    } finally {
      setPsychologistAgreementLoading(false)
    }
  }

  // Forgot password timer
  useEffect(() => {
    if (forgotTimer <= 0) return
    const t = setTimeout(() => setForgotTimer(forgotTimer - 1), 1000)
    return () => clearTimeout(t)
  }, [forgotTimer])

  // SMS timer
  useEffect(() => {
    if (smsTimer <= 0) return
    const t = setTimeout(() => setSmsTimer(smsTimer - 1), 1000)
    return () => clearTimeout(t)
  }, [smsTimer])

  // Kullanıcı adı müsaitlik kontrolü (debounced)
  useEffect(() => {
    const u = username.trim()
    if (u.length === 0) { setUsernameStatus('idle'); return }
    if (u.length < 3) { setUsernameStatus('invalid'); return }
    setUsernameStatus('checking')
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      try {
        const res = await apiFetch(`${API_BASE_URL}/check-username`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ username: u }),
          signal: ctrl.signal,
        })
        if (res.ok) setUsernameStatus('available')
        else if (res.status === 422) setUsernameStatus('taken')
        else setUsernameStatus('error')
      } catch (err) {
        if (err.name !== 'AbortError') setUsernameStatus('error')
      }
    }, 400)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [username])

  const handleForgotNext = async () => {
    if (forgotStep === 0) {
      // Yöntem seçimi — forgotMethod zaten set edilmiş, step 1'e geç
      if (!forgotMethod) { setError('Bir doğrulama yöntemi seçin.'); return }
      setError(null)
      setForgotStep(1)
    } else if (forgotStep === 1) {
      // Bilgi girişi — API'ye kod gönderme isteği
      if (forgotMethod === 'email') {
        if (!forgotEmail.trim()) { setError('E-posta adresinizi girin.'); return }
        if (!/\S+@\S+\.\S+/.test(forgotEmail)) { setError('Geçerli bir e-posta girin.'); return }
      } else {
        if (!forgotPhone.trim()) { setError('Telefon numaranızı girin.'); return }
      }
      setError(null)
      setForgotLoading(true)
      try {
        const body = forgotMethod === 'email'
          ? { method: 'email', email: forgotEmail.trim() }
          : { method: 'sms', phone: forgotPhone.trim() }
        const res = await apiFetch(`${API_BASE_URL}/forgot-password/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(body),
        })
        const data = await res.json()
        if (!res.ok) { setError(data.message || 'Kod gönderilemedi.'); setForgotLoading(false); return }
        setForgotMasked(data.email_masked || data.phone_masked || '')
        setForgotTimer(60)
        setForgotStep(2)
      } catch (e) {
        setError('Bağlantı hatası. Lütfen tekrar deneyin.')
      }
      setForgotLoading(false)
    } else if (forgotStep === 2) {
      // Kod doğrulama
      if (forgotCode.length !== 6) { setError('6 haneli doğrulama kodunu girin.'); return }
      setError(null)
      setForgotLoading(true)
      try {
        const body = forgotMethod === 'email'
          ? { method: 'email', email: forgotEmail.trim(), code: forgotCode }
          : { method: 'sms', phone: forgotPhone.trim(), code: forgotCode }
        const res = await apiFetch(`${API_BASE_URL}/forgot-password/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(body),
        })
        const data = await res.json()
        if (!res.ok) { setError(data.message || 'Kod hatalı.'); setForgotLoading(false); return }
        setForgotStep(3)
      } catch (e) {
        setError('Bağlantı hatası. Lütfen tekrar deneyin.')
      }
      setForgotLoading(false)
    } else if (forgotStep === 3) {
      // Yeni şifre
      if (forgotNewPw.length < 6) { setError('Şifre en az 6 karakter olmalı.'); return }
      if (forgotNewPw !== forgotConfirmPw) { setError('Şifreler eşleşmiyor.'); return }
      setError(null)
      setForgotLoading(true)
      try {
        const body = forgotMethod === 'email'
          ? { method: 'email', email: forgotEmail.trim(), password: forgotNewPw, password_confirmation: forgotConfirmPw }
          : { method: 'sms', phone: forgotPhone.trim(), password: forgotNewPw, password_confirmation: forgotConfirmPw }
        const res = await apiFetch(`${API_BASE_URL}/forgot-password/reset`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(body),
        })
        const data = await res.json()
        if (!res.ok) { setError(data.message || 'Şifre değiştirilemedi.'); setForgotLoading(false); return }
        setError(null)
        switchView('login')
      } catch (e) {
        setError('Bağlantı hatası. Lütfen tekrar deneyin.')
      }
      setForgotLoading(false)
    }
  }

  const handleResendCode = async () => {
    if (forgotTimer > 0) return
    setForgotLoading(true)
    setError(null)
    try {
      const body = forgotMethod === 'email'
        ? { method: 'email', email: forgotEmail.trim() }
        : { method: 'sms', phone: forgotPhone.trim() }
      const res = await apiFetch(`${API_BASE_URL}/forgot-password/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.message || 'Kod gönderilemedi.'); setForgotLoading(false); return }
      setForgotTimer(60)
    } catch (e) {
      setError('Bağlantı hatası.')
    }
    setForgotLoading(false)
  }

  // Login
  const handleLogin = async () => {
    if (!identifier.trim()) { setError('E-posta, telefon veya kullanıcı adını girin.'); return }
    if (!loginPassword) { setError('Şifre girin.'); return }
    setLoginLoading(true)
    setError(null)
    try {
      const res = await apiFetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password: loginPassword }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.message || 'Giriş başarısız.')
        setLoginLoading(false)
        return
      }
      // Token kaydet
      localStorage.setItem('@duyona_token', data.access_token || data.token)
      if (data.refresh_token) localStorage.setItem('@duyona_refresh_token', data.refresh_token)
      localStorage.setItem('@duyona_user', JSON.stringify(data.user))
      // Role mapping: backend 'psychologist' → 'psikolog', 'admin' → 'admin',
      // role='user' + is_room_manager_candidate=true → 'masayoneticisi' (onaylı masa yöneticisi)
      const roleMap = { admin: 'admin', psychologist: 'psikolog', room_manager: 'masayoneticisi' }
      let frontendRole = roleMap[data.user.role]
      if (!frontendRole && data.user.role === 'user' && data.user.is_room_manager_candidate) {
        frontendRole = 'masayoneticisi'
      }
      if (!frontendRole && data.user.role === 'user') {
        frontendRole = 'user'
      }
      if (!frontendRole) {
        setError('Bu hesap web paneline erişim yetkisine sahip değil.')
        localStorage.removeItem('@duyona_token')
        localStorage.removeItem('@duyona_refresh_token')
        localStorage.removeItem('@duyona_user')
        setLoginLoading(false)
        return
      }
      setLoginLoading(false)
      onLoginSuccess?.(frontendRole)
    } catch (err) {
      console.error('Login error:', err)
      setError('Sunucuya bağlanılamadı. Lütfen tekrar deneyin.')
      setLoginLoading(false)
    }
  }

  // Register validation
  const validateStep = () => {
    if (step === 0) {
      if (!name.trim()) { setError('Ad Soyad boş bırakılamaz.'); return false }
    } else if (step === 1) {
      if (!birthDay || !birthMonth || !birthYear) { setError('Doğum tarihi seçilmeli.'); return false }
      if (!gender) { setError('Cinsiyet seçilmeli.'); return false }
    } else if (step === 2) {
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Geçerli bir e-posta gir.'); return false }
      if (!phone.trim() || phone.trim().length < 10) { setError('Geçerli bir telefon numarası gir.'); return false }
      if (!username.trim() || username.trim().length < 3) { setError('Kullanıcı adı en az 3 karakter olmalı.'); return false }
      if (usernameStatus === 'taken') { setError('Bu kullanıcı adı zaten alınmış. Farklı bir kullanıcı adı dene.'); return false }
      if (usernameStatus === 'checking') { setError('Kullanıcı adı kontrol ediliyor, lütfen bekle.'); return false }
    } else {
      if (password.length < 6) { setError('Şifre en az 6 karakter olmalı.'); return false }
      if (password !== confirm) { setError('Şifreler eşleşmiyor.'); return false }
      if (!smsVerified) { setError('Lütfen telefon numaranızı doğrulayın.'); return false }
      if (role !== 'user' && !belgeName) { setError('Lütfen gerekli belgenizi yükleyin.'); return false }
      if (role === 'psikolog' && !criminalRecordName) { setError('Sabıka kaydı yüklemelisin.'); return false }
      if (!termsAccepted) { setError('Kullanım koşullarını kabul etmelisin.'); return false }
    }
    return true
  }

  // SMS gönder
  const handleSendSms = async () => {
    if (!phone.trim() || phone.trim().length < 10) { setError('Geçerli bir telefon numarası gir.'); return }
    setSmsLoading(true)
    setError(null)
    try {
      const res = await apiFetch(`${API_BASE_URL}/send-sms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ phone: phone.trim() }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.message || 'SMS gönderilemedi.'); setSmsLoading(false); return }
      setSmsSent(true)
      setSmsTimer(60)
      setSmsLoading(false)
    } catch {
      setError('Sunucuya bağlanılamadı.')
      setSmsLoading(false)
    }
  }

  // SMS doğrula
  const handleVerifySms = async () => {
    if (smsCode.length !== 6) { setError('6 haneli doğrulama kodunu gir.'); return }
    setSmsLoading(true)
    setError(null)
    try {
      const res = await apiFetch(`${API_BASE_URL}/check-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ phone: phone.trim(), code: smsCode }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.message || 'Kod hatalı.'); setSmsLoading(false); return }
      setSmsVerified(true)
      setSmsLoading(false)
    } catch {
      setError('Sunucuya bağlanılamadı.')
      setSmsLoading(false)
    }
  }

  const handleNext = async (skipAgreementCheck = false) => {
    if (!validateStep()) return
    if (step < 2) { setStep(step + 1); setError(null); return }

    // Step 2 → backend ön kontrol (email/username/phone unique mi)
    if (step === 2) {
      setRegisterLoading(true)
      setError(null)
      try {
        const res = await apiFetch(`${API_BASE_URL}/check-register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            username: username.trim(),
            email: email.trim(),
            phone: phone.trim(),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          // Validation error — ilk mesajı göster
          if (data.errors) {
            const firstErr = Object.values(data.errors)[0]
            setError(Array.isArray(firstErr) ? firstErr[0] : firstErr)
          } else {
            setError(data.message || 'Bilgiler kontrol edilemedi.')
          }
          setRegisterLoading(false)
          return
        }
        setRegisterLoading(false)
        setStep(3)
      } catch {
        setError('Sunucuya bağlanılamadı.')
        setRegisterLoading(false)
      }
      return
    }

    // Step 3 → kayıt ol
    if (step === 3) {
      if (!smsVerified) { setError('Lütfen telefon numaranızı doğrulayın.'); return }
      if (role === 'psikolog' && !psychologistAgreementAccepted && !skipAgreementCheck) {
        await openPsychologistAgreement()
        return
      }
      setRegisterLoading(true)
      setError(null)
      try {
        const roleMap = { user: 'user', psikolog: 'psychologist', yonetici: 'room_manager' }
        const monthIndex = MONTHS.indexOf(birthMonth)
        const birthDate = birthYear && monthIndex >= 0 && birthDay
          ? `${birthYear}-${String(monthIndex + 1).padStart(2, '0')}-${birthDay.padStart(2, '0')}`
          : null
        const form = new FormData()
        form.append('name', name.trim())
        form.append('username', username.trim())
        form.append('email', email.trim())
        form.append('password', password)
        form.append('phone', phone.trim())
        if (gender) form.append('gender', gender)
        if (birthDate) form.append('birth_date', birthDate)
        form.append('role', roleMap[role] || 'user')
        if (role === 'psikolog') form.append('tax_number', taxNumber.trim())
        if (role === 'psikolog') form.append('psychologist_agreement_accepted', '1')
        if (role === 'psikolog') form.append('psychologist_agreement_version', psychologistAgreementVersion || '2026-07-04')
        if (belgeFile && role !== 'user') form.append('document', belgeFile)
        if (criminalRecordFile && role === 'psikolog') form.append('criminal_record', criminalRecordFile)
        const res = await apiFetch(`${API_BASE_URL}/register`, {
          method: 'POST',
          headers: { 'Accept': 'application/json' },
          body: form,
        })
        const data = await res.json()
        if (!res.ok) {
          if (data.errors) {
            const firstErr = Object.values(data.errors)[0]
            setError(Array.isArray(firstErr) ? firstErr[0] : firstErr)
          } else {
            setError(data.message || 'Kayıt başarısız.')
          }
          setRegisterLoading(false)
          return
        }
        // Token kaydet
        localStorage.setItem('@duyona_token', data.access_token || data.token)
        if (data.refresh_token) localStorage.setItem('@duyona_refresh_token', data.refresh_token)
        localStorage.setItem('@duyona_user', JSON.stringify(data.user))
        setRegisterLoading(false)
        if (role !== 'user') {
          setShowOnay(true)
        } else {
          setShowBasarili(true)
        }
      } catch {
        setError('Sunucuya bağlanılamadı.')
        setRegisterLoading(false)
      }
    }
  }

  const strength = getPasswordStrength(password)
  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 100 }, (_, i) => String(currentYear - 5 - i))
  const days = Array.from({ length: 31 }, (_, i) => String(i + 1))

  const roles = [
    {
      key: 'user',
      label: 'Kullanıcı',
      desc: 'Kendin için',
      gradient: 'from-primary to-primary-dark',
      svg: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" /></svg>,
    },
    {
      key: 'psikolog',
      label: 'Psikolog',
      desc: 'Seans vermeye başla',
      gradient: 'from-violet-500 to-purple-600',
      svg: <img src="/icon-chat.png" alt="Psikolog" className="w-5 h-5 object-contain" />,
    },
    {
      key: 'yonetici',
      label: 'M.Yöneticisi',
      desc: 'Grup yönet',
      gradient: 'from-amber-500 to-orange-500',
      svg: <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" /></svg>,
    },
  ]

  return (
    <>
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(showOnay || showBasarili) ? undefined : onClose}
            className="absolute inset-0 bg-black/40 backdrop-blur-xl"
          />

          {/* Onay Modal */}
          <AnimatePresence>
            {showOnay && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="absolute z-10 bg-white rounded-3xl max-w-sm w-full shadow-2xl overflow-hidden border border-gray-100"
              >
                {/* Üst şerit */}
                <div className="h-1 bg-gradient-to-r from-primary/40 via-primary to-primary/40" />

                <div className="p-7">
                  {/* İkon */}
                  <div className="relative w-14 h-14 mx-auto mb-5">
                    <div className="absolute inset-0 rounded-full bg-primary/10" />
                    <div className="absolute inset-1.5 rounded-full bg-primary/5 flex items-center justify-center">
                      <svg className="w-6 h-6 text-primary" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2m6-2a10 10 0 11-20 0 10 10 0 0120 0z" />
                      </svg>
                    </div>
                  </div>

                  <h3 className="text-lg font-bold text-gray-900 text-center mb-1.5">Başvurunuz alındı</h3>
                  <p className="text-sm text-gray-500 text-center leading-relaxed mb-5">
                    {role === 'psikolog'
                      ? 'Diploma ve lisans belgeniz incelemeye alındı.'
                      : 'Psikoloji bölümü öğrenci belgeniz incelemeye alındı.'}
                  </p>

                  {/* Bilgi satırları */}
                  <div className="space-y-3 mb-6">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" /></svg>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-gray-900">E-posta ile bildirilecek</p>
                        <p className="text-[11px] text-gray-400 mt-0.5 break-all">info@duyona.com üzerinden sonuç gönderilecek</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" /></svg>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-gray-900">Şimdilik kullanıcı olarak devam</p>
                        <p className="text-[11px] text-gray-400 mt-0.5">Onay beklerken hesabınıza giriş yapabilirsiniz</p>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => { setShowOnay(false); onClose() }}
                    className="w-full bg-gray-900 text-white py-3 rounded-xl text-sm font-semibold hover:bg-black transition-colors cursor-pointer"
                  >
                    Tamam
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Kayıt Başarılı Modal */}
          <AnimatePresence>
            {showBasarili && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="absolute z-10 bg-white rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl"
              >
                {/* Tik animasyonu */}
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', damping: 12, stiffness: 200, delay: 0.1 }}
                  className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-5"
                >
                  <motion.svg
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.5, delay: 0.3 }}
                    className="w-10 h-10 text-green-500"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={3}
                    viewBox="0 0 24 24"
                  >
                    <motion.path
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.5, delay: 0.3 }}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4.5 12.75l6 6 9-13.5"
                    />
                  </motion.svg>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 }}
                >
                  <h3 className="text-xl font-bold text-gray-900 mb-1">Hoş geldin, {name.split(' ')[0] || 'Duyona'}!</h3>
                  <p className="text-sm text-gray-500 mb-5">Hesabın başarıyla oluşturuldu.</p>

                  <div className="bg-gray-50 rounded-2xl p-4 mb-5">
                    <p className="text-xs text-gray-500 mb-3">Duyona'yı telefonuna indir ve hemen başla</p>
                    <div className="flex gap-2">
                      <a
                        href={APP_STORE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-center gap-2 bg-black text-white py-2.5 rounded-xl text-xs font-semibold hover:bg-gray-800 transition-colors"
                      >
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/></svg>
                        App Store
                      </a>
                      <a
                        href="https://play.google.com/store/apps/details?id=com.duyonaPsyApp"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-center gap-2 bg-black text-white py-2.5 rounded-xl text-xs font-semibold hover:bg-gray-800 transition-colors"
                      >
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M3.609 1.814L13.792 12 3.61 22.186a.996.996 0 01-.61-.92V2.734a1 1 0 01.609-.92zm10.89 10.893l2.302 2.302-10.937 6.333 8.635-8.635zm3.199-3.199l2.302 2.302-2.302 2.302L15.396 12l2.302-2.492zM5.864 2.658L16.8 9.99l-2.302 2.302L5.864 2.658z"/></svg>
                        Google Play
                      </a>
                    </div>
                  </div>

                  <button
                    onClick={() => { setShowBasarili(false); if (localStorage.getItem('@duyona_token')) { onLoginSuccess?.('user') } else { onClose() } }}
                    className="w-full bg-primary text-white py-3.5 rounded-xl font-semibold hover:bg-primary-dark transition-colors cursor-pointer"
                  >
                    Panele Git
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Ana modal */}
          {!showOnay && !showBasarili && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              className="relative bg-white rounded-3xl shadow-2xl w-full max-w-[95vw] sm:max-w-md max-h-[90vh] flex flex-col"
            >
              {/* Header */}
              <div className="shrink-0 bg-white px-7 pt-6 pb-4 border-b border-gray-100 rounded-t-3xl">
                <button
                  onClick={onClose}
                  className="absolute top-5 right-5 w-8 h-8 bg-gray-100 hover:bg-gray-200 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                >
                  ✕
                </button>
                <div className="flex items-center gap-2.5 mb-3">
                  <DuyonaLogo size={32} />
                  <span className="text-lg font-bold text-primary font-[family-name:var(--font-heading)]">Duyona</span>
                </div>
                <h2 className="text-2xl font-bold text-gray-900">
                  {view === 'login' ? 'Giriş Yap' : view === 'forgot' ? 'Şifremi Unuttum' : 'Kayıt Ol'}
                </h2>
                {view !== 'register' && (
                  <p className="text-sm text-gray-400 mt-1">
                    {view === 'login'
                      ? 'Kendine iyi bakmaya çalış lütfen.'
                      : ['Doğrulama yöntemini seç.', forgotMethod === 'email' ? 'E-posta adresini gir.' : 'Telefon numaranı gir.', 'Doğrulama kodunu gir.', 'Yeni şifreni belirle.'][forgotStep]}
                  </p>
                )}
                {/* Register progress bar */}
                {view === 'register' && (
                  <div className="flex gap-1.5 mt-3">
                    {[0, 1, 2, 3].map(i => (
                      <div key={i} className={`flex-1 h-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-primary' : 'bg-gray-200'}`} />
                    ))}
                  </div>
                )}
                {/* Forgot progress bar */}
                {view === 'forgot' && (
                  <div className="flex gap-1.5 mt-3">
                    {[0, 1, 2, 3].map(i => (
                      <div key={i} className={`flex-1 h-1 rounded-full transition-colors duration-300 ${i <= forgotStep ? 'bg-primary' : 'bg-gray-200'}`} />
                    ))}
                  </div>
                )}
              </div>

              <div className="px-4 sm:px-6 md:px-7 py-4 sm:py-6 overflow-y-auto flex-1">
                {/* Error */}
                <AnimatePresence mode="wait">
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 10 }}
                      className="flex items-center gap-3 bg-red-50 border border-red-100 rounded-xl px-4 py-3 mb-5"
                    >
                      <span className="text-red-400 text-sm">⚠️</span>
                      <p className="text-sm text-red-600 font-medium">{error}</p>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* ═══ LOGIN FORM ═══ */}
                {view === 'login' && (
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="space-y-4"
                  >
                    <div>
                      <label className="text-xs font-semibold text-gray-500 mb-1.5 block">E-posta, telefon veya kullanıcı adı</label>
                      <input
                        type="text"
                        value={identifier}
                        onChange={e => { setIdentifier(e.target.value); setError(null) }}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                        placeholder="duyona"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Şifre</label>
                      <div className="relative">
                        <input
                          type={showLoginPw ? 'text' : 'password'}
                          value={loginPassword}
                          onChange={e => { setLoginPassword(e.target.value); setError(null) }}
                          className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all pr-12"
                          placeholder="••••••"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPw(!showLoginPw)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer text-sm"
                        >
                          {showLoginPw
                            ? <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                            : <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>}
                        </button>
                      </div>
                    </div>
                    <div className="text-right">
                      <button onClick={() => switchView('forgot')} className="text-xs text-primary font-medium hover:underline cursor-pointer">Şifremi Unuttum</button>
                    </div>
                    <button
                      onClick={handleLogin}
                      disabled={loginLoading}
                      className={`w-full bg-primary text-white py-3.5 rounded-xl font-semibold hover:bg-primary-dark transition-colors text-sm ${loginLoading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      {loginLoading ? 'Giriş yapılıyor...' : 'Giriş Yap'}
                    </button>
                    <p className="text-center text-sm text-gray-400 mt-2">
                      Hesabın yok mu?{' '}
                      <button onClick={() => switchView('register')} className="text-primary font-semibold hover:underline cursor-pointer">Kayıt Ol</button>
                    </p>
                  </motion.div>
                )}

                {/* ═══ FORGOT PASSWORD ═══ */}
                {view === 'forgot' && (
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="space-y-4"
                  >
                    {/* Step 0: Yöntem seçimi */}
                    {forgotStep === 0 && (
                      <>
                        <p className="text-xs text-gray-400 mb-2">Doğrulama kodunu nasıl almak istersiniz?</p>
                        <div className="space-y-3">
                          <button
                            onClick={() => { setForgotMethod('sms'); setError(null) }}
                            className={`w-full flex items-center gap-4 px-4 py-4 rounded-xl border-2 transition-all cursor-pointer ${forgotMethod === 'sms' ? 'border-primary bg-primary/5' : 'border-gray-200 bg-gray-50 hover:border-gray-300'}`}
                          >
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${forgotMethod === 'sms' ? 'bg-primary/10' : 'bg-gray-100'}`}>
                              <svg className={`w-5 h-5 ${forgotMethod === 'sms' ? 'text-primary' : 'text-gray-400'}`} fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" /></svg>
                            </div>
                            <div className="text-left">
                              <p className={`text-sm font-semibold ${forgotMethod === 'sms' ? 'text-primary' : 'text-gray-700'}`}>SMS ile doğrulama</p>
                              <p className="text-[11px] text-gray-400">Telefon numaranıza kod gönderilir</p>
                            </div>
                          </button>
                          <button
                            onClick={() => { setForgotMethod('email'); setError(null) }}
                            className={`w-full flex items-center gap-4 px-4 py-4 rounded-xl border-2 transition-all cursor-pointer ${forgotMethod === 'email' ? 'border-primary bg-primary/5' : 'border-gray-200 bg-gray-50 hover:border-gray-300'}`}
                          >
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${forgotMethod === 'email' ? 'bg-primary/10' : 'bg-gray-100'}`}>
                              <svg className={`w-5 h-5 ${forgotMethod === 'email' ? 'text-primary' : 'text-gray-400'}`} fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" /></svg>
                            </div>
                            <div className="text-left">
                              <p className={`text-sm font-semibold ${forgotMethod === 'email' ? 'text-primary' : 'text-gray-700'}`}>E-posta ile doğrulama</p>
                              <p className="text-[11px] text-gray-400">E-posta adresinize kod gönderilir</p>
                            </div>
                          </button>
                        </div>
                        <button
                          onClick={handleForgotNext}
                          disabled={!forgotMethod}
                          className={`w-full py-3.5 rounded-xl font-semibold transition-colors text-sm ${forgotMethod ? 'bg-primary text-white hover:bg-primary-dark cursor-pointer' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}
                        >
                          Devam Et
                        </button>
                      </>
                    )}

                    {/* Step 1: Bilgi girişi */}
                    {forgotStep === 1 && (
                      <>
                        {forgotMethod === 'email' ? (
                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">E-posta</label>
                            <input
                              type="email"
                              value={forgotEmail}
                              onChange={e => { setForgotEmail(e.target.value); setError(null) }}
                              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                              placeholder="ornek@mail.com"
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Telefon Numarası</label>
                            <input
                              type="tel"
                              value={forgotPhone}
                              onChange={e => { setForgotPhone(e.target.value); setError(null) }}
                              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                              placeholder="05XX XXX XX XX"
                            />
                          </div>
                        )}
                        <p className="text-xs text-gray-400">
                          {forgotMethod === 'email'
                            ? 'Kayıtlı e-posta adresinize 6 haneli doğrulama kodu göndereceğiz.'
                            : 'Kayıtlı telefon numaranıza 6 haneli doğrulama kodu göndereceğiz.'}
                        </p>
                        <button
                          onClick={handleForgotNext}
                          disabled={forgotLoading}
                          className={`w-full bg-primary text-white py-3.5 rounded-xl font-semibold hover:bg-primary-dark transition-colors text-sm ${forgotLoading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          {forgotLoading ? 'Gönderiliyor...' : 'Kod Gönder'}
                        </button>
                        <button
                          onClick={() => { setForgotStep(0); setError(null) }}
                          className="w-full text-xs text-gray-400 hover:underline cursor-pointer text-center"
                        >
                          Yöntemi değiştir
                        </button>
                      </>
                    )}

                    {/* Step 2: Kod doğrulama */}
                    {forgotStep === 2 && (
                      <>
                        <p className="text-sm text-gray-500">
                          <span className="font-semibold text-gray-700">{forgotMasked}</span> adresine gönderilen 6 haneli kodu girin.
                        </p>
                        <div>
                          <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Doğrulama Kodu</label>
                          <input
                            type="text"
                            maxLength={6}
                            value={forgotCode}
                            onChange={e => { setForgotCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(null) }}
                            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all tracking-[0.3em] text-center font-mono text-lg"
                            placeholder="000000"
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <button
                            onClick={handleResendCode}
                            disabled={forgotTimer > 0 || forgotLoading}
                            className={`text-xs font-medium cursor-pointer ${forgotTimer > 0 || forgotLoading ? 'text-gray-300' : 'text-primary hover:underline'}`}
                          >
                            {forgotTimer > 0 ? `Tekrar gönder (${forgotTimer}s)` : 'Kodu tekrar gönder'}
                          </button>
                          <button
                            onClick={() => { setForgotStep(1); setForgotCode(''); setError(null) }}
                            className="text-xs text-gray-400 hover:underline cursor-pointer"
                          >
                            {forgotMethod === 'email' ? 'E-postayı değiştir' : 'Numarayı değiştir'}
                          </button>
                        </div>
                        <button
                          onClick={handleForgotNext}
                          disabled={forgotLoading}
                          className={`w-full bg-primary text-white py-3.5 rounded-xl font-semibold hover:bg-primary-dark transition-colors text-sm ${forgotLoading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          {forgotLoading ? 'Doğrulanıyor...' : 'Doğrula'}
                        </button>
                      </>
                    )}

                    {/* Step 3: Yeni şifre */}
                    {forgotStep === 3 && (
                      <>
                        <div>
                          <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Yeni Şifre</label>
                          <div className="relative">
                            <input
                              type={showForgotPw ? 'text' : 'password'}
                              value={forgotNewPw}
                              onChange={e => { setForgotNewPw(e.target.value); setError(null) }}
                              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all pr-12"
                              placeholder="En az 6 karakter"
                            />
                            <button
                              type="button"
                              onClick={() => setShowForgotPw(!showForgotPw)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer text-sm"
                            >
                              {showForgotPw
                                ? <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                                : <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>}
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Yeni Şifre Tekrar</label>
                          <div className="relative">
                            <input
                              type={showForgotConfirmPw ? 'text' : 'password'}
                              value={forgotConfirmPw}
                              onChange={e => { setForgotConfirmPw(e.target.value); setError(null) }}
                              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all pr-12"
                              placeholder="Şifrenizi tekrar girin"
                            />
                            <button
                              type="button"
                              onClick={() => setShowForgotConfirmPw(!showForgotConfirmPw)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer text-sm"
                            >
                              {showForgotConfirmPw
                                ? <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                                : <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>}
                            </button>
                          </div>
                          {forgotConfirmPw && forgotNewPw !== forgotConfirmPw && (
                            <p className="text-xs text-red-500 font-medium mt-1">Şifreler eşleşmiyor</p>
                          )}
                        </div>
                        <button
                          onClick={handleForgotNext}
                          disabled={forgotLoading}
                          className={`w-full bg-primary text-white py-3.5 rounded-xl font-semibold hover:bg-primary-dark transition-colors text-sm ${forgotLoading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          {forgotLoading ? 'Değiştiriliyor...' : 'Şifremi Değiştir'}
                        </button>
                      </>
                    )}

                    <p className="text-center text-sm text-gray-400 mt-2">
                      <button onClick={() => switchView('login')} className="text-primary font-semibold hover:underline cursor-pointer">Giriş Yap'a dön</button>
                    </p>
                  </motion.div>
                )}

                {/* ═══ REGISTER FORM ═══ */}
                {view === 'register' && (
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={step}
                      initial={{ opacity: 0, x: 30 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -30 }}
                      transition={{ duration: 0.25 }}
                      className="space-y-4"
                    >
                      {/* Step 0: Kişisel Bilgiler */}
                      {step === 0 && (
                        <>
                          <p className="text-xs text-gray-400 -mt-1 mb-1">Merhaba, seni tanımaktan mutluluk duyarız.</p>

                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Ad Soyad</label>
                            <div className="relative">
                              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" /></svg>
                              </span>
                              <input
                                type="text"
                                value={name}
                                onChange={e => { setName(e.target.value.replace(/[^a-zA-ZçÇğĞıİöÖşŞüÜ\s]/g, '')); setError(null) }}
                                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                                placeholder="Adınız Soyadınız"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Hesap Türü</label>
                            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                              {roles.map(r => (
                                <button
                                  key={r.key}
                                  onClick={() => { setRole(r.key); setBelgeName(null); setError(null) }}
                                  className={`relative flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 transition-all cursor-pointer ${
                                    role === r.key
                                      ? 'border-primary bg-primary/5 shadow-sm'
                                      : 'border-gray-200 bg-gray-50 hover:border-gray-300'
                                  }`}
                                >
                                  {role === r.key && (
                                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                                      <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                                    </span>
                                  )}
                                  <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${r.gradient} flex items-center justify-center text-white shadow-sm ${
                                    role === r.key ? 'scale-110' : 'opacity-60'
                                  } transition-all`}>
                                    {r.svg}
                                  </div>
                                  <span className={`text-xs font-semibold ${role === r.key ? 'text-primary' : 'text-gray-500'} transition-colors`}>{r.label}</span>
                                  <span className={`text-[10px] leading-tight text-center ${role === r.key ? 'text-primary/60' : 'text-gray-400'}`}>{r.desc}</span>
                                </button>
                              ))}
                            </div>
                          </div>

                        </>
                      )}

                      {/* Step 1: Hakkında */}
                      {step === 1 && (
                        <>
                          <p className="text-xs text-gray-400 -mt-1 mb-1">Sana daha iyi yardımcı olabilmemiz için.</p>

                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Doğum Tarihi</label>
                            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                              <div className="relative">
                                <select
                                  value={birthDay}
                                  onChange={e => { setBirthDay(e.target.value); setError(null) }}
                                  className="w-full px-3 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary cursor-pointer appearance-none"
                                >
                                  <option value="">Gün</option>
                                  {days.map(d => <option key={d} value={d}>{d}</option>)}
                                </select>
                                <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" /></svg>
                              </div>
                              <div className="relative">
                                <select
                                  value={birthMonth}
                                  onChange={e => { setBirthMonth(e.target.value); setError(null) }}
                                  className="w-full px-3 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary cursor-pointer appearance-none"
                                >
                                  <option value="">Ay</option>
                                  {MONTHS.map(m => <option key={m} value={m}>{m}</option>)}
                                </select>
                                <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" /></svg>
                              </div>
                              <div className="relative">
                                <select
                                  value={birthYear}
                                  onChange={e => { setBirthYear(e.target.value); setError(null) }}
                                  className="w-full px-3 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary cursor-pointer appearance-none"
                                >
                                  <option value="">Yıl</option>
                                  {years.map(y => <option key={y} value={y}>{y}</option>)}
                                </select>
                                <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" /></svg>
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Cinsiyet</label>
                            <div className="grid grid-cols-2 gap-2">
                              {['Erkek', 'Kadın', 'Diğer', 'Belirtmek İstemiyorum'].map(g => (
                                <button
                                  key={g}
                                  onClick={() => { setGender(g); setError(null) }}
                                  className={`py-2.5 rounded-xl border-2 text-sm font-medium transition-all cursor-pointer ${
                                    gender === g
                                      ? 'border-primary bg-primary/5 text-primary'
                                      : 'border-gray-200 bg-gray-50 text-gray-500 hover:border-gray-300'
                                  }`}
                                >
                                  {g}
                                </button>
                              ))}
                            </div>
                          </div>
                        </>
                      )}

                      {/* Step 2: Hesap Bilgileri */}
                      {step === 2 && (
                        <>
                          <p className="text-xs text-gray-400 -mt-1 mb-1">Seni bulmamız için birkaç bilgi yeterli.</p>

                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">E-posta</label>
                            <div className="relative">
                              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" /></svg>
                              </span>
                              <input
                                type="email"
                                value={email}
                                onChange={e => { setEmail(e.target.value.toLowerCase()); setError(null) }}
                                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                                placeholder="ornek@mail.com"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Telefon</label>
                            <div className="flex gap-2">
                              <div className="flex items-center gap-1.5 px-3 py-3 bg-gray-100 border border-gray-200 rounded-xl text-sm text-gray-500 font-medium select-none">
                                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" /></svg>
                                +90
                              </div>
                              <input
                                type="tel"
                                value={phone.replace(/(\d{3})(\d{3})(\d{2})(\d{0,2})/, (_, a, b, c, d) => d ? `${a} ${b} ${c} ${d}` : c ? `${a} ${b} ${c}` : b ? `${a} ${b}` : a)}
                                onChange={e => { setPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10)); setError(null) }}
                                className="flex-1 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                                placeholder="5XX XXX XX XX"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Kullanıcı Adı</label>
                            <div className="relative">
                              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-bold">@</span>
                              <input
                                type="text"
                                value={username}
                                onChange={e => { setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '')); setError(null) }}
                                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                                placeholder="kullanici_adi"
                              />
                            </div>
                            {username.length > 0 && (() => {
                              const cls = usernameStatus === 'available' ? 'text-green-500'
                                : usernameStatus === 'taken' ? 'text-red-500'
                                : usernameStatus === 'error' ? 'text-amber-500'
                                : 'text-gray-400'
                              const text = usernameStatus === 'invalid' ? 'En az 3 karakter'
                                : usernameStatus === 'checking' ? 'Kontrol ediliyor…'
                                : usernameStatus === 'available' ? `@${username} kullanılabilir`
                                : usernameStatus === 'taken' ? 'Bu kullanıcı adı zaten alınmış'
                                : usernameStatus === 'error' ? 'Kontrol edilemedi, tekrar dene'
                                : ''
                              const icon = usernameStatus === 'available'
                                ? <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                                : usernameStatus === 'checking'
                                ? <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                                : usernameStatus === 'taken'
                                ? <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                                : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" /></svg>
                              return (
                                <div className={`flex items-center gap-1.5 mt-1.5 ${cls}`}>
                                  {icon}
                                  <p className="text-xs font-medium">{text}</p>
                                </div>
                              )
                            })()}
                          </div>
                        </>
                      )}

                      {/* Step 3: Güvenlik */}
                      {step === 3 && (
                        <>
                          <p className="text-xs text-gray-400 -mt-1 mb-1">Son adım, neredeyse bitti!</p>

                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Şifre</label>
                            <div className="relative">
                              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg>
                              </span>
                              <input
                                type={showPw ? 'text' : 'password'}
                                value={password}
                                onChange={e => { setPassword(e.target.value); setError(null) }}
                                className="w-full pl-10 pr-12 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                                placeholder="En az 6 karakter"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPw(!showPw)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer text-sm"
                              >
                                {showPw
                                  ? <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                                  : <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>}
                              </button>
                            </div>
                            {/* Şifre güç çubuğu */}
                            {password.length >= 4 && (
                              <div className="mt-2">
                                <div className="flex gap-1">
                                  {[1, 2, 3, 4].map(i => (
                                    <div key={i} className="flex-1 h-1.5 rounded-full transition-colors" style={{ backgroundColor: i <= strength.level ? strength.color : '#e2e8f0' }} />
                                  ))}
                                </div>
                                <p className="text-xs font-semibold text-right mt-1" style={{ color: strength.color }}>{strength.label}</p>
                              </div>
                            )}
                            {/* Şifre gereksinimleri */}
                            {password.length > 0 && (
                              <div className="mt-2 space-y-1">
                                {[
                                  { ok: password.length >= 6, text: 'En az 6 karakter' },
                                  { ok: /[A-Z]/.test(password), text: 'Bir büyük harf' },
                                  { ok: /[0-9]/.test(password), text: 'Bir rakam' },
                                ].map((r, i) => (
                                  <div key={i} className={`flex items-center gap-2 text-xs font-medium ${r.ok ? 'text-green-500' : 'text-gray-400'}`}>
                                    {r.ok
                                      ? <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                                      : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /></svg>
                                    }
                                    {r.text}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Şifre Tekrar</label>
                            <div className="relative">
                              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" /></svg>
                              </span>
                              <input
                                type={showConfirmPw ? 'text' : 'password'}
                                value={confirm}
                                onChange={e => { setConfirm(e.target.value); setError(null) }}
                                className="w-full pl-10 pr-12 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                                placeholder="Şifrenizi tekrar girin"
                              />
                              <button
                                type="button"
                                onClick={() => setShowConfirmPw(!showConfirmPw)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer text-sm"
                              >
                                {showConfirmPw
                                  ? <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                                  : <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>}
                              </button>
                            </div>
                            {confirm.length > 0 && (
                              <div className={`flex items-center gap-1.5 mt-1.5 text-xs font-medium ${password === confirm ? 'text-green-500' : 'text-red-500'}`}>
                                {password === confirm
                                  ? <><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>Şifreler eşleşiyor</>
                                  : <><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>Şifreler eşleşmiyor</>
                                }
                              </div>
                            )}
                          </div>

                          {role === 'psikolog' && (
                            <div>
                              <div className="mb-1.5 flex items-center justify-between gap-3">
                                <label className="text-xs font-semibold text-gray-500 block">Vergi Numarası</label>
                                <span className="text-[11px] font-semibold text-gray-400">Opsiyonel</span>
                              </div>
                              <div className="relative">
                                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M6.75 3.75v6m10.5-6v6M6 13.5h12A2.25 2.25 0 0120.25 15.75v2.25A2.25 2.25 0 0118 20.25H6A2.25 2.25 0 013.75 18v-2.25A2.25 2.25 0 016 13.5z" /></svg>
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={taxNumber}
                                  onChange={e => { setTaxNumber(e.target.value.replace(/\D/g, '')); setError(null) }}
                                  className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                                  placeholder="Vergi numaranızı girin"
                                />
                              </div>
                            </div>
                          )}

                          {/* SMS Doğrulama */}
                          <div className="border border-gray-200 rounded-2xl p-4">
                            <div className="flex items-center justify-between mb-1">
                              <p className="text-sm font-semibold text-gray-900">Telefon Doğrulama</p>
                              {smsVerified && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-green-600">
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                                  Doğrulandı
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 mb-3">
                              {smsSent
                                ? <>Kod <span className="font-medium text-gray-700">{phone}</span> numarasına gönderildi.</>
                                : <><span className="font-medium text-gray-700">{phone}</span> numarasına 6 haneli doğrulama kodu göndereceğiz.</>}
                            </p>

                            {smsVerified ? null : !smsSent ? (
                              <button
                                onClick={handleSendSms}
                                disabled={smsLoading}
                                className="w-full py-2.5 rounded-xl text-sm font-medium text-white bg-gray-900 hover:bg-black transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {smsLoading ? 'Gönderiliyor…' : 'Kod gönder'}
                              </button>
                            ) : (
                              <div className="space-y-2.5">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="one-time-code"
                                  maxLength={6}
                                  value={smsCode}
                                  onChange={e => { setSmsCode(e.target.value.replace(/\D/g, '')); setError(null) }}
                                  placeholder="••••••"
                                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-lg text-center tracking-[0.5em] font-mono font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-gray-400"
                                />
                                <div className="flex items-center justify-between">
                                  <button
                                    onClick={() => { if (smsTimer <= 0) handleSendSms() }}
                                    disabled={smsTimer > 0 || smsLoading}
                                    className="text-xs font-medium text-gray-500 hover:text-gray-900 disabled:text-gray-300 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                  >
                                    {smsTimer > 0 ? `Tekrar gönder (${smsTimer}s)` : 'Kodu tekrar gönder'}
                                  </button>
                                  <button
                                    onClick={handleVerifySms}
                                    disabled={smsLoading || smsCode.length !== 6}
                                    className="px-5 py-2 rounded-xl text-sm font-medium text-white bg-gray-900 hover:bg-black transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    {smsLoading ? 'Doğrulanıyor…' : 'Doğrula'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Belge yükleme — Psikolog / Yönetici */}
                          {role !== 'user' && (
                            <div className="border border-gray-200 rounded-2xl p-4">
                              <p className="text-sm font-semibold text-gray-900 mb-1">
                                {role === 'psikolog' ? 'Diploma / Lisans Belgesi' : 'Psikoloji Bölümü Öğrenci Belgesi'}
                              </p>
                              <p className="text-xs text-gray-500 mb-3">
                                {role === 'psikolog'
                                  ? 'Psikoloji lisans diploması veya klinik psikolog sertifikanızı yükleyin. (PDF, JPG veya PNG — maks 50 MB)'
                                  : 'Psikoloji bölümü 3. veya 4. sınıf öğrencisi olduğunuza dair okul belgenizi yükleyin. (PDF, JPG veya PNG — maks 50 MB)'}
                              </p>
                              {!belgeName ? (
                                <label className="flex flex-col items-center justify-center w-full py-6 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50/50 hover:bg-gray-50 hover:border-gray-400 transition-all cursor-pointer">
                                  <svg className="w-6 h-6 text-gray-400 mb-1.5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" /></svg>
                                  <span className="text-sm font-medium text-gray-700">Belge seç</span>
                                  <span className="text-[11px] text-gray-400 mt-0.5">veya dosyayı buraya sürükle</span>
                                  <input
                                    type="file"
                                    accept=".pdf,image/jpeg,image/png,application/pdf"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0]
                                      if (!f) return
                                      if (f.size > 50 * 1024 * 1024) { setError('Belge boyutu en fazla 50 MB olabilir.'); return }
                                      setBelgeFile(f)
                                      setBelgeName(f.name)
                                      setError(null)
                                    }}
                                  />
                                </label>
                              ) : (
                                <div className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 bg-white">
                                  <div className="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0">
                                    <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-medium text-gray-900 truncate">{belgeName}</p>
                                    {belgeFile && <p className="text-[11px] text-gray-400">{(belgeFile.size / (1024 * 1024)).toFixed(2)} MB</p>}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => { setBelgeFile(null); setBelgeName(null) }}
                                    className="text-gray-400 hover:text-red-500 transition-colors cursor-pointer p-1"
                                    title="Kaldır"
                                  >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {role === 'psikolog' && (
                            <div className="border border-gray-200 rounded-2xl p-4">
                              <p className="text-sm font-semibold text-gray-900 mb-1">Sabıka Kaydı</p>
                              <p className="text-xs text-gray-500 mb-3">
                                Güncel sabıka kaydınızı yükleyin. (PDF, JPG veya PNG — maks 50 MB)
                              </p>
                              {!criminalRecordName ? (
                                <label className="flex flex-col items-center justify-center w-full py-6 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50/50 hover:bg-gray-50 hover:border-gray-400 transition-all cursor-pointer">
                                  <svg className="w-6 h-6 text-gray-400 mb-1.5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0l-3.75-3.75M12 15l3.75-3.75M4.5 16.5v1.125A2.625 2.625 0 007.125 20.25h9.75A2.625 2.625 0 0019.5 17.625V16.5" /></svg>
                                  <span className="text-sm font-medium text-gray-700">Sabıka kaydı seç</span>
                                  <span className="text-[11px] text-gray-400 mt-0.5">PDF, JPG veya PNG</span>
                                  <input
                                    type="file"
                                    accept=".pdf,image/jpeg,image/png,application/pdf"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0]
                                      if (!f) return
                                      if (f.size > 50 * 1024 * 1024) { setError('Belge boyutu en fazla 50 MB olabilir.'); return }
                                      setCriminalRecordFile(f)
                                      setCriminalRecordName(f.name)
                                      setError(null)
                                    }}
                                  />
                                </label>
                              ) : (
                                <div className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 bg-white">
                                  <div className="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0">
                                    <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-medium text-gray-900 truncate">{criminalRecordName}</p>
                                    {criminalRecordFile && <p className="text-[11px] text-gray-400">{(criminalRecordFile.size / (1024 * 1024)).toFixed(2)} MB</p>}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => { setCriminalRecordFile(null); setCriminalRecordName(null) }}
                                    className="text-gray-400 hover:text-red-500 transition-colors cursor-pointer p-1"
                                    title="Kaldır"
                                  >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Kullanım koşulları */}
                          <div className="flex items-start gap-3">
                            <div
                              onClick={() => { setTermsAccepted(!termsAccepted); setError(null) }}
                              className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-all cursor-pointer ${
                                termsAccepted ? 'bg-primary border-primary' : 'border-gray-300 hover:border-primary/50'
                              }`}
                            >
                              {termsAccepted && <span className="text-white text-xs">✓</span>}
                            </div>
                            <span className="text-xs text-gray-500 leading-relaxed">
                              <button type="button" onClick={() => setShowAuthTerms('terms')} className="text-primary font-medium hover:underline cursor-pointer">Kullanım Koşulları</button>
                              {' '}ve{' '}
                              <a href="/gizlilik-sozlesmesi" target="_blank" rel="noopener noreferrer" className="text-primary font-medium hover:underline">Gizlilik Politikası</a>
                              {"'nı "}
                              <span onClick={() => { setTermsAccepted(!termsAccepted); setError(null) }} className="cursor-pointer">kabul ediyorum.</span>
                            </span>
                          </div>

                          {role === 'psikolog' && (
                            <div className="rounded-2xl border border-primary/15 bg-primary/5 p-3.5">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <p className="text-sm font-semibold text-gray-900">Psikolog aracılık sözleşmesi</p>
                                  <p className="text-xs text-gray-500 mt-1">Kayıt tamamlanmadan önce bu sözleşmeyi onaylaman gerekiyor. Komisyon oranları (kademeli) sözleşmede açıkça yer alır.</p>
                                </div>
                                {psychologistAgreementAccepted && (
                                  <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700">
                                    Onaylandı
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => openPsychologistAgreement()}
                                className="mt-3 inline-flex items-center gap-2 rounded-xl border border-primary/20 bg-white px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/5 cursor-pointer"
                              >
                                Sözleşmeyi Görüntüle
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </motion.div>
                  </AnimatePresence>
                )}

                {/* Butonlar */}
                {view === 'register' && (
                  <div className="flex gap-3 mt-6">
                    {step > 0 && (
                      <button
                        onClick={() => { setStep(step - 1); setError(null) }}
                        className="flex-1 flex items-center justify-center gap-1 border-2 border-gray-200 text-gray-600 py-3.5 rounded-xl font-semibold hover:bg-gray-50 transition-colors cursor-pointer text-sm"
                      >
                        Geri
                      </button>
                    )}
                    <button
                      onClick={handleNext}
                      disabled={registerLoading || (step === 3 && (!termsAccepted || !smsVerified))}
                      className={`flex-1 bg-primary text-white py-3.5 rounded-xl font-semibold hover:bg-primary-dark transition-colors text-sm ${
                        registerLoading || (step === 3 && (!termsAccepted || !smsVerified)) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                      }`}
                    >
                      {registerLoading ? (step === 2 ? 'Kontrol ediliyor...' : 'Kayıt yapılıyor...') : step === 3 ? 'Kayıt Ol' : 'Devam Et'}
                    </button>
                  </div>
                )}

                {view === 'register' && (
                  <p className="text-center text-sm text-gray-400 mt-5">
                    Zaten hesabın var mı?{' '}
                    <button onClick={() => switchView('login')} className="text-primary font-semibold hover:underline cursor-pointer">Giriş Yap</button>
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>

    <AnimatePresence>
      {psychologistAgreementVisible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          onClick={() => setPsychologistAgreementVisible(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 280 }}
            onClick={e => e.stopPropagation()}
            className="relative bg-white rounded-[28px] shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden"
          >
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-gray-100">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Psikolog aracılık sözleşmesi</h3>
                <p className="text-sm text-gray-500 mt-1">Platform komisyonu kademeli uygulanır; oranlar bu sözleşmede açıkça yer alır.</p>
              </div>
              <button
                onClick={() => setPsychologistAgreementVisible(false)}
                className="w-10 h-10 rounded-full bg-gray-50 hover:bg-gray-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>

            <div className="px-6 py-5 overflow-y-auto">
              {psychologistAgreementLoading ? (
                <div className="py-16 text-center text-sm text-gray-500">Sözleşme yükleniyor...</div>
              ) : (
                <pre className="whitespace-pre-wrap text-[13px] leading-6 text-gray-700 font-sans bg-gray-50 border border-gray-100 rounded-2xl p-4">
                  {psychologistAgreementContent || 'Sözleşme metni bulunamadı.'}
                </pre>
              )}

              <button
                type="button"
                onClick={() => setPsychologistAgreementAccepted(!psychologistAgreementAccepted)}
                className="mt-4 flex items-start gap-3 text-left cursor-pointer"
              >
                <span className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded-md border-2 transition-colors ${
                  psychologistAgreementAccepted ? 'border-primary bg-primary text-white' : 'border-gray-300 bg-white'
                }`}>
                  {psychologistAgreementAccepted && <span className="text-[11px]">✓</span>}
                </span>
                <span className="text-sm text-gray-600 leading-relaxed">
                  Sözleşmeyi okudum, anladım ve onaylıyorum.
                </span>
              </button>
            </div>

            <div className="px-6 py-4 border-t border-gray-100 flex gap-3">
              <button
                onClick={() => setPsychologistAgreementVisible(false)}
                className="flex-1 py-3 rounded-2xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                onClick={async () => {
                  setPsychologistAgreementVisible(false)
                  setPsychologistAgreementAccepted(true)
                  await handleNext(true)
                }}
                disabled={!psychologistAgreementAccepted || psychologistAgreementLoading}
                className={`flex-1 py-3 rounded-2xl text-sm font-semibold transition-colors ${
                  !psychologistAgreementAccepted || psychologistAgreementLoading
                    ? 'bg-primary/50 text-white cursor-not-allowed'
                    : 'bg-primary text-white hover:bg-primary-dark cursor-pointer'
                }`}
              >
                Onaylayıp Devam Et
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    {/* Kullanım Koşulları / Gizlilik Politikası Alert Modal */}
    <AnimatePresence>
      {showAuthTerms && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowAuthTerms(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            onClick={e => e.stopPropagation()}
            className="relative bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[80vh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 shrink-0">
              <h3 className="text-base font-bold text-gray-900">
                {showAuthTerms === 'terms' ? 'Kullanım Koşulları' : 'Gizlilik Politikası'}
              </h3>
              <button onClick={() => setShowAuthTerms(false)} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors cursor-pointer">
                <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-4 text-xs text-gray-600 leading-relaxed space-y-3">
              {showAuthTerms === 'terms' ? (
                <>
                  <p className="text-[10px] text-gray-400">Son Güncelleme: 20.03.2026</p>
                  <p>İşbu Kullanım Şartları ("Sözleşme"), Duyona mobil uygulaması, web sitesi, bağlı hizmetleri, içerikleri ve tüm dijital servislerinin ("Platform") kullanımına ilişkin koşulları düzenler. Platformu kullanan her kullanıcı ("Kullanıcı"), bu Sözleşme'yi okuduğunu, anladığını ve kabul ettiğini beyan eder.</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">1. Tanımlar</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li><strong>Platform:</strong> Duyona mobil uygulaması ve tüm dijital hizmetleri</li><li><strong>Kullanıcı:</strong> Platforma kayıt olan veya kullanan kişi</li><li><strong>İçerik:</strong> Metin, ses, görsel, video, story, mesaj vb. tüm paylaşımlar</li><li><strong>Uzman/Psikolog:</strong> Platform üzerinden hizmet veren profesyoneller</li><li><strong>Hizmet:</strong> Platform tarafından sunulan tüm özellikler</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">2. Hizmetin Kapsamı</h4>
                  <p>Duyona aşağıdaki hizmetleri sunar:</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Gönderi paylaşımı (yazı, şiir, düşünce, kitap notu)</li><li>Sesli içerik paylaşımı</li><li>Görsel ve story paylaşımı</li><li>Sesli sohbet odaları (anonim veya public)</li><li>Anonim iletişim özellikleri</li><li>Sesli ve görüntülü görüşme</li><li>Psikolog randevu ve görüşme sistemi</li><li>Profil yönetimi</li></ul>
                  <p>Platform, bu hizmetleri değiştirme, geliştirme, durdurma veya kaldırma hakkını saklı tutar.</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">3. Üyelik ve Hesap</h4>
                  <p className="font-semibold text-gray-700">3.1 Kayıt</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kullanıcı, doğru ve güncel bilgi vermek zorundadır</li><li>Telefon doğrulama zorunludur</li></ul>
                  <p className="font-semibold text-gray-700">3.2 Hesap Güvenliği</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kullanıcı hesap bilgilerini korumakla yükümlüdür</li><li>Hesap üzerinden yapılan işlemler kullanıcıya aittir</li></ul>
                  <p className="font-semibold text-gray-700">3.3 Tek Hesap Kuralı</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Aynı kullanıcı birden fazla sahte hesap açamaz</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">4. Yaş Sınırı</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Platformu kullanmak için minimum yaş: <strong>18</strong></li><li>Kullanıcı, bu şartı sağladığını beyan eder</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">5. Kullanıcı Yükümlülükleri</h4>
                  <p>Kullanıcı:</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Hukuka uygun davranmak zorundadır</li><li>Başkalarının haklarını ihlal edemez</li><li>Platformu kötüye kullanamaz</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">6. Yasaklı Davranışlar</h4>
                  <p>Aşağıdaki davranışlar kesinlikle yasaktır:</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Taciz, tehdit, zorbalık</li><li>Cinsel içerik ve uygunsuz davranışlar</li><li>Nefret söylemi</li><li>Dolandırıcılık</li><li>Spam</li><li>Sahte kimlik kullanımı</li><li>İzinsiz kayıt alma (ses/görüntü)</li><li>Başkasının verilerini paylaşma</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">7. İçerik Paylaşımı</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kullanıcı içeriklerinden kendisi sorumludur</li><li>İçerikler hukuka uygun olmalıdır</li><li>Platform içerikleri kaldırma hakkına sahiptir</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">8. Anonim İletişim</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kullanıcı anonim iletişim risklerini kabul eder</li><li>Platform eşleşme kalitesini garanti etmez</li><li>Kullanıcı davranışlarından kullanıcı sorumludur</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">9. Sesli ve Görüntülü Görüşme</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Görüşmeler kullanıcı onayı ile gerçekleşir</li><li>Platform iletişim içeriğinden sorumlu değildir</li><li>Teknik sorunlar yaşanabilir</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">10. Psikolog Hizmetleri</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Platform yalnızca aracıdır</li><li>Sağlık hizmeti sağlayıcısı değildir</li><li>Uzmanların görüşlerinden platform sorumlu değildir</li></ul>
                  <p className="text-xs font-semibold text-red-500">ÖNEMLİ: Bu hizmet tıbbi acil durum hizmeti değildir.</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">11. Ödeme ve Randevu</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Ödemeler üçüncü taraf sistemlerle yapılabilir</li><li>İptal/iade kuralları ayrıca belirlenir</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">12. Fikri Mülkiyet</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kullanıcı içerik sahibi olmaya devam eder</li><li>Platform kullanım lisansı alır</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">13. Hesap Askıya Alma / Kapatma</h4>
                  <p>Platform aşağıdaki durumlarda hesabı kapatabilir:</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kural ihlali</li><li>Şikayet</li><li>Güvenlik riski</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">14. Platformun Sorumluluk Sınırı</h4>
                  <p>Duyona; kullanıcı davranışlarından, içeriklerden, görüşmelerden ve teknik hatalardan sorumlu değildir.</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">15. Teknik Sorunlar</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kesinti olabilir</li><li>Veri kaybı yaşanabilir</li><li>Performans değişebilir</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">16. Üçüncü Taraf Servisler</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>SMS servisleri</li><li>Video altyapıları</li><li>Sunucu servisleri</li></ul>
                  <p>Bu servislerden kaynaklı sorunlardan platform sorumlu değildir.</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">17. KVKK ve Gizlilik</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kullanıcı verileri gizlilik politikasına göre işlenir</li><li>Kullanıcı KVKK haklarını kullanabilir</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">18. Sözleşme Değişiklikleri</h4>
                  <p>Platform sözleşmeyi değiştirebilir.</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">19. Uygulanacak Hukuk</h4>
                  <p>Bu sözleşme Türkiye Cumhuriyeti hukukuna tabidir.</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">20. Yürürlük</h4>
                  <p>Platformu kullanan herkes bu sözleşmeyi kabul etmiş sayılır.</p>
                </>
              ) : (
                <>
                  <p className="text-[10px] text-gray-400">Son Güncelleme: 27.03.2025</p>
                  <p>Bu Gizlilik Politikası, Duyona mobil uygulamasını ("Platform") kullanan kullanıcıların kişisel verilerinin nasıl toplandığını, işlendiğini ve korunduğunu açıklar.</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">1. Veri Sorumlusu</h4>
                  <p>6698 sayılı KVKK kapsamında veri sorumlusu: <strong>Duyona</strong><br/>İletişim: info@duyona.com</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">2. Toplanan Veri Türleri</h4>
                  <p className="font-semibold text-gray-700">2.1 Kimlik ve Hesap Verileri</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Ad, kullanıcı adı</li><li>Profil fotoğrafı</li><li>Biyografi bilgisi</li></ul>
                  <p className="font-semibold text-gray-700">2.2 İletişim Verileri</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Telefon numarası</li><li>SMS doğrulama kayıtları</li></ul>
                  <p className="font-semibold text-gray-700">2.3 Kullanıcı İçerikleri</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Yazılı gönderiler (düşünce, şiir, not)</li><li>Ses kayıtları</li><li>Fotoğraf ve medya içerikleri</li><li>Story içerikleri</li></ul>
                  <p className="font-semibold text-gray-700">2.4 Sohbet ve İletişim Verileri</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Sesli sohbet odası verileri</li><li>Anonim iletişim verileri</li><li>Görüntülü görüşme meta verileri</li></ul>
                  <p className="text-[10px] text-gray-400 italic">Not: Görüşme içerikleri güvenlik ve yasal zorunluluklar kapsamında sınırlı şekilde işlenebilir.</p>
                  <p className="font-semibold text-gray-700">2.5 Psikolog Görüşme Verileri</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Randevu bilgileri</li><li>Görüşme süresi</li><li>Görüşmeye katılım verisi</li></ul>
                  <p className="font-semibold text-gray-700">2.6 Teknik Veriler</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>IP adresi</li><li>Cihaz modeli</li><li>İşletim sistemi</li><li>Uygulama kullanım verileri</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">3. Verilerin İşlenme Amaçları</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kullanıcı hesabı oluşturma ve doğrulama</li><li>Anonim ve açık sohbet hizmetlerini sağlama</li><li>Psikolog randevu sistemi yönetimi</li><li>Güvenlik ve kötüye kullanım önleme</li><li>Kullanıcı deneyimini geliştirme</li><li>Yasal yükümlülüklerin yerine getirilmesi</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">4. Anonim Sistemler</h4>
                  <p className="font-semibold text-gray-700">Anonim İletişim</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kullanıcılar anonim eşleştirilir</li><li>Kimlik bilgileri karşı tarafa gösterilmez</li><li>Görüntülü görüşme için çift taraflı onay gerekir</li></ul>
                  <p className="font-semibold text-gray-700">Riskler</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Kullanıcı davranışları tamamen kontrol edilemez</li><li>Platform moderasyon sağlar ancak garanti vermez</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">5. Veri Paylaşımı</h4>
                  <p>Veriler aşağıdaki durumlarda paylaşılabilir:</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Hukuki zorunluluk (mahkeme, savcılık)</li><li>Hizmet sağlayıcılar: SMS servisleri, sunucu altyapısı, video altyapısı</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">6. Uluslararası Veri Aktarımı</h4>
                  <p>Veriler yurt dışı sunucularda işlenebilir. Kullanıcı bu durumu kabul eder.</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">7. Veri Saklama Süreleri</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Hesap verileri: Hesap aktif olduğu sürece</li><li>Log kayıtları: 6-24 ay</li><li>Yasal kayıtlar: mevzuata göre</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">8. Güvenlik</h4>
                  <ul className="list-disc pl-4 space-y-0.5"><li>TLS/SSL şifreleme</li><li>Yetkilendirme sistemleri</li><li>Veri minimizasyonu</li></ul>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">9. Kullanıcı Hakları</h4>
                  <p>KVKK madde 11 kapsamında:</p>
                  <ul className="list-disc pl-4 space-y-0.5"><li>Veri öğrenme</li><li>Düzeltme</li><li>Silme</li><li>İşlemeyi kısıtlama</li></ul>
                  <p>Başvuru: info@duyona.com</p>
                  <h4 className="text-sm font-bold text-gray-800 mt-2">10. Değişiklikler</h4>
                  <p>Bu politika güncellenebilir.</p>
                </>
              )}
            </div>
            <div className="px-5 py-3 border-t border-gray-100 shrink-0">
              <button onClick={() => setShowAuthTerms(false)} className="w-full py-2.5 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary-dark transition-colors cursor-pointer">Tamam</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  )
}


function PrivacyPolicyPage({ onGoHome }) {
  return (
    <div className="min-h-screen bg-[#f7f4ef] text-gray-900">
      <div className="max-w-4xl mx-auto px-6 py-8 md:py-12">
        <button onClick={onGoHome} className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all cursor-pointer shadow-sm mb-6">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" /></svg>
          Ana Sayfaya Dön
        </button>

        <div className="bg-white rounded-[28px] border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-6 md:px-10 py-8 border-b border-gray-100 bg-gradient-to-r from-primary/5 to-amber-50">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary mb-2">Duyona</p>
            <h1 className="text-3xl md:text-4xl font-black text-gray-900">Gizlilik Sözleşmesi</h1>
            <p className="text-sm text-gray-500 mt-3">Son Güncelleme: 27.03.2025</p>
          </div>

          <div className="px-6 md:px-10 py-8 md:py-10 text-sm leading-7 text-gray-700 space-y-6">
            <p>Bu Gizlilik Politikası, Duyona mobil uygulamasını ("Platform") kullanan kullanıcıların kişisel verilerinin nasıl toplandığını, işlendiğini ve korunduğunu açıklar.</p>

            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">1. Veri Sorumlusu</h2>
              <p>6698 sayılı KVKK kapsamında veri sorumlusu: <strong>Duyona</strong><br />İletişim: <a href="mailto:info@duyona.com" className="text-primary hover:underline">info@duyona.com</a></p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">2. Toplanan Veri Türleri</h2>
              <p><strong>2.1 Kimlik ve Hesap Verileri:</strong> Ad, kullanıcı adı, profil fotoğrafı, biyografi bilgisi</p>
              <p><strong>2.2 İletişim Verileri:</strong> Telefon numarası, SMS doğrulama kayıtları</p>
              <p><strong>2.3 Kullanıcı İçerikleri:</strong> Yazılı gönderiler, ses kayıtları, fotoğraf ve medya içerikleri, story içerikleri</p>
              <p><strong>2.4 Sohbet ve İletişim Verileri:</strong> Sesli sohbet odası verileri, anonim iletişim verileri, görüntülü görüşme meta verileri</p>
              <p><strong>2.5 Psikolog Görüşme Verileri:</strong> Randevu bilgileri, görüşme süresi, görüşmeye katılım verisi</p>
              <p><strong>2.6 Teknik Veriler:</strong> IP adresi, cihaz modeli, işletim sistemi, uygulama kullanım verileri</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">3. Verilerin İşlenme Amaçları</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>Kullanıcı hesabı oluşturma ve doğrulama</li>
                <li>Anonim ve açık sohbet hizmetlerini sağlama</li>
                <li>Psikolog randevu sistemi yönetimi</li>
                <li>Güvenlik ve kötüye kullanım önleme</li>
                <li>Kullanıcı deneyimini geliştirme</li>
                <li>Yasal yükümlülüklerin yerine getirilmesi</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">4. Anonim Sistemler</h2>
              <p><strong>Anonim İletişim:</strong> Kullanıcılar kimlik bilgilerini paylaşmadan iletişim kurabilir; karşılıklı güvenlik ve onay esas alınır.</p>
              <p><strong>Riskler:</strong> Kullanıcı davranışları tamamen kontrol edilemez. Platform moderasyon sağlar ancak garanti vermez.</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">5. Veri Paylaşımı</h2>
              <p>Veriler, hukuki zorunluluklar kapsamında resmi kurumlarla ve hizmetin işletilmesi için SMS servisleri, sunucu altyapısı ve video altyapısı sağlayıcılarıyla paylaşılabilir.</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">6. Uluslararası Veri Aktarımı</h2>
              <p>Veriler yurt dışı sunucularda işlenebilir. Kullanıcı bu durumu kabul eder.</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">7. Veri Saklama Süreleri</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>Hesap verileri: Hesap aktif olduğu sürece</li>
                <li>Log kayıtları: 6-24 ay</li>
                <li>Yasal kayıtlar: Mevzuata göre</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">8. Güvenlik</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>TLS/SSL şifreleme</li>
                <li>Yetkilendirme sistemleri</li>
                <li>Veri minimizasyonu</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">9. Kullanıcı Hakları</h2>
              <p>KVKK madde 11 kapsamında kullanıcı; verilerine erişme, düzeltme, silme ve işlemeye itiraz etme haklarına sahiptir. Başvuru için <a href="mailto:info@duyona.com" className="text-primary hover:underline">info@duyona.com</a> adresi kullanılabilir.</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">10. Değişiklikler</h2>
              <p>Bu politika güncellenebilir.</p>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ───── Back to Top ───── */
function BackToTop() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 500)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          initial={{ opacity: 0, scale: 0.5, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.5, y: 20 }}
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 w-11 h-11 md:w-12 md:h-12 bg-primary text-white rounded-full shadow-lg shadow-primary/25 flex items-center justify-center cursor-pointer hover:bg-primary-dark transition-colors"
          aria-label="Yukarı dön"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" />
          </svg>
        </motion.button>
      )}
    </AnimatePresence>
  )
}

/* ───── Cookie Banner (KVKK) ───── */
function CookieBanner() {
  const { t: tr } = useLang()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const consent = localStorage.getItem('@duyona_cookie_consent')
    if (!consent) setVisible(true)
  }, [])

  const handleChoice = (choice) => {
    localStorage.setItem('@duyona_cookie_consent', choice)
    setVisible(false)
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 25 }}
          className="fixed bottom-0 inset-x-0 z-[999]"
        >
          <div className="mx-3 mb-3 sm:mx-6 sm:mb-4 bg-gray-900 rounded-2xl sm:rounded-full shadow-2xl shadow-black/20 px-4 py-3 sm:px-5 sm:py-3 flex flex-col sm:flex-row items-center gap-2 sm:gap-5 max-w-3xl sm:mx-auto">
            {/* Cookie icon + text */}
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="hidden sm:flex w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                </svg>
              </div>
              <p className="text-xs sm:text-sm text-gray-300 leading-snug">
                {tr.cookie.text}
              </p>
            </div>
            {/* Buttons */}
            <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
              <button
                onClick={() => handleChoice('rejected')}
                className="flex-1 sm:flex-none px-4 sm:px-5 py-1.5 sm:py-2.5 text-xs sm:text-sm font-medium rounded-full border border-gray-600 text-gray-300 hover:bg-gray-800 hover:text-white transition-colors cursor-pointer"
              >
                {tr.cookie.reject}
              </button>
              <button
                onClick={() => handleChoice('accepted')}
                className="flex-1 sm:flex-none px-4 sm:px-5 py-1.5 sm:py-2.5 text-xs sm:text-sm font-semibold rounded-full bg-primary text-white hover:bg-primary-dark transition-colors cursor-pointer shadow-lg shadow-primary/30"
              >
                {tr.cookie.accept}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ───── Sticky Download Bar (mobile) ───── */
function StickyDownloadBar() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', stiffness: 350, damping: 30 }}
          className="fixed bottom-0 inset-x-0 z-40 md:hidden"
          style={{ marginBottom: 0 }}
        >
          <div className="backdrop-blur-md bg-white/75 border-t border-primary/10 shadow-[0_-2px_16px_rgba(0,0,0,0.06)]">
            <div className="flex items-center justify-between px-4" style={{ height: 56 }}>
              <span className="text-sm font-semibold text-gray-800">Uygulamayı İndir</span>
              <div className="flex items-center gap-3">
                {/* App Store */}
                <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" aria-label="App Store">
                  <svg className="w-7 h-7 text-gray-700 hover:text-primary transition-colors" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
                  </svg>
                </a>
                {/* Google Play */}
                <a href="https://play.google.com/store/apps/details?id=com.duyonaPsyApp" target="_blank" rel="noopener noreferrer" aria-label="Google Play">
                  <svg className="w-7 h-7 text-gray-700 hover:text-primary transition-colors" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M3.18 2.04c-.2.21-.32.53-.32.92v18.08c0 .39.12.71.32.92l.05.05L13.8 12.44v-.1-.1L3.23 2z"/>
                    <path d="M17.33 16.08l-3.53-3.54v-.1-.1l3.53-3.54.08.04 4.18 2.38c1.19.68 1.19 1.78 0 2.46l-4.18 2.38-.08.02z"/>
                    <path d="M17.41 16.04L13.8 12.44 3.23 22.01c.4.42 1.05.47 1.79.05l12.39-6.02"/>
                    <path d="M17.41 8.88L5.02 2.86c-.74-.42-1.39-.37-1.79.05L13.8 12.44l3.61-3.56z"/>
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ───── Blog Article Modal ───── */
function BlogModal({ post, onClose }) {
  const { lang } = useLang()

  useEffect(() => {
    if (!post) return
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [post])

  if (!post) return null
  const content = post.content[lang]

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[200] flex items-start justify-center p-4 pt-12 sm:pt-20 overflow-y-auto"
      >
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        />

        {/* Modal */}
        <motion.article
          initial={{ opacity: 0, y: 40, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 40, scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          className="relative bg-white rounded-3xl shadow-2xl max-w-2xl w-full mb-12 overflow-hidden"
        >
          {/* Gradient header */}
          <div className={`h-32 sm:h-40 bg-gradient-to-br ${post.gradient} relative flex items-end px-6 sm:px-8 pb-6`}>
            {/* Close button */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            {/* Category + read time */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white">
                {post.icon}
              </div>
              <div>
                <p className="text-white/80 text-xs font-semibold uppercase tracking-wider">{post.category[lang]}</p>
                <p className="text-white/60 text-xs mt-0.5">{post.readTime}</p>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="px-6 sm:px-8 py-6 sm:py-8">
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 font-[family-name:var(--font-heading)] leading-snug mb-6">
              {post.title[lang]}
            </h2>

            <div className="space-y-4">
              {content.map((block, i) => {
                if (block.type === 'h') {
                  return (
                    <h3 key={i} className="text-lg font-bold text-gray-900 mt-6 mb-2 font-[family-name:var(--font-heading)]">
                      {block.text}
                    </h3>
                  )
                }
                if (block.type === 'tip') {
                  return (
                    <div key={i} className={`mt-6 rounded-2xl bg-gradient-to-r ${post.gradient} p-[1px]`}>
                      <div className="bg-white rounded-2xl px-5 py-4 flex items-start gap-3">
                        <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${post.gradient} flex items-center justify-center text-white shrink-0 mt-0.5`}>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.493 1.509 1.333 1.509 2.316V18" />
                          </svg>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed font-medium">{block.text}</p>
                      </div>
                    </div>
                  )
                }
                return (
                  <p key={i} className="text-sm sm:text-base text-gray-600 leading-relaxed">
                    {block.text}
                  </p>
                )
              })}
            </div>
          </div>
        </motion.article>
      </motion.div>
    </AnimatePresence>
  )
}

/* ───── Blog ───── */
function Blog({ onPostClick }) {
  const { lang, t } = useLang()
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const bgY = useTransform(scrollYProgress, [0, 1], [-20, 20])
  const [showAll, setShowAll] = useState(false)
  const isTr = lang === 'tr'
  const visiblePosts = showAll ? blogPosts : blogPosts.slice(0, 4)

  return (
    <section id="blog" ref={ref} className="py-20 sm:py-28 px-6 relative overflow-hidden">
      {/* Decorative bg */}
      <motion.div style={{ y: bgY }} className="absolute top-0 right-0 w-[400px] h-[400px] bg-primary/[0.03] rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-6xl mx-auto relative z-10">
        {/* Header */}
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} className="text-center mb-14">
          <motion.span variants={fadeUp} className="inline-block text-primary font-semibold text-sm tracking-[0.2em] uppercase mb-3">{t.blog.badge}</motion.span>
          <motion.h2 variants={fadeUp} className="text-3xl md:text-5xl font-bold text-gray-900 font-[family-name:var(--font-heading)]">{t.blog.title}</motion.h2>
          <motion.p variants={fadeUp} className="text-gray-500 mt-4 max-w-xl mx-auto text-lg">{t.blog.subtitle}</motion.p>
        </motion.div>

        {/* Mobile: horizontal scroll */}
        <div className="md:hidden -mx-6 px-6">
          <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory">
            {blogPosts.map((post, i) => (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, x: 30 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className="group bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm flex-shrink-0 w-[280px] snap-start cursor-pointer"
                onClick={() => onPostClick?.(post)}
              >
                <div className={`h-2 bg-gradient-to-r ${post.gradient}`} />
                <div className="p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${post.gradient} flex items-center justify-center text-white`}>{post.icon}</div>
                    <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">{post.category[lang]}</span>
                  </div>
                  <h3 className="text-[15px] font-bold text-gray-900 mb-1.5 leading-snug line-clamp-2">{post.title[lang]}</h3>
                  <p className="text-xs text-gray-500 leading-relaxed mb-4 line-clamp-2">{post.excerpt[lang]}</p>
                  <div className="flex items-center gap-1.5 text-primary font-semibold text-xs">
                    {t.blog.readMore}
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" /></svg>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        </div>

        {/* Desktop: grid with show more */}
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-50px' }} variants={stagger} className="hidden md:grid grid-cols-2 gap-6">
          <AnimatePresence>
            {visiblePosts.map((post, i) => (
              <motion.article
                key={post.id}
                variants={fadeUp}
                custom={i}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 300, delay: i * 0.05 }}
                whileHover={{ y: -6 }}
                className="group bg-white rounded-2xl overflow-hidden border border-gray-100 hover:shadow-xl hover:shadow-primary/5 transition-shadow cursor-pointer"
                onClick={() => onPostClick?.(post)}
              >
                <div className={`h-2 bg-gradient-to-r ${post.gradient}`} />
                <div className="p-6 sm:p-7">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${post.gradient} flex items-center justify-center text-white`}>{post.icon}</div>
                      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{post.category[lang]}</span>
                    </div>
                    <span className="text-xs text-gray-400">{post.readTime} {t.blog.readTime}</span>
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 mb-2 group-hover:text-primary transition-colors leading-snug">{post.title[lang]}</h3>
                  <p className="text-sm text-gray-500 leading-relaxed mb-5">{post.excerpt[lang]}</p>
                  <div className="flex items-center gap-1.5 text-primary font-semibold text-sm">
                    {t.blog.readMore}
                    <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" /></svg>
                  </div>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </motion.div>

        {/* Show more button — desktop only */}
        {!showAll && blogPosts.length > 4 && (
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="hidden md:flex justify-center mt-10">
            <motion.button
              whileHover={{ scale: 1.04, y: -2 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setShowAll(true)}
              className="border border-gray-200 text-gray-600 px-8 py-3 rounded-xl text-sm font-medium hover:border-primary/30 hover:text-primary transition-all flex items-center gap-2 cursor-pointer"
            >
              {isTr ? 'Daha Fazla Yazı' : 'More Articles'}
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
            </motion.button>
          </motion.div>
        )}
      </div>
    </section>
  )
}




/* ───── 404 Page ───── */
function NotFound({ onGoHome }) {
  const dark = useDarkMode()
  const { lang } = useLang()
  const isTr = lang === 'tr'

  useEffect(() => {
    const timer = setTimeout(() => onGoHome(), 5000)
    return () => clearTimeout(timer)
  }, [onGoHome])

  // Floating particles
  const particles = Array.from({ length: 6 }, (_, i) => ({
    id: i,
    size: 4 + Math.random() * 8,
    x: 10 + Math.random() * 80,
    y: 10 + Math.random() * 80,
    duration: 4 + Math.random() * 4,
    delay: Math.random() * 2,
  }))

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-cream px-6">
      {/* Background blobs */}
      <div className="absolute inset-0 pointer-events-none">
        <motion.div
          animate={{ scale: [1, 1.15, 1], rotate: [0, 10, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-1/4 -left-20 w-[400px] h-[400px] bg-primary/[0.04] rounded-full blur-[120px]"
        />
        <motion.div
          animate={{ scale: [1, 1.2, 1], rotate: [0, -8, 0] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
          className="absolute bottom-1/4 -right-20 w-[350px] h-[350px] bg-primary-light/[0.04] rounded-full blur-[100px]"
        />
      </div>

      {/* Floating particles */}
      {particles.map((p) => (
        <motion.div
          key={p.id}
          className="absolute rounded-full bg-primary/10"
          style={{ width: p.size, height: p.size, left: `${p.x}%`, top: `${p.y}%` }}
          animate={{ y: [-20, 20, -20], opacity: [0.3, 0.7, 0.3] }}
          transition={{ duration: p.duration, repeat: Infinity, ease: 'easeInOut', delay: p.delay }}
        />
      ))}

      <div className="relative z-10 text-center max-w-md">
        {/* 404 number with glitch-like effect */}
        <motion.div
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, type: 'spring', stiffness: 100 }}
          className="relative mb-6"
        >
          <span className="text-[10rem] sm:text-[12rem] font-bold font-[family-name:var(--font-heading)] leading-none select-none bg-gradient-to-b from-primary/20 to-primary/5 bg-clip-text text-transparent">
            404
          </span>
          {/* Overlay solid text */}
          <motion.span
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="absolute inset-0 flex items-center justify-center text-[10rem] sm:text-[12rem] font-bold font-[family-name:var(--font-heading)] leading-none select-none text-primary/30"
          >
            404
          </motion.span>
        </motion.div>

        {/* Title */}
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.6 }}
          className="text-2xl sm:text-3xl font-bold text-gray-900 font-[family-name:var(--font-heading)] mb-3"
        >
          {isTr ? 'Burası biraz kaybolmuş...' : 'This page seems lost...'}
        </motion.h1>

        {/* Description */}
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.6 }}
          className="text-gray-500 mb-8 leading-relaxed"
        >
          {isTr
            ? 'Aradığın sayfa bulunamadı. Ama merak etme, seni yalnız bırakmayız.'
            : "The page you're looking for wasn't found. But don't worry, we won't leave you alone."}
        </motion.p>

        {/* Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7, duration: 0.6 }}
          className="flex flex-col sm:flex-row gap-3 justify-center"
        >
          <motion.button
            whileHover={{ scale: 1.04, y: -2 }}
            whileTap={{ scale: 0.96 }}
            onClick={onGoHome}
            className="bg-primary text-white px-7 py-3.5 rounded-xl text-sm font-semibold hover:bg-primary-dark transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/20 cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
            </svg>
            {isTr ? 'Ana Sayfaya Dön' : 'Go Home'}
          </motion.button>
          <motion.a
            whileHover={{ scale: 1.04, y: -2 }}
            whileTap={{ scale: 0.96 }}
            href="#download"
            onClick={onGoHome}
            className="border border-gray-200 text-gray-600 px-7 py-3.5 rounded-xl text-sm font-medium hover:border-primary/30 hover:text-primary transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
            {isTr ? 'Uygulamayı İndir' : 'Download App'}
          </motion.a>
        </motion.div>

        {/* Auto redirect notice */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="mt-4 text-xs text-gray-400"
        >
          {isTr ? '5 saniye içinde yönlendirileceksin...' : 'Redirecting in 5 seconds...'}
        </motion.p>

        {/* Subtle bottom decoration */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="mt-12 flex items-center justify-center gap-2 text-gray-300"
        >
          <div className="w-8 h-px bg-gray-200" />
          <DuyonaLogo size={20} />
          <div className="w-8 h-px bg-gray-200" />
        </motion.div>
      </div>
    </div>
  )
}

/* ───── App ───── */


function PublicCertificatePage({ onGoHome }) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [certificate, setCertificate] = useState(null)

  useEffect(() => {
    const match = window.location.pathname.match(/^\/sertifika\/([^/]+)\/([^/]+)\/?$/)
    if (!match) {
      setError('Sertifika bağlantısı geçersiz görünüyor.')
      setLoading(false)
      return
    }

    const [, certificateId, signature] = match
    let active = true

    ;(async () => {
      try {
        setLoading(true)
        setError('')
        const res = await fetch(`${API_BASE_URL}/certificates/${encodeURIComponent(certificateId)}/public-view/${encodeURIComponent(signature)}`, {
          headers: { Accept: 'application/json' },
        })

        const json = await res.json().catch(() => null)
        if (!res.ok) {
          throw new Error(json?.message || 'Sertifika bilgileri alınamadı.')
        }

        if (active) {
          setCertificate(json || null)
        }
      } catch (err) {
        if (active) {
          setError(err?.message || 'Sertifika şu anda görüntülenemiyor.')
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    })()

    return () => {
      active = false
    }
  }, [])

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#fff7f4_0%,#ffffff_42%,#fffaf7_100%)] text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-2 rounded-full border border-[#ead7d1] bg-white px-4 py-2 text-sm font-semibold text-[#A34A38] shadow-sm transition hover:border-[#A34A38]/30 hover:bg-[#fff7f4]"
          >
            <span aria-hidden="true">←</span>
            Duyona'ya Dön
          </button>
          <div className="rounded-full bg-[#fff1eb] px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#A34A38]">
            Public Sertifika
          </div>
        </div>

        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="w-full max-w-xl rounded-[32px] border border-[#f0dfd8] bg-white px-8 py-16 text-center shadow-[0_30px_80px_rgba(163,74,56,0.08)]">
              <div className="mx-auto mb-5 h-14 w-14 animate-spin rounded-full border-4 border-[#f1d8d2] border-t-[#A34A38]" />
              <h1 className="text-2xl font-black text-slate-900">Sertifika hazırlanıyor</h1>
              <p className="mt-3 text-sm leading-7 text-slate-500">Bağlantı doğrulanıyor ve sertifika bilgileri yükleniyor.</p>
            </div>
          </div>
        ) : error ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="w-full max-w-xl rounded-[32px] border border-[#f4d8d4] bg-white px-8 py-16 text-center shadow-[0_30px_80px_rgba(163,74,56,0.08)]">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#fff1eb] text-3xl text-[#A34A38]">
                !
              </div>
              <h1 className="text-2xl font-black text-slate-900">Sertifika görüntülenemedi</h1>
              <p className="mt-3 text-sm leading-7 text-slate-500">{error}</p>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
            <div className="rounded-[32px] border border-[#efdfd8] bg-white p-6 shadow-[0_30px_80px_rgba(163,74,56,0.08)]">
              <div className="inline-flex rounded-full bg-[#fff1eb] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-[#A34A38]">
                Doğrulandı
              </div>
              <h1 className="mt-5 text-3xl font-black tracking-tight text-slate-900">
                {certificate?.title || 'Duyona Sertifikası'}
              </h1>
              <p className="mt-4 text-sm leading-7 text-slate-500">
                Bu belge Duyona tarafından oluşturulmuş public sertifika doğrulama kaydıdır.
              </p>

              <div className="mt-8 space-y-4">
                <div className="rounded-3xl bg-[#fff8f5] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-400">Sertifika Sahibi</div>
                  <div className="mt-2 text-lg font-bold text-slate-900">{certificate?.recipient?.name || '-'}</div>
                </div>
                <div className="rounded-3xl bg-[#fff8f5] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-400">Sertifika No</div>
                  <div className="mt-2 break-all text-base font-bold text-slate-900">{certificate?.certificate_no || '-'}</div>
                </div>
                <div className="rounded-3xl bg-[#fff8f5] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-400">Veriliş Tarihi</div>
                  <div className="mt-2 text-base font-bold text-slate-900">{certificate?.issued_at_label || '-'}</div>
                </div>
              </div>

              <div className="mt-8 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const nextPath = `${window.location.pathname.replace(/\/+$/, '')}/pdf`
                    window.history.pushState({}, '', nextPath)
                    window.dispatchEvent(new PopStateEvent('popstate'))
                  }}
                  className="inline-flex items-center justify-center rounded-2xl bg-[#A34A38] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#8f3f2f]"
                >
                  PDF Olarak Aç
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center justify-center rounded-2xl border border-[#ead7d1] bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-[#fff8f5]"
                >
                  Doğrulamayı Yenile
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-[32px] border border-[#efdfd8] bg-white shadow-[0_30px_80px_rgba(163,74,56,0.08)]">
              {certificate?.public_file_url ? (
                <iframe
                  title="Duyona Sertifika Önizleme"
                  src={certificate.public_file_url}
                  className="h-[78vh] min-h-[720px] w-full bg-white"
                />
              ) : (
                <div className="flex h-[78vh] min-h-[720px] items-center justify-center px-8 text-center text-slate-500">
                  Sertifika PDF önizlemesi şu anda yüklenemiyor.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function PublicCertificatePdfPage({ onBack }) {
  const match = window.location.pathname.match(/^\/sertifika\/([^/]+)\/([^/]+)\/pdf\/?$/)
  const certificateId = match?.[1] || ''
  const signature = match?.[2] || ''
  const pdfUrl = certificateId && signature
    ? `${API_BASE_URL}/certificates/${encodeURIComponent(certificateId)}/public-download/${encodeURIComponent(signature)}`
    : null

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#fff7f4_0%,#ffffff_42%,#fffaf7_100%)] text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-full border border-[#ead7d1] bg-white px-4 py-2 text-sm font-semibold text-[#A34A38] shadow-sm transition hover:border-[#A34A38]/30 hover:bg-[#fff7f4]"
          >
            <span aria-hidden="true">←</span>
            Sertifika Ekranına Dön
          </button>
          <div className="rounded-full bg-[#fff1eb] px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#A34A38]">
            PDF Sertifika
          </div>
        </div>

        <div className="flex-1 overflow-hidden rounded-[32px] border border-[#efdfd8] bg-white shadow-[0_30px_80px_rgba(163,74,56,0.08)]">
          {pdfUrl ? (
            <iframe
              title="Duyona Sertifika PDF"
              src={pdfUrl}
              className="h-[calc(100vh-128px)] min-h-[820px] w-full bg-white"
            />
          ) : (
            <div className="flex h-[calc(100vh-128px)] items-center justify-center px-8 text-center text-slate-500">
              Sertifika PDF bağlantısı oluşturulamadı.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function App() {
  const getPublicPage = () => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/'
    if (path === '/gizlilik-sozlesmesi') return 'privacy'
    if (/^\/sertifika\/[^/]+\/[^/]+\/pdf$/i.test(path)) return 'certificate-pdf'
    if (/^\/sertifika\/[^/]+\/[^/]+$/i.test(path)) return 'certificate'
    if (window.location.hash === '#404') return '404'
    return 'home'
  }

  const [authModal, setAuthModal] = useState({ open: false, view: 'login', role: 'user' })
  const [loggedInRole, setLoggedInRole] = useState(() => {
    const token = localStorage.getItem('@duyona_token')
    const user = localStorage.getItem('@duyona_user')
    if (token && user) {
      try {
        const u = JSON.parse(user)
        const roleMap = { admin: 'admin', psychologist: 'psikolog', room_manager: 'masayoneticisi' }
        let role = roleMap[u.role] || null
        if (!role && u.role === 'user' && u.is_room_manager_candidate) {
          role = 'masayoneticisi'
        }
        if (!role && u.role === 'user') role = 'user'
        return role
      } catch { return null }
    }
    return null
  })
  const [blogPost, setBlogPost] = useState(null)
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('@duyona_dark_mode') === 'true')
  const [lang, setLang] = useState(() => localStorage.getItem('@duyona_lang') || 'tr')
  const [page, setPage] = useState(() => getPublicPage())
  const [siteContent, setSiteContent] = useState(null)

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/site-content`)
        if (res.ok) {
          const json = await res.json()
          if (json?.content?.landing) setSiteContent(json.content.landing)
        }
      } catch (e) { console.error('Site content fetch:', e) }
    })()
  }, [])

  // Refresh user data when tab becomes visible (e.g. after admin approval)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return
      const token = localStorage.getItem('@duyona_token')
      if (!token || !loggedInRole) return
      apiFetch(`${API_BASE_URL}/me`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' },
      }).then(r => r.json()).then(u => {
        localStorage.setItem('@duyona_user', JSON.stringify(u))
        const roleMap = { admin: 'admin', psychologist: 'psikolog', room_manager: 'masayoneticisi' }
        let role = roleMap[u.role] || null
        if (!role && u.role === 'user' && u.is_room_manager_candidate) role = 'masayoneticisi'
        if (!role && u.role === 'user') role = 'user'
        if (role && role !== loggedInRole) setLoggedInRole(role)
      }).catch((e) => { console.error('Visibility refresh hatası:', e) })
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [loggedInRole])

  useEffect(() => {
    const syncPage = () => setPage(getPublicPage())
    window.addEventListener('hashchange', syncPage)
    window.addEventListener('popstate', syncPage)
    return () => {
      window.removeEventListener('hashchange', syncPage)
      window.removeEventListener('popstate', syncPage)
    }
  }, [])

  useEffect(() => {
    localStorage.setItem('@duyona_dark_mode', darkMode ? 'true' : 'false')
  }, [darkMode])

  useEffect(() => {
    localStorage.setItem('@duyona_lang', lang)
  }, [lang])

  // Giriş yapılmışsa canlı mesaj/görüntü kütüphanelerini şimdi yükle (ana sayfa ziyaretçisi indirmez)
  const [realtimeHazir, setRealtimeHazir] = useState(false)
  const [realtimeHata, setRealtimeHata] = useState(false)
  useEffect(() => {
    if (!loggedInRole) return
    let iptal = false
    setRealtimeHata(false)
    Promise.all([loadRealtimeLibs(), yuklePaneller()]).then(() => { if (!iptal) setRealtimeHazir(true) }).catch((e) => { console.error(e); if (!iptal) setRealtimeHata(true) })
    return () => { iptal = true }
  }, [loggedInRole])

  const goHome = () => {
    window.history.pushState({}, '', '/')
    setPage('home')
  }

  if (loggedInRole && !realtimeHazir) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-cream text-gray-600">
        {realtimeHata ? (
          <>
            <p className="text-sm">Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.</p>
            <button onClick={() => window.location.reload()} className="px-5 py-2 rounded-full bg-primary text-white text-sm cursor-pointer">Yenile</button>
          </>
        ) : (
          <div className="w-8 h-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
        )}
      </div>
    )
  }

  if (loggedInRole) {
    const doLogout = () => {
      const token = localStorage.getItem('@duyona_token')
      if (token) {
        apiFetch(`${API_BASE_URL}/logout`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' },
        }).catch((e) => { console.error('Logout hatası:', e) })
      }
      localStorage.removeItem('@duyona_token')
      localStorage.removeItem('@duyona_refresh_token')
      localStorage.removeItem('@duyona_user')
      setLoggedInRole(null)
    }
    return (
      <div className="min-h-screen overflow-x-hidden">
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-cream"><div className="w-8 h-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" /></div>}>
          {loggedInRole === 'user'
            ? <UserPanel onLogout={doLogout} />
            : <Dashboard role={loggedInRole} onLogout={doLogout} />}
        </Suspense>
      </div>
    )
  }

  if (page === '404') {
    return (
      <LangContext.Provider value={lang}>
      <DarkModeContext.Provider value={darkMode}>
        <div className={`min-h-screen overflow-x-hidden${darkMode ? ' dark' : ''}`}>
          <NotFound onGoHome={goHome} />
        </div>
      </DarkModeContext.Provider>
      </LangContext.Provider>
    )
  }

  if (page === 'privacy') {
    return (
      <LangContext.Provider value={lang}>
      <DarkModeContext.Provider value={darkMode}>
        <div className={`min-h-screen overflow-x-hidden${darkMode ? ' dark' : ''}`}>
          <PrivacyPolicyPage onGoHome={goHome} />
        </div>
      </DarkModeContext.Provider>
      </LangContext.Provider>
    )
  }

  if (page === 'certificate') {
    return (
      <LangContext.Provider value={lang}>
      <DarkModeContext.Provider value={darkMode}>
        <div className={`min-h-screen overflow-x-hidden${darkMode ? ' dark' : ''}`}>
          <PublicCertificatePage onGoHome={goHome} />
        </div>
      </DarkModeContext.Provider>
      </LangContext.Provider>
    )
  }

  if (page === 'certificate-pdf') {
    return (
      <LangContext.Provider value={lang}>
      <DarkModeContext.Provider value={darkMode}>
        <div className={`min-h-screen overflow-x-hidden${darkMode ? ' dark' : ''}`}>
          <PublicCertificatePdfPage
            onBack={() => {
              const nextPath = window.location.pathname.replace(/\/pdf\/?$/, '')
              window.history.pushState({}, '', nextPath)
              window.dispatchEvent(new PopStateEvent('popstate'))
            }}
          />
        </div>
      </DarkModeContext.Provider>
      </LangContext.Provider>
    )
  }

  return (
    <SiteContentContext.Provider value={siteContent}>
    <LangContext.Provider value={lang}>
    <DarkModeContext.Provider value={darkMode}>
    <div className={`min-h-screen overflow-x-hidden${darkMode ? ' dark' : ''}`}>
      <Navbar
        onLogin={() => setAuthModal({ open: true, view: 'login' })}
        onRegister={() => setAuthModal({ open: true, view: 'register' })}
        onBlogClick={(post) => setBlogPost(post)}
        onToggleDark={() => setDarkMode(d => !d)}
        lang={lang}
        onToggleLang={() => setLang(l => l === 'tr' ? 'en' : 'tr')}
      />
      <Hero />
      <HowItWorks />
      <Footer
        onPsikolog={() => setAuthModal({ open: true, view: 'register', role: 'psikolog' })}
        onYonetici={() => setAuthModal({ open: true, view: 'register', role: 'yonetici' })}
      />
      <AuthModal
        isOpen={authModal.open}
        initialView={authModal.view}
        initialRole={authModal.role}
        onClose={() => setAuthModal({ open: false, view: 'login', role: 'user' })}
        onLoginSuccess={(role) => { setLoggedInRole(role); setAuthModal({ open: false, view: 'login', role: 'user' }) }}
      />
      <BackToTop />
      <StickyDownloadBar />
      <CookieBanner />
      {blogPost && <BlogModal post={blogPost} onClose={() => setBlogPost(null)} />}
    </div>
    </DarkModeContext.Provider>
    </LangContext.Provider>
    </SiteContentContext.Provider>
  )
}

export default App
