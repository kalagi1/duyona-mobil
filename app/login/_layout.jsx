import { Stack } from "expo-router";

export default function LoginLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false }}>
      <Stack.Screen name="index" options={{ headerShown: false , title : "Giriş Yap" }} />
    </Stack>
  );
}
