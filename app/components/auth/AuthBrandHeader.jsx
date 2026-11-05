import { Image, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import AppHeader, { AppBackButton } from "../AppHeader";

export default function AuthBrandHeader({ branding, onBack }) {
  const { width } = useWindowDimensions();
  return (
    <AppHeader
      leftSlotWidth={width - 24}
      rightSlotWidth={0}
      leftContent={
        <View style={styles.row}>
          <AppBackButton onPress={onBack} />
          <View style={styles.identity} accessible accessibilityLabel={branding?.logoAlt || "Duyona"}>
            <Image source={branding?.logoUrl ? { uri: branding.logoUrl } : require("../../../image.png")} style={styles.logo} resizeMode="contain" />
            <Text style={styles.wordmark} allowFontScaling={false}>Duyona</Text>
          </View>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  identity: { flexDirection: "row", alignItems: "center", gap: 6 },
  logo: { width: 56, height: 56 },
  wordmark: { fontFamily: "TanPearl", fontWeight: "400", fontSize: 17, lineHeight: 30, color: "#A34A38", includeFontPadding: false, paddingHorizontal: 4, paddingVertical: 2 },
});
