import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  fetchNotificationSettings,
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
    title: "Günlük Psikoloji İçerikleri",
    sub: "Uygulamadaki içeriklerden kısa ve merak uyandıran öneriler.",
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
      .then((settings) => setState(settings))
      .catch(() => {});
  }, []);

  const setField = async (key, value) => {
    const next = { ...state, [key]: value };
    if (key === "marketing" && !value) next.marketingFrequency = "off";
    if (key === "marketing" && value && next.marketingFrequency === "off") next.marketingFrequency = "balanced";
    setState(next);
    await syncNotificationSettings(next);
    if (key === "psychology" || key === "push") {
      import("../src/services/heartReminders")
        .then((mod) => mod.scheduleHeartNotifications())
        .catch(() => {});
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Bildirim Ayarları"
          subtitle="Kontrol sende kalsın"
          showBack
          onBackPress={() => router.back()}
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
                    style={[styles.frequencyOption, active && styles.frequencyOptionActive]}
                    onPress={async () => {
                      const next = { ...state, marketingFrequency: item.key, marketing: item.key !== "off" };
                      setState(next);
                      await syncNotificationSettings(next);
                    }}
                  >
                    <Text style={[styles.frequencyLabel, active && styles.frequencyLabelActive]}>{item.label}</Text>
                    <Text style={styles.frequencyDetail}>{item.detail}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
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

function NotificationCard({ title, sub, icon, tone, bg, value, onChange }) {
  return (
    <SectionCard style={[styles.rowCard, value && styles.rowCardActive]}>
      <View style={styles.rowTop}>
        <View style={[styles.iconWrap, { backgroundColor: bg }]}>
          <MaterialIcons name={icon} size={22} color={tone} />
        </View>

        <View style={styles.rowBody}>
          <View style={styles.rowTitleWrap}>
            <Text style={styles.rowTitle}>{title}</Text>
            <Text style={styles.rowSub}>{sub}</Text>
          </View>

          <View style={styles.rowFooter}>
            <View style={[styles.statusPill, value ? styles.statusPillOn : styles.statusPillOff]}>
              <Text style={[styles.statusPillText, value ? styles.statusPillTextOn : styles.statusPillTextOff]}>
                {value ? "Açık" : "Kapalı"}
              </Text>
            </View>
            <Switch
              value={value}
              onValueChange={onChange}
              trackColor={{ false: "#E2E8F0", true: PRIMARY }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#E2E8F0"
            />
          </View>
        </View>
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  frequencyCard: { padding: 16, gap: 10 },
  frequencyTitle: { fontSize: 15, fontWeight: "800", color: "#172033" },
  frequencySub: { fontSize: 12, lineHeight: 17, color: "#64748B" },
  frequencyGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  frequencyOption: { width: "48%", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 12, padding: 10 },
  frequencyOptionActive: { borderColor: PRIMARY, backgroundColor: "#FFF7F4" },
  frequencyLabel: { fontSize: 13, fontWeight: "800", color: "#334155" },
  frequencyLabelActive: { color: PRIMARY },
  frequencyDetail: { marginTop: 3, fontSize: 10, color: "#64748B" },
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
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 8,
    paddingBottom: 0,
  },
  headerIconButton: {
    borderColor: "#DCE2EA",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#121826",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#8A94A6",
    marginTop: 2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 36,
  },
  stack: {
    gap: 12,
  },
  rowCard: {
    padding: 16,
  },
  rowCardActive: {
    backgroundColor: "#FFFCFA",
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: {
    flex: 1,
  },
  rowTitleWrap: {
    gap: 6,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
  },
  rowSub: {
    fontSize: 13,
    lineHeight: 20,
    color: "#64748B",
  },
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
    backgroundColor: "#F1F5F9",
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "800",
  },
  statusPillTextOn: {
    color: PRIMARY,
  },
  statusPillTextOff: {
    color: "#64748B",
  },
  helperText: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 20,
    color: "#64748B",
  },
});
