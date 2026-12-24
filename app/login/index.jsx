import { formContainerStyle } from "../src/theme/formInput";
import AgreementModal from "../components/AgreementModal";
import { getLoginLegalContent } from "../src/lib/legalContent";
import AuthBrandIntro from "../components/auth/AuthBrandIntro";
import GoogleLogo from "../components/auth/GoogleLogo";
import { AppBackButton } from "../components/AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import AppAlert from "../components/AppAlert";
import AuthOtpModal from "../components/auth/AuthOtpModal";
import { fetchPublicAuthBranding } from "../src/services/siteContentService";
import { carrySharedContent, sharedContentAfterLogin } from "../src/lib/shareLinks";
import * as authService from "../src/services/authService";
import { loginWithApple } from "../src/services/appleAuth";
import { loginWithGoogle } from "../src/services/googleAuth";
import { clearPendingReset, readPendingReset, savePendingReset } from "../src/services/pendingPasswordReset";

const PRIMARY = "#A34A38";
const BG = "#FAFAF9";

export const unstable_settings = {
  headerShown: false,
};

const isValidEmail = (value) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());

const maskEmail = (email) => {
  const value = String(email || "").trim();
  const atIndex = value.indexOf("@");
  if (atIndex <= 0) return value;
  const name = value.slice(0, atIndex);
  const domain = value.slice(atIndex);
  const visible = name.slice(0, Math.min(2, name.length));
  return `${visible}${"*".repeat(Math.max(name.length - visible.length, 1))}${domain}`;
};

function AuthInput({
  icon,
  label,
  placeholder,
  value,
  onChangeText,
  secureTextEntry = false,
  onFocusChange,
}) {
  const [focused, setFocused] = useState(false);
  const [show, setShow] = useState(false);

  return (
    <View style={styles.inputBlock}>
      {label ? <Text style={styles.inputLabel}>{label}</Text> : null}
      <View style={[formContainerStyle(styles.inputWrap), focused && styles.inputWrapFocused]}>
        <Ionicons
          name={icon}
          size={20}
          color={focused ? PRIMARY : "#98A2B3"}
          style={styles.inputIcon}
        />
        <TextInput
          style={styles.input}
          accessibilityLabel={label}
          placeholder={placeholder}
          placeholderTextColor="#98A2B3"
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={secureTextEntry && !show}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={secureTextEntry ? "current-password" : "username"}
          textContentType={secureTextEntry ? "password" : "username"}
          onFocus={() => {
            setFocused(true);
            onFocusChange?.(true);
          }}
          onBlur={() => {
            setFocused(false);
            onFocusChange?.(false);
          }}
        />
        {secureTextEntry ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={show ? "Şifreyi gizle" : "Şifreyi göster"}
            onPress={() => setShow((prev) => !prev)}
            style={styles.eyeBtn}
          >
            <Ionicons
              name={show ? "eye-outline" : "eye-off-outline"}
              size={22}
              color="#98A2B3"
            />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const { from } = params;
  const addingAccount = params.add_account === "1";
  const loginRequest = useRef(null);
  const forgotStarted = useRef(false);
  useEffect(() => () => loginRequest.current?.abort(), []);
  const [legalSheet, setLegalSheet] = useState(null);
  const [identifier, setIdentifier] = useState(addingAccount && typeof params.account_username === "string" ? params.account_username : "");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successAlertVisible, setSuccessAlertVisible] = useState(false);
  const [forgotVisible, setForgotVisible] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState("");
  const [forgotCodeVisible, setForgotCodeVisible] = useState(false);
  const [forgotCode, setForgotCode] = useState("");
  const [forgotCodeLoading, setForgotCodeLoading] = useState(false);
  const [forgotCodeError, setForgotCodeError] = useState("");
  const [forgotResendLoading, setForgotResendLoading] = useState(false);
  const [forgotEmailMasked, setForgotEmailMasked] = useState("");
  const [resetVisible, setResetVisible] = useState(false);
  const [resetPassword, setResetPassword] = useState("");
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState("");
  const [authBranding, setAuthBranding] = useState({
    logoUrl: "",
    logoAlt: "Duyona",
  });


  useEffect(() => {
    if (from === "register") {
      setSuccessAlertVisible(true);
    }
  }, [from]);

  useEffect(() => {
    let cancelled = false;

    const loadAuthBranding = async () => {
      try {
        const branding = await fetchPublicAuthBranding();
        if (!cancelled) {
          setAuthBranding(branding);
        }
      } catch {
        // Varsayilan lokal logo ile devam eder.
      }
    };

    loadAuthBranding();

    return () => {
      cancelled = true;
    };
  }, []);

  const resumeForgotPassword = (pending) => {
    setForgotIdentifier(pending.email);
    setForgotEmailMasked(pending.emailMasked || maskEmail(pending.email));
    setForgotCode("");
    setForgotCodeError("");
    setResetError("");
    if (pending.step === "password") setResetVisible(true);
    else setForgotCodeVisible(true);
  };

  // Koda bakmak icin e-postaya gecildiginde uygulama kapanmissa kod adimina don.
  useEffect(() => {
    if (addingAccount) return undefined;
    let cancelled = false;
    readPendingReset().then((pending) => {
      if (pending && !cancelled && !forgotStarted.current && !loginRequest.current) resumeForgotPassword(pending);
    });
    return () => {
      cancelled = true;
    };
  }, [addingAccount]);

  useEffect(() => {
    if (!forgotVisible) {
      setForgotError("");
      setForgotLoading(false);
    }
  }, [forgotVisible]);

  const startLogin = async () => {
    if (loginRequest.current) return;
    if (!identifier.trim() || !password.trim()) {
      setError("E-posta adresini veya kullanıcı adını ve şifreni gir.");
      return;
    }

    const request = new AbortController();
    loginRequest.current = request;
    setLoading(true);
    setError("");

    try {
      await authService.login(identifier.trim(), password, addingAccount ? { signal: request.signal, addingAccount } : undefined);
      if (addingAccount && request.signal.aborted) return;
      void clearPendingReset();
      if (addingAccount && router.canGoBack()) router.back();
      else router.replace(sharedContentAfterLogin(params) || "/");
    } catch (err) {
      if (!request.signal.aborted) {
        setError(err?.code === "ACCOUNT_STORAGE_UNAVAILABLE" ? err.message : err?.response?.data?.message || "Giriş yapılamadı.");
      }
    } finally {
      loginRequest.current = null;
      if (!request.signal.aborted) setLoading(false);
    }
  };

  const startSocialLogin = async (signIn, provider) => {
    if (loginRequest.current) return;
    const request = new AbortController();
    loginRequest.current = request;
    setLoading(true);
    setError("");
    try {
      const done = await signIn(addingAccount ? { signal: request.signal, addingAccount } : undefined);
      if (!done || request.signal.aborted) return;
      void clearPendingReset();
      if (addingAccount && router.canGoBack()) router.back();
      else router.replace(sharedContentAfterLogin(params) || "/");
    } catch (err) {
      if (request.signal.aborted) return;
      console.warn(`${provider} girisi:`, err?.code, err?.message);
      setError(err?.code === "ACCOUNT_STORAGE_UNAVAILABLE" ? err.message : err?.response?.data?.message || `${provider} ile giriş yapılamadı.`);
    } finally {
      loginRequest.current = null;
      setLoading(false);
    }
  };

  const openForgotPassword = async () => {
    if (forgotStarted.current) return;
    forgotStarted.current = true;
    const pending = await readPendingReset();
    if (pending) {
      resumeForgotPassword(pending);
      return;
    }
    setForgotIdentifier("");
    setForgotError("");
    setForgotCode("");
    setForgotCodeError("");
    setResetPassword("");
    setResetPasswordConfirm("");
    setResetError("");
    setForgotVisible(true);
  };

  // Telefonun geri tusu: pencere kapanir ama gelen kod gecerli kalir;
  // "Şifremi Unuttum" yeniden acilinca ayni adimdan devam edilir.
  const hideForgotPasswordFlow = () => {
    forgotStarted.current = false;
    setForgotCodeVisible(false);
    setResetVisible(false);
  };

  const closeForgotPasswordFlow = () => {
    forgotStarted.current = false;
    void clearPendingReset();
    setForgotVisible(false);
    setForgotCodeVisible(false);
    setResetVisible(false);
    setForgotLoading(false);
    setForgotCodeLoading(false);
    setForgotResendLoading(false);
    setResetLoading(false);
    setForgotError("");
    setForgotCodeError("");
    setResetError("");
    setForgotCode("");
    setForgotEmailMasked("");
    setResetPassword("");
    setResetPasswordConfirm("");
  };

  const submitForgotPasswordRequest = async () => {
    const email = forgotIdentifier.trim();
    if (!isValidEmail(email)) {
      setForgotError("Geçerli bir e-posta adresi gir.");
      return;
    }

    setForgotLoading(true);
    setForgotError("");

    try {
      const response = await authService.requestForgotPasswordCode(email);
      const emailMasked = response?.email_masked || maskEmail(email);
      await savePendingReset({ email, emailMasked });
      setForgotIdentifier(email);
      setForgotEmailMasked(emailMasked);
      setForgotCode("");
      setForgotVisible(false);
      setForgotCodeVisible(true);
    } catch (err) {
      setForgotError(err?.response?.data?.message || "Kod gönderilemedi.");
    } finally {
      setForgotLoading(false);
    }
  };

  const resendForgotPasswordCode = async () => {
    const email = forgotIdentifier.trim();
    if (!isValidEmail(email)) return;
    setForgotResendLoading(true);
    setForgotCodeError("");
    try {
      const response = await authService.requestForgotPasswordCode(email);
      const emailMasked = response?.email_masked || forgotEmailMasked;
      await savePendingReset({ email, emailMasked });
      setForgotEmailMasked(emailMasked);
    } catch (err) {
      setForgotCodeError(
        err?.response?.data?.message || "Kod yeniden gönderilemedi.",
      );
    } finally {
      setForgotResendLoading(false);
    }
  };

  const verifyForgotCode = async () => {
    if (forgotCode.length !== 6) {
      setForgotCodeError("6 haneli kodu gir.");
      return;
    }

    setForgotCodeLoading(true);
    setForgotCodeError("");

    try {
      await authService.verifyForgotPasswordCode(
        forgotIdentifier.trim(),
        forgotCode,
      );
      await savePendingReset({ email: forgotIdentifier.trim(), emailMasked: forgotEmailMasked, step: "password" });
      setForgotCodeVisible(false);
      setResetVisible(true);
    } catch (err) {
      setForgotCodeError(err?.response?.data?.message || "Kod doğrulanamadı.");
    } finally {
      setForgotCodeLoading(false);
    }
  };

  const submitPasswordReset = async () => {
    if (!resetPassword.trim() || !resetPasswordConfirm.trim()) {
      setResetError("Yeni şifre ve tekrar alanı zorunlu.");
      return;
    }

    if (resetPassword.length < 6) {
      setResetError("Şifre en az 6 karakter olmalı.");
      return;
    }

    if (resetPassword !== resetPasswordConfirm) {
      setResetError("Şifreler eşleşmiyor.");
      return;
    }

    setResetLoading(true);
    setResetError("");

    try {
      await authService.resetForgotPassword(
        forgotIdentifier.trim(),
        resetPassword,
        resetPasswordConfirm,
      );
      closeForgotPasswordFlow();
      Alert.alert("Şifre Güncellendi", "Yeni şifrenle giriş yapabilirsin.");
    } catch (err) {
      setResetError(err?.response?.data?.message || "Şifre güncellenemedi.");
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="dark" backgroundColor={BG} translucent={false} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: addingAccount ? 12 : 48,
              paddingBottom: Math.max(insets.bottom, 12),
            },
            addingAccount && styles.addAccountScroll,
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          automaticallyAdjustKeyboardInsets={false}
          showsVerticalScrollIndicator={false}
        >
          {addingAccount && <AppBackButton onPress={() => router.canGoBack() ? router.back() : router.replace("/")} disabled={loading} />}
          <AuthBrandIntro branding={authBranding} />

          <View style={styles.formInner}>
            <AuthInput
              icon="person-outline"
              label="E-posta veya kullanıcı adı"
              placeholder="E-posta adresin veya kullanıcı adın"
              value={identifier}
              onChangeText={setIdentifier}
            />
            <AuthInput
              icon="lock-closed-outline"
              label="Şifre"
              placeholder="••••••"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={styles.forgotBtn}
              onPress={openForgotPassword}
            >
              <Text style={styles.forgotText}>Şifremi Unuttum</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
              onPress={startLogin}
              disabled={loading}
            >
              <Text style={styles.primaryBtnText}>
                {loading ? "Giriş Yapılıyor..." : "Giriş Yap"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.googleBtn, loading && styles.primaryBtnDisabled]}
              onPress={() => startSocialLogin(loginWithGoogle, "Google")}
              disabled={loading}
              accessibilityRole="button"
            >
              <GoogleLogo />
              <Text style={styles.googleBtnText}>Google ile devam et</Text>
            </TouchableOpacity>

            {Platform.OS === "ios" && (
              <TouchableOpacity
                style={[styles.appleBtn, loading && styles.primaryBtnDisabled]}
                onPress={() => startSocialLogin(loginWithApple, "Apple")}
                disabled={loading}
                accessibilityRole="button"
              >
                <Ionicons name="logo-apple" size={20} color="#fff" />
                <Text style={styles.appleBtnText}>Apple ile devam et</Text>
              </TouchableOpacity>
            )}

            {!addingAccount && (
              <Text style={styles.helperText}>
                Hesabın yok mu?{" "}
                <Text
                  style={styles.helperLink}
                  onPress={() => router.push({ pathname: "/register", params: carrySharedContent(params) })}
                >
                  Kayıt Ol
                </Text>
              </Text>
            )}

            <Text style={styles.terms}>
              Devam ederek{" "}
              <Text
                style={styles.termsLink}
                onPress={() => setLegalSheet("terms")}
              >
                Kullanım Koşulları
              </Text>{" "}
              ve{" "}
              <Text
                style={styles.termsLink}
                onPress={() => setLegalSheet("privacy")}
              >
                Gizlilik Politikası
              </Text>
              {"'nı"} kabul etmiş olursun.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={forgotVisible}
        transparent
        animationType="slide"
        onRequestClose={closeForgotPasswordFlow}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <KeyboardAvoidingView
            style={styles.modalKeyboardShell}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            keyboardVerticalOffset={Platform.OS === "ios" ? insets.top + 12 : 0}
          >
            <View style={styles.modalOverlay}>
              <TouchableWithoutFeedback onPress={() => {}}>
                <ScrollView
                  contentContainerStyle={styles.modalScrollContent}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode={
                    Platform.OS === "ios" ? "interactive" : "on-drag"
                  }
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                >
                  <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) }]}>
                    <TouchableOpacity
                      style={styles.modalCloseBtn}
                      onPress={closeForgotPasswordFlow}
                    >
                      <Ionicons name="close" size={22} color="#475569" />
                    </TouchableOpacity>

                    <View style={styles.modalIconWrap}>
                      <Ionicons name="key-outline" size={28} color="#fff" />
                    </View>

                    <Text style={styles.modalTitle}>Şifremi Unuttum</Text>
                    <Text style={styles.modalSubtitle}>
                      Kayıtlı e-posta adresini gir. Şifre sıfırlama kodunu
                      e-posta ile gönderelim.
                    </Text>

                    <View style={formContainerStyle(styles.modalInputWrap)}>
                      <Ionicons
                        name="mail-outline"
                        size={20}
                        color="#94A3B8"
                      />
                      <TextInput
                        style={styles.modalInput}
                        placeholder="ornek@duyona.com"
                        placeholderTextColor="#94A3B8"
                        value={forgotIdentifier}
                        onChangeText={setForgotIdentifier}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="done"
                        onSubmitEditing={submitForgotPasswordRequest}
                      />
                    </View>

                    {forgotError ? (
                      <Text style={styles.modalErrorText}>{forgotError}</Text>
                    ) : null}

                    <TouchableOpacity
                      style={[
                        styles.modalPrimaryBtn,
                        forgotLoading && styles.primaryBtnDisabled,
                      ]}
                      onPress={submitForgotPasswordRequest}
                      disabled={forgotLoading}
                    >
                      <Text style={styles.modalPrimaryText}>
                        {forgotLoading
                          ? "Kod Gönderiliyor..."
                          : "E-posta Kodu Gönder"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </TouchableWithoutFeedback>
            </View>
          </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
      </Modal>

      <AgreementModal
        visible={Boolean(legalSheet)}
        title={legalSheet === "terms" ? "Kullanım Koşulları" : "Gizlilik Politikası"}
        content={legalSheet ? getLoginLegalContent(legalSheet) : ""}
        readOnly
        confirmLabel="Kapat"
        onClose={() => setLegalSheet(null)}
        onConfirm={() => setLegalSheet(null)}
      />

      <AuthOtpModal
        visible={forgotCodeVisible}
        title="E-posta Doğrulama"
        subtitle={
          forgotEmailMasked
            ? `${forgotEmailMasked} adresine gelen 6 haneli kodu gir.`
            : "E-postana gelen 6 haneli kodu gir."
        }
        code={forgotCode}
        setCode={setForgotCode}
        onClose={closeForgotPasswordFlow}
        onBack={hideForgotPasswordFlow}
        onConfirm={verifyForgotCode}
        onResend={resendForgotPasswordCode}
        loading={forgotCodeLoading}
        resendLoading={forgotResendLoading}
        error={forgotCodeError}
      />

      <AppAlert
        visible={successAlertVisible}
        title="Kayıt Başarılı"
        message="Hesabın oluşturuldu. Bilgilerini girerek giriş yapabilirsin."
        buttonText="Girişe Devam Et"
        iconName="checkmark"
        onClose={() => setSuccessAlertVisible(false)}
      />

      <Modal
        visible={resetVisible}
        transparent
        animationType="slide"
        onRequestClose={hideForgotPasswordFlow}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <KeyboardAvoidingView
            style={styles.modalKeyboardShell}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            keyboardVerticalOffset={Platform.OS === "ios" ? insets.top + 12 : 0}
          >
            <View style={styles.modalOverlay}>
              <TouchableWithoutFeedback onPress={() => {}}>
                <ScrollView
                  contentContainerStyle={styles.modalScrollContent}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode={
                    Platform.OS === "ios" ? "interactive" : "on-drag"
                  }
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                >
                  <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) }]}>
                    <TouchableOpacity
                      style={styles.modalCloseBtn}
                      onPress={closeForgotPasswordFlow}
                    >
                      <Ionicons name="close" size={22} color="#475569" />
                    </TouchableOpacity>

                    <View style={styles.modalIconWrap}>
                      <Ionicons
                        name="shield-checkmark-outline"
                        size={28}
                        color="#fff"
                      />
                    </View>

                    <Text style={styles.modalTitle}>Yeni Şifre Oluştur</Text>
                    <Text style={styles.modalSubtitle}>
                      Hesabın doğrulandı. Şimdi yeni şifreni belirleyebilirsin.
                    </Text>

                    <View style={styles.resetInputsWrap}>
                      <AuthInput
                        icon="lock-closed-outline"
                        placeholder="Yeni şifre"
                        value={resetPassword}
                        onChangeText={setResetPassword}
                        secureTextEntry
                      />
                      <View style={styles.resetInputsSpacer} />
                      <AuthInput
                        icon="lock-closed-outline"
                        placeholder="Şifre tekrar"
                        value={resetPasswordConfirm}
                        onChangeText={setResetPasswordConfirm}
                        secureTextEntry
                      />
                    </View>

                    {resetError ? (
                      <Text style={styles.modalErrorText}>{resetError}</Text>
                    ) : null}

                    <TouchableOpacity
                      style={[
                        styles.modalPrimaryBtn,
                        resetLoading && styles.primaryBtnDisabled,
                      ]}
                      onPress={submitPasswordReset}
                      disabled={resetLoading}
                    >
                      <Text style={styles.modalPrimaryText}>
                        {resetLoading
                          ? "Şifre Güncelleniyor..."
                          : "Şifreyi Sıfırla"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </TouchableWithoutFeedback>
            </View>
          </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  scroll: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    flexGrow: 1,
    paddingHorizontal: 24,
    justifyContent: "flex-start",
    backgroundColor: BG,
  },
  addAccountScroll: { justifyContent: "flex-start" },
  subtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#667085",
    textAlign: "center",
    lineHeight: 18,
    maxWidth: 280,
  },
  subtitleEmphasis: {
    color: "#344054",
    fontWeight: "800",
  },
  formInner: { gap: 16 },
  inputBlock: {
    gap: 8,
  },
  inputLabel: { fontSize: 13, fontWeight: "600", color: "#344054" },
  inputWrap: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "#E7E5E4", paddingHorizontal: 14, minHeight: 54 },
  inputWrapFocused: { borderColor: PRIMARY, backgroundColor: "#FFFAF8" },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, minWidth: 0, fontSize: 15, color: "#121826", paddingVertical: 14 },
  eyeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  errorText: {
    backgroundColor: "#FDECEC",
    color: "#B42318",
    fontSize: 13,
    fontWeight: "600",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  forgotBtn: {
    alignSelf: "flex-end",
    marginTop: 2,
  },
  forgotText: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "700",
  },
  primaryBtn: { minHeight: 52, borderRadius: 18, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center", flexDirection: "row", paddingHorizontal: 20, paddingVertical: 12, marginTop: 12 },
  googleBtn: { minHeight: 52, borderRadius: 18, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E7E5E4", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 20 },
  googleBtnText: { color: "#344054", fontSize: 15, fontWeight: "700" },
  appleBtn: { minHeight: 52, borderRadius: 18, backgroundColor: "#000", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 20 },
  appleBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  primaryBtnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700", flexShrink: 1 },
  helperText: {
    marginTop: 8,
    textAlign: "center",
    color: "#7D8596",
    fontSize: 12,
    lineHeight: 16,
  },
  helperLink: {
    color: PRIMARY,
    fontWeight: "800",
  },
  terms: {
    marginTop: 8,
    fontSize: 11,
    lineHeight: 16,
    color: "#64748B",
    textAlign: "center",
  },
  termsLink: {
    color: PRIMARY,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.42)",
    justifyContent: "flex-end",
    paddingHorizontal: 0,
  },
  modalKeyboardShell: {
    flex: 1,
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 22,
  },
  modalCloseBtn: {
    alignSelf: "flex-end",
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },
  modalIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginTop: 4,
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
  },
  modalSubtitle: {
    marginTop: 8,
    marginBottom: 20,
    fontSize: 14,
    lineHeight: 21,
    color: "#64748B",
    textAlign: "center",
  },
  modalInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  modalInput: {
    flex: 1,
    fontSize: 15,
    color: "#0F172A",
    paddingVertical: 14,
    marginLeft: 10,
  },
  modalErrorText: {
    backgroundColor: "#FDECEC",
    color: "#B42318",
    textAlign: "center",
    paddingVertical: 10,
    borderRadius: 14,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 14,
  },
  modalPrimaryBtn: {
    height: 56,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  modalPrimaryText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
  resetInputsWrap: {
    marginBottom: 2,
  },
  resetInputsSpacer: {
    height: 12,
  },
});
