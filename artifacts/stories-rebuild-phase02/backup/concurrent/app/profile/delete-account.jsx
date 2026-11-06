import { formFieldStyle } from "../src/theme/formInput";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import AppButton from "../components/AppButton";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";
import { unregisterPushToken } from "../src/services/pushNotifications";
import { SectionCard } from "./_settingsShared";

export default function DeleteAccountScreen() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);

  const deleteAccount = async () => {
    if (loading) return;
    if (!password.trim() || !confirmation.trim()) {
      Alert.alert("Eksik Bilgi", "Şifre ve onay metnini doldur.");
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
      "Bu işlem geri alınamaz. Hesabın uygulamadan kaldırılacak.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Hesabı Sil",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              await apiClient.delete("/delete-account", {
                data: {
                  password,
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
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Hesabı Sil"
          subtitle="Kalıcı işlem"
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
        <View style={styles.summaryRow}>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>Kalıcı</Text>
            <Text style={styles.summaryLabel}>İşlem tipi</Text>
          </SectionCard>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>Geri alınmaz</Text>
            <Text style={styles.summaryLabel}>Sonuç</Text>
          </SectionCard>
        </View>

        <SectionCard style={styles.warningCard}>
          <View style={styles.warningTop}>
            <View style={styles.warningIconWrap}>
              <MaterialIcons name="warning-amber" size={22} color="#DC2626" />
            </View>
            <View style={styles.warningCopy}>
              <Text style={styles.warningTitle}>Bu işlem geri alınamaz</Text>
              <Text style={styles.warningText}>
                Hesabın silinince tekrar giriş yapamazsın. Profilin, erişimin ve bağlı oturumların kapatılır.
              </Text>
            </View>
          </View>
        </SectionCard>

        <SectionCard style={styles.formCard}>
          <Text style={styles.sectionTitle}>Onay Bilgileri</Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Şifren</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Şifreni gir"
              placeholderTextColor="#94A3B8"
              style={formFieldStyle(styles.input, false)}
            />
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
              style={formFieldStyle(styles.input, false)}
            />
            <Text style={styles.helper}>Devam etmek için "Hesabımı sil" yaz.</Text>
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
    gap: 14,
  },
  summaryRow: {
    flexDirection: "row",
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  summaryLabel: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: "#7C8798",
    textAlign: "center",
  },
  warningCard: {
    padding: 16,
    borderColor: "#F5D3D7",
    backgroundColor: "#FFF8F8",
  },
  warningTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  warningIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
  },
  warningCopy: {
    flex: 1,
  },
  warningTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#991B1B",
  },
  warningText: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 20,
    color: "#7F1D1D",
  },
  formCard: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 16,
  },
  fieldGroup: {
    gap: 8,
    marginBottom: 16,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#344054",
  },
  input: {
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    color: "#121826",
    fontSize: 14,
  },
  helper: {
    marginTop: 2,
    fontSize: 12,
    color: "#94A3B8",
  },
});
