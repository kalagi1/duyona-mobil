import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import TransformOverlayShell from "./TransformOverlayShell";

const getTextLineHeight = (fontSize) => Math.max(Math.round(fontSize * 1.22), fontSize + 8);

function TextOverlayItem(props) {
  const { overlay } = props;
  const style = overlay?.style || {};
  const backgroundMode = style?.backgroundMode || "none";
  const hasBackground = backgroundMode === "solid" || backgroundMode === "soft";
  const fontSize = Number(style?.fontSize || 34) || 34;
  const lines = String(overlay?.text || "").split("\n");
  const alignSelfStyle =
    style?.align === "right"
      ? styles.alignRight
      : style?.align === "center"
      ? styles.alignCenter
      : styles.alignLeft;
  const lineAlignStyle =
    style?.align === "right"
      ? styles.lineAlignRight
      : style?.align === "center"
      ? styles.lineAlignCenter
      : styles.lineAlignLeft;
  const getLineShapeStyle = (index) => {
    const isSingle = lines.length === 1;
    const isFirst = index === 0;
    const isLast = index === lines.length - 1;
    if (isSingle) {
      return styles.lineShapeSingle;
    }
    if (isFirst) {
      return styles.lineShapeFirst;
    }
    if (isLast) {
      return styles.lineShapeLast;
    }
    return styles.lineShapeMiddle;
  };
  return (
    <TransformOverlayShell {...props}>
      {({ onLayout }) => (
        <View
          onLayout={onLayout}
          style={[
            styles.container,
            alignSelfStyle,
          ]}
        >
          <View
            style={[
              styles.wrap,
            ]}
          >
            {hasBackground ? (
              <View style={styles.linesWrap}>
                {lines.map((line, index) => (
                  <View
                    key={`${overlay?.id || "text"}-${index}`}
                    style={[
                      styles.lineRow,
                      lineAlignStyle,
                      getLineShapeStyle(index),
                      {
                        marginTop: index === 0 ? 0 : -6,
                        zIndex: lines.length - index,
                        backgroundColor:
                          backgroundMode === "solid"
                            ? style?.backgroundColor || "rgba(17,24,39,0.78)"
                            : style?.backgroundColor || "rgba(17,24,39,0.42)",
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.text,
                        styles.lineText,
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
                        backgroundMode === "highlight" && styles.highlightText,
                        backgroundMode === "soft" && styles.outlineText,
                      ]}
                    >
                      {line || " "}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text
                style={[
                  styles.text,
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
                  backgroundMode === "highlight" && styles.highlightText,
                  backgroundMode === "soft" && styles.outlineText,
                ]}
              >
                {String(overlay?.text || "")}
              </Text>
            )}
          </View>
        </View>
      )}
    </TransformOverlayShell>
  );
}

const styles = StyleSheet.create({
  container: {
    maxWidth: 300,
    position: "relative",
  },
  wrap: {
    alignSelf: "flex-start",
  },
  linesWrap: {
    alignSelf: "flex-start",
    gap: 0,
  },
  lineRow: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  lineShapeSingle: {
    borderRadius: 10,
  },
  lineShapeFirst: {
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  lineShapeMiddle: {
    borderRadius: 4,
  },
  lineShapeLast: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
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
  text: {
    includeFontPadding: false,
    paddingTop: 1,
  },
  lineText: {
    alignSelf: "flex-start",
  },
  highlightText: {
    textShadowColor: "rgba(0,0,0,0.32)",
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 4 },
  },
  outlineText: {
    textShadowColor: "rgba(0,0,0,0.78)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 1,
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

export default memo(TextOverlayItem);
