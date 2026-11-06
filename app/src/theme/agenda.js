import { Platform } from "react-native";
import { COLORS } from "./colors";

export const AGENDA = {
  paper: COLORS.background,
  ink: COLORS.text,
  secondary: COLORS.textSoft,
  rule: COLORS.border,
  accent: COLORS.primary,
  surface: COLORS.surface,
  accentSoft: COLORS.primarySoft,
  serif: Platform.select({ ios: "Georgia", android: "serif", default: "Georgia, serif" }),
};
