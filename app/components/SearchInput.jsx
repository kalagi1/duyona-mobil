import { MaterialIcons } from "@expo/vector-icons";
import { StyleSheet, TextInput, TouchableOpacity, View } from "react-native";

export default function SearchInput({
  value,
  onChangeText,
  placeholder = "Ara...",
  inputRef,
  autoFocus = false,
  returnKeyType = "default",
  onSubmitEditing,
  containerStyle,
  fieldStyle,
  inputStyle,
  iconColor = "#94A3B8",
  clearIconColor = "#94A3B8",
  placeholderTextColor = "#94A3B8",
}) {
  const hasValue = String(value || "").length > 0;

  return (
    <View style={[styles.wrap, containerStyle]}>
      <View style={[styles.field, fieldStyle]}>
        <MaterialIcons name="search" size={20} color={iconColor} />
        <TextInput
          ref={inputRef}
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
        {hasValue ? (
          <TouchableOpacity onPress={() => onChangeText("")} style={styles.clearBtn} hitSlop={8}>
            <MaterialIcons name="close" size={18} color={clearIconColor} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
  },
  field: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  input: {
    flex: 1,
    color: "#0F172A",
    fontSize: 14,
    paddingVertical: 0,
    includeFontPadding: false,
  },
  clearBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
