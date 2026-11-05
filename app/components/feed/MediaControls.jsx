import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';

export function MediaButton({ icon, label, onPress, count, active = false, disabled = false, style, buttonRef, onLongPress, light = false, iconSize = 24 }) {
  return <TouchableOpacity ref={buttonRef} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ selected: active, disabled }} disabled={disabled} onPress={onPress} onLongPress={onLongPress}
    style={[styles.button, light && styles.lightButton, style, disabled && { opacity: 0.4 }]}>
    <Ionicons name={icon} size={iconSize} color={active ? (light ? '#A34A38' : '#F0A38B') : light ? '#52433E' : '#FFFFFF'} />
    {count != null && <Text numberOfLines={1} style={[styles.count, light && { color: active ? '#A34A38' : '#52433E' }]}>{compactMediaCount(count)}</Text>}
  </TouchableOpacity>;
}
export function compactMediaCount(count) {
  const value = Math.max(0, Number(count) || 0);
  return value >= 1000000 ? `${(value / 1000000).toFixed(1)}M` : value >= 10000 ? `${(value / 1000).toFixed(1)}B` : String(value);
}
const styles = StyleSheet.create({
  button: { minWidth: 44, minHeight: 44, padding: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.45)' },
  lightButton: { backgroundColor: 'transparent', flexDirection: 'row', gap: 5 },
  count: { color: '#FFFFFF', fontSize: 11, fontVariant: ['tabular-nums'], marginTop: 3 },
});
