import { Platform, StyleSheet } from "react-native";
import { COLORS } from "./colors";

// Settings use the same paper, typography and spacing as the feed and agenda.
export const SETTINGS = Object.freeze({
  ...COLORS,
  maxWidth: 660,
  radius: 14,
  serif: Platform.OS === "ios" ? "Georgia" : "serif",
  page: { flex: 1, backgroundColor: COLORS.background },
  content: { width: "100%", maxWidth: 660, alignSelf: "center", paddingHorizontal: 20, paddingTop: 20 },
  headerShell: { backgroundColor: COLORS.background, paddingTop: 0, paddingBottom: 0 },
  headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: "600" },
  headerSubtitle: { color: COLORS.textSoft, fontSize: 12, marginTop: 2 },
  card: { backgroundColor: COLORS.background, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border, padding: 16, shadowOpacity: 0, elevation: 0 },
  heading: { color: COLORS.text, fontSize: 25, lineHeight: 33, fontWeight: "400", fontFamily: Platform.OS === "ios" ? "Georgia" : "serif", letterSpacing: -.5 },
  body: { color: COLORS.textSoft, fontSize: 13, lineHeight: 21 },
  label: { color: COLORS.text, fontSize: 14, lineHeight: 21, fontWeight: "600" },
  caption: { color: COLORS.textSoft, fontSize: 12, lineHeight: 18 },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  chip: { minHeight: 44, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border, backgroundColor: COLORS.background, alignItems: "center", justifyContent: "center" },
  chipActive: { borderColor: COLORS.text, backgroundColor: COLORS.text },
});
