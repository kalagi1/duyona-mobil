import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";

const PRIMARY = "#A34A38";
const BG = "#F8FAFC";

const SECTIONS = [
  {
    title: "1. Veri Sorumlusu",
    items: ["6698 sayılı KVKK kapsamında veri sorumlusu: Duyona", "İletişim: info@duyona.com"],
  },
  {
    title: "2. Toplanan Veri Türleri",
    items: [
      "2.1 Kimlik ve Hesap Verileri: Ad, kullanıcı adı, profil fotoğrafı, biyografi bilgisi",
      "2.2 İletişim Verileri: Telefon numarası, SMS doğrulama kayıtları",
      "2.3 Kullanıcı İçerikleri: Yazılı gönderiler (düşünce, şiir, not), ses kayıtları, fotoğraf ve medya içerikleri, story içerikleri",
      "2.4 Sohbet ve İletişim Verileri: Sesli sohbet odası verileri, rumuzlu iletisim verileri, görüntülü görüşme meta verileri (bağlantı süresi, katılım)",
      "Not: Görüşme içerikleri güvenlik, kötüye kullanım tespiti ve yasal zorunluluklar kapsamında sınırlı şekilde işlenebilir.",
      "2.5 Psikolog Görüşme Verileri: Randevu bilgileri, görüşme süresi, görüşmeye katılım verisi. Platform, içeriklerin sahibi değildir; yalnızca altyapı sağlar.",
      "2.6 Teknik Veriler: IP adresi, cihaz modeli, işletim sistemi, uygulama kullanım verileri",
      "2.7 Reklam Ölçüm Verileri: Uygulamanın açılması, kayıt olma ve satın alma gibi genel olaylar ile (izin verirseniz) cihazınızın reklam kimliği. Sohbet, oda, ruh hali ve mesaj içerikleri reklam ölçümü için paylaşılmaz.",
    ],
  },
  {
    title: "3. Verilerin İşlenme Amaçları",
    items: [
      "Kullanıcı hesabı oluşturma ve doğrulama",
      "Rumuzlu ve açık sohbet hizmetlerini sağlama",
      "Psikolog randevu sistemi yönetimi",
      "Güvenlik ve kötüye kullanım önleme",
      "Kullanıcı deneyimini geliştirme",
      "Reklam kampanyalarının performansını ölçme (Meta SDK ile; iOS'ta takip izni vermeniz halinde cihaz reklam kimliği de kullanılır, izni istediğiniz zaman cihaz ayarlarından kapatabilirsiniz)",
      "Yasal yükümlülüklerin yerine getirilmesi",
    ],
  },
  {
    title: "4. Rumuz Sistemleri",
    items: [
      "Rumuzlu iletisim: Kimlik bilgileri karşı tarafa gösterilmez, görüntülü görüşme için çift taraflı onay gerekir",
      "Riskler: Kullanıcı davranışları tamamen kontrol edilemez. Platform moderasyon sağlar ancak garanti vermez.",
    ],
  },
  {
    title: "5. Veri Paylaşımı",
    items: [
      "Veriler aşağıdaki durumlarda paylaşılabilir:",
      "Hukuki zorunluluk (mahkeme, savcılık)",
      "Hizmet sağlayıcılar: SMS servisleri, sunucu altyapısı (AWS, GCP vb.), video altyapısı (WebRTC / LiveKit vb.)",
      "Reklam ölçüm ortağı: Meta Platforms (yalnızca uygulama açılışı, kayıt ve satın alma olayları)",
    ],
  },
  {
    title: "6. Uluslararası Veri Aktarımı",
    items: ["Veriler yurt dışı sunucularda işlenebilir. Kullanıcı bu durumu kabul eder."],
  },
  {
    title: "7. Veri Saklama Süreleri",
    items: [
      "Hesap verileri: Hesap aktif olduğu sürece",
      "Log kayıtları: 6-24 ay",
      "Yasal kayıtlar: mevzuata göre",
    ],
  },
  {
    title: "8. Güvenlik",
    items: ["TLS/SSL şifreleme", "Yetkilendirme sistemleri", "Veri minimizasyonu"],
  },
  {
    title: "9. Kullanıcı Hakları",
    items: [
      "KVKK madde 11 kapsamında veri öğrenme, düzeltme, silme ve işlemeyi kısıtlama haklarına sahipsiniz.",
      "Başvuru: info@duyona.com",
    ],
  },
  {
    title: "10. Değişiklikler",
    items: ["Bu politika güncellenebilir."],
  },
];

export default function PrivacyPolicyScreen() {
  const visibleSections = Platform.OS === "ios"
    ? SECTIONS.map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            !item.includes("Psikolog Görüşme Verileri") &&
            !item.includes("Psikolog randevu sistemi") &&
            !item.includes("Sohbet ve İletişim Verileri") &&
            !item.includes("görüntülü görüşme meta verileri"),
        ),
      }))
      .filter((section) => section.items.length > 0)
    : SECTIONS;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <AppHeader title="Gizlilik Politikası" showBack onBackPress={() => router.back()} backgroundColor={BG} />

        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <MaterialIcons name="verified-user" size={28} color={PRIMARY} />
          </View>
          <Text style={styles.heroTitle}>Kişisel Verilerin Korunması</Text>
          <Text style={styles.heroText}>
            Bu Gizlilik Politikası, Duyona mobil uygulamasını kullanan kullanıcıların kişisel
            verilerinin nasıl toplandığını, işlendiğini ve korunduğunu açıklar.
          </Text>
        </View>

        <View style={styles.sectionList}>
          {visibleSections.map((section) => (
            <View key={section.title} style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              {section.items.map((item) => (
                <View key={item} style={styles.bulletRow}>
                  <View style={styles.bulletDot} />
                  <Text style={styles.bulletText}>{item}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  content: { paddingBottom: 36 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    backgroundColor: BG,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 18, fontWeight: "700", color: "#0F172A", flex: 1, textAlign: "center" },
  headerSpacer: { width: 40 },
  heroCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: "#FFF7ED",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "#FED7AA",
  },
  heroIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  heroTitle: { fontSize: 19, fontWeight: "800", color: "#7C2D12" },
  heroText: { marginTop: 10, fontSize: 14, lineHeight: 22, color: "#9A3412" },
  sectionList: { paddingHorizontal: 16, paddingTop: 16, gap: 12 },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#EEF2F7",
  },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A", marginBottom: 12 },
  bulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 10 },
  bulletDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: PRIMARY,
    marginTop: 7,
  },
  bulletText: { flex: 1, fontSize: 14, lineHeight: 21, color: "#475569" },
});
