import { Ionicons } from "@expo/vector-icons";
import { useContext, useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { floatingNavigationLayout } from "../../src/lib/floatingNavigationLayout";
import { TabSwipeContext } from "../../src/lib/tabSwipe";
import { AGENDA } from "../../src/theme/agenda";
import { agendaCategoryLabel, agendaDateLabel } from "../../src/lib/agendaPresentation";
import AgendaContent from "../agenda/AgendaContent";

const PAPER = "#FFFFFF";
const INK = "#1F1B17";
const LINE = "#E4DED3";
const TURN_MS = 650;
const PAGER_HEIGHT = 54;
// "Düşünceni yaz" butonunun saga sola sallanma adimlari (px).
const NUDGE = [-6, 6, -4, 4, 0];
const NUDGE_PAUSE_MS = 2200;
// Sayfanin cevrilebildigini anlatan ipucu: kenar hafifce cekilip geri gelir (p = sayfa genisliginin orani).
const PEEK = [[0.09, 380], [0, 380], [0.05, 260], [0, 320]];
const PEEK_PAUSE_MS = 1600;
const PEEK_REPEAT = 1;
// Kullanici bir kez sayfa cevirdiyse uygulama acik kaldigi surece ipucu tekrar oynamaz.
let pageTurned = false;


// Tek sayfa = tek gundem. Gorsel alani yalniz gundemde gorsel varsa cizilir.
function Page({ agenda, last }) {
  const date = agendaDateLabel(agenda.published_at || agenda.created_at);
  // Etiketi olmayan konuda varsayilan "Gundem" yazisi gosterilmez.
  const label = agendaCategoryLabel(agenda);
  const kicker = [label === "Gündem" ? "" : label, date].filter(Boolean).join("  ·  ");
  const count = Math.max(0, Number(agenda.post_count) || 0);
  return (
    <ScrollView nestedScrollEnabled style={styles.page} contentContainerStyle={styles.pageContent} showsVerticalScrollIndicator={false}>
      <AgendaContent agenda={agenda} kicker={kicker ? <Text style={styles.kicker}>{kicker}</Text> : null} />
      <Text style={styles.count}>{count} paylaşım</Text>
      {last ? <Text style={styles.end}>Bugünlük bu kadar.</Text> : null}
    </ScrollView>
  );
}

// Ustteki sayfa hafifce egilerek sola cekilir, alttaki ortaya cikar. Yalniz
// transform degisir: yazi yeniden dizilmedigi icin telefonu yormaz.
function FlipPage({ position, number, total, width, children }) {
  const moveStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, position.get() - number));
    return { transform: [{ translateX: -(width + 40) * p }, { rotateZ: `${-4 * p}deg` }] };
  });
  return (
    <Animated.View renderToHardwareTextureAndroid style={[styles.layer, { zIndex: total - number }, moveStyle]}>
      {children}
      {/* sayfa kenarinin golgesi, sayfayla birlikte kayar */}
      <View pointerEvents="none" style={[styles.edge, { left: width }]}>
        <LinearGradient colors={["#00000033", "#00000000"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fill} />
      </View>
    </Animated.View>
  );
}

// Gundem sekmesi acilir acilmaz gazete sayfalari gorunur.
export default function AgendaGazette({ agendas, onOpen, viewportHeight = 0 }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabSwipe = useContext(TabSwipeContext);
  const [current, setIndex] = useState(0);
  const count = agendas.length;
  // Yenilemede konu sayisi azalirsa sayfa numarasi tasmasin.
  const index = Math.max(0, Math.min(current, count - 1));
  const position = useSharedValue(0);
  const start = useSharedValue(0);

  // Konu listesi degisirse gorunen sayfa ile animasyon konumu ayni kalsin.
  useEffect(() => {
    position.set(Math.max(0, Math.min(current, count - 1)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  // Dikkat cekmek icin ara ara kisa sallanma; sistemde hareket azaltma aciksa Reanimated oynatmaz.
  const nudge = useSharedValue(0);
  useEffect(() => {
    const [first, ...others] = NUDGE.map(x => withTiming(x, { duration: 90 }));
    nudge.set(withRepeat(withSequence(withDelay(NUDGE_PAUSE_MS, first), ...others), -1));
  }, [nudge]);
  const nudgeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: nudge.get() }] }));

  useEffect(() => {
    if (index > 0) { pageTurned = true; return; }
    if (pageTurned || count < 2) return;
    const [first, ...others] = PEEK.map(([to, duration]) => withTiming(to, { duration, easing: Easing.inOut(Easing.quad) }));
    position.set(withRepeat(withSequence(withDelay(PEEK_PAUSE_MS, first), ...others), PEEK_REPEAT));
  }, [index, count, position]);

  if (!count) return null;

  const timing = { duration: TURN_MS, easing: Easing.inOut(Easing.cubic) };
  const go = step => {
    const next = Math.max(0, Math.min(count - 1, index + step));
    position.set(withTiming(next, timing));
    setIndex(next);
  };

  // Gazetenin yana hareketi sekme kaydirmasindan once gelir.
  const last = count - 1;
  const span = width * 0.8;
  let swipe = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-14, 14])
    .onStart(() => {
      start.set(Math.round(position.get()));
    })
    .onUpdate(event => {
      const moved = Math.max(-1, Math.min(1, -event.translationX / span));
      position.set(Math.max(0, Math.min(last, start.get() + moved)));
    })
    .onEnd(event => {
      const delta = position.get() - start.get();
      let step = 0;
      if (delta > 0.28 || (delta > 0.04 && event.velocityX < -500)) step = 1;
      if (delta < -0.28 || (delta < -0.04 && event.velocityX > 500)) step = -1;
      const next = Math.max(0, Math.min(last, Math.round(start.get() + step)));
      position.set(withTiming(next, { duration: 460, easing: Easing.out(Easing.cubic) }));
      runOnJS(setIndex)(next);
    });
  if (tabSwipe) swipe = swipe.blocksExternalGesture(tabSwipe);

  // Sekmelerin altindan alt menunun ustune kadar olan alani doldur.
  const { barBottom } = floatingNavigationLayout({ width, bottomInset: insets.bottom, platform: Platform.OS });
  const navSpace = barBottom + 60;
  const stackHeight = Math.max(360, viewportHeight ? viewportHeight - navSpace - PAGER_HEIGHT : Math.round(height * 0.6));

  return (
    <View style={styles.reader}>
      <GestureDetector gesture={swipe}>
        <View style={[styles.stack, { height: stackHeight }]} collapsable={false}>
          {agendas.map((agenda, number) => (
            Math.abs(number - index) <= 1 ? (
              <FlipPage key={agenda.id} position={position} number={number} total={count} width={width}>
                <Page agenda={agenda} last={number === count - 1} />
              </FlipPage>
            ) : null
          ))}
        </View>
      </GestureDetector>

      <View style={styles.pager}>
        <View style={styles.pagerArrows}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Önceki sayfa" disabled={index === 0} onPress={() => go(-1)} hitSlop={12}>
          <Ionicons name="chevron-back" size={22} color={index === 0 ? LINE : INK} />
        </TouchableOpacity>
        <Text style={styles.pageNumber}>{index + 1} / {count}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Sonraki sayfa" disabled={index === count - 1} onPress={() => go(1)} hitSlop={12}>
          <Ionicons name="chevron-forward" size={22} color={index === count - 1 ? LINE : INK} />
        </TouchableOpacity>
        </View>
        <Animated.View style={nudgeStyle}>
          <TouchableOpacity accessibilityRole="button" onPress={() => onOpen(agendas[index])} style={styles.write} activeOpacity={0.85}>
            <Ionicons name="create-outline" size={16} color="#FFFFFF" />
            <Text style={styles.writeText}>Düşünceni yaz</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  edge: { position: "absolute", top: 0, bottom: 0, width: 24 },
  reader: { width: "100%", backgroundColor: PAPER },
  stack: { overflow: "hidden" },
  layer: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: PAPER },
  page: { flex: 1, backgroundColor: PAPER },
  pageContent: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 32 },
  kicker: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6, color: AGENDA.accent },
  write: { flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20, backgroundColor: AGENDA.accent },
  writeText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  count: { marginTop: 20, fontSize: 12, color: "#8A8379" },
  end: { marginTop: 28, textAlign: "center", fontFamily: AGENDA.serif, fontStyle: "italic", fontSize: 13, color: "#8A8379" },
  pagerArrows: { flexDirection: "row", alignItems: "center", gap: 10 },
  pager: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, height: PAGER_HEIGHT, borderTopWidth: 1, borderTopColor: LINE },
  pageNumber: { minWidth: 48, textAlign: "center", fontFamily: AGENDA.serif, fontSize: 13, color: INK },
});
