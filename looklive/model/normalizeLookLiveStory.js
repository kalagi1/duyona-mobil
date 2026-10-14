import {
  extractStoryMediaUrls,
  normalizeMediaUrl,
} from "../../../utils/storyMedia";

function parseMaybeJson(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  if (typeof value !== "string") return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function normalizeStickerList(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((item) => parseMaybeJson(item) || item).filter(Boolean);
  }
  const parsed = parseMaybeJson(value);
  if (Array.isArray(parsed)) return parsed.filter(Boolean);
  return parsed ? [parsed] : [];
}

function firstFilled(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== "");
}

function numberOrDefault(value, fallback) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

export function parseStoryStickerPayload(value) {
  return normalizeStickerList(value);
}

function normalizeLocationSticker(story) {
  const parsed =
    parseMaybeJson(story?.location_sticker) ||
    parseMaybeJson(story?.locationSticker) ||
    null;

  const rawLocation = parsed || story?.location || null;
  const raw =
    rawLocation && typeof rawLocation === "object"
      ? rawLocation
      : rawLocation
        ? { title: String(rawLocation) }
        : null;

  const targetId = firstFilled(
    raw?.target_id,
    raw?.targetId,
    raw?.business_id,
    raw?.businessId,
    raw?.mall_id,
    raw?.mallId,
    raw?.mall?.id,
    raw?.business?.id,
    raw?.location?.target_id,
    raw?.location?.id,
    story?.business_id,
    story?.businessId,
    story?.mall_id,
    story?.mallId
  );
  const title = firstFilled(
    raw?.title,
    raw?.name,
    raw?.label,
    raw?.mall_name,
    raw?.mallName,
    raw?.business_name,
    raw?.businessName,
    raw?.location_name,
    raw?.locationName,
    raw?.mall?.business_name,
    raw?.mall?.name,
    raw?.business?.business_name,
    raw?.business?.name,
    story?.mall_name,
    story?.mallName,
    story?.business_name,
    story?.businessName,
    story?.location_name,
    story?.locationName
  );

  if (!raw && !targetId && !title) return null;

  const x = numberOrDefault(firstFilled(raw?.x, raw?.position?.x), 0.5);
  const y = numberOrDefault(firstFilled(raw?.y, raw?.position?.y), 0.26);

  return {
    ...(raw && typeof raw === "object" ? raw : {}),
    id: firstFilled(raw?.id, targetId, `location-${story?.id || story?.story_id || "story"}`),
    target_id: targetId,
    business_id: firstFilled(raw?.business_id, raw?.businessId, targetId),
    mall_id: firstFilled(raw?.mall_id, raw?.mallId, targetId),
    target_type: firstFilled(raw?.target_type, raw?.targetType, "mall"),
    title: title || "Konum",
    x,
    y,
    position: {
      x,
      y,
    },
    mode: firstFilled(raw?.mode, raw?.style?.mode, "dark"),
    style: raw?.style || {},
  };
}

export function normalizeStoryLocationSticker(story) {
  return normalizeLocationSticker(story);
}

function normalizeLinkSticker(story) {
  const raw =
    parseMaybeJson(story?.link_sticker) ||
    parseMaybeJson(story?.linkSticker) ||
    story?.linkStickerData ||
    story?.links?.[0] ||
    null;

  if (!raw) return null;

  const link = typeof raw === "object" ? raw : { url: String(raw) };
  const nestedLink = link?.link && typeof link.link === "object" ? link.link : {};
  const url = firstFilled(
    link?.url,
    link?.link_url,
    link?.linkUrl,
    link?.target_url,
    link?.targetUrl,
    nestedLink?.url,
    nestedLink?.link_url,
    nestedLink?.target_url,
    story?.link_url,
    story?.linkUrl,
    story?.target_url,
    story?.targetUrl
  );

  if (!url) return null;

  const label = firstFilled(
    link?.label,
    link?.title,
    link?.name,
    nestedLink?.label,
    nestedLink?.title,
    story?.link_label,
    story?.linkLabel
  );

  const x = numberOrDefault(firstFilled(link?.x, link?.position?.x), 0.5);
  const y = numberOrDefault(firstFilled(link?.y, link?.position?.y), 0.2);

  return {
    ...link,
    url: String(url),
    label,
    x,
    y,
    position: {
      x,
      y,
    },
    mode: firstFilled(link?.mode, link?.style?.mode, "black_fill"),
    style: link?.style || {},
  };
}

export function normalizeStoryLinkSticker(story) {
  return normalizeLinkSticker(story);
}

function normalizeOverlayList(story) {
  const raw =
    parseMaybeJson(story?.overlays) ||
    parseMaybeJson(story?.overlay_payload) ||
    story?.overlay_payload ||
    story?.overlays ||
    null;

  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map((overlay, index) => {
      if (!overlay || typeof overlay !== "object") return null;
      return {
        ...overlay,
        id: overlay?.id || `overlay-${index}`,
        x: Number(overlay?.x ?? overlay?.position?.x ?? 0.5) || 0.5,
        y: Number(overlay?.y ?? overlay?.position?.y ?? 0.5) || 0.5,
        position: overlay?.position
          ? {
              x: Number(overlay.position.x ?? overlay?.x ?? 0.5) || 0.5,
              y: Number(overlay.position.y ?? overlay?.y ?? 0.5) || 0.5,
            }
          : {
              x: Number(overlay?.x ?? 0.5) || 0.5,
              y: Number(overlay?.y ?? 0.5) || 0.5,
            },
        scale: Number(overlay?.scale || 1) || 1,
        rotation: Number(overlay?.rotation || 0) || 0,
        zIndex: Number(overlay?.zIndex || 0) || 0,
        width: Number(overlay?.width || 0) || undefined,
        height: Number(overlay?.height || 0) || undefined,
        backgroundColor:
          overlay?.backgroundColor ||
          overlay?.background_color ||
          overlay?.style?.backgroundColor ||
          overlay?.meta?.backgroundColor ||
          undefined,
      };
    })
    .filter(Boolean)
    .sort((a, b) => Number(a?.zIndex || 0) - Number(b?.zIndex || 0));
}

export function normalizeStoryTextStickers(story) {
  return normalizeStickerList(
    story?.text_sticker ??
      story?.textSticker ??
      story?.textStickerData ??
      story?.text_stickers
  );
}

export function collectStoryMentionMeta(story) {
  const stickers = normalizeStoryTextStickers(story);
  return stickers.flatMap((sticker) =>
    Array.isArray(sticker?.style?.mentionsMeta) ? sticker.style.mentionsMeta : []
  );
}

export function normalizeLookLiveStory(story, group, index = 0) {
  if (!story) return null;
  const mediaCandidates = extractStoryMediaUrls(story).map(normalizeMediaUrl).filter(Boolean);
  const mediaUrl =
    normalizeMediaUrl(story?.mediaUrl) ||
    normalizeMediaUrl(story?.media_url) ||
    normalizeMediaUrl(story?.previewUrl) ||
    normalizeMediaUrl(story?.preview_url) ||
    normalizeMediaUrl(story?.thumbnailUrl) ||
    normalizeMediaUrl(story?.thumbnail_url) ||
    normalizeMediaUrl(story?.url) ||
    mediaCandidates[0] ||
    normalizeMediaUrl(group?.images?.[index]) ||
    null;
  const type = String(
    story?.type || story?.media_type || story?.mediaType || ""
  ).toLowerCase();
  const overlays = normalizeOverlayList(story);

  return {
    ...story,
    id:
      story?.id ||
      story?.story_id ||
      `${group?.user?.id || group?.id || "group"}:${index}:${mediaUrl || "media"}`,
    media_url: mediaUrl,
    mediaUrl: mediaUrl,
    thumbnail_url:
      normalizeMediaUrl(story?.thumbnail_url) ||
      normalizeMediaUrl(story?.thumbnailUrl) ||
      normalizeMediaUrl(story?.preview_url) ||
      normalizeMediaUrl(story?.previewUrl) ||
      mediaCandidates.find((candidate) => candidate !== mediaUrl) ||
      mediaUrl,
    thumbnailUrl:
      normalizeMediaUrl(story?.thumbnailUrl) ||
      normalizeMediaUrl(story?.thumbnail_url) ||
      normalizeMediaUrl(story?.previewUrl) ||
      normalizeMediaUrl(story?.preview_url) ||
      mediaCandidates.find((candidate) => candidate !== mediaUrl) ||
      mediaUrl,
    mediaType:
      type.includes("video") || /\.(mp4|mov|m4v|webm|m3u8)$/i.test(mediaUrl || "")
        ? "video"
        : "image",
    fitMode:
      story?.media?.[0]?.fit_mode ||
      story?.fit_mode ||
      story?.media_fit_mode ||
      "cover",
    mediaScale:
      Number(
        story?.media_scale ??
          story?.mediaScale ??
          story?.media?.[0]?.scale ??
          story?.media?.scale ??
          1
      ) || 1,
    mediaRotation:
      Number(
        story?.media_rotation ??
          story?.mediaRotation ??
          story?.media?.[0]?.rotation ??
          story?.media?.rotation ??
          0
      ) || 0,
    overlays,
    location: normalizeLocationSticker(story),
    text_stickers: normalizeStoryTextStickers(story),
    link_sticker: normalizeLinkSticker(story),
    mentionMeta: collectStoryMentionMeta(story),
  };
}

export function normalizeLookLiveGroup(group) {
  if (!group) return null;
  const rawStories = Array.isArray(group?.stories) ? group.stories : [];
  const seen = new Set();
  const stories = rawStories
    .map((story, index) => normalizeLookLiveStory(story, group, index))
    .filter((story) => {
      if (!story) return false;
      const key = String(story.id);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  return {
    ...group,
    stories,
    storyCount: stories.length,
    images: stories.map((story) => story.media_url).filter(Boolean),
  };
}
