import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import AppHeader from "../components/AppHeader";
import GameHowTo, { HowToButton, useGameHowTo } from "../components/games/GameHowTo";
import { MANGALA_HTML } from "../src/games/mangalaHtml";

const PRIMARY = "#A34A38";
// Sayfa uygulamada açıldığını bilsin (başlık ve Kurallar gizlenir, kuralları uygulama gösterir).
// Bayrak HTML'in içine gömülür; WebView'ın enjeksiyon zamanlamasına bağlı kalmaz.
const EMBED_FLAG = "window.__DUYONA_EMBED = true; true;";
const EMBED_HTML = MANGALA_HTML.replace("<head>", "<head><script>window.__DUYONA_EMBED = true;</script>").replace("<body>", `<body class="embed">`);

export default function MangalaScreen() {
  const howTo = useGameHowTo("mangala");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right", "bottom"]}>
      <StatusBar style="dark" backgroundColor="#FFFFFF" translucent={false} />
      <AppHeader
        title="Mangala"
        subtitle="Yapay zekâya karşı hazineni doldur"
        showBack
        onBackPress={() => router.back()}
        rightContent={<HowToButton onPress={howTo.open} />}
      />
      <GameHowTo gameKey="mangala" visible={howTo.visible} onClose={howTo.close} />
      <View style={styles.webWrap}>
        <WebView
          key={reloadKey}
          testID="mangala-webview"
          originWhitelist={["*"]}
          source={{ html: EMBED_HTML }}
          injectedJavaScriptBeforeContentLoaded={EMBED_FLAG}
          javascriptEnabled
          domStorageEnabled
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          bounces={false}
          overScrollMode="never"
          setSupportMultipleWindows={false}
          style={styles.web}
          onLoadEnd={() => setLoading(false)}
          onError={() => setFailed(true)}
          onHttpError={() => setFailed(true)}
        />
        {failed ? (
          <View style={styles.loading}>
            <Text style={styles.failText}>Oyun yüklenemedi.</Text>
            <TouchableOpacity
              style={styles.retry}
              accessibilityRole="button"
              onPress={() => { setFailed(false); setLoading(true); setReloadKey((k) => k + 1); }}
            >
              <Text style={styles.retryText}>Tekrar dene</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {loading ? (
          <View style={styles.loading} pointerEvents="none">
            <SnakeLoader size="large" />
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFFFF" },
  webWrap: { flex: 1, backgroundColor: "#1b110b" },
  web: { flex: 1, backgroundColor: "#1b110b" },
  failText: { color: "#F3E6DA", fontSize: 15, marginBottom: 12 },
  retry: { minHeight: 44, paddingHorizontal: 22, borderRadius: 14, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center" },
  retryText: { color: "#FFFFFF", fontWeight: "600" },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", backgroundColor: "#1b110b" },
});
