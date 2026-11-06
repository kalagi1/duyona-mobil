import { SETTINGS_BACK_GESTURE } from "../src/lib/settingsNavigation";
import { Stack } from "expo-router";

export default function RoomsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="[id]" options={{ title: "Oda Detayı" , headerShown: false  }} />
      <Stack.Screen name="[id]/live" options={{ title: "Oda Detayı", headerShown: false  }} />
      <Stack.Screen name="create" options={{ title: "Oda Oluştur", headerShown: false  }} />
      <Stack.Screen name="planned" options={{ title: "Planlı Odalarım", headerShown: false }} />
      <Stack.Screen name="my-reservations" options={{ ...SETTINGS_BACK_GESTURE, title: "Rezervasyonlarım", headerShown: false }} />
    </Stack>
  );
}
