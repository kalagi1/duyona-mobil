import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import HashtagText from "./HashtagText";

export default function ExpandablePostText({
  collapsedLines,
  text: rawText,
  textStyle,
  hashtagStyle,
  onHashtagPress,
  style,
  textContainerStyle,
  toggleStyle,
  toggleTextStyle,
  moreLabel = "Devamını gör",
  children
}) {
  // Sondaki bos satirlar yaziyla dugme arasinda bosluk birakir ve gereksiz "Daha az gör" cikarir.
  const text = typeof rawText === "string" ? rawText.replace(/[\s\u200B\u2800]+$/, "") : rawText;
  const [expanded, setExpanded] = useState(false);
  const [fullHeight, setFullHeight] = useState(0);
  const [collapsedHeight, setCollapsedHeight] = useState(0);
  const canExpand = collapsedHeight > 0 && fullHeight > collapsedHeight + 0.5;
  const measure = setHeight => event => setHeight(event.nativeEvent.layout.height);

  return (
    <View style={style}>
      <View style={textContainerStyle}>
        <View>
          <View onLayout={measure(expanded ? setFullHeight : setCollapsedHeight)}>
            <HashtagText
              text={text}
              style={textStyle}
              hashtagStyle={hashtagStyle}
              onHashtagPress={onHashtagPress}
              numberOfLines={expanded ? undefined : collapsedLines}
            />
          </View>
          {/* Measure the other state at the same width without reserving space. */}
          <View
            style={styles.measurement}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            aria-hidden
            onLayout={measure(expanded ? setCollapsedHeight : setFullHeight)}
          >
            <HashtagText
              text={text}
              style={textStyle}
              hashtagStyle={hashtagStyle}
              numberOfLines={expanded ? collapsedLines : undefined}
            />
          </View>
        </View>
      </View>
      {children}
      {canExpand ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={event => {
            event.stopPropagation();
            setExpanded(previous => !previous);
          }}
          style={toggleStyle}
        >
          <Text style={toggleTextStyle}>{expanded ? "Daha az gör" : moreLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  measurement: { position: "absolute", top: 0, left: 0, right: 0, opacity: 0 },
});
