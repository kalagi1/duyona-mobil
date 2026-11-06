import { forceLogout } from "../src/services/sessionGuard";
import { formFieldStyle, formContainerStyle } from "../src/theme/formInput";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { InputAccessoryView, Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AppButton from "../components/AppButton";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const PASSWORD_ACCESSORY = "account-password-actions";

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const passwordRefs = useRef({});
  const emailRef = useRef(null);
  const codeRef = useRef(null);
  const focusedInput = useRef(null);
  const [focusedPassword, setFocusedPassword] = useState("current");
  const revealFocusedInput = useCallback(() => {
    const scroll = scrollRef.current;
    const input = focusedInput.current;
    if (!scroll || !input) return;
    // The scroll responder measures the input inside its content, while the
    // keyboard frame uses window coordinates. Include the fixed header's offset.
    scroll.getNativeScrollRef()?.measureInWindow((_x, top) => {
      if (focusedInput.current === input) scroll.scrollResponderScrollNativeHandleToKeyboard(input, Math.max(0, top) + 24, true);
    });
  }, []);
  const focusPassword = (key) => {
    focusedInput.current = passwordRefs.current[key];
    setFocusedPassword(key);
    revealFocusedInput();
  };
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", revealFocusedInput);
    const resize = Keyboard.addListener("keyboardDidChangeFrame", revealFocusedInput);
    return () => { show.remove(); resize.remove(); };
  }, [revealFocusedInput]);
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const { data: profile } = useProfileQuery();
  const email = profile?.email || "";

  const [passwordSaving, setPasswordSaving] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState("");
  const [now, setNow] = useState(Date.now);
  const saving = useRef(false);
  useEffect(() => {
    if (!challenge) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [challenge]);
  const retrySeconds = challenge ? Math.max(0, Math.ceil((challenge.retryAt - now) / 1000)) : 0;
  const expiresSeconds = challenge ? Math.max(0, Math.ceil((challenge.expiresAt - now) / 1000)) : 0;

  const submitSecurity = async (purpose, resend = false) => {
    if (saving.current) return;
    if (!currentPassword) { Alert.alert("Mevcut şifre gerekli", "İşlemi doğrulamak için mevcut şifreni gir."); return; }
    if (purpose === "email" && !newEmail.trim()) { Alert.alert("E-posta gerekli", "Yeni e-posta adresini gir."); return; }
    const target = purpose === "email" ? newEmail.trim() : "password";
    const needsCode = resend || !challenge || challenge.purpose !== purpose || challenge.target !== target;
    if (!needsCode && !/^\d{6}$/.test(code)) { Alert.alert("Kod gerekli", "Kayıtlı e-postana gelen 6 haneli kodu gir."); return; }
    saving.current = true; setPasswordSaving(true);
    try {
      if (needsCode) {
        const { data } = await apiClient.post("/profile/security-code", {
          current_password: currentPassword, purpose, ...(purpose === "email" ? { new_email: target } : {}),
        });
        const time = Date.now(); setNow(time); setCode("");
        setChallenge({ purpose, target, retryAt: time + (data.retry_after || 60) * 1000, expiresAt: time + (data.expires_in || 600) * 1000 });
        Alert.alert("Kod gönderildi", "Doğrulama kodunu kayıtlı e-posta adresine gönderdik.");
      } else {
        const { data } = await apiClient.post(purpose === "email" ? "/profile/change-email" : "/profile/change-password", {
          current_password: currentPassword, code,
          ...(purpose === "email" ? { new_email: target } : { new_password: newPassword, new_password_confirmation: confirmPassword }),
        });
        setCurrentPassword(""); setNewPassword(""); setConfirmPassword(""); setCode(""); setChallenge(null); setNewEmail("");
        await forceLogout({ title: "İşlem tamamlandı", message: data.message || "Hesap bilgilerin güncellendi. Yeniden giriş yap." });
        router.replace("/login");
      }
    } catch (error) {
      const data = error?.response?.data;
      if (data?.retry_after && challenge) setChallenge(previous => ({ ...previous, retryAt: Date.now() + data.retry_after * 1000 }));
      if (data?.code === "CODE_EXPIRED") setCode("");
      Alert.alert("İşlem tamamlanamadı", Object.values(data?.errors || {})?.[0]?.[0] || data?.message || "İşlem tamamlanamadı. Tekrar dene.");
    } finally { saving.current = false; setPasswordSaving(false); }
  };
  const saveEmail = () => submitSecurity("email");
  const savePassword = () => {
    if (!currentPassword || !newPassword || !confirmPassword) { Alert.alert("Eksik Bilgi", "Şifre alanlarının tamamını doldur."); return; }
    if (newPassword.length < 8) { Alert.alert("Hata", "Yeni şifre en az 8 karakter olmalı."); return; }
    if (newPassword !== confirmPassword) { Alert.alert("Hata", "Yeni şifreler eşleşmiyor."); return; }
    return submitSecurity("password");
  };
  const continuePassword = () => {
    const next = focusedPassword === "current" ? "new" : focusedPassword === "new" ? "confirm" : null;
    if (next) passwordRefs.current[next]?.focus();
    else { Keyboard.dismiss(); savePassword(); }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader title="E-posta ve Şifre" showBack onBackPress={() => router.back()} />
      </View>

      <ScrollView ref={scrollRef} style={styles.scroll} showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        contentInsetAdjustmentBehavior="never" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}>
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
            inputRef={emailRef}
            onFocus={() => { focusedInput.current = emailRef.current; revealFocusedInput(); }}
            label="Yeni E-posta"
            value={newEmail}
            onChangeText={setNewEmail}
            placeholder="ornek@mail.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Text style={styles.helper}>Mevcut şifreni aşağıya gir. Doğrulama kodu şu an kayıtlı olan e-postana gönderilir.</Text>
          <AppButton title={challenge?.purpose === "email" ? "Kodu Doğrula ve E-postayı Güncelle" : "E-posta Değişikliği İçin Kod Gönder"} disabled={passwordSaving} variant="primary" size="md" fullWidth onPress={saveEmail} />
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <View style={styles.iconWrap}>
              <Ionicons name="lock-closed-outline" size={18} color={PRIMARY} />
            </View>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>Şifre Değiştir</Text>
              <Text style={styles.sectionText}>Mevcut şifreni ve kayıtlı e-postana gelen kodu doğrula.</Text>
            </View>
          </View>

          <PasswordField
            accessoryKey="current"
            inputRef={node => { passwordRefs.current.current = node; }}
            onFocus={() => focusPassword("current")}
            returnKeyType="next"
            onSubmitEditing={() => passwordRefs.current.new?.focus()}
            textContentType="password"
            label="Mevcut Şifre"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            visible={showCurrent}
            setVisible={setShowCurrent}
          />
          <PasswordField
            accessoryKey="new"
            inputRef={node => { passwordRefs.current.new = node; }}
            onFocus={() => focusPassword("new")}
            returnKeyType="next"
            onSubmitEditing={() => passwordRefs.current.confirm?.focus()}
            textContentType="newPassword"
            label="Yeni Şifre"
            value={newPassword}
            onChangeText={setNewPassword}
            visible={showNew}
            setVisible={setShowNew}
          />
          <PasswordField
            accessoryKey="confirm"
            inputRef={node => { passwordRefs.current.confirm = node; }}
            onFocus={() => focusPassword("confirm")}
            returnKeyType="done"
            onSubmitEditing={() => { Keyboard.dismiss(); savePassword(); }}
            textContentType="newPassword"
            label="Yeni Şifre (Tekrar)"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            visible={showConfirm}
            setVisible={setShowConfirm}
          />

          <AppButton
            title={passwordSaving ? "İşleniyor..." : challenge?.purpose === "password" ? "Kodu Doğrula ve Şifreyi Güncelle" : "Doğrulama Kodu Gönder"}
            variant="primary"
            size="md"
            fullWidth
            disabled={passwordSaving}
            onPress={savePassword}
          />

          <Text style={styles.helper}>
            Yeni şifre en az 8 karakter olmalı. Başarılı değişiklikte tüm cihazlardaki oturumlar kapatılır.
          </Text>
        </View>
        {challenge && <View style={styles.section}>
          <Text style={styles.sectionTitle}>{challenge.purpose === "password" ? "Şifre" : "E-posta"} değişikliğini doğrula</Text>
          <Text style={styles.sectionText}>Kod kayıtlı e-postana gönderildi. {expiresSeconds > 0 ? `${Math.floor(expiresSeconds / 60)}:${String(expiresSeconds % 60).padStart(2, "0")} kaldı.` : "Kodun süresi doldu; yeni kod iste."}</Text>
          <Field inputRef={codeRef} onFocus={() => { focusedInput.current = codeRef.current; revealFocusedInput(); }} label="E-posta doğrulama kodu" value={code} onChangeText={value => setCode(value.replace(/\D/g, "").slice(0, 6))} placeholder="6 haneli kod" keyboardType="number-pad" autoCapitalize="none" maxLength={6} textContentType="oneTimeCode" autoComplete="one-time-code" />
          <AppButton title={passwordSaving ? "İşleniyor..." : "Kodu Doğrula ve Onayla"} disabled={passwordSaving || code.length !== 6 || expiresSeconds === 0} onPress={challenge.purpose === "password" ? savePassword : saveEmail} fullWidth />
          <AppButton title={retrySeconds > 0 ? `Tekrar gönder (${retrySeconds} sn)` : "Kodu tekrar gönder"} disabled={passwordSaving || retrySeconds > 0} onPress={() => submitSecurity(challenge.purpose, true)} variant="secondary" fullWidth />
          <AppButton title="Vazgeç" disabled={passwordSaving} onPress={() => { setCode(""); setChallenge(null); }} variant="secondary" fullWidth />
        </View>}
      </ScrollView>
      {Platform.OS === "ios" && ["current", "new", "confirm"].map(key => <InputAccessoryView key={key} nativeID={`${PASSWORD_ACCESSORY}-${key}`} backgroundColor="#FFFFFF">
        <View style={styles.keyboardActions}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Klavyeyi kapat" onPress={() => Keyboard.dismiss()} style={styles.keyboardClose}>
            <Text style={styles.keyboardCloseText}>Kapat</Text>
          </TouchableOpacity>
          <AppButton title="Devam" accessibilityLabel="Şifre işlemine devam et" disabled={passwordSaving} onPress={continuePassword} />
        </View>
      </InputAccessoryView>)}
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
  inputRef,
  ...props
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        ref={inputRef}
        accessibilityLabel={label}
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

function PasswordField({ label, value, onChangeText, visible, setVisible, inputRef, accessoryKey, ...inputProps }) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={formContainerStyle(styles.passwordWrap)}>
        <TextInput
          {...inputProps}
          ref={inputRef}
          accessibilityLabel={label}
          inputAccessoryViewID={Platform.OS === "ios" ? `${PASSWORD_ACCESSORY}-${accessoryKey}` : undefined}
          autoCapitalize="none"
          autoCorrect={false}
          submitBehavior={inputProps.returnKeyType === "next" ? "submit" : "blurAndSubmit"}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!visible}
          placeholder="••••••••"
          placeholderTextColor="#9AA3B2"
          style={styles.passwordInput}
        />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${label} ${visible ? "gizle" : "göster"}`} accessibilityState={{ selected: visible }} style={styles.eyeBtn} onPress={() => setVisible((prev) => !prev)} activeOpacity={0.8}>
          <Ionicons name={visible ? "eye-outline" : "eye-off-outline"} size={18} color="#9AA3B2" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  keyboardActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8 },
  keyboardClose: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  keyboardCloseText: { color: PRIMARY, fontSize: 15, fontWeight: "600" },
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
    width: 44,
    height: 44,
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
