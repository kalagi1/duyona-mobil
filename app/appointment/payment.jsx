import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ErrorCode, useIAP, getActiveSubscriptions as fetchActiveStoreSubscriptions } from "expo-iap";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import PremiumSubscriptionScreen from "../components/PremiumSubscriptionScreen";
import { isPremiumActive } from "../components/PremiumBadge";
import { refreshPremiumProfile } from "../src/services/premiumProfileService";
import AppButton from "../components/AppButton";
import AppHeader from "../components/AppHeader";
import AppAlert from "../components/AppAlert";
import { Alert as FeedbackAlert } from "../src/lib/feedback/store";
import { API_CONFIG } from "../src/config/api";
import { parseDisplayPrice, trackPurchase } from "../src/lib/adTracking";
import apiClient from "../src/lib/apiClient";
import {
  confirmRoomDonationPurchase,
  findDonationProduct,
  getDonationPackageOptions,
  getDonationProductId,
  getDonationProductIds,
} from "../src/services/donationIapService";
import {
  confirmGooglePremiumPurchase,
  findPremiumSubscriptionProduct,
  findRestorablePremiumSubscription,
  getDefaultSubscriptionOffer,
  getPremiumSubscriptionDisplay,
  getGooglePlayPackageName,
  getPremiumProductIds,
  startPremiumPayment,
} from "../src/services/premiumIapService";
import {
  findRevenueCatPackageForPlan,
  getRevenueCatCustomerInfo,
  getRevenueCatOfferings,
  hasActiveRevenueCatEntitlement,
  isRevenueCatPurchaseCancelled,
  purchaseRevenueCatPackageForPlan,
  restoreRevenueCatPurchases,
  syncPremiumWithServer,
} from "../src/services/revenueCatService";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const SURFACE = "#FFFFFF";
const BORDER = "#E8ECF2";
const TEXT = "#172033";
const MUTED = "#667085";
const SUCCESS = "#16A34A";
const SUBSCRIPTION_MONTHLY_IMAGE = require("../../assets/images/subscription-monthly.jpeg");
const SUBSCRIPTION_YEARLY_IMAGE = require("../../assets/images/subscription-yearly.jpeg");
const APPLE_EULA_URL =
  "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/";
const storeName = Platform.OS === "android" ? "Google Play" : "App Store";
const PREMIUM_FEATURES = [
  "Rumuz ile anonim paylaşım",
  "Profilinde premium rozeti",
  ...(Platform.OS === "android" ? ["Grup odalarında rumuzla katılım"] : []),
];

const formatMoney = (value) =>
  `₺${Number(value || 0).toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getInitials = (value = "") =>
  String(value)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase("tr-TR"))
    .join("") || "DU";

export default function AppointmentPaymentScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const paymentType = String(params?.type || "appointment");
  const shouldAutoRestore = String(params?.restore || "0") === "1";
  const [saving, setSaving] = useState(false);
  const [currentRole, setCurrentRole] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [liveAppointmentAmount] = useState(
    Number(params?.price || 0) || 850,
  );
  const [alert, setAlert] = useState({
    visible: false,
    title: "",
    message: "",
    redirectTo: null,
  });
  const [iosOfferings, setIosOfferings] = useState(null);
  const [iosCustomerInfo, setIosCustomerInfo] = useState(null);
  const premiumOperation = useRef(false), premiumConfirming = useRef(false), catalogLock = useRef(false), mounted = useRef(true);
  const [catalogLoading, setCatalogLoading] = useState(paymentType === "premium");
  const [catalogError, setCatalogError] = useState("");
  const [profileReady, setProfileReady] = useState(false);
  const [unverifiedPurchase, setUnverifiedPurchase] = useState(false), [purchasePending, setPurchasePending] = useState(false);
  const pendingPremiumPurchaseRef = useRef(null);
  const pendingDonationPurchaseRef = useRef(null);

  const [premiumPlan, setPremiumPlan] = useState(params?.plan === "monthly" ? "monthly" : "yearly");
  const autoRestoreStartedRef = useRef(false);
  const isRoomDonation = paymentType === "room_donation";
  const donationTokens = Number(params?.tokens || params?.price || 0) || 50;
  const amount = useMemo(() => {
    if (paymentType === "premium") {
      return premiumPlan === "monthly" ? 99.0 : 999;
    }
    if (isRoomDonation) {
      return Number(params?.price || 0) || 850;
    }
    return Number(liveAppointmentAmount || params?.price || 0) || 850;
  }, [
    isRoomDonation,
    liveAppointmentAmount,
    params?.price,
    paymentType,
    premiumPlan,
  ]);
  const isPsychologist = currentRole === "psychologist";
  const isPremium = paymentType === "premium";
  const isAndroidPremiumFlow = Platform.OS === "android" && isPremium;
  const isIosPremiumFlow = Platform.OS === "ios" && isPremium;
  // Randevu/seans odemesi mobilde tamamen kaldirildi (duyona.com'a tasindi).
  // Bu ekran yalnizca premium abonelik + oda bagisi (magaza ici satin alma)
  // icin kullanilir. Baska bir type ile gelinirse ana sayfaya at.
  const isRoomDonationStoreFlow = isRoomDonation;

  useEffect(() => {
    if (paymentType !== "premium" && paymentType !== "room_donation") {
      router.replace("/");
    }
  }, [paymentType]);
  const premiumProductIds = useMemo(() => getPremiumProductIds(), []);
  const donationProductIds = useMemo(
    () => getDonationProductIds(Platform.OS),
    [],
  );
  const donationPackages = useMemo(() => getDonationPackageOptions(), []);
  const {
    connected: storeConnected,
    products: storeProducts,
    subscriptions: storeSubscriptions,
    activeSubscriptions,
    fetchProducts: fetchStoreProducts,
    getActiveSubscriptions,
    finishTransaction,
    reconnect,
    requestPurchase,
  } = useIAP({
    onPurchaseSuccess: async (purchase) => {
      if (isRoomDonationStoreFlow && pendingDonationPurchaseRef.current) {
        setSaving(true);

        try {
          const pendingDonation = pendingDonationPurchaseRef.current;
          await confirmRoomDonationPurchase({
            roomId: pendingDonation?.roomId || params?.roomId || "",
            amount: Number(pendingDonation?.tokens || amount || 0),
            productId:
              pendingDonation?.productId ||
              purchase?.productId ||
              purchase?.id ||
              null,
            purchase,
            platform: Platform.OS,
          });
          await finishTransaction({ purchase, isConsumable: true });
          pendingDonationPurchaseRef.current = null;
          setAlert({
            visible: true,
            title: "Bağış Tamamlandı",
            message: `${pendingDonation.tokens} duyu başarıyla gönderildi.`,
            redirectTo: pendingDonation.roomId
              ? `room:${pendingDonation.roomId}`
              : null,
          });
        } catch (error) {
          pendingDonationPurchaseRef.current = null;
          setAlert({
            visible: true,
            title: "Bağış İşlenemedi",
            message:
              error?.response?.data?.message ||
              error?.message ||
              "Satın alma alındı ancak bağış işlemi tamamlanamadı.",
            redirectTo: null,
          });
        } finally {
          setSaving(false);
        }
        return;
      }

      if (!isAndroidPremiumFlow || !pendingPremiumPurchaseRef.current || premiumConfirming.current) return;
      if (purchase?.productId !== pendingPremiumPurchaseRef.current.productId) return;
      if (purchase.purchaseState === "pending") {
        setPurchasePending(true); pendingPremiumPurchaseRef.current = null; premiumOperation.current = false; setSaving(false);
        return;
      }
      setPurchasePending(false); setUnverifiedPurchase(true);
      premiumConfirming.current = true;

      setSaving(true);

      try {
        const pendingPurchase = pendingPremiumPurchaseRef.current;
        const confirmation = await confirmGooglePremiumPurchase({
          paymentId: pendingPurchase.paymentId,
          plan: pendingPurchase.plan,
          purchase,
          packageName: pendingPurchase.packageName,
          productId: pendingPurchase.productId,
        });

        await finishTransaction({ purchase, isConsumable: false });
        const refreshed = await refreshPremiumProfile(undefined, pendingPurchase.userId);
        setCurrentUser(refreshed);
        if (!isPremiumActive(refreshed)) throw new Error("Abonelik hesabına henüz işlenemedi. Satın alımları geri yükleyerek tekrar dene.");
        setUnverifiedPurchase(false);
        trackPurchase({
          value: parseDisplayPrice(pendingPurchase?.displayPrice),
          currency: pendingPurchase?.currency,
          productId: pendingPurchase?.productId,
        });
        pendingPremiumPurchaseRef.current = null;

        await getActiveSubscriptions(premiumProductIds).catch(() => {});

        setAlert({
          visible: true,
          title: "Abonelik Aktif",
          message:
            confirmation?.message ||
            "Google Play aboneliğin doğrulandı ve premium erişimin açıldı.",
          redirectTo: "/profile/menu",
        });
      } catch (error) {
        pendingPremiumPurchaseRef.current = null;
        setAlert({
          visible: true,
          title: "Doğrulama Başarısız",
          message:
            error?.response?.data?.message ||
            error?.message ||
            "Satın alma alındı ancak backend doğrulaması tamamlanamadı. İşlem doğrulanana kadar premium erişim açılmadı.",
          redirectTo: null,
        });
      } finally {
        premiumOperation.current = false; premiumConfirming.current = false; setSaving(false);
      }
    },
    onPurchaseError: (error) => {
      if (isPremium && !pendingPremiumPurchaseRef.current && !premiumOperation.current) return;
      premiumOperation.current = false; premiumConfirming.current = false;
      pendingPremiumPurchaseRef.current = null;
      pendingDonationPurchaseRef.current = null;
      setSaving(false);

      if (error?.code === ErrorCode.UserCancelled) {
        return;
      }

      setAlert({
        visible: true,
        title: "Satın Alma Başarısız",
        message:
          error?.message ||
          `${storeName} satın alma işlemi başlatılamadı.`,
        redirectTo: null,
      });
    },
  });

  const premiumMeta = useMemo(() => {
    if (premiumPlan === "monthly") {
      return {
        title: "Duyona Premium",
        subtitle: "Aylık Paket",
      };
    }

    return {
      title: "Duyona Premium",
      subtitle: "Yıllık Paket",
    };
  }, [premiumPlan]);
  const summaryName = isPremium
    ? premiumMeta.title
    : isRoomDonation
      ? params?.roomTitle || "Sesli Sohbet Odası"
      : params?.name || "Psikolog";
  const premiumSummaryImage = useMemo(
    () =>
      premiumPlan === "monthly"
        ? SUBSCRIPTION_MONTHLY_IMAGE
        : SUBSCRIPTION_YEARLY_IMAGE,
    [premiumPlan],
  );
  const showAvatarImage = !isPremium && Boolean(params?.avatar);
  const avatarInitials = useMemo(() => getInitials(summaryName), [summaryName]);
  const storePlatformLabel = Platform.OS === "android" ? "Android" : "iPhone";
  const selectedSubscription = useMemo(
    () => findPremiumSubscriptionProduct(storeSubscriptions, premiumPlan),
    [premiumPlan, storeSubscriptions],
  );
  const selectedSubscriptionOffer = useMemo(
    () => getDefaultSubscriptionOffer(selectedSubscription),
    [selectedSubscription],
  );
  const selectedIosPremiumPackage = useMemo(
    () => findRevenueCatPackageForPlan(iosOfferings, premiumPlan),
    [iosOfferings, premiumPlan],
  );
  const premiumDisplayPrice = formatMoney(amount);
  const premiumDuration = premiumPlan === "monthly" ? "1 ay" : "1 yıl";
  // Mağazanın gerçek fiyatını göster (App Store/Play Store kullanıcının
  // ödeyeceği tutar). Bulunamazsa yaklaşık degeri goster.
  const iosStorePriceString =
    selectedIosPremiumPackage?.product?.priceString ||
    selectedIosPremiumPackage?.product?.price ||
    "";
  const premiumStorePrice = isIosPremiumFlow
    ? iosStorePriceString || premiumDisplayPrice
    : selectedSubscriptionOffer?.displayPrice ||
      selectedSubscription?.displayPrice ||
      premiumDisplayPrice;
  const premiumUnitPrice = isIosPremiumFlow
    ? iosStorePriceString
      ? `${iosStorePriceString} / ${premiumPlan === "monthly" ? "ay" : "yıl"}`
      : premiumPlan === "monthly"
        ? "₺99,00 / ay"
        : "₺83,25 / ay"
    : premiumPlan === "monthly"
      ? "₺99,00 / ay"
      : "₺83,25 / ay";
  const selectedDonationProduct = useMemo(
    () => findDonationProduct(storeProducts, amount, Platform.OS),
    [amount, storeProducts],
  );
  const donationStorePrice =
    selectedDonationProduct?.displayPrice || formatMoney(amount);
  const selectedDonationPackage = useMemo(
    () =>
      donationPackages.find(
        (entry) => Number(entry.amount) === Number(amount),
      ) || donationPackages[0],
    [amount, donationPackages],
  );
  const hasActiveStorePremium = activeSubscriptions.some(
    (item) => item?.isActive && premiumProductIds.includes(item?.productId),
  );
  const hasRevenueCatPremium = hasActiveRevenueCatEntitlement(iosCustomerInfo);
  const hasActiveIosPremium = isPremiumActive(currentUser) || hasRevenueCatPremium;
  const hasActivePremiumAccess = profileReady && isPremiumActive(currentUser);
  const storeActive = unverifiedPurchase || purchasePending || (isIosPremiumFlow ? hasRevenueCatPremium : hasActiveStorePremium);
  const storeProviderLabel =
    Platform.OS === "android" ? "Google Play" : "App Store";
  const integrationTitle = isRoomDonationStoreFlow
    ? Platform.OS === "android"
      ? "Google Play bağış akışı hazır"
      : "App Store bağış akışı hazır"
    : isAndroidPremiumFlow
      ? "Google Play abonelik akışı hazır"
      : isIosPremiumFlow
        ? "App Store abonelik akışı hazır"
        : "Ödeme akışı hazırlanıyor";
  const integrationDescription = isRoomDonationStoreFlow
    ? Platform.OS === "android"
      ? "Duyu paketini Google Play üzerinden tek kullanımlık ürün olarak alacaksın."
      : "Duyu paketini App Store üzerinden tek kullanımlık ürün olarak alacaksın."
    : isAndroidPremiumFlow
      ? "Premium aboneliği bu ekrandan Google Play üzerinden güvenli şekilde başlatabilirsin. Satın alma sonrası premium erişim backend tarafından doğrulanır."
      : "Premium aboneliği bu ekrandan doğrudan App Store üzerinden başlatabilirsin. Satın alma tamamlandığında premium erişim hemen açılır.";
  const hasReleaseConfigRisk = API_CONFIG.IS_MISCONFIGURED;
  const releaseConfigMessage = hasReleaseConfigRisk
    ? "Release yapılandırmasında EXPO_PUBLIC_API_ORIGIN eksik veya güvenli değil. Android mağaza build'i yanlış backend'e bağlanmaması için bu değer https tabanlı production origin ile tanımlanmalı."
    : "";

  useEffect(() => {
    if (isPremium) return;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem("user");
        const parsed = raw ? JSON.parse(raw) : null;
        setCurrentRole(parsed?.role || "user");

        const token =
          (await AsyncStorage.getItem("access_token")) ||
          (await AsyncStorage.getItem("token"));
        if (!token) {
          setCurrentUser(parsed);
          return;
        }

        const { data } = await apiClient.get("/me");
        if (!data || typeof data !== "object") return;

        setCurrentUser(data);
        setCurrentRole(data?.role || "user");
        await AsyncStorage.setItem("user", JSON.stringify(data));
      } catch {
        setCurrentRole("user");
      }
    })();
  }, [isPremium]);

  useEffect(() => {
    if (!isRoomDonationStoreFlow || !storeConnected) return;
    void fetchStoreProducts({ skus: donationProductIds, type: "in-app" }).catch(() => {});
  }, [isRoomDonationStoreFlow, storeConnected, fetchStoreProducts, donationProductIds]);

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const loadPremiumDetails = useCallback(async () => {
    if (!isPremium || catalogLock.current) return;
    catalogLock.current = true;
    try {
      const stored = JSON.parse(await AsyncStorage.getItem("user") || "null");
      const token = await AsyncStorage.getItem("access_token") || await AsyncStorage.getItem("token");
      if (!stored?.id || !token) throw new Error("Aboneliğini yönetmek için giriş yap.");
      if (mounted.current) { setCatalogLoading(true); setCatalogError(""); }
      const profile = await refreshPremiumProfile(undefined, stored.id);
      if (!mounted.current) return;
      setCurrentUser(profile); setCurrentRole(profile.role || "user"); setProfileReady(true);
      if (isIosPremiumFlow) {
        const [offerings, info] = await Promise.all([getRevenueCatOfferings(), getRevenueCatCustomerInfo({ refresh: true })]);
        if (!offerings) throw new Error("App Store abonelik bilgileri şu anda alınamıyor.");
        if (mounted.current) { setIosOfferings(offerings); setIosCustomerInfo(info); }
      } else if (isAndroidPremiumFlow) {
        const connected = storeConnected || await reconnect();
        if (!connected) throw new Error("Google Play bağlantısı kurulamadı. Tekrar dene.");
        await fetchStoreProducts({ skus: premiumProductIds, type: "subs" });
        await getActiveSubscriptions(premiumProductIds);
      } else throw new Error("Abonelik işlemleri iPhone veya Android uygulamasında kullanılabilir.");
    } catch (error) {
      if (mounted.current) setCatalogError(error?.response?.data?.message || error?.message || "Abonelik bilgileri yüklenemedi. Tekrar dene.");
    } finally {
      catalogLock.current = false;
      if (mounted.current) { setCatalogLoading(false); setCurrentRole(previous => previous || "user"); }
    }
  }, [isPremium, isIosPremiumFlow, isAndroidPremiumFlow, storeConnected, reconnect, fetchStoreProducts, premiumProductIds, getActiveSubscriptions]);
  useEffect(() => {
    void (async () => { await loadPremiumDetails(); })();
  }, [loadPremiumDetails]);
  useEffect(() => {
    if (!isPremium || !saving) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => back.remove();
  }, [isPremium, saving]);

  const handlePrimaryAction = async () => {
    if (isPremium && (premiumOperation.current || saving)) return;
    if (isPremium && storeActive && !hasActivePremiumAccess) return handleRestorePurchases();
    if (isPremium && (!profileReady || !currentUser?.id)) { setCatalogError("Önce abonelik bilgilerini tekrar yükle."); return; }
    if (isPremium && hasReleaseConfigRisk) { setCatalogError("Abonelik hizmetine şu anda ulaşılamıyor."); return; }
    if (isPsychologist && !isPremium && !isRoomDonation) {
      setAlert({
        visible: true,
        title: "Erişim Yok",
        message: "Psikolog hesabıyla randevu alamazsınız.",
        redirectTo: null,
      });
      return;
    }

    if (isRoomDonationStoreFlow) {
      setSaving(true);
      try {
        let connected = storeConnected;
        if (!connected) {
          connected = await reconnect();
        }

        if (!connected) {
          throw new Error(
            Platform.OS === "android"
              ? "Google Play bağlantısı kurulamadı. Lütfen tekrar deneyin."
              : "App Store bağlantısı kurulamadı. Lütfen tekrar deneyin.",
          );
        }

        const productId = getDonationProductId(amount, Platform.OS);
        const product =
          findDonationProduct(storeProducts, amount, Platform.OS) ||
          selectedDonationProduct;

        if (!productId) {
          throw new Error(
            Platform.OS === "android"
              ? `Google Play bağış ürünü tanımlı değil. Beklenen ürün: ${amount} TL paketi`
              : `App Store bağış ürünü tanımlı değil. Beklenen ürün: ${amount} TL paketi`,
          );
        }

        if (!product) {
          try {
            await fetchStoreProducts({
              skus: donationProductIds,
              type: "in-app",
            });
          } catch {}
        }

        pendingDonationPurchaseRef.current = {
          roomId: String(params?.roomId || ""),
          roomTitle: String(params?.roomTitle || ""),
          tokens: Number(params?.tokens || amount || 0),
          productId,
        };

        await requestPurchase({
          request: {
            apple: { sku: productId },
            google: {
              skus: [productId],
              obfuscatedAccountId: currentUser?.id
                ? String(currentUser.id)
                : undefined,
              obfuscatedProfileId: currentUser?.id
                ? `duyona:${currentUser.id}`
                : undefined,
            },
          },
          type: "in-app",
        });
      } catch (error) {
        pendingDonationPurchaseRef.current = null;
        setAlert({
          visible: true,
          title:
            Platform.OS === "android"
              ? "Google Play Bağlantısı Kurulamadı"
              : "App Store Bağlantısı Kurulamadı",
          message:
            error?.response?.data?.message ||
            error?.message ||
            "Bağış satın alma akışı başlatılamadı.",
          redirectTo: null,
        });
      } finally {
        setSaving(false);
      }
      return;
    }

    if (isIosPremiumFlow) {
      if (hasActivePremiumAccess) {
        setAlert({
          visible: true,
          title: "Abonelik Aktif",
          message:
            "App Store üzerinde bu hesap için aktif bir premium abonelik görünüyor.",
          redirectTo: "/profile/menu",
        });
        return;
      }

      premiumOperation.current = true; setSaving(true);
      try {
        const result = await purchaseRevenueCatPackageForPlan(premiumPlan, currentUser.id);
        if (mounted.current) setIosCustomerInfo(result?.customerInfo || null);
        if (!hasActiveRevenueCatEntitlement(result?.customerInfo)) {
          throw new Error("Satın alma sonucu henüz aktif abonelik göstermiyor. Lütfen geri yüklemeyi dene.");
        }
        const synced = await syncPremiumWithServer(currentUser.id);
        setCurrentUser(previous => ({ ...previous, ...synced }));
        if (!synced.is_premium) throw new Error("Mağaza aboneliğin aktif, ancak hesabınla eşitleme tamamlanamadı. Lütfen yeniden geri yüklemeyi dene.");
        setAlert({
          visible: true,
          title: "Abonelik Aktif",
          message:
            "App Store aboneliğin doğrulandı ve premium erişimin açıldı.",
          redirectTo: "/profile/menu",
        });
      } catch (error) {
        if (isRevenueCatPurchaseCancelled(error)) {
          return;
        }
        setAlert({
          visible: true,
          title: "App Store Satın Alma Başarısız",
          message: error?.message || "Abonelik akışı başlatılamadı.",
          redirectTo: null,
        });
      } finally {
        premiumOperation.current = false; setSaving(false);
      }
      return;
    }

    if (!isAndroidPremiumFlow) {
      router.back();
      return;
    }

    if (hasActivePremiumAccess) {
      setAlert({
        visible: true,
        title: "Abonelik Aktif",
        message:
          "Google Play üzerinde bu hesap için aktif bir premium abonelik görünüyor.",
        redirectTo: "/profile/menu",
      });
      return;
    }

    if (hasReleaseConfigRisk) {
      setAlert({
        visible: true,
        title: "Backend Yapılandırması Eksik",
        message: releaseConfigMessage,
        redirectTo: null,
      });
      return;
    }

    premiumOperation.current = true; setSaving(true);

    try {
      let connected = storeConnected;
      if (!connected) {
        connected = await reconnect();
      }

      if (!connected) {
        throw new Error(
          "Google Play bağlantısı kurulamadı. Lütfen tekrar deneyin.",
        );
      }

      const startPayload = await startPremiumPayment(premiumPlan);
      if (!startPayload?.ready) {
        throw new Error(
          startPayload?.message ||
            "Google Play backend doğrulaması henüz tamamlanmadı. Service account ayarları eksik olabilir.",
        );
      }

      const productId =
        startPayload?.product_id ||
        selectedSubscription?.productId ||
        selectedSubscription?.id;
      const packageName =
        startPayload?.package_name || getGooglePlayPackageName();
      const subscription =
        findPremiumSubscriptionProduct(
          storeSubscriptions,
          premiumPlan,
          productId,
        );
      const offer = getDefaultSubscriptionOffer(subscription);

      if (!subscription || !productId) {
        const loadedIds = Array.isArray(storeSubscriptions)
          ? storeSubscriptions
              .map((item) => item?.productId || item?.id)
              .filter(Boolean)
              .join(", ")
          : "";
        throw new Error(
          loadedIds
            ? `Google Play abonelik ürünü bulunamadı. Aranan ürün: ${productId || premiumPlan}. Mağazadan gelen ürünler: ${loadedIds}`
            : "Google Play abonelik ürünü bulunamadı. Ürün Play Console'da aktif, aynı uygulama paketine bağlı ve test cihazında erişilebilir olmalı.",
        );
      }

      if (!offer?.offerTokenAndroid) {
        throw new Error(
          "Bu abonelik için kullanılabilir bir Google Play teklif anahtarı bulunamadı.",
        );
      }

      pendingPremiumPurchaseRef.current = {
        paymentId: startPayload.payment_id,
        userId: currentUser.id,
        plan: premiumPlan,
        productId,
        packageName,
        displayPrice: offer?.displayPrice || subscription?.displayPrice || "",
        currency: offer?.currency || subscription?.currency || "TRY",
      };

      await requestPurchase({
        request: {
          google: {
            skus: [productId],
            subscriptionOffers: [
              {
                sku: productId,
                offerToken: offer.offerTokenAndroid,
              },
            ],
            obfuscatedAccountId: currentUser?.id
              ? String(currentUser.id)
              : undefined,
            obfuscatedProfileId: currentUser?.id
              ? `duyona:${currentUser.id}`
              : undefined,
          },
        },
        type: "subs",
      });
    } catch (error) {
      pendingPremiumPurchaseRef.current = null;
      premiumOperation.current = false; setSaving(false);
      setAlert({
        visible: true,
        title: "Google Play Bağlantısı Kurulamadı",
        message:
          error?.response?.data?.message ||
          error?.message ||
          "Abonelik akışı başlatılamadı.",
        redirectTo: null,
      });
    }
  };

  const handleRestorePurchases = async () => {
    if (!(isAndroidPremiumFlow || isIosPremiumFlow) || saving || premiumOperation.current || !profileReady) {
      return;
    }

    premiumOperation.current = true; setSaving(true);

    try {
      if (isIosPremiumFlow) {
        const restoredCustomerInfo = await restoreRevenueCatPurchases(currentUser.id);
        setIosCustomerInfo(restoredCustomerInfo || null);
        if (!hasActiveRevenueCatEntitlement(restoredCustomerInfo)) {
          throw new Error(
            "Geri yüklenecek aktif bir premium abonelik bulunamadı.",
          );
        }

        const synced = await syncPremiumWithServer(currentUser.id);
        setCurrentUser(previous => ({ ...previous, ...synced }));
        if (!synced.is_premium) throw new Error("Mağaza aboneliğin aktif, ancak hesabınla eşitleme tamamlanamadı. Lütfen yeniden geri yüklemeyi dene.");
        setAlert({
          visible: true,
          title: "Abonelik Geri Yüklendi",
          message:
            "Aktif App Store aboneliğin doğrulandı ve premium erişimin tekrar açıldı.",
          redirectTo: "/profile/menu",
        });
        return;
      }

      let connected = storeConnected;
      if (!connected) {
        connected = await reconnect();
      }

      if (!connected) {
        throw new Error(
          "Google Play bağlantısı kurulamadı. Lütfen tekrar deneyin.",
        );
      }

      // The useIAP hook updates React state and returns void; use the direct API
      // so this restore uses the fresh store response, not a stale render snapshot.
      const restoredSubscriptions = await fetchActiveStoreSubscriptions(premiumProductIds);
      const restoredPurchase = findRestorablePremiumSubscription(restoredSubscriptions);

      if (!restoredPurchase?.productId || !restoredPurchase?.purchaseToken) {
        throw new Error(
          "Geri yüklenecek aktif bir premium abonelik bulunamadı.",
        );
      }

      const restoredPlan =
        restoredPurchase.productId === getPremiumProductIds()[0]
          ? "monthly"
          : restoredPurchase.productId === getPremiumProductIds()[1]
            ? "yearly"
            : premiumPlan;

      const startPayload = await startPremiumPayment(restoredPlan);
      if (!startPayload?.ready) {
        throw new Error(
          startPayload?.message ||
            "Google Play backend doğrulaması henüz tamamlanmadı. Service account ayarları eksik olabilir.",
        );
      }

      const confirmation = await confirmGooglePremiumPurchase({
        paymentId: startPayload.payment_id,
        plan: restoredPlan,
        purchase: restoredPurchase,
        packageName: startPayload?.package_name || getGooglePlayPackageName(),
        productId: restoredPurchase.productId,
      });

      const restoredProfile = await refreshPremiumProfile(undefined, currentUser.id);
      setCurrentUser(restoredProfile);
      if (!isPremiumActive(restoredProfile)) throw new Error("Abonelik hesabına henüz işlenemedi. Tekrar dene.");
      setUnverifiedPurchase(false); setPurchasePending(false);
      setAlert({
        visible: true,
        title: "Abonelik Geri Yüklendi",
        message:
          confirmation?.message ||
          "Aktif Google Play aboneliğin doğrulandı ve premium erişimin tekrar açıldı.",
        redirectTo: "/profile/menu",
      });
    } catch (error) {
      setAlert({
        visible: true,
        title: "Geri Yükleme Başarısız",
        message:
          error?.response?.data?.message ||
          error?.message ||
          "Abonelik geri yüklenemedi.",
        redirectTo: null,
      });
    } finally {
      premiumOperation.current = false; setSaving(false);
    }
  };

  useEffect(() => {
    if (!shouldAutoRestore || !isPremium || saving || !profileReady || catalogLoading || autoRestoreStartedRef.current) return;
    autoRestoreStartedRef.current = true;

    handleRestorePurchases();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldAutoRestore, isPremium, profileReady, catalogLoading]);

  const openStoreManagement = async url => {
    try { await Linking.openURL(url); }
    catch { setAlert({ visible: true, title: "Açılamadı", message: "Abonelik yönetimi şu anda açılamadı.", redirectTo: null }); }
  };
  const managePremium = () => {
    const apple = "https://apps.apple.com/account/subscriptions";
    const google = "https://play.google.com/store/account/subscriptions";
    const management = iosCustomerInfo?.managementURL;
    if (typeof management === "string" && /^https:\/\/(apps\.apple\.com|play\.google\.com)\//.test(management)) return openStoreManagement(management);
    if (storeActive) return openStoreManagement(Platform.OS === "android" ? google : apple);
    FeedbackAlert.alert("Aboneliğini yönet", "Aboneliği satın aldığın mağazayı seç.", [
      { text: "App Store", onPress: () => void openStoreManagement(apple) },
      { text: "Google Play", onPress: () => void openStoreManagement(google) },
      { text: "Vazgeç", style: "cancel" },
    ]);
  };

  if (isPremium) {
    const priceFor = (plan) => {
      if (isIosPremiumFlow) return findRevenueCatPackageForPlan(iosOfferings, plan)?.product?.priceString;
      const product = findPremiumSubscriptionProduct(storeSubscriptions, plan);
      return getPremiumSubscriptionDisplay(product).price;
    };
    const catalogMessage = catalogError || (hasReleaseConfigRisk ? "Abonelik hizmetine şu anda ulaşılamıyor." : "") || (!catalogLoading && !hasActivePremiumAccess && !storeActive && !priceFor("monthly") && !priceFor("yearly") ? "Abonelik planları şu anda mağazada bulunamadı. Tekrar yüklemeyi dene." : "");
    return <>
      <Stack.Screen options={{ gestureEnabled: !saving, fullScreenGestureEnabled: false }} />
      <PremiumSubscriptionScreen
        selectedPlan={premiumPlan}
        onSelectPlan={plan => { if (!premiumOperation.current) setPremiumPlan(plan); }}
        prices={{ monthly: priceFor("monthly"), yearly: priceFor("yearly") }}
        offerNotes={isAndroidPremiumFlow ? {
          monthly: getPremiumSubscriptionDisplay(findPremiumSubscriptionProduct(storeSubscriptions, "monthly")).note,
          yearly: getPremiumSubscriptionDisplay(findPremiumSubscriptionProduct(storeSubscriptions, "yearly")).note,
        } : {}}
        active={hasActivePremiumAccess}
        premiumUntil={currentUser?.premium_until}
        busy={saving}
        catalogLoading={catalogLoading}
        catalogError={catalogMessage}
        onRetry={() => { setCatalogLoading(true); void loadPremiumDetails(); }}
        canPurchase={profileReady && !hasReleaseConfigRisk}
        canRestore={profileReady}
        storeActive={storeActive}
        purchasePending={purchasePending}
        onClose={() => router.back()}
        onSubscribe={handlePrimaryAction}
        onRestore={handleRestorePurchases}
        onManage={managePremium}
      />
      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => {
          const shouldRedirect =
            isPsychologist && !isPremium && !isRoomDonation;
          const redirectTo = alert.redirectTo;
          setAlert({
            visible: false,
            title: "",
            message: "",
            redirectTo: null,
          });
          if (redirectTo) {
            if (String(redirectTo).startsWith("room:")) {
              const roomId = String(redirectTo).slice(5);
              router.replace({
                pathname: "/rooms/[id]",
                params: { id: roomId },
              });
              return;
            }
            if (redirectTo === "/profile/menu") router.dismissTo(redirectTo);
            else router.replace(redirectTo);
            return;
          }
          if (shouldRedirect) {
            router.replace("/");
          }
        }}
      />
    </>;
  }

  return (
    <SafeAreaView
      style={styles.container}
      edges={["top","left","right"]}
    >
      <StatusBar style="dark" backgroundColor={SURFACE} translucent={false} />

      {currentRole === null ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={PRIMARY} />
        </View>
      ) : null}

      <View style={styles.header}>
        <AppHeader
          title="Ödeme Bilgileri"
          showBack
          onBackPress={() => router.back()}
          backgroundColor={SURFACE}
        />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 20 },
        ]}
      >
        <View style={styles.stepRow}>
          <Text style={styles.stepInactive}>1</Text>
          <View style={styles.stepLine} />
          <Text style={styles.stepActive}>2</Text>
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>
            {isPremium
              ? "ABONELİK ÖZETİ"
              : isRoomDonation
                ? "BAĞIŞ ÖZETİ"
                : "RANDEVU ÖZETİ"}
          </Text>
          <View style={styles.summaryRow}>
            <View style={styles.avatarWrap}>
              {isPremium ? (
                <Image
                  source={premiumSummaryImage}
                  style={styles.avatar}
                  resizeMode="cover"
                />
              ) : showAvatarImage ? (
                <Image source={{ uri: params.avatar }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarInitials}>{avatarInitials}</Text>
                </View>
              )}
            </View>
            <View style={styles.summaryInfo}>
              <Text style={styles.summaryName}>{summaryName}</Text>
              <Text style={styles.summaryRole}>
                {isPremium
                  ? `${premiumMeta.subtitle} • ${premiumDuration} • ${premiumUnitPrice}`
                  : isRoomDonation
                    ? `${selectedDonationPackage?.label || `${donationTokens} Duyu`} • ${params?.hostName || "Moderatör"} için destek`
                    : `${params?.area || "Bireysel Terapi"} • 50 dk`}
              </Text>
            </View>
            <Text style={styles.summaryPrice}>
              {isPremium
                ? premiumStorePrice
                : isRoomDonation
                  ? donationStorePrice
                  : formatMoney(amount)}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.metaGrid}>
            <View style={styles.metaCard}>
              <Ionicons
                name={
                  isPremium || isRoomDonation
                    ? "shield-checkmark-outline"
                    : "calendar-outline"
                }
                size={16}
                color={PRIMARY}
              />
              <Text style={styles.metaLabel}>
                {isPremium
                  ? "Platform"
                  : isRoomDonation
                    ? "Platform"
                    : "Platform"}
              </Text>
              <Text style={styles.metaValue}>{storePlatformLabel}</Text>
            </View>
            <View style={styles.metaCard}>
              <Ionicons
                name={
                  isPremium || isRoomDonation
                    ? Platform.OS === "android"
                      ? "logo-google-playstore"
                      : Platform.OS === "ios"
                        ? "logo-apple-appstore"
                        : "storefront-outline"
                    : "card-outline"
                }
                size={16}
                color={PRIMARY}
              />
              <Text style={styles.metaLabel}>Sağlayıcı</Text>
              <Text style={styles.metaValue}>{storeProviderLabel}</Text>
            </View>
          </View>
        </View>

        <View style={styles.integrationCard}>
          <View style={styles.integrationHeader}>
            <View style={styles.integrationBadge}>
              <Ionicons
                name={
                  Platform.OS === "android"
                    ? "logo-google-playstore"
                    : "logo-apple-appstore"
                }
                size={18}
                color={PRIMARY}
              />
            </View>
            <View style={styles.integrationTextWrap}>
              <Text style={styles.integrationTitle}>{integrationTitle}</Text>
              <Text style={styles.integrationDescription}>
                {integrationDescription}
              </Text>
            </View>
          </View>

          <View style={styles.infoList}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Mevcut durum</Text>
              <Text style={styles.infoValue}>
                {isRoomDonationStoreFlow
                  ? Platform.OS === "android"
                    ? "Google Play aktif"
                    : "App Store aktif"
                  : isAndroidPremiumFlow
                    ? "Google Play aktif"
                    : isIosPremiumFlow
                      ? hasActiveIosPremium
                        ? "App Store aktif"
                        : hasRevenueCatPremium
                          ? "App Store aboneliği bulundu"
                          : "App Store hazır"
                      : "Kapalı"}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>
                {isPremium ? "Ürün" : "Ödeme Yöntemi"}
              </Text>
              <Text style={styles.infoValue}>
                {isPremium
                  ? isIosPremiumFlow
                    ? selectedIosPremiumPackage?.product?.identifier ||
                      "App Store aboneliği"
                    : selectedSubscription?.id || "Google Play aboneliği"
                  : selectedDonationProduct?.id ||
                    getDonationProductId(amount, Platform.OS) ||
                    "Duyu Paketi"}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Platform</Text>
              <Text style={styles.infoValue}>{storePlatformLabel}</Text>
            </View>
            {isPremium ? (
              <>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Abonelik süresi</Text>
                  <Text style={styles.infoValue}>{premiumDuration}</Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Birim fiyat</Text>
                  <Text style={styles.infoValue}>{premiumUnitPrice}</Text>
                </View>
              </>
            ) : null}
          </View>
        </View>

        {isPremium ? (
          <View style={styles.subscriptionNoticeCard}>
            <Text style={styles.subscriptionNoticeTitle}>
              Duyona Premium abonelik bilgisi
            </Text>
            <Text style={styles.subscriptionNoticeText}>
              {premiumMeta.subtitle}: {premiumDuration} boyunca premium erişim
              sunar. Ödeme tutarı {storeProviderLabel} ekranında onaylanır.
            </Text>
            <Text style={styles.subscriptionNoticeHint}>
              Abonelik, dönem bitiminden en az 24 saat önce iptal edilmediği
              sürece {storeProviderLabel} üzerinden otomatik yenilenir.
              Aboneliği istediğin zaman {storeProviderLabel} hesap ayarlarından
              yönetebilir veya iptal edebilirsin.
            </Text>
          </View>
        ) : null}

        {isPremium ? (
          <View style={styles.featuresCard}>
            <Text style={styles.featuresTitle}>
              Premium ile Açılan Özellikler
            </Text>
            <View style={styles.featuresList}>
              {PREMIUM_FEATURES.map((feature) => (
                <View key={feature} style={styles.featureRow}>
                  <Text style={styles.featureText}>{feature}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {hasReleaseConfigRisk ? (
          <View style={styles.warningCard}>
            <View style={styles.warningBadge}>
              <Ionicons name="warning-outline" size={18} color="#B54708" />
            </View>
            <View style={styles.warningTextWrap}>
              <Text style={styles.warningTitle}>
                Release yapılandırması eksik
              </Text>
              <Text style={styles.warningDescription}>
                {releaseConfigMessage}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.totalRow}>
          <View>
            <Text style={styles.totalLabel}>Toplam Tutar</Text>
            <Text style={styles.totalValue}>
              {isPremium
                ? premiumStorePrice
                : isRoomDonationStoreFlow
                  ? donationStorePrice
                  : formatMoney(amount)}
            </Text>
          </View>
          <View style={styles.secureRow}>
            <Ionicons name="lock-closed" size={16} color="#16a34a" />
            <View>
              <Text style={styles.secureText}>GÜVENLİ ÖDEME</Text>
              <Text style={styles.secureSub}>
                {isRoomDonationStoreFlow
                  ? Platform.OS === "android"
                    ? "Google Play satın alma ekranı açılacak"
                    : "App Store satın alma ekranı açılacak"
                  : isAndroidPremiumFlow
                    ? storeConnected
                      ? "Google Play bağlantısı hazır"
                      : "Google Play bağlantısı kuruluyor"
                    : isIosPremiumFlow
                      ? selectedIosPremiumPackage?.product?.priceString
                        ? "App Store bağlantısı hazır"
                        : "App Store ürünleri yükleniyor"
                      : integrationTitle}
              </Text>
            </View>
          </View>
        </View>

        <AppButton
          onPress={handlePrimaryAction}
          disabled={saving || currentRole === null}
          loading={saving}
          size="lg"
          fullWidth
          style={styles.payButton}
          iconLeft={
            <Ionicons
              name={
                isRoomDonationStoreFlow
                  ? Platform.OS === "android"
                    ? "logo-google-playstore"
                    : "logo-apple"
                  : isAndroidPremiumFlow
                    ? "logo-google-playstore"
                    : isIosPremiumFlow
                      ? "logo-apple"
                      : "arrow-back"
              }
            />
          }
        >
          {isRoomDonationStoreFlow
            ? Platform.OS === "android"
              ? "Google Play ile Duyu Al"
              : "App Store ile Duyu Al"
            : isAndroidPremiumFlow
              ? hasActivePremiumAccess
                ? "Aboneliğin Aktif"
                : "Google Play ile Abone Ol"
              : isIosPremiumFlow
                ? hasActivePremiumAccess
                  ? "Aboneliğin Aktif"
                  : "App Store ile Abone Ol"
                  : "Tamam"}
        </AppButton>

        {isPremium ? (
          <View style={styles.footerLinksRow}>
            <TouchableOpacity
              onPress={() =>
                Linking.openURL(APPLE_EULA_URL).catch(() => {
                  router.push("/profile/terms");
                })
              }
              activeOpacity={0.8}
            >
              <Text style={styles.footerLinkText}>
                Kullanım Koşulları (EULA)
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push("/profile/privacy-policy")}
              activeOpacity={0.8}
            >
              <Text style={styles.footerLinkText}>Gizlilik Politikası</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleRestorePurchases}
              activeOpacity={0.8}
            >
              <Text style={styles.footerLinkText}>Geri Yükle</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>

      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => {
          const shouldRedirect =
            isPsychologist && !isPremium && !isRoomDonation;
          const redirectTo = alert.redirectTo;
          setAlert({
            visible: false,
            title: "",
            message: "",
            redirectTo: null,
          });
          if (redirectTo) {
            if (String(redirectTo).startsWith("room:")) {
              const roomId = String(redirectTo).slice(5);
              router.replace({
                pathname: "/rooms/[id]",
                params: { id: roomId },
              });
              return;
            }
            router.replace(redirectTo);
            return;
          }
          if (shouldRedirect) {
            router.replace("/");
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  loadingWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BG,
    zIndex: 20,
  },
  header: {
    backgroundColor: SURFACE,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 40,
  },
  featuresCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: SURFACE,
    padding: 18,
    marginBottom: 14,
  },
  subscriptionNoticeCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: SURFACE,
    padding: 16,
    marginBottom: 14,
    gap: 8,
  },
  subscriptionNoticeTitle: {
    fontSize: 14,
    color: TEXT,
    fontFamily: "Roboto-Bold",
  },
  subscriptionNoticeText: {
    fontSize: 13,
    lineHeight: 20,
    color: "#475467",
    fontFamily: "Roboto-Medium",
  },
  subscriptionNoticeHint: {
    fontSize: 12,
    lineHeight: 18,
    color: MUTED,
    fontFamily: "Roboto-Medium",
  },
  featuresTitle: {
    fontSize: 15,
    color: TEXT,
    fontFamily: "Roboto-Bold",
    marginBottom: 12,
  },
  featuresList: {
    gap: 10,
  },
  featureRow: {
    paddingVertical: 2,
  },
  featureText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: TEXT,
    fontFamily: "Roboto-Medium",
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  stepInactive: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#FFF2EB",
    color: PRIMARY,
    textAlign: "center",
    textAlignVertical: "center",
    fontFamily: "Roboto-Bold",
    lineHeight: 32,
  },
  stepActive: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    color: "#fff",
    textAlign: "center",
    textAlignVertical: "center",
    fontFamily: "Roboto-Bold",
    lineHeight: 32,
  },
  stepLine: {
    height: 2,
    width: 50,
    backgroundColor: "#F4D9CD",
    marginHorizontal: 8,
  },
  summaryCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: SURFACE,
    padding: 18,
    marginBottom: 14,
  },
  summaryTitle: {
    fontSize: 12,
    color: PRIMARY,
    fontFamily: "Roboto-Bold",
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  summaryInfo: {
    flex: 1,
    marginLeft: 10,
    marginRight: 12,
  },
  avatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "#FFF2EB",
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: {
    width: "100%",
    height: "100%",
  },
  avatarFallback: {
    width: "100%",
    height: "100%",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 16,
    color: TEXT,
    fontFamily: "Roboto-Bold",
    letterSpacing: 0.4,
  },
  summaryName: {
    fontSize: 15,
    fontFamily: "Roboto-Bold",
    color: TEXT,
  },
  summaryRole: {
    fontSize: 13,
    color: MUTED,
    fontFamily: "Roboto",
    marginTop: 2,
  },
  summaryPrice: {
    color: PRIMARY,
    fontFamily: "Roboto-Bold",
    fontSize: 15,
  },
  divider: {
    height: 1,
    backgroundColor: BORDER,
    marginVertical: 14,
  },
  metaGrid: {
    flexDirection: "row",
    gap: 10,
  },
  metaCard: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: BORDER,
    padding: 12,
    gap: 4,
  },
  metaLabel: {
    fontSize: 12,
    color: MUTED,
    fontFamily: "Roboto-Medium",
  },
  metaValue: {
    fontSize: 13,
    lineHeight: 18,
    color: TEXT,
    fontFamily: "Roboto-Bold",
  },
  integrationCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: SURFACE,
    padding: 18,
    marginBottom: 14,
  },
  warningCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#FED7AA",
    backgroundColor: "#FFF7ED",
    padding: 16,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  warningBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFEDD5",
    alignItems: "center",
    justifyContent: "center",
  },
  warningTextWrap: {
    flex: 1,
  },
  warningTitle: {
    fontSize: 14,
    color: "#9A3412",
    fontFamily: "Roboto-Bold",
    marginBottom: 4,
  },
  warningDescription: {
    fontSize: 13,
    lineHeight: 20,
    color: "#B45309",
    fontFamily: "Roboto",
  },
  integrationHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  integrationBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFF2EB",
    alignItems: "center",
    justifyContent: "center",
  },
  integrationTextWrap: {
    flex: 1,
    marginLeft: 12,
  },
  integrationTitle: {
    fontSize: 15,
    color: TEXT,
    fontFamily: "Roboto-Bold",
    marginBottom: 4,
  },
  integrationDescription: {
    fontSize: 13,
    lineHeight: 20,
    color: MUTED,
    fontFamily: "Roboto",
  },
  infoList: {
    gap: 10,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  infoLabel: {
    fontSize: 13,
    color: MUTED,
    fontFamily: "Roboto-Medium",
  },
  infoValue: {
    fontSize: 13,
    color: TEXT,
    fontFamily: "Roboto-Bold",
  },
  totalRow: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: SURFACE,
    padding: 18,
    marginBottom: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  totalLabel: {
    fontSize: 12,
    color: MUTED,
    fontFamily: "Roboto",
  },
  totalValue: {
    fontSize: 20,
    color: TEXT,
    fontFamily: "Roboto-Bold",
  },
  secureRow: {
    flexDirection: "row",
    alignItems: "center",
    maxWidth: 140,
  },
  secureText: {
    fontSize: 10,
    color: SUCCESS,
    fontFamily: "Roboto-Bold",
    marginLeft: 6,
  },
  secureSub: {
    fontSize: 10,
    color: "#98A2B3",
    fontFamily: "Roboto",
    marginLeft: 6,
  },
  payButton: {
    marginTop: 4,
  },
  footerLinksRow: {
    marginTop: 16,
    marginBottom: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  footerLinkText: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 18,
    color: MUTED,
    fontFamily: "Roboto-Medium",
    textDecorationLine: "underline",
  },
  modalContainer: {
    flex: 1,
    backgroundColor: BG,
  },
  modalHeader: {
    backgroundColor: SURFACE,
  },
  webLoading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: SURFACE,
  },
  webLoadingText: {
    marginTop: 12,
    fontSize: 14,
    color: MUTED,
    fontFamily: "Roboto-Medium",
  },
  statusOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(31,41,55,0.44)",
    alignItems: "center",
    justifyContent: "center",
  },
  statusOverlayStandalone: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(31,41,55,0.44)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 40,
  },
  statusOverlayText: {
    marginTop: 12,
    color: "#fff",
    fontSize: 14,
    fontFamily: "Roboto-Bold",
  },
});
