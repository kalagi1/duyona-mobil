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
import Ionicons from "react-native-vector-icons/Ionicons";

const ANA_RENK = "#A34A38";
const MAX_UZUNLUK = 15;

export default function UsernameScreen({usernameError,checkUsername,setStep,step,username,setUsername}) {

  const uzunluk = username?.length;
  const gecerli = uzunluk > 0 && uzunluk <= MAX_UZUNLUK;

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
              i < 2 && { backgroundColor: ANA_RENK }
            ]}
          />
        ))}
      </View>

      {/* BAŞLIK */}
      <Text style={styles.title}>Kullanıcı Adın</Text>
      <Text style={styles.subtitle}>
        Kullanıcı adını oluştur, daha sonra değiştirebilirsin.
      </Text>
      
      {
        usernameError && usernameError != null ?
          <Text style={{backgroundColor:'#A34A38',paddingVertical : 10 ,paddingHorizontal : 10 , color : '#fff' , borderRadius : 10 , marginVertical : 10}}>
            {usernameError}
          </Text>
        : null
      }
      {/* INPUT */}
      <View style={formContainerStyle(styles.inputWrapper)}>
        <TextInput
          value={username}
          onChangeText={setUsername}
          maxLength={MAX_UZUNLUK}
          style={styles.input}
          autoCapitalize="none"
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
          *Kullanıcı adı 15 karakterden kısa olmalı
        </Text>
        <Text style={styles.counter}>
          {uzunluk}/{MAX_UZUNLUK}
        </Text>
      </View>

      {/* DEVAM */}
      <TouchableOpacity
        onPress={() => {checkUsername()}}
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
