import { backToSettings } from "../src/lib/settingsNavigation";
import { SETTINGS } from "../src/theme/settings";
import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  fetchNotificationSettings,
  isHeartOptedOut,
  setHeartOptOut,
  syncNotificationSettings,
} from "../src/services/pushNotifications";
import { PRIMARY, SectionCard } from "./_settingsShared";

const NOTIFICATION_ITEMS = [
  {
    key: "push",
    title: "Anlık Bildirimler",
    sub: "Uygulama kapalıyken bile önemli gelişmeleri kaçırma.",
    icon: "notifications-active",
    tone: "#F97316",
    bg: "#FFF1E8",
  },
  {
    key: "messages",
    title: "Mesajlar",
    sub: "Yeni mesajlar geldiğinde hızlıca haberdar ol.",
    icon: "chat-bubble",
    tone: "#0EA5E9",
    bg: "#EAF7FF",
  },
  {
    key: "social",
    title: "Sosyal Etkileşimler",
    sub: "Takip, beğeni, yorum, yanıt ve bahsetmeler.",
    icon: "favorite-border",
    tone: "#E11D48",
    bg: "#FFF1F4",
  },
  {
    key: "rooms",
    title: "Yeni Grup Sohbetleri",
    sub: "Yeni ve ilgi alanına uygun ücretsiz sohbetler.",
    icon: "groups",
    tone: "#16A34A",
    bg: "#EAF8EE",
  },
  {
    key: "roomReminders",
    title: "Rezervasyon Hatırlatmaları",
    sub: "Katıldığın sohbetlerin saat ve durum güncellemeleri.",
    icon: "alarm",
    tone: "#8B5CF6",
    bg: "#F3EEFF",
  },
  {
    key: "psychology",
    title: "Destek Sözleri",
    sub: "2-3 günde bir, sana iyi gelecek kısa bir söz.",
    icon: "psychology",
    tone: "#C2410C",
    bg: "#FFF7ED",
  },
  {
    key: "marketing",
    title: "Yenilikler ve Tanıtımlar",
    sub: "Yeni sürümler, özellikler ve Duyona duyuruları.",
    icon: "local-offer",
    tone: "#0F766E",
    bg: "#ECFDF5",
  },
  {
    key: "webInfo",
    title: "Web Bilgilendirmeleri",
    sub: "Hukuki onaylı, nötr duyona.com bilgilendirmeleri. Varsayılan kapalıdır.",
    icon: "language",
    tone: "#475569",
    bg: "#F1F5F9",
  },
];

const FREQUENCIES = [
  { key: "low", label: "Az", detail: "Haftada en fazla 2" },
  { key: "balanced", label: "Dengeli", detail: "Haftada en fazla 5" },
  { key: "frequent", label: "Sık", detail: "Haftada en fazla 7" },
  { key: "off", label: "Kapalı", detail: "Tanıtım gönderilmez" },
];

export default function NotificationSettingsScreen() {
  const [state, setState] = useState(DEFAULT_NOTIFICATION_SETTINGS);

  useEffect(() => {
    fetchNotificationSettings()
      .then(async (settings) => setState({ ...settings, psychology: !(await isHeartOptedOut()) }))
      .catch(() => {});
  }, []);

  const setField = async (key, value) => {
    const next = { ...state, [key]: value };
    if (key === "marketing" && !value) next.marketingFrequency = "off";
    if (key === "marketing" && value && next.marketingFrequency === "off") next.marketingFrequency = "balanced";
    setState(next);
    if (key === "psychology") await setHeartOptOut(!value);
    await syncNotificationSettings(next);
    if (key === "psychology" || key === "push") {
      import("../src/services/heartReminders")
        .then((mod) => mod.scheduleHeartNotifications())
        .catch(() => {});
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Bildirim Ayarları"

          showBack
          onBackPress={backToSettings}
          centerTitle={false}
          bordered
          backgroundColor="#FFFFFF"
          iconButtonStyle={styles.headerIconButton}
          titleStyle={styles.headerTitle}
          subtitleStyle={styles.headerSubtitle}
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.stack}>
          {NOTIFICATION_ITEMS.map((item) => (
            <NotificationCard
              key={item.key}
              title={item.title}
              sub={item.sub}
              icon={item.icon}
              tone={item.tone}
              bg={item.bg}
              value={Boolean(state[item.key])}
              onChange={(nextValue) => setField(item.key, nextValue)}
            />
          ))}
          <SectionCard style={styles.frequencyCard}>
            <Text style={styles.frequencyTitle}>Tanıtım sıklığı</Text>
            <Text style={styles.frequencySub}>Hizmet mesajları ve rezervasyon hatırlatmaları bu sınırdan etkilenmez.</Text>
            <View style={styles.frequencyGrid}>
              {FREQUENCIES.map((item) => {
                const active = state.marketingFrequency === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    hitSlop={SETTINGS.choiceHitSlop} accessibilityRole="radio"
                    accessibilityLabel={`${item.label}. ${item.detail}`}
                    accessibilityState={{ checked: active }}
                    style={[styles.frequencyOption, active && styles.frequencyOptionActive]}
                    onPress={async () => {
                      const next = { ...state, marketingFrequency: item.key, marketing: item.key !== "off" };
                      setState(next);
                      await syncNotificationSettings(next);
                    }}
                  >
                    <Text style={[styles.frequencyLabel, active && styles.frequencyLabelActive]}>{item.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text accessibilityLiveRegion="polite" style={styles.frequencyDetail}>{FREQUENCIES.find(item => item.key === state.marketingFrequency)?.detail}</Text>
          </SectionCard>
        </View>
        {__DEV__ ? (
          <TouchableOpacity
            style={styles.testBtn}
            onPress={async () => {
              try {
                const mod = await import("../src/services/heartReminders");
                const ok = await mod.sendHeartTestNotification(10);
                Alert.alert(
                  ok ? "Test bildirimi kuruldu" : "İzin yok",
                  ok
                    ? "10 saniye içinde bir destek mesajı bildirimi gelecek. Uygulamayı arka plana alabilirsin."
                    : "Bildirim izni verilmemiş.",
                );
              } catch {
                Alert.alert("Hata", "Test bildirimi kurulamadı.");
              }
            }}
          >
            <Text style={styles.testBtnText}>Destek mesajını şimdi dene (geliştirme)</Text>
          </TouchableOpacity>
        ) : null}
        <Text style={styles.helperText}>
          Seçimlerin hesabına ve bu cihaza kaydedilir. Telefonun bildirim izni ile bu tercihlerin ayrı çalışır.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function NotificationCard({ title, sub, icon, value, onChange }) {
  return (
    <SectionCard style={styles.rowCard}>
      <View style={styles.rowTop}>
        <View style={styles.iconWrap}><MaterialIcons name={icon} size={20} color={SETTINGS.text} /></View>
        <View style={styles.rowBody}>
          <Text style={styles.rowTitle}>{title}</Text>
          <Text style={styles.rowSub}>{sub}</Text>
        </View>
        <Switch accessibilityLabel={title} value={value} onValueChange={onChange}
          trackColor={{ false: SETTINGS.border, true: PRIMARY }} thumbColor="#FFFFFF" ios_backgroundColor={SETTINGS.border} />
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  frequencyCard: { ...SETTINGS.card, marginTop: 14, gap: 8 },
  frequencyTitle: SETTINGS.label,
  frequencySub: SETTINGS.caption,
  frequencyGrid: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, rowGap: 12, paddingVertical: 6 },
  frequencyOption: SETTINGS.chip,
  frequencyOptionActive: SETTINGS.chipActive,
  frequencyLabel: { ...SETTINGS.caption, fontSize: 12, fontWeight: "500" },
  frequencyLabelActive: { color: SETTINGS.text, fontWeight: "600" },
  frequencyDetail: { ...SETTINGS.caption, fontSize: 11, marginTop: 3 },
  testBtn: {
    marginTop: 14,
    marginHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#E3B8AE",
    alignItems: "center",
  },
  testBtnText: { fontSize: 13, fontWeight: "700", color: "#A34A38" },
  screen: SETTINGS.page,
  headerShell: SETTINGS.headerShell,
  headerIconButton: { borderWidth: 0, backgroundColor: SETTINGS.surface },
  headerTitle: SETTINGS.headerTitle,
  headerSubtitle: SETTINGS.headerSubtitle,
  scrollContent: { ...SETTINGS.content, paddingBottom: 24, gap: 12 },
  stack: { gap: 0, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: SETTINGS.border },
  rowCard: { borderWidth: 0, borderRadius: 0, paddingHorizontal: 0, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: SETTINGS.border },
  rowCardActive: {},
  rowTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconWrap: SETTINGS.icon,
  rowBody: { flex: 1, minWidth: 0 },
  rowTitleWrap: {
    gap: 6,
  },
  rowTitle: SETTINGS.label,
  rowSub: { ...SETTINGS.caption, marginTop: 3 },
  rowFooter: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  statusPillOn: {
    backgroundColor: "#FFF0E6",
  },
  statusPillOff: {
    backgroundColor: SETTINGS.surface,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "600",
  },
  statusPillTextOn: {
    color: PRIMARY,
  },
  statusPillTextOff: {
    color: SETTINGS.textSoft,
  },
  helperText: { ...SETTINGS.caption, marginTop: 20 },
});
