import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { PICK_ORDER, PICK_START } from "../../src/lib/moods";
import MoodSphere, { SPHERE_SIZE } from "./MoodVisuals";

const WORD_STEP = 112; // yan yana iki kelimenin ortalari arasi
const TICK_STEP = 23;

// Kure saga sola kaydirilir; rengi, kelime ve sayfanin tonu birlikte degisir.
// Kaydirma telefonun kendi yatay listesidir: her duygu gorunmez bir sayfadir, gorseller onu izler.
// scrollX sayfadan gelir; arka plan da ayni degeri kullanir.
export default function MoodPicker({ width, scrollX, past, onContinue }) {
  const scroller = useRef(null);
  const [index, setIndex] = useState(PICK_START);
  const settled = useRef(PICK_START);
  const position = useMemo(() => Animated.divide(scrollX, width), [scrollX, width]);
  const mood = PICK_ORDER[index];

  // Yeni duyguya gecince hafif titresim.
  useEffect(() => {
    if (settled.current === index) return;
    settled.current = index;
    Haptics.selectionAsync().catch(() => {});
  }, [index]);

  // Liste hazir olunca ve genislik degisince (tablet dondurme) ayni duyguda kal.
  useEffect(() => { scrollX.setValue(settled.current * width); }, [scrollX, width]);
  const keepPlace = () => scroller.current?.scrollTo({ x: settled.current * width, animated: false });

  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
    useNativeDriver: true,
    listener: ({ nativeEvent }) => {
      setIndex(Math.max(0, Math.min(PICK_ORDER.length - 1, Math.round(nativeEvent.contentOffset.x / width))));
    },
  }), [scrollX, width]);

  const goTo = (next) => {
    if (next < 0 || next >= PICK_ORDER.length) return;
    scroller.current?.scrollTo({ x: next * width, animated: true });
  };

  const layers = PICK_ORDER
    .map((item, i) => ({ mood: item, i, opacity: position.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: "clamp" }) }))
    .filter(({ i }) => Math.abs(i - index) <= 1);

  return (
    <View style={styles.wrap}>
      <View
        style={{ width }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Bugün nasılsın?"
        accessibilityValue={{ text: mood.label }}
        accessibilityActions={[{ name: "increment", label: "Sonraki duygu" }, { name: "decrement", label: "Önceki duygu" }]}
        onAccessibilityAction={({ nativeEvent }) => goTo(index + (nativeEvent.actionName === "increment" ? 1 : -1))}
      >
        <View style={styles.sphere}><MoodSphere layers={layers} past={past} /></View>
        <Text style={styles.question}>Bugün nasılsın?</Text>
        <View style={styles.words}>
          {PICK_ORDER.map((item, i) => (
            <Animated.Text
              key={item.key}
              numberOfLines={1}
              maxFontSizeMultiplier={1.15}
              style={[styles.word, {
                left: width / 2 - 80,
                opacity: position.interpolate({ inputRange: [i - 2, i - 1, i, i + 1, i + 2], outputRange: [0, 0.6, 1, 0.6, 0], extrapolate: "clamp" }),
                transform: [
                  { translateX: position.interpolate({ inputRange: [i - 2, i + 2], outputRange: [WORD_STEP * 2, -WORD_STEP * 2], extrapolate: "clamp" }) },
                  { scale: position.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0.66, 1, 0.66], extrapolate: "clamp" }) },
                ],
              }]}
            >
              {item.label}
            </Animated.Text>
          ))}
        </View>
        <View style={styles.ticks}>
          {PICK_ORDER.map((item) => <View key={item.key} style={styles.tick} />)}
          <Animated.View style={[styles.tickNow, { transform: [{ translateX: Animated.multiply(position, TICK_STEP) }] }]} />
        </View>
        <Animated.ScrollView
          ref={scroller}
          testID="mood-picker-scroll"
          horizontal
          pagingEnabled
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: PICK_START * width, y: 0 }}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onContentSizeChange={keepPlace}
          importantForAccessibility="no-hide-descendants"
          style={StyleSheet.absoluteFill}
        >
          {/* Yandaki kelimeye (ya da o yandaki bosluga) dokunmak da kaydirir. */}
          {PICK_ORDER.map((item, i) => (
            <View key={item.key} style={[styles.page, { width }]}>
              <Pressable accessible={false} testID={`mood-prev-${item.key}`} onPress={() => goTo(i - 1)} style={styles.side} />
              <View style={styles.side} />
              <Pressable accessible={false} testID={`mood-next-${item.key}`} onPress={() => goTo(i + 1)} style={styles.side} />
            </View>
          ))}
        </Animated.ScrollView>
      </View>
      <TouchableOpacity activeOpacity={0.85} onPress={() => onContinue(mood.key)} accessibilityRole="button" accessibilityLabel={`${mood.label} ile devam et`} style={styles.button}>
        <Text style={styles.buttonText}>Devam</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center" },
  sphere: { alignItems: "center", height: SPHERE_SIZE + 24 },
  question: { fontSize: 15, lineHeight: 21, color: "#6A574D", textAlign: "center" },
  words: { height: 44, marginTop: 4, overflow: "hidden" },
  word: { position: "absolute", top: 0, width: 160, textAlign: "center", fontSize: 29, lineHeight: 44, fontWeight: "500", letterSpacing: -0.4, color: "#33251F" },
  ticks: { flexDirection: "row", alignSelf: "center", gap: 7, marginTop: 10, marginBottom: 22 },
  tick: { width: 16, height: 3, borderRadius: 2, backgroundColor: "#33251F24" },
  tickNow: { position: "absolute", left: -4, width: 24, height: 3, borderRadius: 2, backgroundColor: "#33251F" },
  page: { flexDirection: "row", height: "100%" },
  side: { flex: 1 },
  button: { alignSelf: "stretch", marginHorizontal: 24, minHeight: 50, borderRadius: 14, backgroundColor: "#A34A38", alignItems: "center", justifyContent: "center" },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
});
