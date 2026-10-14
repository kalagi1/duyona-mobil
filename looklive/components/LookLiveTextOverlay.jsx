import React, { memo, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";

const MENTION_REGEX = /(@[a-zA-Z0-9_.]+)/g;
const MENTION_TOKEN_REGEX = /^@[a-zA-Z0-9_.]+$/;

const clamp01 = (value) => Math.min(1, Math.max(0, Number(value ?? 0)));

const parseMentionParts = (text = "") => {
  if (!text) return [];
  return String(text)
    .split(MENTION_REGEX)
    .filter((chunk) => chunk !== "")
    .map((chunk, index) =>
      MENTION_TOKEN_REGEX.test(chunk)
        ? { key: `m-${index}-${chunk}`, type: "mention", value: chunk }
        : { key: `t-${index}`, type: "text", value: chunk }
    );
};

function LookLiveTextOverlay({ sticker, imageRect, onMentionPress }) {
  const style = sticker?.style || {};
  const text = String(sticker?.text || "").trim();

  const absoluteX = imageRect.offsetX + clamp01(sticker?.x) * imageRect.width;
  const absoluteY = imageRect.offsetY + clamp01(sticker?.y) * imageRect.height;

  const hasBg =
    style.backgroundMode === "solid" || style.backgroundMode === "soft";
  const bubbleBg =
    style.backgroundMode === "solid"
      ? style.bgColor ?? "rgba(0,0,0,0.85)"
      : style.backgroundMode === "soft"
        ? style.bgColor ?? "rgba(0,0,0,0.35)"
        : "transparent";

  const parsedParts = useMemo(() => parseMentionParts(text), [text]);
  const appliedTextStyle = useMemo(
    () => ({
      color: style.color ?? "#fff",
      fontWeight: style.fontWeight ?? "600",
      fontStyle: style.fontStyle ?? "normal",
      textAlign: style.textAlign ?? "left",
      fontFamily: style.fontFamily,
      letterSpacing: style.letterSpacing ?? 0,
      fontSize: style.fontSize ?? 34,
    }),
    [
      style.color,
      style.fontFamily,
      style.fontSize,
      style.fontStyle,
      style.fontWeight,
      style.letterSpacing,
      style.textAlign,
    ]
  );

  const alignSelfStyle =
    style.textAlign === "right"
      ? styles.alignRight
      : style.textAlign === "center"
        ? styles.alignCenter
        : styles.alignLeft;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.layer,
        {
          left: absoluteX,
          top: absoluteY,
        },
      ]}
    >
      <View
        style={[
          styles.box,
          alignSelfStyle,
          {
            backgroundColor: bubbleBg,
            paddingHorizontal: hasBg ? 12 : 0,
            paddingVertical: hasBg ? 8 : 0,
            borderRadius: hasBg ? 12 : 0,
          },
        ]}
      >
        <Text style={[styles.text, appliedTextStyle]}>
          {parsedParts.length
            ? parsedParts.map((part) =>
                part.type === "mention" ? (
                  <Text
                    key={part.key}
                    onPress={() =>
                      onMentionPress?.({
                        handle: String(part.value || "").replace(/^@/, ""),
                      })
                    }
                    style={[appliedTextStyle, styles.mention]}
                  >
                    <Text style={[appliedTextStyle, styles.mentionAt]}>@</Text>
                    <Text style={[appliedTextStyle, styles.mentionText]}>
                      {String(part.value || "").slice(1)}
                    </Text>
                  </Text>
                ) : (
                  <Text key={part.key} style={appliedTextStyle}>
                    {part.value}
                  </Text>
                )
              )
            : text || "Metin"}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: "absolute",
    zIndex: 50,
  },
  box: {},
  text: {
    minWidth: 0,
    includeFontPadding: false,
  },
  mention: {
    textDecorationLine: "underline",
    fontWeight: "600",
  },
  mentionAt: {
    textDecorationLine: "none",
    fontWeight: "600",
  },
  mentionText: {
    textDecorationLine: "underline",
    fontWeight: "600",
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
});

export default memo(LookLiveTextOverlay);
