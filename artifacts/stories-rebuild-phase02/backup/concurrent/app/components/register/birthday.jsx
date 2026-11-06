import { formContainerStyle } from "../../src/theme/formInput";
import AppHeader from "../AppHeader";
import { SafeAreaView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Alert } from "../../src/lib/feedback/store";
import Ionicons from "react-native-vector-icons/Ionicons";

const ANA_RENK = "#A34A38";

export default function BirthDateScreen({
  birthDate,
  setBirthDate,
  setStep
}) {
    const checkBirthDate = () => {
        if (!birthDate || birthDate.length !== 10) {
            Alert.alert("Hata", "Lütfen geçerli bir doğum tarihi gir.");
            return;
        }

        const [day, month, year] = birthDate.split("/").map(Number);

        // Tarih geçerli mi
        const date = new Date(year, month - 1, day);
        const isValid =
            date &&
            date.getFullYear() === year &&
            date.getMonth() === month - 1 &&
            date.getDate() === day;

        if (!isValid) {
            Alert.alert("Hata", "Geçerli bir tarih gir.");
            return;
        }

        // Gelecek tarih kontrolü
        const today = new Date();
        if (date > today) {
            Alert.alert("Hata", "Doğum tarihi bugünden ileri olamaz.");
            return;
        }

        // 18 yaş kontrolü
        let age = today.getFullYear() - year;
        const m = today.getMonth() - (month - 1);
        if (m < 0 || (m === 0 && today.getDate() < day)) {
            age--;
        }

        if (age < 18) {
            Alert.alert(
            "Yaş Sınırı",
            "Bu uygulamayı kullanabilmek için 18 yaşından büyük olmalısın."
            );
            return;
        }

        // ✅ Her şey tamam
        setStep((prev) => prev + 1);
        };

  const isValidDate = (date) => {
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(date)) return false;

    const [day, month, year] = date.split("/").map(Number);
    if (day < 1 || day > 31) return false;
    if (month < 1 || month > 12) return false;
    if (year < 1900 || year > new Date().getFullYear()) return false;

    return true;
  };

  const handleChange = (text) => {
    let cleaned = text.replace(/\D/g, "").slice(0, 8);

    let formatted = cleaned;
    if (cleaned.length > 2) formatted = cleaned.slice(0, 2) + "/" + cleaned.slice(2);
    if (cleaned.length > 4)
      formatted =
        cleaned.slice(0, 2) +
        "/" +
        cleaned.slice(2, 4) +
        "/" +
        cleaned.slice(4);

    setBirthDate(formatted);
  };

  const gecerli = isValidDate(birthDate);

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <AppHeader title="Hesap Kurulumu" />

      {/* PROGRESS */}
      <View style={styles.progressRow}>
        {[0,1,2,3,4,5].map((i) => (
          <View
            key={i}
            style={[
              styles.progressBar,
              i < 5 && { backgroundColor: ANA_RENK }
            ]}
          />
        ))}
      </View>

      {/* BAŞLIK */}
      <Text style={styles.title}>Doğum Tarihin</Text>
      <Text style={styles.subtitle}>
        Sana özel deneyim sunabilmemiz için doğum tarihini gir.
      </Text>

      {/* INPUT */}
      <View style={formContainerStyle(styles.inputWrapper)}>
        <TextInput
          value={birthDate}
          onChangeText={handleChange}
          placeholder="GG / AA / YYYY"
          keyboardType="number-pad"
          style={styles.input}
          maxLength={10}
        />
        {gecerli && (
          <View style={styles.checkIcon}>
            <Ionicons name="checkmark" size={16} color="#fff" />
          </View>
        )}
      </View>

      {/* ALT BİLGİ */}
      <View style={styles.infoRow}>
        <Text style={styles.infoText}>
          *18 yaşından büyük olmalısın
        </Text>
      </View>

      {/* DEVAM */}
      <TouchableOpacity
        onPress={checkBirthDate}
        style={[
          styles.continueBtn,
          gecerli && styles.continueActive
        ]}
        disabled={!gecerli}
      >
        <Text
          style={[
            styles.continueText,
            gecerli && { color: "#fff" }
          ]}
        >
          Devam Et
        </Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    paddingHorizontal: 20
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "500"
  },
  progressRow: {
    flexDirection: "row",
    marginTop: 20,
    marginBottom: 30
  },
  progressBar: {
    flex: 1,
    height: 4,
    backgroundColor: "#E5E7EB",
    borderRadius: 4,
    marginRight: 6
  },
  title: {
    fontSize: 30,
    fontWeight: "700",
    marginBottom: 10
  },
  subtitle: {
    color: "#6B7280",
    marginBottom: 30
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 20,
    paddingHorizontal: 16
  },
  input: {
    flex: 1,
    paddingVertical: 16,
    fontSize: 16
  },
  checkIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: ANA_RENK,
    alignItems: "center",
    justifyContent: "center"
  },
  infoRow: {
    marginTop: 8
  },
  infoText: {
    fontSize: 12,
    color: "#6B7280"
  },
  continueBtn: {
    marginTop: 30,
    backgroundColor: "#E5E7EB",
    paddingVertical: 18,
    borderRadius: 30,
    alignItems: "center"
  },
  continueActive: {
    backgroundColor: ANA_RENK
  },
  continueText: {
    color: "#9CA3AF",
    fontWeight: "600",
    fontSize: 16
  }
});
