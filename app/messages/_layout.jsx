import { Stack } from "expo-router";

export const unstable_settings = { initialRouteName: "index" };

export default function MessagesLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="new" options={{
        presentation: "formSheet",
        sheetAllowedDetents: [0.75, 1],
        sheetInitialDetentIndex: 0,
        sheetGrabberVisible: true,
        sheetCornerRadius: 26,
        sheetExpandsWhenScrolledToEdge: true,
        gestureEnabled: true,
        contentStyle: { backgroundColor: "#FFFFFF" },
      }} />
      <Stack.Screen name="archive" options={{ gestureEnabled: true, fullScreenGestureEnabled: true, gestureDirection: "horizontal" }} />
    </Stack>
  );
}
