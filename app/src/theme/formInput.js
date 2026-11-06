import { StyleSheet } from "react-native";
import { SEARCH_FIELD_STYLE, SEARCH_COLORS } from "./search";

// Same surface as search, without search-specific icons or row layout.
export const FORM_FIELD_SURFACE = {
  borderRadius: SEARCH_FIELD_STYLE.borderRadius,
  borderWidth: SEARCH_FIELD_STYLE.borderWidth,
  borderColor: SEARCH_FIELD_STYLE.borderColor,
  backgroundColor: SEARCH_FIELD_STYLE.backgroundColor,
};

export function formFieldStyle(style, multiline = false, { compact = false } = {}) {
  const current = StyleSheet.flatten(style) || {};
  return [style, FORM_FIELD_SURFACE, {
    ...(compact ? { borderRadius: 10 } : {}),
    minHeight: Math.max(multiline ? 104 : compact ? 44 : SEARCH_FIELD_STYLE.minHeight, Number(current.minHeight) || 0),
    paddingHorizontal: 16,
    paddingVertical: compact ? 8 : 12,
    paddingLeft: 16,
    paddingRight: 16,
    paddingTop: compact ? 8 : 12,
    paddingBottom: compact ? 8 : 12,
    color: SEARCH_COLORS.text,
    textAlignVertical: multiline ? "top" : "center",
  }];
}

// Decorated fields keep a single border around the icon, text and accessory.
export function formContainerStyle(style, { compact = false } = {}) {
  const current = StyleSheet.flatten(style) || {};
  return [style, FORM_FIELD_SURFACE, {
    ...(compact ? { borderRadius: 10 } : {}),
    minHeight: Math.max(compact ? 44 : SEARCH_FIELD_STYLE.minHeight, Number(current.minHeight) || 0),
    paddingHorizontal: 16,
    paddingVertical: 0,
    paddingLeft: 16,
    paddingRight: 16,
    paddingTop: 0,
    paddingBottom: 0,
  }];
}

export function codeFieldStyle(style) {
  return [style, FORM_FIELD_SURFACE, { color: SEARCH_COLORS.text }];
}
