import { Stack } from "expo-router";

export default function AppointmentLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="detail" options={{ title: "Profil", headerShown: false, contentStyle: { backgroundColor: "#FFFFFF" } }} />
      <Stack.Screen name="book" options={{ title: "Randevu Al" , headerShown: false  }} />
      <Stack.Screen name="payment" options={{ title: "Ödeme Bilgileri" , headerShown: false  }} />
      <Stack.Screen name="success" options={{ title: "Başarılı" , headerShown: false  }} />
      <Stack.Screen name="list" options={{ title: "Randevularım" , headerShown: false  }} />
      <Stack.Screen name="appointment-detail" options={{ title: "Randevu Detay" , headerShown: false  }} />
      <Stack.Screen name="appointmentroom" options={{ title: "Görüşme" , headerShown: false  }} />
      <Stack.Screen name="rate" options={{ title: "Görüşmeyi Değerlendir" , headerShown: false  }} />
    </Stack>
  );
}
