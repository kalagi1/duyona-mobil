import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { STORY_NEXT } from '../theme/tokens';

interface Props {
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  onPress?: () => void;
  disabled?: boolean;
}
export default function StoryIconButton({ label, icon, onPress, disabled = false }: Props) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, (disabled || pressed) && styles.dim]}>
    <Ionicons name={icon} size={25} color={STORY_NEXT.foreground} />
  </Pressable>;
}
const styles = StyleSheet.create({
  button: { width: STORY_NEXT.touch, height: STORY_NEXT.touch, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.35 },
});
