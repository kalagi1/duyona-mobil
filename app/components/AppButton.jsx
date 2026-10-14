import { cloneElement, isValidElement } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { COLORS } from "../src/theme/colors";

const SIZE_STYLES = {
  sm: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 12,
    fontSize: 13,
    iconSize: 14,
    gap: 6,
  },
  md: {
    minHeight: 42,
    paddingHorizontal: 15,
    borderRadius: 13,
    fontSize: 14,
    iconSize: 16,
    gap: 8,
  },
  lg: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 14,
    fontSize: 15,
    iconSize: 18,
    gap: 8,
  },
  icon: {
    minHeight: 40,
    minWidth: 40,
    width: 40,
    paddingHorizontal: 0,
    borderRadius: 12,
    fontSize: 14,
    iconSize: 18,
    gap: 0,
  },
};

const VARIANT_STYLES = {
  primary: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
    textColor: COLORS.white,
    spinnerColor: COLORS.white,
  },
  secondary: {
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.surfaceMuted,
    textColor: COLORS.text,
    spinnerColor: COLORS.text,
  },
  outline: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.borderStrong,
    textColor: COLORS.text,
    spinnerColor: COLORS.text,
  },
  ghost: {
    backgroundColor: "transparent",
    borderColor: "transparent",
    textColor: COLORS.textSoft,
    spinnerColor: COLORS.textSoft,
  },
  danger: {
    backgroundColor: COLORS.error,
    borderColor: COLORS.error,
    textColor: COLORS.white,
    spinnerColor: COLORS.white,
  },
  soft: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primarySoft,
    textColor: COLORS.primary,
    spinnerColor: COLORS.primary,
  },
};

const STATEFUL_VARIANTS = {
  primary: {
    pressedBackgroundColor: "#D9622A",
    activeBackgroundColor: "#D9622A",
    selectedBackgroundColor: "#D9622A",
    disabledBackgroundColor: "#F4D9CD",
    disabledBorderColor: "#F4D9CD",
    disabledTextColor: "#FFF7F3",
  },
  secondary: {
    pressedBackgroundColor: "#ECEFF3",
    activeBackgroundColor: "#ECEFF3",
    selectedBackgroundColor: "#ECEFF3",
    disabledBackgroundColor: "#F5F6F8",
    disabledBorderColor: "#F5F6F8",
    disabledTextColor: "#A3ABB7",
  },
  outline: {
    pressedBackgroundColor: "#F8FAFC",
    activeBackgroundColor: "#F8FAFC",
    selectedBackgroundColor: "#F8FAFC",
    disabledBackgroundColor: "#FFFFFF",
    disabledBorderColor: "#E8ECF2",
    disabledTextColor: "#A3ABB7",
  },
  ghost: {
    pressedBackgroundColor: "#F4F5F7",
    activeBackgroundColor: "#F4F5F7",
    selectedBackgroundColor: "#F4F5F7",
    disabledBackgroundColor: "transparent",
    disabledBorderColor: "transparent",
    disabledTextColor: "#A3ABB7",
  },
  danger: {
    pressedBackgroundColor: "#C94F2C",
    activeBackgroundColor: "#C94F2C",
    selectedBackgroundColor: "#C94F2C",
    disabledBackgroundColor: "#F7D7CF",
    disabledBorderColor: "#F7D7CF",
    disabledTextColor: "#FFF7F4",
  },
  soft: {
    pressedBackgroundColor: COLORS.primarySoftStrong,
    activeBackgroundColor: COLORS.primarySoftStrong,
    selectedBackgroundColor: COLORS.primarySoftStrong,
    disabledBackgroundColor: "#F7F1EE",
    disabledBorderColor: "#F7F1EE",
    disabledTextColor: "#C49784",
  },
};

const injectIconProps = (node, color, size, hidden) => {
  if (!isValidElement(node)) return node;
  return cloneElement(node, {
    color: node.props.color || color,
    size: node.props.size || size,
    style: [node.props.style, hidden && styles.hiddenContent],
  });
};

export default function AppButton({
  title,
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  disabled = false,
  active = false,
  selected = false,
  iconLeft,
  iconRight,
  style,
  textStyle,
  contentStyle,
  onPress,
  children,
  ...rest
}) {
  const sizeStyle = SIZE_STYLES[size] || SIZE_STYLES.md;
  const variantStyle = VARIANT_STYLES[variant] || VARIANT_STYLES.primary;
  const stateStyle = STATEFUL_VARIANTS[variant] || STATEFUL_VARIANTS.primary;
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => {
        const backgroundColor = isDisabled
          ? stateStyle.disabledBackgroundColor
          : selected
            ? stateStyle.selectedBackgroundColor
            : active
              ? stateStyle.activeBackgroundColor
              : pressed
                ? stateStyle.pressedBackgroundColor
                : variantStyle.backgroundColor;
        const borderColor = isDisabled
          ? stateStyle.disabledBorderColor
          : variantStyle.borderColor;

        return [
          styles.base,
          {
            minHeight: sizeStyle.minHeight,
            paddingHorizontal: sizeStyle.paddingHorizontal,
            borderRadius: sizeStyle.borderRadius,
            backgroundColor,
            borderColor,
            width: fullWidth ? "100%" : undefined,
            minWidth: sizeStyle.minWidth,
          },
          size === "icon" && styles.iconOnly,
          pressed && !isDisabled && styles.pressed,
          style,
        ];
      }}
      {...rest}
    >
      <View style={[styles.content, { gap: sizeStyle.gap }, contentStyle]}>
        {injectIconProps(iconLeft, isDisabled ? stateStyle.disabledTextColor : variantStyle.textColor, sizeStyle.iconSize, loading)}
        {children || title ? (
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              {
                fontSize: sizeStyle.fontSize,
                color: isDisabled ? stateStyle.disabledTextColor : variantStyle.textColor,
              },
              loading && styles.hiddenContent,
              textStyle,
            ]}
          >
            {children || title}
          </Text>
        ) : null}
        {injectIconProps(iconRight, isDisabled ? stateStyle.disabledTextColor : variantStyle.textColor, sizeStyle.iconSize, loading)}
      </View>

      {loading ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color={variantStyle.spinnerColor} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  iconOnly: {
    paddingHorizontal: 0,
  },
  pressed: {
    transform: [{ scale: 0.985 }],
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontWeight: "600",
    letterSpacing: 0.1,
  },
  hiddenContent: {
    opacity: 0,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});
