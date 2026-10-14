import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Pressable as GesturePressable } from "react-native-gesture-handler";
import LinearGradient from "react-native-linear-gradient";
import Ionicons from "react-native-vector-icons/Ionicons";
import Svg, { Defs, G, Mask, Path, Rect } from "react-native-svg";
import { useTranslation } from "react-i18next";

import MediaZoomView from "../../../screens/Story/MediaZoomView";
import { getStoryFilterPreset } from "../../../components/stories/storyFilters";
import ZoomGestureHandler from "../../../components/globalZoom/ZoomGestureHandler";
import { normalizeLookLiveStory } from "../model/normalizeLookLiveStory";
import getStoryMediaFrame from "../utils/storyMediaFrame";

const clamp01 = (value) => Math.min(1, Math.max(0, Number(value ?? 0)));
const getTextLineHeight = (fontSize) => Math.max(Math.round(fontSize * 1.22), fontSize + 8);
const resolveOverlayAnchor = (overlay, imageRect, fallbackX = 0.5, fallbackY = 0.5) => ({
  x:
    imageRect.offsetX +
    clamp01(overlay?.x ?? overlay?.position?.x ?? fallbackX) * imageRect.width,
  y:
    imageRect.offsetY +
    clamp01(overlay?.y ?? overlay?.position?.y ?? fallbackY) * imageRect.height,
});
const resolveOverlayBox = (overlay, imageRect, fallbackWidth = 0.82, fallbackHeight = 0.74) => {
  const anchor = resolveOverlayAnchor(overlay, imageRect, 0.5, 0.43);
  const rawWidth = Number(overlay?.width ?? overlay?.style?.width ?? fallbackWidth) || fallbackWidth;
  const rawHeight = Number(overlay?.height ?? overlay?.style?.height ?? fallbackHeight) || fallbackHeight;
  const width = rawWidth <= 1.5 ? clamp01(rawWidth) * imageRect.width : rawWidth;
  const height = rawHeight <= 1.5 ? clamp01(rawHeight) * imageRect.height : rawHeight;

  return {
    anchor,
    left: anchor.x - width / 2,
    top: anchor.y - height / 2,
    width,
    height,
  };
};

const estimatePillWidth = (label, minWidth = 120, maxWidth = 260) =>
  Math.max(minWidth, Math.min(maxWidth, String(label || "").length * 7.4 + 44));
const resolveLinkUrl = (overlay) =>
  overlay?.link?.url ||
  overlay?.url ||
  overlay?.link_url ||
  overlay?.linkUrl ||
  overlay?.target_url ||
  overlay?.targetUrl ||
  overlay?.link?.link_url ||
  overlay?.link?.target_url ||
  null;
const extractMentionTarget = (overlay) => {
  const mentionsMeta = Array.isArray(overlay?.style?.mentionsMeta)
    ? overlay.style.mentionsMeta
    : [];
  const mentionMatch = String(overlay?.text || "").match(/@[a-zA-Z0-9_.]+/);
  return (
    mentionsMeta[0] ||
    (mentionMatch
      ? { handle: String(mentionMatch[0] || "").replace(/^@/, "") }
      : null)
  );
};
const HOTSPOT_PRIORITY = {
  location: 40,
  link: 35,
  mention: 30,
  sourceStory: 20,
  sourcePost: 10,
};

const resolveSourceHotspotRegion = (imageRect, overlay, fallbackWidth, fallbackHeight) => {
  const box = resolveOverlayBox(
    overlay,
    imageRect,
    fallbackWidth,
    fallbackHeight
  );
  const edgeInsetX = Math.max(44, imageRect.width * 0.16);
  const edgeInsetTop = Math.max(18, imageRect.height * 0.06);
  const edgeInsetBottom = Math.max(28, imageRect.height * 0.08);
  const minLeft = imageRect.offsetX + edgeInsetX;
  const maxRight = imageRect.offsetX + imageRect.width - edgeInsetX;
  const minTop = imageRect.offsetY + edgeInsetTop;
  const maxBottom = imageRect.offsetY + imageRect.height - edgeInsetBottom;
  const width = Math.max(0, Math.min(box.width, maxRight - minLeft));
  const height = Math.max(0, Math.min(box.height, maxBottom - minTop));
  const left = Math.min(Math.max(box.left, minLeft), maxRight - width);
  const top = Math.min(Math.max(box.top, minTop), maxBottom - height);
  if (width <= 0 || height <= 0) return null;
  return { left, top, width, height };
};

const getMallVariantTheme = (variant) => {
  switch (variant) {
    case "purple":
      return {
        backgroundColor: "rgba(124,58,237,0.94)",
        borderColor: "rgba(255,255,255,0.18)",
        textColor: "#FFFFFF",
        iconColor: "#FFFFFF",
      };
    case "gold":
      return {
        backgroundColor: "rgba(245,158,11,0.94)",
        borderColor: "rgba(255,214,10,0.24)",
        textColor: "#1B1400",
        iconColor: "#1B1400",
      };
    case "ghost":
      return {
        backgroundColor: "transparent",
        borderColor: "rgba(255,255,255,0.76)",
        textColor: "#FFFFFF",
        iconColor: "#FFFFFF",
      };
    case "blue":
      return {
        backgroundColor: "rgba(10,132,255,0.94)",
        borderColor: "rgba(255,255,255,0.18)",
        textColor: "#FFFFFF",
        iconColor: "#FFFFFF",
      };
    case "midnight":
    default:
      return {
        backgroundColor: "rgba(0,0,0,0.62)",
        borderColor: "rgba(255,255,255,0.12)",
        textColor: "#FFFFFF",
        iconColor: "#FFFFFF",
      };
  }
};

function ViewerMallPin({ overlay, imageRect, onPress }) {
  const [size, setSize] = useState({
    width: Math.max(0, Number(overlay?.width || 0) || 0),
    height: Math.max(0, Number(overlay?.height || 0) || 0),
  });
  if (!overlay || !imageRect) return null;
  const variant = overlay?.style?.variant || overlay?.variant || "midnight";
  const label = String(
    overlay?.mall?.pinLabel ||
      overlay?.mall?.name ||
      overlay?.title ||
      overlay?.name ||
      "AVM"
  );
  const theme = getMallVariantTheme(variant);
  const anchor = resolveOverlayAnchor(overlay, imageRect, 0.5, 0.26);
  const left = anchor.x;
  const top = anchor.y;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.mallWrap,
        {
          left,
          top,
          opacity: size.width > 0 && size.height > 0 ? 1 : 0,
          transform: [
            { translateX: -(size.width || 0) / 2 },
            { translateY: -(size.height || 0) / 2 },
            { rotateZ: `${Number(overlay?.rotation || 0) || 0}rad` },
            { scale: Number(overlay?.scale || 1) || 1 },
          ],
        },
      ]}
    >
      <GesturePressable
        disabled={!onPress}
        onPress={onPress}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout || {};
          if (!width || !height) return;
          setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
        }}
        style={[
          styles.mallBadge,
          {
            backgroundColor: theme.backgroundColor,
            borderColor: theme.borderColor,
          },
        ]}
      >
        <Ionicons name="location-outline" size={14} color={theme.iconColor} />
        <Text numberOfLines={1} style={[styles.mallLabel, { color: theme.textColor }]}>
          {label}
        </Text>
      </GesturePressable>
    </View>
  );
}

function ViewerLinkBadge({ overlay, imageRect, onPress }) {
  const { t } = useTranslation("common");
  const [size, setSize] = useState({
    width: Math.max(0, Number(overlay?.width || 0) || 0),
    height: Math.max(0, Number(overlay?.height || 0) || 0),
  });
  const url = resolveLinkUrl(overlay);
  if (!url) return null;
  const title = String(
    overlay?.link?.title ||
      overlay?.label ||
      overlay?.title ||
      url ||
      t("looklive.link.defaultLabel")
  );
  const anchor = resolveOverlayAnchor(overlay, imageRect, 0.5, 0.2);
  const left = anchor.x;
  const top = anchor.y;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.linkWrap,
        {
          left,
          top,
          opacity: size.width > 0 && size.height > 0 ? 1 : 0,
          transform: [
            { translateX: -(size.width || 0) / 2 },
            { translateY: -(size.height || 0) / 2 },
            { rotateZ: `${Number(overlay?.rotation || 0) || 0}rad` },
            { scale: Number(overlay?.scale || 1) || 1 },
          ],
        },
      ]}
    >
      <GesturePressable
        disabled={!onPress}
        onPress={onPress}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout || {};
          if (!width || !height) return;
          setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
        }}
        style={styles.linkInner}
      >
        <Ionicons name="link-outline" size={14} color="#FFFFFF" />
        <Text numberOfLines={1} style={styles.linkLabel}>
          {title}
        </Text>
      </GesturePressable>
    </View>
  );
}

function ViewerSourcePostOverlay({ overlay, imageRect, onPress }) {
  if (!overlay || !imageRect || !onPress) return null;
  const region = resolveSourceHotspotRegion(imageRect, overlay, 0.72, 0.58);
  if (!region) return null;

  return (
    <GesturePressable
      hitSlop={6}
      onPress={onPress}
      style={[
        styles.sourcePostHotspot,
        {
          left: region.left,
          top: region.top,
          width: region.width,
          height: region.height,
        },
      ]}
    />
  );
}

function ViewerSourceStoryOverlay({ imageRect, styleVariant = "rounded", onPress }) {
  if (!imageRect || !onPress) return null;
  const region = resolveSourceHotspotRegion(
    imageRect,
    {
      x: 0.5,
      y: 0.52,
      width: styleVariant === "rounded" ? 0.78 : 0.84,
      height: styleVariant === "rounded" ? 0.74 : 0.8,
    },
    styleVariant === "rounded" ? 0.78 : 0.84,
    styleVariant === "rounded" ? 0.74 : 0.8
  );
  if (!region) return null;

  return (
    <GesturePressable
      hitSlop={6}
      onPress={onPress}
      style={[
        styles.sourceStoryHotspot,
        {
          left: region.left,
          top: region.top,
          width: region.width,
          height: region.height,
        },
      ]}
    />
  );
}

function ViewerTextOverlay({ overlay, imageRect, onPress }) {
  const [size, setSize] = useState({
    width: Math.max(0, Number(overlay?.width || 0) || 0),
    height: Math.max(0, Number(overlay?.height || 0) || 0),
  });
  const style = overlay?.style || {};
  const lines = String(overlay?.text || "").split("\n");
  const backgroundMode = style?.backgroundMode || "none";
  const hasBackground = backgroundMode === "solid" || backgroundMode === "soft";
  const fontSize = Number(style?.fontSize || 34) || 34;
  const anchor = resolveOverlayAnchor(overlay, imageRect, 0.5, 0.5);
  const left = anchor.x;
  const top = anchor.y;
  const alignStyle =
    style?.align === "right"
      ? styles.textAlignRight
      : style?.align === "center"
        ? styles.textAlignCenter
        : styles.textAlignLeft;
  const getLineShapeStyle = (index) => {
    const isSingle = lines.length === 1;
    const isFirst = index === 0;
    const isLast = index === lines.length - 1;
    if (isSingle) return styles.textLineSingle;
    if (isFirst) return styles.textLineFirst;
    if (isLast) return styles.textLineLast;
    return styles.textLineMiddle;
  };

  const renderParts = (value, keyPrefix) => {
    const parts = String(value || "").split(/(@[a-zA-Z0-9_.]+)/g).filter(Boolean);
    return parts.map((part, index) =>
      /^@[a-zA-Z0-9_.]+$/.test(part) ? (
        <Text key={`${keyPrefix}-${index}`} style={styles.mentionText}>
          {part}
        </Text>
      ) : (
        <Text key={`${keyPrefix}-${index}`}>{part}</Text>
      )
    );
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.textLayer,
        {
          left,
          top,
          opacity: size.width > 0 && size.height > 0 ? 1 : 0,
          transform: [
            { translateX: -(size.width || 0) / 2 },
            { translateY: -(size.height || 0) / 2 },
            { rotateZ: `${Number(overlay?.rotation || 0) || 0}rad` },
            { scale: Number(overlay?.scale || 1) || 1 },
          ],
        },
      ]}
    >
      <GesturePressable
        disabled={!onPress}
        onPress={onPress}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout || {};
          if (!width || !height) return;
          setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
        }}
        style={[styles.textWrap, alignStyle]}
      >
        {hasBackground ? (
          <View style={styles.textLinesWrap}>
            {lines.map((line, index) => {
              return (
                <View
                  key={`${overlay?.id || "text"}-${index}`}
                  style={[
                    styles.textLineRow,
                    alignStyle,
                    getLineShapeStyle(index),
                    {
                      marginTop: index === 0 ? 0 : -6,
                      zIndex: lines.length - index,
                      backgroundColor:
                        backgroundMode === "solid"
                          ? style?.backgroundColor || "rgba(0,0,0,0.88)"
                          : style?.backgroundColor || "rgba(17,24,39,0.42)",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.textLabel,
                      {
                        color: style?.color || "#FFFFFF",
                        fontSize,
                        lineHeight: getTextLineHeight(fontSize),
                        fontFamily: style?.fontFamily,
                        fontWeight: style?.fontWeight || "800",
                        fontStyle: style?.fontStyle || "normal",
                        letterSpacing: style?.letterSpacing ?? 0,
                        textAlign: style?.textAlign || style?.align || "left",
                      },
                    ]}
                  >
                    {renderParts(line || " ", `${overlay?.id || "line"}-${index}`)}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          <Text
            style={[
              styles.textLabel,
              {
                color: style?.color || "#FFFFFF",
                fontSize,
                lineHeight: getTextLineHeight(fontSize),
                fontFamily: style?.fontFamily,
                fontWeight: style?.fontWeight || "800",
                fontStyle: style?.fontStyle || "normal",
                letterSpacing: style?.letterSpacing ?? 0,
                textAlign: style?.textAlign || style?.align || "left",
              },
            ]}
          >
            {renderParts(String(overlay?.text || ""), `${overlay?.id || "text"}-plain`)}
          </Text>
        )}
      </GesturePressable>
    </View>
  );
}

function ViewerDrawingOverlay({ overlay, imageRect }) {
  const drawPaths = Array.isArray(overlay?.paths) ? overlay.paths : [];
  const eraserPaths = Array.isArray(overlay?.eraserPaths) ? overlay.eraserPaths : [];
  const hasEraser = eraserPaths.length > 0;
  const backgroundColor = overlay?.backgroundColor || null;
  const width = Number(imageRect?.width || 0);
  const height = Number(imageRect?.height || 0);
  if (!drawPaths.length && !eraserPaths.length && !backgroundColor) return null;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.drawingLayer,
        imageRect
          ? {
              left: imageRect.offsetX,
              top: imageRect.offsetY,
              width,
              height,
            }
          : null,
      ]}
    >
      <Svg width={width} height={height}>
        {hasEraser ? (
          <>
            <Defs>
              <Mask id="viewerDrawMask" maskUnits="userSpaceOnUse">
                <Rect width={width} height={height} fill="#fff" />
                {eraserPaths.map((stroke) => (
                  <Path
                    key={`erase-${stroke?.id}`}
                    d={stroke?.d}
                    stroke="#000"
                    strokeWidth={stroke?.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                ))}
              </Mask>
            </Defs>
            <G mask="url(#viewerDrawMask)">
              {drawPaths.map((stroke) => (
                <Path
                  key={`draw-${stroke?.id}`}
                  d={stroke?.d}
                  stroke={stroke?.color}
                  strokeWidth={stroke?.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}
            </G>
          </>
        ) : (
          drawPaths.map((stroke) => (
            <Path
              key={`draw-${stroke?.id}`}
              d={stroke?.d}
              stroke={stroke?.color}
              strokeWidth={stroke?.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))
        )}
      </Svg>
    </View>
  );
}

function LookLiveCanvas({
  story,
  width,
  height,
  interactionMode = "tooltip",
  paused = false,
  hideOverlays = false,
  enableGlobalZoom = false,
  gesturesEnabled = false,
  overlayCoordinateSpace = "legacy",
  onMediaLoadStart,
  onMediaReady,
  onLocationPress,
  onMentionPress,
  onLinkPress,
  onSourceStoryPress,
  onSourcePostPress,
  onZoomOpen,
  onZoomClose,
  onZoomStateChange,
  resetZoomOnRelease = false,
  onInteractiveRegionsChange,
}) {
  const { t } = useTranslation("common");
  const [pendingAction, setPendingAction] = useState(null);
  const [pendingActionArmed, setPendingActionArmed] = useState(false);
  const normalizedStory = useMemo(
    () => normalizeLookLiveStory(story, { images: story?.media_url ? [story.media_url] : [] }, 0) || story,
    [story]
  );
  const imageRect = useMemo(() => {
    if (overlayCoordinateSpace === "canvas") {
      return {
        width,
        height,
        offsetX: 0,
        offsetY: 0,
      };
    }
    return getStoryMediaFrame({
      mediaWidth: normalizedStory?.width || normalizedStory?.media?.width,
      mediaHeight: normalizedStory?.height || normalizedStory?.media?.height,
      containerWidth: width,
      containerHeight: height,
      resizeMode:
        String(normalizedStory?.fitMode || "contain").toLowerCase() === "cover"
          ? "cover"
          : "contain",
    });
  }, [
    height,
    normalizedStory?.fitMode,
    normalizedStory?.height,
    normalizedStory?.media?.height,
    normalizedStory?.media?.width,
    normalizedStory?.width,
    overlayCoordinateSpace,
    width,
  ]);
  const filterPreset = useMemo(
    () => getStoryFilterPreset(String(normalizedStory?.filter_key || "normal").toLowerCase()),
    [normalizedStory?.filter_key]
  );
  const isVideo = normalizedStory?.mediaType === "video";
  const hasSourceTarget = Number(
    normalizedStory?.source_user_id ||
      normalizedStory?.sourceStory?.source_user_id ||
      normalizedStory?.source_story?.source_user_id ||
      normalizedStory?.source_business_id ||
      normalizedStory?.sourceStory?.source_business_id ||
      normalizedStory?.source_story?.source_business_id ||
      normalizedStory?.meta?.source_user_id ||
      normalizedStory?.meta?.source_business_id ||
      0
  ) > 0;
  const mediaScale = Number(normalizedStory?.mediaScale || 1) || 1;
  const mediaRotation = Number(normalizedStory?.mediaRotation || 0) || 0;
  const sourceAnchor = useMemo(
    () => ({
      x: imageRect.offsetX + imageRect.width / 2,
      y: imageRect.offsetY + imageRect.height / 2,
    }),
    [imageRect.height, imageRect.offsetX, imageRect.offsetY, imageRect.width]
  );
  const shouldWrapWithGlobalZoom = !isVideo && enableGlobalZoom;
  const mediaFrameStyle = useMemo(
    () => [
      styles.mediaFrame,
      {
        left: imageRect.offsetX,
        top: imageRect.offsetY,
        width: imageRect.width,
        height: imageRect.height,
        zIndex: hasSourceTarget ? 56 : 1,
        transform: [{ scale: mediaScale }, { rotateZ: `${mediaRotation}rad` }],
      },
    ],
    [
      hasSourceTarget,
      imageRect.height,
      imageRect.offsetX,
      imageRect.offsetY,
      imageRect.width,
      mediaRotation,
      mediaScale,
    ]
  );

  const unifiedOverlays = useMemo(() => {
    const payloadOverlays = Array.isArray(normalizedStory?.overlays)
      ? normalizedStory.overlays
      : [];
    const fallback = [];
    if (normalizedStory?.location) {
      fallback.push({
        ...normalizedStory.location,
        id: normalizedStory.location?.id || `location-${normalizedStory?.id}`,
        type: "mall-pin",
        position: normalizedStory.location?.position || {
          x: Number(normalizedStory.location?.x ?? 0.5) || 0.5,
          y: Number(normalizedStory.location?.y ?? 0.26) || 0.26,
        },
        scale: Number(normalizedStory.location?.scale || 1) || 1,
        rotation: Number(normalizedStory.location?.rotation || 0) || 0,
      });
    }
    (Array.isArray(normalizedStory?.text_stickers) ? normalizedStory.text_stickers : []).forEach(
      (item, index) => {
        if (!item?.text) return;
        fallback.push({
          ...item,
          id: item?.id || `text-${normalizedStory?.id}-${index}`,
          type: "text",
          position: item?.position || {
            x: Number(item?.x ?? 0.5) || 0.5,
            y: Number(item?.y ?? 0.5) || 0.5,
          },
          scale: Number(item?.scale || 1) || 1,
          rotation: Number(item?.rotation || 0) || 0,
        });
      }
    );
    if (normalizedStory?.link_sticker?.url) {
      fallback.push({
        ...normalizedStory.link_sticker,
        id: normalizedStory.link_sticker?.id || `link-${normalizedStory?.id}`,
        type: "link",
        position: normalizedStory.link_sticker?.position || {
          x: Number(normalizedStory.link_sticker?.x ?? 0.5) || 0.5,
          y: Number(normalizedStory.link_sticker?.y ?? 0.2) || 0.2,
        },
        scale: Number(normalizedStory.link_sticker?.scale || 1) || 1,
        rotation: Number(normalizedStory.link_sticker?.rotation || 0) || 0,
      });
    }

    const merged = [...payloadOverlays];
    const existingKeys = new Set(
      merged.map((overlay, index) =>
        String(
          overlay?.id ||
            `${overlay?.type || "overlay"}:${index}`
        )
      )
    );

    fallback.forEach((overlay, index) => {
      const overlayKey = String(
        overlay?.id ||
          `${overlay?.type || "overlay"}:${index}`
      );
      if (existingKeys.has(overlayKey)) return;
      merged.push(overlay);
      existingKeys.add(overlayKey);
    });

    return merged.sort((a, b) => Number(a?.zIndex || 0) - Number(b?.zIndex || 0));
  }, [normalizedStory]);
  const drawingBackgroundColor = useMemo(() => {
    const drawingOverlay = unifiedOverlays.find((overlay) => overlay?.type === "drawing");
    return drawingOverlay?.backgroundColor || null;
  }, [unifiedOverlays]);
  const shouldUseDirectInteraction = interactionMode === "direct";

  useEffect(() => {
    setPendingAction(null);
    setPendingActionArmed(false);
  }, [hideOverlays, normalizedStory?.id]);

  const showPendingAction = useCallback((label, onPress, anchor, tone = "default") => {
    if (!label || typeof onPress !== "function") return;
    if (shouldUseDirectInteraction) {
      onPress();
      return;
    }
    setPendingAction({
      label,
      onPress,
      anchor: anchor || sourceAnchor,
      tone,
    });
    setPendingActionArmed(true);
  }, [shouldUseDirectInteraction, sourceAnchor]);

  const handleLocationTap = useCallback(
    (locationOverlay, anchor) => {
      showPendingAction(
        "Konuma Git",
        () => onLocationPress?.(locationOverlay),
        anchor,
        "location"
      );
    },
    [onLocationPress, showPendingAction]
  );

  const handleMentionTap = useCallback(
    (mention, anchor) => {
      showPendingAction(
        "Profile Git",
        () => onMentionPress?.(mention),
        anchor
      );
    },
    [onMentionPress, showPendingAction]
  );

  const handleLinkTap = useCallback(
    (url, anchor) => {
      showPendingAction(
        "Linke Git",
        () => onLinkPress?.(url),
        anchor
      );
    },
    [onLinkPress, showPendingAction]
  );

  const handleSourceTap = useCallback(() => {
    showPendingAction(
      "LookLive'e Git",
      () => onSourceStoryPress?.(),
      sourceAnchor
    );
  }, [onSourceStoryPress, showPendingAction, sourceAnchor]);

  const handleSourcePostTap = useCallback(
    (overlay, anchor) => {
      showPendingAction(
        "Look'a Git",
        () => onSourcePostPress?.(overlay),
        anchor
      );
    },
    [onSourcePostPress, showPendingAction]
  );

  const interactiveHotspots = useMemo(() => {
    if (hideOverlays) return [];

    const hotspots = [];

    if (hasSourceTarget && onSourceStoryPress) {
      const styleVariant = String(
        normalizedStory?.source_story_style ||
          normalizedStory?.sourceStory?.source_story_style ||
          normalizedStory?.source_story?.source_story_style ||
          "rounded"
      ).toLowerCase();
      const sourceRegion = resolveSourceHotspotRegion(
        imageRect,
        {
          x: 0.5,
          y: 0.52,
          width: styleVariant === "rounded" ? 0.78 : 0.84,
          height: styleVariant === "rounded" ? 0.74 : 0.8,
        },
        styleVariant === "rounded" ? 0.78 : 0.84,
        styleVariant === "rounded" ? 0.74 : 0.8
      );
      if (sourceRegion) {
        hotspots.push({
          key: `source-story-${normalizedStory?.id || "story"}`,
          priority: HOTSPOT_PRIORITY.sourceStory,
          hitSlop: 4,
          label: "LookLive'e Git",
          anchor: sourceAnchor,
          tone: "default",
          onAction: () => onSourceStoryPress?.(),
          onPress: () => handleSourceTap(),
          ...sourceRegion,
        });
      }
    }

    unifiedOverlays.forEach((overlay, index) => {
      if (!overlay) return;

      if (overlay?.type === "mall-pin" || overlay?.type === "location") {
        const label = String(
          overlay?.mall?.pinLabel ||
            overlay?.mall?.name ||
            overlay?.title ||
            overlay?.name ||
            "AVM"
        );
        const anchor = resolveOverlayAnchor(overlay, imageRect, 0.5, 0.26);
        const pillWidth = estimatePillWidth(label, 124, 260);
        hotspots.push({
          key: `location-${overlay?.id || index}`,
          priority: HOTSPOT_PRIORITY.location,
          hitSlop: 12,
          label: "Konuma Git",
          anchor,
          tone: "location",
          onAction: () => onLocationPress?.(overlay?.mall || overlay?.location || overlay),
          left: anchor.x - pillWidth / 2,
          top: anchor.y - 22,
          width: pillWidth,
          height: 44,
          onPress: () => handleLocationTap(overlay?.mall || overlay?.location || overlay, anchor),
        });
        return;
      }

      const linkUrl = resolveLinkUrl(overlay);
      if (overlay?.type === "link" && linkUrl) {
        const title = String(
          overlay?.link?.title ||
            overlay?.label ||
            overlay?.title ||
            linkUrl ||
            t("looklive.link.defaultLabel")
        );
        const anchor = resolveOverlayAnchor(overlay, imageRect, 0.5, 0.2);
        const pillWidth = estimatePillWidth(title, 138, 260);
        hotspots.push({
          key: `link-${overlay?.id || index}`,
          priority: HOTSPOT_PRIORITY.link,
          hitSlop: 12,
          label: "Linke Git",
          anchor,
          tone: "default",
          onAction: () => onLinkPress?.(linkUrl),
          left: anchor.x - pillWidth / 2,
          top: anchor.y - 22,
          width: pillWidth,
          height: 44,
          onPress: () => handleLinkTap(linkUrl, anchor),
        });
        return;
      }

      if (overlay?.type === "source-post" && (overlay?.post_id || overlay?.target_id || overlay?.targetId)) {
        const sourcePostRegion = resolveSourceHotspotRegion(imageRect, overlay, 0.72, 0.58);
        if (sourcePostRegion) {
          hotspots.push({
            key: `source-post-${overlay?.id || index}`,
            priority: HOTSPOT_PRIORITY.sourcePost,
            hitSlop: 4,
            label: "Look'a Git",
            anchor: resolveOverlayBox(overlay, imageRect, 0.8, 0.76).anchor,
            tone: "default",
            onAction: () => onSourcePostPress?.(overlay),
            onPress: () => handleSourcePostTap(overlay, resolveOverlayBox(overlay, imageRect, 0.8, 0.76).anchor),
            ...sourcePostRegion,
          });
        }
        return;
      }

      if (overlay?.type === "text" && overlay?.text) {
        const mentionTarget = extractMentionTarget(overlay);
        if (!mentionTarget) return;

        const fontSize = Number(overlay?.style?.fontSize || 34) || 34;
        const lines = String(overlay?.text || "").split("\n");
        const longestLine = lines.reduce(
          (max, entry) => Math.max(max, String(entry || "").length),
          0
        );
        const hotspotWidth = Math.min(
          imageRect.width * 0.9,
          Math.max(120, longestLine * Math.max(8, fontSize * 0.54))
        );
        const hotspotHeight = Math.max(
          34,
          lines.length * Math.max(getTextLineHeight(fontSize), fontSize + 10)
        );
        const anchor = resolveOverlayAnchor(overlay, imageRect, 0.5, 0.5);
        hotspots.push({
          key: `mention-${overlay?.id || index}`,
          priority: HOTSPOT_PRIORITY.mention,
          hitSlop: 8,
          label: "Profile Git",
          anchor,
          tone: "default",
          onAction: () => onMentionPress?.(mentionTarget),
          left: anchor.x - hotspotWidth / 2,
          top: anchor.y - hotspotHeight / 2,
          width: hotspotWidth,
          height: hotspotHeight,
          onPress: () => handleMentionTap(mentionTarget, anchor),
        });
      }
    });

    return hotspots.sort((a, b) => Number(a.priority || 0) - Number(b.priority || 0));
  }, [
    handleLinkTap,
    handleLocationTap,
    handleMentionTap,
    handleSourcePostTap,
    handleSourceTap,
    hasSourceTarget,
    hideOverlays,
    imageRect,
    normalizedStory?.id,
    normalizedStory?.sourceStory?.source_story_style,
    normalizedStory?.source_story?.source_story_style,
    normalizedStory?.source_story_style,
    onLinkPress,
    onLocationPress,
    onMentionPress,
    onSourcePostPress,
    onSourceStoryPress,
    sourceAnchor,
    t,
    unifiedOverlays,
  ]);

  const interactiveRegions = useMemo(() => {
    const hotspotRegions = interactiveHotspots.map((hotspot) => ({
        key: hotspot.key,
        priority: hotspot.priority,
        left: hotspot.left,
        top: hotspot.top,
        width: hotspot.width,
        height: hotspot.height,
        label: hotspot.label,
        anchor: hotspot.anchor,
        tone: hotspot.tone,
        onAction: hotspot.onAction,
        onPress: hotspot.onPress,
      }));
    return hotspotRegions;
  }, [interactiveHotspots]);

  useEffect(() => {
    onInteractiveRegionsChange?.(interactiveRegions);
    return () => {
      onInteractiveRegionsChange?.([]);
    };
  }, [interactiveRegions, onInteractiveRegionsChange]);

  const mediaFrameNode = (
    <View style={shouldWrapWithGlobalZoom ? styles.mediaFrameFill : mediaFrameStyle}>
      <MediaZoomView
        uri={normalizedStory?.media_url}
        mediaType={isVideo ? "video" : "image"}
        resizeMode="cover"
        gesturesEnabled={!enableGlobalZoom && gesturesEnabled}
        panRequiresTwoFingers={!enableGlobalZoom}
        resetOnGestureEnd={resetZoomOnRelease}
        paused={paused}
        muted={false}
        onMediaLoadStart={onMediaLoadStart}
        onMediaReady={onMediaReady}
        onZoomStateChange={onZoomStateChange}
        filterMatrix={filterPreset?.matrix || null}
        containerStyle={styles.mediaContainer}
        mediaStyle={styles.media}
      />

      {filterPreset?.overlays?.length ? (
        <View pointerEvents="none" style={styles.filterOverlayLayer}>
          {filterPreset.overlays.map((overlay, index) =>
            overlay.type === "gradient" ? (
              <LinearGradient
                key={`${filterPreset.key}-gradient-${index}`}
                colors={overlay.colors}
                start={overlay.start}
                end={overlay.end}
                style={styles.filterOverlayFill}
              />
            ) : (
              <View
                key={`${filterPreset.key}-solid-${index}`}
                style={[
                  styles.filterOverlayFill,
                  { backgroundColor: overlay.color },
                ]}
              />
            )
          )}
        </View>
      ) : null}
    </View>
  );

  const actionTooltipTheme = useMemo(() => {
    if (pendingAction?.tone === "location") {
      return getMallVariantTheme("purple");
    }
    return {
      backgroundColor: "rgba(44,24,84,0.88)",
      borderColor: "rgba(255,255,255,0.16)",
      textColor: "#FFFFFF",
    };
  }, [pendingAction?.tone]);

  return (
    <View style={[styles.container, { width, height }]}>
      {drawingBackgroundColor ? (
        <View
          pointerEvents="none"
          style={[
            styles.canvasBackgroundFill,
            { backgroundColor: drawingBackgroundColor },
          ]}
        />
      ) : null}

      {shouldWrapWithGlobalZoom ? (
        <ZoomGestureHandler
          imageUri={normalizedStory?.media_url}
          enabled={!!normalizedStory?.media_url}
          openOnPinch
          openOnTap={false}
          openOnDoubleTap={false}
          resizeMode="contain"
          dismissOnReleaseAtMinScale
          onZoomOpen={onZoomOpen}
          onZoomClose={onZoomClose}
          containerStyle={mediaFrameStyle}
        >
          {mediaFrameNode}
        </ZoomGestureHandler>
      ) : (
        mediaFrameNode
      )}

      {!hideOverlays
        ? hasSourceTarget && onSourceStoryPress ? (
            <ViewerSourceStoryOverlay
              imageRect={imageRect}
              styleVariant={String(
                normalizedStory?.source_story_style ||
                  normalizedStory?.sourceStory?.source_story_style ||
                  normalizedStory?.source_story?.source_story_style ||
                  "rounded"
              ).toLowerCase()}
              onPress={handleSourceTap}
            />
          ) : null
        : null}

      {!hideOverlays
        ? unifiedOverlays.map((overlay, index) => {
            if (overlay?.type === "drawing") {
              return (
                <ViewerDrawingOverlay
                  key={`looklive:${normalizedStory?.id}:drawing:${overlay?.id || index}`}
                  overlay={overlay}
                  imageRect={imageRect}
                />
              );
            }
            if (overlay?.type === "mall-pin" || overlay?.type === "location") {
              if (overlay?.interaction_only || overlay?.style?.interaction_only) return null;
              return (
                <ViewerMallPin
                  key={`looklive:${normalizedStory?.id}:mall:${overlay?.id || index}`}
                  overlay={overlay}
                  imageRect={imageRect}
                  onPress={() =>
                    handleLocationTap(
                      overlay?.mall || overlay?.location || overlay,
                      resolveOverlayAnchor(overlay, imageRect, 0.5, 0.26)
                    )
                  }
                />
              );
            }
            if (overlay?.type === "text" && overlay?.text) {
              if (overlay?.interaction_only || overlay?.style?.interaction_only) return null;
              const mentionTarget = extractMentionTarget(overlay);
              return (
                <ViewerTextOverlay
                  key={`looklive:${normalizedStory?.id}:text:${overlay?.id || index}`}
                  overlay={overlay}
                  imageRect={imageRect}
                  onPress={
                    mentionTarget
                      ? () =>
                          handleMentionTap(
                            mentionTarget,
                            resolveOverlayAnchor(overlay, imageRect, 0.5, 0.5)
                          )
                      : undefined
                  }
                />
              );
            }
            const linkUrl = resolveLinkUrl(overlay);
            if (overlay?.type === "link" && linkUrl) {
              if (overlay?.interaction_only || overlay?.style?.interaction_only) return null;
              return (
                <ViewerLinkBadge
                  key={`looklive:${normalizedStory?.id}:link:${overlay?.id || index}`}
                  overlay={overlay}
                  imageRect={imageRect}
                  onPress={() =>
                    handleLinkTap(
                      linkUrl,
                      resolveOverlayAnchor(overlay, imageRect, 0.5, 0.2)
                    )
                  }
                />
              );
            }
            if (overlay?.type === "source-post" && (overlay?.post_id || overlay?.target_id || overlay?.targetId)) {
              if (overlay?.interaction_only || overlay?.style?.interaction_only) return null;
              return (
                <ViewerSourcePostOverlay
                  key={`looklive:${normalizedStory?.id}:source-post:${overlay?.id || index}`}
                  overlay={overlay}
                  imageRect={imageRect}
                  onPress={() =>
                    handleSourcePostTap(
                      overlay,
                      resolveOverlayBox(overlay, imageRect, 0.8, 0.76).anchor
                    )
                  }
                />
              );
            }
            return null;
          })
        : null}

      {!hideOverlays && gesturesEnabled && interactiveHotspots.length ? (
        <View pointerEvents="box-none" style={styles.hotspotLayer}>
          {interactiveHotspots.map((hotspot) => (
            <GesturePressable
              key={hotspot.key}
              hitSlop={hotspot.hitSlop}
              onPress={hotspot.onPress}
              style={[
                styles.hotspotPressable,
                {
                  left: hotspot.left,
                  top: hotspot.top,
                  width: hotspot.width,
                  height: hotspot.height,
                  zIndex: hotspot.priority,
                },
              ]}
            />
          ))}
        </View>
      ) : null}

      {!hideOverlays && !shouldUseDirectInteraction && pendingAction ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.actionTooltipWrap,
            {
              left: Math.max(
                12,
                Math.min(width - 12 - 116, Number(pendingAction?.anchor?.x || 0) - 58)
              ),
              top: Math.max(
                12,
                Math.min(height - 12 - 40, Number(pendingAction?.anchor?.y || 0) - 28)
              ),
            },
          ]}
        >
          <GesturePressable
            onPress={() => {
              if (!pendingActionArmed) return;
              const action = pendingAction?.onPress;
              setPendingAction(null);
              setPendingActionArmed(false);
              action?.();
            }}
            disabled={!pendingActionArmed}
            style={[
              styles.actionTooltipButton,
              {
                backgroundColor: actionTooltipTheme.backgroundColor,
                borderColor: actionTooltipTheme.borderColor,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.actionTooltipLabel,
                { color: actionTooltipTheme.textColor },
              ]}
            >
              {pendingAction?.label || "Git"}
            </Text>
          </GesturePressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
  },
  canvasBackgroundFill: {
    ...StyleSheet.absoluteFillObject,
  },
  mediaFrame: {
    position: "absolute",
    overflow: "hidden",
    borderRadius: 30,
  },
  mediaFrameFill: {
    flex: 1,
    width: "100%",
    height: "100%",
    overflow: "hidden",
    borderRadius: 30,
  },
  mediaContainer: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
    borderRadius: 30,
  },
  media: {
    width: "100%",
    height: "100%",
  },
  filterOverlayLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  filterOverlayFill: {
    ...StyleSheet.absoluteFillObject,
  },
  mallWrap: {
    position: "absolute",
    zIndex: 54,
    alignSelf: "flex-start",
  },
  mallBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 34,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  mallLabel: {
    maxWidth: 180,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.1,
  },
  linkWrap: {
    position: "absolute",
    zIndex: 54,
  },
  linkInner: {
    maxWidth: 260,
    minHeight: 34,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.62)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  linkLabel: {
    flexShrink: 1,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.1,
  },
  textLayer: {
    position: "absolute",
    zIndex: 52,
    maxWidth: 300,
  },
  textWrap: {
    alignSelf: "flex-start",
  },
  textLinesWrap: {
    alignSelf: "flex-start",
    gap: 0,
  },
  textLineRow: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  textLineSingle: {
    borderRadius: 10,
  },
  textLineFirst: {
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  textLineMiddle: {
    borderRadius: 4,
  },
  textLineLast: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
  textAlignLeft: {
    alignSelf: "flex-start",
  },
  textAlignCenter: {
    alignSelf: "center",
  },
  textAlignRight: {
    alignSelf: "flex-end",
  },
  textLabel: {
    includeFontPadding: false,
    paddingTop: 1,
  },
  drawingLayer: {
    position: "absolute",
    zIndex: 51,
  },
  sourcePostHotspot: {
    position: "absolute",
    zIndex: 49,
    backgroundColor: "transparent",
  },
  sourceStoryHotspot: {
    position: "absolute",
    zIndex: 49,
    backgroundColor: "transparent",
  },
  hotspotLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 180,
    elevation: 18,
  },
  hotspotPressable: {
    position: "absolute",
    backgroundColor: "transparent",
  },
  actionTooltipWrap: {
    position: "absolute",
    zIndex: 190,
    elevation: 20,
  },
  actionTooltipButton: {
    minWidth: 78,
    minHeight: 28,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(44,24,84,0.88)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  actionTooltipLabel: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0,
  },
  mentionText: {
    textDecorationLine: "underline",
    fontWeight: "800",
  },
});

export default memo(LookLiveCanvas);
