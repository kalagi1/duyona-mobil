// Kitap notu paylasimi icin yardimcilar: Google Books arama + tur eslestirme
// + meta cozumleme. (Eski Duyona prototipinden port.)

export const KITAP_TURLERI = [
  "Roman",
  "Şiir",
  "Öykü",
  "Deneme",
  "Kişisel Gelişim",
  "Psikoloji",
  "Felsefe",
  "Biyografi",
  "Polisiye",
  "Tarih",
  "Fantastik",
  "Bilim Kurgu",
  "Diğer",
];

const TUR_MAP = [
  [["fiction", "roman", "novel", "literary"], "Roman"],
  [["poetry", "şiir", "poem"], "Şiir"],
  [["short stor", "öykü", "hikaye", "story"], "Öykü"],
  [["essay", "deneme"], "Deneme"],
  [["self-help", "personal development", "kişisel gelişim"], "Kişisel Gelişim"],
  [["psychology", "psikoloji", "mental"], "Psikoloji"],
  [["philosophy", "felsefe"], "Felsefe"],
  [["biography", "autobiography", "memoir", "biyografi"], "Biyografi"],
  [["detective", "crime", "mystery", "thriller", "polisiye"], "Polisiye"],
  [["history", "historical", "tarih"], "Tarih"],
  [["fantasy", "fantastik"], "Fantastik"],
  [["science fiction", "sci-fi", "bilim kurgu"], "Bilim Kurgu"],
];

// Open Library - anahtarsiz, kota derdi yok (Google Books keyless API 429 veriyor).
export async function searchBooks(query) {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  try {
    const res = await fetch(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=6&fields=key,title,author_name,cover_i,subject,first_publish_year`,
    );
    const data = await res.json();
    const docs = Array.isArray(data?.docs) ? data.docs : [];
    return docs
      .map((doc) => ({
        id: String(doc?.key || ""),
        title: String(doc?.title || "").trim(),
        authors: Array.isArray(doc?.author_name) ? doc.author_name : [],
        thumbnail: doc?.cover_i
          ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
          : "",
        category: Array.isArray(doc?.subject)
          ? doc.subject.slice(0, 8).join(" | ").toLowerCase()
          : "",
        year: doc?.first_publish_year || null,
      }))
      .filter((b) => b.id && b.title);
  } catch {
    return [];
  }
}

export function mapGenre(categoryLower) {
  const cat = String(categoryLower || "").toLowerCase();
  if (!cat) return "";
  const matched = TUR_MAP.find(([keys]) => keys.some((kw) => cat.includes(kw)));
  return matched ? matched[1] : "";
}

// Open Library'de tur bilgisi zaten arama sonucundaki `subject`ten geliyor;
// ayrica bir istek gerekmiyor. Geriye uyumluluk icin no-op birakildi.
export async function fetchBookGenre() {
  return "";
}

// Meta -> normalize edilmis kitap bilgisi
export function parseBookMeta(layout) {
  const b = (layout && typeof layout === "object" && layout.book) || null;
  if (!b || typeof b !== "object") return null;
  const rating = Number(b.rating);
  return {
    cover: String(b.cover || "").trim() || null,
    author: String(b.author || "").trim(),
    genre: String(b.genre || "").trim(),
    rating: Number.isFinite(rating) ? Math.max(0, Math.min(5, rating)) : 0,
    status:
      b.status === "okuyor" || b.status === "bitti" ? b.status : null,
    noteMode: b.noteMode === "tam" ? "tam" : "onizleme",
    isQuote: b.isQuote === true || b.isQuote === 1 || b.isQuote === "1",
    isSpoiler: b.isSpoiler === true || b.isSpoiler === 1 || b.isSpoiler === "1",
    summary: String(b.summary || "").trim(),
  };
}
