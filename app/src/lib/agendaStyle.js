// Admin > Gundemler'de secilen gorsel yerlesimi ve sayfa stilini guvenle okur.
// Alan yoksa ya da gecersizse eski gorunum (ustte tam genislik, cift cizgi) kullanilir.
export const AGENDA_ACCENT = { terra: "#A34A38", navy: "#1F3A5F", green: "#3F6B4F", plum: "#6B3E63", ink: "#1F1B17" };
const LAYOUTS = ["top", "bottom", "side", "inline"];
const SIZES = ["small", "medium", "full"];
const SIDES = ["left", "right"];
const RULES = ["double", "wavy", "fade", "dotted", "dashed", "infinity", "ornament", "stars", "moon", "lotus", "bird", "none"];
const RULE_COLORS = ["ink", "accent", "gray"];
const TEXT_SIZES = { small: 13, normal: 14, large: 16 };
const LINE_RATIOS = { tight: 1.4, normal: 1.64, airy: 1.9 };
export const IMAGE_WIDTH = { small: 38, medium: 66, full: 100 };
export const SIDE_IMAGE_WIDTH = { small: 38, medium: 50, full: 50 };
const MAX_IMAGES = 4;

const pick = (value, list, fallback) => (list.includes(value) ? value : fallback);

export function agendaStyleOf(agenda) {
  const raw = agenda && typeof agenda.agenda_style === "object" && agenda.agenda_style ? agenda.agenda_style : {};
  const accent = AGENDA_ACCENT[raw.accent] ? raw.accent : "terra";
  const textSize = pick(raw.text_size, Object.keys(TEXT_SIZES), "normal");
  const lineHeight = pick(raw.line_height, Object.keys(LINE_RATIOS), "normal");
  const fontSize = TEXT_SIZES[textSize];
  return {
    ruleStyle: pick(raw.rule_style, RULES, "double"),
    ruleColor: pick(raw.rule_color, RULE_COLORS, "ink"),
    accent: AGENDA_ACCENT[accent],
    dropCap: raw.drop_cap === true,
    fontSize,
    lineHeight: Math.round(fontSize * LINE_RATIOS[lineHeight]),
  };
}

function cleanImage(raw, defaults) {
  if (!raw || typeof raw.src !== "string" || !raw.src) return null;
  const layout = pick(raw.layout, LAYOUTS, defaults.layout);
  let size = pick(raw.size, SIZES, defaults.size);
  if (layout === "side" && size === "full") size = "medium";
  return {
    src: raw.src,
    layout,
    size,
    side: pick(raw.side, SIDES, "right"),
    caption: typeof raw.caption === "string" ? raw.caption.trim().slice(0, 160) : "",
  };
}

// Ana gorsel + ek gorseller, gorunum sirasiyla (en cok 4).
export function agendaImagesOf(agenda) {
  if (!agenda) return [];
  const list = [];
  if (agenda.image) {
    const main = cleanImage({ src: agenda.image, layout: agenda.image_layout, size: agenda.image_size, side: agenda.image_side, caption: agenda.image_caption }, { layout: "top", size: "full" });
    if (main) list.push(main);
  }
  if (Array.isArray(agenda.images_extra)) {
    for (const extra of agenda.images_extra) {
      const img = cleanImage(extra, { layout: "bottom", size: "medium" });
      if (img) list.push(img);
    }
  }
  return list.slice(0, MAX_IMAGES);
}

// "Metnin icinde" yerlesimi: gorsel metnin ortasina girer.
export function splitForInlineImage(paragraphs) {
  if (paragraphs.length >= 2) {
    const k = Math.ceil(paragraphs.length / 2);
    return [paragraphs.slice(0, k), paragraphs.slice(k)];
  }
  const single = paragraphs[0] || "";
  const sentences = single.split(/(?<=[.!?…])\s+/).filter(Boolean);
  if (sentences.length >= 2) {
    const k = Math.ceil(sentences.length / 2);
    return [[sentences.slice(0, k).join(" ")], [sentences.slice(k).join(" ")]];
  }
  const words = single.split(/\s+/).filter(Boolean);
  if (words.length >= 6) {
    const k = Math.ceil(words.length / 2);
    return [[words.slice(0, k).join(" ")], [words.slice(k).join(" ")]];
  }
  return [paragraphs, []];
}

export function agendaParagraphs(description) {
  return String(description || "").replace(/\r\n?/g, "\n").split(/\n\s*\n|\n(?![ \t]*[-•*] )/).map(t => t.trim()).filter(Boolean);
}
