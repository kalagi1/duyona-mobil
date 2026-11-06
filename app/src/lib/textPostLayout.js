export const TEXT_POST_META_MARKER = "__DUYONA_TEXT_POST_META__=";

export const DEFAULT_TEXT_POST_LAYOUT = {
  color: "#FFFFFF",
  bgColor: "#000000",
  canvasBgColor: "#1F2937",
  mode: "plain",
  align: "center",
  fontSize: 34,
  preset: "neo",
  fontFamily: undefined,
  fontWeight: undefined,
  fontStyle: undefined,
  letterSpacing: undefined,
};

const cleanNumber = (value, fallback) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const normalizeLayout = (raw = {}) => ({
  color: raw?.color || DEFAULT_TEXT_POST_LAYOUT.color,
  bgColor: raw?.bgColor || DEFAULT_TEXT_POST_LAYOUT.bgColor,
  canvasBgColor: raw?.canvasBgColor || raw?.bg || DEFAULT_TEXT_POST_LAYOUT.canvasBgColor,
  mode: raw?.mode || DEFAULT_TEXT_POST_LAYOUT.mode,
  align: raw?.align || DEFAULT_TEXT_POST_LAYOUT.align,
  fontSize: cleanNumber(raw?.fontSize, DEFAULT_TEXT_POST_LAYOUT.fontSize),
  ...(raw?.lineHeight != null ? { lineHeight: cleanNumber(raw.lineHeight, 32) } : {}),
  preset: raw?.preset || DEFAULT_TEXT_POST_LAYOUT.preset,
  fontFamily: raw?.fontFamily || undefined,
  fontWeight: raw?.fontWeight || undefined,
  fontStyle: raw?.fontStyle || undefined,
  letterSpacing:
    raw?.letterSpacing != null ? cleanNumber(raw.letterSpacing, 0) : undefined,
  // Generated headers are separate from the author's exact body text.
  ...(raw?.contentHeader && typeof raw.contentHeader === "object"
    ? { contentHeader: raw.contentHeader } : {}),
  // Kitap notu ek alanlari (kapak/tur/puan/durum/alinti/spoiler) - oldugu gibi tasinir
  ...(raw?.book && typeof raw.book === "object" ? { book: raw.book } : {}),
});

export const appendTextPostLayoutMeta = (visibleText = "", layout = DEFAULT_TEXT_POST_LAYOUT) => {
  const text = String(visibleText || "");
  if (!text.trim()) return "";
  const compact = encodeURIComponent(JSON.stringify(normalizeLayout(layout)));
  return [text, `${TEXT_POST_META_MARKER}${compact}`].join("\n\n");
};

export const parseTextPostCaption = (rawCaption) => {
  const caption = String(rawCaption || "");
  const markerIndex = caption.lastIndexOf(TEXT_POST_META_MARKER);
  if (markerIndex < 0) {
    return {
      text: caption,
      layout: null,
    };
  }

  // Remove only the separator appended by appendTextPostLayoutMeta.
  const beforeMeta = caption.slice(0, markerIndex);
  const visible = beforeMeta.endsWith("\n\n") ? beforeMeta.slice(0, -2) : beforeMeta;
  const encoded = caption.slice(markerIndex + TEXT_POST_META_MARKER.length).trim();
  if (!encoded) {
    return { text: visible, layout: null };
  }

  try {
    const parsed = JSON.parse(decodeURIComponent(encoded));
    return {
      text: visible,
      layout: normalizeLayout(parsed),
    };
  } catch {
    return {
      text: visible,
      layout: null,
    };
  }
};

export const buildTextPostCaption = ({ category, title = "", source = "", body = "", layout }) => {
  const labels = { thought: "Düşünce", poem: "Şiir", book: "Kitap Notu" };
  const heading = [];
  if (category !== "book") heading.push(`[${labels[category] || labels.thought}]`);
  const hasHeading = category === "poem" || category === "book";
  const cleanTitle = hasHeading ? title.trim() : "";
  const cleanSource = hasHeading ? source.trim() : "";
  if (cleanTitle) heading.push(cleanTitle);
  if (cleanSource) heading.push(`Kaynak: ${cleanSource}`);
  const prefix = heading.length ? `${heading.join("\n\n")}\n\n` : "";
  return appendTextPostLayoutMeta(prefix + body, {
    ...layout,
    contentHeader: { bodyOffset: prefix.length, title: cleanTitle, source: cleanSource },
  });
};

export const readTextPostContent = (parsedCaption) => {
  const header = parsedCaption?.layout?.contentHeader;
  const text = parsedCaption?.text || "";
  if (!header || !Number.isInteger(header.bodyOffset) || header.bodyOffset < 0 || header.bodyOffset > text.length) return null;
  return { title: String(header.title || ""), source: String(header.source || ""), body: text.slice(header.bodyOffset) };
};

export const buildTextPostLayoutAppearance = (layout = DEFAULT_TEXT_POST_LAYOUT) => {
  const resolved = normalizeLayout(layout);
  const isFilled = resolved.mode === "bg";
  const isOutline = resolved.mode === "outline";
  const cardBackground = isFilled
    ? resolved.canvasBgColor || "#F6F1EF"
    : isOutline
      ? "#FFF8F4"
      : resolved.canvasBgColor || "#FFF8F4";

  const textColor = isFilled ? "#111111" : resolved.color || "#FFFFFF";
  const bubbleStyle = isFilled
    ? {
        backgroundColor: resolved.bgColor || "rgba(255,255,255,0.92)",
        borderWidth: 0,
        paddingHorizontal: 16,
        paddingVertical: 10,
      }
    : isOutline
      ? {
          backgroundColor: "rgba(0,0,0,0.08)",
          borderWidth: 1,
          borderColor: "rgba(255,255,255,0.28)",
          paddingHorizontal: 16,
          paddingVertical: 10,
        }
      : {
          paddingHorizontal: 4,
          paddingVertical: 2,
        };

  const alignSelf =
    resolved.align === "right"
      ? "flex-end"
      : resolved.align === "center"
        ? "center"
        : "flex-start";

  return {
    cardStyle: {
      backgroundColor: cardBackground,
    },
    bubbleStyle: {
      ...bubbleStyle,
      alignSelf,
      maxWidth: "100%",
      borderRadius: 22,
    },
    textStyle: {
      color: textColor,
      textAlign: resolved.align || "center",
      fontSize: Math.max(18, cleanNumber(resolved.fontSize, 34)),
      lineHeight: resolved.lineHeight ?? Math.max(24, cleanNumber(resolved.fontSize, 34) + 10),
      fontFamily: resolved.fontFamily || undefined,
      fontWeight: resolved.fontWeight || undefined,
      fontStyle: resolved.fontStyle || undefined,
      letterSpacing: resolved.letterSpacing ?? undefined,
      ...(isOutline
        ? {
            textShadowColor: "rgba(0,0,0,0.22)",
            textShadowOffset: { width: 0, height: 1 },
            textShadowRadius: 2,
          }
        : {}),
    },
    layout: resolved,
  };
};
