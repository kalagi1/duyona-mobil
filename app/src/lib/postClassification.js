const normalizeTagList = (rawTags) => {
  if (Array.isArray(rawTags)) {
    return rawTags.map((item) => String(item || "").trim()).filter(Boolean);
  }

  if (typeof rawTags === "string") {
    const source = String(rawTags).trim();
    if (!source) return [];
    if (source.startsWith("[")) {
      try {
        const parsed = JSON.parse(source);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => String(item || "").trim()).filter(Boolean);
        }
      } catch {
        // fall through
      }
    }
    return source
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
};

export const resolvePostContentType = (post) => {
  const explicitCandidates = [
    post?.text_category,
    post?.post_type,
    post?.content_type,
    post?.type,
    post?.kind,
    post?.category,
    post?.share_type,
  ]
    .map((item) => String(item || "").trim().toLowerCase())
    .filter(Boolean);

  const tags = normalizeTagList(post?.tags).map((item) => item.toLowerCase());
  const typedTag = tags.find((item) => item.startsWith("tur:"));
  const tagType = typedTag ? typedTag.replace(/^tur:/, "").trim() : "";
  const normalizedCaption = String(post?.caption || "").toLowerCase();
  const firstLine = normalizedCaption
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)[0] || "";

  const media = Array.isArray(post?.media) ? post.media : [];
  const hasAudioMedia =
    Boolean(post?.music_path || post?.audio_path || post?.voice_path) ||
    media.some((item) => {
      const type = String(item?.type || item?.mime_type || item?.content_type || "").toLowerCase();
      return (
        type.startsWith("audio") ||
        type.includes("mpeg") ||
        type.includes("mp3") ||
        type.includes("wav") ||
        type.includes("aac") ||
        type.includes("m4a")
      );
    });

  if (
    explicitCandidates.some((item) => item.includes("audio") || item.includes("ses")) ||
    tagType === "audio" ||
    hasAudioMedia
  ) {
    return "audio";
  }

  if (
    explicitCandidates.some(
      (item) => item.includes("poem") || item.includes("şiir") || item.includes("siir")
    ) ||
    tagType === "poem" ||
    tagType.includes("şiir") ||
    tagType.includes("siir") ||
    firstLine.includes("[şiir]") ||
    firstLine.includes("[siir]")
  ) {
    return "poem";
  }

  if (
    explicitCandidates.some((item) => item.includes("book") || item.includes("kitap")) ||
    tagType === "book" ||
    tagType.includes("kitap")
  ) {
    return "book";
  }

  if (
    explicitCandidates.some(
      (item) => item.includes("thought") || item.includes("düşünce") || item.includes("dusunce")
    ) ||
    tagType === "thought" ||
    tagType.includes("düşünce") ||
    tagType.includes("dusunce")
  ) {
    return "thought";
  }

  if (media.length === 0) {
    return "thought";
  }

  return "post";
};

export const isBookNotePost = (post) => resolvePostContentType(post) === "book";

export const isThoughtStylePost = (post) => {
  const type = resolvePostContentType(post);
  return type === "thought" || type === "poem" || type === "book" || type === "audio";
};

export const getPostCategoryLabel = (post) => {
  const type = resolvePostContentType(post);
  switch (type) {
    case "poem":
      return "Şiirler";
    case "book":
      return "Kitap Notları";
    case "audio":
      return "Ses";
    case "thought":
      return "Düşünceler";
    default:
      return "Gönderiler";
  }
};

export const formatQuotedThoughtText = (text, postOrType) => {
  const raw = String(text || "");
  if (!raw.trim()) return "";

  const resolvedType =
    typeof postOrType === "string" ? postOrType : resolvePostContentType(postOrType);

  if (resolvedType !== "thought") {
    return raw;
  }

  const alreadyWrapped =
    (raw.startsWith("“") && raw.endsWith("”")) ||
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"));
  if (alreadyWrapped) {
    return raw;
  }

  return `“${raw}”`;
};
