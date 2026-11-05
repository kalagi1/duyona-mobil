import { setFeedAppearance } from "../src/theme/feedAppearance";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { PRIMARY, SectionCard } from "./_settingsShared";

const KEY = "@duyona_theme";

export default function ThemeScreen() {
  const [selected, setSelected] = useState("Açık");

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((value) => {
        if (value) setSelected(value);
      })
      .catch(() => {});
  }, []);

  const choose = async (value) => {
    setSelected(value);
    await setFeedAppearance(value);
  };

  const darkModeEnabled = selected === "Koyu";

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Görünüm"
          subtitle="Tema ve ekran tercihin"
          showBack
          onBackPress={() => router.back()}
          centerTitle={false}
          bordered
          backgroundColor="#FFFFFF"
          iconButtonStyle={styles.headerIconButton}
          titleStyle={styles.headerTitle}
          subtitleStyle={styles.headerSubtitle}
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <SectionCard style={styles.switchCard}>
          <View style={styles.switchTop}>
            <View style={styles.switchIconWrap}>
              <MaterialIcons name="dark-mode" size={20} color={PRIMARY} />
            </View>
            <View style={styles.switchBody}>
              <Text style={styles.switchTitle}>Koyu Mod</Text>
              <Text style={styles.switchSub}>
                Hızlıca koyu görünüme geçmek istersen buradan açıp kapatabilirsin.
              </Text>
            </View>
            <Switch
              value={darkModeEnabled}
              onValueChange={(next) => choose(next ? "Koyu" : "Açık")}
              trackColor={{ false: "#E2E8F0", true: PRIMARY }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#E2E8F0"
            />
          </View>
        </SectionCard>
        <Text style={styles.helperText}>
          Koyu modu açtığında görünüm tercihi `Koyu`, kapattığında `Açık` olarak kaydedilir.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 8,
    paddingBottom: 0,
  },
  headerIconButton: {
    borderColor: "#DCE2EA",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#121826",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#8A94A6",
    marginTop: 2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 36,
  },
  switchCard: {
    padding: 16,
  },
  switchTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  switchIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: `${PRIMARY}12`,
    alignItems: "center",
    justifyContent: "center",
  },
  switchBody: {
    flex: 1,
  },
  switchTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
  },
  switchSub: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 20,
    color: "#64748B",
  },
  helperText: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 20,
    color: "#64748B",
  },
});
