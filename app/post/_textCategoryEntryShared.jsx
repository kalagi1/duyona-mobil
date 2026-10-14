import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppButton from "../components/AppButton";
import AppHeader from "../components/AppHeader";
import { COLORS } from "../src/theme/colors";

const CATEGORY_CONFIG = {
  thought: {
    title: "Düşünce Paylaş",
    subtitle: "Kısa, sade ve doğrudan",
    icon: "bulb-outline",
    intro: "Aklından geçenleri temiz bir metin akışıyla paylaş.",
    bullets: [
      "Duyguyu ya da fikri tek bir metin kartıyla anlat.",
      "Yazı görünümünü sade bir editörle düzenle.",
      "Paylaşımı herkese açık, takipçilere özel ya da gizli tut.",
    ],
    cta: "Düşünceye Başla",
  },
  poem: {
    title: "Şiir Paylaş",
    subtitle: "Daha editoryal bir görünümle",
    icon: "rose-outline",
    intro: "Şiirlerini başlık ve kaynak alanlarıyla daha özenli paylaş.",
    bullets: [
      "Şiir başlığını ve istersen yazar bilgisini ekle.",
      "Metni kart görünümünde daha şiirsel bir düzende sun.",
      "Tek bir akışta yaz, düzenle ve paylaş.",
    ],
    cta: "Şiir Ekle",
  },
  book: {
    title: "Kitap Notu Paylaş",
    subtitle: "Light, ferah ve not odaklı",
    icon: "book-outline",
    intro: "Altını çizdiğin satırları veya kitap notlarını ayrı bir formatta paylaş.",
    bullets: [
      "Başlık ve kaynak bilgisi ekleyebilirsin.",
      "İstersen kitap kapağını da notuna ekle.",
      "Paylaşım daha temiz bir not kartı gibi görünür.",
    ],
    cta: "Notu Oluştur",
    airy: true,
  },
  audio: {
    title: "Ses Kaydı Paylaş",
    subtitle: "Yazmak yerine anlat",
    icon: "mic-outline",
    intro: "Düşüncelerini ses kaydıyla daha doğal bir şekilde aktar.",
    bullets: [
      "Doğrudan kayıt alabilir ya da cihazdan ses seçebilirsin.",
      "Metin girmeden yalnızca ses paylaşımı yapabilirsin.",
      "Daha sade ve hızlı bir paylaşım akışı kullanırsın.",
    ],
    cta: "Sesle Devam Et",
  },
};

export default function TextCategoryEntryScreen({ category = "thought" }) {
  const config = CATEGORY_CONFIG[category] || CATEGORY_CONFIG.thought;
  const isAiryBook = Boolean(config.airy);

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title={config.title}
          subtitle={config.subtitle}
          showBack
          onBackPress={() => router.back()}
          centerTitle={false}
          bordered
          backgroundColor="#FFFFFF"
        />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={[styles.heroCard, isAiryBook && styles.heroCardAiry]}>
          <View style={[styles.heroIcon, isAiryBook && styles.heroIconAiry]}>
            <Ionicons name={config.icon} size={24} color={COLORS.primary} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>{config.title}</Text>
            <Text style={styles.heroText}>{config.intro}</Text>
          </View>
        </View>

        {isAiryBook ? (
          <View style={styles.bookPreviewCard}>
            <View style={styles.bookPreviewCover}>
              <View style={styles.bookPreviewSpine} />
              <View style={styles.bookPreviewLabel}>
                <Text style={styles.bookPreviewLabelText}>Kitap Notu</Text>
              </View>
            </View>
            <View style={styles.bookPreviewBody}>
              <Text style={styles.bookPreviewQuote}>
                “Altını çizdiğin bir cümleyi, kendi yorumunla birlikte daha düzenli paylaş.”
              </Text>
              <Text style={styles.bookPreviewMeta}>Başlık + kaynak + not akışı</Text>
            </View>
          </View>
        ) : null}

        <View style={[styles.sectionCard, isAiryBook && styles.sectionCardAiry]}>
          <Text style={styles.sectionTitle}>Bu akışta seni ne bekliyor?</Text>
          {config.bullets.map((item) => (
            <View key={item} style={styles.bulletRow}>
              <View style={styles.bulletDot} />
              <Text style={styles.bulletText}>{item}</Text>
            </View>
          ))}
        </View>

        <AppButton
          title={config.cta}
          variant="primary"
          size="lg"
          fullWidth
          onPress={() =>
            router.push({
              pathname: "/post/create",
              params: {
                share_type: "post",
                text_only: "1",
                text_category: category,
                locked_category: "1",
              },
            })
          }
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  headerShell: {
    paddingTop: 8,
    paddingBottom: 0,
    backgroundColor: "#FFFFFF",
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 36,
  },
  heroCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: "#FFFFFF",
    padding: 18,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    marginTop: 5,
    marginBottom: 14,
  },
  heroCardAiry: {
    backgroundColor: "#FFFCFA",
    borderColor: "#F1E6DF",
  },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  heroIconAiry: {
    backgroundColor: "#FFF1E8",
  },
  heroCopy: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.text,
  },
  heroText: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textSoft,
  },
  sectionCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#FFFFFF",
    padding: 16,
    marginBottom: 18,
  },
  sectionCardAiry: {
    borderColor: "#EEE4DD",
    backgroundColor: "#FFFFFF",
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: 12,
  },
  bookPreviewCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#EEE4DD",
    backgroundColor: "#FFFFFF",
    padding: 16,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  bookPreviewCover: {
    width: 82,
    height: 112,
    borderRadius: 18,
    backgroundColor: "#FFF2E9",
    borderWidth: 1,
    borderColor: "#F0D9CC",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 10,
    overflow: "hidden",
  },
  bookPreviewSpine: {
    position: "absolute",
    left: 12,
    top: 0,
    bottom: 0,
    width: 4,
    borderRadius: 999,
    backgroundColor: "#EFC5AF",
  },
  bookPreviewLabel: {
    alignSelf: "flex-end",
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: "#F2DED2",
  },
  bookPreviewLabelText: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.primary,
  },
  bookPreviewBody: {
    flex: 1,
  },
  bookPreviewQuote: {
    fontSize: 14,
    lineHeight: 22,
    color: "#374151",
  },
  bookPreviewMeta: {
    marginTop: 8,
    fontSize: 12,
    color: "#9A7D6D",
    fontWeight: "700",
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 10,
  },
  bulletDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    marginTop: 6,
  },
  bulletText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textSoft,
  },
});
