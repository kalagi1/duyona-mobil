import { Platform } from "react-native";
import apiClient from "../lib/apiClient";
import { ensureAccountStorageAvailable } from "./accountSessions";
import { persistAuthSession } from "./authService";

// Web istemci kimligi (google-services.json, client_type 3). Gizli degildir;
// sunucudaki GOOGLE_AUTH_CLIENT_IDS ile ayni olmali.
const WEB_CLIENT_ID = "834494844851-jn8fd675e65cmk4klflkdehuvglfap6t.apps.googleusercontent.com";

// Hesap seciciyi acar; kullanici vazgecerse null doner.
export async function getGoogleIdToken() {
  // Native modul eski gelistirme build'inde yok; ekran acilisinda cokmemesi icin burada yuklenir.
  const { GoogleSignin } = require("@react-native-google-signin/google-signin");
  GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  // Her seferinde hesap secici acilsin.
  await GoogleSignin.signOut().catch(() => {});

  const result = await GoogleSignin.signIn();
  if (result.type !== "success") return null;
  const idToken = result.data?.idToken;
  if (!idToken) throw new Error("Google oturum bilgisi alınamadı.");

  return idToken;
}

// Giris tamamlanirsa true, kullanici vazgecerse false doner.
export async function loginWithGoogle({ signal, addingAccount = false } = {}) {
  if (addingAccount) ensureAccountStorageAvailable();
  const idToken = await getGoogleIdToken();
  if (!idToken) return false;
  const { data } = await apiClient.post("/login/google", { id_token: idToken, platform: Platform.OS });
  await persistAuthSession(data, signal);
  return true;
}
