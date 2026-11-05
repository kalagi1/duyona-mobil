import Constants from "expo-constants";
import apiClient from "../lib/apiClient";

const extra = Constants.expoConfig?.extra || {};

const MONTHLY_PRODUCT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_PLAY_PREMIUM_MONTHLY_PRODUCT_ID ||
  extra.googlePlayPremiumMonthlyProductId ||
  "duyona_aylik";

const YEARLY_PRODUCT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_PLAY_PREMIUM_YEARLY_PRODUCT_ID ||
  extra.googlePlayPremiumYearlyProductId ||
  "duyona_yillik";

const GOOGLE_PLAY_PACKAGE_NAME =
  process.env.EXPO_PUBLIC_GOOGLE_PLAY_PACKAGE_NAME ||
  extra.googlePlayPackageName ||
  Constants.expoConfig?.android?.package ||
  "com.duyonaPsyApp";

const PLAN_PRODUCT_IDS = {
  monthly: MONTHLY_PRODUCT_ID,
  yearly: YEARLY_PRODUCT_ID,
};

const normalizeProductKey = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9._-]/g, "");

export const getPremiumProductIds = () => Object.values(PLAN_PRODUCT_IDS);

export const findRestorablePremiumSubscription = (subscriptions = []) => {
  const knownIds = getPremiumProductIds();
  const match = (Array.isArray(subscriptions) ? subscriptions : []).find(item =>
    item?.isActive && knownIds.includes(item?.productId) && (item.purchaseToken || item.purchaseTokenAndroid)
  );
  return match ? { ...match, purchaseToken: match.purchaseToken || match.purchaseTokenAndroid } : null;
};

export const getPremiumPlanProductId = (plan = "yearly") =>
  PLAN_PRODUCT_IDS[plan] || PLAN_PRODUCT_IDS.yearly;

export const getGooglePlayPackageName = () => GOOGLE_PLAY_PACKAGE_NAME;

export const findPremiumSubscriptionProduct = (
  subscriptions = [],
  plan = "yearly",
  preferredProductId
) => {
  const expectedId = preferredProductId || getPremiumPlanProductId(plan);
  const expectedKey = normalizeProductKey(expectedId);
  const knownProductIds = getPremiumProductIds();
  const knownKeys = knownProductIds.map(normalizeProductKey);

  const matchesExpected = (item) => {
    const itemId = item?.id || item?.productId;
    const itemKey = normalizeProductKey(itemId);
    if (!itemKey) return false;
    return (
      itemKey === expectedKey ||
      itemKey.endsWith(`.${expectedKey}`) ||
      expectedKey.endsWith(`.${itemKey}`) ||
      itemKey.includes(expectedKey) ||
      expectedKey.includes(itemKey)
    );
  };

  const matchesKnown = (item) => {
    const itemId = item?.id || item?.productId;
    const itemKey = normalizeProductKey(itemId);
    if (!itemKey) return false;
    return knownKeys.some(
      (knownKey) =>
        itemKey === knownKey ||
        itemKey.endsWith(`.${knownKey}`) ||
        knownKey.endsWith(`.${itemKey}`) ||
        itemKey.includes(knownKey) ||
        knownKey.includes(itemKey)
    );
  };

  return (
    subscriptions.find((item) => item?.id === expectedId || item?.productId === expectedId) ||
    subscriptions.find(matchesExpected) ||
    subscriptions.find((item) => item?.id === getPremiumPlanProductId(plan)) ||
    subscriptions.find(matchesKnown) ||
    (subscriptions.length === 1 ? subscriptions[0] : null)
  );
};

export const getDefaultSubscriptionOffer = (subscription) => {
  const offers = Array.isArray(subscription?.subscriptionOffers)
    ? subscription.subscriptionOffers
    : [];

  return (
    offers.find((offer) => Boolean(offer?.offerTokenAndroid)) ||
    null
  );
};

export const startPremiumPayment = async (plan) => {
  const response = await apiClient.post("/premium/payments/start", { plan });
  return response?.data || null;
};

export const confirmGooglePremiumPurchase = async ({
  paymentId,
  plan,
  purchase,
  packageName,
  productId,
}) => {
  const response = await apiClient.post("/premium/payments/google/confirm", {
    payment_id: paymentId,
    plan,
    package_name: packageName || getGooglePlayPackageName(),
    product_id: productId || purchase?.productId,
    purchase_token: purchase?.purchaseToken,
    order_id: purchase?.transactionId,
    purchase_state: purchase?.purchaseState,
    purchase_payload: purchase,
  });

  return response?.data || null;
};
