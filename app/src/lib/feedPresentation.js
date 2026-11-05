import { resolvePostContentType } from "./postClassification.js";
import { parseTextPostCaption } from "./textPostLayout.js";
export const formatAudioClock = (value) => {
  const total = Math.max(0, Math.floor(Number(value || 0) || 0));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min}:${String(sec).padStart(2, "0")}`;
};

export const resolvePostAudioTitle = (post) => {
  const directCandidates = [
    post?.title,
    post?.audio_title,
    post?.music_title,
    post?.voice_title,
    post?.sound_title,
    post?.music?.title,
    post?.audio?.title,
  ];
  const direct = directCandidates.find((value) => String(value || "").trim().length > 0);
  if (direct) return String(direct).trim();

  const captionLines = String(post?.caption || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (!captionLines.length) return "Sesli gönderi";

  const first = captionLines[0];
  const second = captionLines[1];
  if (/^\[[^\]]+\]$/.test(first) && second) return second;
  if (first.toLowerCase() === "ses kaydı paylaşıldı." && second) return second;
  return first;
};

export const resolveDisplayCaption = (post, hasPostAudio, audioTitle) => {
  const parsedCaption = parseTextPostCaption(post?.caption);
  const rawCaption = String(parsedCaption?.text || "").trim();
  if (!rawCaption) return "";

  // Siir/kitap notu: satir kirilimlari ve kitalar arasi bosluklar ANLAMLI -
  // her satiri paragraf yapip cift bosluk vermiyoruz, orijinal yapi korunuyor.
  const contentType = resolvePostContentType(post);
  if ((contentType === "poem" || contentType === "book") && !hasPostAudio) {
    return rawCaption
      .split("\n")
      .filter((line) => !/^\s*\[[^\]]+\]\s*$/.test(line))
      .join("\n")
      .trim();
  }

  const lines = rawCaption
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^\[[^\]]+\]$/.test(line))
  if (!hasPostAudio) return lines.join("\n").trim();

  const normalizedTitle = String(audioTitle || "").trim().toLowerCase();
  return lines
    .filter((line) => line.toLowerCase() !== "ses kaydı paylaşıldı.")
    .filter((line) => line.toLowerCase() !== "ses kaydi paylasildi.")
    .filter((line) => (normalizedTitle ? line.toLowerCase() !== normalizedTitle : true))
    .join("\n")
    .trim();
};

export const extractTrailingHashtagInfo = (captionText = "") => {
  const rawText = String(captionText || "").trim();
  if (!rawText) return { body: "", tags: [] };

  const trailingMatch = rawText.match(/(?:\n|\s)+(#[\p{L}\p{N}_]+(?:\s+#[\p{L}\p{N}_]+)*)\s*$/u);
  if (!trailingMatch) return { body: rawText, tags: [] };

  const trailingBlock = String(trailingMatch[1] || "").trim();
  const tags = trailingBlock.split(/\s+/).filter((item) => /^#[\p{L}\p{N}_]+$/u.test(item));
  if (!tags.length) return { body: rawText, tags: [] };

  return {
    body: rawText.slice(0, trailingMatch.index).trim(),
    tags,
  };
};

export const extractSpecialPostParts = (post, fallbackCaption) => {
  const title = String(post?.title || "").trim();
  const contentType = resolvePostContentType(post);
  const preserveBlankLines = contentType === "poem" || contentType === "book";
  // Siir/kitap notunda bos satirlari KORU (kita boslugu anlamli).
  const lines = String(fallbackCaption || "")
    .split("\n")
    .map((line) => preserveBlankLines ? line : line.trim())
    .filter((line) => preserveBlankLines || Boolean(line));

  const sourceLine = lines.find((line) => line.toLowerCase().startsWith("kaynak:"));
  const source = sourceLine ? sourceLine.replace(/^kaynak:\s*/i, "").trim() : "";
  const titleFallback =
    title || (contentType === "poem" || contentType === "book" ? "" : lines[0] || "");
  const contentLines = lines.filter((line, index) => {
    const normalizedLine = String(line || "").trim().toLowerCase();
    const normalizedSource = String(source || "").trim().toLowerCase();
    if (line === sourceLine) return false;
    if (index === 0 && titleFallback && normalizedLine === titleFallback.toLowerCase()) return false;
    if (normalizedSource && normalizedLine === normalizedSource) return false;
    return true;
  });

  if (title) {
    return {
      title,
      source,
      body: contentLines.join("\n").trim(),
    };
  }

  if (contentType === "book") {
    return {
      title: "",
      source,
      body: contentLines.join("\n").trim(),
    };
  }

  if (contentType === "poem") {
    return {
      title: title || "",
      source,
      body: contentLines.join("\n").trim(),
    };
  }

  return {
    title: contentLines[0] || "",
    source,
    body: contentLines.slice(1).join("\n").trim(),
  };
};

