import type { ReactNode } from 'react';
import type { Insets, StyleProp, TextStyle, ViewStyle } from 'react-native';

export const APP_HEADER_HEIGHT: number;
export const APP_HEADER_HORIZONTAL_PADDING: number;
export const APP_HEADER_SIDE_WIDTH: number;
export const APP_HEADER_ICON_BUTTON_SIZE: number;
type IconButtonProps = {
  icon?: string; accessibilityLabel?: string; onPress?: () => void; color?: string;
  size?: number; style?: StyleProp<ViewStyle>; disabled?: boolean; children?: ReactNode; hitSlop?: Insets | number;
};
export function AppHeaderIconButton(props: IconButtonProps): ReactNode;
export function AppBackButton(props: Pick<IconButtonProps, 'onPress' | 'disabled' | 'accessibilityLabel' | 'hitSlop'>): ReactNode;
export type AppHeaderProps = {
  title?: ReactNode; subtitle?: ReactNode; variant?: string; backDisabled?: boolean; showBack?: boolean;
  onBackPress?: () => void; leftIcon?: string; rightIcon?: string; onRightPress?: () => void;
  rightContent?: ReactNode; leftContent?: ReactNode; centerContent?: ReactNode;
  transparent?: boolean; bordered?: boolean; elevated?: boolean; centerTitle?: boolean; backgroundColor?: string;
  style?: StyleProp<ViewStyle>; contentStyle?: StyleProp<ViewStyle>; titleStyle?: StyleProp<TextStyle>;
  subtitleStyle?: StyleProp<TextStyle>; leftSlotStyle?: StyleProp<ViewStyle>; rightSlotStyle?: StyleProp<ViewStyle>;
  iconButtonStyle?: StyleProp<ViewStyle>; safeTop?: boolean; leftSlotWidth?: number; rightSlotWidth?: number;
  rightIconColor?: string; leftIconColor?: string; rightContentPill?: boolean;
};
export default function AppHeader(props: AppHeaderProps): ReactNode;
