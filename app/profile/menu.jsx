import { Ionicons, MaterialCommunityIcons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { useFocusEffect } from "../src/lib/safeNavigation";
import {
  Alert,
  Linking,
  Modal,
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
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";
import { clearAppQueryCache } from "../src/lib/queryClient";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import {
  getRevenueCatCustomerInfo,
  hasActiveRevenueCatEntitlement,
  syncPremiumWithServer,
} from "../src/services/revenueCatService";
import { unregisterPushToken } from "../src/services/pushNotifications";

const PRIMARY = "#A34A38";
const PENDING_TAB_KEY = "@duyona_pending_tab_redirect";
const APPLE_EULA_URL =
  "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/";
const IOS_MARKETPLACE_DISABLED = Platform.OS === "ios";

const PREMIUM_FEATURES = [
  { icon: "visibility-off", label: "Rumuz ile anonim paylaşım" },
  { icon: "diamond", label: "Profilinde premium rozeti" },
  { icon: "groups", label: "Grup odalarında rumuzla katılım" },
];

const SETTINGS_SECTIONS = [
  {
    title: "Hesabım",
    items: [
      { icon: "person", label: "Profil Bilgileri", route: "/profile/edit" },
      { icon: "mail", label: "E-posta ve Şifre", route: "/profile/account" },
      {
        icon: "health-and-safety",
        label: "Terapi Merkezi",
        tabTarget: "Reels",
        serviceRelated: true,
      },
      {
        icon: "event",
        label: "Randevularım",
        route: "/appointment/list",
        serviceRelated: true,
      },
      {
        icon: "receipt-long",
        label: "İptal Süreçlerim",
        route: "/profile/cancellation-processes",
        serviceRelated: true,
      },
      {
        icon: "notifications",
        label: "Bildirim Ayarları",
        route: "/profile/notification-settings",
      },
    ],
  },
  {
    title: "Bağlantılar",
    items: [
      {
        icon: "person-add",
        label: "Yakın Arkadaşlar",
        route: "/profile/close-friends",
      },
    ],
  },
  {
    title: "İçeriklerim",
    items: [
      {
        icon: "bookmark",
        label: "Kaydedilen Gönderiler",
        route: "/profile/saved-posts",
      },
      { icon: "archive", label: "Arşiv", route: "/profile/archived-posts" },
      {
        icon: "event-seat",
        label: "Oda Rezervasyonlarım",
        route: "/rooms/my-reservations",
      },
      {
        icon: "star",
        label: "Favori Masa Yöneticileri",
        route: "/profile/favorite-managers",
      },
    ],
  },
  {
    title: "Oyunlar ve Araçlar",
    items: [
      { icon: "leaf", iconSet: "mci", label: "Son Yaprak", route: "/profile/son-yaprak" },
      { icon: "snake", iconSet: "mci", label: "Yılan", route: "/profile/snake" },
      { icon: "apps-outline", iconSet: "ion", label: "2048", route: "/profile/game-2048" },
      { icon: "grid-outline", iconSet: "ion", label: "Sudoku", route: "/sudoku" },
    ],
  },
  {
    title: "Gizlilik ve Güvenlik",
    items: [
      { icon: "lock", label: "Gizlilik Tercihleri", route: "/profile/privacy" },
      {
        icon: "block",
        label: "Engellenen Kişiler",
        route: "/profile/blocked-users",
      },
      {
        icon: "person-remove",
        label: "Hesabı Sil",
        route: "/profile/delete-account",
        danger: true,
      },
    ],
  },
  {
    title: "Destek ve Bilgi",
    items: [
      { icon: "help", label: "Yardım Merkezi", route: "/profile/help-center" },
      {
        icon: "description",
        label: "Kullanım Koşulları",
        route: "/profile/terms",
      },
      { icon: "info", label: "Hakkımızda", route: "/profile/about" },
    ],
  },
];

async function logout() {
  try {
    await apiClient.post("/logout");
  } catch {
    // ignore
  }

  await unregisterPushToken();
  await AsyncStorage.multiRemove([
    "token",
    "access_token",
    "refresh_token",
    "user",
  ]);
  clearAppQueryCache();
  router.replace("/login");
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState("yearly");
  const { data: profile, refetch: refetchProfile } = useProfileQuery();
  const [iosStorePremium, setIosStorePremium] = useState(false);

  // Satin alma/geri yukleme sonrasi menuye donunce abonelik durumu guncel olsun
  // (profil onbellegi 10 dk tutuluyordu, "Abone Ol" bir sure daha gorunuyordu).
  useFocusEffect(
    useCallback(() => {
      refetchProfile?.();
      if (Platform.OS === "ios") {
        // iOS aboneligi App Store/RevenueCat'te; sunucuya yansimamissa esitle.
        getRevenueCatCustomerInfo()
          .then(async (info) => {
            const active = hasActiveRevenueCatEntitlement(info);
            setIosStorePremium(Boolean(active));
            if (active) {
              const synced = await syncPremiumWithServer();
              if (synced?.is_premium) refetchProfile?.();
            }
          })
          .catch(() => {});
      }
      return undefined;
    }, [refetchProfile]),
  );
  const role = profile?.role || "user";
  const isPremiumActive =
    (Boolean(profile?.is_premium) &&
      (!profile?.premium_until ||
        new Date(profile.premium_until).getTime() > Date.now())) ||
    (Platform.OS === "ios" && iosStorePremium);

  const premiumUntilLabel = (() => {
    if (!profile?.premium_until) return "";
    const d = new Date(profile.premium_until);
    if (Number.isNaN(d.getTime())) return "";
    try {
      return d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
    } catch {
      return "";
    }
  })();

  const openSubscriptionManagement = async () => {
    const url =
      Platform.OS === "android"
        ? "https://play.google.com/store/account/subscriptions"
        : "https://apps.apple.com/account/subscriptions";

    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Açılamadı", "Abonelik yönetim ekranı şu anda açılamadı.");
    }
  };

  const settingsSections = SETTINGS_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(
      (item) =>
        !item?.serviceRelated &&
        !(IOS_MARKETPLACE_DISABLED && item?.tabTarget === "Reels"),
    ),
  })).filter((section) => section.items.length > 0);

  if (role !== "psychologist") {
    // already added to the main account group for a simpler hierarchy
  }

  if (role === "psychologist") {
    settingsSections.splice(1, 0, {
      title: "Psikolog Paneli",
      items: [
        {
          icon: "calendar-month",
          label: "Takvimim & Randevular",
          route: { pathname: "/psychologist/calendar" },
          serviceRelated: true,
        },
        {
          icon: "today",
          label: "Çalışma Günlerim",
          route: { pathname: "/profile/working-days" },
          serviceRelated: true,
        },
        {
          icon: "schedule",
          label: "Çalışma Saatlerim",
          route: { pathname: "/profile/working-hours" },
          serviceRelated: true,
        },
        {
          icon: "block",
          label: "Otomatik Dolu Saatler",
          route: { pathname: "/profile/blocked-hours" },
          serviceRelated: true,
        },
        {
          icon: "payments",
          label: "Ücretlendirmem",
          route: { pathname: "/profile/pricing" },
          serviceRelated: true,
        },
        {
          icon: "history",
          label: "Seans Geçmişi",
          route: { pathname: "/profile/session-history" },
          serviceRelated: true,
        },
        {
          icon: "description",
          label: "Notlar",
          route: { pathname: "/profile/client-notes" },
          serviceRelated: true,
        },
        {
          icon: "groups",
          label: "Danışan Listesi",
          route: { pathname: "/profile/clients" },
          serviceRelated: true,
        },
        {
          icon: "star-rate",
          label: "Değerlendirmeler",
          route: {
            pathname: "/appointment/reviews",
            params: {
              id: String(profile?.id || ""),
              name: String(profile?.full_name || profile?.name || "Uzman"),
            },
          },
          serviceRelated: true,
        },
        {
          icon: "account-balance-wallet",
          label: "Ödemeler ve Kazançlar",
          route: { pathname: "/profile/earnings" },
          serviceRelated: true,
        },
        {
          icon: "format-quote",
          label: "Günün Sözleri",
          route: { pathname: "/profile/daily-quote" },
        },
      ].filter((item) => !item.serviceRelated),
    });
  }

  const openItem = (item) => {
    if (item?.tabTarget) {
      AsyncStorage.setItem(PENDING_TAB_KEY, String(item.tabTarget)).catch(
        () => {},
      );
      router.back();
      return;
    }
    if (!item?.route) return;
    router.push(item.route);
  };

  const handleLogout = async () => {
    if (logoutLoading) return;
    setLogoutLoading(true);
    try {
      await logout();
    } finally {
      setLogoutLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <View style={styles.headerShell}>
        <AppHeader title="Ayarlar" showBack onBackPress={() => router.back()} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, styles.premiumSectionTitle]}>
            PREMIUM
          </Text>
          <TouchableOpacity
            style={[
              styles.premiumCard,
              isPremiumActive && styles.premiumCardActive,
            ]}
            activeOpacity={0.88}
            onPress={() => setShowPremiumModal(true)}
          >
            <View style={styles.premiumCardLeft}>
              <View
                style={[
                  styles.premiumIconBox,
                  isPremiumActive && styles.premiumIconBoxActive,
                ]}
              >
                <MaterialIcons name="diamond" size={18} color="#fff" />
              </View>
              <View style={styles.premiumCopy}>
                <Text
                  style={[
                    styles.premiumRowLabel,
                    isPremiumActive && styles.premiumRowLabelActive,
                  ]}
                >
                  {isPremiumActive ? "Abonesin" : "Abone Ol"}
                </Text>
                <Text
                  style={[
                    styles.premiumCardSub,
                    isPremiumActive && styles.premiumCardSubActive,
                  ]}
                >
                  {isPremiumActive
                    ? premiumUntilLabel
                      ? `Ayrıcalıkların açık · ${premiumUntilLabel} tarihine kadar`
                      : "Ayrıcalıkların açık durumda."
                    : "Daha fazla araç ve sınırsız deneyim."}
                </Text>
              </View>
            </View>
            {isPremiumActive ? (
              <View
                style={[
                  styles.premiumActiveBadge,
                  styles.premiumActiveBadgeGreen,
                ]}
              >
                <Text
                  style={[
                    styles.premiumActiveText,
                    styles.premiumActiveTextGreen,
                  ]}
                >
                  Aktif
                </Text>
              </View>
            ) : (
              <Ionicons name="chevron-forward" size={18} color={PRIMARY} />
            )}
          </TouchableOpacity>
        </View>

        {settingsSections.map((section) => (
          <View key={section.title} style={styles.sectionWrap}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.group}>
              {section.items.map((item, index) => (
                <View key={item.label}>
                  <TouchableOpacity
                    style={styles.row}
                    onPress={() => openItem(item)}
                    activeOpacity={0.85}
                  >
                    <View style={styles.rowLeft}>
                      <View
                        style={[
                          styles.iconBox,
                          item.danger && styles.iconBoxDanger,
                        ]}
                      >
                        {item.iconSet === "mci" ? (
                          <MaterialCommunityIcons
                            name={item.icon}
                            size={19}
                            color={item.danger ? "#F43F5E" : PRIMARY}
                          />
                        ) : item.iconSet === "ion" ? (
                          <Ionicons
                            name={item.icon}
                            size={18}
                            color={item.danger ? "#F43F5E" : PRIMARY}
                          />
                        ) : (
                          <MaterialIcons
                            name={item.icon}
                            size={18}
                            color={item.danger ? "#F43F5E" : PRIMARY}
                          />
                        )}
                      </View>
                      <View style={styles.rowCopy}>
                        <Text
                          style={[
                            styles.rowLabel,
                            item.danger && styles.rowLabelDanger,
                          ]}
                        >
                          {item.label}
                        </Text>
                        {item.sub ? (
                          <Text style={styles.rowSubInline}>{item.sub}</Text>
                        ) : null}
                      </View>
                    </View>
                    {item.sub ? null : (
                      <Ionicons
                        name="chevron-forward"
                        size={17}
                        color="#A0A8B8"
                      />
                    )}
                  </TouchableOpacity>
                  {index < section.items.length - 1 ? (
                    <View style={styles.divider} />
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        ))}

        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={() => setShowLogoutModal(true)}
        >
          <Ionicons name="log-out-outline" size={18} color="#F43F5E" />
          <Text style={styles.logoutText}>Çıkış Yap</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal
        transparent
        visible={showLogoutModal}
        animationType="fade"
        onRequestClose={() => setShowLogoutModal(false)}
      >
        <View style={styles.logoutOverlay}>
          <View style={styles.logoutCard}>
            <View style={styles.logoutIconWrap}>
              <MaterialIcons name="logout" size={26} color="#F43F5E" />
            </View>
            <Text style={styles.logoutTitle}>Çıkış yapmak istiyor musun?</Text>
            <Text style={styles.logoutDesc}>
              Hesabından çıkarsan tekrar giriş yapman gerekir.
            </Text>
            <TouchableOpacity
              style={[
                styles.logoutConfirmBtn,
                logoutLoading && styles.logoutConfirmBtnDisabled,
              ]}
              onPress={handleLogout}
              disabled={logoutLoading}
            >
              <Text style={styles.logoutConfirmText}>
                {logoutLoading ? "Çıkış Yapılıyor..." : "Evet, Çıkış Yap"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.logoutCancelBtn,
                logoutLoading && styles.logoutCancelBtnDisabled,
              ]}
              onPress={() => setShowLogoutModal(false)}
              disabled={logoutLoading}
            >
              <Text style={styles.logoutCancelText}>Vazgeç</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showPremiumModal}
        animationType="slide"
        onRequestClose={() => setShowPremiumModal(false)}
      >
        <SafeAreaView
          style={[styles.premiumScreen, { paddingTop: Math.max(insets.top, 24) }]}
          edges={["left", "right", "bottom"]}
        >
          <View style={styles.premiumHeaderShell}>
            <AppHeader
              title="Abone Ol"
              subtitle="Premium ayrıcalıkları aç"
              showBack
              onBackPress={() => setShowPremiumModal(false)}
              centerTitle={false}
              bordered
              backgroundColor="#FFFFFF"
            />
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.premiumContent,
              { paddingBottom: Math.max(insets.bottom, 16) + 24 },
            ]}
          >
            <View style={styles.premiumIntroCard}>
              <View style={styles.premiumDiamondBox}>
                <MaterialIcons name="diamond" size={24} color={PRIMARY} />
              </View>
              <View style={styles.premiumIntroCopy}>
                <Text style={styles.premiumHeaderTitle}>Daha fazlasını aç</Text>
                <Text style={styles.premiumHeaderSub}>
                  Özel topluluk odaları ve gelişmiş araçlarla deneyimini
                  genişlet.
                </Text>
              </View>
            </View>

            <View style={styles.premiumBody}>
              {isPremiumActive ? (
                <View style={styles.activePremiumNotice}>
                  <MaterialIcons name="verified" size={18} color={PRIMARY} />
                  <Text style={styles.activePremiumNoticeText}>
                    Premium aboneliğin aktif
                    {premiumUntilLabel ? ` (${premiumUntilLabel} tarihine kadar)` : ""}.
                    Aboneliğini şimdi iptal etsen bile süre bitene kadar
                    ayrıcalıkları kullanmaya devam edersin.
                  </Text>
                </View>
              ) : null}

              {PREMIUM_FEATURES.map((feature) => (
                <View key={feature.label} style={styles.featureRow}>
                  <Text style={styles.featureLabel}>{feature.label}</Text>
                </View>
              ))}

              <View style={styles.planList}>
                <TouchableOpacity
                  style={[
                    styles.planCard,
                    selectedPlan === "monthly" && styles.planCardActive,
                  ]}
                  onPress={() => setSelectedPlan("monthly")}
                  activeOpacity={0.9}
                >
                  <View style={styles.planCopy}>
                    <Text style={styles.planName}>Aylık Paket</Text>
                    <Text style={styles.planDesc}>
                      1 ay süreli, iptal edilmezse otomatik yenilenir
                    </Text>
                  </View>
                  <View style={styles.planPriceBlock}>
                    <Text style={styles.planPrice}>₺99,00</Text>
                    <Text style={styles.planPeriod}>₺99,00 / ay</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.planCard,
                    selectedPlan === "yearly" && styles.planCardActive,
                  ]}
                  onPress={() => setSelectedPlan("yearly")}
                  activeOpacity={0.9}
                >
                  <View style={styles.popularBadge}>
                    <Text style={styles.popularText}>POPÜLER</Text>
                  </View>
                  <View style={styles.planCopy}>
                    <Text style={styles.planName}>Yıllık Paket</Text>
                    <Text style={[styles.planDesc, styles.planDescHighlight]}>
                      1 yıl süreli, aylık karşılığı ₺83,25
                    </Text>
                  </View>
                  <View style={styles.planPriceBlock}>
                    <Text style={styles.planOldPrice}>₺1188</Text>
                    <Text style={styles.planPrice}>₺999</Text>
                    <Text style={styles.planPeriod}>₺999 / yıl</Text>
                  </View>
                </TouchableOpacity>
              </View>

              <View style={styles.subscriptionDisclosureCard}>
                <Text style={styles.subscriptionDisclosureTitle}>
                  Duyona Premium Abonelik Bilgisi
                </Text>
                <Text style={styles.subscriptionDisclosureText}>
                  Duyona Premium Aylık: 1 aylık erişim sağlar, fiyatı ₺99,00'dır
                  ve dönem sonunda otomatik yenilenir.
                </Text>
                <Text style={styles.subscriptionDisclosureText}>
                  Duyona Premium Yıllık: 1 yıllık erişim sağlar, fiyatı ₺999,00
                  olup aylık karşılığı ₺83,25'tir.
                </Text>
                <Text style={styles.subscriptionDisclosureHint}>
                  Abonelikler iptal edilmediği sürece App Store veya Google Play
                  üzerinden otomatik yenilenir.
                </Text>
              </View>

              <TouchableOpacity
                style={[
                  styles.subscribeBtn,
                  isPremiumActive && styles.subscribeBtnDisabled,
                ]}
                disabled={isPremiumActive}
                onPress={() => {
                  setShowPremiumModal(false);
                  router.push({
                    pathname: "/appointment/payment",
                    params: {
                      type: "premium",
                      plan: selectedPlan,
                    },
                  });
                }}
              >
                <Text style={styles.subscribeBtnText}>
                  {isPremiumActive ? "Aboneliğin Aktif" : "Abone Ol"}
                </Text>
              </TouchableOpacity>

              {isPremiumActive ? (
                <TouchableOpacity
                  style={styles.cancelPremiumBtn}
                  onPress={openSubscriptionManagement}
                >
                  <MaterialIcons name="cancel" size={18} color="#15803D" />
                  <Text style={styles.cancelPremiumText}>
                    Aboneliğimi İptal Et
                  </Text>
                  <MaterialIcons name="open-in-new" size={16} color="#15803D" />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={styles.cancelPremiumBtn}
                  onPress={() => setShowPremiumModal(false)}
                >
                  <Text style={styles.cancelPremiumText}>Şimdilik Vazgeç</Text>
                </TouchableOpacity>
              )}

              {!isPremiumActive ? (
                <TouchableOpacity
                  style={styles.restoreBtn}
                  activeOpacity={0.8}
                  onPress={() => {
                    setShowPremiumModal(false);
                    router.push({
                      pathname: "/appointment/payment",
                      params: { type: "premium", plan: selectedPlan, restore: "1" },
                    });
                  }}
                >
                  <Text style={styles.restoreBtnText}>Satın Alımları Geri Yükle</Text>
                </TouchableOpacity>
              ) : null}

              <View style={styles.footerLinks}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    setShowPremiumModal(false);
                    Linking.openURL(APPLE_EULA_URL).catch(() => {
                      router.push("/profile/terms");
                    });
                  }}
                >
                  <Text style={styles.footerLink}>
                    Kullanım Koşulları (EULA)
                  </Text>
                </TouchableOpacity>
                <Text style={styles.footerDot}>•</Text>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    setShowPremiumModal(false);
                    router.push("/profile/privacy-policy");
                  }}
                >
                  <Text style={styles.footerLink}>Gizlilik Politikası</Text>
                </TouchableOpacity>
                <Text style={styles.footerDot}>•</Text>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    setShowPremiumModal(false);
                    router.push({
                      pathname: "/appointment/payment",
                      params: {
                        type: "premium",
                        plan: selectedPlan,
                        restore: "1",
                      },
                    });
                  }}
                >
                  <Text style={styles.footerLink}>Geri Yükle</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  headerShell: {
    paddingTop: 0,
    paddingBottom: 0,
    backgroundColor: "#FFFFFF",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#D8DDE7",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#121826",
  },
  headerPill: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 48,
  },
  sectionWrap: {
    marginTop: 10,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#98A2B3",
    letterSpacing: 1,
    marginBottom: 9,
    marginLeft: 4,
  },
  premiumSectionTitle: {
    color: PRIMARY,
  },
  group: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  premiumCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#F4D6C8",
    backgroundColor: "#FFF9F5",
    paddingHorizontal: 16,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  premiumCardActive: {
    borderColor: "#BBF7D0",
    backgroundColor: "#ECFDF3",
  },
  premiumCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  premiumCopy: {
    flex: 1,
    gap: 3,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 15,
    paddingVertical: 14,
    justifyContent: "space-between",
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  rowCopy: {
    flex: 1,
    gap: 3,
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F4F7",
    marginLeft: 58,
    marginRight: 15,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#FFF4ED",
    alignItems: "center",
    justifyContent: "center",
  },
  premiumIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  premiumIconBoxActive: {
    backgroundColor: "#22C55E",
  },
  premiumActiveBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#FDECDD",
  },
  premiumActiveText: {
    fontSize: 11,
    fontWeight: "800",
    color: PRIMARY,
  },
  premiumActiveBadgeGreen: {
    backgroundColor: "#DCFCE7",
  },
  premiumActiveTextGreen: {
    color: "#15803D",
  },
  premiumCardSub: {
    fontSize: 12,
    color: "#8B95A7",
  },
  premiumCardSubActive: {
    color: "#4B5563",
  },
  iconBoxDanger: {
    backgroundColor: "#FFF1F2",
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: "#222B38",
  },
  premiumRowLabel: {
    fontSize: 15,
    fontWeight: "800",
    color: PRIMARY,
  },
  premiumRowLabelActive: {
    color: "#15803D",
  },
  rowLabelDanger: {
    color: "#F43F5E",
  },
  rowSubInline: {
    fontSize: 13,
    color: "#98A2B3",
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    borderRadius: 18,
    backgroundColor: "#FFF1F2",
    marginTop: 24,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#F43F5E",
  },
  logoutOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.5)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  logoutCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 28,
    padding: 28,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 10,
  },
  logoutIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "#FFF1F2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  logoutTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
    marginBottom: 8,
  },
  logoutDesc: {
    fontSize: 12,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  logoutConfirmBtn: {
    width: "100%",
    paddingVertical: 16,
    backgroundColor: PRIMARY,
    borderRadius: 18,
    alignItems: "center",
    marginBottom: 10,
  },
  logoutConfirmBtnDisabled: {
    opacity: 0.7,
  },
  logoutConfirmText: {
    color: "white",
    fontSize: 15,
    fontWeight: "800",
  },
  logoutCancelBtn: {
    width: "100%",
    paddingVertical: 14,
    alignItems: "center",
  },
  logoutCancelBtnDisabled: {
    opacity: 0.55,
  },
  logoutCancelText: {
    fontSize: 14,
    color: "#94A3B8",
    fontWeight: "600",
  },
  premiumScreen: {
    flex: 1,
    backgroundColor: "#fff",
  },
  premiumHeaderShell: {
    paddingTop: Platform.OS === "android" ? 0 : 6,
    paddingBottom: 0,
    backgroundColor: "#FFFFFF",
  },
  premiumContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
  premiumIntroCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E8EDF3",
    backgroundColor: "#FFFFFF",
    padding: 18,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  premiumDiamondBox: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: `${PRIMARY}12`,
    alignItems: "center",
    justifyContent: "center",
  },
  premiumIntroCopy: {
    flex: 1,
  },
  premiumHeaderTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#111827",
  },
  premiumHeaderSub: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 20,
    color: "#6B7280",
  },
  premiumBody: {
    paddingTop: 16,
  },
  activePremiumNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: `${PRIMARY}10`,
    borderWidth: 1,
    borderColor: `${PRIMARY}24`,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 18,
  },
  activePremiumNoticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "700",
    color: "#4B5563",
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EEF2F6",
    marginBottom: 10,
  },
  featureIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: `${PRIMARY}12`,
    alignItems: "center",
    justifyContent: "center",
  },
  featureLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: "#1E293B",
  },
  planList: {
    gap: 12,
    marginTop: 24,
    marginBottom: 24,
  },
  planCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 20,
    paddingVertical: 18,
    paddingLeft: 18,
    paddingRight: 32,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    position: "relative",
  },
  planCardActive: {
    borderColor: PRIMARY,
    backgroundColor: `${PRIMARY}0D`,
  },
  planCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 120,
  },
  planName: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 4,
  },
  planDesc: {
    fontSize: 13,
    color: "#94A3B8",
  },
  planDescHighlight: {
    color: PRIMARY,
    fontWeight: "700",
  },
  planPriceBlock: {
    position: "absolute",
    right: 16,
    top: 0,
    bottom: 0,
    alignItems: "flex-end",
    justifyContent: "center",
    width: 100,
    maxWidth: 100,
    flexShrink: 0,
  },
  planOldPrice: {
    fontSize: 12,
    color: "#94A3B8",
    textDecorationLine: "line-through",
    marginBottom: 3,
    fontWeight: "700",
  },
  planPrice: {
    width: "100%",
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "right",
  },
  planPeriod: {
    width: "100%",
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 2,
    textAlign: "right",
  },
  subscriptionDisclosureCard: {
    marginTop: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EEF2F6",
    backgroundColor: "#FFFFFF",
    padding: 14,
    gap: 8,
  },
  subscriptionDisclosureTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  subscriptionDisclosureText: {
    fontSize: 13,
    lineHeight: 20,
    color: "#475467",
    fontWeight: "500",
  },
  subscriptionDisclosureHint: {
    fontSize: 12,
    lineHeight: 18,
    color: "#667085",
    fontWeight: "600",
  },
  popularBadge: {
    position: "absolute",
    top: -10,
    left: 16,
    backgroundColor: PRIMARY,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  popularText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 0.6,
  },
  subscribeBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  subscribeBtnDisabled: {
    opacity: 0.65,
  },
  subscribeBtnText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#fff",
  },
  cancelPremiumBtn: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    alignItems: "center",
    paddingVertical: 18,
  },
  cancelPremiumText: {
    color: "#15803D",
    fontWeight: "700",
    fontSize: 14,
  },
  restoreBtn: { alignSelf: "center", paddingVertical: 10, paddingHorizontal: 14, marginTop: 4 },
  restoreBtnText: { fontSize: 13, fontWeight: "700", color: PRIMARY, textDecorationLine: "underline" },
  footerLinks: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  footerLink: {
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "500",
  },
  footerDot: {
    color: "#CBD5E1",
    fontSize: 12,
  },
});
