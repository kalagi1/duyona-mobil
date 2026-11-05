import { Ionicons } from "@expo/vector-icons";
import { useRef } from "react";
import { StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import { SEARCH_ACTION_STYLE, SEARCH_COLORS, SEARCH_FIELD_STYLE } from "../src/theme/search";

export default function SearchInput({
  value,
  onChangeText,
  placeholder = "Ara...",
  inputRef,
  accessibilityLabel = placeholder,
  autoFocus = false,
  returnKeyType = "search",
  onSubmitEditing,
  containerStyle,
  fieldStyle,
  inputStyle,
  actionStyle,
  iconColor = SEARCH_COLORS.accent,
  clearIconColor = SEARCH_COLORS.accent,
  placeholderTextColor = SEARCH_COLORS.placeholder,
}) {
  const localRef = useRef(null);
  const resolvedRef = inputRef || localRef;
  const hasValue = String(value || "").length > 0;

  return (
    <View style={[styles.wrap, containerStyle]}>
      <View style={[styles.field, fieldStyle]}>
        <Ionicons name="search-outline" size={21} color={iconColor} />
        <TextInput
          ref={resolvedRef}
          accessibilityLabel={accessibilityLabel}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={placeholderTextColor}
          style={[styles.input, inputStyle]}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus={autoFocus}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          textAlignVertical="center"
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={hasValue ? "Aramayı temizle" : "Arama alanına yaz"}
          onPress={() => {
            if (hasValue) onChangeText("");
            resolvedRef.current?.focus();
          }}
          style={[styles.action, actionStyle]}
          hitSlop={6}
        >
          <Ionicons name={hasValue ? "close" : "arrow-forward"} size={hasValue ? 18 : 16} color={clearIconColor} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%" },
  field: SEARCH_FIELD_STYLE,
  input: {
    flex: 1,
    minWidth: 0,
    color: SEARCH_COLORS.text,
    fontSize: 12,
    paddingVertical: 10,
    includeFontPadding: false,
  },
  action: SEARCH_ACTION_STYLE,
});
