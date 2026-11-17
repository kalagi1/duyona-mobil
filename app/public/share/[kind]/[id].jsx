import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { normalizeShareParams, shareDestination, sharedContentLoginParams } from "../../../src/lib/shareLinks";

export default function SharedContentScreen() {
  const { kind, id, media, media_index } = useLocalSearchParams();
  const params = normalizeShareParams(kind, id, media, media_index);
  const [signedIn, setSignedIn] = useState(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.multiGet(["access_token", "token"])
      .then(entries => { if (active) setSignedIn(entries.some(([, value]) => Boolean(value))); })
      .catch(() => { if (active) setSignedIn(false); });
    return () => { active = false; };
  }, []);

  if (!params) return <Redirect href="/" />;
  if (signedIn === false) return <Redirect href={{ pathname: "/login", params: sharedContentLoginParams(params) }} />;
  if (signedIn === true) return <Redirect href={shareDestination(params)} />;

  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#FFFFFF" }}>
      <ActivityIndicator color="#A34A38" accessibilityLabel="Paylaşım açılıyor" />
    </View>
  );
}
