/**
 * FloatingPillNav
 * ----------------
 * Floating "expanding-pill" bottom navigation bar for React Native / Expo.
 * (Yüzen, aktif sekmesi hap gibi genişleyip etiket gösteren alt navigasyon çubuğu.)
 *
 * Görsel özellikler:
 *  - Ekranın altında YÜZER (position: absolute, kenarlardan boşluklu, tam yuvarlak uçlar).
 *  - Arka plan YATAY GRADIENT'tir (sol dolu renk → orta koyu → sağ saydam).
 *  - Sistem navigasyon çubuğunu (Android 3 tuş / iOS home indicator) `safe-area` ile hesaba katar:
 *    3 tuşlu cihazda otomatik yukarı çıkar, jest navigasyonunda aşağıda kalır.
 *  - PASİF sekme: sadece ikon (soluk).
 *  - AKTİF sekme: ikon tam renk + yanında etiket, `maxWidth`/`opacity` ile YAVAŞÇA açılır/kapanır.
 *  - İçerik bar'ın arkasından görünür (bar saydam gradient, üstte float ediyor).
 *
 * Bağımlılıklar: expo-linear-gradient, react-native-safe-area-context
 */

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ─── Responsive ölçek (referans genişlik 375 = iPhone 13 mini) ───
const { width: SCREEN_W } = Dimensions.get('window');
const BASE_W = 375;
const rs = (size: number) => Math.round(size * Math.min(SCREEN_W / BASE_W, 1.05));

export type PillNavTab = {
  key: string;
  label: string;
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
  sideMargin: 46,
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
  const p = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(p, {
      toValue: active ? 1 : 0,
      duration,
      useNativeDriver: false,
    }).start();
  }, [active, duration, p]);

  return (
    <TouchableOpacity style={styles.item} onPress={onPress} activeOpacity={0.7}>
      {tab.renderIcon({ active, color: active ? activeColor : inactiveColor, size: iconSize })}

      <Animated.View
        style={{
          opacity: p,
          maxWidth: p.interpolate({ inputRange: [0, 1], outputRange: [0, rs(labelMaxWidth)] }),
          marginLeft: p.interpolate({ inputRange: [0, 1], outputRange: [0, rs(7)] }),
          overflow: 'hidden',
        }}
      >
        <Text style={[styles.label, { color: activeColor }]} numberOfLines={1}>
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

  return (
    <LinearGradient
      colors={gradientColors}
      locations={gradientLocations}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[
        styles.bar,
        {
          left: rs(sideMargin),
          right: rs(sideMargin),
          bottom: Math.max(insets.bottom, rs(10)) + rs(bottomGap),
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 999,
    paddingVertical: rs(8),
    paddingHorizontal: rs(9),
    overflow: 'hidden',
  },
  item: {
    minWidth: rs(40),
    height: rs(40),
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: rs(8),
  },
  label: {
    fontSize: rs(13),
    fontWeight: '700',
  },
});

export default FloatingPillNav;
