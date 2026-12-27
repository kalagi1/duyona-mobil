import { Children, cloneElement, createElement, isValidElement, useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, RefreshControl, StyleSheet, View } from "react-native";
import { Image } from "expo-image";

const HANG = require("../../assets/images/snake-hang.webp"); // duz sarkan yilan (kivrilmanin ilk karesi)
const COIL = require("../../assets/images/snake-coil.webp"); // duzden sonsuzluga gecis, bir kez oynar
const LOOP = require("../../assets/images/snake-loader.webp"); // sonsuzlukta donen yilan

const WIDTH = 48;
const HEIGHT = 112; // HANG ve COIL tuvali; sonsuzluk en altta durur
const LOOP_HEIGHT = (WIDTH * 106) / 208;
const COIL_MS = 34 * 33;

const GAP = 60; // yenilenirken acik kalan bosluk; iOS'ta UIRefreshControl yuksekligi
const PULLED = 1.6; // Android'de cekerken bosluk biraz daha acilir, birakinca GAP'e oturur
const NATIVE_CIRCLE_AWAY = -1000; // Android'in kendi dairesi ekranin disinda kalir, hareketi calismaya devam eder
const RELEASE_MS = 450; // birakinca Android'in onRefresh'i cagirmasi ~200 ms surer
const STUCK_MS = 1500; // birakma haberi hic gelmezse
const MIN_MS = 600; // yenileme aninda biterse yilan goz kirpar gibi gorunmesin

// Asagi cekip yenileme: liste asagi iner, acilan boslukta yilan once duz sarkar, sonra kivrilip sonsuzlukta doner.
// Cekme hareketi telefonun kendi RefreshControl'unda kalir. ScrollView/FlatList'e refreshControl olarak verilir.
export default function SnakeRefreshControl({ children, style, tintColor, ...props }) {
  const refreshing = Boolean(props.refreshing);
  const pull = usePull(props.enabled !== false && !refreshing);
  const [open] = useState(() => new Animated.Value(0)); // Android boslugu: 0 kapali, 1 GAP kadar acik

  if (Platform.OS === "ios") {
    // iOS boslugu kendi acar; yilan ScrollView'un icinde, listenin hemen ustunde durur.
    // Dis kutu 0 yukseklikte kalmali: ScrollView icerik olcusunu dogrudan cocuklarinin cercevesinden
    // hesaplar, eksi konumdaki dolu bir kutu butun listeyi yukari kaydirir.
    return (
      <>
        <RefreshControl {...props} tintColor="transparent" />
        <View pointerEvents="none" accessibilityElementsHidden={!refreshing} style={styles.iosAnchor}>
          <RefreshSnake phase={refreshing ? "refresh" : "idle"} />
        </View>
      </>
    );
  }

  // Android'de RefreshControl listeyi sarar; stil dis kutuya, liste iceriye gider. Boslugu biz acariz.
  return (
    <View style={style} {...pull.touchHandlers}>
      <RefreshControl {...props} progressViewOffset={NATIVE_CIRCLE_AWAY} style={styles.fill}>
        {pull.watch(children, open)}
      </RefreshControl>
      <View
        pointerEvents="none"
        importantForAccessibility={refreshing ? "auto" : "no-hide-descendants"}
        style={styles.androidGap}
      >
        <Animated.View style={[styles.androidAnchor, { transform: [{ translateY: gapOf(open) }] }]}>
          <RefreshSnake phase={refreshing ? "refresh" : pull.pulling ? "pull" : "idle"} open={open} />
        </Animated.View>
      </View>
    </View>
  );
}

const gapOf = (open) => open.interpolate({ inputRange: [0, 1], outputRange: [0, GAP] });

const movingTypes = new Map();
const movingType = (type) => {
  if (!movingTypes.has(type)) movingTypes.set(type, Animated.createAnimatedComponent(type));
  return movingTypes.get(type);
};
// Yalnizca ScrollView'un icindeki icerik kutusu iner. ScrollView'un kendisi yerinde kalmali: parmagin
// altinda kayarsa Android hareketi ters yone sayar ve cekme bozulur.
const moveContent = (content, open) => isValidElement(content)
  ? createElement(movingType(content.type), {
    ...content.props,
    key: content.key,
    style: [content.props.style, { transform: [{ translateY: gapOf(open) }] }],
  })
  : content;

// Android parmagin ne kadar indigini bildirmez; yalnizca cekmenin basladigi ve birakildigi an yakalanir.
// Dokunmaya karismaz, sadece dinler.
function usePull(enabled) {
  const [pulling, setPulling] = useState(false);
  const touch = useRef({ x: 0, y: 0, dx: 0, dy: 0, offset: 0, timer: null });

  useEffect(() => {
    const current = touch.current;
    return () => clearTimeout(current.timer);
  }, []);

  const endIn = (ms) => {
    clearTimeout(touch.current.timer);
    touch.current.timer = setTimeout(() => setPulling(false), ms);
  };
  const begin = () => {
    const { dx, dy, offset } = touch.current;
    if (!enabled || offset > 1 || dy <= Math.abs(dx)) return;
    setPulling(true);
    endIn(STUCK_MS);
  };
  const offsetOf = (event) => event?.nativeEvent?.contentOffset?.y ?? 0;

  return {
    pulling,
    touchHandlers: {
      onTouchStart: ({ nativeEvent }) => {
        Object.assign(touch.current, { x: nativeEvent.pageX, y: nativeEvent.pageY, dx: 0, dy: 0 });
      },
      onTouchMove: ({ nativeEvent }) => {
        touch.current.dx = nativeEvent.pageX - touch.current.x;
        touch.current.dy = nativeEvent.pageY - touch.current.y;
      },
      // Icerigi ekrana sigan listelerde kaydirma olayi gelmez, yalnizca dokunma kesilir.
      onTouchCancel: begin,
    },
    watch: (children, open) => {
      const list = Children.only(children);
      const own = list.props;
      return cloneElement(list, {
        onScroll: (event) => {
          touch.current.offset = offsetOf(event);
          if (pulling && touch.current.offset > 1) endIn(0);
          own.onScroll?.(event);
        },
        onScrollBeginDrag: (event) => {
          touch.current.offset = offsetOf(event);
          begin();
          own.onScrollBeginDrag?.(event);
        },
        onScrollEndDrag: (event) => {
          if (pulling) endIn(RELEASE_MS);
          own.onScrollEndDrag?.(event);
        },
      }, moveContent(own.children, open));
    },
  };
}

// Listenin hemen ustunde asili durur, bosluk acildikca gorunur.
// open yalnizca Android'de verilir: boslugu bu bilesen acip kapatir.
function RefreshSnake({ phase, open }) {
  const [stage, setStage] = useState("hang"); // hang -> coil -> loop
  const [shown, setShown] = useState(null); // ekrana gelen son hareketli resim
  const coiledAt = useRef(0);
  const pulled = useRef(false);

  useEffect(() => {
    let timer = null;
    let animation = null;
    const move = (toValue, duration, done) => {
      if (!open) {
        done?.();
        return;
      }
      animation = Animated.timing(open, { toValue, duration, easing: Easing.out(Easing.cubic), useNativeDriver: true });
      animation.start(({ finished }) => { if (finished) done?.(); });
    };
    const rest = () => {
      coiledAt.current = 0;
      setStage("hang");
      setShown(null);
    };
    const coil = () => {
      if (coiledAt.current) return;
      coiledAt.current = Date.now();
      setShown(null);
      setStage("coil");
    };

    if (phase === "pull") {
      rest();
      pulled.current = true;
      move(PULLED, 420);
    } else if (phase === "refresh") {
      // Cekilmisse yilan zaten sarkiyor, hemen kivrilir; degilse once bosluk acilir.
      if (pulled.current || !open) coil();
      pulled.current = false;
      move(1, 260, coil);
    } else {
      pulled.current = false;
      if (!coiledAt.current) {
        move(0, 240);
      } else if (open) {
        timer = setTimeout(() => move(0, 260, rest), Math.max(0, coiledAt.current + MIN_MS - Date.now()));
      } else {
        timer = setTimeout(rest, 350); // iOS boslugu kapatana kadar donmeye devam eder
      }
    }
    return () => {
      clearTimeout(timer);
      animation?.stop();
    };
  }, [phase, open]);

  useEffect(() => {
    if (stage !== "coil") return undefined;
    // Sure resim ekrana gelince baslar; hic gelmezse biraz bekleyip donen yilana gecer.
    const timer = setTimeout(() => setStage("loop"), shown === "coil" ? COIL_MS : COIL_MS + 400);
    return () => clearTimeout(timer);
  }, [stage, shown]);

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Yenileniyor" style={styles.snake}>
      {stage === "hang" || shown === null ? <Image source={HANG} style={styles.frame} /> : null}
      {stage !== "hang" && shown !== "loop" ? (
        <Image source={COIL} onDisplay={() => setShown("coil")} style={styles.frame} />
      ) : null}
      {stage === "loop" ? <Image source={LOOP} onDisplay={() => setShown("loop")} style={styles.loop} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1, flexShrink: 1 },
  iosAnchor: { position: "absolute", top: 0, left: 0, right: 0, height: 0 },
  androidGap: { position: "absolute", top: 0, left: 0, right: 0, height: GAP * PULLED, overflow: "hidden", zIndex: 10 },
  androidAnchor: { position: "absolute", top: 0, left: 0, right: 0, height: 0 },
  snake: {
    position: "absolute",
    top: (LOOP_HEIGHT - GAP) / 2 - HEIGHT,
    left: "50%",
    marginLeft: -WIDTH / 2,
    width: WIDTH,
    height: HEIGHT,
  },
  frame: { position: "absolute", left: 0, bottom: 0, width: WIDTH, height: HEIGHT },
  loop: { position: "absolute", left: 0, bottom: 0, width: WIDTH, height: LOOP_HEIGHT },
});
