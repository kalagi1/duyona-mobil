import TurkishUppercaseText from "../TurkishUppercaseText";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialIcons } from '@expo/vector-icons';
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions, Animated, StatusBar, Easing, Vibration } from "react-native";
import Modal from "../AppModal";
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAudioRecorder, requestRecordingPermissionsAsync, getRecordingPermissionsAsync, setAudioModeAsync, createAudioPlayer, RecordingPresets, type AudioPlayer } from 'expo-audio';
import { onPlaybackStatus } from '../../src/lib/audioCompat';
import { LinearGradient } from 'expo-linear-gradient';
import { Accelerometer } from 'expo-sensors';

// ─── Renkler ───
const BG_TOP = '#0c1225';
const LEAF_CLR = '#22c55e';
const LEAF_DARK = '#15803d';
const ACCENT = '#a78bfa';
const TAP_ICON_CLR = '#f5e6d3'; // krem/beyaz ikon rengi
const TAP_ICON_BG = 'rgba(245,230,211,0.15)';
const TAP_ICON_BORDER = 'rgba(245,230,211,0.5)';
const BLOW_CLR = '#93c5fd';
const DANGER_CLR = '#ef4444';
const HOLD_CLR = '#facc15';

// Gökyüzü gradient renkleri — gün doğuşu
const SKY_COLORS = ['#1565a0', '#2e88bf', '#5eaad0', '#a0c8d8', '#e8c078', '#f0a050', '#e87840'] as const;

const { width: W, height: H } = Dimensions.get('window');
const STORAGE_KEY = '@duyona_breathleaf';
const HOWTO_SEEN_KEY = '@duyona_breathleaf_howto_seen';

// Ses dosyaları
const SFX_PHASE = require('../../../assets/audio/games/phase.wav');
const SFX_FAIL = require('../../../assets/audio/games/fail.wav');
const SFX_CYCLE = require('../../../assets/audio/games/cycle.wav');

// Yaprak bölgeleri
const GROUND_Y = H * 0.88; // alt navigasyon çubuğu hizası — yaprak burada düşer
const VISUAL_GROUND_Y = H * 1.035; // görsel zemin + dağlar (eski konum)
const CEIL_Y = H * 0.06;
const SAFE_MIN = H * 0.15;
const SAFE_MAX = H * 0.78;
const START_Y = H * 0.45;
const MENU_LEAF_FALL_DISTANCE = H * 0.55;

// Fizik
const GRAVITY = 0.28;
const TAP_UP_FORCE = -7.5;
const BLOW_FORCE = -2.2;
const MAX_VEL = 8;
const SWAY_SPEED = 0.018;

// ─── Faz Sabitleri ───
const INHALE_DUR = 4;     // saniye
const HOLD_DUR = 5;       // saniye
const EXHALE_DUR = 8;     // saniye
const TRANSITION_DUR = 0.6; // saniye
const TAP_SPAWN_INTERVAL = 300; // ms
const HOLD_ZONE_HALF = W * 0.22; // hedef bölge yarı genişlik
const TILT_SENSITIVITY = 3.5;
const DRIFT_SPEED = 0.4;
const SILENCE_FAIL_TIME = 2; // saniye

type GameMode = 'menu' | 'playing' | 'gameover';
type BreathPhase = 'idle' | 'inhale' | 'hold' | 'exhale' | 'transition';
type TapIcon = { id: number; x: number; y: number };

type Stats = { bestCycles: number; totalSessions: number; totalBreathTime: number };
const DEFAULT_STATS: Stats = { bestCycles: 0, totalSessions: 0, totalBreathTime: 0 };

async function loadStats(): Promise<Stats> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch (e) { console.error('BreathLeaf stats yukleme hatasi', e); }
  return { ...DEFAULT_STATS };
}
async function saveStats(st: Stats) {
  try { await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(st)); }
  catch (e) { console.error('BreathLeaf stats kayit hatasi', e); }
}

// ─── Yıldız (arka plan — tüm ekran) ───
const STAR_DATA = Array.from({ length: 40 }, (_, i) => ({
  x: ((i * 97 + 41) % W),
  y: ((i * 53 + 17) % (H * 0.95)),
  sz: 1 + ((i * 3) % 3),
  twinkleDelay: (i * 180) % 3500,
  twinkleDur: 2000 + ((i * 311) % 3000),
}));

function StarField() {
  const anims = useRef(STAR_DATA.map(() => new Animated.Value(0.2))).current;

  useEffect(() => {
    STAR_DATA.forEach((s, i) => {
      const twinkle = () => {
        Animated.sequence([
          Animated.timing(anims[i], {
            toValue: 0.8 + (i % 3) * 0.1,
            duration: s.twinkleDur * 0.5,
            delay: s.twinkleDelay,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.sin),
          }),
          Animated.timing(anims[i], {
            toValue: 0.15,
            duration: s.twinkleDur * 0.5,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.sin),
          }),
        ]).start(() => twinkle());
      };
      twinkle();
    });
  }, []);

  return (
    <>
      {STAR_DATA.map((s, i) => (
        <Animated.View key={`st${i}`} style={{
          position: 'absolute', left: s.x, top: s.y,
          width: s.sz, height: s.sz, borderRadius: s.sz,
          backgroundColor: '#fff',
          opacity: anims[i],
        }} />
      ))}
    </>
  );
}

// ─── Kayan Yıldız ───
const SHOOTING_STAR_COUNT = 3;
const SHOOTING_DATA = Array.from({ length: SHOOTING_STAR_COUNT }, (_, i) => ({
  startX: W * 0.3 + ((i * 137) % (W * 0.5)),
  startY: H * 0.05 + ((i * 89) % (H * 0.35)),
  length: 60 + ((i * 31) % 40),
  angle: 25 + ((i * 13) % 20),
  interval: 6000 + i * 4000,
  delay: i * 3500,
  dur: 700 + ((i * 47) % 400),
}));

function ShootingStars() {
  const anims = useRef(SHOOTING_DATA.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    SHOOTING_DATA.forEach((s, i) => {
      const shoot = () => {
        anims[i].setValue(0);
        Animated.timing(anims[i], {
          toValue: 1,
          duration: s.dur,
          delay: s.delay,
          useNativeDriver: true,
          easing: Easing.in(Easing.quad),
        }).start(({ finished }) => {
          if (finished) setTimeout(() => shoot(), s.interval + Math.random() * 4000);
        });
      };
      shoot();
    });
  }, []);

  const rad = (deg: number) => (deg * Math.PI) / 180;

  return (
    <>
      {SHOOTING_DATA.map((s, i) => {
        const dx = Math.cos(rad(s.angle)) * s.length;
        const dy = Math.sin(rad(s.angle)) * s.length;
        return (
          <Animated.View key={`sh${i}`} style={{
            position: 'absolute',
            left: s.startX,
            top: s.startY,
            width: s.length,
            height: 2,
            borderRadius: 1,
            backgroundColor: '#fff',
            opacity: anims[i].interpolate({
              inputRange: [0, 0.15, 0.5, 1],
              outputRange: [0, 0.9, 0.6, 0],
            }),
            transform: [
              { rotate: `${s.angle}deg` },
              { translateX: anims[i].interpolate({
                inputRange: [0, 1],
                outputRange: [0, dx * 1.5],
              }) },
              { translateY: anims[i].interpolate({
                inputRange: [0, 1],
                outputRange: [0, dy * 0.5],
              }) },
              { scaleX: anims[i].interpolate({
                inputRange: [0, 0.3, 1],
                outputRange: [0.2, 1, 0.3],
              }) },
            ],
          }} />
        );
      })}
    </>
  );
}

// ─── Arka Plan Parçacığı ───
function AmbientParticle({ delay }: { delay: number }) {
  const anim = useRef(new Animated.Value(0)).current;
  const x = useRef(Math.random() * W).current;
  const y = useRef(H * 0.15 + Math.random() * H * 0.55).current;
  const dx = useRef((Math.random() - 0.5) * 60).current;
  const dy = useRef((Math.random() - 0.5) * 40).current;
  const sz = useRef(1.5 + Math.random() * 3).current;
  const dur = useRef(3500 + Math.random() * 3500).current;

  useEffect(() => {
    const loop = () => {
      anim.setValue(0);
      Animated.timing(anim, {
        toValue: 1, duration: dur, delay,
        useNativeDriver: true, easing: Easing.inOut(Easing.sin),
      }).start(({ finished }) => { if (finished) loop(); });
    };
    loop();
  }, []);

  return (
    <Animated.View style={{
      position: 'absolute', left: x, top: y, width: sz, height: sz, borderRadius: sz,
      backgroundColor: 'rgba(255,255,255,0.25)',
      opacity: anim.interpolate({ inputRange: [0, 0.3, 0.7, 1], outputRange: [0, 0.6, 0.4, 0] }),
      transform: [
        { translateX: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, dx * 0.6, dx] }) },
        { translateY: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, dy * 0.7, dy] }) },
        { scale: anim.interpolate({ inputRange: [0, 0.4, 0.8, 1], outputRange: [0.4, 1.2, 1, 0.3] }) },
      ],
    }} />
  );
}

// ─── Rüzgar Parçacığı (üfleme efekti) ───
const WindParticle = React.memo(({ startDelay }: { startDelay: number }) => {
  const anim = useRef(new Animated.Value(0)).current;
  const originX = useRef(W * 0.35 + Math.random() * W * 0.35).current;
  const originY = useRef(H * 0.2 + Math.random() * H * 0.5).current;
  const sz = useRef(3 + Math.random() * 6).current;
  const drift = useRef(-15 - Math.random() * 40).current;
  const curve = useRef((Math.random() - 0.5) * 30).current;

  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1, duration: 600 + Math.random() * 500, delay: startDelay,
      useNativeDriver: true, easing: Easing.out(Easing.cubic),
    }).start();
  }, []);

  return (
    <Animated.View style={{
      position: 'absolute', width: sz, height: sz * 0.5, borderRadius: sz,
      backgroundColor: BLOW_CLR,
      opacity: anim.interpolate({ inputRange: [0, 0.1, 0.5, 1], outputRange: [0, 0.7, 0.4, 0] }),
      transform: [
        { translateX: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [originX, originX - 60 + curve, originX - 120 - Math.random() * 60] }) },
        { translateY: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [originY, originY + drift * 0.6 + curve * 0.3, originY + drift] }) },
        { rotate: anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${-20 - Math.random() * 30}deg`] }) },
        { scaleX: anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.5, 1.5, 0.8] }) },
      ],
    }} />
  );
});
WindParticle.displayName = 'WindParticle';

// ─── Yaprak İz Parçacığı ───
const TrailParticle = React.memo(({ x, y, delay: d, onDone }: { x: number; y: number; delay: number; onDone: () => void }) => {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1, duration: 500, delay: d,
      useNativeDriver: true, easing: Easing.out(Easing.quad),
    }).start(({ finished }) => { if (finished) onDone(); });
  }, []);
  return (
    <Animated.View style={{
      position: 'absolute', left: x, top: y, width: 6, height: 6, borderRadius: 3,
      backgroundColor: LEAF_CLR,
      opacity: anim.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.5, 0.3, 0] }),
      transform: [
        { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0.1] }) },
      ],
    }} />
  );
});
TrailParticle.displayName = 'TrailParticle';

// ─── Kenar Tehlike Işıması ───
function DangerEdgeGlow({ dangerAnim }: { dangerAnim: Animated.Value }) {
  const opacity = dangerAnim.interpolate({
    inputRange: [0, 0.3, 0.7, 1],
    outputRange: [0, 0, 0.2, 0.6],
  });
  return (
    <>
      <Animated.View style={{
        position: 'absolute', bottom: H - GROUND_Y + 20, left: 0, right: 0, height: 40,
        opacity,
      }}>
        <Animated.View style={{
          flex: 1, backgroundColor: DANGER_CLR,
          opacity: dangerAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.05, 0.15] }),
        }} />
      </Animated.View>
      <Animated.View style={{
        position: 'absolute', left: 0, top: H * 0.5, bottom: H - GROUND_Y + 20, width: 3,
        backgroundColor: DANGER_CLR, borderRadius: 2,
        opacity: dangerAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 0.4] }),
      }} />
      <Animated.View style={{
        position: 'absolute', right: 0, top: H * 0.5, bottom: H - GROUND_Y + 20, width: 3,
        backgroundColor: DANGER_CLR, borderRadius: 2,
        opacity: dangerAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 0.4] }),
      }} />
    </>
  );
}

// ─── Yaprak Bileşeni ───
function Leaf({ y, rotation, swayX, scaleX, scaleY, dangerAnim }: {
  y: Animated.Value; rotation: Animated.Value; swayX: Animated.Value;
  scaleX: Animated.Value; scaleY: Animated.Value; dangerAnim: Animated.Value;
}) {
  const rotate = rotation.interpolate({ inputRange: [-1, 1], outputRange: ['-25deg', '25deg'] });
  const leafColor = dangerAnim.interpolate({
    inputRange: [0, 0.35, 0.7, 1],
    outputRange: [LEAF_CLR, LEAF_CLR, '#f59e0b', '#ef4444'],
  });
  const darkColor = dangerAnim.interpolate({
    inputRange: [0, 0.35, 0.7, 1],
    outputRange: [LEAF_DARK, LEAF_DARK, '#d97706', '#b91c1c'],
  });
  const glowOpacity = dangerAnim.interpolate({
    inputRange: [0, 0.5, 1], outputRange: [0, 0, 0.5],
  });
  const glowScale = dangerAnim.interpolate({
    inputRange: [0, 0.5, 1], outputRange: [0.8, 1, 1.3],
  });

  return (
    <Animated.View style={{
      position: 'absolute', left: W / 2 - 22, width: 44, height: 56,
      transform: [
        { translateY: y },
        { translateX: swayX },
        { rotate },
        { scaleX },
        { scaleY },
      ],
    }}>
      <Animated.View style={{
        position: 'absolute', top: -14, left: -14, width: 72, height: 84, borderRadius: 36,
        backgroundColor: '#ef4444', opacity: glowOpacity,
        transform: [{ scale: glowScale }],
      }} />
      <View style={{
        position: 'absolute', top: 4, left: 3, width: 40, height: 50, borderRadius: 20,
        borderTopLeftRadius: 5, borderBottomRightRadius: 5,
        backgroundColor: 'rgba(0,0,0,0.2)',
      }} />
      <Animated.View style={{
        width: 40, height: 50, borderRadius: 20,
        borderTopLeftRadius: 5, borderBottomRightRadius: 5,
        backgroundColor: leafColor,
        shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4, shadowRadius: 14, elevation: 10,
      }}>
        <View style={{
          position: 'absolute', top: 5, left: 5, width: 14, height: 18, borderRadius: 10,
          backgroundColor: 'rgba(255,255,255,0.12)',
          transform: [{ rotate: '-20deg' }],
        }} />
        <Animated.View style={{
          position: 'absolute', left: 18, top: 5, width: 2.5, height: 40,
          backgroundColor: darkColor, borderRadius: 1.5, opacity: 0.5,
        }} />
        {[
          { l: 10, t: 13, w: 14, a: '-35deg', o: 0.35 },
          { l: 20, t: 21, w: 14, a: '35deg', o: 0.35 },
          { l: 8, t: 29, w: 16, a: '-30deg', o: 0.25 },
          { l: 22, t: 36, w: 12, a: '28deg', o: 0.2 },
        ].map((v, i) => (
          <Animated.View key={i} style={{
            position: 'absolute', left: v.l, top: v.t, width: v.w, height: 1.5,
            backgroundColor: darkColor, borderRadius: 1, opacity: v.o,
            transform: [{ rotate: v.a }],
          }} />
        ))}
      </Animated.View>
      <View style={{
        position: 'absolute', bottom: -5, left: 18, width: 3, height: 14,
        backgroundColor: '#7c5230', borderRadius: 1.5,
        transform: [{ rotate: '8deg' }],
      }} />
    </Animated.View>
  );
}

// ─── Menü Yüzen Yaprak Animasyonu (ikon) ───
function FloatingMenuLeaf({ falling, onFallDone }: { falling?: boolean; onFallDone?: () => void }) {
  // Seamless loop: tek linear timer 0→1, interpolate ile sinus eğrisi
  const tFloat = useRef(new Animated.Value(0)).current;  // yüzme Y
  const tRot = useRef(new Animated.Value(0)).current;    // dönme
  const tScale = useRef(new Animated.Value(0)).current;  // nefes (scale)

  const fallY = useRef(new Animated.Value(0)).current;
  const swayX = useRef(new Animated.Value(0)).current;
  const rot = useRef(new Animated.Value(0)).current;     // düşme dönmesi
  const sc = useRef(new Animated.Value(1)).current;      // düşme scale
  const iconOp = useRef(new Animated.Value(1)).current;
  const leafOp = useRef(new Animated.Value(0)).current;
  const circleOp = useRef(new Animated.Value(1)).current;
  const loopRef = useRef<Animated.CompositeAnimation[]>([]);

  useEffect(() => {
    if (falling) {
      loopRef.current.forEach(l => l.stop());
      return;
    }

    // Düşme değerlerini sıfırla
    fallY.setValue(0);
    swayX.setValue(0);
    rot.setValue(0);
    sc.setValue(1);
    iconOp.setValue(1);
    leafOp.setValue(0);
    circleOp.setValue(1);
    tFloat.setValue(0);
    tRot.setValue(0);
    tScale.setValue(0);

    // Seamless loop — linear 0→1, interpolate sinus simülasyonu
    // Her biri farklı sürede → organik hareket, hiç snap yok
    const l1 = Animated.loop(
      Animated.timing(tFloat, {
        toValue: 1, duration: 4400, useNativeDriver: true, easing: Easing.linear,
      })
    );
    const l2 = Animated.loop(
      Animated.timing(tRot, {
        toValue: 1, duration: 6000, useNativeDriver: true, easing: Easing.linear,
      })
    );
    const l3 = Animated.loop(
      Animated.timing(tScale, {
        toValue: 1, duration: 3600, useNativeDriver: true, easing: Easing.linear,
      })
    );

    loopRef.current = [l1, l2, l3];
    l1.start(); l2.start(); l3.start();

    return () => { l1.stop(); l2.stop(); l3.stop(); };
  }, [falling]);

  useEffect(() => {
    if (!falling) return;

    // 1) İkon → gerçek yaprak dönüşümü + daire kaybolsun
    const morph = Animated.parallel([
      Animated.timing(iconOp, {
        toValue: 0, duration: 600, useNativeDriver: true, easing: Easing.out(Easing.quad),
      }),
      Animated.timing(leafOp, {
        toValue: 1, duration: 600, delay: 200, useNativeDriver: true, easing: Easing.in(Easing.quad),
      }),
      Animated.timing(circleOp, {
        toValue: 0, duration: 700, useNativeDriver: true, easing: Easing.out(Easing.quad),
      }),
    ]);
    morph.start();

    // 2) Zarif düşme — 1.8sn
    const fall = Animated.parallel([
      Animated.timing(fallY, {
        toValue: MENU_LEAF_FALL_DISTANCE, duration: 1800, useNativeDriver: true,
        easing: Easing.bezier(0.2, 0.0, 0.3, 1),
      }),
      Animated.sequence([
        Animated.timing(swayX, { toValue: 40, duration: 360, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(swayX, { toValue: -30, duration: 340, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(swayX, { toValue: 18, duration: 320, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(swayX, { toValue: -8, duration: 300, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(swayX, { toValue: 0, duration: 280, useNativeDriver: true, easing: Easing.out(Easing.sin) }),
      ]),
      Animated.sequence([
        Animated.timing(rot, { toValue: 20, duration: 360, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(rot, { toValue: -15, duration: 340, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(rot, { toValue: 8, duration: 320, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(rot, { toValue: 0, duration: 320, useNativeDriver: true, easing: Easing.out(Easing.sin) }),
      ]),
      Animated.timing(sc, {
        toValue: 0.5, duration: 1800, useNativeDriver: true, easing: Easing.in(Easing.quad),
      }),
    ]);
    fall.start(({ finished }) => {
      if (finished) onFallDone?.();
    });
    return () => { morph.stop(); fall.stop(); };
  }, [falling]);

  // Seamless sinus eğrileri — 0→1 linear timer + multi-point interpolate
  // 0 → -A → 0 → A → 0 (tam sinus döngüsü, başladığı yerde biter)
  const floatY = tFloat.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -14, 0, 14, 0],
  });
  const floatRot = tRot.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['0deg', '10deg', '0deg', '-10deg', '0deg'],
  });
  const floatScale = tScale.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [1, 1.06, 1, 0.94, 1],
  });

  // Düşerken dönme (ayrı rot değeri)
  const fallRotate = rot.interpolate({ inputRange: [-35, 35], outputRange: ['-35deg', '35deg'] });

  return (
    <Animated.View style={{
      width: 96, height: 96, alignItems: 'center', justifyContent: 'center',
      transform: [
        { translateY: Animated.add(floatY, fallY) },
        { translateX: swayX },
        { rotate: falling ? fallRotate : floatRot },
        { scale: falling ? sc : floatScale },
      ],
    }}>
      {/* Daire arka plan (kaybolur) */}
      <Animated.View style={{
        position: 'absolute', width: 96, height: 96, borderRadius: 48,
        backgroundColor: 'rgba(34,197,94,0.08)',
        borderWidth: 2, borderColor: 'rgba(34,197,94,0.15)',
        opacity: circleOp,
      }} />

      {/* İkon yaprak (menüde görünür, düşerken kaybolur) */}
      <Animated.View style={{ position: 'absolute', opacity: iconOp }}>
        <MaterialIcons name="eco" size={60} color={LEAF_CLR} />
      </Animated.View>

      {/* Gerçek oyun yaprağı (düşerken belirir) */}
      <Animated.View style={{ position: 'absolute', opacity: leafOp, alignItems: 'center' }}>
        <View style={{
          width: 50, height: 62, borderRadius: 25,
          borderTopLeftRadius: 6, borderBottomRightRadius: 6,
          backgroundColor: LEAF_CLR,
          shadowColor: '#000', shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.3, shadowRadius: 10, elevation: 8,
        }}>
          <View style={{
            position: 'absolute', top: 6, left: 6, width: 16, height: 20, borderRadius: 12,
            backgroundColor: 'rgba(255,255,255,0.12)', transform: [{ rotate: '-20deg' }],
          }} />
          <View style={{
            position: 'absolute', left: 23, top: 6, width: 3, height: 50,
            backgroundColor: LEAF_DARK, borderRadius: 2, opacity: 0.5,
          }} />
          {[
            { l: 12, t: 16, w: 16, a: '-35deg', o: 0.35 },
            { l: 24, t: 26, w: 16, a: '35deg', o: 0.35 },
            { l: 10, t: 36, w: 18, a: '-30deg', o: 0.25 },
            { l: 26, t: 44, w: 14, a: '28deg', o: 0.2 },
          ].map((v, i) => (
            <View key={i} style={{
              position: 'absolute', left: v.l, top: v.t, width: v.w, height: 1.8,
              backgroundColor: LEAF_DARK, borderRadius: 1, opacity: v.o,
              transform: [{ rotate: v.a }],
            }} />
          ))}
        </View>
        <View style={{
          width: 3, height: 14, backgroundColor: '#7c5230', borderRadius: 2,
          marginTop: -4, marginLeft: 5, transform: [{ rotate: '8deg' }],
        }} />
      </Animated.View>
    </Animated.View>
  );
}

// ─── Bulut ───
const CC = (a: number) => `rgba(255,255,255,${Math.min(1, a + 0.25)})`;

function Cloud0({ w }: { w: number }) {
  const h = w * 0.45;
  return (
    <View style={{ width: w, height: h }}>
      <View style={{ position: 'absolute', left: w * 0.05, bottom: 0, width: w * 0.9, height: h * 0.32, borderRadius: h * 0.1, backgroundColor: CC(0.7) }} />
      <View style={{ position: 'absolute', left: 0, bottom: h * 0.12, width: w * 0.32, height: h * 0.5, borderRadius: w * 0.16, backgroundColor: CC(0.6) }} />
      <View style={{ position: 'absolute', left: w * 0.15, bottom: h * 0.15, width: w * 0.4, height: h * 0.7, borderRadius: w * 0.2, backgroundColor: CC(0.8) }} />
      <View style={{ position: 'absolute', left: w * 0.35, bottom: h * 0.18, width: w * 0.35, height: h * 0.85, borderRadius: w * 0.18, backgroundColor: CC(0.85) }} />
      <View style={{ position: 'absolute', right: w * 0.05, bottom: h * 0.1, width: w * 0.3, height: h * 0.5, borderRadius: w * 0.15, backgroundColor: CC(0.6) }} />
    </View>
  );
}
function Cloud1({ w }: { w: number }) {
  const h = w * 0.22;
  return (
    <View style={{ width: w, height: h }}>
      <View style={{ position: 'absolute', left: 0, bottom: 0, width: w, height: h * 0.55, borderRadius: h * 0.25, backgroundColor: CC(0.65) }} />
      <View style={{ position: 'absolute', left: w * 0.1, bottom: h * 0.2, width: w * 0.35, height: h * 0.7, borderRadius: w * 0.1, backgroundColor: CC(0.75) }} />
      <View style={{ position: 'absolute', left: w * 0.4, bottom: h * 0.15, width: w * 0.3, height: h * 0.6, borderRadius: w * 0.08, backgroundColor: CC(0.7) }} />
      <View style={{ position: 'absolute', right: w * 0.05, bottom: h * 0.1, width: w * 0.25, height: h * 0.5, borderRadius: w * 0.06, backgroundColor: CC(0.6) }} />
    </View>
  );
}
function Cloud2({ w }: { w: number }) {
  const h = w * 0.5;
  return (
    <View style={{ width: w, height: h }}>
      <View style={{ position: 'absolute', left: w * 0.08, bottom: 0, width: w * 0.84, height: h * 0.35, borderRadius: h * 0.12, backgroundColor: CC(0.65) }} />
      <View style={{ position: 'absolute', left: w * 0.05, bottom: h * 0.15, width: w * 0.42, height: h * 0.65, borderRadius: w * 0.21, backgroundColor: CC(0.8) }} />
      <View style={{ position: 'absolute', right: w * 0.08, bottom: h * 0.12, width: w * 0.45, height: h * 0.72, borderRadius: w * 0.22, backgroundColor: CC(0.75) }} />
      <View style={{ position: 'absolute', left: w * 0.28, top: 0, width: w * 0.38, height: h * 0.6, borderRadius: w * 0.19, backgroundColor: CC(0.85) }} />
    </View>
  );
}
function Cloud3({ w }: { w: number }) {
  const h = w * 0.48;
  return (
    <View style={{ width: w, height: h }}>
      <View style={{ position: 'absolute', left: w * 0.1, bottom: 0, width: w * 0.8, height: h * 0.3, borderRadius: h * 0.1, backgroundColor: CC(0.6) }} />
      <View style={{ position: 'absolute', left: 0, bottom: h * 0.1, width: w * 0.45, height: h * 0.6, borderRadius: w * 0.22, backgroundColor: CC(0.75) }} />
      <View style={{ position: 'absolute', right: 0, bottom: h * 0.08, width: w * 0.4, height: h * 0.55, borderRadius: w * 0.2, backgroundColor: CC(0.7) }} />
      <View style={{ position: 'absolute', left: w * 0.2, top: 0, width: w * 0.5, height: h * 0.7, borderRadius: w * 0.25, backgroundColor: CC(0.82) }} />
    </View>
  );
}
function Cloud4({ w }: { w: number }) {
  const h = w * 0.42;
  return (
    <View style={{ width: w, height: h }}>
      <View style={{ position: 'absolute', left: w * 0.03, bottom: 0, width: w * 0.94, height: h * 0.3, borderRadius: h * 0.1, backgroundColor: CC(0.65) }} />
      <View style={{ position: 'absolute', left: 0, bottom: h * 0.12, width: w * 0.3, height: h * 0.6, borderRadius: w * 0.15, backgroundColor: CC(0.7) }} />
      <View style={{ position: 'absolute', left: w * 0.25, bottom: h * 0.15, width: w * 0.35, height: h * 0.85, borderRadius: w * 0.17, backgroundColor: CC(0.85) }} />
      <View style={{ position: 'absolute', right: w * 0.02, bottom: h * 0.1, width: w * 0.32, height: h * 0.55, borderRadius: w * 0.16, backgroundColor: CC(0.68) }} />
      <View style={{ position: 'absolute', left: w * 0.55, bottom: h * 0.15, width: w * 0.28, height: h * 0.65, borderRadius: w * 0.14, backgroundColor: CC(0.75) }} />
    </View>
  );
}
function Cloud5({ w }: { w: number }) {
  const h = w * 0.18;
  return (
    <View style={{ width: w, height: h }}>
      <View style={{ position: 'absolute', left: 0, bottom: 0, width: w * 0.6, height: h * 0.7, borderRadius: h * 0.3, backgroundColor: CC(0.5) }} />
      <View style={{ position: 'absolute', left: w * 0.25, bottom: h * 0.1, width: w * 0.5, height: h * 0.8, borderRadius: h * 0.35, backgroundColor: CC(0.6) }} />
      <View style={{ position: 'absolute', right: 0, bottom: 0, width: w * 0.45, height: h * 0.6, borderRadius: h * 0.25, backgroundColor: CC(0.45) }} />
    </View>
  );
}
function Cloud6({ w }: { w: number }) {
  const h = w * 0.4;
  return (
    <View style={{ width: w, height: h }}>
      <View style={{ position: 'absolute', left: w * 0.02, bottom: 0, width: w * 0.9, height: h * 0.3, borderRadius: h * 0.1, backgroundColor: CC(0.6) }} />
      <View style={{ position: 'absolute', left: 0, bottom: h * 0.1, width: w * 0.5, height: h * 0.8, borderRadius: w * 0.25, backgroundColor: CC(0.82) }} />
      <View style={{ position: 'absolute', left: w * 0.3, bottom: h * 0.12, width: w * 0.35, height: h * 0.6, borderRadius: w * 0.17, backgroundColor: CC(0.72) }} />
      <View style={{ position: 'absolute', right: w * 0.05, bottom: h * 0.05, width: w * 0.22, height: h * 0.35, borderRadius: w * 0.11, backgroundColor: CC(0.55) }} />
    </View>
  );
}
function Cloud7({ w }: { w: number }) {
  const h = w * 0.38;
  return (
    <View style={{ width: w, height: h }}>
      <View style={{ position: 'absolute', left: w * 0.05, bottom: 0, width: w * 0.92, height: h * 0.28, borderRadius: h * 0.1, backgroundColor: CC(0.6) }} />
      <View style={{ position: 'absolute', left: 0, bottom: h * 0.05, width: w * 0.25, height: h * 0.4, borderRadius: w * 0.12, backgroundColor: CC(0.55) }} />
      <View style={{ position: 'absolute', left: w * 0.2, bottom: h * 0.12, width: w * 0.35, height: h * 0.6, borderRadius: w * 0.17, backgroundColor: CC(0.72) }} />
      <View style={{ position: 'absolute', right: 0, bottom: h * 0.1, width: w * 0.48, height: h * 0.82, borderRadius: w * 0.24, backgroundColor: CC(0.83) }} />
    </View>
  );
}

const CLOUD_TYPES = [Cloud0, Cloud1, Cloud2, Cloud3, Cloud4, Cloud5, Cloud6, Cloud7];

function CloudShape({ x, y, w, opacity: op, type }: { x: number; y: number; w: number; opacity: number; type: number }) {
  const CloudComp = CLOUD_TYPES[type % CLOUD_TYPES.length];
  return (
    <View style={{ position: 'absolute', left: x, top: y, opacity: op }}>
      <CloudComp w={w} />
    </View>
  );
}

const CLOUD_ITEMS = [
  { x: W * 0.02, y: H * 0.04, w: 140, op: 1,    type: 0 },  // büyük, tam beyaz
  { x: W * 0.45, y: H * 0.02, w: 160, op: 0.95, type: 2 },  // büyük, neredeyse tam
  { x: W * 0.80, y: H * 0.07, w: 120, op: 1,    type: 4 },  // tam beyaz
  { x: W * 0.15, y: H * 0.14, w: 110, op: 0.75, type: 3 },
  { x: W * 0.55, y: H * 0.18, w: 130, op: 0.85, type: 7 },
  { x: W * 0.02, y: H * 0.26, w: 100, op: 0.5,  type: 1 },
  { x: W * 0.40, y: H * 0.30, w: 90,  op: 0.6,  type: 6 },
  { x: W * 0.75, y: H * 0.24, w: 85,  op: 0.45, type: 5 },
  { x: W * 0.25, y: H * 0.38, w: 70,  op: 0.35, type: 1 },
  { x: W * 0.60, y: H * 0.42, w: 60,  op: 0.25, type: 5 },
];

function InfiniteClouds({ speed = 25000 }: { speed?: number }) {
  const scrollX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = () => {
      scrollX.setValue(0);
      Animated.timing(scrollX, {
        toValue: -W,
        duration: speed,
        useNativeDriver: true,
        easing: Easing.linear,
      }).start(({ finished }) => { if (finished) loop(); });
    };
    loop();
  }, []);

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} pointerEvents="none">
      <Animated.View style={{ position: 'absolute', top: 0, left: 0, width: W, height: H, transform: [{ translateX: scrollX }] }}>
        {CLOUD_ITEMS.map((c, i) => (
          <CloudShape key={`cA${i}`} x={c.x} y={c.y} w={c.w} opacity={c.op} type={c.type} />
        ))}
      </Animated.View>
      <Animated.View style={{
        position: 'absolute', top: 0, left: 0, width: W, height: H,
        transform: [{ translateX: Animated.add(scrollX, W) }],
      }}>
        {CLOUD_ITEMS.map((c, i) => (
          <CloudShape key={`cB${i}`} x={c.x} y={c.y} w={c.w} opacity={c.op} type={c.type} />
        ))}
      </Animated.View>
    </View>
  );
}

// ─── Dağ Silueti ───
function Mountain({ left, width, height, color, bottom }: {
  left: number; width: number; height: number; color: string; bottom: number;
}) {
  return (
    <View style={{
      position: 'absolute', left, bottom,
      width: 0, height: 0,
      borderLeftWidth: width / 2,
      borderRightWidth: width / 2,
      borderBottomWidth: height,
      borderLeftColor: 'transparent',
      borderRightColor: 'transparent',
      borderBottomColor: color,
    }} />
  );
}

function MountainSunriseScene() {
  // Sahne zeminin hemen üstünde, dağların arkasında güneş
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: H * 0.55 }} pointerEvents="none">
      {/* Güneş glow katmanları — dağların tepesinde */}
      <View style={{
        position: 'absolute', bottom: H * 0.14, left: W / 2 - 90, width: 180, height: 180,
        borderRadius: 90, backgroundColor: 'rgba(255,180,80,0.08)',
      }} />
      <View style={{
        position: 'absolute', bottom: H * 0.17, left: W / 2 - 55, width: 110, height: 110,
        borderRadius: 55, backgroundColor: 'rgba(255,200,100,0.13)',
      }} />
      <View style={{
        position: 'absolute', bottom: H * 0.20, left: W / 2 - 32, width: 64, height: 64,
        borderRadius: 32, backgroundColor: 'rgba(255,210,130,0.22)',
      }} />
      <View style={{
        position: 'absolute', bottom: H * 0.215, left: W / 2 - 18, width: 36, height: 36,
        borderRadius: 18, backgroundColor: '#ffd583',
        shadowColor: '#ffb347', shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.9, shadowRadius: 35, elevation: 12,
      }} />
      <View style={{
        position: 'absolute', bottom: H * 0.12, left: 0, right: 0, height: 60,
        backgroundColor: 'rgba(255,170,70,0.06)',
      }} />
      {/* Arka dağlar (uzak, açık tonlar) — eski yükseklikler */}
      <Mountain left={-W * 0.15} width={W * 0.6} height={H * 0.22} color="#1a4a6a" bottom={0} />
      <Mountain left={W * 0.25} width={W * 0.7} height={H * 0.28} color="#16405e" bottom={0} />
      <Mountain left={W * 0.55} width={W * 0.55} height={H * 0.2} color="#1d4e70" bottom={0} />
      {/* Orta dağlar */}
      <Mountain left={-W * 0.05} width={W * 0.5} height={H * 0.17} color="#1a3a50" bottom={0} />
      <Mountain left={W * 0.15} width={W * 0.45} height={H * 0.2} color="#173548" bottom={0} />
      <Mountain left={W * 0.45} width={W * 0.55} height={H * 0.18} color="#1c3e55" bottom={0} />
      <Mountain left={W * 0.7} width={W * 0.4} height={H * 0.15} color="#1a3a50" bottom={0} />
      {/* Ön dağlar (yakın, en koyu) */}
      <Mountain left={-W * 0.1} width={W * 0.45} height={H * 0.12} color="#142e3e" bottom={0} />
      <Mountain left={W * 0.2} width={W * 0.35} height={H * 0.1} color="#122a38" bottom={0} />
      <Mountain left={W * 0.5} width={W * 0.4} height={H * 0.13} color="#153040" bottom={0} />
      <Mountain left={W * 0.75} width={W * 0.35} height={H * 0.09} color="#142e3e" bottom={0} />
      {/* Zemin şeridi */}
      <View style={{
        position: 'absolute', bottom: 0, left: 0, right: 0, height: 20,
        backgroundColor: '#102530',
      }} />
    </View>
  );
}

// ─── Menü Kart Animasyonu ───
function FadeInCard({ delay, children, style }: { delay: number; children: React.ReactNode; style?: any }) {
  const a = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(30)).current;
  const sc = useRef(new Animated.Value(0.92)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(a, { toValue: 1, duration: 500, delay, useNativeDriver: true, easing: Easing.out(Easing.quad) }),
      Animated.timing(y, { toValue: 0, duration: 500, delay, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
      Animated.timing(sc, { toValue: 1, duration: 500, delay, easing: Easing.out(Easing.back(1.2)), useNativeDriver: true }),
    ]).start();
  }, []);
  return <Animated.View style={[style, { opacity: a, transform: [{ translateY: y }, { scale: sc }] }]}>{children}</Animated.View>;
}

// ─── Animasyonlu Modal ───
function AnimatedModal({ visible, children, onClose }: { visible: boolean; children: React.ReactNode; onClose?: () => void }) {
  const sc = useRef(new Animated.Value(0)).current;
  const op = useRef(new Animated.Value(0)).current;
  const rotY = useRef(new Animated.Value(15)).current;
  useEffect(() => {
    if (visible) {
      sc.setValue(0.5); op.setValue(0); rotY.setValue(10);
      Animated.parallel([
        Animated.spring(sc, { toValue: 1, friction: 7, tension: 100, useNativeDriver: true }),
        Animated.timing(op, { toValue: 1, duration: 250, useNativeDriver: true, easing: Easing.out(Easing.quad) }),
        Animated.spring(rotY, { toValue: 0, friction: 8, tension: 80, useNativeDriver: true }),
      ]).start();
    }
  }, [visible]);
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[sty.modalOverlay, { opacity: op }]}>
        <Animated.View style={[sty.modalCard, {
          transform: [{ scale: sc }, { perspective: 800 }, { rotateX: rotY.interpolate({ inputRange: [0, 15], outputRange: ['0deg', '15deg'] }) }],
        }]}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
          {children}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

// ─── Dokunma Rüzgar İkonu (Inhale fazı) ───
function TapWindIconView({ icon, onTap }: { icon: TapIcon; onTap: (id: number) => void }) {
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();

    // Nabız animasyonu
    const p = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.15, duration: 500, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(pulse, { toValue: 0.95, duration: 500, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
      ])
    );
    p.start();

    // 2.5 saniye sonra otomatik kaybol
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 400, useNativeDriver: true }).start();
    }, 2100);

    return () => { clearTimeout(timer); p.stop(); };
  }, []);

  const handleTap = () => {
    // Patlama efekti
    Animated.parallel([
      Animated.timing(scale, { toValue: 1.8, duration: 150, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }),
    ]).start();
    Vibration.vibrate(15);
    onTap(icon.id);
  };

  return (
    <TouchableOpacity
      onPress={handleTap}
      activeOpacity={0.7}
      style={{ position: 'absolute', left: icon.x - 30, top: icon.y - 30, zIndex: 100 }}
    >
      <Animated.View style={{
        width: 60, height: 60, borderRadius: 30,
        backgroundColor: TAP_ICON_BG,
        borderWidth: 2.5, borderColor: TAP_ICON_BORDER,
        alignItems: 'center', justifyContent: 'center',
        opacity, transform: [{ scale: Animated.multiply(scale, pulse) }],
      }}>
        <MaterialIcons name="air" size={30} color={TAP_ICON_CLR} />
      </Animated.View>
    </TouchableOpacity>
  );
}

// ─── Hedef Bölge (Hold fazı — çember, süre azaldıkça daralır) ───
const HOLD_CIRCLE_MAX = Math.min(W, H) * 0.52; // başlangıç çap
const HOLD_CIRCLE_MIN = Math.min(W, H) * 0.24; // minimum çap (en küçük hali)

function HoldTargetZone({ visible, warning, progress, centerY }: { visible: boolean; warning: boolean; progress: number; centerY: number }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const pulseLoopRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 300,
      useNativeDriver: true,
    }).start();

    if (visible) {
      scaleAnim.setValue(1);
      // İlk 2sn sabit, sonra daral
      Animated.sequence([
        Animated.delay(HOLD_DUR * 400), // %40 bekleme
        Animated.timing(scaleAnim, {
          toValue: HOLD_CIRCLE_MIN / HOLD_CIRCLE_MAX,
          duration: HOLD_DUR * 600, // kalan %60'ta daral
          useNativeDriver: true,
          easing: Easing.linear,
        }),
      ]).start();

      const p = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.03, duration: 800, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
          Animated.timing(pulseAnim, { toValue: 0.97, duration: 800, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        ])
      );
      pulseLoopRef.current = p;
      p.start();
    } else {
      pulseLoopRef.current?.stop();
    }
  }, [visible]);

  if (!visible) return null;

  const halfMax = HOLD_CIRCLE_MAX / 2;
  const borderColor = warning ? 'rgba(239,68,68,0.8)' : 'rgba(34,197,94,0.5)';
  const bgColor = warning ? 'rgba(239,68,68,0.06)' : 'rgba(34,197,94,0.04)';
  const glowColor = warning ? 'rgba(239,68,68,0.15)' : 'rgba(34,197,94,0.08)';

  return (
    <Animated.View style={{
      position: 'absolute',
      left: W / 2 - halfMax,
      top: centerY - halfMax,
      width: HOLD_CIRCLE_MAX,
      height: HOLD_CIRCLE_MAX,
      borderRadius: halfMax,
      borderWidth: 2.5,
      borderColor,
      backgroundColor: bgColor,
      opacity,
      transform: [{ scale: Animated.multiply(scaleAnim, pulseAnim) }],
    }} pointerEvents="none">
      <View style={{
        position: 'absolute', top: '15%', left: '15%', right: '15%', bottom: '15%',
        borderRadius: halfMax * 0.7,
        backgroundColor: glowColor,
      }} />
    </Animated.View>
  );
}

// ─── Faz Etiketi (büyük) ───
function PhaseBanner({ label, color, visible }: { label: string; color: string; visible: boolean }) {
  const scale = useRef(new Animated.Value(0.5)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible && label) {
      scale.setValue(0.5);
      opacity.setValue(0);
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, friction: 6, tension: 100, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(scale, { toValue: 0.8, duration: 200, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, label]);

  return (
    <Animated.View style={{
      position: 'absolute', top: H * 0.08, left: 0, right: 0,
      alignItems: 'center', opacity,
      transform: [{ scale }],
    }} pointerEvents="none">
      <View style={{
        paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20,
        backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1.5, borderColor: color + '40',
      }}>
        <Text style={{
          fontSize: 20, fontWeight: '900', color, letterSpacing: 1.5,
          textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6,
        }}>{label}</Text>
      </View>
    </Animated.View>
  );
}

// ─── Geri Sayım Göstergesi ───
function CountdownDisplay({ seconds, phase, color }: { seconds: number; phase: BreathPhase; color: string }) {
  if (phase === 'idle' || phase === 'transition') return null;
  return (
    <View style={{
      position: 'absolute', top: H * 0.16, left: 0, right: 0,
      alignItems: 'center',
    }} pointerEvents="none">
      <View style={{
        width: 56, height: 56, borderRadius: 28,
        backgroundColor: 'rgba(0,0,0,0.4)', borderWidth: 2, borderColor: color + '50',
        alignItems: 'center', justifyContent: 'center',
      }}>
        <Text style={{
          fontSize: 26, fontWeight: '900', color,
          fontVariant: ['tabular-nums'],
        }}>{seconds}</Text>
      </View>
    </View>
  );
}

// ─── Ana Bileşen ───
export default function BreathLeaf({ onBack }: { onBack: () => void }) {
  const [mode, setMode] = useState<GameMode>('menu');
  const [leafFalling, setLeafFalling] = useState(false);
  const menuLeafTop = useRef(H * 0.10); // menuBg içinde yaprağın üst y'si (sarmalayıcı + yaprak)
  const menuBlockTop = useRef(0);
  const menuLeafLocalTop = useRef(H * 0.10);
  const mounted = useRef(false);
  const [stats, setStats] = useState<Stats>(DEFAULT_STATS);
  const [showGameOver, setShowGameOver] = useState(false);
  const [showMicModal, setShowMicModal] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);
  const [failReason, setFailReason] = useState('');

  const [timer, setTimer] = useState(0);
  const [isBlowing, setIsBlowing] = useState(false);
  const [blowIntensity, setBlowIntensity] = useState(0);
  const [windBatch, setWindBatch] = useState(0);
  const [trailParticles, setTrailParticles] = useState<{ id: number; x: number; y: number }[]>([]);

  // Faz durumu
  const [breathPhase, setBreathPhase] = useState<BreathPhase>('idle');
  const [phaseCountdown, setPhaseCountdown] = useState(0);
  const [tapIcons, setTapIcons] = useState<TapIcon[]>([]);
  const [cycleCount, setCycleCount] = useState(0);
  const [holdWarning, setHoldWarning] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [startCountdown, setStartCountdown] = useState(0); // 3,2,1 geri sayım

  // Fizik — tümü ref
  const leafY = useRef(new Animated.Value(START_Y)).current;
  const leafRot = useRef(new Animated.Value(0)).current;
  const leafSway = useRef(new Animated.Value(0)).current;
  const leafScaleX = useRef(new Animated.Value(1)).current;
  const leafScaleY = useRef(new Animated.Value(1)).current;
  const dangerAnim = useRef(new Animated.Value(0)).current;

  const velRef = useRef(0);
  const posRef = useRef(START_Y);
  const swayRef = useRef(0);
  const blowRef = useRef(0);
  const modeRef = useRef<GameMode>('menu');
  const timerRef = useRef(0);
  const prevBlowingRef = useRef(false);
  const gameLoopRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerLoopRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const swayAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const trailIdRef = useRef(0);
  const trailTickRef = useRef(0);
  const ceilBounceRef = useRef(false);
  const curScaleX = useRef(1);
  const curScaleY = useRef(1);

  // Faz ref'leri
  const breathPhaseRef = useRef<BreathPhase>('idle');
  const phaseTimerRef = useRef(0); // kalan ms
  const phaseCountdownRef = useRef(0); // ekranda gösterilen son countdown değeri
  const tapIconIdRef = useRef(0);
  const tapSpawnTimerRef = useRef(0);
  const leafXRef = useRef(0); // yatay pozisyon (hold fazı)
  const driftVelRef = useRef(0);
  const driftDirRef = useRef(1);
  const silenceTimerRef = useRef(0);
  const exhaleStartedRef = useRef(false);
  const gameStartedRef = useRef(false); // giriş animasyonu bitene kadar false
  const holdOutsideTimerRef = useRef(0); // hold fazı çember dışı tolerans (ms)
  const holdStartYRef = useRef(START_Y); // hold fazı başladığında yaprağın Y konumu
  const driftVelYRef = useRef(0); // dikey drift hızı
  const driftDirYRef = useRef(1); // dikey drift yönü
  const leafYOffsetRef = useRef(0); // hold fazı dikey offset
  const cycleCountRef = useRef(0);
  const phaseQueueRef = useRef<BreathPhase[]>([]);

  // Accelerometer
  const accelRef = useRef({ x: 0, y: 0, z: 0 });
  const accelSubRef = useRef<ReturnType<typeof Accelerometer.addListener> | null>(null);

  // Mikrofon
  const recorder = useAudioRecorder({ ...RecordingPresets.LOW_QUALITY, isMeteringEnabled: true });
  const recordingActiveRef = useRef(false);
  const meterIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const micGrantedRef = useRef(false);
  const warmMicRef = useRef<Promise<boolean> | null>(null);
  const [touchMode, setTouchMode] = useState(false);
  const assistHolding = useRef(false);
  const recentDbRef = useRef<number[]>([]); // son okumaların geçmişi (üfleme tespiti)
  const soundRef = useRef<AudioPlayer | null>(null);

  const playSound = useCallback(async (source: any) => {
    try {
      // Önceki sesi temizle
      if (soundRef.current) {
        try { soundRef.current.remove(); } catch (_) {}
        soundRef.current = null;
      }
      const player = createAudioPlayer(source);
      player.volume = 0.10;
      soundRef.current = player;
      onPlaybackStatus(player, (status: any) => {
        if (status.isLoaded && status.didJustFinish) {
          try { player.remove(); } catch { /* zaten kaldırıldı */ }
          if (soundRef.current === player) soundRef.current = null;
        }
      });
      player.play();
    } catch (e) { console.error('Ses calma hatasi', e); }
  }, []);

  useEffect(() => {
    mounted.current = true;
    loadStats().then(s => { if (mounted.current) setStats(s); });
    StatusBar.setBackgroundColor('#000000');
    StatusBar.setBarStyle('light-content');
    return () => {
      mounted.current = false;
      modeRef.current = 'menu';
      StatusBar.setBackgroundColor('#f8f6f6');
      StatusBar.setBarStyle('dark-content');
      cleanup();
    };
  }, []);

  const cleanup = useCallback(() => {
    if (gameLoopRef.current) { clearInterval(gameLoopRef.current); gameLoopRef.current = null; }
    if (timerLoopRef.current) { clearInterval(timerLoopRef.current); timerLoopRef.current = null; }
    swayAnimRef.current?.stop();
    swayAnimRef.current = null;
    stopAccel();
    if (soundRef.current) {
      try { soundRef.current.remove(); } catch { /* zaten kaldırıldı */ }
      soundRef.current = null;
    }
    return stopMic();
  }, []);

  // ─── Accelerometer ───
  const startAccel = useCallback(() => {
    Accelerometer.setUpdateInterval(16);
    accelSubRef.current = Accelerometer.addListener(data => {
      accelRef.current = data;
    });
  }, []);

  const stopAccel = useCallback(() => {
    accelSubRef.current?.remove();
    accelSubRef.current = null;
  }, []);

  // ─── Mikrofon ───
  // Mikrofonu kayda hazırlar (izin + ses modu + kayıt hazırlığı); kaydı BAŞLATMAZ.
  const prepareMic = useCallback(async (): Promise<boolean> => {
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted || !mounted.current) return false;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      if (!mounted.current) return false;
      await recorder.prepareToRecordAsync();
      return mounted.current;
    } catch (e) {
      console.error('Mikrofon hazirlama hatasi', e);
      return false;
    }
  }, []);

  // `prepared`: düşme animasyonu sırasında önceden başlatılmış hazırlık (varsa onu bekler).
  const startMic = useCallback(async (prepared?: Promise<boolean> | null): Promise<boolean> => {
    try {
      const ready = await (prepared ?? prepareMic());
      if (!ready || !mounted.current) return false;
      recorder.record();
      recordingActiveRef.current = true;
      micGrantedRef.current = true;

      meterIntervalRef.current = setInterval(() => {
        try {
          const status = recorder.getStatus();
          if (status.isRecording && status.metering != null) {
            const db = status.metering;

            // Son 5 okumayı tut (500ms pencere)
            const history = recentDbRef.current;
            history.push(db);
            if (history.length > 5) history.shift();

            // Üfleme tespiti — exhale fazında tüm filtreler gevşek
            const inExhale = breathPhaseRef.current === 'exhale';

            // Exhale ilerlemesi: 0 (başı) → 1 (sonu)
            const exhaleProgress = inExhale
              ? 1 - (phaseTimerRef.current / (EXHALE_DUR * 1000))
              : 0;

            let blow = 0;

            if (inExhale) {
              // ─── Exhale modu: sadece dB seviyesine bak, filtre yok ───
              // Son saniyelerde eşik düşer: -40 → -50 dB
              const dbThreshold = -40 - (exhaleProgress * 10);
              if (db > dbThreshold && db < -3) {
                blow = Math.max(0, Math.min(1, (db + 50) / 42));
              }
            } else {
              // ─── Normal mod: sıkı filtre ───
              const avg = history.reduce((s, v) => s + v, 0) / history.length;
              const variance = history.length >= 3
                ? history.reduce((s, v) => s + (v - avg) ** 2, 0) / history.length
                : 999;
              if (db > -38 && variance < 80 && db < -3 && history.length >= 2) {
                blow = Math.max(0, Math.min(1, (db + 42) / 35));
              }
            }

            blowRef.current = blow;
            const nowBlowing = blow > 0.03;
            if (nowBlowing !== prevBlowingRef.current) {
              prevBlowingRef.current = nowBlowing;
              setIsBlowing(nowBlowing);
              if (nowBlowing && modeRef.current === 'playing') {
                setWindBatch(k => k + 1);
              }
            }
            if (nowBlowing) setBlowIntensity(blow);
          }
        } catch (e) { console.error('Mikrofon metering hatasi', e); }
      }, 100);

      return true;
    } catch (e) {
      console.error('Mikrofon baslatma hatasi', e);
      return false;
    }
  }, []);

  const stopMic = useCallback(async () => {
    if (meterIntervalRef.current) { clearInterval(meterIntervalRef.current); meterIntervalRef.current = null; }
    if (recordingActiveRef.current) {
      try { await recorder.stop(); } catch (e) { console.error('Recording durdurma hatasi', e); }
      recordingActiveRef.current = false;
    }
    try { await setAudioModeAsync({ allowsRecording: false }); } catch (e) { console.error('Audio mod sifirlama hatasi', e); }
    blowRef.current = 0;
    prevBlowingRef.current = false;
    recentDbRef.current = [];
  }, []);

  // ─── Faz Geçişi ───
  const setPhase = useCallback((phase: BreathPhase, duration: number) => {
    breathPhaseRef.current = phase;
    phaseTimerRef.current = duration * 1000;
    setBreathPhase(phase);
    setPhaseCountdown(duration);

    // Faz bazlı hazırlık
    if (phase === 'inhale') {

      tapIconIdRef.current = 0;
      // İlk ikonu hemen göster
      const firstId = tapIconIdRef.current++;
      const fx = W * 0.15 + Math.random() * W * 0.7;
      const fy = H * 0.18 + Math.random() * H * 0.5;
      setTapIcons([{ id: firstId, x: fx, y: fy }]);
    } else if (phase === 'hold') {

      holdStartYRef.current = posRef.current; // yaprak neredeyse orada başla
      leafXRef.current = 0;
      leafYOffsetRef.current = 0;
      driftVelRef.current = 0;
      driftVelYRef.current = 0;
      driftDirRef.current = Math.random() > 0.5 ? 1 : -1;
      driftDirYRef.current = Math.random() > 0.5 ? 1 : -1;
      setHoldWarning(false);
      startAccel();
    } else if (phase === 'exhale') {
      silenceTimerRef.current = 0;
      exhaleStartedRef.current = false;
      stopAccel();
      // Mikrofon yoksa dokunma ikonları göster
      if (!micGrantedRef.current) {
        tapIconIdRef.current = 0;
        const firstId = tapIconIdRef.current++;
        const fx = W * 0.15 + Math.random() * W * 0.7;
        const fy = H * 0.18 + Math.random() * H * 0.5;
        setTapIcons([{ id: firstId, x: fx, y: fy }]);
      }
    } else if (phase === 'transition') {
      stopAccel();
    }
  }, [startAccel, stopAccel]);

  // ─── Dokunma İkonu Basıldı → Sonrakini Spawn Et ───
  const handleTapIcon = useCallback((id: number) => {
    setTapIcons([]);
    // Yukarı süzülme — mevcut düşüş hızını sıfırla, temiz yukarı kuvvet ver
    velRef.current = Math.min(velRef.current, 0) + TAP_UP_FORCE;

    // Exhale mikrofonsuz modda: dokunma başladı işaretle
    if (breathPhaseRef.current === 'exhale' && !micGrantedRef.current) {
      exhaleStartedRef.current = true;
      silenceTimerRef.current = 0;
    }

    // Kısa gecikme sonra sonraki ikonu spawn et (inhale veya mikrofonsuz exhale devam ediyorsa)
    setTimeout(() => {
      if (modeRef.current !== 'playing') return;
      const phase = breathPhaseRef.current;
      const shouldSpawn = phase === 'inhale' || (phase === 'exhale' && !micGrantedRef.current);
      if (shouldSpawn) {
        const nextId = tapIconIdRef.current++;
        const nx = W * 0.15 + Math.random() * W * 0.7;
        const ny = H * 0.18 + Math.random() * H * 0.5;
        setTapIcons([{ id: nextId, x: nx, y: ny }]);
      }
    }, 120);
  }, []);

  // ─── Oyun Bitti ───
  const failGame = useCallback((reason: string) => {
    playSound(SFX_FAIL);
    modeRef.current = 'gameover';
    setMode('gameover');
    setFailReason(reason);
    breathPhaseRef.current = 'idle';
    setBreathPhase('idle');
    gameStartedRef.current = false;
    stopAccel();

    if (gameLoopRef.current) { clearInterval(gameLoopRef.current); gameLoopRef.current = null; }
    if (timerLoopRef.current) { clearInterval(timerLoopRef.current); timerLoopRef.current = null; }
    swayAnimRef.current?.stop();

    // Düşme animasyonu
    Animated.parallel([
      Animated.timing(leafY, { toValue: GROUND_Y, duration: 400, useNativeDriver: true, easing: Easing.in(Easing.quad) }),
      Animated.sequence([
        Animated.timing(leafScaleY, { toValue: 0.2, duration: 150, useNativeDriver: true }),
        Animated.spring(leafScaleY, { toValue: 0.3, friction: 4, tension: 200, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.timing(leafScaleX, { toValue: 1.5, duration: 150, useNativeDriver: true }),
        Animated.spring(leafScaleX, { toValue: 1.2, friction: 4, tension: 200, useNativeDriver: true }),
      ]),
    ]).start();

    // İstatistik kaydet
    const finalTime = timerRef.current;
    const finalCycles = cycleCountRef.current;
    setStats(prev => {
      const ns: Stats = {
        bestCycles: Math.max(prev.bestCycles, finalCycles),
        totalSessions: prev.totalSessions + 1,
        totalBreathTime: prev.totalBreathTime + finalTime,
      };
      saveStats(ns);
      return ns;
    });

    setTimeout(() => setShowGameOver(true), 600);
  }, [stopAccel]);

  // ─── Oyun Başlat ───
  const resetGameState = useCallback(() => {
    // Tüm fizik ve state'leri temiz başlangıç noktasına getir
    gameStartedRef.current = false;
    timerRef.current = 0;
    setTimer(0);
    setShowGameOver(false);
    setFailReason('');
    setTrailParticles([]);
    setTapIcons([]);
    setCycleCount(0);
    setHoldWarning(false);
    setHoldProgress(0);
    cycleCountRef.current = 0;
    trailIdRef.current = 0;
    trailTickRef.current = 0;
    velRef.current = 0;
    posRef.current = START_Y;
    swayRef.current = 0;
    leafXRef.current = 0;
    driftVelRef.current = 0;
    driftVelYRef.current = 0;
    driftDirRef.current = 1;
    driftDirYRef.current = 1;
    leafYOffsetRef.current = 0;
    silenceTimerRef.current = 0;
    exhaleStartedRef.current = false;
    holdOutsideTimerRef.current = 0;
    curScaleX.current = 1;
    curScaleY.current = 1;
    blowRef.current = 0;
    prevBlowingRef.current = false;
    breathPhaseRef.current = 'idle';
    phaseCountdownRef.current = 0;
    setBreathPhase('idle');

    // Animated değerlerini sıfırla
    leafScaleX.setValue(1);
    leafScaleY.setValue(1);
    leafRot.setValue(0);
    leafSway.setValue(0);
    dangerAnim.setValue(0);
  }, []);

  const startGame = useCallback(async (skipMic = false) => {
    // Menüdeki düşme sırasında mikrofon önceden hazırlandıysa temizliği o zaten yaptı; tekrar yapma
    // (yoksa hazırlık geri alınır). Dokunmatik mod veya Tekrar Dene yolunda normal akış.
    const warm = skipMic ? null : warmMicRef.current;
    warmMicRef.current = null;
    if (!warm) await cleanup();
    if (!mounted.current) return;
    resetGameState();

    micGrantedRef.current = false;
    assistHolding.current = false;
    if (!skipMic) {
      const ok = await startMic(warm);
      if (!ok) {
        await cleanup();
        if (mounted.current) setShowMicModal(true);
        return;
      }
      if (!mounted.current) return;
    }

    setTouchMode(skipMic);
    // Preserve the leaf's center when switching from the menu to the game.
    const menuLeafEndY = menuLeafTop.current + MENU_LEAF_FALL_DISTANCE + 20;
    posRef.current = menuLeafEndY;
    velRef.current = 0;
    leafY.setValue(menuLeafEndY);
    leafRot.setValue(0);
    leafSway.setValue(0);
    leafScaleX.setValue(0.5); // menü yaprağı scale 0.5'te bitiyor
    leafScaleY.setValue(0.5);
    curScaleX.current = 0.5;
    curScaleY.current = 0.5;

    // Oyun ekranı anında görünür — menü arka planı zaten sunrise'a dönüştü
    gameScreenOpacity.setValue(1);
    modeRef.current = 'playing';
    setMode('playing');

    // ─── Geri sayım + süzülerek yükselme aynı anda ───
    const riseDur = 2400; // geri sayım süresiyle aynı

    // Yaprak yükselme + büyüme — leafSway ile sağa-sola sallanarak (leafRot'a dokunma)
    Animated.parallel([
      Animated.timing(leafY, {
        toValue: START_Y, duration: riseDur, useNativeDriver: true,
        easing: Easing.inOut(Easing.quad),
      }),
      // Scale 0.5 → 1 (ilk %60'ta tamamlanır)
      Animated.timing(leafScaleX, {
        toValue: 1, duration: riseDur * 0.6, useNativeDriver: true,
        easing: Easing.out(Easing.quad),
      }),
      Animated.timing(leafScaleY, {
        toValue: 1, duration: riseDur * 0.6, useNativeDriver: true,
        easing: Easing.out(Easing.quad),
      }),
      Animated.sequence([
        Animated.timing(leafSway, { toValue: 35, duration: riseDur * 0.2, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(leafSway, { toValue: -28, duration: riseDur * 0.2, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(leafSway, { toValue: 18, duration: riseDur * 0.2, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(leafSway, { toValue: -8, duration: riseDur * 0.2, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(leafSway, { toValue: 0, duration: riseDur * 0.2, useNativeDriver: true, easing: Easing.out(Easing.sin) }),
      ]),
    ]).start();

    // 3-2-1 Geri sayım (aynı anda)
    setStartCountdown(3);
    setTimeout(() => {
      if (modeRef.current !== 'playing') return;
      setStartCountdown(2);
    }, 800);
    setTimeout(() => {
      if (modeRef.current !== 'playing') return;
      setStartCountdown(1);
    }, 1600);
    setTimeout(() => {
      if (modeRef.current !== 'playing') return;
      setStartCountdown(0);

      // ★ Oyun başlıyor — yaprak artık ortada
      gameStartedRef.current = true;
      posRef.current = START_Y;
      velRef.current = 0;
      leafY.setValue(START_Y);
      leafSway.setValue(0);

      timerLoopRef.current = setInterval(() => {
        timerRef.current += 1;
        setTimer(timerRef.current);
      }, 1000);

      setPhase('inhale', INHALE_DUR);
    }, 2400);

    // Yaprak sallanma (leafRot — yükselme leafSway kullanıyor, çakışma yok)
    const runSway = () => {
      const dur = 1600 + Math.random() * 400;
      const anim = Animated.sequence([
        Animated.timing(leafRot, { toValue: 1, duration: dur, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
        Animated.timing(leafRot, { toValue: -1, duration: dur, useNativeDriver: true, easing: Easing.inOut(Easing.sin) }),
      ]);
      swayAnimRef.current = anim;
      anim.start(({ finished }) => { if (finished && modeRef.current === 'playing') runSway(); });
    };
    runSway();

    // ─── Ana Oyun Döngüsü ───
    let prevDanger = 0;
    let prevVel = 0;
    let frameCount = 0;

    gameLoopRef.current = setInterval(() => {
      if (modeRef.current !== 'playing') return;
      if (!gameStartedRef.current) return;

      const phase = breathPhaseRef.current;
      if (phase === 'idle') return;

      frameCount++;

      // ─── Faz Zamanlayıcısı ───
      if (phase !== 'transition') {
        // Exhale'de timer biraz hızlı ilerler — 8sn gözükür ama ~7sn'de biter
        phaseTimerRef.current -= phase === 'exhale' ? 18.3 : 16;
        const newCountdown = Math.max(0, Math.ceil(phaseTimerRef.current / 1000));
        if (newCountdown !== phaseCountdownRef.current) {
          phaseCountdownRef.current = newCountdown;
          setPhaseCountdown(newCountdown);
        }

        // Faz bitti mi?
        if (phaseTimerRef.current <= 0) {
          // Sonraki faza geç
          if (phase === 'inhale') {
            // Geçiş → Hold
            breathPhaseRef.current = 'transition';
            setBreathPhase('transition');
            setPhaseCountdown(0);
            setTapIcons([]);
            // 1.5 saniye sonra hold başlat
            setTimeout(() => {
              if (modeRef.current === 'playing') {
                setPhase('hold', HOLD_DUR);
              }
            }, TRANSITION_DUR * 1000);
            return;
          } else if (phase === 'hold') {
            // Geçiş → Exhale
            breathPhaseRef.current = 'transition';
            setBreathPhase('transition');
            setPhaseCountdown(0);
            setHoldWarning(false);
            stopAccel();
            setTimeout(() => {
              if (modeRef.current === 'playing') {
                setPhase('exhale', EXHALE_DUR);
              }
            }, TRANSITION_DUR * 1000);
            return;
          } else if (phase === 'exhale') {
            // Döngü tamamlandı!
            cycleCountRef.current += 1;
            setCycleCount(cycleCountRef.current);
            // ses yok, sadece titreşim
            Vibration.vibrate([0, 150, 80, 150, 80, 200]);

            breathPhaseRef.current = 'transition';
            setBreathPhase('transition');
            setPhaseCountdown(0);
            setTimeout(() => {
              if (modeRef.current === 'playing') {
                setPhase('inhale', INHALE_DUR);
              }
            }, TRANSITION_DUR * 1000);
            return;
          }
        }
      }

      let vel = velRef.current;
      let pos = posRef.current;

      // ═══════════════════════════════════
      // ─── INHALE FAZI — Dokunma İkonları ───
      // ═══════════════════════════════════
      if (phase === 'inhale') {
        // Yerçekimi
        vel += GRAVITY + Math.sin(swayRef.current * 0.5) * 0.04;
        vel *= 0.985;
        vel = Math.max(-MAX_VEL, Math.min(MAX_VEL, vel));
        vel = prevVel + (vel - prevVel) * 0.75;
        prevVel = vel;
        pos += vel;

        // İkonlar sıralı: handleTapIcon içinde spawn ediliyor

        // Tavan sekme
        if (pos < CEIL_Y) {
          pos = CEIL_Y;
          vel = Math.abs(vel) * 0.15;
          if (!ceilBounceRef.current) {
            ceilBounceRef.current = true;
            Animated.sequence([
              Animated.timing(leafScaleY, { toValue: 0.8, duration: 100, useNativeDriver: true }),
              Animated.spring(leafScaleY, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }),
            ]).start(() => { ceilBounceRef.current = false; });
            Animated.sequence([
              Animated.timing(leafScaleX, { toValue: 1.15, duration: 100, useNativeDriver: true }),
              Animated.spring(leafScaleX, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }),
            ]).start();
          }
        }

        // Squash & stretch
        const absVel = Math.abs(vel);
        if (!ceilBounceRef.current) {
          let targetSX = 1;
          let targetSY = 1;
          if (absVel > 0.8) {
            targetSY = Math.min(1.15, 1 + absVel * 0.04);
            targetSX = Math.max(0.88, 1 - absVel * 0.02);
          }
          curScaleX.current += (targetSX - curScaleX.current) * 0.15;
          curScaleY.current += (targetSY - curScaleY.current) * 0.15;
          leafScaleX.setValue(curScaleX.current);
          leafScaleY.setValue(curScaleY.current);
        }

        // Yere düştü mü?
        if (pos >= GROUND_Y) {
          failGame('Yaprak yere düştü!');
          return;
        }

        // Sway
        swayRef.current += SWAY_SPEED;
        const swayAmp = 8 + Math.abs(vel) * 3;
        leafSway.setValue(Math.sin(swayRef.current) * swayAmp);

        // Tehlike seviyesi
        const danger = pos > SAFE_MAX ? Math.min(1, (pos - SAFE_MAX) / (GROUND_Y - SAFE_MAX)) : 0;
        if (Math.abs(danger - prevDanger) > 0.015) {
          prevDanger = danger;
          Animated.timing(dangerAnim, { toValue: danger, duration: 100, useNativeDriver: true }).start();
        }
      }

      // ═══════════════════════════════════
      // ─── HOLD FAZI — Jiroskop / İvmeölçer ───
      // ═══════════════════════════════════
      else if (phase === 'hold') {
        const holdCenterY = holdStartYRef.current;

        // İvmeölçer — X: sağ-sol, Y: yukarı-aşağı
        const tiltX = -accelRef.current.x;
        const tiltY = -accelRef.current.y;

        // ─── Yatay drift + ivmeölçer ───
        driftVelRef.current += driftDirRef.current * DRIFT_SPEED * 0.016;
        if (Math.random() < 0.003) driftDirRef.current *= -1;
        leafXRef.current += driftVelRef.current;
        leafXRef.current += tiltX * TILT_SENSITIVITY;
        driftVelRef.current *= 0.98;

        // ─── Dikey drift + ivmeölçer ───
        driftVelYRef.current += driftDirYRef.current * DRIFT_SPEED * 0.012;
        if (Math.random() < 0.003) driftDirYRef.current *= -1;
        leafYOffsetRef.current += driftVelYRef.current;
        leafYOffsetRef.current += tiltY * TILT_SENSITIVITY * 0.8;
        driftVelYRef.current *= 0.98;

        // Dikey pozisyon = merkez + offset
        pos = holdCenterY + leafYOffsetRef.current;

        // Sway → yatay pozisyon
        leafSway.setValue(leafXRef.current);

        // Hedef bölge kontrolü — çember, süre azaldıkça daralır
        const holdRaw = 1 - (phaseTimerRef.current / (HOLD_DUR * 1000)); // 0→1
        // İlk 2sn (%40) daralma yok, sonra daral
        const holdProg = holdRaw < 0.4 ? 0 : (holdRaw - 0.4) / 0.6;
        if (frameCount % 10 === 0) setHoldProgress(holdProg);
        const currentRadius = (HOLD_CIRCLE_MAX - (HOLD_CIRCLE_MAX - HOLD_CIRCLE_MIN) * holdProg) / 2;
        if (skipMic && assistHolding.current) {
          leafXRef.current *= 0.8;
          leafYOffsetRef.current *= 0.8;
          driftVelRef.current *= 0.7;
        }
        const dx = leafXRef.current;
        const dy = leafYOffsetRef.current; // çemberin merkezinden dikey sapma
        const dist = Math.sqrt(dx * dx + dy * dy);
        const isOutside = dist > currentRadius;

        // Çembere yaklaşınca uyarı
        const nearEdge = dist > currentRadius * 0.75;
        if (nearEdge && !isOutside) setHoldWarning(true);
        else if (!isOutside) setHoldWarning(false);

        if (isOutside) {
          holdOutsideTimerRef.current += 16;
          setHoldWarning(true);
          if (holdOutsideTimerRef.current > 500) {
            Vibration.vibrate(20);
            failGame('Çemberin dışına çıktın!');
            return;
          }
          if (holdOutsideTimerRef.current % 150 < 16) Vibration.vibrate(10);
        } else {
          holdOutsideTimerRef.current = 0;
        }

        // Squash/stretch minimal
        curScaleX.current += (1 - curScaleX.current) * 0.1;
        curScaleY.current += (1 - curScaleY.current) * 0.1;
        leafScaleX.setValue(curScaleX.current);
        leafScaleY.setValue(curScaleY.current);

        // Danger sıfırla
        if (prevDanger > 0) {
          prevDanger = 0;
          Animated.timing(dangerAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start();
        }
      }

      // ═══════════════════════════════════
      // ─── EXHALE FAZI — Mikrofona Üfle ───
      // ═══════════════════════════════════
      else if (phase === 'exhale') {
        // Yerçekimi — üfleme başlayana kadar hafif, sonra %70 (tam değil, biraz kolay)
        const exhaleElapsed = (EXHALE_DUR * 1000) - phaseTimerRef.current;
        const gravScale = exhaleStartedRef.current ? 0.7 : Math.min(0.7, exhaleElapsed / 3000);
        vel += (GRAVITY * gravScale) + Math.sin(swayRef.current * 0.5) * 0.04;

        if (micGrantedRef.current) {
          // ─── Mikrofonlu mod: Üfleme kuvveti ───
          const blow = blowRef.current;
          if (blow > 0.03) {
            const force = -0.6 - blow * 1.8;
            vel += force;
            exhaleStartedRef.current = true;
            silenceTimerRef.current = 0;
          } else {
            silenceTimerRef.current += 16;

            if (exhaleStartedRef.current && silenceTimerRef.current > 1500) {
              // 1.5sn boyunca algılanamadı → düş
              failGame('Nefesini tek seferde veremedin!');
              return;
            }
          }

          // Hiç üflemeden 6 saniye geçerse düş (hazırlanma süresi)
          if (!exhaleStartedRef.current && silenceTimerRef.current > 6000) {
            failGame('Üflemeyi bıraktın!');
            return;
          }
        } else {
          // ─── Mikrofonsuz mod: Dokunma ile yukarı kuvvet (inhale gibi) ───
          // handleTapIcon zaten vuruyor, burada sadece sessizlik fail'i devre dışı
          silenceTimerRef.current += 16;
          vel *= 0.985;

          // Hiç dokunmadan 5 saniye geçerse düş
          if (!exhaleStartedRef.current && silenceTimerRef.current > 5000) {
            failGame('Ekrana dokunmayı unuttun!');
            return;
          }
        }

        vel = Math.max(-MAX_VEL, Math.min(MAX_VEL, vel));
        vel = prevVel + (vel - prevVel) * 0.75;
        prevVel = vel;
        pos += vel;

        // Tavan
        if (pos < CEIL_Y) {
          pos = CEIL_Y;
          vel = Math.abs(vel) * 0.15;
        }

        // Squash/stretch
        const absVel = Math.abs(vel);
        if (!ceilBounceRef.current) {
          let targetSX = 1;
          let targetSY = 1;
          if (absVel > 0.8) {
            targetSY = Math.min(1.15, 1 + absVel * 0.04);
            targetSX = Math.max(0.88, 1 - absVel * 0.02);
          }
          curScaleX.current += (targetSX - curScaleX.current) * 0.15;
          curScaleY.current += (targetSY - curScaleY.current) * 0.15;
          leafScaleX.setValue(curScaleX.current);
          leafScaleY.setValue(curScaleY.current);
        }

        // Yere düştü mü?
        if (pos >= GROUND_Y) {
          failGame('Yaprak yere düştü!');
          return;
        }

        // Sway
        swayRef.current += SWAY_SPEED;
        const blowSway = blowRef.current > 0.3 ? 12 * blowRef.current : 0;
        const swayAmp = 8 + Math.abs(vel) * 3 + blowSway;
        leafSway.setValue(Math.sin(swayRef.current) * swayAmp);

        // Tehlike
        const danger = pos > SAFE_MAX ? Math.min(1, (pos - SAFE_MAX) / (GROUND_Y - SAFE_MAX)) : 0;
        if (Math.abs(danger - prevDanger) > 0.015) {
          prevDanger = danger;
          Animated.timing(dangerAnim, { toValue: danger, duration: 100, useNativeDriver: true }).start();
        }
      }

      // ═══════════════════════════════════
      // ─── TRANSITION — Yumuşak geçiş ───
      // ═══════════════════════════════════
      else if (phase === 'transition') {
        // Hafif yerçekimi, yavaşça ortaya dön
        vel *= 0.92;
        pos += vel;
        if (pos < START_Y - 30) vel += 0.1;
        if (pos > START_Y + 30) vel -= 0.1;

        // LeafX → 0'a doğru
        leafXRef.current *= 0.9;
        leafSway.setValue(leafXRef.current + Math.sin(swayRef.current) * 5);
        swayRef.current += SWAY_SPEED * 0.5;

        // Scale normalleştir
        curScaleX.current += (1 - curScaleX.current) * 0.1;
        curScaleY.current += (1 - curScaleY.current) * 0.1;
        leafScaleX.setValue(curScaleX.current);
        leafScaleY.setValue(curScaleY.current);

        // Danger sıfırla
        if (prevDanger > 0) {
          prevDanger = 0;
          Animated.timing(dangerAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start();
        }
      }

      // ─── Ortak Boundary Check — tüm fazlarda ───
      if (pos >= GROUND_Y) {
        failGame('Yaprak yere düştü!');
        return;
      }
      if (pos < CEIL_Y) {
        pos = CEIL_Y;
        vel = Math.abs(vel) * 0.15;
      }

      // Yaprak iz parçacıkları
      const absV = Math.abs(vel);
      trailTickRef.current++;
      if (absV > 1.5 && trailTickRef.current % 4 === 0) {
        const id = trailIdRef.current++;
        const px = W / 2 - 5 + (phase === 'hold' ? leafXRef.current : Math.sin(swayRef.current) * 12);
        setTrailParticles(prev => {
          const next = [...prev, { id, x: px, y: pos + 25 }];
          return next.length > 8 ? next.slice(-8) : next;
        });
      }

      velRef.current = vel;
      posRef.current = pos;
      leafY.setValue(pos);
    }, 16);
  }, [startMic, cleanup, resetGameState, setPhase, handleTapIcon, failGame, startAccel, stopAccel]);

  const goToMenu = useCallback(() => {
    cleanup();
    modeRef.current = 'menu';
    setMode('menu');
    setLeafFalling(false);
    setStartCountdown(0);
    setShowGameOver(false);
    setTrailParticles([]);
    setTapIcons([]);
    setBreathPhase('idle');
    setHoldWarning(false);
    gameStartedRef.current = false;
  }, [cleanup]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Faz rengi ve etiketi
  const PHASE_CLR = '#f5e6d3'; // krem beyazı — tüm faz yazıları
  const getPhaseInfo = () => {
    switch (breathPhase) {
      case 'inhale': return { label: 'BURUNDAN NEFES AL', color: PHASE_CLR, icon: 'touch-app' as const };
      case 'hold': return { label: 'TUT', color: PHASE_CLR, icon: 'phone-android' as const };
      case 'exhale': return { label: 'NEFES VER', color: PHASE_CLR, icon: 'mic' as const };
      case 'transition': return { label: cycleCountRef.current > 0 ? 'Harika!' : 'Hazırlan...', color: PHASE_CLR, icon: 'hourglass-empty' as const };
      default: return { label: '', color: PHASE_CLR, icon: 'air' as const };
    }
  };

  const phaseInfo = getPhaseInfo();

  // ─── Menü geçiş animasyonları ───
  const menuFadeAnim = useRef(new Animated.Value(1)).current;
  const gameScreenOpacity = useRef(new Animated.Value(0)).current;
  const skyOverlayAnim = useRef(new Animated.Value(0)).current; // gün doğuşu overlay opaklığı
  const starFadeAnim = useRef(new Animated.Value(1)).current;

  const handleStartFall = useCallback(() => {
    setLeafFalling(true);

    // İzin zaten verilmişse mikrofonu düşme animasyonu SIRASINDA hazırla: animasyon bitince
    // oyun beklemeden başlar. İzin yoksa hiçbir şey yapma (izin penceresi animasyonu bölmesin).
    warmMicRef.current = null;
    if (typeof getRecordingPermissionsAsync === 'function') {
      warmMicRef.current = (async () => {
        try {
          const { granted } = await getRecordingPermissionsAsync();
          if (!granted || !mounted.current) return false;
          await cleanup();
          return await prepareMic();
        } catch { return false; }
      })();
    }

    // Hepsi aynı anda başlasın
    Animated.parallel([
      // Menü UI fade out
      Animated.timing(menuFadeAnim, {
        toValue: 0, duration: 500, useNativeDriver: true, easing: Easing.out(Easing.quad),
      }),
      // Yıldızlar fade out
      Animated.timing(starFadeAnim, {
        toValue: 0, duration: 800, useNativeDriver: true, easing: Easing.out(Easing.quad),
      }),
      // Gün doğuşu overlay fade in
      Animated.timing(skyOverlayAnim, {
        toValue: 1, duration: 1000, useNativeDriver: true, easing: Easing.inOut(Easing.quad),
      }),
    ]).start();
  }, []);

  // İlk "Başla"da nasıl oynanacağını bir kez göster; sonrakilerde doğrudan başlar.
  const handleStartPress = useCallback(async () => {
    let seen = false;
    try { seen = (await AsyncStorage.getItem(HOWTO_SEEN_KEY)) === '1'; } catch { /* okunamazsa tekrar göster */ }
    if (!mounted.current) return;
    if (seen) handleStartFall();
    else setShowHowTo(true);
  }, [handleStartFall]);

  const confirmHowTo = useCallback(() => {
    setShowHowTo(false);
    AsyncStorage.setItem(HOWTO_SEEN_KEY, '1').catch(() => {});
    handleStartFall();
  }, [handleStartFall]);
  // Menüye dönerken sıfırla
  useEffect(() => {
    if (mode === 'menu' && !leafFalling) {
      menuFadeAnim.setValue(1);
      skyOverlayAnim.setValue(0);
      starFadeAnim.setValue(1);
      gameScreenOpacity.setValue(0);
    }
  }, [mode, leafFalling]);

  const cancelMicrophone = () => {
    setShowMicModal(false);
    setLeafFalling(false);
  };
  const microphoneDialog = (
    <AnimatedModal visible={showMicModal} onClose={cancelMicrophone}>
      <MaterialIcons name="mic-off" size={48} color={ACCENT} style={{ marginBottom: 8 }} />
      <Text style={sty.modalTitle}>Mikrofon İzni</Text>
      <Text style={sty.modalDesc}>Nefes verme aşamasında üfleyebilmek için mikrofon izni gerekir. İstersen dokunarak oynayabilirsin.</Text>
      <TouchableOpacity accessibilityRole="button" style={sty.modalBtnPrimary} onPress={() => { setShowMicModal(false); void startGame(true); }}>
        <Text style={sty.modalBtnText}>İzinsiz Oyna</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" style={sty.modalBtnSecondary} onPress={cancelMicrophone}>
        <Text style={sty.modalBtnSecText}>Vazgeç</Text>
      </TouchableOpacity>
    </AnimatedModal>
  );

  const howToDialog = (
    <AnimatedModal visible={showHowTo} onClose={() => setShowHowTo(false)}>
      <MaterialIcons name="eco" size={44} color={LEAF_CLR} style={{ marginBottom: 6 }} />
      <Text style={sty.modalTitle}>Nasıl Oynanır?</Text>
      <Text style={sty.modalDesc}>Yaprağı düşürmeden nefes döngüsünü tamamla. Her döngü 3 adımdan oluşur:</Text>
      <View style={sty.howToList}>
        <View style={sty.howToRow}>
          <View style={[sty.howToNum, { backgroundColor: 'rgba(245,230,211,0.14)' }]}><Text style={sty.howToNumText}>1</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={sty.howToHead}>Nefes Al · {INHALE_DUR} sn</Text>
            <Text style={sty.howToText}>Burnundan nefes al, aynı anda ekranda beliren rüzgâr ikonlarına dokun. Yaprak yükselir.</Text>
          </View>
        </View>
        <View style={sty.howToRow}>
          <View style={[sty.howToNum, { backgroundColor: 'rgba(250,204,21,0.14)' }]}><Text style={sty.howToNumText}>2</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={sty.howToHead}>Tut · {HOLD_DUR} sn</Text>
            <Text style={sty.howToText}>Nefesini tut, telefonu hafifçe sağa sola eğerek yaprağı yeşil bölgede dengede tut.</Text>
          </View>
        </View>
        <View style={[sty.howToRow, { marginBottom: 0 }]}>
          <View style={[sty.howToNum, { backgroundColor: 'rgba(125,211,252,0.14)' }]}><Text style={sty.howToNumText}>3</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={sty.howToHead}>Nefes Ver · {EXHALE_DUR} sn</Text>
            <Text style={sty.howToText}>Ağzından yavaşça, kesmeden üfle. Mikrofon izni vermezsen ikonlara dokunarak oynarsın.</Text>
          </View>
        </View>
      </View>
      <Text style={sty.howToTip}>İpucu: Dengeyi kaybedersen ya da nefesi kesersen yaprak düşer.</Text>
      <TouchableOpacity accessibilityRole="button" style={sty.modalBtnPrimary} onPress={confirmHowTo}>
        <Text style={sty.modalBtnText}>Anladım, başla</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" style={sty.modalBtnSecondary} onPress={() => setShowHowTo(false)}>
        <Text style={sty.modalBtnSecText}>Şimdi değil</Text>
      </TouchableOpacity>
    </AnimatedModal>
  );
  // ─── MENÜ ───
  if (mode === 'menu') {
    return (
      <SafeAreaView style={sty.safeArea} edges={['top', 'bottom']}>
        <View style={sty.menuBg}>
          {/* Gün doğuşu overlay — gradient + dağlar + zemin */}
          <Animated.View style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
            opacity: skyOverlayAnim,
          }}>
            <LinearGradient
              colors={[...SKY_COLORS]}
              locations={[0, 0.15, 0.35, 0.5, 0.7, 0.85, 1]}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            />
            <InfiniteClouds speed={30000} />
            <MountainSunriseScene />
            <View style={sty.ground} />
          </Animated.View>

          {/* Yıldızlar — fade out */}
          <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: starFadeAnim }}>
            <StarField />
            <ShootingStars />
          </Animated.View>
          {Array.from({ length: 10 }, (_, i) => <AmbientParticle key={i} delay={i * 400} />)}

          <Animated.View style={[sty.menuHeader, { opacity: menuFadeAnim }]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Geri" onPress={onBack} style={sty.backBtn}>
              <MaterialIcons name="arrow-back" size={26} color="#fff" />
            </TouchableOpacity>
            <Text accessibilityRole="header" style={sty.menuTitle}>Son Yaprak</Text>
            <View style={{ width: 40 }} />
          </Animated.View>

          {/* Yaprak + istatistik + kurallar + buton: header ile alt kenar arasında dikey ortalı */}
          <View
            style={sty.menuCenter}
            onLayout={({ nativeEvent: { layout } }) => {
              menuBlockTop.current = layout.y;
              menuLeafTop.current = layout.y + menuLeafLocalTop.current;
            }}
          >
          <View
            style={sty.menuLeafWrap}
            pointerEvents="none"
            onLayout={({ nativeEvent: { layout } }) => {
              menuLeafLocalTop.current = layout.y;
              menuLeafTop.current = menuBlockTop.current + layout.y;
            }}
          >
            <FloatingMenuLeaf falling={leafFalling} onFallDone={startGame} />
            <Animated.Text style={[sty.menuSubtitle, { opacity: menuFadeAnim }]}>
              Nefes döngüsü ile yaprağı kontrol et
            </Animated.Text>
          </View>

          <Animated.View pointerEvents={leafFalling ? 'none' : 'auto'} style={{ flexShrink: 1, opacity: menuFadeAnim }}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
              <FadeInCard delay={120} style={sty.statsRow}>
                <View style={sty.statBox}>
                  <Text style={sty.statNum}>{stats.bestCycles}</Text>
                  <TurkishUppercaseText style={sty.statLabel}>En İyi Döngü</TurkishUppercaseText>
                </View>
                <View style={sty.statBox}>
                  <Text style={sty.statNum}>{stats.totalSessions}</Text>
                  <TurkishUppercaseText style={sty.statLabel}>Seans</TurkishUppercaseText>
                </View>
                <View style={sty.statBox}>
                  <Text style={sty.statNum}>{formatTime(stats.totalBreathTime)}</Text>
                  <TurkishUppercaseText style={sty.statLabel}>Toplam</TurkishUppercaseText>
                </View>
              </FadeInCard>

              <FadeInCard delay={240}>
                <View style={sty.rulesCard}>
                  <View style={sty.phaseStep}>
                    <View style={[sty.phaseNum, { backgroundColor: 'rgba(245,230,211,0.1)' }]}>
                      <Text style={sty.phaseNumText}>1</Text>
                    </View>
                    <View style={sty.phaseLine} />
                    <View style={{ flex: 1 }}>
                      <Text style={sty.rulePhase}>Nefes Al · {INHALE_DUR}sn</Text>
                      <Text style={sty.ruleText}>Ekrandaki rüzgarlara dokun</Text>
                    </View>
                  </View>
                  <View style={sty.phaseStep}>
                    <View style={[sty.phaseNum, { backgroundColor: 'rgba(250,204,21,0.1)' }]}>
                      <Text style={sty.phaseNumText}>2</Text>
                    </View>
                    <View style={sty.phaseLine} />
                    <View style={{ flex: 1 }}>
                      <Text style={sty.rulePhase}>Tut · {HOLD_DUR}sn</Text>
                      <Text style={sty.ruleText}>Telefonu eğerek yaprağı dengede tut</Text>
                    </View>
                  </View>
                  <View style={[sty.phaseStep, { marginBottom: 0 }]}>
                    <View style={[sty.phaseNum, { backgroundColor: 'rgba(125,211,252,0.1)' }]}>
                      <Text style={sty.phaseNumText}>3</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={sty.rulePhase}>Nefes Ver · {EXHALE_DUR}sn</Text>
                      <Text style={sty.ruleText}>Mikrofona üfle, durma → düşer!</Text>
                    </View>
                  </View>
                </View>
              </FadeInCard>

              <FadeInCard delay={360}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Son Yaprak başla" style={sty.startBtn} onPress={handleStartPress} disabled={leafFalling} activeOpacity={0.8}>
                  <Text style={sty.startBtnText}>Başla</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Nasıl oynanır" style={sty.howToLink} onPress={() => setShowHowTo(true)} disabled={leafFalling} activeOpacity={0.7}>
                  <MaterialIcons name="help-outline" size={16} color="#94a3b8" />
                  <Text style={sty.howToLinkText}>Nasıl oynanır?</Text>
                </TouchableOpacity>
              </FadeInCard>
            </ScrollView>
          </Animated.View>
          </View>

          {microphoneDialog}
          {howToDialog}
        </View>
      </SafeAreaView>
    );
  }

  // ─── OYUN EKRANI ───
  return (
    <SafeAreaView style={sty.safeArea} edges={["top"]}>
      <Animated.View style={[sty.gameBg, { opacity: gameScreenOpacity }]}>
        {/* Gökyüzü gradient */}
        <LinearGradient
          colors={[...SKY_COLORS]}
          locations={[0, 0.15, 0.35, 0.5, 0.7, 0.85, 1]}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />

        {/* Sonsuz kayan bulutlar */}
        <InfiniteClouds speed={30000} />

        {/* Dağ manzarası + güneş doğuşu */}
        <MountainSunriseScene />

        {/* Zemin */}
        <View style={sty.ground} />

        {/* Tehlike ışıması */}
        <DangerEdgeGlow dangerAnim={dangerAnim} />

        {/* Hold fazı hedef bölge */}
        <HoldTargetZone visible={breathPhase === 'hold'} warning={holdWarning} progress={holdProgress} centerY={holdStartYRef.current} />

        {/* Yaprak */}
        <Leaf y={leafY} rotation={leafRot} swayX={leafSway} scaleX={leafScaleX} scaleY={leafScaleY} dangerAnim={dangerAnim} />

        {/* İz parçacıkları */}
        {trailParticles.map(tp => (
          <TrailParticle key={tp.id} x={tp.x} y={tp.y} delay={0}
            onDone={() => setTrailParticles(prev => prev.filter(p => p.id !== tp.id))} />
        ))}

        {/* Üfleme rüzgar parçacıkları */}
        {breathPhase === 'exhale' && isBlowing && Array.from({ length: 5 }, (_, i) => (
          <WindParticle key={`w${windBatch}-${i}`} startDelay={i * 60} />
        ))}

        {/* Inhale + mikrofonsuz exhale fazı — dokunma ikonları */}
        {(breathPhase === 'inhale' || (breathPhase === 'exhale' && !micGrantedRef.current)) && tapIcons.map(icon => (
          <TapWindIconView key={icon.id} icon={icon} onTap={handleTapIcon} />
        ))}

        {/* HUD */}
        <View style={sty.hud}>
          <TouchableOpacity onPress={goToMenu} style={sty.hudBackBtn}>
            <MaterialIcons name="close" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={{ alignItems: 'center' }}>
            <Text style={sty.timerText}>{formatTime(timer)}</Text>
            {cycleCount > 0 && (
              <Text style={sty.cycleText}>Döngü: {cycleCount}</Text>
            )}
          </View>
          <View style={sty.micIndicator}>
            <MaterialIcons
              name={breathPhase === 'exhale' ? (isBlowing ? 'mic' : 'mic-none') : phaseInfo.icon}
              size={18}
              color={phaseInfo.color}
            />
          </View>
        </View>

        {/* 3-2-1 Geri Sayım */}
        {startCountdown > 0 && (
          <View style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
            alignItems: 'center', justifyContent: 'center', zIndex: 50,
          }} pointerEvents="none">
            <Text style={{
              fontSize: 120, fontWeight: '900', color: 'rgba(255,255,255,0.9)',
              textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 4 },
              textShadowRadius: 12,
            }}>
              {startCountdown}
            </Text>
            <Text style={{
              fontSize: 16, fontWeight: '600', color: 'rgba(245,230,211,0.7)',
              marginTop: -8,
            }}>
              Hazırlan...
            </Text>
          </View>
        )}

        {/* Faz etiketi */}
        <PhaseBanner
          label={phaseInfo.label}
          color={phaseInfo.color}
          visible={breathPhase !== 'idle'}
        />

        {/* Geri sayım */}
        <CountdownDisplay
          seconds={phaseCountdown}
          phase={breathPhase}
          color={phaseInfo.color}
        />

        {/* Faz talimatı (alt kısımda) */}
        {breathPhase !== 'idle' && breathPhase !== 'transition' && (
          <View style={sty.phaseHint} pointerEvents="box-none">
            <Text style={[sty.phaseHintText, { color: phaseInfo.color }]}>
              {breathPhase === 'inhale' && 'Rüzgar ikonlarına dokunarak yaprağı yükselt'}
              {breathPhase === 'hold' && (touchMode ? 'Dengele düğmesine basılı tut' : 'Telefonu eğerek yaprağı çemberde tut')}
              {breathPhase === 'exhale' && (micGrantedRef.current ? 'Ağızdan yavaşça üfle, durma!' : 'Rüzgar ikonlarına dokunarak yaprağı tut')}
            </Text>
            {touchMode && breathPhase === 'hold' && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Yaprağı dengele, basılı tut" onPressIn={() => { assistHolding.current = true; }} onPressOut={() => { assistHolding.current = false; }} style={[sty.modeButton, { minWidth: 180, marginTop: 10, backgroundColor: '#A34A38' }]}><Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Basılı tut · Dengele</Text></TouchableOpacity>}
          </View>
        )}
      </Animated.View>

      {/* Game Over */}
      <AnimatedModal visible={showGameOver}>
        <MaterialIcons name="eco" size={48} color="#ef4444" style={{ marginBottom: 8, opacity: 0.8 }} />
        <Text style={sty.modalTitle}>Yaprak Düştü!</Text>
        <Text style={sty.modalDesc}>{failReason}</Text>
        <View style={sty.goStatsRow}>
          <View style={sty.goStatBox}>
            <Text style={sty.goStatNum}>{cycleCount}</Text>
            <TurkishUppercaseText style={sty.goStatLabel}>Döngü</TurkishUppercaseText>
          </View>
          <View style={sty.goStatBox}>
            <Text style={sty.goStatNum}>{formatTime(timer)}</Text>
            <TurkishUppercaseText style={sty.goStatLabel}>Süre</TurkishUppercaseText>
          </View>
        </View>
        {cycleCount > 0 && cycleCount >= stats.bestCycles && (
          <View style={sty.recordBanner}>
            <MaterialIcons name="star" size={18} color="#fbbf24" />
            <Text style={sty.recordText}>Yeni rekor! {cycleCount} döngü</Text>
          </View>
        )}
        <TouchableOpacity style={sty.modalBtnPrimary} onPress={() => { setShowGameOver(false); startGame(touchMode); }}>
          <MaterialIcons name="replay" size={20} color="#fff" />
          <Text style={sty.modalBtnText}>  Tekrar Dene</Text>
        </TouchableOpacity>
        <TouchableOpacity style={sty.modalBtnMenu} onPress={goToMenu} activeOpacity={0.7}>
          <Text style={sty.modalBtnMenuText}>Menüye Dön</Text>
        </TouchableOpacity>
      </AnimatedModal>

      {microphoneDialog}
    </SafeAreaView>
  );
}

// ─── Stiller ───
const sty = StyleSheet.create({
  modeButton: { flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  menuBg: { flex: 1, backgroundColor: BG_TOP, paddingHorizontal: 20 },
  menuHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  menuTitle: { fontSize: 24, fontWeight: '900', color: '#fff', letterSpacing: 1 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  menuCenter: { flex: 1, justifyContent: 'center', paddingBottom: 60 },
  menuLeafWrap: { alignItems: 'center', marginTop: 16, marginBottom: 16, zIndex: 1 },
  menuSubtitle: { color: '#94a3b8', fontSize: 14, marginTop: 12, fontWeight: '500' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16, gap: 8 },
  statBox: { flex: 1, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 16, paddingVertical: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  statNum: { fontSize: 20, fontWeight: '900', color: '#fff' },
  statLabel: { fontSize: 9, color: '#64748b', marginTop: 3, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  rulesCard: { backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 18, padding: 18, marginBottom: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  phaseStep: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, gap: 14, marginBottom: 16 },
  phaseNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center' as const, justifyContent: 'center' as const, marginTop: 1 },
  phaseNumText: { fontSize: 13, fontWeight: '800' as const, color: '#f5e6d3' },
  phaseLine: { position: 'absolute' as const, left: 13, top: 30, width: 1.5, height: 24, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 1 },
  rulePhase: { fontSize: 13, color: '#f5e6d3', fontWeight: '700', marginBottom: 3 },
  ruleText: { fontSize: 11.5, color: '#94a3b8', lineHeight: 16 },
  startBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: LEAF_CLR, paddingVertical: 16, borderRadius: 16, gap: 8, shadowColor: LEAF_CLR, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 14, elevation: 5 },
  startBtnText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  // Oyun
  gameBg: { flex: 1, backgroundColor: SKY_COLORS[0] },
  ground: { position: 'absolute', bottom: 0, left: 0, right: 0, height: H - VISUAL_GROUND_Y + 30, backgroundColor: '#102530' },
  // HUD
  hud: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 6, zIndex: 50 },
  hudBackBtn: { width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  timerText: { fontSize: 24, fontWeight: '900', color: '#fff', fontVariant: ['tabular-nums'], textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6 },
  cycleText: { fontSize: 11, fontWeight: '700', color: '#94a3b8', marginTop: 1 },
  micIndicator: { width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  // Faz talimatı
  phaseHint: { position: 'absolute', bottom: H - GROUND_Y + 40, left: 0, right: 0, alignItems: 'center' },
  phaseHintText: { fontSize: 13, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  // Modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.28)", justifyContent: "flex-end", alignItems: "stretch" ,
    padding: 0, paddingHorizontal: 0, paddingBottom: 0,
  },
  modalCard: { backgroundColor: '#1a1932', borderRadius: 0, padding: 30, alignItems: 'center', width: "100%", maxWidth: 560, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' ,
    maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  howToList: { width: '100%', marginBottom: 12 },
  howToRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 },
  howToNum: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  howToNumText: { color: '#f5e6d3', fontSize: 14, fontWeight: '800' },
  howToHead: { color: '#fff', fontSize: 14, fontWeight: '800', marginBottom: 2 },
  howToText: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  howToTip: { color: '#fbbf24', fontSize: 12, lineHeight: 18, textAlign: 'center', marginBottom: 16 },
  howToLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14 },
  howToLinkText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },  modalTitle: { fontSize: 22, fontWeight: '900', color: '#fff', marginBottom: 6 },
  modalDesc: { fontSize: 14, color: '#94a3b8', textAlign: 'center', lineHeight: 22, marginBottom: 14 },
  modalBtnPrimary: { flexDirection: 'row', alignItems: 'center', backgroundColor: LEAF_CLR, paddingVertical: 14, paddingHorizontal: 24, borderRadius: 14, width: '100%', justifyContent: 'center', marginBottom: 8 },
  modalBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  modalBtnSecondary: { paddingVertical: 10 },
  modalBtnSecText: { color: '#64748b', fontSize: 14, fontWeight: '600' },
  modalBtnMenu: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: '100%', paddingVertical: 13, borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(148,163,184,0.25)', backgroundColor: 'rgba(148,163,184,0.06)', gap: 8, marginTop: 4 },
  modalBtnMenuText: { color: '#94a3b8', fontSize: 15, fontWeight: '700' },
  recordBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(251,191,36,0.1)', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, marginBottom: 14, gap: 6, borderWidth: 1, borderColor: 'rgba(251,191,36,0.15)' },
  recordText: { color: '#fbbf24', fontSize: 13, fontWeight: '700' },
  goStatsRow: { flexDirection: 'row', gap: 16, marginBottom: 14 },
  goStatBox: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  goStatNum: { fontSize: 22, fontWeight: '900', color: '#fff' },
  goStatLabel: { fontSize: 10, color: '#64748b', marginTop: 2, fontWeight: '600', textTransform: 'uppercase' },
});
