import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { memo, useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useIsFocused } from "../src/lib/safeNavigation";
import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import RoomsGuidePerson, { PERSON_WIDTH } from "./RoomsGuidePerson";

const LOGO = require("../../assets/images/notification-icon-duyona.png");
const PRIMARY = "#A34A38";
const WIDTH = 328;
const HEIGHT = 204;

// Zaman cizgisi saniye olarak tek degerdir; butun hareketler ondan turer. Native surucu dondurur,
// adim degisince React yeniden cizim yapmaz.
const RESERVE = 0;
const REMIND = 4.6;
const TALK = 8.8;
const END = 16.4;

const TALK_STEP = { from: TALK, to: END, title: "İster konuş, ister dinle", text: "Nasıl rahat hissedersen öyle katıl." };
const PLANNED_STEPS = [
  { from: RESERVE, to: REMIND, title: "Yerini ayır", text: "Sana iyi gelecek sohbeti aşağıdan seç." },
  { from: REMIND, to: TALK, title: "Biz haber verelim", text: "Sohbet başlamadan önce sana bildirim göndeririz." },
  TALK_STEP,
];
// Planli oda yokken ayrilacak yer de yok; anlatim bildirimden baslar.
const NOTIFY_STEPS = [
  { from: REMIND, to: TALK, title: "Biz haber verelim", text: "Yukarıdan bildirimi aç, sohbet açılınca haberin olsun." },
  TALK_STEP,
];

// Arkadan one dogru cizilir. says: konusma balonu, [baslangic, bitis] saniyeleriyle.
const FRIENDS = [
  {
    key: "arka-sol", x: 104, y: 78, phase: 0.1, blinks: [2.2, 7.1, 12.4],
    look: { hair: "scarf", hairColor: "#8FB096", skin: "#F1C9AC", neck: "#E2B293", top: "#B7CDB9", shade: "#94B098", legs: "#6F8C78", cushion: "#EAD3C5" },
  },
  {
    key: "arka-sag", x: 224, y: 78, phase: 0.6, blinks: [3.4, 8.3, 13.8],
    look: { hair: "short", hairColor: "#3A2A26", beard: true, skin: "#DDA883", neck: "#CB9470", top: "#8DAEC4", shade: "#6F93AB", legs: "#4F6675", cushion: "#EAD3C5" },
    says: { text: "Seni anlıyorum.", at: [11.3, 13.4], left: 176, width: 104, tail: 48 },
  },
  {
    key: "yan-sol", x: 44, y: 92, phase: 0.35, blinks: [1.3, 6.2, 11.9],
    look: { hair: "long", hairColor: "#6B4433", skin: "#F3CDB0", neck: "#E4B797", top: "#E3B566", shade: "#C6963F", legs: "#7A5B4A", cushion: "#E3C6B5" },
    says: { text: "Bu hafta biraz zordu.", at: [9.1, 11.2], left: 10, width: 132, tail: 34 },
  },
  {
    key: "yan-sag", x: 284, y: 92, phase: 0.85, blinks: [2.9, 9.6, 14.7],
    look: { hair: "bun", hairColor: "#2F2530", glasses: true, skin: "#EDBE9C", neck: "#DCA783", top: "#A99BC6", shade: "#8A7BAB", legs: "#5C5170", cushion: "#E3C6B5" },
  },
];
const YOU = {
  x: 164, y: 100, phase: 0.5, blinks: [3.9, 7.8, 12.9],
  look: { hair: "curly", hairColor: "#7A4A34", skin: "#F0C6A6", neck: "#E0AF8D", top: "#B5533F", shade: "#8F3D2D", legs: "#4A3A42", cushion: "#D9A48E" },
  says: { text: "İyi ki geldim.", at: [13.6, 15.8], left: 116, width: 96, tail: 48 },
};

const at = (time, stops) => time.interpolate({
  inputRange: stops.map(([when]) => when),
  outputRange: stops.map(([, value]) => value),
  extrapolate: "clamp",
});
const show = (time, from, to, fade = 0.22) => at(time, [[from, 0], [from + fade, 1], [to - fade, 1], [to, 0]]);
const pop = (time, when) => at(time, [[when, 0.6], [when + 0.2, 1.08], [when + 0.34, 1]]);
// Turun basi ile sonu ayni kalsin diye tam sayida dalga.
const wave = (time, size, cycles, phase, unit = "") => {
  const count = cycles * 10;
  return at(time, Array.from({ length: count + 1 }, (_, i) => {
    const value = size * Math.sin(2 * Math.PI * (phase + (i / count) * cycles));
    return [(END * i) / count, unit ? `${value.toFixed(3)}${unit}` : value];
  }));
};
const blinking = (time, moments) => at(time, moments.flatMap((when) => [[when, 1], [when + 0.07, 0.1], [when + 0.16, 1]]));
const talking = (time, [from, to]) => {
  const levels = [0.35, 1, 0.5, 0.9, 0.3, 0.8];
  const count = Math.floor((to - from - 0.6) / 0.13);
  return {
    opacity: show(time, from + 0.15, to - 0.45, 0.08),
    open: at(time, Array.from({ length: count }, (_, i) => [from + 0.15 + i * 0.13, levels[i % levels.length]])),
  };
};

function Person({ time, person }) {
  const { x, y, phase, blinks, look, says } = person;
  const nod = says ? [{ rotate: at(time, [
    [says.at[0], "0deg"], [says.at[0] + 0.4, "-3.5deg"], [says.at[0] + 0.9, "3deg"], [says.at[0] + 1.4, "-2.5deg"], [says.at[1], "0deg"],
  ]) }] : [];
  return (
    <View style={{ position: "absolute", left: x - PERSON_WIDTH / 2, top: y }}>
      <RoomsGuidePerson
        look={look}
        blink={blinking(time, blinks)}
        mouth={says ? talking(time, says.at) : null}
        motion={[{ translateY: wave(time, 0.9, 5, phase) }, { rotate: wave(time, 1.3, 3, phase, "deg") }, ...nod]}
      />
    </View>
  );
}

function Bubble({ time, person: { y, says }, own }) {
  return (
    <Animated.View
      style={[styles.bubble, own ? styles.ownBubble : null, {
        left: says.left, width: says.width, top: y - 34,
        opacity: show(time, ...says.at),
        transform: [{ translateY: at(time, [[says.at[0], 7], [says.at[0] + 0.3, 0]]) }, { scale: pop(time, says.at[0]) }],
      }]}
    >
      <Text allowFontScaling={false} numberOfLines={1} style={[styles.bubbleText, own ? styles.ownText : null]}>{says.text}</Text>
      <View style={[styles.tail, own ? styles.ownBubble : null, { left: says.tail - 4 }]} />
    </Animated.View>
  );
}

// Dinlerken "Sen"den yukselen kalp.
function Heart({ time, when, left }) {
  return (
    <Animated.View
      style={[styles.heart, { left }, {
        opacity: at(time, [[when, 0], [when + 0.25, 1], [when + 0.9, 1], [when + 1.4, 0]]),
        transform: [{ translateY: at(time, [[when, 8], [when + 1.4, -20]]) }, { scale: pop(time, when) }],
      }]}
    >
      <Ionicons name="heart" size={13} color="#D9705A" />
    </Animated.View>
  );
}

function Cloud({ style, drift }) {
  return (
    <Animated.View style={[styles.cloud, style, { transform: [{ translateX: drift }] }]}>
      <View style={[styles.puff, { left: 0, top: 9, width: 26, height: 16 }]} />
      <View style={[styles.puff, { left: 12, top: 0, width: 26, height: 25 }]} />
      <View style={[styles.puff, { left: 28, top: 7, width: 30, height: 18 }]} />
    </Animated.View>
  );
}

function Reserve({ time }) {
  const TAP = 1.9;
  return (
    <>
      <Animated.View style={[styles.emptyPlace, { opacity: at(time, [[0, 1], [TAP + 0.2, 1], [TAP + 0.45, 0], [16, 0], [END, 1]]) }]}>
        <Animated.View style={[styles.emptyGlow, { transform: [{ scale: at(time, [[0, 1], [0.6, 1.12], [1.2, 1], [1.8, 1.12]]) }] }]} />
      </Animated.View>
      <Animated.View
        style={[styles.button, {
          opacity: show(time, 0.3, TAP + 0.35, 0.18),
          transform: [{ scale: at(time, [[0.3, 0.7], [0.5, 1.06], [0.64, 1], [TAP - 0.1, 1], [TAP, 0.92], [TAP + 0.14, 1]]) }],
        }]}
      >
        <Ionicons name="ticket-outline" size={14} color="#FFFFFF" />
        <Text allowFontScaling={false} style={styles.buttonText}>Yer Ayırt</Text>
      </Animated.View>
      <Animated.View
        style={[styles.finger, {
          opacity: show(time, 0.9, TAP + 0.4, 0.18),
          transform: [
            { translateX: at(time, [[0.9, 26], [1.65, 0]]) }, { translateY: at(time, [[0.9, 34], [1.65, 0]]) },
            { scale: at(time, [[TAP - 0.12, 1], [TAP, 0.78], [TAP + 0.14, 1]]) },
          ],
        }]}
      />
      <Animated.View style={[styles.button, styles.reserved, { opacity: show(time, 2.75, REMIND), transform: [{ scale: pop(time, 2.75) }] }]}>
        <Ionicons name="checkmark" size={14} color="#52725B" />
        <Text allowFontScaling={false} style={[styles.buttonText, styles.reservedText]}>Yerin Ayrıldı</Text>
      </Animated.View>
    </>
  );
}

function Notice({ time, planned }) {
  const from = REMIND + 0.45;
  const to = TALK - 0.1;
  return (
    <Animated.View
      style={[styles.notice, {
        opacity: show(time, from, to, 0.2),
        transform: [{ translateY: at(time, [[from, -46], [from + 0.32, 5], [from + 0.5, 0], [to - 0.3, 0], [to, -40]]) }],
      }]}
    >
      <View style={styles.noticeIcon}><Image source={LOGO} style={styles.noticeLogo} tintColor="#FFFFFF" resizeMode="contain" /></View>
      <View style={styles.noticeCopy}>
        <Text allowFontScaling={false} style={styles.noticeTitle}>Duyona</Text>
        <Text allowFontScaling={false} numberOfLines={1} style={styles.noticeText}>
          {planned ? "Sohbetin 10 dakika sonra başlıyor" : "Yeni bir sohbet başladı"}
        </Text>
      </View>
      <Text allowFontScaling={false} style={styles.noticeTime}>şimdi</Text>
    </Animated.View>
  );
}

function Scene({ time, planned }) {
  const { width } = useWindowDimensions();
  const scale = Math.min(1, (width - 32) / WIDTH);
  // Yer ayirmali anlatimda "Sen" sonradan gelip oturur, sonda kalkar ki basa donus sicramasin.
  const arrive = planned ? {
    opacity: at(time, [[2.1, 0], [2.3, 1], [15.9, 1], [16.3, 0]]),
    transform: [{ translateY: at(time, [[2.1, 40], [2.5, -7], [2.72, 2], [2.86, 0], [15.9, 0], [16.3, 14]]) }],
  } : null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: WIDTH * scale, height: HEIGHT * scale }}
    >
      <View style={[styles.scene, { transform: [{ scale }] }]}>
        <View style={styles.sun} />
        <Cloud style={{ left: 22, top: 26 }} drift={wave(time, 9, 1, 0)} />
        <Cloud style={{ left: 246, top: 14 }} drift={wave(time, 11, 1, 0.5)} />
        <View style={styles.floor} />
        {FRIENDS.map((person) => <Person key={person.key} time={time} person={person} />)}
        {planned ? <Reserve time={time} /> : null}
        <Animated.View style={[StyleSheet.absoluteFill, arrive]}>
          <Person time={time} person={YOU} />
        </Animated.View>
        <Heart time={time} when={10.2} left={190} />
        <Heart time={time} when={12.3} left={128} />
        {[...FRIENDS, YOU].map((person) => person.says ? <Bubble key={person.says.text} time={time} person={person} own={person === YOU} /> : null)}
        <Notice time={time} planned={planned} />
      </View>
    </View>
  );
}

// Canli oda yokken sohbetlerin nasil isledigini kendi kendine anlatan kucuk sahne.
// planned degisirse key ile bastan kurulmali: zaman cizgisinin baslangici farkli.
function RoomsEmptyGuide({ planned }) {
  const steps = planned ? PLANNED_STEPS : NOTIFY_STEPS;
  const from = steps[0].from;
  const [time] = useState(() => new Animated.Value(from));
  const [still, setStill] = useState(false);
  // Alt sekmeler ayri bir gezinme agacinda: expo-router'in useFocusEffect'i sekme degisimini gormez,
  // yalnizca ustune baska sayfa acilinca haber verir. Ikisi birlikte dinlenir.
  const tabOpen = useIsFocused();

  useEffect(() => {
    let active = true;
    const apply = (on) => { if (active) setStill(Boolean(on)); };
    AccessibilityInfo.isReduceMotionEnabled().then(apply).catch(() => {});
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", apply);
    return () => {
      active = false;
      listener?.remove?.();
    };
  }, []);

  useFocusEffect(useCallback(() => {
    if (!tabOpen) return undefined;
    if (still) {
      time.setValue(14.5);
      return undefined;
    }
    time.setValue(from);
    const loop = Animated.loop(Animated.timing(time, {
      toValue: END,
      duration: (END - from) * 1000,
      easing: Easing.linear,
      useNativeDriver: true,
    }));
    loop.start();
    return () => loop.stop();
  }, [time, from, still, tabOpen]));

  return (
    <View style={styles.guide}>
      <Scene time={time} planned={planned} />
      {still ? null : (
        <View style={styles.progress} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {steps.map((step) => (
            <View key={step.title} style={styles.track}>
              <Animated.View style={[styles.fill, {
                opacity: at(time, [[END - 0.3, 1], [END, 0]]),
                transform: [{ translateX: at(time, [[step.from, -TRACK], [step.to, 0]]) }],
              }]} />
            </View>
          ))}
        </View>
      )}
      <View accessible accessibilityLabel={steps.map((step) => `${step.title}. ${step.text}`).join(" ")} style={styles.words}>
        {still ? steps.map((step) => <Text key={step.title} style={styles.stepText}>{step.title}</Text>) : steps.map((step) => (
          <Animated.View
            key={step.title}
            // Yukseklik en uzun (bildirim) adimdan gelir, digerleri ustune biner; alttaki liste oynamaz.
            style={[step.from === REMIND ? null : styles.over, { opacity: show(time, step.from, step.to, 0.24) }]}
          >
            <Text style={styles.stepTitle}>{step.title}</Text>
            <Text style={styles.stepText}>{step.text}</Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

export default memo(RoomsEmptyGuide);

const TRACK = 26;
const shadow = { boxShadow: "0px 3px 10px rgba(122, 74, 56, 0.16)" };

const styles = StyleSheet.create({
  guide: { alignSelf: "stretch", alignItems: "center", gap: 12 },
  scene: { width: WIDTH, height: HEIGHT, borderRadius: 26, overflow: "hidden", backgroundColor: "#FBF1EA", transformOrigin: "top left" },
  sun: { position: "absolute", left: 89, top: 26, width: 150, height: 150, borderRadius: 75, backgroundColor: "#F7E2D5" },
  floor: { position: "absolute", left: -40, right: -40, top: 160, height: 120, borderRadius: 200, backgroundColor: "#F3DCCD" },
  cloud: { position: "absolute", width: 58, height: 26 },
  puff: { position: "absolute", borderRadius: 14, backgroundColor: "#FFFFFF" },

  emptyPlace: { position: "absolute", left: YOU.x - 36, top: 180, width: 72, height: 18, alignItems: "center", justifyContent: "center" },
  emptyGlow: { width: 70, height: 15, borderRadius: 8, borderWidth: 1.5, borderStyle: "dashed", borderColor: PRIMARY, backgroundColor: "#FBEDE4" },
  button: {
    position: "absolute", left: 111, top: 132, width: 106, height: 34, borderRadius: 11, backgroundColor: PRIMARY,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, ...shadow,
  },
  buttonText: { fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#FFFFFF" },
  reserved: { left: 104, width: 120, top: 60, height: 30, backgroundColor: "#EFF6F0" },
  reservedText: { color: "#52725B" },
  finger: {
    position: "absolute", left: 200, top: 151, width: 24, height: 24, borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.75)", borderWidth: 2, borderColor: "rgba(74,52,43,0.45)",
  },

  notice: {
    position: "absolute", left: 28, right: 28, top: 12, height: 48, borderRadius: 16, paddingHorizontal: 10,
    backgroundColor: "#FFFFFF", flexDirection: "row", alignItems: "center", gap: 10, ...shadow,
  },
  noticeIcon: { width: 30, height: 30, borderRadius: 9, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center" },
  noticeLogo: { width: 22, height: 22 },
  noticeCopy: { flex: 1 },
  noticeTitle: { fontSize: 11.5, lineHeight: 15, fontWeight: "700", color: "#2F2622" },
  noticeText: { fontSize: 11.5, lineHeight: 15, color: "#6F625C" },
  noticeTime: { alignSelf: "flex-start", marginTop: 9, fontSize: 9.5, lineHeight: 12, color: "#A89A93" },

  bubble: { position: "absolute", height: 28, borderRadius: 14, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", ...shadow },
  ownBubble: { backgroundColor: PRIMARY },
  tail: { position: "absolute", bottom: -3, width: 9, height: 9, borderRadius: 2, backgroundColor: "#FFFFFF", transform: [{ rotate: "45deg" }] },
  bubbleText: { fontSize: 11.5, lineHeight: 15, fontWeight: "600", color: "#4A3A34" },
  ownText: { color: "#FFFFFF" },
  heart: { position: "absolute", top: 96 },

  progress: { flexDirection: "row", gap: 5 },
  track: { width: TRACK, height: 3, borderRadius: 1.5, overflow: "hidden", backgroundColor: "#EFE3DB" },
  fill: { width: TRACK, height: 3, borderRadius: 1.5, backgroundColor: PRIMARY },
  words: { alignSelf: "stretch" },
  over: { position: "absolute", top: 0, left: 0, right: 0 },
  stepTitle: { fontSize: 15, lineHeight: 21, fontWeight: "600", color: PRIMARY, textAlign: "center" },
  stepText: { ...EMPTY_DESCRIPTION, marginTop: 2 },
});
