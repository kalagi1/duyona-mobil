import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { initConnection, fetchProducts, getAvailablePurchases, getTransactionJwsIOS, syncIOS } from "expo-iap";
import apiClient from "../lib/apiClient";
import { refreshPremiumProfile } from "./premiumProfileService";

const extra = Constants.expoConfig?.extra || {};
const PRODUCTS = {
  monthly: process.env.EXPO_PUBLIC_APPLE_PREMIUM_MONTHLY_PRODUCT_ID || extra.applePremiumMonthlyProductId || "com.duyona.premium.monthly",
  yearly: process.env.EXPO_PUBLIC_APPLE_PREMIUM_YEARLY_PRODUCT_ID || extra.applePremiumYearlyProductId || "com.duyona.premium.yearly",
};
export const getApplePremiumProductIds = () => Object.values(PRODUCTS);
export const findApplePremiumProduct = (products, plan) => (Array.isArray(products) ? products : []).find(p => p.id === PRODUCTS[plan] || p.productId === PRODUCTS[plan]) || null;
export const isApplePurchaseCancelled = error => error?.code === "user-cancelled" || error?.code === "E_USER_CANCELLED" || Boolean(error?.userCancelled);
async function account(expectedUserId) {
  const user = JSON.parse(await AsyncStorage.getItem("user") || "null");
  if (!user?.id || (expectedUserId && String(user.id) !== String(expectedUserId))) throw new Error("Abonelik hesabı değişti. Tekrar giriş yap.");
  return user.id;
}
export async function loadApplePremiumCatalog() {
  if (Platform.OS !== "ios") return [];
  await initConnection();
  return fetchProducts({ skus: getApplePremiumProductIds(), type: "subs" });
}
export async function startApplePremiumPurchase(plan, expectedUserId) {
  const userId = await account(expectedUserId);
  const { data } = await apiClient.post("/premium/apple/start", { plan });
  await account(userId);
  if (data?.product_id !== PRODUCTS[plan] || !data?.app_account_token) throw new Error("Apple abonelik planı doğrulanamadı.");
  return data;
}
export async function confirmApplePremiumPurchase(purchase, expectedUserId) {
  const userId = await account(expectedUserId);
  if (!getApplePremiumProductIds().includes(purchase?.productId)) throw new Error("Bu ürün Premium aboneliği değil.");
  // Native StoreKit returns Apple's signed transaction, never a locally fabricated receipt.
  const signed = typeof purchase.purchaseToken === "string" && purchase.purchaseToken.split(".").length === 3
    ? purchase.purchaseToken : await getTransactionJwsIOS(purchase.productId);
  if (!signed) throw new Error("Apple satın alma belgesi alınamadı. Geri yüklemeyi tekrar dene.");
  await account(userId);
  const { data } = await apiClient.post("/premium/apple/confirm", { signed_transaction: signed });
  await account(userId);
  if (typeof data?.is_premium !== "boolean") throw new Error("Apple doğrulama yanıtı alınamadı.");
  const profile = await refreshPremiumProfile(data, userId);
  if (data.status !== "paid" || !data.is_premium) {
    const error = new Error("Apple hesabında bu uygulama için aktif Premium aboneliği doğrulanamadı.");
    error.code = "APPLE_SUBSCRIPTION_INACTIVE";
    throw error;
  }
  return profile;
}
export async function restoreApplePremiumPurchases(expectedUserId) {
  const userId = await account(expectedUserId);
  await initConnection(); await syncIOS();
  const purchases = await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
  const known = (Array.isArray(purchases) ? purchases : []).filter(p => getApplePremiumProductIds().includes(p.productId));
  if (!known.length) throw new Error("Bu Apple hesabında geri yüklenecek Premium aboneliği bulunamadı. Apple hesabını kontrol et.");
  let lastError;
  for (const purchase of known.sort((a,b) => (b.transactionDate || 0) - (a.transactionDate || 0))) {
    try { return { profile: await confirmApplePremiumPurchase(purchase, userId), purchase }; }
    catch (error) {
      await account(userId);
      if (error.code !== "APPLE_SUBSCRIPTION_INACTIVE" && (error?.response?.status >= 500 || !error?.response)) throw error;
      lastError = error;
    }
  }
  throw lastError || new Error("Apple aboneliği doğrulanamadı.");
}
export async function syncApplePremiumProfile(expectedUserId) {
  if (Platform.OS !== "ios") return null;
  const userId = await account(expectedUserId);
  const { data } = await apiClient.post("/premium/apple/sync");
  await account(userId);
  if (typeof data?.is_premium !== "boolean") throw new Error("Abonelik doğrulanamadı.");
  await refreshPremiumProfile(data, userId);
  return data;
}
