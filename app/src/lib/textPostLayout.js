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
  preset: raw?.preset || DEFAULT_TEXT_POST_LAYOUT.preset,
  fontFamily: raw?.fontFamily || undefined,
  fontWeight: raw?.fontWeight || undefined,
  fontStyle: raw?.fontStyle || undefined,
  letterSpacing:
    raw?.letterSpacing != null ? cleanNumber(raw.letterSpacing, 0) : undefined,
  // Kitap notu ek alanlari (kapak/tur/puan/durum/alinti/spoiler) - oldugu gibi tasinir
  ...(raw?.book && typeof raw.book === "object" ? { book: raw.book } : {}),
});

export const appendTextPostLayoutMeta = (visibleText = "", layout = DEFAULT_TEXT_POST_LAYOUT) => {
  const text = String(visibleText || "").trim();
  if (!text) return "";
  const compact = encodeURIComponent(JSON.stringify(normalizeLayout(layout)));
  return [text, `${TEXT_POST_META_MARKER}${compact}`].join("\n\n");
};

export const parseTextPostCaption = (rawCaption) => {
  const caption = String(rawCaption || "");
  const markerIndex = caption.indexOf(TEXT_POST_META_MARKER);
  if (markerIndex < 0) {
    return {
      text: caption.trim(),
      layout: null,
    };
  }

  const visible = caption.slice(0, markerIndex).trim();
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
      lineHeight: Math.max(24, cleanNumber(resolved.fontSize, 34) + 10),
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
