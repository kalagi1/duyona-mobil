import StoryIcon from '../ui/StoryIcon';
import { Pressable, Text, View } from 'react-native';
import { storyHaptic } from '../feedback/haptics';
import { FILTERS, type FilterSettings } from './model';

export default function FilterControls({ value, onChange, onClose }: {
  value: FilterSettings; onChange: (value: FilterSettings) => void; onClose: () => void;
  uri?: string; videoUri?: string;
}) {
  function change(direction: number) {
    const index = FILTERS.indexOf(value.preset);
    storyHaptic();
    onChange({ ...value, preset: FILTERS[(index + direction + FILTERS.length) % FILTERS.length] });
  }
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Önceki filtre" onPress={() => change(-1)} style={{ padding: 12 }}><StoryIcon name="chevron-back" size={22}/></Pressable>
    <View accessibilityRole="adjustable" accessibilityLabel="Filtre" accessibilityValue={{ text: value.preset }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => change(event.nativeEvent.actionName === 'increment' ? 1 : -1)} style={{ alignItems: 'center' }}>
      <Text style={{ color: 'white', fontWeight: '600' }}>{value.preset}</Text>

    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Sonraki filtre" onPress={() => change(1)} style={{ padding: 12 }}><StoryIcon name="chevron-forward" size={22}/></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Filtre seçimini bitir" onPress={onClose} style={{ padding: 12 }}><StoryIcon name="checkmark" size={22}/></Pressable>
  </View>;
}
