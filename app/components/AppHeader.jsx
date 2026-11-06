import { HEADER_BUTTON_SHAPE, HEADER_BUTTON_SIZE } from "../src/theme/header";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const APP_HEADER_HEIGHT = 52;
export const APP_HEADER_HORIZONTAL_PADDING = 12;
export const APP_HEADER_SIDE_WIDTH = 48;
export const APP_HEADER_ICON_BUTTON_SIZE = HEADER_BUTTON_SIZE;
const DEFAULT_BACKGROUND = "#FFFFFF";
const DEFAULT_BORDER = "#E8EDF3";
const DEFAULT_ICON = "#2B3140";
const DEFAULT_HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 };

export function AppHeaderIconButton({
  icon,
  accessibilityLabel,
  onPress,
  color = DEFAULT_ICON,
  size = 20,
  style,
  disabled = false,
  children,
  hitSlop = DEFAULT_HIT_SLOP,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || (icon === "close" ? "Kapat" : icon === "chevron-back" ? "Geri" : undefined)}
      onPress={onPress}
      disabled={disabled || !onPress}
      hitSlop={hitSlop}
      style={({ pressed }) => [
        styles.iconButton,
        pressed && !disabled ? styles.iconButtonPressed : null,
        disabled ? styles.iconButtonDisabled : null,
        style,
        HEADER_BUTTON_SHAPE,
      ]}
    >
      {children ?? (icon ? <Ionicons name={icon} size={size} color={color} /> : null)}
    </Pressable>
  );
}

export function AppBackButton({ onPress, disabled = false, accessibilityLabel = "Geri", hitSlop }) {
  return <AppHeaderIconButton icon="chevron-back" onPress={onPress} disabled={disabled} accessibilityLabel={accessibilityLabel} hitSlop={hitSlop} color={DEFAULT_ICON} size={20} />;
}

/**
 * @param {{
 * title?: import('react').ReactNode, subtitle?: import('react').ReactNode,
 * variant?: string, backDisabled?: boolean, showBack?: boolean,
 * onBackPress?: () => void, leftIcon?: string, rightIcon?: string, onRightPress?: () => void,
 * rightContent?: import('react').ReactNode, leftContent?: import('react').ReactNode,
 * centerContent?: import('react').ReactNode, transparent?: boolean, bordered?: boolean,
 * elevated?: boolean, centerTitle?: boolean, backgroundColor?: string,
 * style?: import('react-native').StyleProp<import('react-native').ViewStyle>,
 * contentStyle?: import('react-native').StyleProp<import('react-native').ViewStyle>,
 * titleStyle?: import('react-native').StyleProp<import('react-native').TextStyle>,
 * subtitleStyle?: import('react-native').StyleProp<import('react-native').TextStyle>,
 * leftSlotStyle?: import('react-native').StyleProp<import('react-native').ViewStyle>,
 * rightSlotStyle?: import('react-native').StyleProp<import('react-native').ViewStyle>,
 * iconButtonStyle?: import('react-native').StyleProp<import('react-native').ViewStyle>,
 * safeTop?: boolean, leftSlotWidth?: number, rightSlotWidth?: number,
 * rightIconColor?: string, leftIconColor?: string, rightContentPill?: boolean
 * }} props
 */
export default function AppHeader({
  title,
  subtitle,
  variant = "standard",
  backDisabled = false,
  showBack = false,
  onBackPress,
  leftIcon,
  rightIcon,
  onRightPress,
  rightContent,
  leftContent,
  transparent = false,
  bordered = variant === "profile",
  elevated = false,
  centerTitle = true,
  backgroundColor = DEFAULT_BACKGROUND,
  centerContent,
  style,
  contentStyle,
  titleStyle,
  subtitleStyle,
  leftSlotStyle,
  rightSlotStyle,
  iconButtonStyle,
  safeTop = false,
  leftSlotWidth = APP_HEADER_SIDE_WIDTH,
  rightSlotWidth = APP_HEADER_SIDE_WIDTH,
  rightIconColor = DEFAULT_ICON,
  leftIconColor = DEFAULT_ICON,
  rightContentPill = true,
}) {
  const insets = useSafeAreaInsets();
  const standard = variant === "standard";
  const topPadding = safeTop ? insets.top : 0;
  const hasTextTitle = typeof title === "string" || typeof title === "number";
  const hasTextSubtitle = typeof subtitle === "string" || typeof subtitle === "number";
  const hasLeadingControl = Boolean(showBack || leftIcon);
  const shouldInlineLeadingTitle =
    !leftContent &&
    !centerContent &&
    (hasLeadingControl || standard) &&
    (hasTextTitle || hasTextSubtitle);

  const resolvedBackButton = hasLeadingControl ? (
    showBack && !leftIcon ? <AppBackButton onPress={onBackPress} disabled={backDisabled} /> : (
      <AppHeaderIconButton icon={leftIcon || "chevron-back"} onPress={onBackPress} color={leftIconColor} style={iconButtonStyle} disabled={backDisabled} />
    )
  ) : null;

  const resolvedLeft = leftContent ?? (
    (hasLeadingControl || shouldInlineLeadingTitle) ? (
      shouldInlineLeadingTitle ? (
        <View style={styles.leadingTitleRow}>
          {resolvedBackButton}
          <View style={styles.leadingTextWrap}>
            {title ? (
              hasTextTitle ? (
                <Text style={[styles.title, titleStyle, standard && styles.title]} numberOfLines={1} ellipsizeMode="tail">
                  {title}
                </Text>
              ) : (
                title
              )
            ) : null}
            {subtitle ? (
              hasTextSubtitle ? (
                <Text
                  style={[styles.subtitle, subtitleStyle]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {subtitle}
                </Text>
              ) : (
                subtitle
              )
            ) : null}
          </View>
        </View>
      ) : (
        resolvedBackButton
      )
    ) : null
  );

  const resolvedRightInner = rightContent ?? (
    rightIcon ? (
      <AppHeaderIconButton
        icon={rightIcon}
        onPress={onRightPress}
        color={rightIconColor}
        chromeless={rightContentPill}
        style={iconButtonStyle}
      />
    ) : null
  );

  const resolvedRight =
    resolvedRightInner && rightContentPill ? (
      <View style={styles.actionPill}>{resolvedRightInner}</View>
    ) : (
      resolvedRightInner
    );

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingTop: topPadding,
          backgroundColor: transparent ? "transparent" : backgroundColor,
        },
        bordered && !transparent ? styles.bordered : null,
        elevated && !transparent ? styles.elevated : null,
        style,
        standard && styles.standardWrapper,
        standard && { paddingTop: topPadding },
        transparent && styles.transparentWrapper,
      ]}
    >
      <View style={[styles.content, contentStyle, standard && styles.standardContent]}>
        <View
          style={[
            styles.sideSlot,
            shouldInlineLeadingTitle ? styles.sideSlotFlexible : { width: leftSlotWidth },
            leftSlotStyle,
            standard && styles.standardSlot,
          ]}
        >
          {resolvedLeft || <View style={styles.placeholder} />}
        </View>

        <View
          style={[
            styles.centerSlot,
            centerTitle && styles.centerSlotCentered,
            shouldInlineLeadingTitle && styles.centerSlotCollapsed,
            standard && styles.standardSlot,
          ]}
        >
          {shouldInlineLeadingTitle ? (
            <View />
          ) : centerContent ? (
            centerContent
          ) : hasTextTitle || hasTextSubtitle ? (
            <View style={styles.textWrap}>
              {title ? (
                hasTextTitle ? (
                  <Text
                    style={[styles.title, centerTitle && styles.titleCentered, titleStyle, standard && styles.title]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {title}
                  </Text>
                ) : (
                  title
                )
              ) : null}
              {subtitle ? (
                hasTextSubtitle ? (
                  <Text
                    style={[styles.subtitle, centerTitle && styles.titleCentered, subtitleStyle]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {subtitle}
                  </Text>
                ) : (
                  subtitle
                )
              ) : null}
            </View>
          ) : (
            <View style={styles.placeholder} />
          )}
        </View>

        <View style={[styles.sideSlot, styles.sideSlotRight, { width: rightSlotWidth }, rightSlotStyle, standard && styles.standardRightSlot]}>
          {resolvedRight ? (
            <View style={styles.rightContentWrap}>{resolvedRight}</View>
          ) : (
            <View style={styles.placeholder} />
          )}
        </View>
      </View>
    </View>
  );
}

AppHeader.IconButton = AppHeaderIconButton;

const styles = StyleSheet.create({
  transparentWrapper: {
    backgroundColor: "transparent",
    borderBottomWidth: 0,
    shadowOpacity: 0,
    elevation: 0,
  },
  standardWrapper: { backgroundColor: DEFAULT_BACKGROUND, borderBottomWidth: 0, paddingHorizontal: 0, paddingBottom: 0, shadowOpacity: 0, elevation: 0 },
  standardContent: { height: APP_HEADER_HEIGHT, minHeight: APP_HEADER_HEIGHT, paddingHorizontal: APP_HEADER_HORIZONTAL_PADDING, paddingVertical: 0 },
  standardSlot: { minHeight: APP_HEADER_HEIGHT },
  standardRightSlot: { minHeight: APP_HEADER_HEIGHT, width: "auto", minWidth: APP_HEADER_SIDE_WIDTH, flexShrink: 0 },
  wrapper: {
    backgroundColor: DEFAULT_BACKGROUND,
  },
  bordered: {
    borderBottomWidth: 1,
    borderBottomColor: DEFAULT_BORDER,
  },
  elevated: {
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 20,
    elevation: 4,
  },
  content: {
    minHeight: 60,
    paddingHorizontal: APP_HEADER_HORIZONTAL_PADDING,
    flexDirection: "row",
    alignItems: "center",
  },
  sideSlot: {
    minHeight: 60,
    justifyContent: "center",
    alignItems: "flex-start",
  },
  sideSlotFlexible: {
    flex: 1,
    minWidth: 0,
  },
  sideSlotRight: {
    alignItems: "flex-end",
  },
  centerSlot: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    justifyContent: "center",
  },
  centerSlotCentered: {
    alignItems: "center",
  },
  centerSlotCollapsed: {
    flex: 0,
    width: 0,
    minWidth: 0,
  },
  textWrap: {
    width: "100%",
    minWidth: 0,
  },
  leadingTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  leadingTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
    color: "#121826",
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: "500",
    color: "#6B7280",
  },
  titleCentered: {
    textAlign: "center",
  },
  iconButton: {
    width: APP_HEADER_ICON_BUTTON_SIZE,
    height: APP_HEADER_ICON_BUTTON_SIZE,
    borderRadius: APP_HEADER_ICON_BUTTON_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E7EC",
  },
  iconButtonPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.98 }],
  },
  iconButtonDisabled: {
    opacity: 0.45,
  },
  rightContentWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  actionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  placeholder: {
    width: APP_HEADER_ICON_BUTTON_SIZE,
    height: APP_HEADER_ICON_BUTTON_SIZE,
  },
});
