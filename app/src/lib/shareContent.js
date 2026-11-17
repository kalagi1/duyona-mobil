import { Platform, Share } from "react-native";
import { Alert } from "./feedback/store";
import { contentShareUrl } from "./shareLinks";

export async function shareContent(kind, id, { title, message, media } = {}) {
  const url = contentShareUrl(kind, id, media);
  try {
    if (!url) throw new Error("Invalid share destination");
    await Share.share(Platform.OS === "ios"
      ? { title, message, url }
      : { title, message: [message, url].filter(Boolean).join("\n") });
  } catch {
    Alert.alert("Paylaşım", "Paylaşım açılamadı. Lütfen tekrar deneyin.");
  }
}
