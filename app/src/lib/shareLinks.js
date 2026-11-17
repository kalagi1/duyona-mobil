const SHARE_ORIGIN = "https://api.duyona.com";
const SHARE_PATH = "/public/share";
const NUMERIC_ID = /^[1-9][0-9]{0,18}$/;
const ROOM_ID = /^[a-zA-Z0-9_-]{1,128}$/;
const MEDIA_INDEX = /^(0|[1-9][0-9]{0,4})$/;

export function normalizeShareParams(kind, id, media, index) {
  const identifier = typeof id === "number" || typeof id === "string" ? String(id) : "";
  const valid = kind === "room"
    ? ROOM_ID.test(identifier)
    : (kind === "post" || kind === "profile") && NUMERIC_ID.test(identifier);
  if (!valid || identifier !== identifier.trim()) return null;

  const params = { kind, id: identifier };
  if (kind === "post" && (media === "image" || media === "video")) {
    const mediaIndex = typeof index === "number" || typeof index === "string" ? String(index).trim() : "";
    params.media = media;
    params.media_index = MEDIA_INDEX.test(mediaIndex) ? mediaIndex : "0";
  }
  return params;
}

export function contentShareUrl(kind, id, media) {
  const params = normalizeShareParams(kind, id, media?.kind, media?.index);
  if (!params) return null;
  const query = params.media ? `?media=${params.media}&media_index=${params.media_index}` : "";
  return `${SHARE_ORIGIN}${SHARE_PATH}/${params.kind}/${params.id}${query}`;
}

export function shareDestination({ kind, id, media, media_index }) {
  const params = normalizeShareParams(kind, id, media, media_index);
  if (!params) return null;
  if (params.kind === "room") return { pathname: "/rooms/[id]", params: { id: params.id } };
  if (params.kind === "profile") return { pathname: "/appointment/detail", params: { id: params.id } };

  return {
    pathname: "/post/detail",
    params: {
      id: params.id,
      ...(params.media ? { media: params.media, media_index: params.media_index } : {}),
    },
  };
}

export function sharedContentLoginParams({ kind, id, media, media_index }) {
  return { shareKind: kind, shareId: id, ...(media ? { shareMedia: media, shareMediaIndex: media_index } : {}) };
}

export function sharedContentAfterLogin({ shareKind, shareId, shareMedia, shareMediaIndex }) {
  return shareDestination({ kind: shareKind, id: shareId, media: shareMedia, media_index: shareMediaIndex });
}

export function carrySharedContent(params) {
  const share = normalizeShareParams(params.shareKind, params.shareId, params.shareMedia, params.shareMediaIndex);
  return share ? sharedContentLoginParams(share) : {};
}
