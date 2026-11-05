import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
import { View, Text, TouchableOpacity, Pressable, TextInput, StyleSheet, Dimensions, ScrollView, Image } from "react-native";
import Modal from "../app/components/AppModal";
import Ionicons from "react-native-vector-icons/Ionicons";
import { computeContrastColor } from "./editorUtils";
import { DEFAULT_STORY_TEXT_PRESET, STORY_TEXT_PRESETS } from "./storyTextFonts";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { runOnJS, useSharedValue, withTiming, useAnimatedStyle } from "react-native-reanimated";
import apiClient from "../app/src/lib/apiClient";

const PRESETS = STORY_TEXT_PRESETS;
const PRESET_DISPLAY = {
  marker: "Signature",
  neo: "Editor",
  serif: "Poster",
  condensed: "Bubble",
  didot: "Deco",
  type: "Type",
};

const QUICK_COLORS = [
  "#FFFFFF", // beyaz
  "#000000", // siyah
  "#0A84FF", // mavi
  "#30D158", // yesil
  "#FFD60A", // sari
  "#FF9F0A", // turuncu
  "#FF8A80", // somon
  "#FF2D55", // koyu pembe
  "#BF5AF2", // mor
  "#FF453A", // kirmizi
  "#FF69B4", // pembe
  "#FFB6C1", // acik pembe
  "#FFF1D6", // krem
  "#FFF7B2", // acik sari
  "#D2B48C", // acik kahve
  "#8D6E63", // kahve
  "#5D4037", // koyu kahve
  "#1B5E20", // koyu yesil
  "#0D0D0D", // siyah (koyu)
  "#F2F2F2", // acik gri
  "#E6E6E6",
  "#DADADA",
  "#CECECE",
  "#C2C2C2",
  "#B6B6B6",
  "#AAAAAA",
  "#9E9E9E",
  "#929292",
  "#868686",
  "#FFFFFF", // beyaza kadar acilan son
];

const MIN_FONT = 12;
const MAX_FONT = 90;
const PRESET_TOOLBAR_HEIGHT = 144;
const COLOR_TOOLBAR_HEIGHT = 182;
const MENTION_TOOLBAR_HEIGHT = 148;
const DEFAULT_CHAR_FACTOR = 0.7;
const DEFAULT_MODAL_TEXT_STATE = {
  mode: "plain",
  color: "#FFFFFF",
  bgColor: "#000000",
  canvasBgColor: "#000000",
};

const getColorIndex = (hex) => {
  if (typeof hex !== "string") return 0;
  const normalized = hex.toLowerCase();
  const idx = QUICK_COLORS.findIndex((c) => c.toLowerCase() === normalized);
  return idx >= 0 ? idx : 0;
};

const estimateTokenWidth = (
  token = "",
  fontSize = 28,
  letterSpacing = 0,
  fontWeight = "600",
  fontStyle = "normal"
) => {
  if (!token) return 0;
  let units = 0;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i];
    if (/[WM@#%&]/.test(ch)) {
      units += 1.02;
    } else if (/[ilI1.,!'"`]/.test(ch)) {
      units += 0.35;
    } else {
      units += DEFAULT_CHAR_FACTOR;
    }
  }
  const weight =
    typeof fontWeight === "string" && parseInt(fontWeight, 10) >= 700
      ? 1.08
      : 1;
  const italic = fontStyle === "italic" ? 1.04 : 1;
  return (
    units * fontSize * weight * italic +
    Math.max(0, token.length - 1) * (letterSpacing || 0)
  );
};

const estimateLongestWordWidth = (
  text = "",
  fontSize = 28,
  letterSpacing = 0,
  fontWeight = "600",
  fontStyle = "normal"
) => {
  const tokens = String(text || "")
    .split(/[\s\n]+/)
    .filter(Boolean);
  if (!tokens.length) return 0;
  return tokens.reduce((max, token) => {
    const width = estimateTokenWidth(
      token,
      fontSize,
      letterSpacing,
      fontWeight,
      fontStyle
    );
    return width > max ? width : max;
  }, 0);
};

export default function TextEditorModal({
  visible,
  initialValue,
  onCommit,
  onCancel,
  onMention,
  keyboardScreenY,
}) {
  const [draft, setDraft] = useState(() => initialValue);
  const [colorIndex, setColorIndex] = useState(0);
  const [bgColorIndex, setBgColorIndex] = useState(0);
  const [paletteMode, setPaletteMode] = useState("text"); // text | bg
  const [showColors, setShowColors] = useState(false);
  const [activeColorPage, setActiveColorPage] = useState(0);
  const [colorPageWidth, setColorPageWidth] = useState(0);
  const [forcedSelection, setForcedSelection] = useState(null);
  const [mentionActive, setMentionActive] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionStart, setMentionStart] = useState(null);
  const [mentionLoading, setMentionLoading] = useState(false);
  const [mentionUsers, setMentionUsers] = useState([]);
  const [mentionBusinesses, setMentionBusinesses] = useState([]);
  const [selectedMentions, setSelectedMentions] = useState({});
  const insets = useSafeAreaInsets();
  const sizeBarHeight = useSharedValue(0);
  const maxHeightRef = useRef(0);
  const inputRef = useRef(null);
  const editorInitializedRef = useRef(false);
  const selectionRef = useRef({ start: 0, end: 0 });
  const draftRef = useRef(initialValue ?? {});
  const mentionTimerRef = useRef(null);
  const mentionAbortRef = useRef(null);
  const mentionCacheRef = useRef(new Map());
  const mentionRequestSeqRef = useRef(0);

  const value = useMemo(() => draft ?? initialValue, [draft, initialValue]);
  const orderedPresets = useMemo(() => {
    const order = ["marker", "neo", "serif", "condensed", "didot", "type"];
    return order
      .map((key) => PRESETS.find((item) => item.key === key))
      .filter(Boolean);
  }, []);

  const extractMentionHandles = useCallback((text) => {
    if (!text || typeof text !== "string") return [];
    const matches = text.match(/@[a-zA-Z0-9_.]+/g) || [];
    const unique = new Set(
      matches.map((m) => m.slice(1).toLowerCase()).filter(Boolean)
    );
    return Array.from(unique);
  }, []);

  const getMentionRangeAtCursor = useCallback((text, cursor) => {
    const safeText = String(text || "");
    const safeCursor = Math.max(0, Math.min(Number(cursor || 0), safeText.length));
    const uptoCursor = safeText.slice(0, safeCursor);
    const match = uptoCursor.match(/(^|[\s\n])@([a-zA-Z0-9_.]*)$/);
    if (!match) return null;
    const start = uptoCursor.length - (match[2]?.length || 0) - 1;
    let end = safeCursor;
    while (
      end < safeText.length &&
      /[a-zA-Z0-9_.]/.test(safeText.charAt(end))
    ) {
      end += 1;
    }
    return { start, end };
  }, []);

  const updateMentionState = useCallback(
    (text, cursor) => {
      if (typeof text !== "string") {
        setMentionActive(false);
        setMentionQuery("");
        setMentionStart(null);
        return;
      }
      const uptoCursor = text.slice(0, cursor);
      const match = uptoCursor.match(/(^|[\s\n])@([a-zA-Z0-9_.]*)$/);
      if (!match) {
        setMentionActive(false);
        setMentionQuery("");
        setMentionStart(null);
        return;
      }
      const query = match?.[2] ?? "";
      const start = uptoCursor.length - query.length - 1;
      setMentionActive(true);
      setMentionQuery(query);
      setMentionStart(start);
    },
    []
  );

  const extractList = useCallback((payload) => {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.data?.data)) return payload.data.data;
    return [];
  }, []);

  const mapUserResult = useCallback((item) => {
    const handle = item?.username || item?.user?.username;
    if (!handle) return null;
    return {
      id: item?.id,
      type: "user",
      handle,
      title: `@${handle}`,
      subtitle:
        item?.full_name ||
        [item?.first_name, item?.last_name].filter(Boolean).join(" ") ||
        null,
      isVerified: !!item?.is_verified,
      avatar:
        item?.avatar_url || item?.avatar?.url || item?.user?.avatar?.url || null,
    };
  }, []);

  const mapBusinessResult = useCallback((item) => {
    const handle =
      item?.username ||
      item?.user?.username ||
      item?.business_username ||
      null;
    if (!handle) return null;
    return {
      id: item?.id,
      type: "business",
      handle,
      title: `@${handle}`,
      subtitle: item?.business_name || item?.name || null,
      isVerified: !!item?.is_verified,
      avatar:
        item?.logo_url ||
        item?.logo?.url ||
        item?.avatar_url ||
        item?.user?.avatar?.url ||
        item?.cover_url ||
        null,
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      editorInitializedRef.current = false;
      return;
    }
    // The parent rebuilds initialValue when keyboard/layout state changes.
    // Initialize once per opening so those updates cannot erase the draft.
    if (editorInitializedRef.current) return;
    editorInitializedRef.current = true;
    const nextInitial = {
      ...DEFAULT_MODAL_TEXT_STATE,
      ...(initialValue ?? {}),
    };
    draftRef.current = nextInitial;
    setDraft(nextInitial);
    setColorIndex(getColorIndex(nextInitial?.color || "#FFFFFF"));
    setBgColorIndex(
      getColorIndex(nextInitial?.canvasBgColor || nextInitial?.bgColor || "#000000")
    );
    setPaletteMode(nextInitial?.mode === "bg" ? "bg" : "text");
    setShowColors(false);
    setActiveColorPage(0);
    selectionRef.current = { start: 0, end: 0 };
    setForcedSelection(null);
    setMentionActive(false);
    setMentionQuery("");
    setMentionStart(null);
    setMentionUsers([]);
    setMentionBusinesses([]);
    setSelectedMentions({});
  }, [visible, initialValue]);

  useEffect(() => {
    if (!visible) {
      if (mentionTimerRef.current) {
        clearTimeout(mentionTimerRef.current);
        mentionTimerRef.current = null;
      }
      if (mentionAbortRef.current) {
        mentionAbortRef.current.abort();
        mentionAbortRef.current = null;
      }
      setMentionLoading(false);
      return;
    }
    if (!mentionActive) {
      if (mentionTimerRef.current) {
        clearTimeout(mentionTimerRef.current);
        mentionTimerRef.current = null;
      }
      if (mentionAbortRef.current) {
        mentionAbortRef.current.abort();
        mentionAbortRef.current = null;
      }
      setMentionLoading(false);
      setMentionUsers([]);
      setMentionBusinesses([]);
      return;
    }

    if (mentionTimerRef.current) clearTimeout(mentionTimerRef.current);
    const query = mentionQuery.trim().toLowerCase();
    const cached = mentionCacheRef.current.get(query);
    if (cached) {
      setMentionUsers(cached.users);
      setMentionBusinesses(cached.businesses);
      setMentionLoading(false);
      return;
    }
    setMentionLoading(true);
    mentionTimerRef.current = setTimeout(async () => {
      const requestSeq = mentionRequestSeqRef.current + 1;
      mentionRequestSeqRef.current = requestSeq;
      if (mentionAbortRef.current) mentionAbortRef.current.abort();
      const controller = new AbortController();
      mentionAbortRef.current = controller;
      try {
        const [usersRes, businessesRes] = await Promise.allSettled([
          apiClient.get("/users/search", {
            params: { search: query, per_page: 20, autocomplete: true },
            signal: controller.signal,
            noCache: true,
            dedupe: false,
          }),
          apiClient.get("/business/search", {
            params: { q: query, per_page: 20, autocomplete: true },
            signal: controller.signal,
            noCache: true,
            dedupe: false,
          }),
        ]);
        if (mentionRequestSeqRef.current !== requestSeq) return;
        const users = extractList(usersRes.status === "fulfilled" ? usersRes.value?.data : null)
          .map(mapUserResult)
          .filter(Boolean);
        const businesses = extractList(businessesRes.status === "fulfilled" ? businessesRes.value?.data : null)
          .map(mapBusinessResult)
          .filter(Boolean);
        mentionCacheRef.current.set(query, { users, businesses });
        setMentionUsers(users);
        setMentionBusinesses(businesses);
      } catch (e) {
        if (mentionRequestSeqRef.current === requestSeq && e?.name !== "CanceledError" && e?.name !== "AbortError") {
          setMentionUsers([]);
          setMentionBusinesses([]);
        }
      } finally {
        if (mentionRequestSeqRef.current === requestSeq) {
          setMentionLoading(false);
        }
      }
    }, 0);

    return () => {
      if (mentionTimerRef.current) {
        clearTimeout(mentionTimerRef.current);
        mentionTimerRef.current = null;
      }
    };
  }, [
    visible,
    mentionActive,
    mentionQuery,
    extractList,
    mapUserResult,
    mapBusinessResult,
  ]);

  const mentionSuggestions = useMemo(() => {
    const merged = [...mentionUsers, ...mentionBusinesses];
    const seen = new Set();
    const list = [];
    merged.forEach((item) => {
      const key = String(item?.handle || "").toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      list.push(item);
    });
    return list;
  }, [mentionUsers, mentionBusinesses]);

  const keepFocus = () => {
    inputRef.current?.focus?.();
  };

  const bgColor = useMemo(() => {
    if (value?.mode !== "bg") return "transparent";
    return value?.bgColor || value?.color || "#000000";
  }, [value]);

  const textColor = useMemo(() => {
    if (value?.mode === "bg") return computeContrastColor(bgColor);
    return value?.color || "#FFFFFF";
  }, [value, bgColor]);
  const textAlign = value?.align ?? "left";
  const bubbleAlignStyle =
    textAlign === "right"
      ? styles.alignRight
      : textAlign === "center"
        ? styles.alignCenter
        : styles.alignLeft;
  const lineAlignStyle =
    textAlign === "right"
      ? styles.lineAlignRight
      : textAlign === "center"
        ? styles.lineAlignCenter
        : styles.lineAlignLeft;
  const hasTextBg = value?.mode === "bg" || value?.mode === "outline";
  const bubblePaddingX = hasTextBg ? 10 : 0;
  const bubblePaddingY = hasTextBg ? 4 : 0;
  const draftText = String(value?.text || "");
  const hasRenderableText = draftText.trim().length > 0;
  const showBgPreview = hasTextBg && hasRenderableText;
  const previewLines = draftText.length ? draftText.split("\n") : ["Bir şeyler yaz..."];
  const getPreviewLineShapeStyle = (index) => {
    const isSingle = previewLines.length === 1;
    const isFirst = index === 0;
    const isLast = index === previewLines.length - 1;
    if (isSingle) return styles.editLineShapeSingle;
    if (isFirst) return styles.editLineShapeFirst;
    if (isLast) return styles.editLineShapeLast;
    return styles.editLineShapeMiddle;
  };

  const setPatch = useCallback(
    (patch) =>
      setDraft((prev) => {
        const base = prev ?? draftRef.current ?? initialValue ?? {};
        const next = { ...base, ...patch };
        draftRef.current = next;
        return next;
      }),
    [initialValue]
  );

  const setCanvasBgColor = (hex, index) => {
    if (typeof index === "number") setBgColorIndex(index);
    setPatch({ canvasBgColor: hex, canvasBgEnabled: true });
  };

  const toggleTextBg = () => {
    if (value?.mode === "bg") {
      setPatch({ mode: "plain" });
      return;
    }
    setPatch({
      mode: "bg",
      color: "#FFFFFF",
      bgColor: "#2C2C2C",
    });
  };

  const setColor = (hex, index) => {
    if (typeof index === "number") setColorIndex(index);
    if (value?.mode === "bg") {
      setPatch({ color: hex, bgColor: hex });
      return;
    }
    setPatch({ color: hex });
  };

  const sizeToPct = (size) =>
    sizeBarHeight.value > 0 ? (size - MIN_FONT) / (MAX_FONT - MIN_FONT) : 0;
  const pctToSize = (pct) =>
    Math.round(MIN_FONT + pct * (MAX_FONT - MIN_FONT));

  const updateFontFromY = (y) => {
    const h = Math.max(1, sizeBarHeight.value);
    const pct = Math.max(0, Math.min(1, 1 - y / h));
    setPatch({ fontSize: pctToSize(pct) });
  };

  const railX = useSharedValue(-22);
  const sizeGesture = Gesture.Pan()
    .onBegin((e) => {
      railX.value = withTiming(0, { duration: 120 });
      runOnJS(updateFontFromY)(e.y);
    })
    .onUpdate((e) => runOnJS(updateFontFromY)(e.y))
    .onEnd(() => {
      railX.value = withTiming(-22, { duration: 180 });
    });

  const railStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: railX.value }],
  }));


  const screen = Dimensions.get("window");
  const screenH = screen.height;
  const screenW = screen.width;
  const kbTop = keyboardScreenY && keyboardScreenY > 0 ? keyboardScreenY : screenH;
  const toolbarBottom = Math.max(0, screenH - kbTop);
  const toolbarBottomOffset =
    toolbarBottom > 0
      ? toolbarBottom + Math.max(insets.bottom, 10) + 12
      : Math.max(insets.bottom, 10) + 8;
  const activeToolbarHeight = mentionActive
    ? MENTION_TOOLBAR_HEIGHT
    : showColors
    ? COLOR_TOOLBAR_HEIGHT
    : PRESET_TOOLBAR_HEIGHT;
  const reservedBottomSpace = toolbarBottomOffset + activeToolbarHeight + 18;
  const textMaxHeight = Math.max(
    120,
    screenH - (insets.top + 124) - reservedBottomSpace
  );
  const textMaxWidth = Math.max(140, screenW - 32);
  maxHeightRef.current = textMaxHeight;

  const lastAdjustRef = useRef(0);
  const contentMeasureRef = useRef({ width: 0, height: 0 });

  const adjustFontToFit = (contentHeight, contentWidth = 0) => {
    const maxH = maxHeightRef.current || 0;
    const maxW = textMaxWidth - bubblePaddingX * 2;
    if (!maxH || !maxW) return;

    const now = Date.now();
    if (now - lastAdjustRef.current < 30) return;

    const currentSize = value?.fontSize ?? 28;
    if (currentSize <= MIN_FONT) return;

    const textValue = String(draftRef.current?.text || "");
    const getEstimatedWord = (size) =>
      estimateLongestWordWidth(
        textValue,
        size,
        value?.letterSpacing ?? 0,
        value?.fontWeight ?? "600",
        value?.fontStyle ?? "normal"
      );
    const estimatedLongestWord = getEstimatedWord(currentSize);

    const overflowH = contentHeight > maxH;
    const overflowW = contentWidth > maxW;
    const overflowWord = estimatedLongestWord > maxW - 4;
    if (!overflowH && !overflowW && !overflowWord) return;

    let next = currentSize - 2;
    if (overflowW && contentWidth > 0) {
      const ratioW = maxW / contentWidth;
      next = Math.min(next, Math.floor(currentSize * ratioW) - 1);
    }
    if (overflowH && contentHeight > 0) {
      const ratioH = maxH / contentHeight;
      next = Math.min(next, Math.floor(currentSize * ratioH) - 1);
    }
    if (overflowWord && estimatedLongestWord > 0) {
      let testSize = next;
      while (testSize > MIN_FONT && getEstimatedWord(testSize) > maxW - 4) {
        testSize -= 1;
      }
      next = Math.min(next, testSize);
    }
    next = Math.max(MIN_FONT, next);

    if (next !== currentSize) {
      lastAdjustRef.current = now;
      setPatch({ fontSize: next });
    }
  };

  const handleContentSizeChange = (e) => {
    const w = e?.nativeEvent?.contentSize?.width ?? 0;
    const h = e?.nativeEvent?.contentSize?.height ?? 0;
    contentMeasureRef.current = { width: w, height: h };
    adjustFontToFit(h, w);
  };

  const handleChangeText = (t) => {
    setPatch({ text: t });
    const cursor = selectionRef.current?.end ?? t.length;
    updateMentionState(t, cursor);
    const handlesInText = new Set(extractMentionHandles(t).map((h) => h.toLowerCase()));
    setSelectedMentions((prev) => {
      const keys = Object.keys(prev || {});
      if (!keys.length) return prev;
      let changed = false;
      const next = {};
      keys.forEach((key) => {
        if (handlesInText.has(key)) {
          next[key] = prev[key];
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
    // instant check using estimated line height
    const lineH = Math.round((value?.fontSize ?? 28) * 1.25);
    const maxH = maxHeightRef.current || 0;
    if (lineH > 0 && maxH > 0) {
      const lines = t.split("\n").length || 1;
      adjustFontToFit(lines * lineH);
    }
  };

  useEffect(() => {
    const { width, height } = contentMeasureRef.current;
    if (!width && !height) return;
    adjustFontToFit(height, width);
  }, [value?.fontSize, value?.text, value?.letterSpacing]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectionChange = (event) => {
    const next = event?.nativeEvent?.selection;
    if (!next) return;
    selectionRef.current = next;
    updateMentionState(value?.text ?? "", next.end);
  };

  const liveTextStyle = {
    color: textColor,
    fontSize: value?.fontSize ?? 28,
    fontFamily: value?.fontFamily || DEFAULT_STORY_TEXT_PRESET.style.fontFamily,
    fontWeight: value?.fontWeight,
    fontStyle: value?.fontStyle,
    letterSpacing: value?.letterSpacing ?? 0,
    textAlign,
  };

  const handleMentionSelect = (item) => {
    const handle = item?.handle;
    if (!handle) return;
    const currentText = String(value?.text || "");
    const cursor = selectionRef.current?.end ?? currentText.length;
    const range =
      getMentionRangeAtCursor(currentText, cursor) ||
      (mentionStart != null
        ? {
            start: mentionStart,
            end: Math.max(mentionStart + 1 + (mentionQuery?.length || 0), cursor),
          }
        : null);
    if (!range) return;
    const { start, end } = range;
    const before = currentText.slice(0, start);
    const after = currentText.slice(end);
    const insert = `@${handle} `;
    const nextText = `${before}${insert}${after}`;
    const nextCursor = before.length + insert.length;
    const nextSelection = { start: nextCursor, end: nextCursor };
    setPatch({ text: nextText });
    setMentionActive(false);
    setMentionQuery("");
    setMentionStart(null);
    setMentionUsers([]);
    setMentionBusinesses([]);
    setSelectedMentions((prev) => ({
      ...(prev || {}),
      [String(handle).toLowerCase()]: {
        id: item?.id || null,
        type: item?.type || "user",
        handle,
      },
    }));
    selectionRef.current = nextSelection;
    setForcedSelection(nextSelection);
    requestAnimationFrame(() => {
      inputRef.current?.focus?.();
      setTimeout(() => setForcedSelection(null), 80);
    });
    onMention?.(item);
  };

  if (!visible) return null;

  const pages = [
    { id: "p0", colors: QUICK_COLORS.slice(0, 10) },
    { id: "p1", colors: QUICK_COLORS.slice(10, 20) },
    { id: "p2", colors: QUICK_COLORS.slice(20, 30) },
  ];

  const commitDraft = () =>
    onCommit?.({
      ...value,
      mentions: extractMentionHandles(value?.text || ""),
      mentionsMeta: extractMentionHandles(value?.text || "")
        .map((handle) => selectedMentions[String(handle).toLowerCase()])
        .filter(Boolean),
    });

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onShow={() => inputRef.current?.focus()}
      onRequestClose={onCancel}
     avoidKeyboard>
      <GestureHandlerRootView style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={commitDraft} />
        <TouchableOpacity
          style={[styles.doneBtn, { top: insets.top + 16 }]}
          onPress={commitDraft}
        >
          <Text style={styles.doneText}>Bitti</Text>
        </TouchableOpacity>

        <View
          style={[
            styles.container,
            {
              paddingTop: insets.top + 124,
              paddingBottom: reservedBottomSpace,
            },
          ]}
        >
          <View style={[styles.textWrap, { maxHeight: textMaxHeight }]}>
            <View
              style={[
                styles.textBubble,
                bubbleAlignStyle,
                {
                  maxWidth: textMaxWidth,
                },
              ]}
            >
              {showBgPreview ? (
                <View pointerEvents="none" style={styles.editBgLinesWrap}>
                  {previewLines.map((line, index) => (
                    <View
                      key={`edit-line-${index}`}
                      style={[
                        styles.editBgLine,
                        lineAlignStyle,
                        getPreviewLineShapeStyle(index),
                        {
                          marginTop: index === 0 ? 0 : -6,
                          zIndex: previewLines.length - index,
                          backgroundColor: bgColor,
                          paddingHorizontal: bubblePaddingX,
                          paddingVertical: bubblePaddingY,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.editBgText,
                          liveTextStyle,
                          !draftText && styles.editBgPlaceholderText,
                        ]}
                      >
                        {line || " "}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <TextInput
                ref={inputRef}
                value={value?.text}
                onChangeText={handleChangeText}
                onSelectionChange={handleSelectionChange}
                selection={forcedSelection || undefined}
                placeholder="Bir şeyler yaz..."
                placeholderTextColor={
                  showBgPreview ? "transparent" : "rgba(255,255,255,0.6)"
                }
                selectionColor="#2F80FF"
                caretColor="#2F80FF"
                multiline
                scrollEnabled={false}
                blurOnSubmit={false}
                onContentSizeChange={handleContentSizeChange}
                style={[
                  styles.input,
                  {
                    ...liveTextStyle,
                    color: showBgPreview ? "transparent" : liveTextStyle.color,
                    backgroundColor: "transparent",
                    textAlignVertical: "bottom",
                    maxWidth: textMaxWidth - bubblePaddingX * 2,
                    textShadowColor:
                      showBgPreview && value?.mode === "outline"
                        ? "transparent"
                        : undefined,
                  },
                  showBgPreview && styles.inputOnBgPreview,
                  value?.mode === "outline" && styles.outlineText,
                ]}
              />
            </View>
          </View>
        </View>

        {mentionActive && (
          <View style={[styles.mentionSliderWrap, { bottom: toolbarBottomOffset }]}>
            {mentionLoading && (
              <Text style={styles.mentionHint}>Hesap aranıyor…</Text>
            )}
            {!mentionLoading &&
              mentionSuggestions.length === 0 && (
                <Text style={styles.mentionHint}>Sonuç bulunamadı</Text>
              )}
            {!!mentionSuggestions.length && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="always"
                contentContainerStyle={styles.mentionSliderContent}
              >
                {mentionSuggestions.map((item) => (
                  <TouchableOpacity
                    key={`${item.type}-${item.id}-${item.handle}`}
                    style={styles.mentionChip}
                    activeOpacity={0.8}
                    onPressIn={keepFocus}
                    onPress={() => handleMentionSelect(item)}
                  >
                    {item.avatar ? (
                      <Image
                        source={{ uri: item.avatar }}
                        style={styles.mentionAvatar}
                      />
                    ) : (
                      <View style={styles.mentionAvatarFallback}>
                        <Text style={styles.mentionAvatarFallbackText}>
                          {(item.handle || "?").slice(0, 1).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View style={styles.mentionNameRow}>
                      <Text style={styles.mentionName} numberOfLines={1}>
                        {item.handle}
                      </Text>
                      {!!item.isVerified && (
                        <Ionicons
                          name="checkmark-circle"
                          size={12}
                          color="#2698ff"
                        />
                      )}
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        )}

        {!mentionActive && (
          <View
            style={[
              styles.toolbarStack,
              { bottom: toolbarBottomOffset },
            ]}
          >
          {showColors && (
            <View style={styles.colorRow}>
              <TouchableOpacity
                style={[
                  styles.colorSwatch,
                  styles.colorSwatchIcon,
                  { backgroundColor: value?.color || "#fff" },
                  styles.colorSwatchActive,
                ]}
                onPress={() => {
                  setPaletteMode("text");
                  keepFocus();
                }}
                onPressIn={keepFocus}
              >
                <Ionicons name="brush-outline" size={16} color="#111" />
              </TouchableOpacity>

              <View
                style={styles.colorPager}
                onLayout={(e) => setColorPageWidth(e.nativeEvent.layout.width)}
              >
                <ScrollView
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="always"
                  onMomentumScrollEnd={(e) => {
                    const w = colorPageWidth || 1;
                    const page = Math.round(e.nativeEvent.contentOffset.x / w);
                    setActiveColorPage(page);
                  }}
                >
                  {pages.map((p) => (
                    <View
                      key={p.id}
                      style={[
                        styles.colorPage,
                        { width: colorPageWidth || "100%" },
                      ]}
                    >
                      {p.colors.map((c) => {
                        const idx = QUICK_COLORS.indexOf(c);
                        return (
                          <TouchableOpacity
                            key={`${p.id}-${c}`}
                            style={[
                              styles.colorSwatch,
                              { backgroundColor: c },
                              paletteMode === "text" &&
                                (value?.color || QUICK_COLORS[colorIndex]) === c &&
                                styles.colorSwatchActive,
                              paletteMode === "bg" &&
                                (value?.canvasBgColor || QUICK_COLORS[bgColorIndex]) === c &&
                                styles.colorSwatchActive,
                            ]}
                            onPress={() => {
                              if (paletteMode === "text") {
                                setColor(c, idx);
                              } else {
                                setCanvasBgColor(c, idx);
                              }
                              keepFocus();
                            }}
                            onPressIn={keepFocus}
                          />
                        );
                      })}
                    </View>
                  ))}
                </ScrollView>
              </View>
            </View>
          )}
          {showColors && (
            <View style={styles.colorControlRow}>
              <View style={styles.dotsRow}>
                <View style={[styles.dot, activeColorPage === 0 && styles.dotActive]} />
                <View style={[styles.dot, activeColorPage === 1 && styles.dotActive]} />
                <View style={[styles.dot, activeColorPage === 2 && styles.dotActive]} />
              </View>
            </View>
          )}
          {!showColors && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={styles.presetRow}
            >
              {orderedPresets.map((p) => (
                <TouchableOpacity
                  key={p.key}
                  style={[
                    styles.presetChip,
                    value?.preset === p.key && styles.presetActive,
                  ]}
                  onPress={() => {
                    setPatch({ preset: p.key, ...p.style });
                    keepFocus();
                  }}
                >
                  <Text
                    style={[
                      styles.presetText,
                      value?.preset === p.key && styles.presetTextActive,
                      {
                        fontFamily: p.style?.fontFamily,
                        fontWeight: p.style?.fontWeight,
                        fontStyle: p.style?.fontStyle,
                        letterSpacing: p.style?.letterSpacing ?? 0,
                      },
                    ]}
                  >
                    {PRESET_DISPLAY[p.key] || p.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          <View style={styles.toolRow}>
            <TouchableOpacity
              style={styles.toolBtn}
              onPress={() => {
                setShowColors(false);
                keepFocus();
              }}
            >
              <Text style={styles.toolText}>Aa</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.colorPickerBtn}
              onPress={() => {
                setShowColors(true);
                setPaletteMode("text");
                keepFocus();
              }}
            >
              <View
                style={[
                  styles.colorPickerDot,
                  { backgroundColor: value?.color || "#FFFFFF" },
                ]}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.toolBtn}
              onPress={() => {
                setPatch({ align: "left" });
                keepFocus();
              }}
            >
              <Ionicons name="reorder-two-outline" size={18} color="#fff" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.toolBtn}
              onPress={() => {
                setPatch({ align: "center" });
                keepFocus();
              }}
            >
              <Ionicons name="reorder-three-outline" size={18} color="#fff" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.toolBtn}
              onPress={() => {
                setPatch({ align: "right" });
                keepFocus();
              }}
            >
              <Ionicons name="reorder-two" size={18} color="#fff" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.toolBtn}
              onPress={() => {
                toggleTextBg();
                keepFocus();
              }}
            >
              <Ionicons name="square-outline" size={18} color="#fff" />
            </TouchableOpacity>
          </View>

          </View>
        )}

        <GestureDetector gesture={sizeGesture}>
          <Animated.View style={[styles.sizeRail, railStyle]}>
            <View
              style={styles.sizeBar}
              onLayout={(e) => {
                sizeBarHeight.value = e.nativeEvent.layout.height;
              }}
            >
              <View
                style={[
                  styles.sizeFill,
                  { height: `${Math.round(sizeToPct(value?.fontSize ?? 28) * 100)}%` },
                ]}
              />
              <View
                style={[
                  styles.sizeKnob,
                  { bottom: sizeBarHeight.value * sizeToPct(value?.fontSize ?? 28) - 9 },
                ]}
              />
            </View>
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    justifyContent: "flex-start",
  },
  doneBtn: {
    position: "absolute",
    right: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.15)",
    zIndex: 5,
  },
  doneText: {
    color: "#fff",
    fontWeight: "600",
  },
  textWrap: {
    flex: 1,
    width: "100%",
    minHeight: 160,
    justifyContent: "flex-end",
    marginTop: 0,
    paddingBottom: 0,
  },
  input: {
    maxWidth: "100%",
    minWidth: 180,
    flexShrink: 1,
    paddingHorizontal: 0,
    paddingVertical: 0,
    margin: 0,
    borderRadius: 0,
    includeFontPadding: false,
  },
  textBubble: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    position: "relative",
  },
  alignLeft: {
    alignSelf: "flex-start",
  },
  alignCenter: {
    alignSelf: "center",
  },
  alignRight: {
    alignSelf: "flex-end",
  },
  lineAlignLeft: {
    alignSelf: "flex-start",
  },
  lineAlignCenter: {
    alignSelf: "center",
  },
  lineAlignRight: {
    alignSelf: "flex-end",
  },
  editBgLinesWrap: {
    alignSelf: "flex-start",
    gap: 0,
  },
  editBgLine: {
  },
  editLineShapeSingle: {
    borderRadius: 10,
  },
  editLineShapeFirst: {
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  editLineShapeMiddle: {
    borderRadius: 4,
  },
  editLineShapeLast: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
  editBgText: {
    includeFontPadding: false,
    color: "transparent",
  },
  editBgPlaceholderText: {
    color: "transparent",
  },
  outlineText: {
    textShadowColor: "rgba(0,0,0,0.8)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 1,
  },
  inputOnBgPreview: {
    position: "absolute",
    top: 4,
    left: 10,
  },
  toolbarStack: {
    position: "absolute",
    left: 12,
    right: 12,
    gap: 10,
  },
  mentionSliderWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    minHeight: 120,
    paddingTop: 8,
    paddingBottom: 6,
    backgroundColor: "rgba(0,0,0,0.38)",
    zIndex: 50,
    elevation: 50,
  },
  mentionSliderContent: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 10,
  },
  mentionHint: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 12,
    fontWeight: "600",
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  mentionChip: {
    width: 86,
    alignItems: "center",
  },
  mentionAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  mentionAvatarFallback: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  mentionAvatarFallbackText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "600",
  },
  mentionNameRow: {
    marginTop: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    maxWidth: 86,
  },
  mentionName: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
  },
  presetRow: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 2,
  },
  presetChip: {
    minWidth: 102,
    paddingHorizontal: 16,
    height: 48,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    justifyContent: "center",
    alignItems: "center",
  },
  presetActive: {
    backgroundColor: "#FFFFFF",
    borderColor: "rgba(255,255,255,0.92)",
  },
  presetText: {
    color: "#fff",
    fontWeight: "500",
    fontSize: 14,
  },
  presetTextActive: {
    color: "#111111",
  },
  toolRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "nowrap",
    width: "100%",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: "rgba(72,78,89,0.82)",
  },
  colorRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingBottom: 6,
    width: "100%",
    gap: 8,
  },
  colorPager: {
    flex: 1,
  },
  colorPage: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  colorSwatch: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.9)",
    backgroundColor: "#fff",
  },
  colorSwatchIcon: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#B620E0",
    borderColor: "#fff",
  },
  colorSwatchActive: {
    borderColor: "#2F80FF",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  colorControlRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 0,
    marginTop: -4,
  },
  dotsRow: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.45)",
  },
  dotActive: {
    backgroundColor: "#fff",
  },
  sliderTrack: {
    flex: 1,
    height: 4,
    marginLeft: 12,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
  },
  toolBtn: {
    flex: 1,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  toolText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 18,
  },
  colorPickerBtn: {
    flex: 1,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  colorPickerDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: "#fff",
  },
  sizeRail: {
    position: "absolute",
    left: 6,
    top: 120,
    height: 220,
    width: 28,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  sizeBar: {
    flex: 1,
    width: 6,
    alignSelf: "center",
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
  },
  sizeFill: {
    width: "100%",
    backgroundColor: "#fff",
    opacity: 0.9,
    position: "absolute",
    bottom: 0,
  },
  sizeKnob: {
    position: "absolute",
    left: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#2F80FF",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.9)",
  },
});
