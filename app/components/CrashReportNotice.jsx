import { useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatCrash, takePreviousCrash } from "../src/lib/crashRecorder";

// Gecici teshis penceresi; yalniz onceki acilista kapanma yasandiysa gorunur.
export default function CrashReportNotice() {
  const insets = useSafeAreaInsets();
  const [record, setRecord] = useState(takePreviousCrash);
  if (!record) return null;
  const text = formatCrash(record);
  return (
    <View style={[styles.layer, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]} accessibilityViewIsModal>
      <View style={styles.card}>
        <Text style={styles.title}>Son hata</Text>
        <Text style={styles.info}>Uygulama en son beklenmedik şekilde kapandı. Bu ekranın görüntüsünü bize iletirsen düzeltebiliriz.</Text>
        <ScrollView style={styles.scroll}><Text selectable style={styles.code}>{text}</Text></ScrollView>
        <Pressable accessibilityRole="button" style={styles.primary} onPress={() => { Share.share({ message: text }).catch(() => {}); }}>
          <Text style={styles.primaryText}>Metni paylaş</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => setRecord(null)}>
          <Text style={styles.secondaryText}>Kapat</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 20000, elevation: 20000, paddingHorizontal: 16, justifyContent: "center", backgroundColor: "rgba(39,27,23,0.45)" },
  card: { maxHeight: "100%", backgroundColor: "#FFFFFF", borderRadius: 24, padding: 20 },
  title: { fontSize: 18, fontWeight: "700", color: "#352722" },
  info: { marginTop: 6, marginBottom: 12, fontSize: 14, lineHeight: 20, color: "#68707C" },
  scroll: { flexShrink: 1, borderRadius: 12, backgroundColor: "#F7F2EF", padding: 12 },
  code: { fontSize: 11, lineHeight: 15, color: "#352722" },
  primary: { marginTop: 14, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#A34A38" },
  primaryText: { color: "#FFFFFF", fontWeight: "600" },
  secondary: { marginTop: 8, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#F4F4F5" },
  secondaryText: { color: "#68707C", fontWeight: "600" },
});
