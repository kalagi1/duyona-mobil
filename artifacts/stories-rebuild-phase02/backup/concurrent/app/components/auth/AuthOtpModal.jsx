import { codeFieldStyle } from "../../src/theme/formInput";
import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import Modal from "../AppModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#A34A38";

export default function AuthOtpModal({
  visible,
  title = "Doğrulama Kodu",
  subtitle,
  code,
  setCode,
  onClose,
  onConfirm,
  onResend,
  loading = false,
  resendLoading = false,
  error = "",
}) {
  const insets = useSafeAreaInsets();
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

  const isReady = digits.join("").length === 6;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? insets.top + 8 : 0}
      >
        <View
          style={[
            styles.sheet,
            {
              maxHeight: "86%",
              marginTop: Math.max(insets.top, 12),
              marginBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
          >
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <MaterialIcons name="close" size={22} color="#475569" />
            </TouchableOpacity>

            <View style={styles.iconWrap}>
              <MaterialIcons name="sms" size={26} color="#fff" />
            </View>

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
                  style={[codeFieldStyle(styles.box), digit ? styles.boxActive : null]}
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
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    justifyContent: "flex-end",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0, alignItems: "stretch",
  },
  sheet: {
    backgroundColor: "#fff",
    borderRadius: 0,

    width: "100%", maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  sheetContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 22,
  },
  closeBtn: {
    alignSelf: "flex-end",
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },
  iconWrap: {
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
  title: {
    fontSize: 26,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
  },
  subtitle: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    color: "#64748B",
    textAlign: "center",
  },
  errorText: {
    marginTop: 12,
    backgroundColor: "#FDECEC",
    color: "#B42318",
    textAlign: "center",
    paddingVertical: 10,
    borderRadius: 14,
    fontSize: 13,
    fontWeight: "600",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 22,
    marginBottom: 22,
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
    maxWidth: 46,
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    fontSize: 22,
    color: "#0F172A",
    backgroundColor: "#fff",
  },
  boxActive: {
    borderColor: PRIMARY,
    backgroundColor: "#FFF7F4",
  },
  primaryBtn: {
    height: 56,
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
    marginTop: 14,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 28,
  },
  linkText: {
    color: PRIMARY,
    fontSize: 14,
    fontWeight: "700",
  },
});
