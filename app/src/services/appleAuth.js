import apiClient from "../lib/apiClient";
import { ensureAccountStorageAvailable } from "./accountSessions";
import { persistAuthSession } from "./authService";

// Apple penceresini acar; kullanici vazgecerse null doner. Yalnizca iOS.
export async function getAppleCredential() {
  // Native modul Android'de ve eski build'lerde yok; bu yuzden burada yuklenir.
  const Apple = require("expo-apple-authentication");
  try {
    const credential = await Apple.signInAsync({
      requestedScopes: [
        Apple.AppleAuthenticationScope.FULL_NAME,
        Apple.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) throw new Error("Apple oturum bilgisi alınamadı.");
    return credential;
  } catch (error) {
    if (error?.code === "ERR_REQUEST_CANCELED") return null;
    throw error;
  }
}

// Giris tamamlanirsa true, kullanici vazgecerse false doner.
export async function loginWithApple({ signal, addingAccount = false } = {}) {
  if (addingAccount) ensureAccountStorageAvailable();
  const credential = await getAppleCredential();
  if (!credential) return false;
  const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(" ");
  const { data } = await apiClient.post("/login/apple", { id_token: credential.identityToken, name: name || null });
  await persistAuthSession(data, signal);
  return true;
}
