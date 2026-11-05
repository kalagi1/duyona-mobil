import { Alert } from "./feedback/store";
import * as ImagePicker from "expo-image-picker";

export function showProfilePhotoOptions({ title, crop = true, onSelect, onRemove }) {
  const pick = async camera => {
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { Alert.alert("İzin gerekli", "Fotoğraf çekmek için kamera erişimine izin ver."); return; }
      }
      const options = { mediaTypes: ["images"], allowsEditing: crop, ...(crop ? { aspect: [1, 1] } : {}), quality: 0.9 };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled && result.assets?.[0]?.uri) await onSelect(result.assets[0]);
    } catch (error) { Alert.alert("Hata", error?.message || "Fotoğraf seçilemedi."); }
  };
  const actions = [() => pick(true), () => pick(false), () => Promise.resolve(onRemove()).catch(() => Alert.alert("Hata", "Fotoğraf kaldırılamadı."))];
  Alert.alert(title, "", [
    { text: "Fotoğraf çek", onPress: actions[0] },
    { text: "Kütüphaneden seç", onPress: actions[1] },
    { text: "Kaldır", style: "destructive", onPress: actions[2] },
    { text: "Vazgeç", style: "cancel" },
  ], { cancelable: true });
}
