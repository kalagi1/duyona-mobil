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
      headerShown: false
    }} />
      <Stack.Screen name="followers" options={{
      headerShown: false
    }} />
      <Stack.Screen name="following" options={{
      headerShown: false
    }} />
      <Stack.Screen name="close-friends" options={{
      headerShown: false
    }} />
      <Stack.Screen name="delete-account" options={{
      headerShown: false
    }} />
      <Stack.Screen name="saved-posts" options={{
      headerShown: false
    }} />
      <Stack.Screen name="cancellation-processes" options={{
      headerShown: false
    }} />

      <Stack.Screen name="favorite-managers" options={{
      headerShown: false
    }} />
      <Stack.Screen name="snake" options={{
      headerShown: false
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
      headerShown: false
    }} />
      <Stack.Screen name="privacy-policy" options={{
      headerShown: false
    }} />
      <Stack.Screen name="blocked-users" options={{
      headerShown: false
    }} />
      <Stack.Screen name="notification-settings" options={{
      headerShown: false
    }} />
      <Stack.Screen name="theme" options={{
      headerShown: false
    }} />
      <Stack.Screen name="help-center" options={{
      headerShown: false
    }} />
      <Stack.Screen name="terms" options={{
      headerShown: false
    }} />
      <Stack.Screen name="about" options={{
      headerShown: false
    }} />
      <Stack.Screen name="edit" options={{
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
      <Stack.Screen name="earnings" options={{
      headerShown: false
    }} />
      <Stack.Screen name="daily-quote" options={{
      headerShown: false
    }} />
    </Stack>;
}
