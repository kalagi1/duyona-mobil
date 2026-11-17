/**
 * FloatingPillNav
 * ----------------
 * Floating "expanding-pill" bottom navigation bar for React Native / Expo.
 * (Yüzen, aktif sekmesi hap gibi genişleyip etiket gösteren alt navigasyon çubuğu.)
 *
 * Görsel özellikler:
 *  - Ekranın altında YÜZER (position: absolute, kenarlardan boşluklu, tam yuvarlak uçlar).
 *  - Arka plan soldan sağa kiremit tonlarından saydama geçen gradienttir.
 *  - Android sistem navigasyonu için `safe-area` payı bırakır.
 *    iOS'ta içerik üzerinde yükselir; altta ayrı bir güvenli alan şeridi oluşturmaz.
 *  - PASİF sekme: sadece ikon (soluk).
 *  - AKTİF sekme: ikon tam renk + yanında etiket, `maxWidth`/`opacity` ile YAVAŞÇA açılır/kapanır.
 *  - Menü içerik üzerinde yüzer.
 *
 * Bağımlılıklar: expo-linear-gradient, react-native-safe-area-context
 */

import React, { useEffect, useState } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { floatingNavigationLayout } from '../src/lib/floatingNavigationLayout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ─── Responsive ölçek (referans genişlik 375 = iPhone 13 mini) ───
const BASE_W = 375;
const scaleSize = (size: number, width: number) => Math.round(size * Math.min(width / BASE_W, 1.05));

export type PillNavTab = {
  key: string;
  label: string;
  onLongPress?: () => void;
  longPressLabel?: string;
  renderIcon: (state: { active: boolean; color: string; size: number }) => React.ReactNode;
};

export type FloatingPillNavProps = {
  tabs: PillNavTab[];
  activeKey: string;
  onTabPress: (key: string) => void;

  gradientColors?: readonly [string, string, ...string[]];
  gradientLocations?: readonly [number, number, ...number[]];
  activeColor?: string;
  inactiveColor?: string;
  iconSize?: number;

  sideMargin?: number;
  bottomGap?: number;
  labelAnimDuration?: number;
  labelMaxWidth?: number;
};

const DEFAULTS = {
  gradientColors: ['#B55340', '#8A3D2E', 'rgba(138,61,46,0)'] as const,
  gradientLocations: [0, 0.6, 1] as const,
  activeColor: '#ffffff',
  inactiveColor: 'rgba(255,255,255,0.55)',
  iconSize: 22,
  sideMargin: 12,
  labelMaxWidth: 120,
  bottomGap: 8,
  labelAnimDuration: 424,
};

function PillNavItem({
  tab,
  active,
  onPress,
  activeColor,
  inactiveColor,
  iconSize,
  duration,
  labelMaxWidth,
}: {
  tab: PillNavTab;
  active: boolean;
  onPress: () => void;
  activeColor: string;
  inactiveColor: string;
  iconSize: number;
  duration: number;
  labelMaxWidth: number;
}) {
  const { width } = useWindowDimensions();
  const rs = (size: number) => scaleSize(size, width);
  const [p] = useState(() => new Animated.Value(active ? 1 : 0));

  useEffect(() => {
    const animation = Animated.timing(p, {
      toValue: active ? 1 : 0,
      duration,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [active, duration, p]);

  return (
    <TouchableOpacity
      style={[styles.item, { minWidth: rs(40), height: Math.max(44, rs(40)), paddingHorizontal: rs(8) }]}
      onPress={onPress}
      onLongPress={tab.onLongPress}
      activeOpacity={0.7}
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: active }}
      accessibilityActions={tab.longPressLabel ? [{ name: 'longpress', label: tab.longPressLabel }] : undefined}
      onAccessibilityAction={tab.onLongPress ? event => {
        if (event.nativeEvent.actionName === 'longpress') tab.onLongPress?.();
      } : undefined}
    >
      {tab.renderIcon({ active, color: active ? activeColor : inactiveColor, size: iconSize })}

      <Animated.View
        style={{
          opacity: p,
          maxWidth: p.interpolate({ inputRange: [0, 1], outputRange: [0, rs(labelMaxWidth)] }),
          marginLeft: p.interpolate({ inputRange: [0, 1], outputRange: [0, labelMaxWidth > 0 ? rs(7) : 0] }),
          overflow: 'hidden',
        }}
      >
        <Text style={[styles.label, { color: activeColor, fontSize: rs(13) }]} numberOfLines={1}>
          {tab.label}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

export function FloatingPillNav({
  tabs,
  activeKey,
  onTabPress,
  gradientColors = DEFAULTS.gradientColors,
  gradientLocations = DEFAULTS.gradientLocations,
  activeColor = DEFAULTS.activeColor,
  inactiveColor = DEFAULTS.inactiveColor,
  iconSize = DEFAULTS.iconSize,
  sideMargin = DEFAULTS.sideMargin,
  bottomGap = DEFAULTS.bottomGap,
  labelAnimDuration = DEFAULTS.labelAnimDuration,
  labelMaxWidth = DEFAULTS.labelMaxWidth,
}: FloatingPillNavProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const rs = (size: number) => scaleSize(size, width);
  const { barBottom } = floatingNavigationLayout({ width, bottomInset: insets.bottom, platform: Platform.OS, bottomGap });

  return (
    <LinearGradient
      testID="main-bottom-navigation"
      colors={gradientColors}
      locations={gradientLocations}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[
        styles.bar,
        {
          left: insets.left + rs(sideMargin),
          right: insets.right + rs(sideMargin),
          bottom: barBottom,
          paddingVertical: rs(8),
          paddingHorizontal: rs(9),
        },
      ]}
    >
      {tabs.map((tab) => (
        <PillNavItem
          key={tab.key}
          tab={tab}
          active={tab.key === activeKey}
          onPress={() => onTabPress(tab.key)}
          activeColor={activeColor}
          inactiveColor={inactiveColor}
          iconSize={iconSize}
          duration={labelAnimDuration}
          labelMaxWidth={labelMaxWidth}
        />
      ))}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    zIndex: 100,
    elevation: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 999,
    overflow: 'hidden',
  },
  item: {
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontWeight: '700',
  },
});

export default FloatingPillNav;
