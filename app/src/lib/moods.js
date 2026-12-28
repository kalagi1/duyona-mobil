// Ruh hali tonlari: light -> color -> deep, gokyuzu gibi acik renkten koyuya gecer.
// support: secilince sohbet ve uzman dugmeleri de gosterilir.
export const MOODS = [
  { key: "great", label: "Harika", lower: "harika", desc: "Enerjik, keyifli ve parlak", light: "#F3D3CF", color: "#DFA0A2", deep: "#C47C86", reply: "Ne güzel bir gün. Tadını çıkar." },
  { key: "good", label: "İyi", lower: "iyi", desc: "Dengede ve huzurlu", light: "#D6E0EA", color: "#9DB4CB", deep: "#7391B0", reply: "Bugünden güzel bir iz kaldı." },
  { key: "calm", label: "Sakin", lower: "sakin", desc: "Yumuşak ve dingin", light: "#DCE5D8", color: "#A6BDA3", deep: "#7E9C80", reply: "Bu sakinlik sana iyi gelsin." },
  { key: "tired", label: "Yorgun", lower: "yorgun", desc: "Dinlenmeye ihtiyaç var", light: "#F1E4C8", color: "#DCC08A", deep: "#C2A062", reply: "Bugün biraz dinlenmeyi hak ettin." },
  { key: "anxious", label: "Kaygılı", lower: "kaygılı", desc: "Zihin yoğun ve gergin", light: "#F3D6C2", color: "#DBA27C", deep: "#C07E58", reply: "Kafan dolu bir gün olmuş. İçinde tutmaman güzel. İstersen birileriyle konuşabilirsin.", support: true },
  { key: "low", label: "Üzgün", lower: "üzgün", desc: "İçine kapanık ve ağır", light: "#DDD5E6", color: "#AE9FC4", deep: "#8A7AA6", reply: "Zor bir gün olmuş. İçinde tutmaman güzel. İstersen birileriyle konuşabilirsin.", support: true },
];

export const MOOD_MAP = MOODS.reduce((acc, item, index) => {
  acc[item.key] = { ...item, index };
  return acc;
}, {});

// Kureyi kaydirirken gelen sira. Bir puan sirasi degildir; ortadan baslar.
export const PICK_ORDER = ["low", "anxious", "tired", "calm", "good", "great"].map((key) => MOOD_MAP[key]);
export const PICK_START = 3;

// Kayitlardaki duygulari sayar: coktan aza, esitlikte sabit sirayla.
export function countMoods(entries) {
  const counts = new Map();
  entries.forEach((entry) => {
    if (MOOD_MAP[entry.moodKey]) counts.set(entry.moodKey, (counts.get(entry.moodKey) || 0) + 1);
  });
  return [...counts.entries()]
    .map(([key, count]) => ({ mood: MOOD_MAP[key], count }))
    .sort((a, b) => b.count - a.count || a.mood.index - b.mood.index);
}

// Kurenin icinde hafifce gorunen onceki gunler: son 30 gunun en baskin uc duygusu.
// Yakin gunler daha agir basar (yaklasik bir haftalik azalma).
export function recentMoods(entries, exceptDate, now = Date.now()) {
  const weights = new Map();
  entries.forEach((entry) => {
    const age = (now - new Date(`${entry.date}T12:00:00`).getTime()) / 86400000;
    if (!MOOD_MAP[entry.moodKey] || entry.date === exceptDate || age > 30) return;
    weights.set(entry.moodKey, (weights.get(entry.moodKey) || 0) + Math.exp(-Math.max(0, age) / 7));
  });
  return [...weights.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([key]) => MOOD_MAP[key]);
}

export function streakText(streak, hasToday, total) {
  if (!streak) return "Bugün başlayabilirsin";
  if (streak > 1) return `${streak} gündür yazıyorsun`;
  if (!hasToday) return "Dün yazdın";
  return total > 1 ? "Bugün yeniden başladın" : "Bugün başladın";
}
