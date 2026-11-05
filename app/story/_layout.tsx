import { Stack } from 'expo-router';
export default function StoryLayout() {
  return <Stack screenOptions={{ headerShown: false, gestureEnabled: false, contentStyle: { backgroundColor: '#000' } }} />;
}
