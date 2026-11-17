import { NavigationContainer, NavigationIndependentTree } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { View } from "react-native";
import LoginScreen from "../login";
import Tabs from "../_pages/Tabs";
import {
  getAccountRevision, isCurrentAccountRevision, readActiveAccount, subscribeActiveAccount,
} from "../src/services/accountSessions";

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  const [account, setAccount] = useState(null);

  useEffect(() => {
    let mounted = true;
    const update = user => setAccount({ id: user?.id ? String(user.id) : null });
    const unsubscribe = subscribeActiveAccount(update);
    const revision = getAccountRevision();
    readActiveAccount()
      .then(session => {
        if (mounted && isCurrentAccountRevision(revision)) update(session?.user);
      })
      .catch(() => {
        if (mounted && isCurrentAccountRevision(revision)) update(null);
      });
    return () => { mounted = false; unsubscribe(); };
  }, []);

  if (!account) return null;
  return (
    <View style={{ flex: 1 }}>
      <NavigationIndependentTree>
        <NavigationContainer>
          <Stack.Navigator key={account.id || "guest"} screenOptions={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false }}>
            {account.id
              ? <Stack.Screen name="Dashboard" component={Tabs} />
              : <Stack.Screen name="login" component={LoginScreen} />}
          </Stack.Navigator>
        </NavigationContainer>
      </NavigationIndependentTree>
    </View>
  );
}
