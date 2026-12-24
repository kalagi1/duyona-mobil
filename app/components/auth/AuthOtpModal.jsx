import { codeFieldStyle } from "../../src/theme/formInput";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from "react-native";
import Modal from "../AppModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#A34A38";
// Klavye acikken kisa ekranlarda simge gizlenir; buton klavyenin ustunde kalir.
const SHORT_SCREEN = 720;

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => setOpen(true));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return open;
}

export default function AuthOtpModal({
  visible,
  title = "Doğrulama Kodu",
  subtitle,
  code,
  setCode,
  onClose,
  onBack = onClose,
  onConfirm,
  onResend,
  loading = false,
  resendLoading = false,
  error = "",
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyboardOpen = useKeyboardOpen();
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const inputs = useRef([]);
  const autofillInputRef = useRef(null);

  useEffect(() => {
    const next = String(code || "").slice(0, 6).split("");
    setDigits(Array.from({ length: 6 }, (_, index) => next[index] || ""));
  }, [code, visible]);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      autofillInputRef.current?.focus?.();
    }, 180);
    return () => clearTimeout(timer);
  }, [visible]);

  const updateDigits = (nextDigits) => {
    setDigits(nextDigits);
    setCode(nextDigits.join(""));
  };

  const fillFromText = (text = "") => {
    const onlyDigits = String(text || "").replace(/\D/g, "").slice(0, 6);
    const nextDigits = Array.from({ length: 6 }, (_, index) => onlyDigits[index] || "");
    updateDigits(nextDigits);
    const nextFocusIndex = Math.min(5, onlyDigits.length);
    if (onlyDigits.length < 6) {
      inputs.current[nextFocusIndex]?.focus?.();
    } else {
      inputs.current[5]?.blur?.();
      autofillInputRef.current?.blur?.();
    }
  };

  const handleChange = (text, index) => {
    if (!/^\d{0,6}$/.test(text)) return;
    if (text.length > 1) {
      fillFromText(text);
      return;
    }
    const nextDigits = [...digits];
    nextDigits[index] = text;
    updateDigits(nextDigits);
    if (text && index < 5) {
      inputs.current[index + 1]?.focus?.();
    }
  };

  const handleBackspace = (event, index) => {
    if (event.nativeEvent.key === "Backspace" && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus?.();
    }
  };

  const filled = digits.join("").length;
  const isReady = filled === 6;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onBack}>
      <KeyboardAvoidingView
        style={[styles.overlay, { paddingTop: insets.top + 12 }]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={[styles.sheet, { paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 12) + 8 }]}>
          <View accessible={false} style={styles.handle} />
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
          >
            {keyboardOpen && height < SHORT_SCREEN ? null : (
              <View style={styles.iconWrap}>
                <Ionicons name="mail-outline" size={24} color="#fff" />
              </View>
            )}

            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TextInput
              ref={autofillInputRef}
              value={code}
              onChangeText={fillFromText}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
              importantForAutofill="yes"
              returnKeyType="done"
              style={styles.hiddenAutofillInput}
            />

            <View style={styles.row}>
              {digits.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(ref) => {
                    inputs.current[index] = ref;
                  }}
                  value={digit}
                  onChangeText={(text) => handleChange(text, index)}
                  onKeyPress={(event) => handleBackspace(event, index)}
                  style={[codeFieldStyle(styles.box), styles.boxShape, digit || (keyboardOpen && index === filled) ? styles.boxActive : null]}
                  keyboardType="number-pad"
                  maxLength={1}
                  textAlign="center"
                  textContentType={index === 0 ? "oneTimeCode" : "none"}
                  autoComplete={index === 0 ? (Platform.OS === "android" ? "sms-otp" : "one-time-code") : "off"}
                  importantForAutofill={index === 0 ? "yes" : "no"}
                  onFocus={() => autofillInputRef.current?.focus?.()}
                />
              ))}
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, !isReady && styles.primaryBtnDisabled]}
              onPress={onConfirm}
              disabled={!isReady || loading}
            >
              <Text style={styles.primaryText}>{loading ? "Doğrulanıyor..." : "Doğrula"}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.linkBtn} onPress={onResend} disabled={resendLoading}>
              <Text style={styles.linkText}>
                {resendLoading ? "Kod yeniden gönderiliyor..." : "Kodu Tekrar Gönder"}
              </Text>
            </TouchableOpacity>
          </ScrollView>
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Kapat"
            hitSlop={8}
          >
            <Ionicons name="close" size={20} color="#475569" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.42)",
    justifyContent: "flex-end",
  },
  sheet: {
    width: "100%",
    maxWidth: 560,
    flexShrink: 1,
    alignSelf: "center",
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#DADDE3",
  },
  sheetContent: {
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 4,
  },
  closeBtn: {
    position: "absolute",
    top: 16,
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
    paddingHorizontal: 32,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
    color: "#64748B",
    textAlign: "center",
  },
  errorText: {
    marginTop: 12,
    backgroundColor: "#FDECEC",
    color: "#B42318",
    textAlign: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    fontSize: 13,
    fontWeight: "600",
  },
  row: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginVertical: 18,
  },
  hiddenAutofillInput: {
    position: "absolute",
    opacity: 0,
    width: 1,
    height: 1,
    top: 0,
    left: 0,
  },
  box: {
    flex: 1,
    minWidth: 0,
    maxWidth: 50,
    height: 54,
    padding: 0,
    textAlign: "center",
    fontSize: 22,
    fontWeight: "700",
  },
  boxShape: {
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#DDD0C6",
  },
  boxActive: {
    borderColor: PRIMARY,
    backgroundColor: "#FFF7F4",
  },
  primaryBtn: {
    height: 52,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnDisabled: {
    backgroundColor: "#D8C7C2",
  },
  primaryText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
  linkBtn: {
    marginTop: 4,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
  },
  linkText: {
    color: PRIMARY,
    fontSize: 14,
    fontWeight: "700",
  },
});
