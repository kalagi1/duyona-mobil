import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

const SUCCESS = "#2ECC71";
const WARNING = "#F39C12";
const BG_SUCCESS = "#EAF8F1";
const BG_WARNING = "#FFF4E5";

export default function VerificationStatusCard({ verified }) {
  const isVerified = verified === true;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isVerified ? BG_SUCCESS : BG_WARNING,
          borderColor: isVerified ? SUCCESS : WARNING,
        },
      ]}
    >
      <View
        style={[
          styles.iconWrapper,
          { backgroundColor: isVerified ? SUCCESS : WARNING },
        ]}
      >
        <Ionicons
          name={isVerified ? "checkmark-circle" : "time-outline"}
          size={26}
          color="#fff"
        />
      </View>

      <View style={styles.textWrapper}>
        <Text style={styles.title}>
          {isVerified ? "Profiliniz doğrulandı" : "Profiliniz henüz doğrulanmadı"}
        </Text>

        <Text style={styles.subtitle}>
          {isVerified
            ? "Tüm özellikleri sorunsuz şekilde kullanabilirsiniz."
            : "Belgelerinizi yükledikten sonra doğrulama süreci başlatılır."}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom : 20
  },

  iconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },

  textWrapper: {
    flex: 1,
  },

  title: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 4,
  },

  subtitle: {
    fontSize: 13,
    color: "#666",
  },
});
