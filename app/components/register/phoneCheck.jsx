import { codeFieldStyle } from "../../src/theme/formInput";
import { useEffect, useRef, useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import apiClient from "../../src/lib/apiClient";
import Spinner from "../spinner/spinner";

const ANA_RENK = "#A34A38";

export default function OTPScreen({ sendAgain , otpError , phone , step, setStep, code, setCode, checkCode }) {
  const [kod, setKod] = useState(["", "", "", "", "", ""]);
  const [sendAgainLoading,setSendAgainLoading] = useState(false);
  const inputs = useRef([]);
  const autofillInputRef = useRef(null);

  useEffect(() => {
    setCode(kod.join(""));
  }, [kod, setCode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      autofillInputRef.current?.focus?.();
    }, 180);
    return () => clearTimeout(timer);
  }, []);

  const fillFromText = (text = "") => {
    const onlyDigits = String(text || "").replace(/\D/g, "").slice(0, 6);
    const next = Array.from({ length: 6 }, (_, index) => onlyDigits[index] || "");
    setKod(next);
    if (onlyDigits.length < 6) {
      inputs.current[Math.min(5, onlyDigits.length)]?.focus?.();
    } else {
      autofillInputRef.current?.blur?.();
      inputs.current[5]?.blur?.();
    }
  };

  const handleChange = (text, index) => {
    if (!/^\d{0,6}$/.test(text)) return;
    if (text.length > 1) {
      fillFromText(text);
      return;
    }

    const yeni = [...kod];
    yeni[index] = text;
    setKod(yeni);

    if (text && index < 5) {
      inputs.current[index + 1].focus();
    }
  };

  const handleKeyPress = (e, index) => {
    if (e.nativeEvent.key === "Backspace" && !kod[index] && index > 0) {
      inputs.current[index - 1].focus();
    }
  };

  const sendAgainFunc = () => {
    setSendAgainLoading(true);
    apiClient.post('/send-sms',{
      phone : phone
    }).then((res) => {
      setStep(2);
      setSendAgainLoading(false);
    })
  }

  return (
    <>
      {/* BAŞLIK */}
      <Text style={styles.title}>Doğrulama Kodunu Gir</Text>
      <Text style={styles.subtitle}>
        6 haneli OTP kodunu gir. Kod şu numaraya gönderildi:
        {"\n"}
        <Text style={styles.phone}>+90 {phone}</Text>
      </Text>
      {
        otpError ? 
          <Text style={{backgroundColor:'#A34A38',paddingVertical : 10 ,paddingHorizontal : 10 , color : '#fff' , borderRadius : 10 , marginTop : 10}}>
            {otpError}
          </Text>
        : null
      }
      {/* OTP INPUTLAR */}
      <TextInput
        ref={autofillInputRef}
        value={code}
        onChangeText={fillFromText}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
        importantForAutofill="yes"
        style={styles.hiddenAutofillInput}
      />
      <View style={styles.otpRow}>
        {kod.map((item, i) => (
          <TextInput
            key={i}
            ref={(ref) => (inputs.current[i] = ref)}
            value={item}
            onChangeText={(text) => handleChange(text, i)}
            onKeyPress={(e) => handleKeyPress(e, i)}
            keyboardType="number-pad"
            maxLength={1}
            style={[codeFieldStyle(styles.otpBox), item && styles.activeOtp]}
            textAlign="center"
            textContentType={i === 0 ? "oneTimeCode" : "none"}
            autoComplete={i === 0 ? (Platform.OS === "android" ? "sms-otp" : "one-time-code") : "off"}
            importantForAutofill={i === 0 ? "yes" : "no"}
            onFocus={() => autofillInputRef.current?.focus?.()}
          />
        ))}
      </View>

      {/* RESEND */}
      <View style={{...styles.resendText}}>
        {
          !sendAgainLoading ? 
            <>
              <Text>Kod gelmedi mi?</Text>
              <TouchableOpacity onPress={sendAgainFunc} style={{alignItems : 'center' , justifyContent :'center',margin : 0 , flexDirection : 'row'}}>
                <Text style={styles.resendLink}>Tekrar Gönder</Text>
              </TouchableOpacity>
            </>
          : 
            <View style={{flexDirection : 'row',alignItems : 'center' , gap : 5}}>
              <Text>Tekrar Gönderiliyor</Text>
              <Spinner color={'#A34A38'}/>
            </View>
        }
        
      </View>

      {/* DEVAM */}
      <TouchableOpacity
        onPress={checkCode}
        style={[
          styles.continueBtn,
          code.length === 6 && styles.continueActive
        ]}
        disabled={code.length !== 6}
      >
        <Text
          style={[
            styles.continueText,
            code.length === 6 && { color: "#fff" }
          ]}
        >
          Devam Et
        </Text>
      </TouchableOpacity>
    </>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  title: {
    fontSize: 30,
    fontWeight: "700",
    marginTop: 30
  },
  subtitle: {
    color: "#6B7280",
    marginTop: 12,
    lineHeight: 22
  },
  phone: {
    color: "#111827",
    fontWeight: "600"
  },
  otpRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginVertical: 30
  },
  hiddenAutofillInput: {
    position: "absolute",
    opacity: 0,
    width: 1,
    height: 1,
    top: 0,
    left: 0,
  },
  otpBox: {
    width: 52,
    height: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    fontSize: 20,
    color: "#111827"
  },
  activeOtp: {
    borderColor: ANA_RENK
  },
  resendText: {
    textAlign: "center",
    color: "#6B7280",
    marginBottom: 20,
    flexDirection : 'row',
    justifyContent : 'center',
    alignItems : 'center',
    gap : 5
  },
  resendLink: {
    color: ANA_RENK,
    fontWeight: "600"
  },
  continueBtn: {
    backgroundColor: "#E5E7EB",
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: "center",
    marginBottom: 20
  },
  continueActive: {
    backgroundColor: ANA_RENK
  },
  continueText: {
    color: "#9CA3AF",
    fontWeight: "600"
  }
});
