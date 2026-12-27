import { SETTINGS as S } from "../src/theme/settings";
import AppHeader from "./AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const FEATURES = [
  { icon: "eye-off-outline", title: "Kendini özgürce ifade et", text: "Cuma günleri rumuzunla anonim paylaşımlar yap." },
  { icon: "diamond-outline", title: "Profiline özel bir dokunuş", text: "Premium rozetiyle toplulukta yerini al." },
  ...(Platform.OS === "android" ? [{ icon: "people-outline", title: "Sohbete kendi tarzınla katıl", text: "Grup odalarında rumuzunu kullan." }] : []),
];
const PLANS = [{ key: "monthly", title: "Aylık", period: "ay" }, { key: "yearly", title: "Yıllık", period: "yıl" }];

export default function PremiumSubscriptionScreen({
  selectedPlan = "yearly", onSelectPlan, prices = {}, offerNotes = {}, active = false, storeActive = false, purchasePending = false,
  premiumUntil, busy = false, busyLabel = "İşlemin tamamlanıyor…", catalogLoading = false, catalogError = "",
  canPurchase = true, canRestore = true, onRetry, onClose, onSubscribe, onRestore, onManage,
  onOpenPrivacy = () => router.push("/profile/privacy-policy"),
}) {
  const supported = Platform.OS === "ios" || Platform.OS === "android";
  const provider = Platform.OS === "android" ? "Google Play" : Platform.OS === "ios" ? "App Store" : "Mağaza";
  const expiry = premiumUntil ? new Date(String(premiumUntil).replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T")) : null;
  const date = expiry && Number.isFinite(expiry.getTime()) ? expiry.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : null;
  const pending = storeActive && !active;
  const hasPrice = plan => typeof prices[plan] === "string" && Boolean(prices[plan].trim());
  const action = active ? onManage : pending ? onRestore : onSubscribe;
  const disabled = busy || !action || (pending ? !canRestore : !active && (!supported || !canPurchase || catalogLoading || !hasPrice(selectedPlan)));
  const actionLabel = active ? "Aboneliğimi yönet" : pending ? purchasePending ? "Durumu kontrol et" : "Aboneliğimi doğrula" : `${provider} ile devam et`;
  const openTerms = () => Platform.OS === "ios"
    ? Linking.openURL("https://www.apple.com/legal/internet-services/itunes/dev/stdeula/").catch(() => router.push("/profile/terms"))
    : router.push("/profile/terms");

  return <SafeAreaView style={s.screen} edges={["top", "left", "right", "bottom"]}>
    <AppHeader title="Duyona Premium" showBack onBackPress={onClose} backDisabled={busy} />
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
      <View style={s.hero}>
        <View style={s.eyebrow}><Ionicons name="diamond-outline" size={16} color={S.primary} /><Text style={s.eyebrowText}>DUYONA PREMIUM</Text></View>
        <Text accessibilityRole="header" style={s.title}>{active ? "Ayrıcalıkların burada." : "Kendine biraz daha alan aç."}</Text>
        <Text style={s.body}>{active ? "Üyeliğini ve sana özel özellikleri tek yerden yönet." : "Paylaşımına ve topluluktaki varlığına küçük bir dokunuş."}</Text>
      </View>

      {(active || pending) && <View style={[s.membership, pending && s.pending]}>
        <View style={s.status}><Ionicons name={active ? "checkmark-circle-outline" : "sync-outline"} size={19} color={active ? S.success : S.primary} /><Text style={s.label}>{active ? "Aboneliğin aktif" : purchasePending ? "Mağazada onay bekleniyor" : "Mağaza aboneliğin bulundu"}</Text></View>
        <Text style={s.body}>{active ? date ? `Erişim bitişi: ${date}` : "Üyeliğin hesabında aktif görünüyor." : purchasePending ? "Mağaza onayı tamamlandığında satın alımları geri yükleyerek erişimini doğrulayabilirsin." : "Premium erişimini hesabına tanımlamak için aboneliğini doğrula."}</Text>
        {active && <Text style={s.caption}>Yenileme ve iptal işlemlerini mağaza hesabından yönetebilirsin.</Text>}
      </View>}

      <View>{FEATURES.map(feature => <View key={feature.title} style={s.feature}>
        <View style={s.featureIcon}><Ionicons name={feature.icon} size={18} color={S.text} /></View>
        <View style={s.copy}><Text style={s.label}>{feature.title}</Text><Text style={s.caption}>{feature.text}</Text></View>
      </View>)}</View>

      {!active && !pending && <View style={s.plans}>
        <Text accessibilityRole="header" style={s.label}>Sana uygun planı seç</Text>
        {PLANS.map(plan => {
          const selected = plan.key === selectedPlan;
          const unavailable = !hasPrice(plan.key);
          return <TouchableOpacity key={plan.key} accessibilityRole="radio"
            accessibilityLabel={`${plan.title} abonelik${hasPrice(plan.key) ? `, ${prices[plan.key]} / ${plan.period}` : ", henüz kullanılamıyor"}`}
            accessibilityState={{ checked: selected, disabled: busy || catalogLoading || unavailable }}
            disabled={busy || catalogLoading || unavailable || !onSelectPlan} onPress={() => onSelectPlan?.(plan.key)}
            style={[s.plan, selected && s.selectedPlan, unavailable && !catalogLoading && s.unavailable]} activeOpacity={.75}>
            <Ionicons name={selected ? "radio-button-on" : "radio-button-off"} size={19} color={selected ? S.primary : S.textSoft} />
            <View style={s.copy}><Text style={s.label}>{plan.title}</Text><Text style={s.caption}>{unavailable ? catalogLoading ? "Fiyat yükleniyor…" : "Fiyat alınamadı" : plan.key === "monthly" ? "Her ay yenilenir" : "Her yıl yenilenir"}</Text>{!!offerNotes[plan.key] && <Text style={s.caption}>{offerNotes[plan.key]}</Text>}</View>
            <View style={s.priceCopy}>{catalogLoading ? <ActivityIndicator color={S.primary} size="small" /> : <Text style={s.price}>{hasPrice(plan.key) ? prices[plan.key] : "—"}</Text>}{hasPrice(plan.key) && <Text style={s.caption}>/ {plan.period}</Text>}</View>
          </TouchableOpacity>;
        })}
      </View>}

      {!!(catalogError || !supported) && <View accessibilityLiveRegion="polite" style={s.error}>
        <Text style={s.body}>{catalogError || "Abonelik işlemleri iPhone veya Android uygulamasında kullanılabilir."}</Text>
        {!!onRetry && supported && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Abonelik bilgilerini tekrar yükle" disabled={busy || catalogLoading} onPress={onRetry} style={s.retry}><Text style={s.link}>Tekrar dene</Text></TouchableOpacity>}
      </View>}
      {catalogLoading && !busy && <Text accessibilityLiveRegion="polite" style={s.caption}>Mağaza bilgileri yükleniyor…</Text>}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={actionLabel} accessibilityState={{ disabled, busy }} disabled={disabled} onPress={action} style={[s.primary, disabled && s.disabled]} activeOpacity={.8}>
        {busy ? <ActivityIndicator color={S.white} size="small" /> : <Ionicons name={active ? "settings-outline" : pending ? "sync-outline" : "lock-closed-outline"} size={17} color={S.white} />}
        <Text style={s.primaryText}>{busy ? busyLabel : actionLabel}</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Satın alımları geri yükle" disabled={busy || !canRestore || !supported || !onRestore} onPress={onRestore} style={[s.restore, (busy || !canRestore || !supported || !onRestore) && s.disabled]}><Text style={s.link}>Satın alımları geri yükle</Text></TouchableOpacity>
      {!active && !pending && <Text style={s.caption}>Ücret seçtiğin plan için mağazada gösterilen tutardır. Abonelik iptal edilmediği sürece otomatik yenilenir. Onay ve iptal işlemlerini {provider} hesabından yönetebilirsin.</Text>}
      <View style={s.legal}>
        <TouchableOpacity accessibilityRole="link" disabled={busy} onPress={openTerms} style={s.legalLink}><Text style={s.caption}>Kullanım koşulları</Text></TouchableOpacity>
        <Text style={s.caption}>·</Text>
        <TouchableOpacity accessibilityRole="link" disabled={busy} onPress={onOpenPrivacy} style={s.legalLink}><Text style={s.caption}>Gizlilik politikası</Text></TouchableOpacity>
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen: S.page, content: { ...S.content, paddingTop: 16, paddingBottom: 24, gap: 16 },
  hero: { gap: 8, paddingBottom: 4 }, eyebrow: { flexDirection: "row", alignItems: "center", gap: 6 }, eyebrowText: { fontSize: 10, fontWeight: "600", letterSpacing: 1.2, color: S.primary },
  title: { fontSize: 21, lineHeight: 28, fontWeight: "600", letterSpacing: -.4, color: S.text },
  body: S.body, caption: S.caption, label: S.label, copy: { flex: 1, minWidth: 0, gap: 3 },
  feature: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: S.border },
  featureIcon: S.icon, plans: { gap: 8 }, plan: { ...S.card, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64 }, selectedPlan: { backgroundColor: S.primarySoft, borderColor: S.primary }, unavailable: { opacity: .55 },
  priceCopy: { alignItems: "flex-end", maxWidth: "42%", gap: 2 }, price: { fontSize: 15, lineHeight: 21, fontWeight: "600", color: S.text, textAlign: "right" },
  membership: { backgroundColor: S.surface, borderRadius: S.radius, padding: 14, gap: 7 }, pending: { backgroundColor: S.primarySoft }, status: { flexDirection: "row", alignItems: "center", gap: 7 },
  primary: { minHeight: 48, padding: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: S.primary, borderRadius: 12 }, primaryText: { color: S.white, fontSize: 13, lineHeight: 19, fontWeight: "600", flexShrink: 1, textAlign: "center" }, disabled: { opacity: .45 },
  restore: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: -12 }, link: { color: S.primary, fontSize: 12, fontWeight: "600" },
  error: { padding: 12, borderRadius: S.radius, backgroundColor: S.surface, gap: 6 }, retry: { minHeight: 44, justifyContent: "center", alignItems: "flex-start" },
  legal: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 8 }, legalLink: { minHeight: 44, justifyContent: "center" },
});
