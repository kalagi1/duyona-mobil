import { formContainerStyle } from "../../src/theme/formInput";
import AppHeader from "../AppHeader";
import {
    SafeAreaView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from "react-native";

const ANA_RENK = "#A34A38";

export default function NameScreen({usernameError,checkUsername,setStep,step,name,setName}) {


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
              i === 0 && { backgroundColor: ANA_RENK }
            ]}
          />
        ))}
      </View>

      {/* BAŞLIK */}
      <Text style={styles.title}>İsim Soyisim</Text>
      <Text style={styles.subtitle}>
        İsim Soyisim bilgilerinizi girinizi
      </Text>
      
      {/* INPUT */}
      <View style={formContainerStyle(styles.inputWrapper)}>
        <TextInput
          value={name}
          onChangeText={setName}
          style={styles.input}
        />
      </View>

      {/* DEVAM */}
      <TouchableOpacity
        onPress={() => {setStep((prev) => prev + 1)}}
        style={[
          styles.continueBtn,
          name && styles.continueActive
        ]}
        disabled={!name}
      >
        <Text
          style={[
            styles.continueText,
            name && { color: "#fff" }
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
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8
  },
  infoText: {
    fontSize: 12,
    color: "#6B7280"
  },
  counter: {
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
