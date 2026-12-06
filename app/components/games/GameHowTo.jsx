import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { AppHeaderIconButton } from "../AppHeader";

const PRIMARY = "#A34A38";
const SEEN_PREFIX = "@duyona_howto_seen_";

// Her oyunun "Nasıl oynanır?" içeriği. Metinler oyunun gerçek kurallarından alınmıştır.
export const GAME_HOWTO = {
  sudoku: {
    title: "Sudoku Nasıl Oynanır?",
    intro: "9×9 tahtadaki boş kareleri 1-9 arası sayılarla doldur.",
    steps: [
      { icon: "hand-left-outline", head: "Bir kare seç", text: "Boş bir kareye dokun." },
      { icon: "keypad-outline", head: "Sayıyı gir", text: "Alttaki sayılardan birine dokun." },
      { icon: "grid-outline", head: "Kural", text: "Her satırda, her sütunda ve her 3×3 kutuda 1'den 9'a kadar sayılar birer kez olmalı." },
    ],
    tip: "Takılırsan not al, geri al ya da günlük ipucu hakkını kullan. Zorlanırsan daha kolay bir seviyeyle başla.",
  },
  snake: {
    title: "Yılan Nasıl Oynanır?",
    intro: "Yılanı yönlendirip yemleri topla, uzadıkça puanın artsın.",
    steps: [
      { icon: "swap-horizontal-outline", head: "Yönlendir", text: "Ekranda kaydır ya da alttaki yön düğmelerine dokun." },
      { icon: "nutrition-outline", head: "Yemi topla", text: "Yem yedikçe yılan uzar ve puan kazanırsın." },
      { icon: "alert-circle-outline", head: "Dikkat et", text: "Duvarlara ve kendi kuyruğuna çarparsan oyun biter." },
    ],
    tip: "Duraklat düğmesiyle istediğin an mola verebilirsin.",
  },
  "2048": {
    title: "2048 Nasıl Oynanır?",
    intro: "Aynı sayıları birleştirerek 2048 karesine ulaşmaya çalış.",
    steps: [
      { icon: "swap-vertical-outline", head: "Kaydır", text: "Ekranda kaydır ya da yön düğmelerine dokun. Tüm kareler o yöne kayar." },
      { icon: "add-circle-outline", head: "Birleştir", text: "Aynı sayılı iki kare çarpışınca toplanıp tek kare olur (2+2=4)." },
      { icon: "flag-outline", head: "Hedef", text: "2048 karesine ulaş. Tahta dolar ve hamle kalmazsa oyun biter." },
    ],
    tip: "En büyük sayıyı bir köşede tutmak işini kolaylaştırır.",
  },
  memory: {
    title: "Hafıza Nasıl Oynanır?",
    intro: "Aynı sembolü taşıyan kart çiftlerini bul.",
    steps: [
      { icon: "albums-outline", head: "İki kart aç", text: "Her turda iki karta dokunarak çevir." },
      { icon: "checkmark-circle-outline", head: "Eşleşirse kalır", text: "Semboller aynıysa kartlar açık kalır." },
      { icon: "refresh-outline", head: "Değilse kapanır", text: "Farklıysa kartlar tekrar kapanır; yerlerini aklında tut." },
    ],
    tip: "Tüm çiftleri ne kadar az hamlede bulursan o kadar iyi.",
  },
  mangala: {
    title: "Mangala Nasıl Oynanır?",
    intro: "Yapay zekâya karşı hazineni taşlarla doldur. 48 taşın 25'ini toplayan kazanır.",
    steps: [
      { icon: "hand-left-outline", head: "Bir kuyu seç", text: "Kendi kuyularından birine dokun. İçindeki taşlar sırayla birer birer dağılır: önce hazinene doğru ilerler, sonra rakip tarafa geçer; rakibin hazinesi atlanır." },
      { icon: "trophy-outline", head: "Ekstra hamle ve taş kazan", text: "Son taş senin hazinene düşerse tekrar oynarsın. Rakip kuyuda sayıyı çift yaparsan o kuyu, kendi boş kuyuna düşersen karşısındaki taşlar senin olur." },
      { icon: "flag-outline", head: "Oyun sonu", text: "Bir tarafın kuyuları boşalınca oyun biter; kuyularını ilk bitiren, rakipte kalan taşları hazinesine ekler." },
    ],
    tip: "Hamle yapmadan önce taşları say: son taşın hazinene düşecekse tekrar oynarsın.",
  },  stroop: {
    title: "Stroop Nasıl Oynanır?",
    intro: "Kelimenin ne yazdığına değil, hangi renkte yazıldığına bak.",
    steps: [
      { icon: "color-palette-outline", head: "Rengi seç", text: "Örneğin \"MAVİ\" kelimesi kırmızıyla yazılmışsa kırmızıya dokun." },
      { icon: "timer-outline", head: "60 saniyen var", text: "Süre dolana kadar olabildiğince çok doğru cevap ver." },
      { icon: "flame-outline", head: "Seri yap", text: "Üst üste doğru bilirsen puan çarpanı artar. Yanlış cevap süreden 3 saniye götürür." },
    ],
    tip: "Hızlı olmak kadar doğru olmak da önemli.",
  },
};

/**
 * Oyuna ilk girişte "Nasıl oynanır?" penceresini bir kez otomatik açar.
 * `open` ile sonradan istenildiği zaman yeniden açılabilir.
 */
export function useGameHowTo(gameKey) {
  const [visible, setVisible] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      let seen = false;
      try { seen = (await AsyncStorage.getItem(SEEN_PREFIX + gameKey)) === "1"; } catch { /* okunamazsa göster */ }
      if (mounted.current && !seen) setVisible(true);
    })();
    return () => { mounted.current = false; };
  }, [gameKey]);

  const open = useCallback(() => setVisible(true), []);
  const close = useCallback(() => {
    setVisible(false);
    AsyncStorage.setItem(SEEN_PREFIX + gameKey, "1").catch(() => {});
  }, [gameKey]);

  return { visible, open, close };
}

export function HowToButton({ onPress }) {
  return <AppHeaderIconButton icon="help-circle-outline" accessibilityLabel="Nasıl oynanır" onPress={onPress} />;
}

export default function GameHowTo({ gameKey, visible, onClose }) {
  const content = GAME_HOWTO[gameKey];
  if (!content) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={styles.card} accessibilityViewIsModal>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.cardContent}>
            <View style={styles.badge}><Ionicons name="help" size={26} color={PRIMARY} /></View>
            <Text accessibilityRole="header" style={styles.title}>{content.title}</Text>
            <Text style={styles.intro}>{content.intro}</Text>
            <View style={styles.steps}>
              {content.steps.map((step, index) => (
                <View key={step.head} style={styles.step}>
                  <View style={styles.stepIcon}>
                    <Ionicons name={step.icon} size={20} color={PRIMARY} />
                  </View>
                  <View style={styles.stepCopy}>
                    <Text style={styles.stepHead}>{`${index + 1}. ${step.head}`}</Text>
                    <Text style={styles.stepText}>{step.text}</Text>
                  </View>
                </View>
              ))}
            </View>
            {content.tip ? <Text style={styles.tip}>{`İpucu: ${content.tip}`}</Text> : null}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Anladım" style={styles.button} onPress={onClose} activeOpacity={0.85}>
              <Text style={styles.buttonText}>Anladım, başlayalım</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(31,24,21,0.55)", justifyContent: "center", alignItems: "center", padding: 20 },
  card: { width: "100%", maxWidth: 460, maxHeight: "88%", backgroundColor: "#FFFFFF", borderRadius: 26, overflow: "hidden" },
  cardContent: { padding: 24, alignItems: "center" },
  badge: { width: 52, height: 52, borderRadius: 26, backgroundColor: "#F7E7E0", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  title: { fontSize: 21, lineHeight: 28, fontWeight: "800", color: "#1F2937", textAlign: "center" },
  intro: { fontSize: 14, lineHeight: 21, color: "#6B7280", textAlign: "center", marginTop: 6, marginBottom: 18 },
  steps: { width: "100%", gap: 14 },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  stepIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: "#FAF1ED", alignItems: "center", justifyContent: "center" },
  stepCopy: { flex: 1, minWidth: 0 },
  stepHead: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#2B2420" },
  stepText: { fontSize: 13, lineHeight: 19, color: "#6B7280", marginTop: 2 },
  tip: { fontSize: 12, lineHeight: 18, color: PRIMARY, textAlign: "center", marginTop: 18 },
  button: { alignSelf: "stretch", marginTop: 20, backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 14, alignItems: "center" },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});
