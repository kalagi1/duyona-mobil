import AsyncStorage from "@react-native-async-storage/async-storage";
import { NavigationContainer, NavigationIndependentTree } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";

import { View } from "react-native";
import LoginScreen from "../login";
import Tabs from "../_pages/Tabs";
import { registerForPushNotifications, sendPushTokenToBackend } from "../src/services/pushNotifications";

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  const [loading, setLoading] = useState(true);
  const [isAuth, setIsAuth] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const user = await AsyncStorage.getItem("user");
        setIsAuth(!!user);
      } catch (e) {
        setIsAuth(false);
      } finally {
        setLoading(false);
      }
    };

    checkAuth();


    const getUser = async () => {
      const userData = await AsyncStorage.getItem("user");
      if (userData) {
        setCurrentUser(JSON.parse(userData));
      }
    };
    getUser();
  }, []);

  useEffect(() => {
    const registerPush = async () => {
      if (!isAuth) return;
      const pushToken = await registerForPushNotifications();
      if (pushToken) {
        await sendPushTokenToBackend(pushToken);
      }
    };

    registerPush();
  }, [isAuth]);

  if (loading) return null; // Splash ekleyebilirsin

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer independent>
        <Stack.Navigator screenOptions={{headerShown : false, gestureEnabled: false, fullScreenGestureEnabled: false}}>
          {isAuth ? (
            // Kullanıcı giriş yapmış → Tabs ekranı
            <Stack.Screen name="Dashboard" component={Tabs} options={{headerShown : false}} />
          ) : (
            // Giriş yapmamış → Login ekranı
            <Stack.Screen name="login" component={LoginScreen} options={{headerShown : false}} />
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </View>
  );
}
