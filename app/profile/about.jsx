import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";

const PRIMARY = "#A34A38";

const WHAT_WE_DO = [
  "Topluluk paylaşımlarıyla yalnız olmadığını hatırlatıyoruz",
  "Duygularını ifade edebileceğin güvenli alanlar sunuyoruz",
  "Empa ile günün her anında yanında bir dost sunuyoruz",
  "İyi oluşa önem veren insanları bir araya getirerek bir iyilik ağı kuruyoruz",
];

const WHAT_WE_BELIEVE = [
  "Psikolojik destek, tatil gibi lüks olmamalı",
  "İnsan, sadece maddi değil manevi olarak da desteklenmeli",
  "Empati, paylaşım ve anlayış bir topluluğu iyileştirir",
  "\"Bir hiç\" olmadığını hissettirmek bile, en büyük adımdır",
];

export default function AboutScreen() {
  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.headerShell}>
          <AppHeader
            title="Hakkımızda"
            subtitle="Duyona’yı tanı"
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

        <View style={styles.brandBlock}>
          <View style={styles.logoCard}>
            <Image
              source={require("../assets/images/logo.png")}
              style={styles.logoImage}
              resizeMode="contain"
            />
          </View>
          <Text style={styles.versionText}>
            Biz bir uygulama değiliz. Biz bir umut, bir adım, bir omuzuz.
          </Text>
        </View>

        <Section title="HAKKIMIZDA">
          <View style={styles.textCard}>
            <Text style={styles.bodyText}>
              Duyona, psikolojik desteğin bir lüks değil, bir ihtiyaç olduğunu bilen bir ekip tarafından kuruldu. Maddi gücü olmayan, kendini yalnız hisseden, nereden yardım alacağını bilemeyen herkes için bir nefes alanı oluşturmak istedik.
            </Text>
          </View>
        </Section>

        <Section title="NE YAPIYORUZ?">
          <View style={styles.featureList}>
            {WHAT_WE_DO.map((item) => (
              <View key={item} style={styles.featureCard}>
                <View style={[styles.featureIconWrap, styles.checkIconWrap]}>
                  <MaterialIcons name="done" size={20} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.featureTextStrong}>{item}</Text>
                </View>
              </View>
            ))}
          </View>
        </Section>

        <Section title="NEYE İNANIYORUZ?">
          <View style={styles.featureList}>
            {WHAT_WE_BELIEVE.map((item) => (
              <View key={item} style={styles.featureCard}>
                <View style={[styles.featureIconWrap, styles.heartIconWrap]}>
                  <MaterialIcons name="favorite" size={18} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.featureTextStrong}>{item}</Text>
                </View>
              </View>
            ))}
          </View>
        </Section>

        <Section title="İLETİŞİM">
          <View style={styles.contactList}>
            <LinkRow icon="email" color="#3b82f6" text="info@duyona.com" onPress={() => Linking.openURL("mailto:info@duyona.com")} />
            <LinkRow icon="phone" color="#16a34a" text="0544 155 89 13" onPress={() => Linking.openURL("tel:05441558913")} />
            <LinkRow icon="language" color={PRIMARY} text="www.duyona.com" onPress={() => Linking.openURL("https://www.duyona.com")} />
          </View>
        </Section>

        <Section title="BİZİ TAKİP EDİN">
          <View style={styles.socialRow}>
            <TouchableOpacity
              onPress={() => Linking.openURL("https://www.instagram.com/duyonatr/")}
              style={styles.socialCard}
            >
              <View style={[styles.socialIconWrap, { backgroundColor: "#fce7f3" }]}>
                <MaterialIcons name="photo-camera" size={20} color="#db2777" />
              </View>
              <Text style={styles.socialTitle}>Instagram</Text>
              <Text style={styles.socialHandle}>@duyonatr</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => Linking.openURL("https://www.linkedin.com/company/duyona/")}
              style={styles.socialCard}
            >
              <View style={[styles.socialIconWrap, { backgroundColor: "#dbeafe" }]}>
                <MaterialIcons name="work" size={20} color="#1d4ed8" />
              </View>
              <Text style={styles.socialTitle}>LinkedIn</Text>
              <Text style={styles.socialHandle}>Duyona</Text>
            </TouchableOpacity>
          </View>
        </Section>

        <Text style={styles.copyright}>© 2026 Duyona. Tüm hakları saklıdır.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <TurkishUppercaseText style={styles.sectionTitle}>{title}</TurkishUppercaseText>
      {children}
    </View>
  );
}

function LinkRow({ icon, color, text, onPress }) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.linkRow}>
      <MaterialIcons name={icon} size={20} color={color} />
      <Text style={styles.linkText}>{text}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  content: {
    paddingBottom: 40,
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
  brandBlock: {
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 24,
    paddingHorizontal: 24,
  },
  logoCard: {
    width: 220,
    height: 132,
    borderRadius: 28,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    paddingHorizontal: 14,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 24,
    elevation: 3,
  },
  logoImage: {
    width: 176,
    height: 92,
  },
  versionText: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "600",
    marginTop: 8,
    textAlign: "center",
    lineHeight: 20,
  },
  section: {
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#94A3B8",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 12,
  },
  textCard: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: `${PRIMARY}12`,
  },
  bodyText: {
    fontSize: 14,
    color: "#475569",
    lineHeight: 24,
  },
  featureList: {
    gap: 10,
  },
  featureCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderWidth: 1,
    borderColor: `${PRIMARY}10`,
  },
  featureIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  checkIconWrap: {
    backgroundColor: PRIMARY,
  },
  heartIconWrap: {
    backgroundColor: "#F97316",
  },
  featureTextStrong: {
    fontSize: 14,
    lineHeight: 22,
    color: "#334155",
    fontWeight: "700",
  },
  contactList: {
    gap: 8,
  },
  linkRow: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: `${PRIMARY}10`,
  },
  linkText: {
    fontSize: 14,
    color: "#1E293B",
    fontWeight: "600",
  },
  socialRow: {
    flexDirection: "row",
    gap: 10,
  },
  socialCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  socialIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  socialTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1E293B",
  },
  socialHandle: {
    fontSize: 11,
    color: "#94A3B8",
  },
  copyright: {
    textAlign: "center",
    fontSize: 12,
    color: "#CBD5E1",
    marginBottom: 8,
  },
});
