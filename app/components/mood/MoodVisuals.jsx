import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useId, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";

export const SPHERE_SIZE = 204;

// Kenari belli olmayan leke: opaklik merkezden disa yumusak bir egriyle azalir.
const FADE = [[0, 1], [18, 0.9], [36, 0.66], [54, 0.36], [72, 0.13], [88, 0.03], [100, 0]];
// Lekelerin kure icindeki yeri ve yaricapi (kure capina oranla).
const PAST_SPOTS = [[0.3, 0.24, 0.62], [0.8, 0.44, 0.56], [0.24, 0.82, 0.56]];

const useSvgId = () => `mood${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

function FadeStops({ color, strength = 1 }) {
  return FADE.map(([offset, opacity]) => (
    <Stop key={offset} offset={`${offset}%`} stopColor={color} stopOpacity={opacity * strength} />
  ));
}

function BaseStops({ mood }) {
  return [[0, mood.light], [55, mood.color], [100, mood.deep]].map(([offset, color]) => (
    <Stop key={offset} offset={`${offset}%`} stopColor={color} stopOpacity={1} />
  ));
}

// Yatay renk karti: son 7 gun, kayit listesi ve secim penceresinde kullanilir.
export function MoodSwatch({ mood, style }) {
  return <LinearGradient colors={[mood.light, mood.color, mood.deep]} locations={[0, 0.58, 1]} style={[styles.swatch, style]} />;
}

function BaseLayer({ mood }) {
  const id = useSvgId();
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100">
      <Defs><RadialGradient id={id} cx="62%" cy="6%" r="100%">{BaseStops({ mood })}</RadialGradient></Defs>
      <Circle cx={50} cy={50} r={50} fill={`url(#${id})`} />
    </Svg>
  );
}

function FrontLayer({ mood }) {
  const id = useSvgId();
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={`${id}d`} cx="50%" cy="50%" r="50%">{FadeStops({ color: mood.deep, strength: 0.9 })}</RadialGradient>
        <RadialGradient id={`${id}l`} cx="50%" cy="50%" r="50%">{FadeStops({ color: mood.light, strength: 0.75 })}</RadialGradient>
      </Defs>
      <Circle cx={66} cy={86} r={58} fill={`url(#${id}d)`} />
      <Circle cx={50} cy={45} r={42} fill={`url(#${id}l)`} />
    </Svg>
  );
}

function PastBlob({ color, spot, index, size, still }) {
  const id = useSvgId();
  const [drift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) { drift.setValue(0); return undefined; }
    const step = (toValue) => Animated.timing(drift, { toValue, duration: 5200 + index * 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [drift, index, still]);

  const [x, y, r] = spot;
  const reach = size * 0.09;
  const direction = index % 2 ? -1 : 1;
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: (x - r) * size,
        top: (y - r) * size,
        width: r * 2 * size,
        height: r * 2 * size,
        transform: [
          { translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, reach * direction] }) },
          { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, reach] }) },
          { scale: drift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
        ],
      }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs><RadialGradient id={id} cx="50%" cy="50%" r="50%">{FadeStops({ color, strength: 0.72 })}</RadialGradient></Defs>
        <Circle cx={50} cy={50} r={50} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

function useStillness() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (alive) setStill(Boolean(value)); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return still;
}

// Mat kure. layers: [{ mood, opacity }]; kaydirirken komsu duygularin katmanlari birbirine karisir.
export default function MoodSphere({ layers, past = [], size = SPHERE_SIZE }) {
  const id = useSvgId();
  const still = useStillness();
  const fill = (Layer) => layers.map(({ mood, opacity }) => (
    <Animated.View key={mood.key} style={[StyleSheet.absoluteFill, { opacity }]}><Layer mood={mood} /></Animated.View>
  ));
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <View style={[styles.shadow, { width: size, height: size * 0.42, top: size * 0.76 }]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 42" preserveAspectRatio="none">
          <Defs><RadialGradient id={`${id}s`} cx="50%" cy="50%" r="50%">{FadeStops({ color: "#4A362D", strength: 0.3 })}</RadialGradient></Defs>
          <Ellipse cx={50} cy={21} rx={50} ry={21} fill={`url(#${id}s)`} />
        </Svg>
      </View>
      <View style={[styles.ball, { width: size, height: size, borderRadius: size / 2 }]}>
        {fill(BaseLayer)}
        {past.map((mood, index) => (
          <PastBlob key={index} color={mood.color} spot={PAST_SPOTS[index]} index={index} size={size} still={still} />
        ))}
        {fill(FrontLayer)}
        <Svg width="100%" height="100%" viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id={`${id}r`} cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="78%" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.3} />
            </RadialGradient>
          </Defs>
          <Circle cx={50} cy={50} r={50} fill={`url(#${id}r)`} />
        </Svg>
      </View>
    </View>
  );
}

// Bir ayin kucuk, hareketsiz kuresi. moods: coktan aza siralanmis duygular.
export function MonthSphere({ moods, size }) {
  const id = useSvgId();
  const [main, ...rest] = moods;
  const others = rest.slice(0, 3);
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={`${id}b`} cx="62%" cy="6%" r="100%">{BaseStops({ mood: main })}</RadialGradient>
        {others.map((mood, index) => (
          <RadialGradient key={mood.key} id={`${id}${index}`} cx={PAST_SPOTS[index][0] * 100} cy={PAST_SPOTS[index][1] * 100} r={PAST_SPOTS[index][2] * 100} gradientUnits="userSpaceOnUse">{FadeStops({ color: mood.color, strength: 0.75 })}</RadialGradient>
        ))}
        <RadialGradient id={`${id}l`} cx={50} cy={45} r={42} gradientUnits="userSpaceOnUse">{FadeStops({ color: main.light, strength: 0.7 })}</RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={50} fill={`url(#${id}b)`} />
      {others.map((mood, index) => <Circle key={mood.key} cx={50} cy={50} r={50} fill={`url(#${id}${index})`} />)}
      <Circle cx={50} cy={50} r={50} fill={`url(#${id}l)`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  swatch: { borderRadius: 12, overflow: "hidden" },
  shadow: { position: "absolute", left: 0 },
  ball: { overflow: "hidden", backgroundColor: "#F7F1EB" },
});
