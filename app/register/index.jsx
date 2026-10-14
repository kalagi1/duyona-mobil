import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  findNodeHandle,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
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
const BG = "#FFFFFF";
const ACCOUNT_TYPES = [
  { key: "user", label: "Kullanıcı" },
  { key: "psychologist", label: "Psikolog" },
  { key: "room_manager", label: "M. Yönetici" },
];

const TERMS_MODAL_CONTENT = `İşbu Kullanım Koşulları, Duyona platformunun kullanım şartlarını düzenler.

1. Platformu kullanan herkes 18 yaşından büyük olduğunu beyan eder.
2. Kullanıcı; gönderi, yorum, hikaye, oda içeriği ve mesajlarında hukuka uygun davranmakla yükümlüdür.
3. Taciz, tehdit, cinsel içerik, nefret söylemi, sahte kimlik, dolandırıcılık ve izinsiz kayıt alma kesinlikle yasaktır.
4. Duyona, sakıncalı içerik ve kötü niyetli kullanıcı davranışlarına karşı sıfır tolerans politikası uygular.
5. Kullanıcı; içerik şikayet etme, kullanıcı engelleme ve gönderileri akıştan gizleme araçlarını kullanabileceğini kabul eder.
6. Şikayet edilen içerikler en geç 24 saat içinde incelenir; ihlal tespit edilirse içerik kaldırılabilir ve ilgili kullanıcı askıya alınabilir.
7. Psikolog randevu sistemi ve uzman görüşmeleri için Duyona yalnızca aracılık sağlar, doğrudan sağlık hizmeti sunmaz.
8. Ödeme, randevu, iptal ve iade süreçleri ilgili satış ve hizmet koşullarına tabidir.
9. Duyona gerekli gördüğü durumlarda hesabı askıya alma, içeriği kaldırma ve kuralları güncelleme hakkını saklı tutar.
10. Güvenlik ve moderasyon için bize info@duyona.com ve 0544 155 89 13 üzerinden ulaşabilirsin.`;

const PRIVACY_MODAL_CONTENT = `Bu Gizlilik Politikası, Duyona üzerinde işlenen kişisel verilerin temel çerçevesini açıklar.

1. Veri sorumlusu Duyona'dır.
2. Hesap oluşturma ve hizmetin çalışması için ad, kullanıcı adı, e-posta ve isteğe bağlı profil bilgileri işlenebilir.
3. Kullanıcı içerikleri; gönderiler, yorumlar, ses kayıtları, medya içerikleri, hikayeler ve randevu meta verilerini kapsayabilir.
4. Teknik veriler; IP adresi, cihaz bilgisi, işletim sistemi ve kullanım kayıtlarını içerebilir.
5. Veriler; hesap yönetimi, güvenlik, kötüye kullanım önleme, randevu yönetimi ve yasal yükümlülüklerin yerine getirilmesi amacıyla işlenir.
6. Veriler yalnızca gerekli durumlarda hizmet sağlayıcı altyapılarla ve hukuki zorunluluk halinde resmi kurumlarla paylaşılabilir.
7. Kullanıcı, KVKK kapsamındaki öğrenme, düzeltme, silme ve işlemeyi kısıtlama haklarını kullanabilir.
8. Başvuru ve destek için info@duyona.com adresi kullanılabilir.
9. Duyona verileri korumak için teknik ve idari güvenlik önlemleri uygular.
10. Politika gerektiğinde güncellenebilir.`;

function Field({
  icon,
  label,
  optionalLabel,
  placeholder,
  value,
  onChangeText,
  onFieldFocus,
  onFieldLayout,
  inputRef,
  secureTextEntry = false,
  keyboardType = "default",
  containerStyle,
}) {
  const [focused, setFocused] = useState(false);
  const [show, setShow] = useState(false);

  return (
    <View style={[styles.inputBlock, containerStyle]} onLayout={onFieldLayout}>
      {label ? (
        <View style={styles.inputLabelRow}>
          <Text style={styles.inputLabel}>{label}</Text>
          {optionalLabel ? (
            <Text style={styles.inputOptionalLabel}>{optionalLabel}</Text>
          ) : null}
        </View>
      ) : null}
      <View style={[styles.inputWrap, focused && styles.inputWrapFocused]}>
        <Ionicons
          name={icon}
          size={22}
          color={focused ? PRIMARY : "#98A2B3"}
          style={styles.inputIcon}
        />
        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor="#98A2B3"
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={secureTextEntry && !show}
          keyboardType={keyboardType}
          autoCapitalize="none"
          onFocus={() => {
            setFocused(true);
            onFieldFocus?.();
          }}
          onBlur={() => setFocused(false)}
        />
        {secureTextEntry ? (
          <TouchableOpacity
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

const getFieldRevealOffset = (fieldKey, keyboardAware = false) => {
  const isPasswordField =
    fieldKey === "password" || fieldKey === "confirmPassword";

  if (keyboardAware) {
    if (Platform.OS === "android") {
      return isPasswordField ? 320 : 200;
    }
    return isPasswordField ? 420 : 300;
  }

  if (Platform.OS === "android") {
    return isPasswordField ? 150 : 90;
  }
  return isPasswordField ? 180 : 110;
};

export default function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef(null);
  const inputRefs = useRef({});
  const activeFieldKeyRef = useRef(null);
  const fieldPositionsRef = useRef({});
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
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

  const isReady = useMemo(() => {
    return (
      name.trim() &&
      username.trim() &&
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
  ]);

  const registerFieldLayout = useCallback(
    (fieldKey) => (event) => {
      fieldPositionsRef.current[fieldKey] = event?.nativeEvent?.layout?.y || 0;
    },
    [],
  );

  const scrollToField = useCallback((fieldKey, keyboardAware = false) => {
    if (!fieldKey) return;

    const y = fieldPositionsRef.current[fieldKey];
    if (typeof y !== "number") return;

    const revealOffset = getFieldRevealOffset(fieldKey, keyboardAware);
    const targetY = Math.max(0, y - revealOffset);
    scrollViewRef.current?.scrollTo({ y: targetY, animated: true });
  }, []);

  const scrollInputIntoView = useCallback(
    (fieldKey) => {
      if (!fieldKey) return;
      if (Platform.OS === "android") {
        scrollToField(fieldKey, true);
        return;
      }
      const inputInstance = inputRefs.current[fieldKey];
      const inputHandle = findNodeHandle(inputInstance);
      if (!inputHandle) {
        scrollToField(fieldKey, true);
        return;
      }

      const responder =
        scrollViewRef.current?.getScrollResponder?.() || scrollViewRef.current;

      responder?.scrollResponderScrollNativeHandleToKeyboard?.(
        inputHandle,
        getFieldRevealOffset(fieldKey, true),
        true,
      );
    },
    [scrollToField],
  );

  const registerInputRef = useCallback(
    (fieldKey) => (instance) => {
      inputRefs.current[fieldKey] = instance;
    },
    [],
  );

  const handleFieldFocus = useCallback(
    (fieldKey) => {
      activeFieldKeyRef.current = fieldKey;
      requestAnimationFrame(() => {
        if (keyboardVisible) {
          scrollInputIntoView(fieldKey);
          return;
        }
        scrollToField(fieldKey, false);
      });
      if (!keyboardVisible) {
        setTimeout(
          () => {
            if (activeFieldKeyRef.current === fieldKey) {
              scrollInputIntoView(fieldKey);
            }
          },
          Platform.OS === "ios" ? 180 : 260,
        );
      }
    },
    [keyboardVisible, scrollInputIntoView, scrollToField],
  );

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
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (event) => {
      const keyboardHeight = Math.max(0, event?.endCoordinates?.height || 0);
      setKeyboardVisible(true);
      setKeyboardOffset(Math.max(0, keyboardHeight - insets.bottom));
      const activeFieldKey = activeFieldKeyRef.current;
      if (activeFieldKey) {
        const delay = Platform.OS === "ios" ? 60 : 100;
        setTimeout(() => {
          scrollInputIntoView(activeFieldKey);
          if (Platform.OS === "android") {
            requestAnimationFrame(() => {
              scrollInputIntoView(activeFieldKey);
            });
          }
        }, delay);
      }
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
      setKeyboardOffset(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [insets.bottom, scrollInputIntoView, scrollToField]);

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
    formData.append("username", username.trim());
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
          username: username.trim(),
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
        username: username.trim(),
        email: email.trim(),
        password,
      });
      await apiClient.post("/check-username", {
        username: username.trim(),
      });
      await submitRegisterForm();
      trackRegistration(accountType);
      router.replace({
        pathname: "/login",
        params: { from: "register" },
      });
    } catch (err) {
      setError(formatApiErrorMessage(err, "Kayıt tamamlanamadı. Lütfen tekrar dene."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <StatusBar style="dark" backgroundColor={BG} translucent={false} />
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? insets.top + 8 : 0}
        >
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingTop: Math.max(insets.top, 18),
                paddingBottom: keyboardVisible
                  ? keyboardOffset + Math.max(insets.bottom, 20) + 56
                  : Math.max(insets.bottom, 20) + 16,
              },
            ]}
            scrollEnabled
            bounces
            nestedScrollEnabled
            keyboardShouldPersistTaps="always"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
            automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.topSection}>
              <Image
                source={
                  authBranding.logoUrl
                    ? { uri: authBranding.logoUrl }
                    : require("../../image.png")
                }
                style={styles.logoImage}
                accessibilityLabel={authBranding.logoAlt}
                resizeMode="contain"
              />
              <Text style={styles.brandText}>Duyona</Text>
            </View>

            <View style={styles.formInner}>
              <View style={styles.fieldRow}>
                <Field
                  icon="person-outline"
                  label="Ad Soyad"
                  placeholder="Ad Soyad"
                  value={name}
                  onChangeText={setName}
                  onFieldFocus={() => handleFieldFocus("name")}
                  onFieldLayout={registerFieldLayout("name")}
                  inputRef={registerInputRef("name")}
                  containerStyle={styles.fieldHalf}
                />
                <Field
                  icon="at-outline"
                  label="Kullanıcı Adı"
                  placeholder="rumuz"
                  value={username}
                  onChangeText={setUsername}
                  onFieldFocus={() => handleFieldFocus("username")}
                  onFieldLayout={registerFieldLayout("username")}
                  inputRef={registerInputRef("username")}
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
                onFieldFocus={() => handleFieldFocus("email")}
                onFieldLayout={registerFieldLayout("email")}
                inputRef={registerInputRef("email")}
              />
              <View style={styles.fieldRow}>
                <Field
                  icon="lock-closed-outline"
                  label="Şifre"
                  placeholder="••••••"
                  value={password}
                  onChangeText={setPassword}
                  onFieldFocus={() => handleFieldFocus("password")}
                  onFieldLayout={registerFieldLayout("password")}
                  inputRef={registerInputRef("password")}
                  secureTextEntry
                  containerStyle={styles.fieldHalf}
                />
                <Field
                  icon="lock-closed-outline"
                  label="Tekrar"
                  placeholder="••••••"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  onFieldFocus={() => handleFieldFocus("confirmPassword")}
                  onFieldLayout={registerFieldLayout("confirmPassword")}
                  inputRef={registerInputRef("confirmPassword")}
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
                  onFieldFocus={() => handleFieldFocus("taxNumber")}
                  onFieldLayout={registerFieldLayout("taxNumber")}
                  inputRef={registerInputRef("taxNumber")}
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
                      18 yaşından büyüğüm ve Kullanım Koşulları'nı kabul ediyorum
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
                      Gizlilik Politikası'nı kabul ediyorum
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
                  onPress={requestRegisterCode}
                  disabled={!isReady || loading}
                >
                  <Text style={styles.primaryBtnText}>
                    {loading ? "Kaydediliyor..." : "Kayıt Ol"}
                  </Text>
                  <Ionicons name="arrow-forward" size={22} color="#fff" />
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
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 40,
    backgroundColor: BG,
  },
  topSection: {
    alignItems: "stretch",
    marginTop: -22,
    marginBottom: 20,
  },
  logoImage: {
    width: "100%",
    height: 110,
    alignSelf: "center",
  },
  brandText: {
    marginTop: -4,
    textAlign: "center",
    fontSize: 24,
    lineHeight: 33,
    includeFontPadding: false,
    color: PRIMARY,
    fontFamily: "TanPearl",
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
  formInner: { gap: 10 },
  fieldRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
  },
  fieldHalf: {
    flex: 1,
    minWidth: 0,
  },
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
  inputLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#344054",
  },
  inputOptionalLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#98A2B3",
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D9DEE7",
    paddingHorizontal: 12,
    minHeight: 52,
  },
  inputWrapFocused: {
    borderColor: PRIMARY,
  },
  inputIcon: { marginRight: 8 },
  input: {
    flex: 1,
    fontSize: 14,
    color: "#0F172A",
    paddingVertical: 11,
  },
  eyeBtn: { padding: 6 },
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
    borderColor: "#E7D8D3",
    backgroundColor: "#FFF8F6",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  agreementRowActive: {
    borderColor: PRIMARY,
    backgroundColor: "#FFF1EB",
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
    fontWeight: "800",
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
  primaryBtn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  primaryBtnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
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
