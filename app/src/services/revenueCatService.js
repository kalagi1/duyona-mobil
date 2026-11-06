import AsyncStorage from "@react-native-async-storage/async-storage";
import apiClient from "../lib/apiClient";
import { refreshPremiumProfile } from "./premiumProfileService";
import Constants from "expo-constants";
import { Platform } from "react-native";
import Purchases, { LOG_LEVEL } from "react-native-purchases";

const extra = Constants.expoConfig?.extra || {};
const REVENUECAT_PREMIUM_CACHE_KEY = "@duyona_revenuecat_premium_v1";

let configurePromise = null;
let configuredUserId = null;
let listenerAttached = false;
let identityQueue = Promise.resolve();
const premiumProfileSyncs = new Map();

const normalizeString = (value) => String(value || "").trim();

const getRevenueCatAppleApiKey = () =>
  normalizeString(
    process.env.EXPO_PUBLIC_REVENUECAT_APPLE_API_KEY || extra.revenueCatAppleApiKey
  );

const getRevenueCatOfferingId = () =>
  normalizeString(
    process.env.EXPO_PUBLIC_REVENUECAT_OFFERING_ID || extra.revenueCatOfferingId
  );

const getApplePremiumProductIdForPlan = (plan = "yearly") =>
  normalizeString(
    plan === "monthly"
      ? process.env.EXPO_PUBLIC_APPLE_PREMIUM_MONTHLY_PRODUCT_ID ||
          extra.applePremiumMonthlyProductId
      : process.env.EXPO_PUBLIC_APPLE_PREMIUM_YEARLY_PRODUCT_ID ||
          extra.applePremiumYearlyProductId
  );

export const isRevenueCatSupported = () =>
  Platform.OS === "ios" && Boolean(getRevenueCatAppleApiKey());

export const hasActiveRevenueCatEntitlement = (customerInfo) =>
  Boolean(
    customerInfo?.entitlements?.active &&
      Object.keys(customerInfo.entitlements.active).length > 0
  ) || Boolean(customerInfo?.activeSubscriptions?.some(productId =>
    [getApplePremiumProductIdForPlan("monthly"), getApplePremiumProductIdForPlan("yearly")].filter(Boolean).includes(productId)
  ));

const persistRevenueCatPremiumState = async (isActive) => {
  try {
    await AsyncStorage.setItem(REVENUECAT_PREMIUM_CACHE_KEY, isActive ? "1" : "0");
  } catch {
    // ignore persistence issues
  }
};

const syncPremiumStateFromCustomerInfo = async (customerInfo) => {
  const isActive = hasActiveRevenueCatEntitlement(customerInfo);
  await persistRevenueCatPremiumState(isActive);
  return isActive;
};

const attachCustomerInfoListener = () => {
  if (listenerAttached || !isRevenueCatSupported()) return;
  listenerAttached = true;

  Purchases.addCustomerInfoUpdateListener(async (customerInfo) => {
    const userId = configuredUserId;
    await syncPremiumStateFromCustomerInfo(customerInfo).catch(() => {});
    if (!userId || premiumProfileSyncs.has(userId)) return;
    const sync = (async () => {
      const stored = JSON.parse(await AsyncStorage.getItem("user") || "null");
      if (String(stored?.id || "") !== userId || configuredUserId !== userId) return;
      // The store callback triggers server verification; it never grants a badge locally.
      const { data } = await apiClient.post("/premium/revenuecat/sync");
      if (configuredUserId !== userId || typeof data?.is_premium !== "boolean") return;
      await refreshPremiumProfile(data, userId);
    })();
    premiumProfileSyncs.set(userId, sync);
    try { await sync; } catch { /* Focus/foreground profile refresh can retry later. */ }
    finally { premiumProfileSyncs.delete(userId); }
  });
};

const configurePurchasesForUser = async (appUserId) => {
  if (!isRevenueCatSupported()) return false;

  const apiKey = getRevenueCatAppleApiKey();
  const nextUserId = normalizeString(appUserId) || null;

  if (!configurePromise) {
    configurePromise = (async () => {
      Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.WARN);
      await Purchases.configure({
        apiKey,
        appUserID: nextUserId || undefined,
      });
      configuredUserId = nextUserId;
      attachCustomerInfoListener();
      const info = await Purchases.getCustomerInfo();
      await syncPremiumStateFromCustomerInfo(info);
      return true;
    })().catch((error) => {
      configurePromise = null;
      throw error;
    });
  }

  await configurePromise;

  if (nextUserId && configuredUserId !== nextUserId) {
    const result = await Purchases.logIn(nextUserId);
    configuredUserId = nextUserId;
    await syncPremiumStateFromCustomerInfo(result.customerInfo);
  }

  if (!nextUserId && configuredUserId) {
    const info = await Purchases.logOut();
    configuredUserId = null;
    await syncPremiumStateFromCustomerInfo(info);
  }
  return true;
};

// All entry points must identify the signed-in account before reading or restoring purchases.
const configurePurchases = (appUserId) => {
  const operation = identityQueue.catch(() => {}).then(async () => {
    if (!isRevenueCatSupported()) return false;
    let userId = appUserId;
    if (userId === undefined) {
      const raw = await AsyncStorage.getItem("user");
      userId = raw ? JSON.parse(raw)?.id : null;
    }
    return configurePurchasesForUser(userId);
  });
  identityQueue = operation;
  return operation;
};

export const initializeRevenueCat = async (appUserId) => configurePurchases(appUserId);

export const syncRevenueCatUser = async (appUserId) => {
  if (!isRevenueCatSupported()) return false;
  await configurePurchases(appUserId);
  // Refresh verified access on launch/foreground even when no SDK update fires.
  if (appUserId) {
    const info = await Purchases.getCustomerInfo();
    if (hasActiveRevenueCatEntitlement(info)) await syncPremiumWithServer(appUserId);
  }
  return true;
};

export const getCachedRevenueCatPremiumState = async () => {
  try {
    return (await AsyncStorage.getItem(REVENUECAT_PREMIUM_CACHE_KEY)) === "1";
  } catch {
    return false;
  }
};

export const setCachedRevenueCatPremiumState = async (isActive) => {
  await persistRevenueCatPremiumState(Boolean(isActive));
};

export const getRevenueCatCustomerInfo = async ({ refresh = false } = {}) => {
  if (!isRevenueCatSupported()) return null;
  await configurePurchases();
  if (refresh) await Purchases.invalidateCustomerInfoCache();
  const info = await Purchases.getCustomerInfo();
  await syncPremiumStateFromCustomerInfo(info);
  return info;
};

export const getRevenueCatOfferings = async () => {
  if (!isRevenueCatSupported()) return null;
  await configurePurchases();
  return Purchases.getOfferings();
};

const getPreferredRevenueCatOffering = (offerings) => {
  const preferredOfferingId = getRevenueCatOfferingId();
  if (!preferredOfferingId) {
    return offerings?.current || null;
  }

  return (
    offerings?.all?.[preferredOfferingId] ||
    offerings?.current ||
    null
  );
};

export const findRevenueCatPackageForPlan = (offerings, plan = "yearly") => {
  const current = getPreferredRevenueCatOffering(offerings);
  if (!current) return null;

  const packages = Array.isArray(current.availablePackages)
    ? current.availablePackages
    : [];

  const expectedProductId = getApplePremiumProductIdForPlan(plan);

  if (expectedProductId) {
    const matchedPackage = packages.find((pkg) => {
      const productId =
        normalizeString(pkg?.product?.identifier) ||
        normalizeString(pkg?.product?.productIdentifier);
      return productId === expectedProductId;
    });

    return matchedPackage || null;
  }

  const normalizedPlan = normalizeString(plan).toLowerCase();
  const fallbackPackage = packages.find((pkg) => {
    const packageType = normalizeString(pkg?.packageType).toLowerCase();
    const identifier = normalizeString(pkg?.identifier).toLowerCase();
    const productId =
      normalizeString(pkg?.product?.identifier) ||
      normalizeString(pkg?.product?.productIdentifier);
    const normalizedProductId = productId.toLowerCase();

    if (normalizedPlan === "monthly") {
      return (
        packageType.includes("monthly") ||
        identifier.includes("monthly") ||
        normalizedProductId.includes("monthly")
      );
    }

    return (
      packageType.includes("annual") ||
      packageType.includes("year") ||
      identifier.includes("annual") ||
      identifier.includes("year") ||
      normalizedProductId.includes("year") ||
      normalizedProductId.includes("annual")
    );
  });

  return fallbackPackage || null;
};

export const isRevenueCatPurchaseCancelled = (error) => {
  const message = normalizeString(error?.message).toLowerCase();
  const code = normalizeString(error?.code).toUpperCase();
  const cancelledCode = normalizeString(
    Purchases?.PURCHASES_ERROR_CODE?.PURCHASE_CANCELLED_ERROR
  ).toUpperCase();

  return Boolean(
    error?.userCancelled ||
      (cancelledCode && code === cancelledCode) ||
      code === "PURCHASE_CANCELLED_ERROR" ||
      message.includes("purchase was canceled") ||
      message.includes("purchase was cancelled") ||
      message.includes("purchase cancelled") ||
      message.includes("user cancelled") ||
      message.includes("user canceled") ||
      message.includes("request canceled") ||
      message.includes("request cancelled")
  );
};

const signedInPurchaseUser = async expectedUserId => {
  const stored = JSON.parse(await AsyncStorage.getItem("user") || "null");
  const userId = normalizeString(stored?.id);
  if (!userId || (expectedUserId && userId !== String(expectedUserId))) throw new Error("Abonelik hesabı değişti. Lütfen tekrar giriş yap.");
  return userId;
};

export const purchaseRevenueCatPackageForPlan = async (plan = "yearly", expectedUserId) => {
  if (!isRevenueCatSupported()) {
    throw new Error("App Store abonelik hizmetine şu anda bağlanılamıyor.");
  }

  const userId = await signedInPurchaseUser(expectedUserId);
  await configurePurchases(userId);
  const offerings = await getRevenueCatOfferings();
  const pkg = findRevenueCatPackageForPlan(offerings, plan);

  if (!pkg) {
    throw new Error("App Store abonelik paketi bulunamadı.");
  }

  await signedInPurchaseUser(userId);
  if (configuredUserId !== userId) throw new Error("Abonelik hesabı değişti. Tekrar dene.");
  const result = await Purchases.purchasePackage(pkg);
  await signedInPurchaseUser(userId);
  await syncPremiumStateFromCustomerInfo(result?.customerInfo);

  return {
    ...result,
    packageToPurchase: pkg,
  };
};

export const restoreRevenueCatPurchases = async (expectedUserId) => {
  if (!isRevenueCatSupported()) {
    throw new Error("App Store abonelik hizmetine şu anda bağlanılamıyor.");
  }

  const userId = await signedInPurchaseUser(expectedUserId);
  await configurePurchases(userId);
  const customerInfo = await Purchases.restorePurchases();
  await signedInPurchaseUser(userId);
  await syncPremiumStateFromCustomerInfo(customerInfo);
  return customerInfo;
};

// iOS aboneligi sunucuya yansit: sunucu RevenueCat'ten dogrular ve users.is_premium'u gunceller
// (web panelde Abone gorunmesi ve sunucu tarafli premium ozellikler icin gerekli).
export const syncPremiumWithServer = async (expectedUserId) => {
  const stored = JSON.parse(await AsyncStorage.getItem("user") || "null");
  const userId = normalizeString(stored?.id);
  if (!userId || (expectedUserId && userId !== String(expectedUserId))) throw new Error("Abonelik hesabı değişti. Lütfen tekrar giriş yap.");
  await configurePurchases(userId);
  const { data } = await apiClient.post("/premium/revenuecat/sync");
  if (!data || typeof data.is_premium !== "boolean") {
    throw new Error("Abonelik doğrulanamadı. Satın alımları geri yükleyerek tekrar dene.");
  }
  if (configuredUserId !== userId) throw new Error("Abonelik hesabı değişti. Lütfen tekrar dene.");
  await refreshPremiumProfile(data, userId);
  return data;
};
