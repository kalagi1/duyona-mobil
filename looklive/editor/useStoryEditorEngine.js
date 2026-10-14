import { useCallback, useMemo, useReducer } from "react";
import {
  clamp01,
  storyStickerAbsoluteFromRelative,
  storyStickerRelativeFromAbsolute,
} from "../../../components/stories/storyLayout";
import {
  createEmptyStoryEditorState,
  createOverlayId,
  storyEditorReducer,
} from "./storyEditorCore";

const DEFAULT_LOCATION_SIZE = { width: 160, height: 44 };
const DEFAULT_LINK_SIZE = { width: 220, height: 40 };

const collectMentionsFromTextPayload = (textPayload) => {
  const mentionSet = new Set();
  const mentionMeta = [];
  (Array.isArray(textPayload) ? textPayload : []).forEach((item) => {
    const text = String(item?.text || "");
    const matches = text.match(/@([A-Za-z0-9._]+)/g) || [];
    matches.forEach((match) => {
      const handle = String(match || "")
        .replace(/^@/, "")
        .trim()
        .toLowerCase();
      if (!handle || mentionSet.has(handle)) return;
      mentionSet.add(handle);
    });
    const rawMeta = Array.isArray(item?.style?.mentionsMeta) ? item.style.mentionsMeta : [];
    rawMeta.forEach((meta) => {
      const handle = String(meta?.handle || "")
        .replace(/^@/, "")
        .trim()
        .toLowerCase();
      if (!handle) return;
      mentionMeta.push({
        ...meta,
        handle,
      });
      mentionSet.add(handle);
    });
  });
  return {
    mentions: Array.from(mentionSet),
    mentionMeta,
  };
};

const resolveUpdater = (previous, next) =>
  typeof next === "function" ? next(previous) : next;

const normalizePosition = ({ x, y, fallbackX = 0.5, fallbackY = 0.5 }) => ({
  x: clamp01(Number.isFinite(Number(x)) ? Number(x) : fallbackX),
  y: clamp01(Number.isFinite(Number(y)) ? Number(y) : fallbackY),
});

const absoluteFromOverlay = (overlay, imageRect, size, fallbackX, fallbackY) =>
  storyStickerAbsoluteFromRelative({
    sticker: {
      x: overlay?.position?.x,
      y: overlay?.position?.y,
      coordinateSpace: "image_rect",
      anchor: overlay?.meta?.anchor || "top_left",
      size,
    },
    imageRect,
    size,
    fallbackX,
    fallbackY,
  });

const normalizedFromAbsolute = ({ x, y, size, imageRect, anchor = "top_left" }) =>
  storyStickerRelativeFromAbsolute({
    x,
    y,
    size,
    imageRect,
    anchor,
  });

const legacyTextStickerToOverlay = (item, imageRect, headerHeight) => {
  const fallbackX = 16;
  const fallbackY = headerHeight + 120;
  const isRelative =
    String(item?.coordinateSpace || item?.style?.coordinateSpace || "").toLowerCase() === "image_rect" &&
    Number(item?.x) <= 1 &&
    Number(item?.y) <= 1;
  const relative = isRelative
    ? { x: clamp01(item?.x), y: clamp01(item?.y) }
    : normalizedFromAbsolute({
        x: item?.x ?? fallbackX,
        y: item?.y ?? fallbackY,
        size: item?.size || { width: 0, height: 0 },
        imageRect,
        anchor: "top_left",
      });

  return {
    id: item?.id || createOverlayId("text"),
    type: "text",
    position: relative,
    scale: Number(item?.scale || 1) || 1,
    rotation: Number(item?.rotation || 0) || 0,
    zIndex: Number(item?.zIndex || 0) || 10,
    meta: {
      anchor: "top_left",
      text: item?.text || "",
      style: { ...(item?.style || {}) },
      size: item?.size || null,
    },
  };
};

const overlayToLegacyTextSticker = (overlay, imageRect, headerHeight) => {
  const size = overlay?.meta?.size || { width: 0, height: 0 };
  const absolute = absoluteFromOverlay(overlay, imageRect, size, 16, headerHeight + 120);
  return {
    id: overlay.id,
    text: overlay?.meta?.text || "",
    x: absolute.x,
    y: absolute.y,
    scale: overlay?.scale || 1,
    rotation: overlay?.rotation || 0,
    zIndex: overlay?.zIndex || 10,
    size,
    style: { ...(overlay?.meta?.style || {}) },
  };
};

const legacyLocationToOverlay = (item, imageRect) => {
  if (!item) return null;
  const size = item?.size || DEFAULT_LOCATION_SIZE;
  const isRelative =
    String(item?.coordinateSpace || item?.style?.coordinateSpace || "").toLowerCase() === "image_rect" &&
    Number(item?.x) <= 1 &&
    Number(item?.y) <= 1;
  const relative = isRelative
    ? normalizePosition({ x: item?.x, y: item?.y, fallbackX: 0.5, fallbackY: 0.18 })
    : normalizedFromAbsolute({
        x: item?.x,
        y: item?.y,
        size,
        imageRect,
        anchor: "center",
      });

  return {
    id: item?.overlayId || item?.id || createOverlayId("location"),
    type: "location",
    position: relative,
    scale: Number(item?.scale || 1) || 1,
    rotation: Number(item?.rotation || 0) || 0,
    zIndex: Number(item?.zIndex || 0) || 20,
    meta: {
      anchor: "center",
      size,
      location: {
        id: item?.id || item?.target_id || null,
        name: item?.title || item?.location?.name || "",
        lat: item?.location?.lat ?? null,
        lng: item?.location?.lng ?? null,
      },
      mode: item?.mode || item?.style?.mode || "black_fill",
    },
  };
};

const overlayToLegacyLocation = (overlay, imageRect) => {
  if (!overlay) return null;
  const size = overlay?.meta?.size || DEFAULT_LOCATION_SIZE;
  const absolute = absoluteFromOverlay(overlay, imageRect, size, 0, 0);
  return {
    overlayId: overlay.id,
    id: overlay?.meta?.location?.id || null,
    title: overlay?.meta?.location?.name || "",
    x: absolute.x,
    y: absolute.y,
    scale: overlay?.scale || 1,
    rotation: overlay?.rotation || 0,
    zIndex: overlay?.zIndex || 20,
    size,
    mode: overlay?.meta?.mode || "black_fill",
    anchor: "center",
    coordinateSpace: "image_rect",
  };
};

const legacyLinkToOverlay = (item, imageRect, headerHeight) => {
  if (!item?.url) return null;
  const size = item?.size || DEFAULT_LINK_SIZE;
  const isRelative =
    String(item?.coordinateSpace || item?.style?.coordinateSpace || "").toLowerCase() === "image_rect" &&
    Number(item?.x) <= 1 &&
    Number(item?.y) <= 1;
  const relative = isRelative
    ? normalizePosition({ x: item?.x, y: item?.y, fallbackX: 0.5, fallbackY: 0.14 })
    : normalizedFromAbsolute({
        x: item?.x ?? 16,
        y: item?.y ?? headerHeight + 40,
        size,
        imageRect,
        anchor: "center",
      });

  return {
    id: item?.overlayId || createOverlayId("link"),
    type: "link",
    position: relative,
    scale: Number(item?.scale || 1) || 1,
    rotation: Number(item?.rotation || 0) || 0,
    zIndex: Number(item?.zIndex || 0) || 30,
    meta: {
      anchor: "center",
      size,
      url: item.url,
      label: item.label || "",
      mode: item.mode || "black_fill",
      linkType: item.type || "product",
    },
  };
};

const overlayToLegacyLink = (overlay, imageRect, headerHeight) => {
  if (!overlay) return null;
  const size = overlay?.meta?.size || DEFAULT_LINK_SIZE;
  const absolute = absoluteFromOverlay(overlay, imageRect, size, 16, headerHeight + 40);
  return {
    overlayId: overlay.id,
    url: overlay?.meta?.url || "",
    label: overlay?.meta?.label || "",
    type: overlay?.meta?.linkType || "product",
    x: absolute.x,
    y: absolute.y,
    size,
    mode: overlay?.meta?.mode || "black_fill",
  };
};

const normalizeLegacyPaths = (paths, imageRect) =>
  (Array.isArray(paths) ? paths : []).map((path) => ({
    ...path,
    points: Array.isArray(path?.points)
      ? path.points.map((point) => ({
          x: clamp01((Number(point?.x || 0) - imageRect.offsetX) / Math.max(1, imageRect.width)),
          y: clamp01((Number(point?.y || 0) - imageRect.offsetY) / Math.max(1, imageRect.height)),
        }))
      : [],
  }));

const denormalizeLegacyPaths = (paths, imageRect) =>
  (Array.isArray(paths) ? paths : []).map((path) => ({
    ...path,
    points: Array.isArray(path?.points)
      ? path.points.map((point) => ({
          x: imageRect.offsetX + clamp01(point?.x) * imageRect.width,
          y: imageRect.offsetY + clamp01(point?.y) * imageRect.height,
        }))
      : path?.points,
  }));

const legacyDrawPathsToOverlay = (paths, imageRect, extras = {}) => {
  const normalized = normalizeLegacyPaths(paths, imageRect);

  return {
    id: "drawing-overlay",
    type: "drawing",
    position: { x: 0.5, y: 0.5 },
    scale: 1,
    rotation: 0,
    zIndex: 5,
    meta: {
      paths: normalized,
      eraserPaths: normalizeLegacyPaths(extras?.eraserPaths, imageRect),
      history: Array.isArray(extras?.history)
        ? extras.history.map((item) => ({
            id: item?.id || null,
            type: item?.type || "draw",
          }))
        : [],
    },
  };
};

const overlayToLegacyDrawPaths = (overlay, imageRect) =>
  denormalizeLegacyPaths(overlay?.meta?.paths, imageRect);

const overlayToLegacyEraserPaths = (overlay, imageRect) =>
  denormalizeLegacyPaths(overlay?.meta?.eraserPaths, imageRect);

const overlayToLegacyDrawHistory = (overlay) =>
  Array.isArray(overlay?.meta?.history)
    ? overlay.meta.history.map((item) => ({
        id: item?.id || null,
        type: item?.type || "draw",
      }))
    : [];

export default function useStoryEditorEngine({ imageRect, headerHeight = 0 }) {
  const [state, dispatch] = useReducer(storyEditorReducer, undefined, createEmptyStoryEditorState);

  const media = useMemo(() => {
    if (!state.media) return null;
    return {
      uri: state.media.uri,
      width: state.media.width ?? null,
      height: state.media.height ?? null,
      type: state.media.type,
      source: state.media.source || "gallery",
    };
  }, [state.media]);

  const fitMode = state.media?.fitMode || null;
  const selectedFilterKey = state.media?.filterKey || "normal";

  const textStickers = useMemo(
    () =>
      state.overlays
        .filter((overlay) => overlay?.type === "text")
        .sort((a, b) => Number(a?.zIndex || 0) - Number(b?.zIndex || 0))
        .map((overlay) => overlayToLegacyTextSticker(overlay, imageRect, headerHeight)),
    [headerHeight, imageRect, state.overlays]
  );

  const locationSticker = useMemo(() => {
    const overlay = state.overlays.find((item) => item?.type === "location");
    return overlayToLegacyLocation(overlay, imageRect);
  }, [imageRect, state.overlays]);

  const linkSticker = useMemo(() => {
    const overlay = state.overlays.find((item) => item?.type === "link");
    return overlayToLegacyLink(overlay, imageRect, headerHeight);
  }, [headerHeight, imageRect, state.overlays]);

  const drawPaths = useMemo(() => {
    const overlay = state.overlays.find((item) => item?.type === "drawing");
    return overlayToLegacyDrawPaths(overlay, imageRect);
  }, [imageRect, state.overlays]);

  const erasePaths = useMemo(() => {
    const overlay = state.overlays.find((item) => item?.type === "drawing");
    return overlayToLegacyEraserPaths(overlay, imageRect);
  }, [imageRect, state.overlays]);

  const drawHistory = useMemo(() => {
    const overlay = state.overlays.find((item) => item?.type === "drawing");
    return overlayToLegacyDrawHistory(overlay);
  }, [state.overlays]);

  const setMedia = useCallback((next) => {
    const resolved = resolveUpdater(media, next);
    dispatch({
      type: "SET_MEDIA",
      payload: resolved
        ? {
            uri: resolved.uri,
            width: resolved.width ?? null,
            height: resolved.height ?? null,
            type: resolved.type,
            source: resolved.source || "gallery",
            fitMode: fitMode || null,
            filterKey: selectedFilterKey || "normal",
          }
        : null,
    });
  }, [fitMode, media, selectedFilterKey]);

  const setFitMode = useCallback((next) => {
    const resolved = resolveUpdater(fitMode, next);
    dispatch({
      type: "PATCH_MEDIA",
      payload: { fitMode: resolved || null },
    });
  }, [fitMode]);

  const setSelectedFilterKey = useCallback((next) => {
    const resolved = resolveUpdater(selectedFilterKey, next);
    dispatch({
      type: "PATCH_MEDIA",
      payload: { filterKey: resolved || "normal" },
    });
  }, [selectedFilterKey]);

  const setTextStickers = useCallback((next) => {
    const resolved = resolveUpdater(textStickers, next) || [];
    dispatch({
      type: "REPLACE_OVERLAYS_OF_TYPE",
      overlayType: "text",
      payload: resolved.map((item, index) => ({
        ...legacyTextStickerToOverlay(item, imageRect, headerHeight),
        zIndex: Number(item?.zIndex || 0) || 10 + index,
      })),
    });
  }, [headerHeight, imageRect, textStickers]);

  const setLocationSticker = useCallback((next) => {
    const resolved = resolveUpdater(locationSticker, next);
    dispatch({
      type: "REPLACE_OVERLAYS_OF_TYPE",
      overlayType: "location",
      payload: resolved ? [legacyLocationToOverlay(resolved, imageRect)] : [],
    });
  }, [imageRect, locationSticker]);

  const setLinkSticker = useCallback((next) => {
    const resolved = resolveUpdater(linkSticker, next);
    dispatch({
      type: "REPLACE_OVERLAYS_OF_TYPE",
      overlayType: "link",
      payload: resolved ? [legacyLinkToOverlay(resolved, imageRect, headerHeight)] : [],
    });
  }, [headerHeight, imageRect, linkSticker]);

  const setDrawPaths = useCallback((next) => {
    const resolved = resolveUpdater(drawPaths, next) || [];
    const currentOverlay = state.overlays.find((item) => item?.type === "drawing");
    dispatch({
      type: "REPLACE_OVERLAYS_OF_TYPE",
      overlayType: "drawing",
      payload:
        resolved.length || currentOverlay?.meta?.eraserPaths?.length || currentOverlay?.meta?.history?.length
          ? [
              legacyDrawPathsToOverlay(resolved, imageRect, {
                eraserPaths: overlayToLegacyEraserPaths(currentOverlay, imageRect),
                history: overlayToLegacyDrawHistory(currentOverlay),
              }),
            ]
          : [],
    });
  }, [drawPaths, imageRect, state.overlays]);

  const setErasePaths = useCallback((next) => {
    const resolved = resolveUpdater(erasePaths, next) || [];
    const currentOverlay = state.overlays.find((item) => item?.type === "drawing");
    const currentDrawPaths = overlayToLegacyDrawPaths(currentOverlay, imageRect);
    const currentHistory = overlayToLegacyDrawHistory(currentOverlay);
    dispatch({
      type: "REPLACE_OVERLAYS_OF_TYPE",
      overlayType: "drawing",
      payload:
        currentDrawPaths.length || resolved.length || currentHistory.length
          ? [
              legacyDrawPathsToOverlay(currentDrawPaths, imageRect, {
                eraserPaths: resolved,
                history: currentHistory,
              }),
            ]
          : [],
    });
  }, [erasePaths, imageRect, state.overlays]);

  const setDrawHistory = useCallback((next) => {
    const resolved = resolveUpdater(drawHistory, next) || [];
    const currentOverlay = state.overlays.find((item) => item?.type === "drawing");
    const currentDrawPaths = overlayToLegacyDrawPaths(currentOverlay, imageRect);
    const currentErasePaths = overlayToLegacyEraserPaths(currentOverlay, imageRect);
    dispatch({
      type: "REPLACE_OVERLAYS_OF_TYPE",
      overlayType: "drawing",
      payload:
        currentDrawPaths.length || currentErasePaths.length || resolved.length
          ? [
              legacyDrawPathsToOverlay(currentDrawPaths, imageRect, {
                eraserPaths: currentErasePaths,
                history: resolved,
              }),
            ]
          : [],
    });
  }, [drawHistory, imageRect, state.overlays]);

  const buildEditorPayload = useCallback(() => ({
    media: state.media ? { ...state.media } : null,
    overlays: Array.isArray(state.overlays)
      ? state.overlays.map((overlay) => ({
          ...overlay,
          position: overlay?.position ? { ...overlay.position } : { x: 0.5, y: 0.5 },
          meta: overlay?.meta ? JSON.parse(JSON.stringify(overlay.meta)) : undefined,
        }))
      : [],
    selectedOverlayId: state.selectedOverlayId || null,
  }), [state.media, state.overlays, state.selectedOverlayId]);

  const buildSubmissionPayload = useCallback(() => {
    const locationSize = locationSticker?.size || DEFAULT_LOCATION_SIZE;
    const locationPayload = locationSticker
      ? (() => {
          const relative = storyStickerRelativeFromAbsolute({
            x: Number(locationSticker?.x || 0),
            y: Number(locationSticker?.y || 0),
            size: locationSize,
            imageRect,
            anchor: "center",
          });
          return {
            target_type: "mall",
            target_id: locationSticker.id,
            title: locationSticker.title,
            x: relative?.x ?? 0.5,
            y: relative?.y ?? 0.18,
            style: {
              mode: locationSticker.mode,
              anchor: "center",
              coordinateSpace: "image_rect",
            },
          };
        })()
      : null;

    const textPayload = textStickers.length
      ? textStickers.map((item) => ({
          text: item.text,
          x: clamp01((Number(item?.x || 0) - imageRect.offsetX) / Math.max(1, imageRect.width)),
          y: clamp01((Number(item?.y || 0) - imageRect.offsetY) / Math.max(1, imageRect.height)),
          style: {
            ...(item?.style || {}),
            anchor: "top_left",
            coordinateSpace: "image_rect",
          },
        }))
      : null;

    const linkPayload = linkSticker?.url
      ? {
          url: linkSticker.url,
          label: String(linkSticker?.label || "").trim() || null,
          x: clamp01(
            (Number(linkSticker?.x || 0) +
              (linkSticker?.size?.width || DEFAULT_LINK_SIZE.width) / 2 -
              imageRect.offsetX) /
              Math.max(1, imageRect.width)
          ),
          y: clamp01(
            (Number(linkSticker?.y || 0) +
              (linkSticker?.size?.height || DEFAULT_LINK_SIZE.height) / 2 -
              imageRect.offsetY) /
              Math.max(1, imageRect.height)
          ),
          mode: String(linkSticker?.mode || "black_fill"),
          style: {
            mode: String(linkSticker?.mode || "black_fill"),
            anchor: "center",
            coordinateSpace: "image_rect",
          },
        }
      : null;

    return {
      fitMode: fitMode || null,
      filterKey: selectedFilterKey || "normal",
      locationSticker: locationPayload,
      textSticker: textPayload,
      linkSticker: linkPayload,
      mentions: collectMentionsFromTextPayload(textPayload),
    };
  }, [fitMode, imageRect, linkSticker, locationSticker, selectedFilterKey, textStickers]);

  const setSelectedOverlayId = useCallback((id) => {
    dispatch({ type: "SET_SELECTED_OVERLAY", payload: id });
  }, []);

  const bringOverlayToFront = useCallback((id) => {
    dispatch({ type: "BRING_TO_FRONT", payload: id });
  }, []);

  const undo = useCallback(() => dispatch({ type: "UNDO" }), []);
  const redo = useCallback(() => dispatch({ type: "REDO" }), []);

  return {
    state,
    media,
    setMedia,
    fitMode,
    setFitMode,
    selectedFilterKey,
    setSelectedFilterKey,
    textStickers,
    setTextStickers,
    locationSticker,
    setLocationSticker,
    linkSticker,
    setLinkSticker,
    drawPaths,
    setDrawPaths,
    erasePaths,
    setErasePaths,
    drawHistory,
    setDrawHistory,
    selectedOverlayId: state.selectedOverlayId,
    setSelectedOverlayId,
    bringOverlayToFront,
    canUndo: state.history.past.length > 0,
    canRedo: state.history.future.length > 0,
    undo,
    redo,
    buildEditorPayload,
    buildSubmissionPayload,
  };
}
