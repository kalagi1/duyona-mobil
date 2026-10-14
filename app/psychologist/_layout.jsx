import { Stack } from "expo-router";

export default function PsychologistLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false }}>
      <Stack.Screen name="calendar" options={{ headerShown: false , title : "Takvim" , headerBackVisible: true }} />
    </Stack>
  );
}
