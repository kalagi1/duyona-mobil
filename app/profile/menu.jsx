import { CLOSE_FRIENDS } from "../src/theme/closeFriends";
import { Ionicons, MaterialCommunityIcons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import Constants from "expo-constants";
import { StatusBar, setStatusBarStyle } from "expo-status-bar";
import AvatarWithFallback from "../components/AvatarWithFallback";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import { useCallback, useState } from "react";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import PremiumSubscriptionScreen from "../components/PremiumSubscriptionScreen";
import { isPremiumActive as hasPremiumProfile } from "../components/PremiumBadge";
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
const SETTINGS_BG = "#FAF8F5";
const SETTING_DETAILS = {
  "/profile/edit": "Adın, fotoğrafın ve kendinden bahsettiklerin",
  "/profile/account": "Giriş bilgilerini yönet",
  "/profile/notification-settings": "Nelerden haberdar olacağını seç",
};
const SETTING_ICONS = { person: "person-outline", mail: "key-outline", notifications: "notifications-outline", "person-add": "people-outline", bookmark: "bookmark-outline", archive: "archive-outline", "event-seat": "ticket-outline", star: "star-outline", lock: "shield-checkmark-outline", block: "ban-outline", "person-remove": "person-remove-outline", help: "help-buoy-outline", description: "document-text-outline", info: "information-circle-outline" };
const PENDING_TAB_KEY = "@duyona_pending_tab_redirect";
const IOS_MARKETPLACE_DISABLED = Platform.OS === "ios";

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
        accent: CLOSE_FRIENDS.primary,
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
      { icon: "archive", label: "Hikâye arşivi", route: "/story/archive" },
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
      setStatusBarStyle("dark");
      refetchProfile?.();
      if (Platform.OS === "ios") {
        // iOS aboneligi App Store/RevenueCat'te; sunucuya yansimamissa esitle.
        getRevenueCatCustomerInfo({ refresh: true })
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
  const isPremiumActive = hasPremiumProfile(profile) || (Platform.OS === "ios" && iosStorePremium);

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
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <StatusBar style="dark" backgroundColor={SETTINGS_BG} />
      <View style={styles.headerShell}>
        <AppHeader title="Ayarlar" showBack onBackPress={() => router.back()} backgroundColor={SETTINGS_BG} transparent />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
      >
        <Text style={styles.intro}>Duyona deneyimini kendine göre düzenle.</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Profil bilgilerini düzenle"
          onPress={() => router.push("/profile/edit")}
          activeOpacity={0.75}
          style={styles.accountCard}
        >
          <AvatarWithFallback
            uri={resolveMediaUrl(profile?.profile_image || profile?.avatar_url)}
            label={profile?.name || profile?.full_name || "Hesabım"}
            style={styles.accountAvatar}
            fallbackStyle={styles.accountAvatarFallback}
          />
          <View style={styles.accountCopy}>
            <Text style={styles.accountName} numberOfLines={1}>{profile?.name || profile?.full_name || "Hesabım"}</Text>
            <Text style={styles.accountUsername} numberOfLines={1}>
              {profile?.username ? `@${String(profile.username).replace(/^@+/, "")}` : "Profilini kişiselleştir"}
            </Text>
            <Text style={styles.accountEdit}>Profili düzenle</Text>
          </View>
          <View style={styles.accountEditIcon}><Ionicons name="create-outline" size={18} color={PRIMARY} /></View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.premiumCard}
          activeOpacity={0.88}
          accessibilityRole="button"
          accessibilityLabel={isPremiumActive ? "Aktif Premium aboneliğini görüntüle" : "Duyona Premium avantajlarını keşfet"}
          onPress={() => setShowPremiumModal(true)}
        >
          <View style={styles.premiumDecoration} pointerEvents="none" accessible={false} />
          <View style={styles.premiumTop}>
            <View style={styles.premiumIconBox}><Ionicons name="diamond-outline" size={21} color="#F4D8C5" /></View>
            <Text style={styles.premiumRowLabel}>Duyona Premium</Text>
            {isPremiumActive ? <View style={styles.premiumActiveBadge}><Text style={styles.premiumActiveText}>Aktif</Text></View> : null}
          </View>
          <Text style={styles.premiumCardSub}>
            {isPremiumActive
              ? premiumUntilLabel ? `Ayrıcalıkların ${premiumUntilLabel} tarihine kadar açık.` : "Premium ayrıcalıkların seni bekliyor."
              : "Kendine daha fazla alan aç. Ayrıcalıklarını keşfet."}
          </Text>
          <View style={styles.premiumBottom}>
            <Text style={styles.premiumAction}>{isPremiumActive ? "Aboneliğini görüntüle" : "Premium’u keşfet"}</Text>
            <Ionicons name="arrow-forward" size={17} color="#FFF6EF" />
          </View>
        </TouchableOpacity>

        {settingsSections.map((section) => (
          <View key={section.title} style={styles.sectionWrap}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.group}>
              {section.items.map((item, index) => (
                <View key={item.label}>
                  <TouchableOpacity
                    style={styles.row}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    onPress={() => openItem(item)}
                    activeOpacity={0.65}
                  >
                    <View style={[
                      styles.iconBox,
                      item.danger && styles.iconBoxDanger,
                      item.accent && { backgroundColor: CLOSE_FRIENDS.soft },
                    ]}>
                      {SETTING_ICONS[item.icon] ? (
                        <Ionicons name={SETTING_ICONS[item.icon]} size={20} color={item.danger ? "#B64949" : item.accent || PRIMARY} />
                      ) : item.iconSet === "mci" ? (
                        <MaterialCommunityIcons name={item.icon} size={20} color={PRIMARY} />
                      ) : item.iconSet === "ion" ? (
                        <Ionicons name={item.icon} size={20} color={PRIMARY} />
                      ) : (
                        <MaterialIcons name={item.icon} size={20} color={PRIMARY} />
                      )}
                    </View>
                    <View style={styles.rowCopy}>
                      <Text style={[styles.rowLabel, item.danger && styles.rowLabelDanger]}>{item.label}</Text>
                      {SETTING_DETAILS[item.route] || item.sub ? <Text style={styles.rowSubInline}>{SETTING_DETAILS[item.route] || item.sub}</Text> : null}
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="#B5AAA1" />
                  </TouchableOpacity>
                  {index < section.items.length - 1 ? <View style={styles.divider} /> : null}
                </View>
              ))}
            </View>
          </View>
        ))}

        <TouchableOpacity
          style={styles.logoutBtn}
          accessibilityRole="button"
          accessibilityLabel="Çıkış Yap"
          onPress={() => setShowLogoutModal(true)}
          activeOpacity={0.65}
        >
          <Ionicons name="log-out-outline" size={20} color="#B64949" />
          <Text style={styles.logoutText}>Çıkış Yap</Text>
          <Ionicons name="chevron-forward" size={16} color="#C3A3A0" />
        </TouchableOpacity>
        <View style={styles.footer}>
          <Text style={styles.footerBrand}>Duyona</Text>
          {Constants.expoConfig?.version ? <Text style={styles.footerVersion}>Sürüm {Constants.expoConfig.version}</Text> : null}
        </View>
      </ScrollView>

      <Modal
        transparent
        visible={showLogoutModal}
        animationType="slide"
        onRequestClose={() => setShowLogoutModal(false)}
      >
        <View style={styles.logoutOverlay}>
          <View style={[styles.logoutCard, { paddingBottom: Math.max(insets.bottom, 20) + 16 }]}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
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

      <Modal visible={showPremiumModal} animationType="slide" onRequestClose={() => setShowPremiumModal(false)}>
        <PremiumSubscriptionScreen
          preview
          active={isPremiumActive}
          premiumUntil={profile?.premium_until}
          selectedPlan={selectedPlan}
          onSelectPlan={setSelectedPlan}
          onClose={() => setShowPremiumModal(false)}
          onManage={openSubscriptionManagement}
          onOpenPrivacy={() => { setShowPremiumModal(false); router.push("/profile/privacy-policy"); }}
          onSubscribe={() => {
            setShowPremiumModal(false);
            router.push({ pathname: "/appointment/payment", params: { type: "premium", plan: selectedPlan } });
          }}
          onRestore={() => {
            setShowPremiumModal(false);
            router.push({ pathname: "/appointment/payment", params: { type: "premium", plan: selectedPlan, restore: "1" } });
          }}
        />
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: SETTINGS_BG },
  headerShell: { backgroundColor: SETTINGS_BG },
  content: { width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 20, paddingTop: 8 },
  intro: { fontSize: 13, lineHeight: 20, color: "#7E7065", marginBottom: 20, marginLeft: 2 },
  accountCard: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: "#FFFFFF", borderRadius: 22, padding: 16, borderWidth: 1, borderColor: "#EEE8E1" },
  accountAvatar: { width: 56, height: 56, borderRadius: 28, flexShrink: 0 },
  accountAvatarFallback: { backgroundColor: "#F5EBE5" },
  accountCopy: { flex: 1, minWidth: 0 },
  accountName: { fontSize: 17, fontWeight: "700", color: "#332B27", letterSpacing: -0.35 },
  accountUsername: { fontSize: 12, color: "#827368", marginTop: 4 },
  accountEdit: { fontSize: 11, fontWeight: "600", color: PRIMARY, marginTop: 8 },
  accountEditIcon: { width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#FAF5F0", flexShrink: 0 },
  premiumCard: { marginTop: 14, padding: 18, borderRadius: 22, backgroundColor: "#8F4032", overflow: "hidden" },
  premiumDecoration: { position: "absolute", width: 190, height: 190, borderRadius: 95, right: -70, top: -75, borderWidth: 28, borderColor: "rgba(255,225,200,0.07)" },
  premiumTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  premiumIconBox: { width: 36, height: 36, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.10)", alignItems: "center", justifyContent: "center" },
  premiumRowLabel: { flex: 1, fontSize: 17, fontWeight: "600", color: "#FFF6EF", letterSpacing: -0.4 },
  premiumCardSub: { fontSize: 12, lineHeight: 19, color: "#F0CFC2", marginTop: 10, paddingRight: 14 },
  premiumBottom: { marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,238,225,0.20)", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  premiumAction: { fontSize: 12, fontWeight: "600", color: "#FFF6EF", flexShrink: 1 },
  premiumActiveBadge: { backgroundColor: "#F4E4CE", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  premiumActiveText: { fontSize: 10, fontWeight: "700", color: "#6D4E2B" },
  sectionWrap: { marginTop: 26 },
  sectionTitle: { fontSize: 14, fontWeight: "600", color: "#65564C", letterSpacing: -0.1, marginBottom: 10, marginLeft: 4 },
  group: { backgroundColor: "#FFFFFF", borderRadius: 20, overflow: "hidden", borderWidth: 1, borderColor: "#EEE8E1" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 62, paddingHorizontal: 14, paddingVertical: 14 },
  rowCopy: { flex: 1, minWidth: 0, gap: 4 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: "#EEE8E1", marginLeft: 62, marginRight: 14 },
  iconBox: { width: 36, height: 36, borderRadius: 12, backgroundColor: "#F8F1EB", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  iconBoxDanger: { backgroundColor: "#FCF0ED" },
  rowLabel: { fontSize: 14, fontWeight: "500", color: "#3C332D", lineHeight: 20 },
  rowLabelDanger: { color: "#B64949" },
  rowSubInline: { fontSize: 11, lineHeight: 16, color: "#827367" },
  logoutBtn: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingHorizontal: 18, paddingVertical: 15, borderRadius: 18, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#ECDDD6", marginTop: 26 },
  logoutText: { flex: 1, fontSize: 14, fontWeight: "600", color: "#B64949" },
  footer: { alignItems: "center", gap: 5, marginTop: 26 },
  footerBrand: { fontSize: 16, fontFamily: Platform.OS === "ios" ? "Georgia" : "serif", color: "#AE9989", letterSpacing: 0.5 },
  footerVersion: { fontSize: 10, color: "#7F7064" },
  logoutOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0,
  },
  logoutCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 0,
    padding: 28,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0,
    shadowRadius: 24,
    elevation: 0,

    maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0,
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
