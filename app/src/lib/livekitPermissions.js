import { PermissionsAndroid, Platform } from "react-native";

// Android: RECORD_AUDIO / CAMERA runtime izinlerini iste.
// iOS: mikrofon iznini expo-audio üzerinden iste (LiveKit kendi promptunu
// tetiklese de, izin durumunu önceden bilmek istiyoruz ki reddedilirse
// kullanıcıya net bir ekran gösterebilelim).
export async function ensureLivekitPermissions({
  camera = false,
  microphone = true,
} = {}) {
  if (Platform.OS === "ios") {
    if (!microphone) return true;
    try {
      const audio = require("expo-audio");
      const current = await audio.getRecordingPermissionsAsync().catch(() => null);
      if (current?.granted) return true;
      if (current && current.canAskAgain === false) return false;
      const res = await audio.requestRecordingPermissionsAsync();
      return Boolean(res?.granted);
    } catch {
      // expo-audio bir sebeple yüklenemezse engelleme - LiveKit kendi
      // promptunu gösterir.
      return true;
    }
  }

  if (Platform.OS !== "android") return true;

  const permissions = [];
  if (microphone) permissions.push(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  if (camera) permissions.push(PermissionsAndroid.PERMISSIONS.CAMERA);

  if (!permissions.length) return true;

  try {
    const result = await PermissionsAndroid.requestMultiple(permissions);
    return permissions.every(
      (perm) => result?.[perm] === PermissionsAndroid.RESULTS.GRANTED
    );
  } catch {
    return false;
  }
}
