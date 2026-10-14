import { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text } from "react-native";

export default function QuestionBanner({ visible, question, onHide }) {
  const slideAnim = useRef(new Animated.Value(-100)).current; // yukarıda başlar
  const questionText =
    typeof question === "string"
      ? question
      : String(
          question?.question ||
            question?.message ||
            question?.text ||
            question?.content ||
            ""
        );

  useEffect(() => {
    if (visible) {
      // Aşağı kaydır
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }).start();

      // 10 saniye sonra kapat
      const timer = setTimeout(() => {
        Animated.timing(slideAnim, {
          toValue: -100,
          duration: 400,
          useNativeDriver: true,
        }).start(() => onHide());
      }, 10000);

      return () => clearTimeout(timer);
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <Animated.View
      style={[
        styles.banner,
        { transform: [{ translateY: slideAnim }] }
      ]}
    >
      <Text style={styles.title}>Yeni Soru Geldi</Text>
      <Text style={styles.text}>{questionText}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    top: 10,
    left: 10,
    right: 0,    // ← Ekranı sağa kadar uzatır
    width: "102%",
    backgroundColor: "#1e88e5",
    paddingHorizontal: 15,
    zIndex: 9999,
    elevation: 10,
    paddingVertical : 10,
    borderRadius : 10
    },
  title: {
    fontSize: 16,
    color: "#fff",
    fontWeight: "bold",
    marginBottom: 5,
  },
  text: {
    fontSize: 15,
    color: "#fff"
  }
});
