// Shared visual language for empty lists and sections.
export const EMPTY_SURFACE = {
  backgroundColor: "transparent",
  borderWidth: 0,
  borderTopWidth: 0,
  borderBottomWidth: 0,
  borderLeftWidth: 0,
  borderRightWidth: 0,
  borderRadius: 0,
  shadowOpacity: 0,
  elevation: 0,
};
export const EMPTY_LAYOUT = {
  ...EMPTY_SURFACE,
  alignItems: "center",
  justifyContent: "center",
};
export const EMPTY_TITLE = {
  fontSize: 16,
  lineHeight: 22,
  fontWeight: "600",
  letterSpacing: -0.2,
  color: "#343A46",
  textAlign: "center",
};
export const EMPTY_DESCRIPTION = {
  fontSize: 13,
  lineHeight: 20,
  fontWeight: "400",
  color: "#8A909C",
  textAlign: "center",
};
