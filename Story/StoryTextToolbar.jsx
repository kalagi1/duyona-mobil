import React, { useMemo, useRef, useState } from "react";
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Text,
  PanResponder,
  Dimensions,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

const COLORS = [
  "#FFFFFF",
  "#000000",
  "#FF453A",
  "#FF9F0A",
  "#30D158",
  "#0A84FF",
  "#5E5CE6",
  "#BF5AF2",
];

const PRESETS = [
  { key: "classic", label: "Classic", style: { fontWeight: "600", fontStyle: "normal", letterSpacing: 0 } },
  { key: "typewriter", label: "Typewriter", style: { fontWeight: "500", fontStyle: "normal", letterSpacing: 0.6 } },
  { key: "strong", label: "Strong", style: { fontWeight: "600", fontStyle: "normal", letterSpacing: 0.2 } },
  { key: "meme", label: "Meme", style: { fontWeight: "600", fontStyle: "normal", letterSpacing: 0.4 } },
  { key: "elegant", label: "Elegant", style: { fontWeight: "400", fontStyle: "italic", letterSpacing: 0.3 } },
];

const MIN_FONT = 12;
const MAX_FONT = 90;

export default function StoryTextToolbar({
  visible,
  styleState,
  onChangeStyle,
  keyboardScreenY,
  onMention,
  onLocation,
}) {
  if (!visible) return null;

  const fontSize = styleState.fontSize ?? 28;
  const bg = styleState.backgroundMode ?? "none";
  const [barWidth, setBarWidth] = useState(0);
  const screenH = Dimensions.get("window").height;

  const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
  const sizeToPct = (size) =>
    barWidth > 0 ? (size - MIN_FONT) / (MAX_FONT - MIN_FONT) : 0;
  const pctToSize = (pct) =>
    Math.round(MIN_FONT + pct * (MAX_FONT - MIN_FONT));

  const setSizeFromX = (x) => {
    if (!barWidth) return;
    const pct = clamp(x / barWidth, 0, 1);
    onChangeStyle({ fontSize: pctToSize(pct) });
  };

  const barPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        setSizeFromX(e.nativeEvent.locationX);
      },
      onPanResponderMove: (e) => {
        setSizeFromX(e.nativeEvent.locationX);
      },
    })
  ).current;

  const bottom = keyboardScreenY ? Math.max(8, screenH - keyboardScreenY + 8) : 8;

  return (
    <View style={[styles.root, { bottom }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.presetRow}
      >
        {PRESETS.map((p) => (
          <TouchableOpacity
            key={p.key}
            style={styles.presetChip}
            onPress={() => onChangeStyle(p.style)}
          >
            <Text style={styles.presetText}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.toolbar}>
        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() =>
            onChangeStyle({
              backgroundMode:
                bg === "none" ? "soft" : bg === "soft" ? "solid" : "none",
            })
          }
        >
          <Text style={styles.toolText}>Aa</Text>
        </TouchableOpacity>

        <View style={styles.sizeBarWrap}>
          <View
            style={styles.sizeBar}
            onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
            {...barPan.panHandlers}
          >
            <View
              style={[
                styles.sizeFill,
                { width: `${Math.round(sizeToPct(fontSize) * 100)}%` },
              ]}
            />
            <View
              style={[
                styles.sizeKnob,
                { left: barWidth * sizeToPct(fontSize) - 7 },
              ]}
            />
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.colorRow}>
            {COLORS.map((c) => (
              <TouchableOpacity
                key={c}
                onPress={() => onChangeStyle({ color: c })}
                style={[
                  styles.colorDot,
                  { backgroundColor: c },
                  c === "#FFFFFF" && styles.whiteDot,
                ]}
              />
            ))}
          </View>
        </ScrollView>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => onChangeStyle({ textAlign: "left" })}
        >
          <Ionicons name="reorder-two-outline" size={18} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => onChangeStyle({ textAlign: "center" })}
        >
          <Ionicons name="reorder-three-outline" size={18} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => onChangeStyle({ textAlign: "right" })}
        >
          <Ionicons name="reorder-two" size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.quickRow}>
        <TouchableOpacity style={styles.quickBtn} onPress={onMention}>
          <Text style={styles.quickText}>@ Bahset</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickBtn} onPress={onLocation}>
          <Text style={styles.quickText}>Konum</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    gap: 8,
  },
  presetRow: {
    gap: 8,
    paddingHorizontal: 2,
  },
  presetChip: {
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  presetText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 12,
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 16,
    paddingHorizontal: 10,
    height: 44,
    gap: 8,
  },
  toolBtn: {
    minWidth: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  toolText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },
  colorRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  colorDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    marginHorizontal: 4,
  },
  whiteDot: {
    borderWidth: 1,
    borderColor: "#aaa",
  },
  quickRow: {
    flexDirection: "row",
    gap: 10,
  },
  quickBtn: {
    flex: 1,
    height: 36,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  quickText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 12,
  },
  sizeBarWrap: {
    flex: 1,
    height: 32,
    justifyContent: "center",
    marginHorizontal: 6,
  },
  sizeBar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
  },
  sizeFill: {
    height: "100%",
    backgroundColor: "#fff",
    opacity: 0.8,
  },
  sizeKnob: {
    position: "absolute",
    top: -4,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#fff",
  },
});
