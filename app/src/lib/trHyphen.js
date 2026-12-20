// Turkce hecelere gore "gizli tire" (U+00AD) ekler. Satira sigmayan uzun kelime
// bu noktalardan tireyle bolunur; iki yana yasli metinde kelime araligi acilmaz.
const SHY = "\u00AD";
const VOWELS = "aeıioöuüAEIİOÖUÜ";
const isVowel = c => VOWELS.includes(c);

function syllables(word) {
  const letters = Array.from(word);
  const vowelIdx = [];
  letters.forEach((c, i) => { if (isVowel(c)) vowelIdx.push(i); });
  if (vowelIdx.length < 2) return [word];
  const cuts = [];
  for (let k = 0; k < vowelIdx.length - 1; k++) {
    const a = vowelIdx[k];
    const between = vowelIdx[k + 1] - a - 1;
    // iki ses arasinda tek unsuz varsa ondan once, cok varsa ilkinden sonra bol
    cuts.push(between <= 1 ? a + 1 : a + 2);
  }
  const parts = [];
  let start = 0;
  cuts.forEach(c => { parts.push(letters.slice(start, c).join("")); start = c; });
  parts.push(letters.slice(start).join(""));
  return parts;
}

export function trHyphenate(text) {
  return String(text ?? "").replace(/[A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]{5,}/g, (word, offset, all) => {
    // Cumle ortasinda buyuk harfle baslayan kelime ozel addir (Dusgun gibi), bolunmez.
    const before = all.slice(0, offset).trimEnd();
    if (word[0] !== word[0].toLocaleLowerCase("tr") && before && !/[.!?…:]$/.test(before)) return word;
    const parts = syllables(word);
    if (parts.length < 2) return word;
    let out = "";
    let sinceBreak = 0;
    parts.forEach((part, i) => {
      const remaining = Array.from(parts.slice(i).join("")).length;
      // her iki yanda en az 2 harf kalsin
      if (i > 0 && sinceBreak >= 2 && remaining >= 2) { out += SHY; sinceBreak = 0; }
      out += part;
      sinceBreak += Array.from(part).length;
    });
    return out;
  });
}
