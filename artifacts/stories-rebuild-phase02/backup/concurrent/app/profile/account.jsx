import { formFieldStyle, formContainerStyle } from "../src/theme/formInput";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AppButton from "../components/AppButton";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import { queryClient } from "../src/lib/queryClient";
import apiClient from "../src/lib/apiClient";
import { queryKeys } from "../src/services/queryOptions";

const PRIMARY = "#A34A38";

export default function AccountScreen() {
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const { data: profile } = useProfileQuery();
  const email = profile?.email || "";

  const saveEmail = async () => {
    const next = newEmail.trim();
    if (!next) return;
    try {
      const response = await apiClient.post("/profile", { email: next });
      queryClient.setQueryData(queryKeys.profile(), response?.data || { ...(profile || {}), email: next });
      await queryClient.invalidateQueries({ queryKey: queryKeys.profile() });
      setNewEmail("");
      Alert.alert("Başarılı", "E-posta güncellendi.");
    } catch (e) {
      const message = e?.response?.data?.message || "E-posta güncellenemedi.";
      Alert.alert("Hata", message);
    }
  };

  const [passwordSaving, setPasswordSaving] = useState(false);

  const savePassword = async () => {
    if (passwordSaving) return;
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert("Eksik Bilgi", "Şifre alanlarının tamamını doldurun.");
      return;
    }
    if (newPassword.length < 6) {
      Alert.alert("Hata", "Yeni şifre en az 6 karakter olmalı.");
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Hata", "Yeni şifreler eşleşmiyor.");
      return;
    }
    setPasswordSaving(true);
    try {
      await apiClient.post("/profile/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
        new_password_confirmation: confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      Alert.alert("Başarılı", "Şifren güncellendi.");
    } catch (e) {
      const message =
        e?.response?.data?.errors?.current_password?.[0] ||
        e?.response?.data?.errors?.new_password?.[0] ||
        e?.response?.data?.message ||
        "Şifre güncellenemedi.";
      Alert.alert("Hata", message);
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader title="E-posta ve Şifre" showBack onBackPress={() => router.back()} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.heroBlock}>
          <Text style={styles.heroTitle}>Hesap bilgilerini güvenle yönet</Text>
          <Text style={styles.heroText}>
            Giriş e-postanı güncelleyebilir, şifre alanlarını gözden geçirebilir ve hesabının güvenliğini tek yerden takip edebilirsin.
          </Text>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <View style={styles.iconWrap}>
              <Ionicons name="mail-outline" size={18} color={PRIMARY} />
            </View>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>E-posta Adresi</Text>
              <Text style={styles.sectionText}>Mevcut giriş adresin aşağıda görünüyor.</Text>
            </View>
          </View>

          <View style={styles.currentBox}>
            <TurkishUppercaseText style={styles.currentLabel}>Şu an kayıtlı</TurkishUppercaseText>
            <Text style={styles.currentValue}>{email || "E-posta eklenmedi"}</Text>
          </View>

          <Field
            label="Yeni E-posta"
            value={newEmail}
            onChangeText={setNewEmail}
            placeholder="ornek@mail.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <AppButton title="E-postayı Güncelle" variant="primary" size="md" fullWidth onPress={saveEmail} />
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <View style={styles.iconWrap}>
              <Ionicons name="lock-closed-outline" size={18} color={PRIMARY} />
            </View>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>Şifre Değiştir</Text>
              <Text style={styles.sectionText}>Yeni şifre alanlarını hazırlayabilirsin.</Text>
            </View>
          </View>

          <PasswordField
            label="Mevcut Şifre"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            visible={showCurrent}
            setVisible={setShowCurrent}
          />
          <PasswordField
            label="Yeni Şifre"
            value={newPassword}
            onChangeText={setNewPassword}
            visible={showNew}
            setVisible={setShowNew}
          />
          <PasswordField
            label="Yeni Şifre (Tekrar)"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            visible={showConfirm}
            setVisible={setShowConfirm}
          />

          <AppButton
            title={passwordSaving ? "Güncelleniyor..." : "Şifreyi Güncelle"}
            variant="primary"
            size="md"
            fullWidth
            disabled={passwordSaving}
            onPress={savePassword}
          />

          <Text style={styles.helper}>
            Şifre güncelleme arayüzü hazır. Bu sürümde gerçek backend bağlantısı yalnızca e-posta güncellemede aktif.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  autoCapitalize,
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9AA3B2"
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        style={formFieldStyle(styles.input, false)}
      />
    </View>
  );
}

function PasswordField({ label, value, onChangeText, visible, setVisible }) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={formContainerStyle(styles.passwordWrap)}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!visible}
          placeholder="••••••••"
          placeholderTextColor="#9AA3B2"
          style={styles.passwordInput}
        />
        <TouchableOpacity style={styles.eyeBtn} onPress={() => setVisible((prev) => !prev)} activeOpacity={0.8}>
          <Ionicons name={visible ? "eye-outline" : "eye-off-outline"} size={18} color="#9AA3B2" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 10,
    paddingBottom: 0,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D8DDE7",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#121826",
  },
  headerPill: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
    gap: 16,
  },
  heroBlock: {
    gap: 6,
    marginBottom: 4,
  },
  heroTitle: {
    fontSize: 21,
    lineHeight: 28,
    fontWeight: "800",
    color: "#121826",
  },
  heroText: {
    fontSize: 14,
    lineHeight: 21,
    color: "#6B7280",
  },
  section: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EEF2F7",
    borderRadius: 24,
    padding: 16,
    gap: 14,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "#FFF4EE",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionCopy: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#121826",
  },
  sectionText: {
    fontSize: 13,
    lineHeight: 19,
    color: "#6B7280",
  },
  currentBox: {
    borderRadius: 18,
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 3,
  },
  currentLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: "#98A2B3",
  },
  currentValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#121826",
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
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
  passwordWrap: {
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    paddingLeft: 16,
    paddingRight: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  passwordInput: {
    flex: 1,
    color: "#121826",
    fontSize: 14,
  },
  eyeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButton: {
    height: 54,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  helper: {
    fontSize: 12,
    lineHeight: 18,
    color: "#98A2B3",
  },
});
