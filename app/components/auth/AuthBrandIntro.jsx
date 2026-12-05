import { Image, StyleSheet, Text, View } from "react-native";

export default function AuthBrandIntro({ branding }) {
  return (
    <View style={styles.container} accessible accessibilityLabel={branding?.logoAlt || "Duyona"}>
      <Image source={branding?.logoUrl ? { uri: branding.logoUrl } : require("../../../image.png")} style={styles.logo} resizeMode="contain" />
      <Text style={styles.wordmark} allowFontScaling={false}>Duyona</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", marginBottom: 28 },
  logo: { width: 124, height: 102 },
  wordmark: { minWidth: 132, fontFamily: "TanPearl", fontWeight: "400", fontSize: 26, lineHeight: 40, color: "#A34A38", includeFontPadding: false, textAlign: "center", paddingHorizontal: 8 },
});
