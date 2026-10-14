import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  NOTIFICATION_SETTINGS_KEY,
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
    key: "reminders",
    title: "Hatırlatıcılar",
    sub: "Ödevlerini ve randevularını zamanında takip et.",
    icon: "alarm",
    tone: "#8B5CF6",
    bg: "#F3EEFF",
  },
  {
    key: "heart",
    title: "Destek Mesajları",
    sub: "2-3 günde bir, sana iyi gelecek kısa bir destek mesajı.",
    icon: "favorite",
    tone: "#E11D48",
    bg: "#FFF1F4",
  },
  {
    key: "campaigns",
    title: "Kampanyalar",
    sub: "Teklifler, duyurular ve yeni özellikler senden uzak kalmasın.",
    icon: "local-offer",
    tone: "#16A34A",
    bg: "#EAF8EE",
  },
];

export default function NotificationSettingsScreen() {
  const [state, setState] = useState(DEFAULT_NOTIFICATION_SETTINGS);

  useEffect(() => {
    AsyncStorage.getItem(NOTIFICATION_SETTINGS_KEY)
      .then((raw) => {
        if (raw) setState((prev) => ({ ...prev, ...JSON.parse(raw) }));
      })
      .catch(() => {});
  }, []);

  const setField = async (key, value) => {
    const next = { ...state, [key]: value };
    setState(next);
    await AsyncStorage.setItem(NOTIFICATION_SETTINGS_KEY, JSON.stringify(next));
    if (key === "heart" || key === "push") {
      import("../src/services/heartReminders")
        .then((mod) => mod.scheduleHeartNotifications())
        .catch(() => {});
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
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
          Buradaki seçimler cihazında saklanır. İstediğin zaman yalnızca önemli bildirimleri açık bırakıp
          diğerlerini sessize alabilirsin.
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
