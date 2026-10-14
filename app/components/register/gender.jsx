import {
  Alert,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

const ANA_RENK = "#A34A38";

export default function GenderScreen({
  gender,
  setGender,
  createProfile
}) {
    const checkGender = () => {
        if (!gender) {
            Alert.alert("Hata", "Lütfen bir cinsiyet seç.");
            return;
        }
        createProfile();
    };

  const options = [
    { label: "Kadın", value: "kadin" },
    { label: "Erkek", value: "erkek" },
    { label: "Belirtmek istemiyorum", value: "belirsiz" }
  ];

  const gecerli = !!gender;

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Hesap Kurulumu</Text>
        <View style={{ width: 24 }} />
      </View>

      {/* PROGRESS */}
      <View style={styles.progressRow}>
        {[0,1,2,3,4,5].map((i) => (
          <View
            key={i}
            style={[
              styles.progressBar,
              i < 6 && { backgroundColor: ANA_RENK }
            ]}
          />
        ))}
      </View>

      {/* BAŞLIK */}
      <Text style={styles.title}>Cinsiyetin</Text>
      <Text style={styles.subtitle}>
        Bu bilgi profilinde görünmez.
      </Text>

      {/* OPTIONS */}
      <View style={styles.optionsWrapper}>
        {options.map((opt) => {
          const selected = gender === opt.value;
          return (
            <TouchableOpacity
              key={opt.value}
              onPress={() => setGender(opt.value)}
              style={[
                styles.option,
                selected && styles.optionActive
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  selected && { color: "#fff" }
                ]}
              >
                {opt.label}
              </Text>

              {selected && (
                <Ionicons
                  name="checkmark"
                  size={18}
                  color="#fff"
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* DEVAM */}
      <TouchableOpacity
        onPress={checkGender}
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
          Profili Oluştur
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
  optionsWrapper: {
    gap: 12
  },
  option: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 20,
    paddingVertical: 18,
    paddingHorizontal: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  optionActive: {
    backgroundColor: ANA_RENK,
    borderColor: ANA_RENK
  },
  optionText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#111827"
  },
  continueBtn: {
    marginTop: 40,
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
