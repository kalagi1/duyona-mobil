import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";

const SNAKE = require("../../assets/images/snake-loader.webp");
const RATIO = 124 / 244;
const WIDTHS = { small: 40, large: 68 };

// Sayfa ve liste beklemelerinde ActivityIndicator yerine: sonsuzlukta donen Duyona yilani.
// Rengi resmin icinde sabittir. Dugme icinde ve koyu zeminde kullanma; orada ActivityIndicator kalir.
export default function SnakeLoader({ size, style, accessibilityLabel = "Yükleniyor" }) {
  const width = typeof size === "number" ? size : WIDTHS[size] || 54;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      style={[styles.box, style]}
    >
      <Image source={SNAKE} contentFit="contain" style={{ width, height: Math.round(width * RATIO) }} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
});
