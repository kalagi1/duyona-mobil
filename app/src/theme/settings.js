import { Platform, StyleSheet } from "react-native";
import { COLORS } from "./colors";

// Settings use the same paper, typography and spacing as the feed and agenda.
export const SETTINGS = Object.freeze({
  ...COLORS,
  maxWidth: 660,
  radius: 10,
  serif: Platform.OS === "ios" ? "Georgia" : "serif",
  page: { flex: 1, backgroundColor: COLORS.background },
  content: { width: "100%", maxWidth: 660, alignSelf: "center", paddingHorizontal: 16, paddingTop: 12 },
  headerShell: { backgroundColor: COLORS.background, paddingTop: 0, paddingBottom: 0 },
  headerTitle: { color: COLORS.text, fontSize: 16, fontWeight: "600" },
  headerSubtitle: { color: COLORS.textSoft, fontSize: 12, marginTop: 2 },
  card: { backgroundColor: COLORS.background, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border, padding: 12, shadowOpacity: 0, elevation: 0 },
  heading: { color: COLORS.text, fontSize: 18, lineHeight: 25, fontWeight: "600", letterSpacing: -.3 },
  body: { color: COLORS.textSoft, fontSize: 12, lineHeight: 19 },
  label: { color: COLORS.text, fontSize: 13, lineHeight: 19, fontWeight: "600" },
  caption: { color: COLORS.textSoft, fontSize: 11, lineHeight: 17 },
  icon: { width: 28, height: 28, borderRadius: 8, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  chip: { minHeight: 44, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border, backgroundColor: COLORS.background, alignItems: "center", justifyContent: "center" },
  searchField: { minHeight: 44, borderRadius: 10, borderWidth: 0, backgroundColor: COLORS.surface, paddingLeft: 12 },
  chipActive: { borderColor: COLORS.text, backgroundColor: COLORS.text },
});
