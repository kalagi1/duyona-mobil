import { formContainerStyle } from "../src/theme/formInput";
import AuthBrandIntro from "../components/auth/AuthBrandIntro";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { router, useLocalSearchParams } from "expo-router";
import { carrySharedContent } from "../src/lib/shareLinks";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import AgreementModal from "../components/AgreementModal";
import { trackRegistration } from "../src/lib/adTracking";
import apiClient from "../src/lib/apiClient";
import { fileToBase64DataUri, postWithMediaFallback } from "../src/lib/mediaUpload";
import { getPsychologistAgreementPreview } from "../src/services/agreementService";
import { fetchPublicAuthBranding } from "../src/services/siteContentService";

const PRIMARY = "#A34A38";
const BG = "#FAFAF9";
const ACCOUNT_TYPES = [
  { key: "user", label: "Kullanıcı" },
  { key: "psychologist", label: "Psikolog" },
  { key: "room_manager", label: "M. Yönetici" },
];

const TERMS_MODAL_CONTENT = `İşbu Kullanım Koşulları, Duyona platformunun kullanım şartlarını düzenler.

1. Platformu kullanan herkes 18 yaşından büyük olduğunu beyan eder.
2. Kullanıcı; gönderi, yorum, oda içeriği ve mesajlarında hukuka uygun davranmakla yükümlüdür.
3. Taciz, tehdit, cinsel içerik, nefret söylemi, sahte kimlik, dolandırıcılık ve izinsiz kayıt alma kesinlikle yasaktır.
4. Duyona, sakıncalı içerik ve kötü niyetli kullanıcı davranışlarına karşı sıfır tolerans politikası uygular.
5. Kullanıcı; içerik bildirme, kullanıcı engelleme ve gönderileri akıştan gizleme araçlarını kullanabileceğini kabul eder.
6. Şikayet edilen içerikler en geç 24 saat içinde incelenir; ihlal tespit edilirse içerik kaldırılabilir ve ilgili kullanıcı askıya alınabilir.
7. Psikolog randevu sistemi ve uzman görüşmeleri için Duyona yalnızca aracılık sağlar, doğrudan sağlık hizmeti sunmaz.
8. Ödeme, randevu, iptal ve iade süreçleri ilgili satış ve hizmet koşullarına tabidir.
9. Duyona gerekli gördüğü durumlarda hesabı askıya alma, içeriği kaldırma ve kuralları güncelleme hakkını saklı tutar.
10. Güvenlik ve moderasyon için bize info@duyona.com ve 0544 155 89 13 üzerinden ulaşabilirsin.`;

const PRIVACY_MODAL_CONTENT = `Bu Gizlilik Politikası, Duyona üzerinde işlenen kişisel verilerin temel çerçevesini açıklar.

1. Veri sorumlusu Duyona'dır.
2. Hesap oluşturma ve hizmetin çalışması için ad, kullanıcı adı, e-posta ve isteğe bağlı profil bilgileri işlenebilir.
3. Kullanıcı içerikleri; gönderiler, yorumlar, ses kayıtları, medya içerikleri ve randevu meta verilerini kapsayabilir.
4. Teknik veriler; IP adresi, cihaz bilgisi, işletim sistemi ve kullanım kayıtlarını içerebilir.
5. Veriler; hesap yönetimi, güvenlik, kötüye kullanım önleme, randevu yönetimi ve yasal yükümlülüklerin yerine getirilmesi amacıyla işlenir.
6. Veriler yalnızca gerekli durumlarda hizmet sağlayıcı altyapılarla ve hukuki zorunluluk halinde resmi kurumlarla paylaşılabilir.
7. Kullanıcı, KVKK kapsamındaki öğrenme, düzeltme, silme ve işlemeyi kısıtlama haklarını kullanabilir.
8. Başvuru ve destek için info@duyona.com adresi kullanılabilir.
9. Duyona verileri korumak için teknik ve idari güvenlik önlemleri uygular.
10. Politika gerektiğinde güncellenebilir.`;

const USERNAME_FORMAT_HINT = "Sadece A–Z harfleri, rakam, alt çizgi (_) ve nokta (.) kullanabilirsin.";

function Field({
  icon,
  label,
  optionalLabel,
  placeholder,
  value,
  onChangeText,
  onFieldFocus,
  onFieldBlur,
  secureTextEntry = false,
  keyboardType = "default",
  autoCorrect,
  errorText,
  containerStyle,
}) {
  const fieldRef = useRef(null);
  const [focused, setFocused] = useState(false);
  const [show, setShow] = useState(false);

  return (
    <View ref={fieldRef} collapsable={false} style={[styles.inputBlock, containerStyle]}>
      {label ? (
        <View style={styles.inputLabelRow}>
          <Text style={styles.inputLabel}>{label}</Text>
          {optionalLabel ? (
            <Text style={styles.inputOptionalLabel}>{optionalLabel}</Text>
          ) : null}
        </View>
      ) : null}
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
          keyboardType={keyboardType}
          autoCapitalize="none"
          autoCorrect={autoCorrect}
          onFocus={() => {
            setFocused(true);
            onFieldFocus(fieldRef.current);
          }}
          onBlur={() => {
            setFocused(false);
            onFieldBlur(fieldRef.current);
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
      {errorText ? <Text accessibilityLiveRegion="polite" style={styles.fieldErrorText}>{errorText}</Text> : null}
    </View>
  );
}

const formatApiErrorMessage = (error, fallbackMessage) => {
  const responseData = error?.response?.data;
  const fieldErrors = responseData?.errors;

  if (fieldErrors && typeof fieldErrors === "object") {
    const messages = Object.values(fieldErrors)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .map((value) => String(value || "").trim())
      .filter(Boolean);

    if (messages.length) {
      return `Lütfen şu alanları düzelt:\n• ${messages.join("\n• ")}`;
    }
  }

  return responseData?.message || error?.message || fallbackMessage;
};

const createUploadAsset = (asset, fallbackName) => {
  if (!asset?.uri) return null;
  return {
    uri: asset.uri,
    name: asset.name || fallbackName,
    type: asset.mimeType || "application/octet-stream",
  };
};

const appendRegisterField = (formData, key, value) => {
  if (value === null || value === undefined) return;
  const normalized = String(value).trim();
  if (!normalized) return;
  formData.append(key, normalized);
};

export default function RegisterScreen() {
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef(null);
  const activeFieldRef = useRef(null);
  const scrollOffsetRef = useRef(0);
  const keyboardTopRef = useRef(null);
  const revealFrameRef = useRef(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [accountType, setAccountType] = useState("user");
  const [taxNumber, setTaxNumber] = useState("");
  const [licenseDocument, setLicenseDocument] = useState(null);
  const [criminalRecordDocument, setCriminalRecordDocument] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [agreementVisible, setAgreementVisible] = useState(false);
  const [agreementLoading, setAgreementLoading] = useState(false);
  const [agreementContent, setAgreementContent] = useState("");
  const [agreementVersion, setAgreementVersion] = useState("");
  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [legalModalVisible, setLegalModalVisible] = useState(false);
  const [legalModalType, setLegalModalType] = useState(null);
  const [authBranding, setAuthBranding] = useState({
    logoUrl: "",
    logoAlt: "Duyona",
  });
  const requiredDocumentLabel =
    accountType === "room_manager"
      ? "Öğrenci Belgesi"
      : "Lisans / Diploma Belgesi";

  const legalModalTitle = legalModalType === "privacy"
    ? "Gizlilik Politikası"
    : "Kullanım Koşulları";
  const legalModalSubtitle = legalModalType === "privacy"
    ? "Devam etmeden önce gizlilik politikasını okuyup onaylaman gerekir."
    : "Devam etmeden önce kullanım koşullarını okuyup onaylaman gerekir.";
  const legalModalContent = legalModalType === "privacy"
    ? PRIVACY_MODAL_CONTENT
    : TERMS_MODAL_CONTENT;
  const legalModalAccepted =
    legalModalType === "privacy" ? privacyAccepted : termsAccepted;

  const usernameFormatError = /[^A-Za-z0-9_.]/.test(username) ? USERNAME_FORMAT_HINT : "";
  const isReady = useMemo(() => {
    return (
      name.trim() &&
      username &&
      !usernameFormatError &&
      email.trim() &&
      password.trim() &&
      confirmPassword.trim() &&
      termsAccepted &&
      privacyAccepted
    );
  }, [
    confirmPassword,
    email,
    name,
    password,
    privacyAccepted,
    termsAccepted,
    username,
    usernameFormatError,
  ]);

  const revealFocusedField = useCallback(() => {
    const scroll = scrollViewRef.current;
    const field = activeFieldRef.current;
    const viewport = scroll?.getNativeScrollRef();
    const content = scroll?.getInnerViewRef();
    if (!field || !viewport || !content) return;

    viewport.measureInWindow((_x, top, _width, height) => {
      if (activeFieldRef.current !== field) return;
      const keyboardTop = keyboardTopRef.current ?? Keyboard.metrics()?.screenY ?? Infinity;
      const visibleHeight = Math.min(height, keyboardTop - top);
      if (visibleHeight <= 0) return;

      // The field's position is relative to the full scroll content, even in a nested row.
      field.measureLayout(content, (_left, y, _fieldWidth, fieldHeight) => {
        if (activeFieldRef.current !== field || scrollViewRef.current !== scroll || fieldHeight <= 0) return;
        const currentOffset = Math.max(0, scrollOffsetRef.current);
        const offsetForBottom = y + fieldHeight + 16 - visibleHeight;
        const offsetForTop = y - 8;
        const target = Math.max(0, Math.min(offsetForTop, Math.max(currentOffset, offsetForBottom)));
        if (Math.abs(target - currentOffset) > 1) scroll.scrollTo({ y: target, animated: true });
      });
    });
  }, []);

  const scheduleFieldReveal = useCallback(() => {
    if (revealFrameRef.current !== null) cancelAnimationFrame(revealFrameRef.current);
    revealFrameRef.current = requestAnimationFrame(() => {
      revealFrameRef.current = null;
      revealFocusedField();
    });
  }, [revealFocusedField]);

  const handleFieldFocus = (field) => {
    activeFieldRef.current = field;
    scheduleFieldReveal();
  };

  const handleFieldBlur = (field) => {
    if (activeFieldRef.current === field) activeFieldRef.current = null;
  };

  const openLegalModal = useCallback((type) => {
    setLegalModalType(type);
    setLegalModalVisible(true);
  }, []);

  const toggleLegalAccepted = useCallback(() => {
    if (legalModalType === "privacy") {
      setPrivacyAccepted((prev) => !prev);
      return;
    }
    setTermsAccepted((prev) => !prev);
  }, [legalModalType]);

  const confirmLegalAccepted = useCallback(() => {
    if (legalModalType === "privacy") {
      setPrivacyAccepted(true);
    } else {
      setTermsAccepted(true);
    }
    setLegalModalVisible(false);
  }, [legalModalType]);

  useEffect(() => {
    const handleKeyboardFrame = (event) => {
      keyboardTopRef.current = event.endCoordinates.screenY;
      scheduleFieldReveal();
    };
    const show = Keyboard.addListener("keyboardDidShow", handleKeyboardFrame);
    const resize = Platform.OS === "ios"
      ? Keyboard.addListener("keyboardDidChangeFrame", handleKeyboardFrame)
      : null;
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      keyboardTopRef.current = null;
      if (revealFrameRef.current !== null) {
        cancelAnimationFrame(revealFrameRef.current);
        revealFrameRef.current = null;
      }
    });

    return () => {
      show.remove();
      resize?.remove();
      hide.remove();
      if (revealFrameRef.current !== null) cancelAnimationFrame(revealFrameRef.current);
      revealFrameRef.current = null;
      activeFieldRef.current = null;
    };
  }, [scheduleFieldReveal]);

  useEffect(() => {
    setAgreementAccepted(false);
    setAgreementVersion("");
    setAgreementContent("");
    setAgreementVisible(false);
  }, [accountType, name, email, taxNumber]);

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

  const validateForm = () => {
    if (usernameFormatError) return usernameFormatError;
    if (!isReady) return "Zorunlu alanları doldur.";
    if (!termsAccepted) return "Kullanım Koşulları'nı onaylamalısın.";
    if (!privacyAccepted) return "Gizlilik Politikası'nı onaylamalısın.";
    if (password !== confirmPassword) return "Şifreler eşleşmiyor.";
    if (password.length < 6) return "Şifre en az 6 karakter olmalı.";
    if (accountType !== "user" && !licenseDocument?.uri)
      return `${requiredDocumentLabel} yükle.`;
    if (accountType === "psychologist" && !criminalRecordDocument?.uri)
      return "Sabıka kaydı yükle.";
    return "";
  };

  const pickDocument = useCallback(async (setter) => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/*"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (!result.canceled && result.assets?.[0]) {
        setter(result.assets[0]);
      }
    } catch {
      setError("Belge seçilemedi.");
    }
  }, []);

  const openPsychologistAgreement = useCallback(async () => {
    setAgreementLoading(true);
    setError("");
    try {
      const preview = await getPsychologistAgreementPreview({
        name: name.trim(),
        email: email.trim(),
        tax_number: taxNumber.trim(),
      });
      setAgreementContent(preview?.content || "");
      setAgreementVersion(preview?.version || "");
      setAgreementVisible(true);
    } catch (err) {
      setError(formatApiErrorMessage(err, "Psikolog sözleşmesi yüklenemedi."));
    } finally {
      setAgreementLoading(false);
    }
  }, [email, name, taxNumber]);

  const submitRegisterForm = useCallback(async () => {
    const formData = new FormData();
    formData.append("name", name.trim());
    formData.append("username", username);
    formData.append("email", email.trim());
    formData.append("password", password);

    formData.append("role", accountType);

    if (accountType === "psychologist") {
      appendRegisterField(formData, "tax_number", taxNumber);
      formData.append("psychologist_agreement_accepted", "1");
      formData.append(
        "psychologist_agreement_version",
        agreementVersion || "2026-07-04",
      );
    }

    const licenseUpload =
      accountType !== "user"
        ? createUploadAsset(licenseDocument, `license-${Date.now()}.pdf`)
        : null;
    if (licenseUpload) {
      formData.append("document", licenseUpload);
    }

    const criminalRecordUpload = createUploadAsset(
      accountType === "psychologist" ? criminalRecordDocument : null,
      `criminal-record-${Date.now()}.pdf`,
    );
    if (criminalRecordUpload) {
      formData.append("criminal_record", criminalRecordUpload);
    }

    await postWithMediaFallback({
      path: "/register",
      form: formData,
      jsonFallback: async () => {
        const body = {
          name: name.trim(),
          username: username,
          email: email.trim(),
          password,
          role: accountType,
        };
        if (accountType === "psychologist") {
          if (taxNumber?.trim()) body.tax_number = taxNumber.trim();
          body.psychologist_agreement_accepted = 1;
          body.psychologist_agreement_version =
            agreementVersion || "2026-07-04";
        }
        if (licenseUpload?.uri) {
          body.document_base64 = await fileToBase64DataUri(
            licenseUpload.uri,
            licenseUpload.name,
            licenseUpload.type,
          );
        }
        if (criminalRecordUpload?.uri) {
          body.criminal_record_base64 = await fileToBase64DataUri(
            criminalRecordUpload.uri,
            criminalRecordUpload.name,
            criminalRecordUpload.type,
          );
        }
        return body;
      },
    });
  }, [
    accountType,
    agreementVersion,
    criminalRecordDocument,
    email,
    licenseDocument,
    name,
    password,
    taxNumber,
    username,
  ]);

  const requestRegisterCode = async (skipAgreementCheck = false) => {
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    if (
      accountType === "psychologist" &&
      !agreementAccepted &&
      !skipAgreementCheck
    ) {
      await openPsychologistAgreement();
      return;
    }

    setLoading(true);
    setError("");

    try {
      await apiClient.post("/check-register", {
        name: name.trim(),
        username: username,
        email: email.trim(),
        password,
      });
      await apiClient.post("/check-username", {
        username: username,
      });
      await submitRegisterForm();
      trackRegistration(accountType);
      router.replace({
        pathname: "/login",
        params: { from: "register", ...carrySharedContent(params) },
      });
    } catch (err) {
      setError(formatApiErrorMessage(err, "Kayıt tamamlanamadı. Lütfen tekrar dene."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="dark" backgroundColor={BG} translucent={false} />
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          enabled={Platform.OS === "android"}
          behavior="height"
        >
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            onLayout={scheduleFieldReveal}
            onScroll={({ nativeEvent }) => { scrollOffsetRef.current = nativeEvent.contentOffset.y; }}
            scrollEventThrottle={16}
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingTop: 24,
                paddingBottom: Math.max(insets.bottom, 12),
              },
            ]}
            scrollEnabled
            bounces
            nestedScrollEnabled
            keyboardShouldPersistTaps="always"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
            automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
            contentInsetAdjustmentBehavior="never"
            showsVerticalScrollIndicator={false}
          >
            <AuthBrandIntro branding={authBranding} />

            <View style={styles.formInner}>
              <View style={styles.fieldRow}>
                <Field
                  icon="person-outline"
                  label="Ad Soyad"
                  placeholder="Ad Soyad"
                  value={name}
                  onChangeText={setName}
                  onFieldFocus={handleFieldFocus}
                  onFieldBlur={handleFieldBlur}
                  containerStyle={styles.fieldHalf}
                />
                <Field
                  icon="at-outline"
                  label="Kullanıcı Adı"
                  placeholder="rumuz"
                  value={username}
                  onChangeText={setUsername}
                  autoCorrect={false}
                  errorText={usernameFormatError}
                  onFieldFocus={handleFieldFocus}
                  onFieldBlur={handleFieldBlur}
                  containerStyle={styles.fieldHalf}
                />
              </View>
              <Field
                icon="mail-outline"
                label="E-posta"
                placeholder="ornek@duyona.com"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                onFieldFocus={handleFieldFocus}
                onFieldBlur={handleFieldBlur}
              />
              <View style={styles.fieldRow}>
                <Field
                  icon="lock-closed-outline"
                  label="Şifre"
                  placeholder="••••••"
                  value={password}
                  onChangeText={setPassword}
                  onFieldFocus={handleFieldFocus}
                  onFieldBlur={handleFieldBlur}
                  secureTextEntry
                  containerStyle={styles.fieldHalf}
                />
                <Field
                  icon="lock-closed-outline"
                  label="Tekrar"
                  placeholder="••••••"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  onFieldFocus={handleFieldFocus}
                  onFieldBlur={handleFieldBlur}
                  secureTextEntry
                  containerStyle={styles.fieldHalf}
                />
              </View>

              <View style={styles.accountTypeBlock}>
                <Text style={styles.inputLabel}>Hesap Türü</Text>
                <View style={styles.accountTypeTabs}>
                  {ACCOUNT_TYPES.map((item) => {
                    const active = accountType === item.key;
                    return (
                      <TouchableOpacity
                        key={item.key}
                        activeOpacity={0.9}
                        style={[
                          styles.accountTypeTab,
                          active && styles.accountTypeTabActive,
                        ]}
                        onPress={() => setAccountType(item.key)}
                      >
                        <Text
                          style={[
                            styles.accountTypeTabText,
                            active && styles.accountTypeTabTextActive,
                          ]}
                        >
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {accountType === "psychologist" ? (
                <Field
                  icon="receipt-outline"
                  label="Vergi Numarası"
                  optionalLabel="Opsiyonel"
                  placeholder="Vergi numarasını gir"
                  value={taxNumber}
                  onChangeText={setTaxNumber}
                  keyboardType="number-pad"
                  onFieldFocus={handleFieldFocus}
                  onFieldBlur={handleFieldBlur}
                />
              ) : null}

              {accountType !== "user" ? (
                <TouchableOpacity
                  activeOpacity={0.88}
                  style={[
                    styles.filePickerRow,
                    licenseDocument && styles.filePickerRowActive,
                  ]}
                  onPress={() => pickDocument(setLicenseDocument)}
                >
                  <Ionicons
                    name={
                      licenseDocument ? "document-text" : "cloud-upload-outline"
                    }
                    size={20}
                    color={licenseDocument ? PRIMARY : "#94A3B8"}
                  />
                  <View style={styles.filePickerMeta}>
                    <Text style={styles.filePickerTitle}>
                      {requiredDocumentLabel}
                    </Text>
                    <Text style={styles.filePickerValue} numberOfLines={1}>
                      {licenseDocument?.name || "PDF, JPG veya PNG yükle"}
                    </Text>
                  </View>
                </TouchableOpacity>
              ) : null}

              {accountType === "psychologist" ? (
                <TouchableOpacity
                  activeOpacity={0.88}
                  style={[
                    styles.filePickerRow,
                    criminalRecordDocument && styles.filePickerRowActive,
                  ]}
                  onPress={() => pickDocument(setCriminalRecordDocument)}
                >
                  <Ionicons
                    name={
                      criminalRecordDocument
                        ? "document-attach"
                        : "shield-checkmark-outline"
                    }
                    size={20}
                    color={criminalRecordDocument ? PRIMARY : "#94A3B8"}
                  />
                  <View style={styles.filePickerMeta}>
                    <Text style={styles.filePickerTitle}>Sabıka Kaydı</Text>
                    <Text style={styles.filePickerValue} numberOfLines={1}>
                      {criminalRecordDocument?.name ||
                        "PDF, JPG veya PNG yükle"}
                    </Text>
                  </View>
                </TouchableOpacity>
              ) : null}

              {accountType === "psychologist" ? (
                <TouchableOpacity
                  activeOpacity={0.9}
                  style={[
                    styles.agreementRow,
                    agreementAccepted && styles.agreementRowActive,
                  ]}
                  onPress={() => {
                    if (agreementAccepted) {
                      setAgreementAccepted(false);
                      return;
                    }
                    openPsychologistAgreement();
                  }}
                >
                  <View
                    style={[
                      styles.agreementCheckbox,
                      agreementAccepted && styles.agreementCheckboxActive,
                    ]}
                  >
                    {agreementAccepted ? (
                      <Ionicons name="checkmark" size={15} color="#fff" />
                    ) : null}
                  </View>
                  <View style={styles.agreementMeta}>
                    <Text style={styles.agreementTitle}>
                      Duyona aracılık sözleşmesini okudum ve onaylıyorum
                    </Text>
                    <Text style={styles.agreementHint}>
                      Metni görüntülemek için dokun. Onay olmadan psikolog kaydı
                      tamamlanamaz.
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={agreementAccepted ? PRIMARY : "#98A2B3"}
                  />
                </TouchableOpacity>
              ) : null}

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <View style={styles.footerInline}>
                <TouchableOpacity
                  activeOpacity={0.9}
                  style={[
                    styles.agreementRow,
                    termsAccepted && styles.agreementRowActive,
                  ]}
                  onPress={() => openLegalModal("terms")}
                >
                  <View
                    style={[
                      styles.agreementCheckbox,
                      termsAccepted && styles.agreementCheckboxActive,
                    ]}
                  >
                    {termsAccepted ? (
                      <Ionicons name="checkmark" size={15} color="#fff" />
                    ) : null}
                  </View>
                  <View style={styles.agreementMeta}>
                    <Text style={styles.agreementTitle}>
                      18 yaşından büyüğüm ve Kullanım Koşulları&apos;nı kabul ediyorum
                    </Text>
                    <Text style={styles.agreementHint}>
                      Metni görüntülemek için dokun. Onay olmadan kayıt tamamlanamaz.
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={termsAccepted ? PRIMARY : "#98A2B3"}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.9}
                  style={[
                    styles.agreementRow,
                    privacyAccepted && styles.agreementRowActive,
                  ]}
                  onPress={() => openLegalModal("privacy")}
                >
                  <View
                    style={[
                      styles.agreementCheckbox,
                      privacyAccepted && styles.agreementCheckboxActive,
                    ]}
                  >
                    {privacyAccepted ? (
                      <Ionicons name="checkmark" size={15} color="#fff" />
                    ) : null}
                  </View>
                  <View style={styles.agreementMeta}>
                    <Text style={styles.agreementTitle}>
                      Gizlilik Politikası&apos;nı kabul ediyorum
                    </Text>
                    <Text style={styles.agreementHint}>
                      Metni görüntülemek için dokun. Onay olmadan kayıt tamamlanamaz.
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={privacyAccepted ? PRIMARY : "#98A2B3"}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    (!isReady || loading) && styles.primaryBtnDisabled,
                  ]}
                  onPress={() => requestRegisterCode()}
                  disabled={!isReady || loading}
                >
                  <Text style={styles.primaryBtnText}>
                    {loading ? "Kaydediliyor..." : "Kayıt Ol"}
                  </Text>
                  <View style={styles.buttonArrow}><Ionicons name="arrow-forward" size={20} color="#fff" /></View>
                </TouchableOpacity>

                <View style={styles.loginRow}>
                  <Text style={styles.loginText}>Zaten hesabın var mı? </Text>
                  <TouchableOpacity onPress={() => router.push("/login")}>
                    <Text style={styles.loginLink}>Giriş Yap</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>

      <AgreementModal
        visible={agreementVisible}
        title="Duyona Aracılık Sözleşmesi"
        subtitle="Psikolog kaydını tamamlamak için sözleşmeyi okuyup onaylaman gerekir."
        content={agreementContent}
        loading={agreementLoading}
        accepted={agreementAccepted}
        onToggleAccepted={() => setAgreementAccepted((prev) => !prev)}
        onClose={() => setAgreementVisible(false)}
        onConfirm={async () => {
          setAgreementVisible(false);
          setAgreementAccepted(true);
          await requestRegisterCode(true);
        }}
        confirmLabel="Onaylayıp Devam Et"
        checkboxLabel="Aracılık sözleşmesini okudum, anladım ve onaylıyorum."
      />

      <AgreementModal
        visible={legalModalVisible}
        title={legalModalTitle}
        subtitle={legalModalSubtitle}
        content={legalModalContent}
        loading={false}
        accepted={legalModalAccepted}
        onToggleAccepted={toggleLegalAccepted}
        onClose={() => setLegalModalVisible(false)}
        onConfirm={confirmLegalAccepted}
        confirmLabel="Okudum ve Onaylıyorum"
        checkboxLabel={`${legalModalTitle} metnini okudum, anladım ve onaylıyorum.`}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  scrollView: {
    flex: 1,
    backgroundColor: BG,
  },
  scrollContent: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    flexGrow: 1,
    paddingHorizontal: 24,
    justifyContent: "center",
    backgroundColor: BG,
  },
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
  fieldRow: { gap: 16 },
  fieldHalf: { width: "100%", minWidth: 0 },
  footerInline: {
    marginTop: 12,
    paddingBottom: 8,
    gap: 12,
  },
  inputBlock: {
    gap: 6,
  },
  inputLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  inputLabel: { fontSize: 13, fontWeight: "600", color: "#344054" },
  inputOptionalLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#98A2B3",
  },
  inputWrap: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "#E7E5E4", paddingHorizontal: 14, minHeight: 54 },
  inputWrapFocused: { borderColor: PRIMARY, backgroundColor: "#FFFAF8" },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, minWidth: 0, fontSize: 15, color: "#121826", paddingVertical: 14 },
  eyeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  fieldErrorText: { color: "#B42318", fontSize: 12, lineHeight: 17, marginTop: 4 },
  errorText: {
    backgroundColor: "#FDECEC",
    color: "#B42318",
    fontSize: 13,
    fontWeight: "600",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    lineHeight: 20,
  },
  accountTypeBlock: {
    marginTop: 2,
    gap: 8,
  },
  accountTypeTabs: {
    flexDirection: "row",
    gap: 8,
  },
  accountTypeTab: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#D9DEE7",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  accountTypeTabActive: {
    borderColor: PRIMARY,
    backgroundColor: "#FFF4EE",
  },
  accountTypeTabText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#475467",
    textAlign: "center",
  },
  accountTypeTabTextActive: {
    color: PRIMARY,
  },
  filePickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#D9DEE7",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  filePickerRowActive: {
    borderColor: PRIMARY,
    backgroundColor: "#FFF8F3",
  },
  filePickerMeta: {
    flex: 1,
    minWidth: 0,
  },
  filePickerTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  filePickerValue: {
    fontSize: 12,
    color: "#667085",
    marginTop: 2,
  },
  agreementRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#E4E7EC",
    backgroundColor: "#F8F9FB",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  agreementRowActive: {
    borderColor: PRIMARY,
    backgroundColor: "#FFF7F3",
  },
  agreementCheckbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#D0D5DD",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  agreementCheckboxActive: {
    borderColor: PRIMARY,
    backgroundColor: PRIMARY,
  },
  agreementMeta: {
    flex: 1,
    minWidth: 0,
  },
  agreementTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
    lineHeight: 18,
  },
  agreementHint: {
    marginTop: 3,
    fontSize: 12,
    color: "#667085",
    lineHeight: 17,
  },
  terms: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 16,
    color: "#64748B",
    textAlign: "center",
  },
  termsLink: {
    color: PRIMARY,
    fontWeight: "700",
  },
  primaryBtn: { minHeight: 52, borderRadius: 18, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center", flexDirection: "row", paddingHorizontal: 20, paddingVertical: 12, marginTop: 12 },
  primaryBtnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700", flexShrink: 1 },
  loginRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 10,
  },
  loginText: {
    fontSize: 13,
    color: "#64748B",
  },
  loginLink: {
    fontSize: 13,
    fontWeight: "700",
    color: PRIMARY,
  },
});
