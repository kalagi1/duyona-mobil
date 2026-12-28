import { Linking } from "react-native";
import apiClient from "./apiClient";

const SITE = "https://duyona.com";

// Uzmanin duyona.com'daki sayfasi (ucret, uygun saatler, giris). Site kullanici adini kabul eder.
// Uzman sitede yayinda degilse o sayfa "bulunamadi" der; bu durumda psikolog listesi acilir.
export async function resolveExpertWebPage(username) {
  const name = String(username || "").trim();
  if (!name) return `${SITE}/psikologlar`;
  const path = encodeURIComponent(name);
  try {
    await apiClient.get(`/public/experts/${path}`, { timeout: 3000 });
  } catch (error) {
    if (error?.response?.status === 404) return `${SITE}/psikologlar`;
  }
  return `${SITE}/psikolog/${path}`;
}

export const openWebPage = (url) => Linking.openURL(url).catch(() => {});
