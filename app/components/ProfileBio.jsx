import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const PREVIEW_LINES = 3;

function BioContent({ text }) {
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);
  return (
    <View style={styles.container}>
      <Text
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[styles.text, styles.measure]}
        onTextLayout={event => setTruncated(event.nativeEvent.lines.length > PREVIEW_LINES)}
      >{text}</Text>
      <Text style={styles.text} numberOfLines={expanded ? undefined : PREVIEW_LINES} ellipsizeMode="tail">{text}</Text>
      {truncated && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={expanded ? "Biyografiyi daralt" : "Biyografinin tümünü gör"}
          accessibilityState={{ expanded }}
          onPress={() => setExpanded(value => !value)}
          hitSlop={8}
          style={styles.toggle}
        >
          <Text style={styles.toggleText}>{expanded ? "Daha az gör" : "Tümünü gör"}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function ProfileBio({ text }) {
  if (!text) return null;
  return <BioContent key={text} text={text} />;
}

const styles = StyleSheet.create({
  container: { marginTop: 7 },
  text: { fontSize: 13, lineHeight: 19, color: "#5F6777" },
  measure: { position: "absolute", top: 0, left: 0, right: 0, opacity: 0 },
  toggle: { alignSelf: "flex-start", paddingVertical: 5 },
  toggleText: { fontSize: 12, fontWeight: "700", color: "#A34A38" },
});
