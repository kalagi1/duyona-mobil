import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import type { ColorBackground } from './presets';

export default function ColorBackdrop({ colors }: ColorBackground) {
  return colors.length === 1
    ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors[0] }]} />
    : <LinearGradient pointerEvents="none" colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />;
}
