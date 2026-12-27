import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";

const STILL = require("../../assets/images/duyona-splash-lockup.png");
const MOTION = require("../../assets/images/duyona-splash-motion.webp");
const CLOUDS_LEFT = require("../../assets/images/opening-clouds-left.webp");
const CLOUDS_RIGHT = require("../../assets/images/opening-clouds-right.webp");
const GLOW = require("../../assets/images/opening-glow.webp");

// Bulut resmi 405x844 cizildi: 150'si ekranin ortasini gecer, 255'i kendi yarisini kaplar.
const CLOUD = { width: 405, height: 844, overlap: 150 };
const SKY = "#FDF6F2";
const LAP_MS = 1550; // yilanin bir turu (duyona-splash-motion.webp)
const CLOSE_MS = 760;
const OPEN_MS = 850;
const GIVE_UP_MS = 2500; // resimler gelmezse uygulamayi bekletme
const LOAD_APP_MS = 700; // resimler gecikirse uygulama yine de yuklenmeye baslasin
const gatherEase = Easing.bezier(0.25, 0.7, 0.3, 1); // bulutlar hemen gorunsun
const curtainEase = Easing.bezier(0.65, 0, 0.25, 1);

// Telefonun sabit beyaz acilis resminin tam ustune oturur (ayni logo, 160 genislik, ortada).
// Beyazin ustune sitedeki bulut perdesi toplanir, yilan bir tur atar, uygulama hazirsa bulutlar acilir.
// onShown: logo cizildi, sabit acilis kapanabilir. onStarted: animasyon telefonda basladi, uygulama
// yuklenebilir (hareketler JS'i beklemez). ready: uygulama hazir.
export default function OpeningAnimation({ ready, onShown, onStarted }) {
  const { width, height } = useWindowDimensions();
  const [reducedMotion, setReducedMotion] = useState(false);
  const [curtain] = useState(() => new Animated.Value(1)); // 1: acik, 0: kapali
  const [base] = useState(() => new Animated.Value(1)); // alttaki beyaz zemin
  const [logo] = useState(() => new Animated.Value(0));
  const [played, setPlayed] = useState(false);
  const [done, setDone] = useState(false);
  const loaded = useRef(new Set());
  const lapTimer = useRef(null);

  useEffect(() => {
    // Reanimated'in kancasi yerine: o paket acilisi yavaslatir.
    AccessibilityInfo.isReduceMotionEnabled().then((on) => { if (on) setReducedMotion(true); }).catch(() => {});
    return () => clearTimeout(lapTimer.current);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => onStarted?.(), LOAD_APP_MS);
    return () => clearTimeout(timer);
  }, [onStarted]);

  const handleLoaded = useCallback((name) => {
    if (name === "logo") onShown?.();
    loaded.current.add(name);
    if (loaded.current.size < (reducedMotion ? 1 : 3) || lapTimer.current) return;
    if (reducedMotion) {
      setPlayed(true);
      onStarted?.();
      return;
    }
    Animated.timing(curtain, { toValue: 0, duration: CLOSE_MS, easing: gatherEase, useNativeDriver: true })
      .start(({ finished }) => { if (finished) base.setValue(0); });
    lapTimer.current = setTimeout(() => setPlayed(true), LAP_MS);
    // Baslatma komutu telefona ulassin, sonra agir yukleme gelsin.
    setTimeout(() => onStarted?.(), 48);
  }, [base, curtain, onShown, onStarted, reducedMotion]);

  useEffect(() => {
    if (!ready || played) return undefined;
    const timer = setTimeout(() => setPlayed(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [played, ready]);

  const leaving = ready && played;
  useEffect(() => {
    if (!leaving) return undefined;
    const animation = Animated.parallel([
      Animated.timing(base, { toValue: 0, duration: 250, useNativeDriver: true }),
      Animated.timing(logo, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(curtain, { toValue: 1, duration: reducedMotion ? 0 : OPEN_MS, easing: curtainEase, useNativeDriver: true }),
    ]);
    animation.start(() => setDone(true));
    return () => animation.stop();
  }, [base, curtain, leaving, logo, reducedMotion]);

  if (done) return null;

  const scale = Math.max(height / CLOUD.height, width / 2 / (CLOUD.width - CLOUD.overlap));
  const overlap = CLOUD.overlap * scale;
  const travel = width / 2 + overlap;
  const cloudSize = {
    width: CLOUD.width * scale,
    height: CLOUD.height * scale,
    top: (height - CLOUD.height * scale) / 2,
  };
  const slide = (direction) => ({
    transform: [{ translateX: curtain.interpolate({ inputRange: [0, 1], outputRange: [0, direction * travel] }) }],
  });

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents={leaving ? "none" : "auto"}
      style={styles.cover}
    >
      <Animated.View style={[styles.base, { opacity: base }]} />
      {reducedMotion ? null : (
        <>
          <Animated.View style={[styles.sky, { left: 0, width: width / 2 + 40 }, slide(-1)]}>
            <LinearGradient colors={[SKY, SKY, `${SKY}00`]} locations={[0, 0.88, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fill} />
          </Animated.View>
          <Animated.View style={[styles.sky, { right: 0, width: width / 2 + 40 }, slide(1)]}>
            <LinearGradient colors={[SKY, SKY, `${SKY}00`]} locations={[0, 0.88, 1]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 0 }} style={styles.fill} />
          </Animated.View>
          <Animated.View style={[styles.clouds, cloudSize, { right: width / 2 - overlap }, slide(-1)]}>
            <Image source={CLOUDS_LEFT} contentFit="fill" style={styles.fill} onLoad={() => handleLoaded("left")} onError={() => handleLoaded("left")} />
          </Animated.View>
          <Animated.View style={[styles.clouds, cloudSize, { left: width / 2 - overlap }, slide(1)]}>
            <Image source={CLOUDS_RIGHT} contentFit="fill" style={styles.fill} onLoad={() => handleLoaded("right")} onError={() => handleLoaded("right")} />
          </Animated.View>
        </>
      )}
      <Animated.View
        style={[styles.logoBox, {
          opacity: logo.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [1, reducedMotion ? 1 : 1.12] }) }],
        }]}
      >
        <Image source={GLOW} contentFit="fill" style={styles.glow} />
        <Image
          source={reducedMotion ? STILL : MOTION}
          placeholder={STILL}
          placeholderContentFit="contain"
          contentFit="contain"
          style={styles.logo}
          onLoad={() => handleLoaded("logo")}
          onError={() => handleLoaded("logo")}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    zIndex: 5000,
    elevation: 5000,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  base: { ...StyleSheet.absoluteFill, backgroundColor: "#FFFFFF" },
  sky: { position: "absolute", top: 0, bottom: 0 },
  clouds: { position: "absolute" },
  fill: { width: "100%", height: "100%" },
  logoBox: { width: 330, height: 300, alignItems: "center", justifyContent: "center" },
  glow: { ...StyleSheet.absoluteFill },
  logo: { width: 160, height: 128 },
});
