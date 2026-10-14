import { useEffect, useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { getAvatarInitials } from "../src/lib/avatar";

const PRIMARY = "#A34A38";

export default function AvatarWithFallback({
  uri,
  label,
  style,
  imageStyle,
  fallbackStyle,
  textStyle,
  fallback = "?",
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  const flatStyle = useMemo(
    () => StyleSheet.flatten([style, imageStyle]) || {},
    [style, imageStyle]
  );
  const avatarSize = Math.min(Number(flatStyle?.width) || 40, Number(flatStyle?.height) || 40);
  const computedFontSize = Math.max(12, Math.round(avatarSize * 0.4));

  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        style={[style, imageStyle]}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <View style={[style, styles.fallbackBase, fallbackStyle]}>
      <Text style={[styles.fallbackText, { fontSize: computedFontSize }, textStyle]}>
        {getAvatarInitials(label, fallback)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallbackBase: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  fallbackText: {
    color: PRIMARY,
    fontWeight: "800",
  },
});
