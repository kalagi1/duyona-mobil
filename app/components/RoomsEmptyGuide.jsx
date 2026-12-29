import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { memo, useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";
import { useIsFocused } from "../src/lib/safeNavigation";
import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import RoomsGuidePerson, { FOREARM, PERSON_WIDTH, RoomsGuideArms, RoomsGuideForearm } from "./RoomsGuidePerson";

const LOGO = require("../../assets/images/notification-icon-duyona.png");
const PRIMARY = "#A34A38";
const WIDTH = 328;
const HEIGHT = 204;

// Zaman cizgisi saniye olarak tek degerdir; butun hareketler ondan turer. Native surucu dondurur,
// adim degisince React yeniden cizim yapmaz.
const RESERVE = 0;
const REMIND = 3.4;
const JOIN = 6.4;
const LISTEN = 8.9;
const SPEAK = 16.6;
const LEAVE = 27;
const END = 27.7;
const TAP_RESERVE = 1.5;
const TAP_NOTICE = 5.5;

const LISTEN_STEP = { from: LISTEN, to: SPEAK, title: "İstersen sadece dinle", text: "Hazır hissetmeden konuşman gerekmez." };
const SPEAK_STEP = { from: SPEAK, to: END, title: "İstersen sen de anlat", text: "Nasıl rahat hissedersen öyle katıl." };
const PLANNED_STEPS = [
  { from: RESERVE, to: REMIND, title: "Yerini ayır", text: "Sana iyi gelecek sohbeti aşağıdan seç." },
  { from: REMIND, to: JOIN, title: "Biz haber verelim", text: "Sohbet başlayınca sana bildirim göndeririz." },
  { from: JOIN, to: LISTEN, title: "Dokun, odaya katıl", text: "Masadaki yerin seni bekliyor." },
  LISTEN_STEP,
  SPEAK_STEP,
];
// Planli oda yokken ayrilacak yer de yok; anlatim bildirimden baslar.
const NOTIFY_STEPS = [
  { from: REMIND, to: JOIN, title: "Biz haber verelim", text: "Yukarıdan bildirimi aç, sohbet açılınca haberin olsun." },
  { from: JOIN, to: LISTEN, title: "Dokun, odaya katıl", text: "Masada sana da yer var." },
  LISTEN_STEP,
  SPEAK_STEP,
];

// Hepsi masanin arkasinda, yuzu bize donuk oturur. Kenardakiler masanin kavsi kadar asagidadir.
// arms: ellerin masadaki yuksekligi. moods: duygunun degistigi anlar, hepsi gulumseyerek baslar.
// reach: hareket eden on kol; [saniye, aci, dirsekten ele uzaklik].
const FRIENDS = [
  {
    key: "ic-sol", x: 98, y: 58, arms: 138, phase: 0.1, blinks: [2.2, 6.6, 11.4, 15.2, 19.4, 24],
    moods: [[9.7, "calm"], [21.1, "smile"]],
    side: "left", reach: [[14.4, 3, 18], [15.2, -137, 22], [18.4, -137, 22], [19.2, 3, 18]],
    look: { hair: "side", hairColor: "#5A3A2B", wear: "collar", skin: "#F1C9AC", neck: "#E2B293", top: "#A9C6AF", shade: "#8FB096" },
  },
  {
    key: "ic-sag", x: 230, y: 58, arms: 138, phase: 0.6, blinks: [3.4, 7.9, 13.4, 17.3, 21.2, 25.4],
    moods: [[9.9, "calm"], [21.4, "smile"]],
    look: { hair: "bob", hairColor: "#3E2C2A", wear: "cardigan", skin: "#E6B592", neck: "#D5A07C", top: "#A3C0D3", shade: "#86A8BF" },
  },
  {
    key: "dis-sol", x: 42, y: 68, arms: 149, phase: 0.35, blinks: [1.3, 5.9, 10.2, 13.6, 17.6, 22.4, 26.4],
    moods: [[8.85, "sad"], [17.8, "calm"], [22.7, "smile"]],
    look: { hair: "long", hairColor: "#8A5A3E", wear: "stripe", skin: "#F3CDB0", neck: "#E4B797", top: "#EBC57F", shade: "#D5AA5C" },
  },
  {
    key: "dis-sag", x: 286, y: 68, arms: 149, phase: 0.85, blinks: [2.9, 8.4, 12.1, 16, 20.9, [24.2, 24.8], 26.9],
    moods: [[10.1, "calm"], [21.7, "smile"]],
    side: "left", reach: [[22.9, 3, 18], [23.3, 20, 20], [24.1, -51, 51], [24.9, -51, 51], [25.6, 20, 20], [26, 3, 18]],
    look: { hair: "short", hairColor: "#2F2530", wear: "round", skin: "#EDBE9C", neck: "#DCA783", top: "#BDB1D4", shade: "#A193BE" },
  },
];
const YOU = {
  key: "sen", x: 164, y: 52, arms: 135, phase: 0.5, blinks: [8, 11.9, 15.4, 19.2, 23.1, 26.6],
  moods: [[9.8, "calm"], [20.5, "smile"]],
  side: "right", reach: [[16.8, -183, 18], [17.3, -74, 27], [17.7, -60, 27], [18.1, -76, 27], [18.7, -183, 18], [20.7, -183, 18], [21.2, -72, 27], [21.6, -58, 27], [22, -74, 27], [22.6, -183, 18]],
  look: { hair: "curly", hairColor: "#7A4A34", wear: "cardigan", skin: "#F0C6A6", neck: "#E0AF8D", top: "#C4624D", shade: "#A34A38" },
};
const PEOPLE = [...FRIENDS, YOU];

// Masadaki sohbet, sirayla. at: [baslangic, bitis] saniye; tail: balon ucunun soldan uzakligi.
const LINES = [
  { who: "ic-sol", text: "Hoş geldin!", at: [7.2, 8.8], left: 54, top: 32, width: 88, tail: 44 },
  { who: "dis-sol", text: "Bu hafta biraz zordu.", at: [9, 10.9], left: 10, top: 36, width: 134, tail: 32 },
  { who: "ic-sag", text: "Anlatmak ister misin?", at: [11, 12.7], left: 182, top: 32, width: 136, tail: 48 },
  { who: "dis-sol", text: "Geceleri uyuyamıyorum.", at: [12.8, 14.8], left: 10, top: 36, width: 146, tail: 32 },
  { who: "ic-sol", text: "Seni anlıyorum.", at: [14.9, 16.5], left: 46, top: 32, width: 104, tail: 52 },
  { who: "sen", text: "Ben de aynısını yaşadım.", at: [16.7, 18.7], left: 86, top: 24, width: 156, tail: 78 },
  { who: "dis-sag", text: "Sana ne iyi geldi?", at: [18.8, 20.5], left: 200, top: 36, width: 118, tail: 86 },
  { who: "sen", text: "Birine anlatmak iyi geldi.", at: [20.6, 22.7], left: 83, top: 24, width: 162, tail: 81 },
  { who: "dis-sol", text: "Yalnız değilmişim.", at: [22.8, 24.7], left: 10, top: 36, width: 122, tail: 32 },
  { who: "sen", text: "İyi ki geldim.", at: [24.8, 26.7], left: 116, top: 24, width: 96, tail: 48 },
].map((line) => ({ ...line, speaker: PEOPLE.find(({ key }) => key === line.who) }));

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
const blinking = (time, moments) => at(time, moments.flatMap((moment) => {
  const [when, until] = [moment].flat(); // [bas, son]: gozler bir sure kapali kalir.
  return [[when, 1], [when + 0.07, 0.1], [(until ?? when) + 0.071, 0.1], [(until ?? when) + 0.16, 1]];
}));
const feeling = (time, moods) => {
  const changes = moods.map(([when, to], i) => ({ when, to, from: i ? moods[i - 1][1] : "smile" }));
  // Eski ifade tamamen kaybolurken yenisi gelir; iki agiz ust uste binmez.
  const shown = (...kinds) => at(time, [[0, Number(kinds.includes("smile"))], ...changes.flatMap(({ when, from, to }) => {
    const [before, after] = [kinds.includes(from), kinds.includes(to)].map(Number);
    return before > after ? [[when, 1], [when + 0.08, 0]] : [[when + 0.07, before], [when + 0.15, after]];
  })]);
  const eased = (levels, unit) => at(time, changes.flatMap(({ when, from, to }) => [[when, levels[from]], [when + 0.4, levels[to]]])
    .map(([when, value]) => [when, unit ? `${value}${unit}` : value]));
  return {
    smile: shown("smile"), calm: shown("calm"), sad: shown("sad"), serious: shown("calm", "sad"),
    leftBrow: eased({ smile: 0, calm: -7, sad: -17 }, "deg"), rightBrow: eased({ smile: 0, calm: 7, sad: 17 }, "deg"),
    droop: eased({ smile: 0, calm: 0, sad: 1.4 }),
  };
};
// On kolun yolu: dirsek etrafinda doner, uzaklik degisir; el ve bardak ayni yolu izler.
const path = (reach) => reach.flatMap(([when, turn, far], i) => {
  const next = reach[i + 1] ?? [when, turn, far];
  return Array.from({ length: i + 1 < reach.length ? 8 : 1 }, (_, step) => {
    const part = step / 8;
    const soft = part * part * (3 - 2 * part);
    const angle = turn + (next[1] - turn) * soft;
    const length = far + (next[2] - far) * soft;
    const radians = (angle * Math.PI) / 180;
    return { when: when + (next[0] - when) * part, angle, length, x: length * Math.cos(radians), y: length * Math.sin(radians) };
  });
});
const talking = (time, lines) => {
  const levels = [0.6, 0.95, 0.7, 1, 0.55, 0.85];
  const shown = (closed, opened) => at(time, lines.flatMap(({ at: [from, to] }) => [[from + 0.15, closed], [from + 0.21, opened], [to - 0.51, opened], [to - 0.45, closed]]));
  return {
    opacity: shown(0, 1),
    rest: shown(1, 0),
    open: at(time, lines.flatMap(({ at: [from, to] }) => Array.from(
      { length: Math.floor((to - from - 0.6) / 0.17) },
      (_, i) => [from + 0.15 + i * 0.17, levels[i % levels.length]],
    ))),
  };
};
// Dinleyenler yuzunu konusana cevirir, konusan hafifce sallar.
const listening = (time, person) => at(time, [[0, 0], ...LINES.flatMap(({ speaker, at: [from, to] }) => {
  const side = Math.sign(speaker.x - person.x) * 1.2;
  return [[from + 0.1, 0], [from + 0.45, side], [to - 0.35, side], [to - 0.02, 0]];
})]);
const nodding = (time, lines) => at(time, lines.flatMap(({ at: [from, to] }) => [
  [from, "0deg"], [from + 0.4, "-3.5deg"], [from + 0.9, "3deg"], [from + 1.4, "-2.5deg"], [to, "0deg"],
]));

function Person({ time, person }) {
  const { key, x, y, phase, blinks, moods, look } = person;
  const lines = LINES.filter(({ who }) => who === key);
  return (
    <View style={{ position: "absolute", left: x - PERSON_WIDTH / 2, top: y }}>
      <RoomsGuidePerson
        look={look}
        blink={blinking(time, blinks)}
        mouth={talking(time, lines)}
        mood={feeling(time, moods)}
        motion={[
          { translateY: wave(time, 0.5, 8, phase) },
          { rotate: wave(time, 1.2, 6, phase, "deg") }, { rotate: nodding(time, lines) },
        ]}
        turn={listening(time, person)}
      />
    </View>
  );
}

function Bubble({ time, line, own }) {
  return (
    <Animated.View
      style={[styles.bubble, own ? styles.ownBubble : null, {
        left: line.left, width: line.width, top: line.top,
        opacity: show(time, ...line.at),
        transform: [{ translateY: at(time, [[line.at[0], 7], [line.at[0] + 0.3, 0]]) }, { scale: pop(time, line.at[0]) }],
      }]}
    >
      <Text allowFontScaling={false} numberOfLines={1} style={[styles.bubbleText, own ? styles.ownText : null]}>{line.text}</Text>
      <View style={[styles.tail, own ? styles.ownBubble : null, { left: line.tail - 4 }]} />
    </Animated.View>
  );
}

// Dinleyenlerden yukselen kalp.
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

// Sandalye arkaligi; bos dururken de gorunur.
function Chair({ x, y }) {
  return (
    <View style={[styles.chair, { left: x - 27, top: y + 50 }]}>
      <View style={styles.chairGap} />
    </View>
  );
}

function Arms({ time, person: { x, arms, look, side, reach }, style }) {
  const steps = reach ? path(reach) : [];
  const along = (pick) => at(time, steps.map((step) => [step.when, pick(step)]));
  return (
    <Animated.View style={[{ position: "absolute", left: x - PERSON_WIDTH / 2, top: arms }, style]}>
      <RoomsGuideArms look={look} moving={side} />
      {reach ? (
        <View style={{ position: "absolute", left: side === "left" ? ELBOW.x : PERSON_WIDTH - ELBOW.x, top: ELBOW.y }}>
          <RoomsGuideForearm
            look={look} right={side === "right"}
            rotate={along(({ angle }) => `${angle.toFixed(2)}deg`)}
            stretch={along(({ length }) => (length - 3) / FOREARM)}
            x={along((step) => step.x)}
            y={along((step) => step.y)}
          />
        </View>
      ) : null}
    </Animated.View>
  );
}

// Gun isigi alan pencere; bulut agir agir gecer.
function Window({ time }) {
  return (
    <View style={styles.window}>
      <Svg width={184} height={150} viewBox="0 0 184 150">
        <Circle cx="140" cy="44" r="15" fill="#FBE2AE" />
        <Path d="M0 96C28 78 52 84 78 92C108 101 140 78 184 88V150H0Z" fill="#CBDDC8" />
        <Path d="M0 112C40 98 70 108 104 110C136 112 160 100 184 104V150H0Z" fill="#B4CFB7" />
      </Svg>
      <Animated.View style={[styles.cloud, { transform: [{ translateX: wave(time, 12, 1, 0) }] }]}>
        <Svg width={46} height={20} viewBox="0 0 46 20">
          <Path d="M8 19C1 19 0 10.5 7 9.500C8 3 17 0 22 5.500C28 1.5 36 5 36 10.500C44 10 45 19 38 19Z" fill="#FFFFFF" />
        </Svg>
      </Animated.View>
      <View style={styles.windowBar} />
    </View>
  );
}

const LEAVES = [[13, 24, -28], [27, 26, 26], [10, 37, -20], [29, 41, 30], [14, 51, -30], [26, 57, 22], [16, 66, -12]];
const HangingPlant = ({ left, top }) => (
  <Svg style={{ position: "absolute", left, top }} width={40} height={78} viewBox="0 0 40 78">
    <Path d="M20 0V12" stroke="#C9A183" strokeWidth="1.4" fill="none" />
    <Path d="M20 20C16 34 23 44 18 56C17 62 19 66 17 71" stroke="#86A98D" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    {LEAVES.map(([x, y, turn]) => <Ellipse key={y} cx={x} cy={y} rx="6.4" ry="3.6" fill={y % 2 ? "#9BBBA0" : "#86A98D"} transform={`rotate(${turn} ${x} ${y})`} />)}
    <Path d="M10 11H30L28 20.500C26 24 14 24 12 20.5Z" fill="#E2A18A" />
  </Svg>
);

const Table = () => (
  <View testID="masa" style={StyleSheet.absoluteFill}>
    <Svg width={WIDTH} height={HEIGHT} viewBox="0 0 328 204">
      <Path d="M14 167V174C14 191 81 205 164 205C247 205 314 191 314 174V167Z" fill="#AE7C58" />
      <Ellipse cx="164" cy="167" rx="150" ry="30" fill="#C6946B" />
      <Ellipse cx="164" cy="166" rx="143" ry="26.5" fill="#D5A680" />
      <Path d="M60 158C110 150 210 149 268 157M42 170C100 162 150 163 190 166M206 178C240 178 268 175 292 169" stroke="#C99872" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      <Ellipse cx="131" cy="188" rx="17" ry="4.6" fill="#BD8B65" />
      <Ellipse cx="131" cy="186" rx="16" ry="4.6" fill="#FFFDF8" />
      <Ellipse cx="131" cy="185.6" rx="11.5" ry="2.9" fill="#F1E7DC" />
      <Path d="M121 184.500A5 3.4 0 0 1 131 184.500A5 3.4 0 0 1 121 184.5ZM131.500 184.8A5 3.4 0 0 1 141.500 184.8A5 3.4 0 0 1 131.5 184.8Z" fill="#D7A06B" />
      <Path d="M126 181.500A5 3.4 0 0 1 136 181.500A5 3.4 0 0 1 126 181.5Z" fill="#E2B27F" />
      <Path d="M129.500 181H129.6M132.400 182H132.5M124.6 184.5H124.7M137 185H137.1" stroke="#8A5B44" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      <Ellipse cx="198" cy="188.500" rx="12" ry="3.4" fill="#BD8B65" />
      <Path d="M198 178C193 172 188 170 183 171C185 177 191 180 198 179C194 171 194 165 197 160C202 165 203 172 199 179C204 180 211 177 213 170C207 170 201 173 198 178Z" fill="#86A98D" />
      <Path d="M198 179C197.5 173 197 168 197 164M198 179C194 175.5 190 173.5 186 172.500M198.5 179C202 175 206 173 210 171.500" stroke="#6C9075" strokeWidth="1" strokeLinecap="round" fill="none" />
      <Path d="M189 177H207L205 187C203 190 193 190 191 187Z" fill="#E2A18A" />
      <Ellipse cx="198" cy="177" rx="9" ry="2.5" fill="#CC8871" />
    </Svg>
  </View>
);

// Herkesin onunde kendi icecegi; x, y tabagin ortasidir.
const ELBOW = { x: 13, y: 12 };
const DRINKS = [
  { x: 57, y: 178, tea: true }, { x: 98, y: 173, cup: "#FFFFFF", shade: "#E6DBD0" },
  { x: 230, y: 173, tea: true }, { x: 271, y: 178, cup: "#CFDFD2", shade: "#AFC7B5", sip: FRIENDS[3].reach.slice(1, -1) },
];
const YOUR_TEA = { x: 164, y: 170, tea: true };

const TeaGlass = () => (
  <>
    <Path d="M25.500 22.3L31 19.8" stroke="#AFA79E" strokeWidth="1.5" strokeLinecap="round" fill="none" />
    <Path d="M11.800 4C12.4 10 14.8 11.5 14.6 14C14.4 16.8 12.8 18 13.2 21C13.4 23 22.600 23 22.8 21C23.2 18 21.6 16.8 21.4 14C21.2 11.5 23.6 10 24.2 4Z" fill="#FFFFFF" opacity={0.75} />
    <Path d="M12.400 7.500C13.2 10.8 14.8 11.8 14.6 14C14.4 16.8 13 18 13.5 20.500C13.8 21.8 22.200 21.8 22.5 20.500C23 18 21.6 16.8 21.4 14C21.2 11.8 22.8 10.8 23.6 7.5Z" fill="#B4532F" />
    <Ellipse cx="18" cy="7.5" rx="5.6" ry="1.5" fill="#CF7047" />
    <Path d="M15.200 9.500C15.8 11.500 16.7 12.2 16.5 14.3" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity={0.55} fill="none" />
  </>
);
const CoffeeCup = ({ cup, shade }) => (
  <>
    <Path d="M25 11C31.500 9.8 31.5 18.5 24.4 17.6" stroke={shade} strokeWidth="2" fill="none" />
    <Path d="M9.800 9L11.4 18C13.2 22.8 22.8 22.8 24.6 18L26.2 9Z" fill={cup} />
    <Ellipse cx="18" cy="9" rx="8.2" ry="2.8" fill={shade} />
    <Ellipse cx="18" cy="9.3" rx="6.6" ry="1.9" fill="#8A5B44" />
  </>
);

function Drink({ time, drink, delay, style }) {
  const { x, y, tea, sip } = drink;
  // Yudum alinirken yalnizca bardak kalkar, tabak masada kalir.
  const steps = sip ? path(sip) : [];
  const lift = (axis) => at(time, steps.map((step) => [step.when, step[axis] - steps[0][axis]]));
  return (
    <Animated.View style={[styles.drink, { left: x - 18, top: y - 23 }, style]}>
      <Svg width={36} height={28} viewBox="0 0 36 28">
        <Ellipse cx="18" cy="24" rx="12.5" ry="3.6" fill="#BD8B65" />
        <Ellipse cx="18" cy="22.3" rx="12" ry="3.5" fill="#FFFDF8" />
        <Ellipse cx="18" cy="22" rx="8" ry="2.1" fill="#EADFD3" />
      </Svg>
      <Animated.View style={[styles.cup, sip ? { transform: [{ translateX: lift("x") }, { translateY: lift("y") }] } : null]}>
        <Steam time={time} delay={delay} />
        <Svg width={36} height={28} viewBox="0 0 36 28">{tea ? <TeaGlass /> : <CoffeeCup cup={drink.cup} shade={drink.shade} />}</Svg>
      </Animated.View>
    </Animated.View>
  );
}

// Bardaktan yukselen buhar; her turun basinda ve sonunda gorunmez.
function Steam({ time, delay }) {
  const PERIOD = 4.6;
  const starts = [0, 1, 2, 3, 4, 5].map((turn) => delay + turn * PERIOD);
  return (
    <Animated.View
      style={[styles.steam, {
        opacity: at(time, starts.flatMap((when) => [[when, 0], [when + 1.3, 0.9], [when + 3.6, 0]])),
        transform: [{ translateY: at(time, starts.flatMap((when) => [[when, 5], [when + 3.6, -4], [when + 3.7, 5]])) }],
      }]}
    >
      <Svg width={12} height={14} viewBox="0 0 12 14">
        <Path d="M4 13C1.5 10 6 8 4 5C3.2 3.5 3.6 2.4 4.4 1.500M8.5 13C6.5 10.5 10 8.5 8.5 6" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </Svg>
    </Animated.View>
  );
}

// Sahibini bekleyen sandalye. Son saniyede yeniden belirir ki basa donus sicramasin.
function EmptySeat({ time, planned }) {
  const until = planned ? TAP_RESERVE + 0.1 : JOIN;
  return (
    <Animated.View style={[styles.emptySeat, {
      opacity: at(time, [[0, 1], [until, 1], [until + 0.2, 0], [LEAVE + 0.35, 0], [END, 1]]),
      transform: [{ scale: at(time, [[0, 1], [0.6, 1.06], [1.2, 1], [1.5, 1.06]]) }],
    }]} />
  );
}

function Finger({ time, from, tap, left, top }) {
  return (
    <Animated.View
      style={[styles.finger, { left, top }, {
        opacity: show(time, from, tap + 0.4, 0.18),
        transform: [
          { translateX: at(time, [[from, 26], [tap - 0.25, 0]]) }, { translateY: at(time, [[from, 34], [tap - 0.25, 0]]) },
          { scale: at(time, [[tap - 0.12, 1], [tap, 0.78], [tap + 0.14, 1]]) },
        ],
      }]}
    />
  );
}

function Reserve({ time }) {
  const tap = TAP_RESERVE;
  return (
    <>
      <Animated.View
        style={[styles.button, {
          opacity: show(time, 0.3, tap + 0.35, 0.18),
          transform: [{ scale: at(time, [[0.3, 0.7], [0.5, 1.06], [0.64, 1], [tap - 0.1, 1], [tap, 0.92], [tap + 0.14, 1]]) }],
        }]}
      >
        <Ionicons name="ticket-outline" size={14} color="#FFFFFF" />
        <Text allowFontScaling={false} style={styles.buttonText}>Yer Ayırt</Text>
      </Animated.View>
      <Finger time={time} from={0.6} tap={tap} left={194} top={75} />
      <Animated.View style={[styles.button, styles.reserved, { opacity: show(time, 1.9, JOIN + 0.1), transform: [{ scale: pop(time, 1.9) }] }]}>
        <Ionicons name="checkmark" size={12} color="#52725B" />
        <Text allowFontScaling={false} style={[styles.buttonText, styles.reservedText]}>Yerin Ayrıldı</Text>
      </Animated.View>
    </>
  );
}

// Sohbet baslayinca giden gercek bildirimin yazisi.
function Notice({ time }) {
  const from = REMIND + 0.4;
  const to = TAP_NOTICE + 0.8;
  return (
    <>
      <Animated.View
        style={[styles.notice, {
          opacity: show(time, from, to, 0.2),
          transform: [
            { translateY: at(time, [[from, -46], [from + 0.32, 5], [from + 0.5, 0], [to - 0.3, 0], [to, -40]]) },
            { scale: at(time, [[TAP_NOTICE - 0.1, 1], [TAP_NOTICE, 0.96], [TAP_NOTICE + 0.16, 1]]) },
          ],
        }]}
      >
        <View style={styles.noticeIcon}><Image source={LOGO} style={styles.noticeLogo} tintColor="#FFFFFF" resizeMode="contain" /></View>
        <View style={styles.noticeCopy}>
          <Text allowFontScaling={false} style={styles.noticeTitle}>Grup sohbeti başladı</Text>
          <Text allowFontScaling={false} numberOfLines={1} style={styles.noticeText}>Şimdi katılabilirsin.</Text>
        </View>
        <Text allowFontScaling={false} style={styles.noticeTime}>şimdi</Text>
      </Animated.View>
      <Finger time={time} from={4.6} tap={TAP_NOTICE} left={214} top={30} />
    </>
  );
}

function Scene({ time, planned }) {
  const { width } = useWindowDimensions();
  const scale = Math.min(1, (width - 32) / WIDTH);
  // "Sen" bildirime dokununca gelip oturur, sonda kalkar ki basa donus sicramasin.
  const arrive = {
    opacity: at(time, [[JOIN + 0.1, 0], [JOIN + 0.35, 1], [LEAVE, 1], [LEAVE + 0.35, 0]]),
    transform: [{ translateY: at(time, [[JOIN + 0.1, -24], [JOIN + 0.55, 3], [JOIN + 0.73, -1], [JOIN + 0.85, 0], [LEAVE, 0], [LEAVE + 0.35, -16]]) }],
  };
  const hands = { opacity: at(time, [[JOIN + 0.55, 0], [JOIN + 0.8, 1], [LEAVE - 0.15, 1], [LEAVE + 0.05, 0]]) };
  // Oturunca onune cay gelir.
  const served = {
    opacity: at(time, [[JOIN + 1.3, 0], [JOIN + 1.6, 1], [LEAVE, 1], [LEAVE + 0.35, 0]]),
    transform: [{ translateY: at(time, [[JOIN + 1.3, 12], [JOIN + 1.75, 0]]) }],
  };
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: WIDTH * scale, height: HEIGHT * scale }}
    >
      <View style={[styles.scene, { transform: [{ scale }] }]}>
        <Window time={time} />
        <HangingPlant left={12} top={-6} />
        <HangingPlant left={280} top={-15} />
        {PEOPLE.map(({ x, y }) => <Chair key={x} x={x} y={y} />)}
        <EmptySeat time={time} planned={planned} />
        {FRIENDS.map((person) => <Person key={person.key} time={time} person={person} />)}
        <Animated.View style={[StyleSheet.absoluteFill, arrive]}>
          <Person time={time} person={YOU} />
        </Animated.View>
        <Table />
        {FRIENDS.map((person) => <Arms key={person.key} time={time} person={person} />)}
        <Arms time={time} person={YOU} style={hands} />
        {DRINKS.map((drink, index) => <Drink key={drink.x} time={time} drink={drink} delay={0.2 + index * 0.17} />)}
        <Drink time={time} drink={YOUR_TEA} delay={0.5} style={served} />
        {planned ? <Reserve time={time} /> : null}
        <Heart time={time} when={10} left={191} />
        <Heart time={time} when={13.7} left={64} />
        <Heart time={time} when={17.4} left={125} />
        <Heart time={time} when={17.8} left={254} />
        <Heart time={time} when={21.4} left={64} />
        <Heart time={time} when={23.6} left={191} />
        <Heart time={time} when={25.5} left={125} />
        {LINES.map((line) => <Bubble key={line.text} time={time} line={line} own={line.speaker === YOU} />)}
        <Notice time={time} />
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
      time.setValue(26.35);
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
  scene: { width: WIDTH, height: HEIGHT, borderRadius: 26, overflow: "hidden", backgroundColor: "#F7EFE3", transformOrigin: "top left" },
  window: {
    position: "absolute", left: 72, top: 12, width: 184, height: 150, overflow: "hidden",
    borderTopLeftRadius: 70, borderTopRightRadius: 70, borderWidth: 5, borderColor: "#FFFFFF", backgroundColor: "#E1EEF1",
  },
  windowBar: { position: "absolute", left: 85, top: 0, width: 4, height: 150, backgroundColor: "#FFFFFF" },
  cloud: { position: "absolute", left: 22, top: 26 },
  chair: { position: "absolute", width: 54, height: 54, borderTopLeftRadius: 16, borderTopRightRadius: 16, backgroundColor: "#E2C0A0", alignItems: "center" },
  chairGap: { marginTop: 9, width: 36, height: 40, borderRadius: 9, backgroundColor: "#F2DEC9" },
  drink: { position: "absolute", width: 36, height: 28 },
  cup: { position: "absolute", left: 0, top: 0, width: 36, height: 28 },
  steam: { position: "absolute", left: 12, top: -11, width: 12, height: 14 },

  emptySeat: {
    position: "absolute", left: YOU.x - 32, top: YOU.y + 45, width: 64, height: 70, borderRadius: 20,
    borderWidth: 1.5, borderStyle: "dashed", borderColor: PRIMARY,
  },
  button: {
    position: "absolute", left: 118, top: 56, width: 92, height: 33, borderRadius: 11, backgroundColor: PRIMARY,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, ...shadow,
  },
  buttonText: { fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#FFFFFF" },
  reserved: { left: 117, width: 93, top: 68, height: 25, gap: 3, borderRadius: 9, backgroundColor: "#EFF6F0" },
  reservedText: { fontSize: 11, color: "#52725B" },
  finger: {
    position: "absolute", width: 24, height: 24, borderRadius: 12,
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
  heart: { position: "absolute", top: 92 },

  progress: { flexDirection: "row", gap: 5 },
  track: { width: TRACK, height: 3, borderRadius: 1.5, overflow: "hidden", backgroundColor: "#EFE3DB" },
  fill: { width: TRACK, height: 3, borderRadius: 1.5, backgroundColor: PRIMARY },
  words: { alignSelf: "stretch" },
  over: { position: "absolute", top: 0, left: 0, right: 0 },
  stepTitle: { fontSize: 15, lineHeight: 21, fontWeight: "600", color: PRIMARY, textAlign: "center" },
  stepText: { ...EMPTY_DESCRIPTION, marginTop: 2 },
});
