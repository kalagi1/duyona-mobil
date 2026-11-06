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
  const expectedId = String(preferredProductId || getPremiumPlanProductId(plan)).trim();
  return (Array.isArray(subscriptions) ? subscriptions : []).find(item =>
    item?.id === expectedId || item?.productId === expectedId
  ) || null;
};

export const getDefaultSubscriptionOffer = (subscription) => {
  const offers = Array.isArray(subscription?.subscriptionOffers)
    ? subscription.subscriptionOffers
    : [];

  return (
    offers.find(offer => offer?.offerTokenAndroid && offer.pricingPhasesAndroid?.pricingPhaseList?.length === 1 && offer.pricingPhasesAndroid.pricingPhaseList[0].recurrenceMode === 1) ||
    offers.find((offer) => Boolean(offer?.offerTokenAndroid)) ||
    null
  );
};

export const getPremiumSubscriptionDisplay = subscription => {
  const offer = getDefaultSubscriptionOffer(subscription);
  if (!offer?.offerTokenAndroid) return { price: undefined, note: undefined };
  const phases = offer.pricingPhasesAndroid?.pricingPhaseList || [];
  const recurring = phases.find(phase => phase.recurrenceMode === 1);
  return {
    price: recurring?.formattedPrice || offer.displayPrice || subscription?.displayPrice,
    note: phases.length > 1 ? "Başlangıç teklifinin koşulları mağaza onayında gösterilir." : undefined,
  };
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
    purchase_token: purchase?.purchaseToken || purchase?.purchaseTokenAndroid,
    order_id: purchase?.transactionId,
    purchase_state: purchase?.purchaseState,
    purchase_payload: purchase,
  });

  if (response?.data?.status !== "paid") throw new Error("Abonelik henüz doğrulanmadı. Satın alımları geri yükleyerek tekrar dene.");
  return response.data;
};
