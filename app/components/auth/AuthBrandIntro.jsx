import { Image, StyleSheet, Text, View } from "react-native";

export default function AuthBrandIntro({ branding, title }) {
  return (
    <View style={styles.container}>
      <View style={styles.identity} accessible accessibilityLabel={branding?.logoAlt || "Duyona"}>
        <Image source={branding?.logoUrl ? { uri: branding.logoUrl } : require("../../../image.png")} style={styles.logo} resizeMode="contain" />
        <Text style={styles.wordmark} allowFontScaling={false}>Duyona</Text>
      </View>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", marginBottom: 28 },
  identity: { alignItems: "center", marginBottom: 20 },
  logo: { width: 88, height: 72 },
  wordmark: { fontFamily: "TanPearl", fontWeight: "400", fontSize: 26, lineHeight: 40, color: "#A34A38", includeFontPadding: false, paddingHorizontal: 8 },
  title: { fontSize: 24, lineHeight: 32, fontWeight: "700", color: "#121826", textAlign: "center", letterSpacing: -0.4 },
});
