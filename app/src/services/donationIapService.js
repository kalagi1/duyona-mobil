import Constants from "expo-constants";
import { Platform } from "react-native";
import apiClient from "../lib/apiClient";

const extra = Constants.expoConfig?.extra || {};

const DONATION_PRODUCT_IDS = {
  50: {
    android:
      process.env.EXPO_PUBLIC_GOOGLE_PLAY_DONATION_50_PRODUCT_ID ||
      extra.googlePlayDonation50ProductId ||
      "duyu_50",
    ios:
      process.env.EXPO_PUBLIC_APPLE_DONATION_50_PRODUCT_ID ||
      extra.appleDonation50ProductId ||
      "com.duyona.jeton.50",
  },
  100: {
    android:
      process.env.EXPO_PUBLIC_GOOGLE_PLAY_DONATION_100_PRODUCT_ID ||
      extra.googlePlayDonation100ProductId ||
      "duyu_100",
    ios:
      process.env.EXPO_PUBLIC_APPLE_DONATION_100_PRODUCT_ID ||
      extra.appleDonation100ProductId ||
      "com.duyona.jeton.100",
  },
  200: {
    android:
      process.env.EXPO_PUBLIC_GOOGLE_PLAY_DONATION_200_PRODUCT_ID ||
      extra.googlePlayDonation200ProductId ||
      "duyuu_200",
    ios:
      process.env.EXPO_PUBLIC_APPLE_DONATION_200_PRODUCT_ID ||
      extra.appleDonation200ProductId ||
      "com.duyona.jeton.200",
  },
};

const normalizeProductKey = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9._-]/g, "");

export const getDonationPackageOptions = () => [
  { tokens: 50, amount: 50, label: "50 Duyu" },
  { tokens: 100, amount: 100, label: "100 Duyu" },
  { tokens: 200, amount: 200, label: "200 Duyu" },
];

export const getDonationProductId = (amount, platform = Platform.OS) => {
  const key = Number(amount || 0);
  const entry = DONATION_PRODUCT_IDS[key];
  if (!entry) return null;
  return platform === "ios" ? entry.ios : entry.android;
};

export const getDonationProductIds = (platform = Platform.OS) =>
  getDonationPackageOptions()
    .map((entry) => getDonationProductId(entry.amount, platform))
    .filter(Boolean);

export const findDonationProduct = (products = [], amount, platform = Platform.OS) => {
  const expectedId = getDonationProductId(amount, platform);
  const expectedKey = normalizeProductKey(expectedId);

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

  return (
    products.find((item) => item?.id === expectedId || item?.productId === expectedId) ||
    products.find(matchesExpected) ||
    null
  );
};

const sanitizePurchasePayload = (purchase = {}) => {
  try {
    return JSON.parse(JSON.stringify(purchase));
  } catch {
    return {
      productId: purchase?.productId || purchase?.id || null,
      orderId: purchase?.orderId || purchase?.transactionId || null,
      purchaseToken: purchase?.purchaseToken || purchase?.purchaseTokenAndroid || null,
      packageNameAndroid: purchase?.packageNameAndroid || null,
      purchaseStateAndroid: purchase?.purchaseStateAndroid ?? null,
    };
  }
};

export const confirmRoomDonationPurchase = async ({
  roomId,
  amount,
  productId,
  purchase,
  isAnonymous = false,
  platform = Platform.OS,
}) => {
  const resolvedProductId = productId || getDonationProductId(amount, platform);
  const purchaseToken =
    purchase?.purchaseToken ||
    purchase?.purchaseTokenAndroid ||
    purchase?.token ||
    purchase?.transactionReceipt;

  if (!roomId || !resolvedProductId || !purchaseToken) {
    throw new Error("Bağış satın alma doğrulaması için gerekli alanlar eksik.");
  }

  const response = await apiClient.post("/payments/store/room-donation/confirm", {
    room_id: String(roomId),
    product_id: String(resolvedProductId),
    purchase_token: String(purchaseToken),
    order_id: purchase?.orderId || purchase?.transactionId || null,
    package_name: purchase?.packageNameAndroid || extra.googlePlayPackageName || null,
    purchase_state: purchase?.purchaseStateAndroid ?? purchase?.purchaseState ?? null,
    purchase_payload: sanitizePurchasePayload(purchase),
    is_anonymous: isAnonymous,
    platform,
  });

  return response?.data;
};
