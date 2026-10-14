import { Stack } from "expo-router";

export default function CreateRoom() {
  return (
    <>
      <Stack.Screen
        options={{
          title: "Oda Oluştur",
          gestureEnabled: false,
          fullScreenGestureEnabled: false,
          headerBackTitleVisible: false, // 👈 create YOK
        }}
      />
    </>
  );
}
