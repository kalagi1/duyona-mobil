import { SETTINGS_BACK_GESTURE } from "../src/lib/settingsNavigation";
import { Stack } from "expo-router";
export default function ProfileLayout() {
  return <Stack screenOptions={{
    headerShown: false,
    gestureEnabled: false,
    fullScreenGestureEnabled: false
  }}>
      <Stack.Screen name="menu" options={{
      headerShown: false
    }} />
      <Stack.Screen name="account" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="followers" options={{
      headerShown: false
    }} />
      <Stack.Screen name="following" options={{
      headerShown: false
    }} />
      <Stack.Screen name="close-friends" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="delete-account" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="saved-posts" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="archived-posts" options={{ ...SETTINGS_BACK_GESTURE, headerShown: false }} />
      <Stack.Screen name="cancellation-processes" options={{
      headerShown: false
    }} />

      <Stack.Screen name="favorite-managers" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="snake" options={{
      headerShown: false,
      gestureEnabled: false,
      fullScreenGestureEnabled: false
    }} />
      <Stack.Screen name="game-2048" options={{
      headerShown: false,
      gestureEnabled: false,
      fullScreenGestureEnabled: false
    }} />
      <Stack.Screen name="son-yaprak" options={{
      headerShown: false
    }} />
      <Stack.Screen name="memory-game" options={{
      headerShown: false
    }} />
      <Stack.Screen name="mood-history" options={{
      headerShown: false
    }} />
      <Stack.Screen name="mood-entry" options={{
      headerShown: false
    }} />
      <Stack.Screen name="privacy" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="privacy-policy" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="blocked-users" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="notification-settings" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="theme" options={{
      headerShown: false
    }} />
      <Stack.Screen name="help-center" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="terms" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="about" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="edit" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="certificate" options={{
      headerShown: false
    }} />
      <Stack.Screen name="education" options={{
      headerShown: false
    }} />
      <Stack.Screen name="clients" options={{
      headerShown: false
    }} />
      <Stack.Screen name="client-notes" options={{
      headerShown: false
    }} />
      <Stack.Screen name="client-tasks" options={{
      headerShown: false
    }} />
      <Stack.Screen name="working-days" options={{
      headerShown: false
    }} />
      <Stack.Screen name="working-hours" options={{
      headerShown: false
    }} />
      <Stack.Screen name="blocked-hours" options={{
      headerShown: false
    }} />
      <Stack.Screen name="pricing" options={{
      headerShown: false
    }} />
      <Stack.Screen name="session-history" options={{
      headerShown: false
    }} />
      <Stack.Screen name="donation-history" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
      <Stack.Screen name="earnings" options={{
      headerShown: false
    }} />
      <Stack.Screen name="daily-quote" options={{
      ...SETTINGS_BACK_GESTURE,
      headerShown: false
    }} />
    </Stack>;
}
