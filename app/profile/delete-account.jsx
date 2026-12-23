import { backToSettings } from "../src/lib/settingsNavigation";
import { SETTINGS } from "../src/theme/settings";
import { formFieldStyle } from "../src/theme/formInput";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import AppButton from "../components/AppButton";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";
import { readActiveAccount } from "../src/services/accountSessions";
import { getAppleCredential } from "../src/services/appleAuth";
import { getGoogleIdToken } from "../src/services/googleAuth";
import { unregisterPushToken } from "../src/services/pushNotifications";
import { SectionCard } from "./_settingsShared";

export default function DeleteAccountScreen() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  // Google/Apple'a bagli hesaplar sifre yerine o hesapla dogrulayabilir.
  const [provider, setProvider] = useState(null);

  useEffect(() => {
    readActiveAccount()
      .then((session) => {
        if (Platform.OS === "ios" && session?.user?.apple_id) setProvider("Apple");
        else if (session?.user?.google_id) setProvider("Google");
      })
      .catch(() => {});
  }, []);

  const deleteAccount = async () => {
    if (loading) return;
    if ((!password.trim() && !provider) || !confirmation.trim()) {
      Alert.alert("Eksik Bilgi", provider ? "Onay metnini doldur." : "Şifre ve onay metnini doldur.");
      return;
    }

    // Türkçe klavyede "i" büyük harfte "İ" olur; küçük harfe indirip
    // sadece harf/boşluk bırakarak karşılaştır (kullanıcı takılmasın).
    const normalizedConfirmation = confirmation
      .trim()
      .toLocaleLowerCase("tr-TR")
      .replace(/[^a-zçğıöşü ]/g, "")
      .replace(/\s+/g, " ");
    if (normalizedConfirmation !== "hesabımı sil") {
      Alert.alert("Hata", 'Onay metni tam olarak "Hesabımı sil" olmalı.');
      return;
    }

    Alert.alert(
      "Hesabı Sil",
      "Bu işlem geri alınamaz. Hesabın ve içeriklerin kalıcı olarak silinecek.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Hesabı Sil",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              let proof = { password };
              if (!password.trim() && provider === "Apple") {
                const credential = await getAppleCredential();
                if (!credential) return;
                proof = { apple_token: credential.identityToken };
              } else if (!password.trim()) {
                const idToken = await getGoogleIdToken();
                if (!idToken) return;
                proof = { id_token: idToken };
              }
              await apiClient.delete("/delete-account", {
                data: {
                  ...proof,
                  confirmation: confirmation.trim(),
                },
              });
              await unregisterPushToken();
              await AsyncStorage.multiRemove(["token", "access_token", "refresh_token", "user"]);
              router.replace("/login");
            } catch (e) {
              const message = e?.response?.data?.message || "Hesap silinemedi.";
              Alert.alert("Hata", message);
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Hesabı Sil"

          showBack
          onBackPress={backToSettings}
          centerTitle={false}
          bordered={false}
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


        <SectionCard style={styles.warningCard}>
          <View style={styles.warningTop}>
            <View style={styles.warningIconWrap}>
              <MaterialIcons name="warning-amber" size={22} color="#DC2626" />
            </View>
            <View style={styles.warningCopy}>
              <Text style={styles.warningTitle}>Bu işlem geri alınamaz</Text>
              <Text style={styles.warningText}>
                Profilin, gönderilerin, mesajların, ruh hali kayıtların ve yüklediğin dosyalar kalıcı olarak silinir. Ödeme, abonelik ve sözleşme onay kayıtları yasal süre boyunca saklanır.
              </Text>
            </View>
          </View>
        </SectionCard>

        <SectionCard style={styles.formCard}>
          <Text style={styles.sectionTitle}>Onay Bilgileri</Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>{provider ? "Şifren (isteğe bağlı)" : "Şifren"}</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Şifreni gir"
              placeholderTextColor="#94A3B8"
              style={formFieldStyle(styles.input, false, { compact: true })}
            />
            {provider ? (
              <Text style={styles.helper}>Şifreni boş bırakırsan {provider} hesabınla doğrulama istenir.</Text>
            ) : null}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Onay Metni</Text>
            <TextInput
              value={confirmation}
              onChangeText={setConfirmation}
              placeholder="Hesabımı sil"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              autoCorrect={false}
              style={formFieldStyle(styles.input, false, { compact: true })}
            />
            <Text style={styles.helper}>Devam etmek için {"\"Hesabımı sil\""} yaz.</Text>
          </View>
        </SectionCard>

        <AppButton
          title="Hesabı Sil"
          variant="danger"
          size="lg"
          fullWidth
          loading={loading}
          onPress={deleteAccount}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: SETTINGS.page,
  headerShell: SETTINGS.headerShell,
  headerIconButton: { borderWidth: 0, backgroundColor: SETTINGS.surface },
  headerTitle: SETTINGS.headerTitle,
  headerSubtitle: SETTINGS.headerSubtitle,
  scrollContent: { ...SETTINGS.content, paddingBottom: 24, gap: 12 },
  summaryRow: { flexDirection: "row", borderRadius: SETTINGS.radius, overflow: "hidden" },
  summaryCard: { flex: 1, borderWidth: 0, borderRadius: 0, backgroundColor: SETTINGS.surface, paddingVertical: 8, paddingHorizontal: 10 },
  summaryValue: SETTINGS.label,
  summaryLabel: { ...SETTINGS.caption, marginTop: 2 },
  warningCard: { ...SETTINGS.card, backgroundColor: SETTINGS.errorSoft, borderColor: "transparent" },
  warningTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  warningIconWrap: { ...SETTINGS.icon, backgroundColor: "transparent" },
  warningCopy: {
    flex: 1,
  },
  warningTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#991B1B",
  },
  warningText: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 20,
    color: "#7F1D1D",
  },
  formCard: { ...SETTINGS.card, gap: 16 },
  sectionTitle: SETTINGS.label,
  fieldGroup: { gap: 6 },
  fieldLabel: SETTINGS.label,
  input: {
    minHeight: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SETTINGS.border,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    color: SETTINGS.text,
    fontSize: 14,
  },
  helper: {
    marginTop: 2,
    fontSize: 12,
    color: SETTINGS.textSoft,
  },
});
