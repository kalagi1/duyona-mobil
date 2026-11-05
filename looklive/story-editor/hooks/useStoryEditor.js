import { useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Image } from "react-native";
import { Alert } from "../../../app/src/lib/feedback/store";
import { launchImageLibrary } from "react-native-image-picker";

import { MallContext } from "../../../../contexts/MallContext";
import { LocationContext } from "../../../../contexts/LocationContext";
import {
  createEmptyStoryEditorState,
  createOverlayId,
  storyEditorReducer,
} from "../../editor/storyEditorCore";
import exportStoryPayload from "../utils/exportStoryPayload";
import getStoryValidation from "../utils/storyValidation";
import { DEFAULT_STORY_TEXT_PRESET } from "../../../../screens/Story/storyTextFonts";
import { computeContrastColor } from "../../../../screens/Story/editorUtils";
import {
  buildGridMediaItems,
  getDefaultGridTemplateId,
  getGridTemplatesForCount,
} from "./useGridLayout";

const normalizeMall = (mall) => {
  if (!mall) return null;
  const location = mall.location || {};
  const distanceKm = Number(mall.distance_km ?? mall.distanceKm ?? mall._distance);
  return {
    id: String(mall.id),
    name: String(mall.business_name || mall.name || "AVM"),
    slug: mall.slug || undefined,
    city: mall.city || location.city_name || undefined,
    lat: Number(location.latitude ?? mall.lat ?? mall.latitude) || undefined,
    lng: Number(location.longitude ?? mall.lng ?? mall.longitude) || undefined,
    distance_km: Number.isFinite(distanceKm) ? distanceKm : undefined,
    pinLabel: String(mall.business_name || mall.name || "AVM"),
    logo:
      mall.logo_url ||
      mall.avatar_url ||
      mall.avatar?.url ||
      mall.user?.avatar?.url ||
      mall.user?.avatar_url ||
      mall.image_url ||
      mall.image ||
      mall.cover?.url ||
      mall.cover_url ||
      null,
  };
};

const MALL_PIN_VARIANTS = ["midnight", "purple", "gold", "ghost", "blue"];

const normalizeMallPinVariant = (variant) =>
  MALL_PIN_VARIANTS.includes(variant) ? variant : MALL_PIN_VARIANTS[0];

const createDefaultTextPayload = () => ({
  text: "",
  preset: DEFAULT_STORY_TEXT_PRESET.key,
  color: "#FFFFFF",
  align: "left",
  mode: "bg",
  fontSize: 34,
  letterSpacing: DEFAULT_STORY_TEXT_PRESET.style.letterSpacing ?? 0,
  fontWeight: DEFAULT_STORY_TEXT_PRESET.style.fontWeight ?? "normal",
  fontStyle: DEFAULT_STORY_TEXT_PRESET.style.fontStyle ?? "normal",
  fontFamily: DEFAULT_STORY_TEXT_PRESET.style.fontFamily,
  bgColor: "#000000",
  canvasBgEnabled: false,
  canvasBgColor: "#000000",
});

const mapTextPayloadToStyle = (payload = {}) => ({
  color:
    payload.mode === "bg"
      ? computeContrastColor(payload.bgColor || payload.color || "#111827")
      : payload.color || "#FFFFFF",
  fontSize: Number(payload.fontSize) || 34,
  fontFamily: payload.fontFamily || DEFAULT_STORY_TEXT_PRESET.style.fontFamily,
  fontWeight: payload.fontWeight || DEFAULT_STORY_TEXT_PRESET.style.fontWeight || "normal",
  fontStyle: payload.fontStyle || DEFAULT_STORY_TEXT_PRESET.style.fontStyle || "normal",
  letterSpacing: payload.letterSpacing ?? DEFAULT_STORY_TEXT_PRESET.style.letterSpacing ?? 0,
  align: payload.align || "left",
  textAlign: payload.align || "left",
  backgroundMode:
    payload.mode === "bg" ? "solid" : payload.mode === "outline" ? "soft" : "none",
  backgroundColor:
    payload.mode === "bg"
      ? payload.bgColor || payload.color || "#111827"
      : payload.bgColor || payload.backgroundColor || "rgba(17,24,39,0.42)",
  mentions: Array.isArray(payload.mentions) ? payload.mentions : [],
  mentionsMeta: Array.isArray(payload.mentionsMeta) ? payload.mentionsMeta : [],
});

const getRenderedImageSize = (uri) =>
  new Promise((resolve, reject) => {
    if (!uri) {
      reject(new Error("missing-uri"));
      return;
    }
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (error) => reject(error)
    );
  });

export default function useStoryEditor({ initialMedia = null, initialMediaList = [] } = {}) {
  const autoOpenedRef = useRef(false);
  const appliedInitialKeyRef = useRef("");
  const defaultTextPayload = useMemo(() => createDefaultTextPayload(), []);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const normalizedInitialMediaList = useMemo(
    () =>
      buildGridMediaItems(
        Array.isArray(initialMediaList) && initialMediaList.length
          ? initialMediaList
          : initialMedia?.uri
            ? [initialMedia]
            : []
      ),
    [initialMedia, initialMediaList]
  );
  const [editorMode, setEditorMode] = useState(
    normalizedInitialMediaList.length > 1 ? "grid" : "single"
  );
  const [mallQuery, setMallQuery] = useState("");
  const [gridMediaItems, setGridMediaItems] = useState(normalizedInitialMediaList);
  const [gridTemplateId, setGridTemplateId] = useState(
    getDefaultGridTemplateId(normalizedInitialMediaList.length)
  );
  const [state, dispatch] = useReducer(storyEditorReducer, undefined, createEmptyStoryEditorState);
  const { mallList, nearestMall, mallLoading, fetchNextPage } = useContext(MallContext);
  const { refreshCurrentLocation } = useContext(LocationContext);

  const media = state.media;
  const overlays = useMemo(() => state.overlays || [], [state.overlays]);
  const selectedOverlayId = state.selectedOverlayId;
  const selectedMall = state?.mall?.selectedMall || null;
  const mallPinOverlay = overlays.find((item) => item?.type === "mall-pin") || null;
  const drawingOverlay = overlays.find((item) => item?.type === "drawing") || null;
  const textOverlays = overlays.filter((item) => item?.type === "text");
  const linkOverlay = overlays.find((item) => item?.type === "link") || null;
  const selectedOverlay = overlays.find((item) => item?.id === selectedOverlayId) || null;
  const ui = state.ui || { mode: "idle", isSaving: false, isDirty: false };

  const setMedia = useCallback((nextMedia, options = {}) => {
    if (!options?.preserveGrid) {
      setEditorMode("single");
      setGridMediaItems(nextMedia?.uri ? buildGridMediaItems([nextMedia]) : []);
      setGridTemplateId(null);
    }
    dispatch({
      type: "RESET",
      payload: {
        media: nextMedia
          ? {
              uri: nextMedia.uri,
              width: nextMedia.width ?? null,
              height: nextMedia.height ?? null,
              type: nextMedia.type || "image",
              filterKey: nextMedia.filterKey || "normal",
              scale: Number(nextMedia.scale || 1) || 1,
              translateX: Number(nextMedia.translateX || 0) || 0,
              translateY: Number(nextMedia.translateY || 0) || 0,
              rotation: Number(nextMedia.rotation || 0) || 0,
              presentationMode: nextMedia.presentationMode || null,
            }
          : null,
        overlays: [],
        selectedOverlayId: null,
        ui: {
          mode: "idle",
          isSaving: false,
          isDirty: false,
        },
      },
    });
  }, []);

  const pickMedia = useCallback(async () => {
    try {
      const response = await launchImageLibrary({
        mediaType: "mixed",
        selectionLimit: 1,
        quality: 1,
      });
      const asset = response?.assets?.[0];
      if (!asset?.uri) return;
      const mediaType = String(asset.type || "").startsWith("video/") ? "video" : "image";
      setMedia({
        uri: asset.uri,
        width: Number(asset.width) || null,
        height: Number(asset.height) || null,
        duration: Number(asset.duration) || null,
        type: mediaType,
        scale: 1,
        translateX: 0,
        translateY: 0,
        rotation: 0,
      });
    } catch {
      Alert.alert("Hata", "Görsel seçilirken bir sorun oluştu.");
    }
  }, [setMedia]);

  useEffect(() => {
    const singleKey = initialMedia?.uri ? `single:${String(initialMedia.uri)}` : "";
    const gridKey =
      normalizedInitialMediaList.length > 1
        ? `grid:${normalizedInitialMediaList.map((item) => item?.uri || "").join("|")}`
        : "";
    if (normalizedInitialMediaList.length > 1) {
      if (appliedInitialKeyRef.current === gridKey) return;
      appliedInitialKeyRef.current = gridKey;
      setEditorMode("grid");
      setGridMediaItems(normalizedInitialMediaList);
      setGridTemplateId((current) => current || getDefaultGridTemplateId(normalizedInitialMediaList.length));
      setMedia(normalizedInitialMediaList[0], { preserveGrid: true });
      return;
    }
    if (initialMedia?.uri) {
      if (appliedInitialKeyRef.current === singleKey) return;
      appliedInitialKeyRef.current = singleKey;
      setMedia(initialMedia);
      return;
    }
    if (autoOpenedRef.current) return;
    autoOpenedRef.current = true;
    const timer = setTimeout(() => {
      pickMedia();
    }, 60);
    return () => clearTimeout(timer);
  }, [initialMedia, normalizedInitialMediaList, pickMedia, setMedia]);

  useEffect(() => {
    let cancelled = false;
    if (!media?.uri || String(media?.type || "").toLowerCase().startsWith("video")) {
      return undefined;
    }
    const run = async () => {
      try {
        const measured = await getRenderedImageSize(media.uri);
        if (cancelled || !measured?.width || !measured?.height) return;
        const currentWidth = Number(media?.width || 0) || 0;
        const currentHeight = Number(media?.height || 0) || 0;
        if (currentWidth === measured.width && currentHeight === measured.height) return;
        dispatch({
          type: "SYNC_MEDIA",
          payload: {
            width: measured.width,
            height: measured.height,
          },
        });
      } catch {
        // Measured size alınamazsa mevcut metadata ile devam ederiz.
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [media?.height, media?.type, media?.uri, media?.width]);

  const updateGridItem = useCallback((itemId, patch = {}) => {
    if (!itemId) return;
    setGridMediaItems((current) =>
      current.map((item) =>
        item.id === itemId
          ? {
              ...item,
              ...patch,
              scale: patch?.scale == null ? item.scale : Number(patch.scale) || 1,
              translateX:
                patch?.translateX == null ? item.translateX : Number(patch.translateX) || 0,
              translateY:
                patch?.translateY == null ? item.translateY : Number(patch.translateY) || 0,
              rotation:
                patch?.rotation == null ? item.rotation : Number(patch.rotation) || 0,
            }
          : item
      )
    );
  }, []);

  const swapGridItems = useCallback((sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setGridMediaItems((current) => {
      const sourceIndex = current.findIndex((item) => item.id === sourceId);
      const targetIndex = current.findIndex((item) => item.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return current;
      const next = [...current];
      const sourceItem = next[sourceIndex];
      next[sourceIndex] = { ...next[targetIndex], slotIndex: sourceItem.slotIndex };
      next[targetIndex] = { ...sourceItem, slotIndex: next[targetIndex].slotIndex };
      return next;
    });
  }, []);

  const selectGridTemplate = useCallback((templateId) => {
    setGridTemplateId(templateId || getDefaultGridTemplateId(gridMediaItems.length));
    setEditorMode(gridMediaItems.length > 1 ? "grid" : "single");
  }, [gridMediaItems.length]);

  const upsertMallPinOverlay = useCallback((mall) => {
    const safeMall = normalizeMall(mall);
    if (!safeMall?.id) return;
    dispatch({ type: "SET_SELECTED_MALL", payload: safeMall });
    dispatch({
      type: "UPSERT_OVERLAY",
      payload: {
        id: mallPinOverlay?.id || createOverlayId("mall-pin"),
        type: "mall-pin",
        position: mallPinOverlay?.position || { x: 0.5, y: 0.26 },
        scale: Number(mallPinOverlay?.scale || 1) || 1,
        rotation: Number(mallPinOverlay?.rotation || 0) || 0,
        zIndex: Number(mallPinOverlay?.zIndex || 20) || 20,
        mall: safeMall,
        style: {
          variant: normalizeMallPinVariant(mallPinOverlay?.style?.variant),
          accentColor: mallPinOverlay?.style?.accentColor || "#F59E0B",
        },
      },
    });
    dispatch({
      type: "PATCH_UI",
      payload: { mode: "idle" },
    });
  }, [mallPinOverlay]);

  const openMallPicker = useCallback(() => {
    if (!media?.uri) {
      pickMedia();
      return;
    }
    setMallQuery("");
    refreshCurrentLocation?.({ force: true });
    if (typeof fetchNextPage === "function") {
      fetchNextPage({ reset: true, search: "", loadAll: true });
    }
    dispatch({
      type: "PATCH_UI",
      payload: { mode: "mall-picker" },
    });
  }, [fetchNextPage, media?.uri, pickMedia, refreshCurrentLocation]);

  const selectMall = useCallback((mall) => {
    upsertMallPinOverlay(mall);
  }, [upsertMallPinOverlay]);

  const updateMediaTransform = useCallback((patch = {}) => {
    dispatch({
      type: "PATCH_MEDIA",
      payload: {
        scale: patch?.scale == null ? undefined : Number(patch.scale) || 1,
        translateX: patch?.translateX == null ? undefined : Number(patch.translateX) || 0,
        translateY: patch?.translateY == null ? undefined : Number(patch.translateY) || 0,
        rotation: patch?.rotation == null ? undefined : Number(patch.rotation) || 0,
      },
    });
  }, []);

  const addMallPinOverlay = useCallback(() => {
    if (!media?.uri) {
      pickMedia();
      return;
    }
    if (selectedMall?.id) {
      upsertMallPinOverlay(selectedMall);
      return;
    }
    setMallQuery("");
    refreshCurrentLocation?.({ force: true });
    if (typeof fetchNextPage === "function") {
      fetchNextPage({ reset: true, search: "", loadAll: true });
    }
    dispatch({
      type: "PATCH_UI",
      payload: { mode: "mall-picker" },
    });
  }, [fetchNextPage, media?.uri, pickMedia, refreshCurrentLocation, selectedMall, upsertMallPinOverlay]);

  const openTextEditor = useCallback(() => {
    dispatch({
      type: "PATCH_UI",
      payload: { mode: "text-edit" },
    });
  }, []);

  const openDrawEditor = useCallback(() => {
    dispatch({
      type: "PATCH_UI",
      payload: { mode: "drawing" },
    });
  }, []);

  const saveTextOverlay = useCallback(
    (payloadInput) => {
      const safePayload = payloadInput || defaultTextPayload;
      const safeText = String(safePayload.text || "").trim();
      if (!safeText) return false;
      const targetId =
        selectedOverlay?.type === "text" ? selectedOverlay.id : createOverlayId("text");
      dispatch({
        type: "UPSERT_OVERLAY",
        payload: {
          id: targetId,
          type: "text",
          text: safeText,
          position:
            selectedOverlay?.type === "text"
              ? selectedOverlay.position
              : { x: 0.5, y: 0.42 },
          scale: Number(selectedOverlay?.scale || 1) || 1,
          rotation: Number(selectedOverlay?.rotation || 0) || 0,
          width: selectedOverlay?.type === "text" ? selectedOverlay?.width : undefined,
          height: selectedOverlay?.type === "text" ? selectedOverlay?.height : undefined,
          zIndex: Number(selectedOverlay?.zIndex || 30) || 30,
          payload: {
            ...defaultTextPayload,
            ...safePayload,
            text: safeText,
          },
          style: mapTextPayloadToStyle({
            ...defaultTextPayload,
            ...safePayload,
            text: safeText,
          }),
        },
      });
      dispatch({
        type: "PATCH_UI",
        payload: { mode: "idle" },
      });
      return true;
    },
    [defaultTextPayload, selectedOverlay]
  );

  const openLinkEditor = useCallback(() => {
    dispatch({
      type: "PATCH_UI",
      payload: { mode: "link-edit" },
    });
  }, []);

  const saveLinkOverlay = useCallback(
    ({ url, title }) => {
      const safeUrl = String(url || "").trim();
      if (!safeUrl) return false;
      const normalizedUrl = /^https?:\/\//i.test(safeUrl) ? safeUrl : `https://${safeUrl}`;
      const targetId =
        selectedOverlay?.type === "link" ? selectedOverlay.id : createOverlayId("link");
      dispatch({
        type: "UPSERT_OVERLAY",
        payload: {
          id: targetId,
          type: "link",
          link: {
            url: normalizedUrl,
            title: String(title || "").trim() || normalizedUrl,
          },
          position:
            selectedOverlay?.type === "link"
              ? selectedOverlay.position
              : { x: 0.5, y: 0.18 },
          scale: Number(selectedOverlay?.scale || 1) || 1,
          rotation: Number(selectedOverlay?.rotation || 0) || 0,
          zIndex: Number(selectedOverlay?.zIndex || 40) || 40,
        },
      });
      dispatch({
        type: "PATCH_UI",
        payload: { mode: "idle" },
      });
      return true;
    },
    [selectedOverlay]
  );

  const selectOverlay = useCallback((overlayId) => {
    dispatch({ type: "SET_SELECTED_OVERLAY", payload: overlayId });
    dispatch({ type: "BRING_TO_FRONT", payload: overlayId });
  }, []);

  const updateOverlay = useCallback(
    (overlayId, patch) => {
      const current = overlays.find((item) => item.id === overlayId);
      if (!current) return;
      dispatch({
        type: "UPSERT_OVERLAY",
        payload: {
          ...current,
          ...patch,
        },
      });
    },
    [overlays]
  );

  const setFilter = useCallback((filterKey) => {
    dispatch({
      type: "PATCH_MEDIA",
      payload: {
        filterKey: filterKey || "normal",
      },
    });
  }, []);

  const setMode = useCallback((mode) => {
    dispatch({
      type: "PATCH_UI",
      payload: { mode },
    });
  }, []);

  const commitDrawStroke = useCallback(
    (strokeType, stroke) => {
      if (!stroke?.id) return;
      const current = overlays.find((item) => item?.type === "drawing");
      const nextDrawPaths = Array.isArray(current?.paths) ? [...current.paths] : [];
      const nextErasePaths = Array.isArray(current?.eraserPaths)
        ? [...current.eraserPaths]
        : [];
      if (strokeType === "erase") {
        nextErasePaths.push(stroke);
      } else {
        nextDrawPaths.push(stroke);
      }
      dispatch({
        type: "UPSERT_OVERLAY",
        payload: {
          id: current?.id || createOverlayId("drawing"),
          type: "drawing",
          position: { x: 0.5, y: 0.5 },
          scale: 1,
          rotation: 0,
          zIndex: Number(current?.zIndex || 10) || 10,
          backgroundColor: current?.backgroundColor || null,
          paths: nextDrawPaths,
          eraserPaths: nextErasePaths,
        },
      });
    },
    [overlays]
  );

  const fillDrawingBackground = useCallback((backgroundColor) => {
    const current = overlays.find((item) => item?.type === "drawing");
    dispatch({
      type: "UPSERT_OVERLAY",
      payload: {
        id: current?.id || createOverlayId("drawing"),
        type: "drawing",
        position: current?.position || { x: 0.5, y: 0.5 },
        scale: Number(current?.scale || 1) || 1,
        rotation: Number(current?.rotation || 0) || 0,
        zIndex: Number(current?.zIndex || 10) || 10,
        backgroundColor: backgroundColor || null,
        paths: Array.isArray(current?.paths) ? current.paths : [],
        eraserPaths: Array.isArray(current?.eraserPaths) ? current.eraserPaths : [],
      },
    });
  }, [overlays]);

  const undoLastDrawStroke = useCallback(() => {
    if (!drawingOverlay) return;
    const drawPaths = Array.isArray(drawingOverlay.paths) ? [...drawingOverlay.paths] : [];
    const eraserPaths = Array.isArray(drawingOverlay.eraserPaths)
      ? [...drawingOverlay.eraserPaths]
      : [];
    if (eraserPaths.length > 0) {
      eraserPaths.pop();
    } else if (drawPaths.length > 0) {
      drawPaths.pop();
    }
    if (!drawPaths.length && !eraserPaths.length) {
      dispatch({ type: "REMOVE_OVERLAY", payload: drawingOverlay.id });
      return;
    }
    dispatch({
      type: "UPSERT_OVERLAY",
      payload: {
        ...drawingOverlay,
        paths: drawPaths,
        eraserPaths,
      },
    });
  }, [drawingOverlay]);

  const clearDrawing = useCallback(() => {
    if (!drawingOverlay?.id) return;
    dispatch({ type: "REMOVE_OVERLAY", payload: drawingOverlay.id });
  }, [drawingOverlay?.id]);

  const cycleMallPinVariant = useCallback(() => {
    if (!mallPinOverlay) return;
    const current = normalizeMallPinVariant(mallPinOverlay?.style?.variant);
    const currentIndex = MALL_PIN_VARIANTS.indexOf(current);
    const nextVariant =
      MALL_PIN_VARIANTS[
        currentIndex >= 0 ? (currentIndex + 1) % MALL_PIN_VARIANTS.length : 0
      ];
    dispatch({
      type: "UPSERT_OVERLAY",
      payload: {
        ...mallPinOverlay,
        style: {
          ...(mallPinOverlay.style || {}),
          variant: nextVariant,
        },
      },
    });
  }, [mallPinOverlay]);

  const undo = useCallback(() => dispatch({ type: "UNDO" }), []);
  const redo = useCallback(() => dispatch({ type: "REDO" }), []);
  const removeSelectedOverlay = useCallback(() => {
    if (!selectedOverlayId) return;
    dispatch({ type: "REMOVE_OVERLAY", payload: selectedOverlayId });
    dispatch({ type: "PATCH_UI", payload: { mode: "idle" } });
  }, [selectedOverlayId]);
  const removeOverlayById = useCallback((overlayId) => {
    if (!overlayId) return;
    dispatch({ type: "REMOVE_OVERLAY", payload: overlayId });
    dispatch({ type: "PATCH_UI", payload: { mode: "idle" } });
  }, []);
  const deselectOverlay = useCallback(() => {
    dispatch({ type: "SET_SELECTED_OVERLAY", payload: null });
  }, []);

  const gridTemplates = useMemo(
    () => getGridTemplatesForCount(gridMediaItems.length),
    [gridMediaItems.length]
  );
  const payload = useMemo(
    () =>
      exportStoryPayload({
        ...state,
        editorMode,
        gridTemplateId,
        gridMediaItems,
      }),
    [editorMode, gridMediaItems, gridTemplateId, state]
  );
  const validation = useMemo(() => getStoryValidation(state), [state]);
  const mallSuggestions = useMemo(() => {
    const normalized = Array.isArray(mallList) ? mallList.map(normalizeMall).filter(Boolean) : [];
    if (selectedMall?.id && !normalized.some((mall) => String(mall.id) === String(selectedMall.id))) {
      return [selectedMall, ...normalized];
    }
    if (!selectedMall?.id && nearestMall?.id) {
      const nearest = normalizeMall(nearestMall);
      if (nearest && !normalized.some((mall) => String(mall.id) === String(nearest.id))) {
        return [nearest, ...normalized];
      }
    }
    return normalized;
  }, [mallList, nearestMall, selectedMall]);

  return {
    state,
    ui,
    media,
    overlays,
    selectedOverlayId,
    selectedOverlay,
    defaultTextPayload,
    selectedMall,
    mallPinOverlay,
    drawingOverlay,
    textOverlays,
    linkOverlay,
    editorMode,
    setEditorMode,
    gridMediaItems,
    gridTemplateId,
    gridTemplates,
    mallList: mallSuggestions,
    mallQuery,
    mallLoading,
    canvasSize,
    setCanvasSize,
    setMedia,
    pickMedia,
    openMallPicker,
    setMallQuery,
    selectMall,
    updateMediaTransform,
    updateGridItem,
    swapGridItems,
    selectGridTemplate,
    addMallPinOverlay,
    cycleMallPinVariant,
    openDrawEditor,
    openTextEditor,
    saveTextOverlay,
    openLinkEditor,
    saveLinkOverlay,
    selectOverlay,
    deselectOverlay,
    updateOverlay,
    setFilter,
    setMode,
    commitDrawStroke,
    undoLastDrawStroke,
    clearDrawing,
    fillDrawingBackground,
    undo,
    redo,
    removeSelectedOverlay,
    removeOverlayById,
    canUndo: state.history.past.length > 0,
    canRedo: state.history.future.length > 0,
    validation,
    canPublish: validation.isValid,
    payload,
  };
}
