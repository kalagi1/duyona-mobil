import AppHeader from "./AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const PRIMARY = "#A34A38";
const INK = "#3A1F1A";
const FEATURES = [
  { icon: "eye-off-outline", title: "Kendini özgürce ifade et", text: "Rumuzunla anonim paylaşımlar yap." },
  { icon: "diamond-outline", title: "Profiline özel bir dokunuş", text: "Yeni premium rozetinle toplulukta fark edil." },
  { icon: "people-outline", title: "Sohbete kendi tarzınla katıl", text: "Grup odalarında rumuzunu kullan." },
];

export default function PremiumSubscriptionScreen({ selectedPlan = "yearly", onSelectPlan, prices = {}, active = false, premiumUntil, busy = false, onClose, onSubscribe, onRestore, onManage, onOpenPrivacy = () => router.push("/profile/privacy-policy"), preview = false }) {
  const provider = Platform.OS === "android" ? "Google Play" : "App Store";
  const expiration = premiumUntil ? new Date(premiumUntil) : null;
  const dateLabel = expiration && Number.isFinite(expiration.getTime())
    ? expiration.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : null;
  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <AppHeader title="Duyona Premium" showBack onBackPress={onClose} backDisabled={busy} rightContent={<><View style={styles.back} /></>} />
      <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.emblem}><Ionicons name="diamond" size={32} color="#A34A38" /></View>
          <View style={styles.badge}><Ionicons name="diamond" size={12} color={PRIMARY} /><Text style={styles.badgeText}>PREMIUM</Text></View>
          <Text style={styles.title}>{active ? "İyi ki buradasın." : "Kendine özel bir alan."}</Text>
          <Text style={styles.subtitle}>{active ? "Premium ayrıcalıkların kullanıma hazır." : "Duyona deneyimine sana özel ayrıcalıklar kat."}</Text>
          {active && <View style={styles.activePill}><Ionicons name="checkmark-circle" size={17} color="#427051" /><Text style={styles.activeText}>Aboneliğin aktif</Text></View>}
        </View>

        <View style={styles.features}>
          {FEATURES.map((feature, index) => <View key={feature.title} style={[styles.feature, index > 0 && styles.featureBorder]}>
            <View style={styles.featureIcon}><Ionicons name={feature.icon} size={21} color={PRIMARY} /></View>
            <View style={styles.featureCopy}><Text style={styles.featureTitle}>{feature.title}</Text><Text style={styles.featureText}>{feature.text}</Text></View>
          </View>)}
        </View>

        {active ? (
          <View style={styles.membership}>
            <Text style={styles.sectionTitle}>Premium üyeliğin</Text>
            <Text style={styles.disclosure}>{dateLabel ? `Mevcut erişim süren: ${dateLabel}. ` : "Aktif aboneliğin hesabına tanımlı. "}Aboneliğini mağaza hesabından yönetebilirsin.</Text>
          </View>
        ) : (
          <View style={styles.plans}>
            <Text style={styles.sectionTitle}>Sana uygun planı seç</Text>
            {[{ key: "monthly", title: "Aylık", period: "ay" }, { key: "yearly", title: "Yıllık", period: "yıl" }].map(plan => {
              const selected = selectedPlan === plan.key;
              return <TouchableOpacity key={plan.key} accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={`${plan.title} abonelik${prices[plan.key] ? `, ${prices[plan.key]}` : ""}`} disabled={busy} onPress={() => onSelectPlan(plan.key)} style={[styles.plan, selected && styles.selectedPlan]} activeOpacity={0.85}>
                <Ionicons name={selected ? "radio-button-on" : "radio-button-off"} size={22} color={selected ? PRIMARY : "#B5AAA6"} />
                <View style={styles.planCopy}><Text style={styles.planTitle}>{plan.title}</Text><Text style={styles.planHint}>{plan.key === "monthly" ? "Her ay yenilenir" : "Her yıl yenilenir"}</Text></View>
                <View style={styles.priceCopy}><Text style={styles.price}>{prices[plan.key] || "Fiyatı mağazada gör"}</Text>{prices[plan.key] && <Text style={styles.planHint}>/ {plan.period}</Text>}</View>
              </TouchableOpacity>;
            })}
          </View>
        )}

        <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={active ? onManage : onSubscribe} style={[styles.primaryButton, busy && styles.disabled]} activeOpacity={0.85}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <><Ionicons name={active ? "settings-outline" : "diamond-outline"} size={19} color="#FFFFFF" /><Text style={styles.primaryText}>{active ? "Aboneliğimi yönet" : preview ? "Devam et" : `${provider} ile abone ol`}</Text></>}
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={onRestore} style={styles.restore}><Text style={styles.restoreText}>Satın alımları geri yükle</Text></TouchableOpacity>

        {!active && <Text style={styles.disclosure}>Seçtiğin plan {selectedPlan === "monthly" ? "1 ay" : "1 yıl"} premium erişim sağlar. Ücret {provider} onay ekranında gösterilir. Abonelik iptal edilmediği sürece otomatik yenilenir; mağaza hesabından yönetebilir veya iptal edebilirsin.</Text>}
        <View style={styles.legal}>
          <TouchableOpacity onPress={() => Linking.openURL("https://www.apple.com/legal/internet-services/itunes/dev/stdeula/").catch(() => router.push("/profile/terms"))}><Text style={styles.legalText}>Kullanım koşulları</Text></TouchableOpacity>
          <Text style={styles.legalText}>·</Text>
          <TouchableOpacity onPress={onOpenPrivacy}><Text style={styles.legalText}>Gizlilik politikası</Text></TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  header: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 },
  back: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 15, fontWeight: "700", color: INK },
  content: { paddingHorizontal: 22, paddingTop: 16, paddingBottom: 0, alignSelf: "center", width: "100%", maxWidth: 560, gap: 22 },
  hero: { alignItems: "center", paddingVertical: 12 },
  emblem: { width: 76, height: 76, borderRadius: 26, backgroundColor: "#F3DED3", borderWidth: 1, borderColor: "#EBCFC5", alignItems: "center", justifyContent: "center", marginBottom: 16 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 18, backgroundColor: "#F8EDE8", borderWidth: 1, borderColor: "#EBCFC5", paddingHorizontal: 12, paddingVertical: 6 },
  badgeText: { color: PRIMARY, fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  title: { color: INK, fontSize: 28, lineHeight: 36, fontWeight: "800", textAlign: "center", marginTop: 14, letterSpacing: -0.8 },
  subtitle: { color: "#756B68", fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 8, maxWidth: 300 },
  activePill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: "#EAF3E9", borderRadius: 20, marginTop: 16 },
  activeText: { color: "#427051", fontSize: 12, fontWeight: "700" },
  features: { borderWidth: 1, borderColor: "#EFE3DE", borderRadius: 22, backgroundColor: "#FFFFFF", paddingHorizontal: 16 },
  feature: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 16 },
  featureBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#EFE3DE" },
  featureIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: "#F8EDE8", justifyContent: "center", alignItems: "center" },
  featureCopy: { flex: 1 },
  featureTitle: { color: INK, fontSize: 13, fontWeight: "700" },
  featureText: { color: "#756B68", fontSize: 12, lineHeight: 18, marginTop: 4 },
  plans: { gap: 10 },
  sectionTitle: { color: INK, fontSize: 15, fontWeight: "700", marginBottom: 4 },
  plan: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, borderWidth: 1.5, borderColor: "#E8E2DF", backgroundColor: "#FFFFFF", paddingHorizontal: 14, paddingVertical: 17 },
  selectedPlan: { borderColor: "#A34A38", backgroundColor: "#F8EDE8" },
  planCopy: { flex: 1 },
  planTitle: { color: INK, fontSize: 15, fontWeight: "700" },
  planHint: { color: "#756B68", fontSize: 11, marginTop: 4 },
  priceCopy: { alignItems: "flex-end", maxWidth: "48%" },
  price: { color: PRIMARY, fontSize: 14, fontWeight: "800", textAlign: "right" },
  membership: { gap: 6, padding: 18, backgroundColor: "#F8EDE8", borderRadius: 18 },
  primaryButton: { minHeight: 54, padding: 14, borderRadius: 18, backgroundColor: PRIMARY, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  primaryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  disabled: { opacity: 0.6 },
  restore: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: -16 },
  restoreText: { fontSize: 12, fontWeight: "700", color: PRIMARY },
  disclosure: { color: "#756B68", fontSize: 11, lineHeight: 18 },
  legal: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12 },
  legalText: { fontSize: 11, color: "#756B68", paddingVertical: 8 },
});
