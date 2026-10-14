// src/screens/story/TextSticker.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Keyboard,
  Animated,
  PanResponder,
} from "react-native";
const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

const MENTION_REGEX = /(@[a-zA-Z0-9_.]+)/g;
const MENTION_TOKEN_REGEX = /^@[a-zA-Z0-9_.]+$/;

const parseMentionParts = (text = "") => {
  if (!text) return [];
  const chunks = String(text).split(MENTION_REGEX);
  return chunks.filter((chunk) => chunk !== "").map((chunk, index) => {
    if (MENTION_TOKEN_REGEX.test(chunk)) {
      return { key: `m-${index}-${chunk}`, type: "mention", value: chunk };
    }
    return { key: `t-${index}`, type: "text", value: chunk };
  });
};

function TextSticker({
  id,
  value,                 // { text, x, y, style }
  isActive,
  isEditing,
  isDeleting,

  onRequestSelect,
  onRequestEdit,         // (id) => void
  onRequestLayerSelect,
  onCommitText,          // (id, newText) => void
  onMoveEnd,             // (id, {x,y}) => void
  onMove,                // (id, {x,y}) => void
  onDragStateChange,     // (bool) => void
  onChangeStyle,         // (id, patch) => void
  onSizeChange,          // (id, {width,height}) => void
  onDeleteComplete,      // (id) => void

  headerHeight = 0,
  screen,                // { width, height } optional
  editBounds,            // { top, bottom }
}) {
  const inputRef = useRef(null);

  const [localText, setLocalText] = useState(value?.text ?? "");
  const editScale = useRef(new Animated.Value(1)).current;
  const deleteScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    setLocalText(value?.text ?? "");
  }, [value?.text]);
  const fontSize = useRef(
    new Animated.Value(value?.style?.fontSize ?? 34)
  ).current;

  const lastFontSize = useRef(value?.style?.fontSize ?? 34);
  const initialDistance = useRef(null);
  const didPinch = useRef(false);
  const dragging = useRef(false);

  useEffect(() => {
    const next = value?.style?.fontSize;
    if (typeof next === "number") {
      fontSize.setValue(next);
      lastFontSize.current = next;
    }
  }, [value?.style?.fontSize, fontSize]);


  // Focus: parent edit true olduğunda focus al
  useEffect(() => {
    if (isEditing && isActive) {
      const t = setTimeout(() => inputRef.current?.focus?.(), 50); // Android stabil
      return () => clearTimeout(t);
    }
  }, [isEditing, isActive]);

  useEffect(() => {
    if (!isActive) return;
    Animated.spring(editScale, {
      toValue: isEditing ? 1.08 : 1,
      useNativeDriver: true,
      friction: 8,
      tension: 90,
    }).start();
  }, [isEditing, isActive, editScale]);

  useEffect(() => {
    if (!isDeleting) {
      deleteScale.setValue(1);
      return;
    }
    Animated.timing(deleteScale, {
      toValue: 0,
      duration: 160,
      useNativeDriver: true,
    }).start(() => {
      onDeleteComplete?.(id);
    });
  }, [isDeleting, deleteScale, onDeleteComplete, id]);

  const getDistance = (touches) => {
    if (touches.length < 2) return 0;
    const [a, b] = touches;
    const dx = a.pageX - b.pageX;
    const dy = a.pageY - b.pageY;
    return Math.sqrt(dx * dx + dy * dy);
  };


  /* ========= Position (Animated) ========= */
  const pos = useRef(
    new Animated.ValueXY({
      x: value?.x ?? 0,
      y: value?.y ?? headerHeight + 120,
    })
  ).current;

  // parent value değişirse animasyonu sync et
  useEffect(() => {
    const nx = value?.x ?? 0;
    const ny = value?.y ?? headerHeight + 120;
    pos.setValue({ x: nx, y: ny });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.x, value?.y]);

  const lastPos = useRef({ x: value?.x ?? 0, y: value?.y ?? headerHeight + 120 });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        g.numberActiveTouches === 2 ||
        Math.abs(g.dx) > 4 ||
        Math.abs(g.dy) > 4,

      onPanResponderGrant: (evt) => {
        Keyboard.dismiss();

        // Drag
        pos.stopAnimation((v) => {
          lastPos.current = { x: v.x, y: v.y };
        });
        pos.setOffset(lastPos.current);
        pos.setValue({ x: 0, y: 0 });

        // Pinch
        if (evt.nativeEvent.touches.length === 2) {
          initialDistance.current = getDistance(evt.nativeEvent.touches);
        }
      },

      onPanResponderMove: (evt, g) => {
        /* ---------- PINCH → FONT SIZE ---------- */
        if (evt.nativeEvent.touches.length === 2) {
          const dist = getDistance(evt.nativeEvent.touches);
          if (!initialDistance.current) return;

          const ratio = dist / initialDistance.current;
          const smoothRatio = Math.pow(ratio, 0.9);
          const nextSize = lastFontSize.current * smoothRatio;

          const clamped = Math.max(12, Math.min(nextSize, 90));
          fontSize.setValue(clamped);
          didPinch.current = true;
          return;
        }

        /* ---------- DRAG ---------- */
        if (!dragging.current) {
          dragging.current = true;
          onDragStateChange?.(true);
        }
        pos.setValue({ x: g.dx * 0.9, y: g.dy * 0.9 });
        onMove?.(id, {
          x: lastPos.current.x + g.dx * 0.9,
          y: lastPos.current.y + g.dy * 0.9,
        });
      },

      onPanResponderRelease: () => {
        pos.flattenOffset();

        pos.stopAnimation((v) => {
          lastPos.current = { x: v.x, y: v.y };
          onMoveEnd?.(id, { x: v.x, y: v.y });
        });

        lastFontSize.current = fontSize.__getValue();
        if (didPinch.current) {
          onChangeStyle?.(id, { fontSize: lastFontSize.current });
          didPinch.current = false;
        }
        initialDistance.current = null;
        dragging.current = false;
        onDragStateChange?.(false);
      },
      onPanResponderTerminate: () => {
        pos.flattenOffset();
        initialDistance.current = null;
        dragging.current = false;
        didPinch.current = false;
        onDragStateChange?.(false);
      },
    })
  ).current;



  const s = value?.style ?? {};
  const maxWidth = screen?.width
    ? Math.max(120, screen.width - 32)
    : 320;
  const maxHeight = editBounds?.bottom
    ? Math.max(60, editBounds.bottom - (editBounds.top ?? 0) - 24)
    : undefined;
  const lastAutoSize = useRef(null);
  const hasBg = s.backgroundMode === "solid" || s.backgroundMode === "soft";
  const bubbleBg =
    s.backgroundMode === "solid"
      ? s.bgColor ?? "rgba(0,0,0,0.85)"
      : s.backgroundMode === "soft"
        ? s.bgColor ?? "rgba(0,0,0,0.35)"
        : "transparent";
  const bubblePaddingX = hasBg ? 12 : 0;
  const bubblePaddingY = hasBg ? 8 : 0;
  const appliedStyle = {
    color: s.color ?? "#fff",
    fontWeight: s.fontWeight ?? "600",
    fontStyle: s.fontStyle ?? "normal",
    textAlign: s.textAlign ?? "left",
    fontFamily: s.fontFamily,
    letterSpacing: s.letterSpacing ?? 0,
  };
  const alignSelfStyle =
    s.textAlign === "right"
      ? { alignSelf: "flex-end" }
      : s.textAlign === "center"
        ? { alignSelf: "center" }
        : { alignSelf: "flex-start" };
  const parsedParts = useMemo(
    () => parseMentionParts(localText || ""),
    [localText]
  );
  const mentionTextStyle = {
    color: appliedStyle?.color ?? "#fff",
    textDecorationLine: "underline",
    textDecorationColor: appliedStyle?.color ?? "#fff",
    fontWeight: "600",
  };
  const mentionAtTextStyle = {
    color: appliedStyle?.color ?? "#fff",
    textDecorationLine: "none",
    fontWeight: "600",
  };


  return (
    <Animated.View
      style={[
        styles.layer,
        {
          transform: [
            ...pos.getTranslateTransform(),
            { scale: Animated.multiply(editScale, deleteScale) },
          ],
        },
        isActive && styles.layerActive,
      ]}
      {...panResponder.panHandlers}
    >

      {/* Tap area: edit istemi parent’a gider */}
      <TouchableOpacity
        activeOpacity={1}
        onPress={() => {
          onRequestSelect?.(id);
          if (isActive && !isEditing) {
            onRequestEdit?.(id);
          }
        }}
        onLongPress={() => onRequestLayerSelect?.()}
        delayLongPress={200}
        style={styles.hitbox}
      >
        <View
          style={[
            styles.box,
            alignSelfStyle,
            {
              backgroundColor: bubbleBg,
              paddingHorizontal: bubblePaddingX,
              paddingVertical: bubblePaddingY,
              borderRadius: hasBg ? 12 : 0,
            },
          ]}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            onSizeChange?.(id, { width, height });
          }}
        >
          {isEditing && isActive ? (
            <AnimatedTextInput
              ref={inputRef}
              value={localText}
              onChangeText={(t) => {
                setLocalText(t);
                onCommitText?.(id, t);
              }}
              onContentSizeChange={(e) => {
                if (!maxHeight) return;
                const h = e?.nativeEvent?.contentSize?.height ?? 0;
                if (!h) return;
                const current = s.fontSize ?? 34;
                if (h > maxHeight && current > 12) {
                  const next = Math.max(12, current - 2);
                  if (lastAutoSize.current !== next) {
                    lastAutoSize.current = next;
                    onChangeStyle?.(id, { fontSize: next });
                  }
                } else if (h <= maxHeight && lastAutoSize.current) {
                  lastAutoSize.current = null;
                }
              }}
              multiline
              style={[
                styles.input,
                appliedStyle,
                {
                  fontSize,
                  maxWidth: Math.max(40, maxWidth - bubblePaddingX * 2),
                  maxHeight,
                },
              ]}
              placeholder="Metin yaz..."
              placeholderTextColor="rgba(255,255,255,0.6)"
            />

          ) : (
            <Animated.Text
              style={[
                styles.text,
                appliedStyle,
                {
                  fontSize,
                  maxWidth: Math.max(40, maxWidth - bubblePaddingX * 2),
                  maxHeight,
                },
              ]}
            >
              {parsedParts.length
                ? parsedParts.map((part) =>
                    part.type === "mention" ? (
                      <Text key={part.key} style={mentionTextStyle}>
                        <Text style={mentionAtTextStyle}>@</Text>
                        <Text style={mentionTextStyle}>{String(part.value || "").slice(1)}</Text>
                      </Text>
                    ) : (
                      <Text key={part.key}>{part.value}</Text>
                    )
                  )
                : localText || "Metin"}
            </Animated.Text>
          )}
        </View>

      </TouchableOpacity>
    </Animated.View>
  );
}

export default React.memo(TextSticker);

const styles = StyleSheet.create({
  layer: {
    position: "absolute",
    left: 0,
    top: 0,
    zIndex: 50,
  },
  layerActive: {
    zIndex: 80,
  },
  hitbox: {
    padding: 24,
    marginLeft: -24,
    marginTop: -24,
  },
  box: {},
  input: {
    minWidth: "100%",
    maxWidth: 320,
    padding: 0,
    margin: 0,
    includeFontPadding: false,
  },
  text: {
    minWidth: 0,
  },
});
