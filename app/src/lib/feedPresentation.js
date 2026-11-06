import { resolvePostContentType } from "./postClassification.js";
import { parseTextPostCaption, readTextPostContent } from "./textPostLayout.js";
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
  const content = readTextPostContent(parsedCaption);
  if (content) return content.body;
  const rawCaption = String(parsedCaption?.text || "");
  if (!rawCaption.trim()) return "";

  // Legacy generated category labels occupy only the first header block.
  // Bracketed lines in the body belong to the author.
  const withoutCategory = rawCaption.replace(/^\[(?:Şiir|Siir|Kitap Notu|Düşünce|Dusunce|Ses Kaydı)\]\r?\n(?:\r?\n)?/i, "");
  if (!hasPostAudio) return withoutCategory;
  const lines = withoutCategory.split("\n");

  const normalizedTitle = String(audioTitle || "").trim().toLowerCase();
  return lines
    .filter((line) => line.toLowerCase() !== "ses kaydı paylaşıldı.")
    .filter((line) => line.toLowerCase() !== "ses kaydi paylasildi.")
    .filter((line) => (normalizedTitle ? line.toLowerCase() !== normalizedTitle : true))
    .join("\n")
    .trim();
};

export const extractTrailingHashtagInfo = (captionText = "") => {
  const rawText = String(captionText || "");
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
  const structured = readTextPostContent(parseTextPostCaption(post?.caption));
  if (structured) return structured;
  const title = String(post?.title || "").trim();
  const contentType = resolvePostContentType(post);
  if (contentType === "poem" || contentType === "book") {
    let body = String(fallbackCaption || "");
    // Consume only generated header blocks; never filter matching body lines.
    if (title && body.startsWith(`${title}\n\n`)) body = body.slice(title.length + 2);
    const sourceHeader = body.match(/^Kaynak: ([^\r\n]+)\r?\n\r?\n/i);
    const source = sourceHeader ? sourceHeader[1].trim() : "";
    if (sourceHeader) body = body.slice(sourceHeader[0].length);
    return { title, source, body };
  }
  const contentLines = String(fallbackCaption || "").split("\n");
  const source = "";

  return {
    title: contentLines[0] || "",
    source,
    body: contentLines.slice(1).join("\n").trim(),
  };
};

