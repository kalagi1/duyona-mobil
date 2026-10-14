import "react-native-gesture-handler";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Ionicons,
  MaterialCommunityIcons,
  MaterialIcons,
} from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Easing,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import RoomCoverArt from "./src/lib/roomCoverPresets";
import RootNavigator from "./_navigation/RootNavigator";

const FIRST_OPEN_KEY = "@duyona_first_open_completed";
const { width: W, height: H } = Dimensions.get("window");
const PRIMARY = "#a34a38";
const BG = "#f8f6f6";
const gentle = Easing.bezier(0.25, 0.1, 0.25, 1);
const breathe = Easing.bezier(0.37, 0, 0.63, 1);

function AnimatedSlideContent({ isActive, children }: { isActive: boolean; children: React.ReactNode }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;
  const scaleAnim = useRef(new Animated.Value(0.96)).current;

  useEffect(() => {
    if (!isActive) return;

    fadeAnim.setValue(0);
    slideAnim.setValue(24);
    scaleAnim.setValue(0.96);

    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 800, useNativeDriver: true, easing: gentle }),
      Animated.timing(slideAnim, { toValue: 0, duration: 900, useNativeDriver: true, easing: gentle }),
      Animated.timing(scaleAnim, { toValue: 1, duration: 900, useNativeDriver: true, easing: gentle }),
    ]).start();
  }, [fadeAnim, isActive, scaleAnim, slideAnim]);

  return (
    <Animated.View style={{ flex: 1, opacity: fadeAnim, transform: [{ translateY: slideAnim }, { scale: scaleAnim }] }}>
      {children}
    </Animated.View>
  );
}

function AnimatedTextSection({
  isActive,
  title,
  desc,
}: {
  isActive: boolean;
  title: string;
  desc: string;
}) {
  const titleFade = useRef(new Animated.Value(0)).current;
  const titleSlide = useRef(new Animated.Value(16)).current;
  const descFade = useRef(new Animated.Value(0)).current;
  const descSlide = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    if (!isActive) return;

    titleFade.setValue(0);
    titleSlide.setValue(16);
    descFade.setValue(0);
    descSlide.setValue(12);

    Animated.sequence([
      Animated.delay(400),
      Animated.parallel([
        Animated.timing(titleFade, { toValue: 1, duration: 700, useNativeDriver: true, easing: gentle }),
        Animated.timing(titleSlide, { toValue: 0, duration: 700, useNativeDriver: true, easing: gentle }),
      ]),
    ]).start();

    Animated.sequence([
      Animated.delay(650),
      Animated.parallel([
        Animated.timing(descFade, { toValue: 1, duration: 700, useNativeDriver: true, easing: gentle }),
        Animated.timing(descSlide, { toValue: 0, duration: 700, useNativeDriver: true, easing: gentle }),
      ]),
    ]).start();
  }, [descFade, descSlide, isActive, titleFade, titleSlide]);

  return (
    <View style={styles.textSection}>
      <Animated.Text style={[styles.title, { opacity: titleFade, transform: [{ translateY: titleSlide }] }]}>
        {title.split(/(Duyona)/).map((part, index) =>
          part === "Duyona" ? (
            <Text key={index} style={styles.titleBrand}>
              {part}
            </Text>
          ) : (
            part
          ),
        )}
      </Animated.Text>
      <Animated.Text style={[styles.desc, { opacity: descFade, transform: [{ translateY: descSlide }] }]}>
        {desc}
      </Animated.Text>
    </View>
  );
}

function AnimDot({ active }: { active: boolean }) {
  const widthAnim = useRef(new Animated.Value(active ? 24 : 7)).current;
  const opacityAnim = useRef(new Animated.Value(active ? 1 : 0.25)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(widthAnim, { toValue: active ? 24 : 7, duration: 500, useNativeDriver: false, easing: gentle }),
      Animated.timing(opacityAnim, { toValue: active ? 1 : 0.25, duration: 500, useNativeDriver: false, easing: gentle }),
    ]).start();
  }, [active, opacityAnim, widthAnim]);

  return <Animated.View style={{ height: 7, borderRadius: 99, backgroundColor: PRIMARY, width: widthAnim, opacity: opacityAnim }} />;
}

function Slide1({ isActive }: { isActive: boolean }) {
  const card1 = useRef(new Animated.Value(0)).current;
  const card2 = useRef(new Animated.Value(0)).current;
  const card3 = useRef(new Animated.Value(0)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isActive) {
      floatAnim.setValue(0);
      return;
    }

    card1.setValue(0);
    card2.setValue(0);
    card3.setValue(0);

    Animated.stagger(220, [
      Animated.timing(card1, { toValue: 1, duration: 700, useNativeDriver: true, easing: gentle }),
      Animated.timing(card2, { toValue: 1, duration: 700, useNativeDriver: true, easing: gentle }),
      Animated.timing(card3, { toValue: 1, duration: 700, useNativeDriver: true, easing: gentle }),
    ]).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: 1, duration: 2500, useNativeDriver: true, easing: breathe }),
        Animated.timing(floatAnim, { toValue: 0, duration: 2500, useNativeDriver: true, easing: breathe }),
      ])
    ).start();
  }, [card1, card2, card3, floatAnim, isActive]);

  const cardStyle = (anim: Animated.Value, baseStyle: any) => ({
    ...baseStyle,
    opacity: anim,
    transform: [
      ...(baseStyle.transform || []),
      {
        translateY: Animated.add(
          anim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }),
          floatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -4] })
        ),
      },
      { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
    ],
  });

  return (
    <View style={styles.cardsWrapper}>
      <Animated.View style={[styles.card, cardStyle(card1, { transform: [{ rotate: "-1deg" }, { translateY: 6 }], opacity: 0.85 })]}>
        <View style={styles.cardRowSmall}>
          <View style={styles.avatarSm}>
            <MaterialIcons name="people" size={14} color={PRIMARY} />
          </View>
          <Text style={styles.cardSmallTitle}>Topluluk</Text>
        </View>
        <Text style={styles.cardBodyText}>Yalnız değilsin, buradayız.</Text>
      </Animated.View>
      <Animated.View style={[styles.card, styles.cardCenter, cardStyle(card2, { transform: [{ scale: 1.03 }] })]}>
        <View style={styles.cardRow}>
          <View style={styles.avatarLg}>
            <MaterialIcons name="favorite" size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Nasıl hissediyorsun?</Text>
            <Text style={styles.cardSubtitle}>Bugün kendine bak</Text>
          </View>
        </View>
        <Text style={styles.cardBodyText}>Duygularını paylaş, destek al, yalnız hissetme.</Text>
        <View style={styles.iconRow}>
          <View style={styles.iconChip}>
            <MaterialIcons name="chat-bubble-outline" size={14} color={PRIMARY} />
            <Text style={styles.iconChipText}>Paylaş</Text>
          </View>
          <View style={styles.iconChip}>
            <MaterialIcons name="favorite-border" size={14} color={PRIMARY} />
            <Text style={styles.iconChipText}>Destek</Text>
          </View>
        </View>
      </Animated.View>
      <Animated.View style={[styles.card, cardStyle(card3, { transform: [{ rotate: "2deg" }, { translateY: -4 }], opacity: 0.7 })]}>
        <View style={styles.cardRowSmall}>
          <View style={styles.avatarSm}>
            <MaterialIcons name="star" size={14} color={PRIMARY} />
          </View>
          <Text style={styles.cardSmallTitle}>Kendini Keşfet</Text>
        </View>
        <Text style={styles.cardBodyText}>İlerlemeni düzenli olarak takip et.</Text>
      </Animated.View>
    </View>
  );
}

const S2_PARTS = [
  { id: 1, name: "Elif", color: "#8b5cf6" },
  { id: 2, name: "Mert", color: "#3b82f6" },
  { id: 3, name: "Zeynep", color: "#ec4899" },
  { id: 4, name: "Can", color: "#f97316" },
];

const S2_TAGS = ["Anksiyete", "Destek"];

function Slide2({ isActive }: { isActive: boolean }) {
  const cardAnim = useRef(new Animated.Value(0)).current;
  const partAnims = useRef(S2_PARTS.map(() => new Animated.Value(0))).current;
  const fillAnim = useRef(new Animated.Value(0)).current;
  const joinPulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!isActive) {
      joinPulse.setValue(1);
      return;
    }

    cardAnim.setValue(0);
    partAnims.forEach((a) => a.setValue(0));
    fillAnim.setValue(0);

    Animated.timing(cardAnim, { toValue: 1, duration: 800, useNativeDriver: true, easing: gentle }).start();
    Animated.sequence([
      Animated.delay(450),
      Animated.stagger(
        140,
        partAnims.map((a) => Animated.timing(a, { toValue: 1, duration: 550, useNativeDriver: true, easing: gentle }))
      ),
    ]).start();
    Animated.sequence([
      Animated.delay(800),
      Animated.timing(fillAnim, { toValue: 1, duration: 900, useNativeDriver: false, easing: gentle }),
    ]).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(joinPulse, { toValue: 1.03, duration: 1200, useNativeDriver: true, easing: breathe }),
        Animated.timing(joinPulse, { toValue: 1, duration: 1200, useNativeDriver: true, easing: breathe }),
      ])
    ).start();
  }, [cardAnim, fillAnim, isActive, joinPulse, partAnims]);

  return (
    <View style={{ flex: 1, marginHorizontal: 24, justifyContent: "center", paddingTop: Math.round(H * 0.03) }}>
      <Animated.View
        style={{
          opacity: cardAnim,
          transform: [
            { translateY: cardAnim.interpolate({ inputRange: [0, 1], outputRange: [50, 0] }) },
            { scale: cardAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
          ],
          backgroundColor: "#fff",
          borderRadius: 24,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: "#F0E7E3",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.1,
          shadowRadius: 20,
          elevation: 8,
        }}
      >
        {/* Hero - hazir kapak gorseli (Sahil) */}
        <View style={{ height: 120, overflow: "hidden" }}>
          <RoomCoverArt
            presetKey="sahil"
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          />
        </View>

        {/* Katilimci avatarlari - hero/govde sinirinda, kartin cocugu (kirpilmasin) */}
        <View style={{ position: "absolute", left: 16, top: 104, flexDirection: "row", alignItems: "center", zIndex: 3 }}>
          {S2_PARTS.map((p, i) => (
            <Animated.View
              key={p.id}
              style={{
                opacity: partAnims[i],
                transform: [{ scale: partAnims[i].interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: p.color,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 2,
                borderColor: "#fff",
                marginLeft: i === 0 ? 0 : -9,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: "800", color: "#fff" }}>{p.name[0]}</Text>
            </Animated.View>
          ))}
          <Animated.View
            style={{
              opacity: partAnims[partAnims.length - 1],
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: "#E7DAD5",
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 2,
              borderColor: "#fff",
              marginLeft: -9,
            }}
          >
            <Text style={{ fontSize: 10, fontWeight: "800", color: PRIMARY }}>+5</Text>
          </Animated.View>
        </View>

        {/* Govde */}
        <View style={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 16 }}>
          <Text style={{ fontSize: 17, fontWeight: "800", color: "#1F2430" }}>Kaygıyla Baş Etme</Text>
          <Text style={{ fontSize: 12.5, color: "#8A8F9C", lineHeight: 18, marginTop: 4 }}>
            Kaygını anlamakla başla; onu yönetmenin yollarını birlikte keşfet.
          </Text>

          {/* Kapasite cubugu */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
            <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: "#EFE6E2", overflow: "hidden" }}>
              <Animated.View
                style={{
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: "#22C55E",
                  width: fillAnim.interpolate({ inputRange: [0, 1], outputRange: ["8%", "60%"] }),
                }}
              />
            </View>
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#8A8F9C" }}>9/15</Text>
          </View>

          {/* Masa yoneticisi + etiketler */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: "#8b5cf6", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 9, fontWeight: "800", color: "#fff" }}>E</Text>
            </View>
            <Text style={{ fontSize: 12, fontWeight: "600", color: "#5B4A44" }}>Psk. Elif</Text>
            <View style={{ flexDirection: "row", gap: 6, marginLeft: 2 }}>
              {S2_TAGS.map((t) => (
                <View key={t} style={{ backgroundColor: `${PRIMARY}12`, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Text style={{ fontSize: 9.5, fontWeight: "700", color: PRIMARY }}>#{t}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Katil butonu */}
          <Animated.View style={{ marginTop: 16, transform: [{ scale: joinPulse }] }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: PRIMARY, borderRadius: 14, paddingVertical: 12 }}>
              <MaterialIcons name="mic" size={16} color="#fff" />
              <Text style={{ fontSize: 14, fontWeight: "800", color: "#fff" }}>Odaya Katıl</Text>
            </View>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

const S3_ROWS = [
  { set: "mci" as const, icon: "leaf", label: "Son Yaprak", sub: "Nefes egzersizi", color: "#22C55E" },
  { set: "mci" as const, icon: "snake", label: "Yılan", sub: "Zihnini boşalt", color: "#8B5CF6" },
  { set: "ion" as const, icon: "apps-outline", label: "2048", sub: "Sayı bulmacası", color: "#F59E0B" },
  { set: "ion" as const, icon: "grid-outline", label: "Sudoku", sub: "Klasik bulmaca", color: "#0EA5E9" },
  { set: "mi" as const, icon: "self-improvement", label: "Ruh Hâli", sub: "Günlük takip", color: "#EC4899" },
];

function S3RowIcon({ set, name, color }: { set: string; name: string; color: string }) {
  if (set === "mci") return <MaterialCommunityIcons name={name as any} size={19} color={color} />;
  if (set === "ion") return <Ionicons name={name as any} size={18} color={color} />;
  return <MaterialIcons name={name as any} size={19} color={color} />;
}

function Slide3({ isActive }: { isActive: boolean }) {
  const phoneAnim = useRef(new Animated.Value(0)).current;
  const rowAnims = useRef(S3_ROWS.map(() => new Animated.Value(0))).current;
  const float = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isActive) {
      float.setValue(0);
      return;
    }

    phoneAnim.setValue(0);
    rowAnims.forEach((a) => a.setValue(0));

    Animated.timing(phoneAnim, { toValue: 1, duration: 800, useNativeDriver: true, easing: gentle }).start();
    Animated.sequence([
      Animated.delay(420),
      Animated.stagger(
        110,
        rowAnims.map((a) => Animated.timing(a, { toValue: 1, duration: 500, useNativeDriver: true, easing: gentle }))
      ),
    ]).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 2600, useNativeDriver: true, easing: breathe }),
        Animated.timing(float, { toValue: 0, duration: 2600, useNativeDriver: true, easing: breathe }),
      ])
    ).start();
  }, [float, isActive, phoneAnim, rowAnims]);

  return (
    <View style={{ flex: 1, marginHorizontal: 24, justifyContent: "center", paddingTop: Math.round(H * 0.03) }}>
      <Animated.View
        style={{
          alignSelf: "center",
          width: Math.min(260, W - 96),
          opacity: phoneAnim,
          transform: [
            { translateY: Animated.add(
              phoneAnim.interpolate({ inputRange: [0, 1], outputRange: [50, 0] }),
              float.interpolate({ inputRange: [0, 1], outputRange: [0, -6] })
            ) },
            { scale: phoneAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
          ],
          backgroundColor: "#111827",
          borderRadius: 34,
          padding: 8,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 14 },
          shadowOpacity: 0.22,
          shadowRadius: 26,
          elevation: 12,
        }}
      >
        <View style={{ backgroundColor: BG, borderRadius: 27, overflow: "hidden", paddingBottom: 10 }}>
          {/* Centik */}
          <View style={{ alignItems: "center", paddingTop: 8, paddingBottom: 4 }}>
            <View style={{ width: 54, height: 5, borderRadius: 3, backgroundColor: "#D8CFCB" }} />
          </View>

          {/* Baslik */}
          <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12 }}>
            <Text style={{ fontSize: 10, fontWeight: "800", color: PRIMARY, letterSpacing: 0.8 }}>PROFİL</Text>
            <Text style={{ fontSize: 16, fontWeight: "800", color: "#1F2430", marginTop: 2 }}>Oyunlar ve Araçlar</Text>
          </View>

          {/* Satirlar */}
          {S3_ROWS.map((r, i) => (
            <Animated.View
              key={r.label}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 16,
                paddingVertical: 10,
                opacity: rowAnims[i],
                transform: [{ translateX: rowAnims[i].interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
              }}
            >
              <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: `${r.color}18`, alignItems: "center", justifyContent: "center" }}>
                <S3RowIcon set={r.set} name={r.icon} color={r.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, fontWeight: "700", color: "#1F2430" }}>{r.label}</Text>
                <Text style={{ fontSize: 10.5, color: "#9AA0AC", marginTop: 1 }}>{r.sub}</Text>
              </View>
              <MaterialIcons name="chevron-right" size={20} color="#C7CDD6" />
            </Animated.View>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

const SLIDES = [
  {
    title: "Duyona'ya Hoş Geldin",
    desc: "Kendini ifade edebileceğin, destek bulabileceğin ve yalnız olmadığını hissedebileceğin bir topluluk.",
  },
  {
    title: "Grup Sohbet Odaları",
    desc: "Psikoloji eğitimi almış masa yöneticileri eşliğinde, benzer deneyimler yaşayan insanlarla güvenli ve destekleyici grup sohbetlerine katılın.",
  },
  {
    title: "Kendine İyi Bak",
    desc: "Nefes egzersizleri, rahatlatıcı oyunlar ve ruh hâli günlüğü profilinde seni bekliyor.",
  },
];

function FirstOpenOnboarding({ onFinish }: { onFinish: () => void }) {
  const scrollRef = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const btnScale = useRef(new Animated.Value(1)).current;

  const goTo = (target: number) => {
    if (target < 0 || target >= SLIDES.length) return;
    scrollRef.current?.scrollTo({ x: target * W, animated: true });
    setPage(target);
  };

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const newPage = Math.round(e.nativeEvent.contentOffset.x / W);
    setPage(newPage);
  };

  const complete = async () => {
    await AsyncStorage.setItem(FIRST_OPEN_KEY, "true");
    onFinish();
  };

  const onBtnPressIn = () => {
    Animated.timing(btnScale, { toValue: 0.97, duration: 150, useNativeDriver: true, easing: gentle }).start();
  };

  const onBtnPressOut = () => {
    Animated.timing(btnScale, { toValue: 1, duration: 300, useNativeDriver: true, easing: gentle }).start();
  };

  const slideComponents = [
    <Slide1 key="s1" isActive={page === 0} />,
    <Slide2 key="s2" isActive={page === 1} />,
    <Slide3 key="s3" isActive={page === 2} />,
  ];

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <StatusBar style="dark" backgroundColor={BG} translucent={false} />

      <View style={[styles.header, page === 0 && { marginTop: 4.5 }]}>
        <View style={styles.headerLeft}>
          {page === 0 ? (
            <Image source={require("../assets/images/duyona-logo.png")} style={styles.logoImage} />
          ) : (
            <TouchableOpacity style={styles.backBtn} onPress={() => goTo(page - 1)}>
              <MaterialIcons name="arrow-back" size={22} color="#0f172a" />
            </TouchableOpacity>
          )}
        </View>
        <Text numberOfLines={1} style={styles.logoText}>
          Duyona
        </Text>
        <View style={styles.headerRight} />
      </View>

      <View style={[styles.dotsRow, page === 0 && { marginTop: 5 }]}>
        {SLIDES.map((_, i) => (
          <AnimDot key={i} active={i === page} />
        ))}
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScrollEnd}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
      >
        {SLIDES.map((slide, i) => (
          <View key={i} style={[styles.slide, { width: W }]}>
            <AnimatedSlideContent isActive={page === i}>{slideComponents[i]}</AnimatedSlideContent>
            <AnimatedTextSection isActive={page === i} title={slide.title} desc={slide.desc} />
          </View>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        <Animated.View style={{ transform: [{ scale: btnScale }] }}>
          <TouchableOpacity
            style={styles.primaryBtn}
            activeOpacity={0.85}
            onPressIn={onBtnPressIn}
            onPressOut={onBtnPressOut}
            onPress={() => {
              if (page < SLIDES.length - 1) {
                goTo(page + 1);
                return;
              }
              complete();
            }}
          >
            <Text style={styles.primaryBtnText}>{page === SLIDES.length - 1 ? "Başla" : "Devam Et"}</Text>
          </TouchableOpacity>
        </Animated.View>

        <TouchableOpacity style={[styles.skipBtn, { opacity: page === SLIDES.length - 1 ? 0 : 1 }]} onPress={complete} disabled={page === SLIDES.length - 1}>
          <Text style={styles.skipBtnText}>Atla</Text>
        </TouchableOpacity>

        <Text style={styles.disclaimerText}>
          Duyona bir kriz veya acil müdahale hizmeti değildir ve profesyonel
          psikolojik/tıbbi yardımın yerine geçmez. Acil bir durumda 112 veya
          183'ü ara.
        </Text>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    const loadFirstOpenState = async () => {
      try {
        const done = await AsyncStorage.getItem(FIRST_OPEN_KEY);
        setShowOnboarding(done !== "true");
      } finally {
        setLoading(false);
      }
    };

    loadFirstOpenState();
  }, []);

  if (loading) {
    return null;
  }

  if (showOnboarding) {
    return <FirstOpenOnboarding onFinish={() => setShowOnboarding(false)} />;
  }

  return <RootNavigator />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  headerLeft: { width: 60, alignItems: "flex-start", justifyContent: "center" },
  headerRight: { width: 60, alignItems: "flex-end", justifyContent: "center" },
  backBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  logoImage: { width: 36, height: 20, resizeMode: "contain", tintColor: PRIMARY },
  logoText: {
    flex: 1,
    textAlign: "center",
    fontSize: 20,
    lineHeight: 28,
    includeFontPadding: false,
    fontFamily: "TanPearl",
    color: "#0f172a",
  },
  dotsRow: { flexDirection: "row", justifyContent: "center", gap: 8, paddingVertical: 8 },
  slide: { flex: 1 },
  cardsWrapper: {
    marginHorizontal: 24,
    marginTop: Math.round(H * 0.03),
    backgroundColor: "rgba(181,83,64,0.07)",
    borderRadius: 32,
    padding: H < 700 ? 12 : 16,
    gap: H < 700 ? 4 : 6,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(181,83,64,0.08)",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: H < 700 ? 12 : 16,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  cardCenter: {
    zIndex: 10,
    borderWidth: 1,
    borderColor: "rgba(181,83,64,0.12)",
    shadowOpacity: 0.1,
    elevation: 5,
  },
  cardRowSmall: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  avatarSm: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: `${PRIMARY}22`,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarLg: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  cardSmallTitle: { fontSize: 12, fontWeight: "700", color: PRIMARY },
  cardTitle: { fontSize: 14, fontWeight: "800", color: "#0f172a" },
  cardSubtitle: { fontSize: 12, fontWeight: "500", color: "#64748b", marginTop: 2 },
  cardBodyText: { fontSize: 13, fontWeight: "500", color: "#475569", lineHeight: 20 },
  iconRow: { flexDirection: "row", alignItems: "center", marginTop: 12, gap: 8 },
  iconChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: `${PRIMARY}12`,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  iconChipText: { fontSize: 12, fontWeight: "600", color: PRIMARY },
  expertWrapper: {
    flex: 1,
    marginHorizontal: 24,
    marginTop: Math.round(H * 0.04),
    justifyContent: "center",
  },
  expertCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    shadowColor: PRIMARY,
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 6,
    borderWidth: 1,
    borderColor: `${PRIMARY}10`,
    overflow: "hidden",
  },
  expertTop: { alignItems: "center", paddingVertical: 24, paddingHorizontal: 20 },
  expertAvatarWrap: { position: "relative", marginBottom: 12, alignItems: "center", justifyContent: "center" },
  expertAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: `${PRIMARY}CC`,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: `${PRIMARY}20`,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  onlineDot: {
    position: "absolute",
    bottom: 4,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#22c55e",
    borderWidth: 3,
    borderColor: "#fff",
  },
  expertName: { fontSize: 22, fontWeight: "800", color: "#0f172a", marginBottom: 4 },
  expertRole: { fontSize: 14, fontWeight: "600", color: PRIMARY, marginBottom: 14 },
  profileBtn: { paddingHorizontal: 24, paddingVertical: 8, backgroundColor: `${PRIMARY}15`, borderRadius: 99 },
  profileBtnText: { fontSize: 13, fontWeight: "700", color: PRIMARY },
  statsRow: { flexDirection: "row", borderTopWidth: 1, borderTopColor: `${PRIMARY}08` },
  statItem: { flex: 1, alignItems: "center", paddingVertical: 14 },
  statLabel: { fontSize: 9, fontWeight: "700", color: "#94a3b8", letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 2 },
  statValue: { fontSize: 18, fontWeight: "800", color: "#0f172a" },
  textSection: { paddingHorizontal: 24, paddingTop: H < 700 ? 16 : 46, paddingBottom: 4, alignItems: "center" },
  title: { fontSize: H < 700 ? 22 : 26, fontWeight: "800", color: "#0f172a", textAlign: "center", marginBottom: H < 700 ? 6 : 10 },
  titleBrand: { fontFamily: "TanPearl", fontWeight: "400" },
  desc: { fontSize: H < 700 ? 13 : 14, fontWeight: "500", color: "#64748b", textAlign: "center", lineHeight: H < 700 ? 20 : 22 },
  footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 14, gap: 6 },
  primaryBtn: {
    flexDirection: "row",
    backgroundColor: PRIMARY,
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
    gap: 6,
  },
  primaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  skipBtn: { alignItems: "center", paddingVertical: 6 },
  skipBtnText: { fontSize: 13, fontWeight: "600", color: "#94a3b8" },
  disclaimerText: {
    marginTop: 8,
    fontSize: 10.5,
    lineHeight: 15,
    color: "#94a3b8",
    textAlign: "center",
  },
  chatWrapper: { flex: 1, marginHorizontal: 24, marginTop: Math.round(H * 0.025), justifyContent: "center" },
  chatCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    shadowColor: PRIMARY,
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 6,
    borderWidth: 1,
    borderColor: `${PRIMARY}10`,
    overflow: "hidden",
  },
  chatMessages: { padding: 16, gap: 12 },
  chatRowLeft: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  chatRowRight: { flexDirection: "row", justifyContent: "flex-end" },
  chatAvatarAnon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: `${PRIMARY}20`,
    alignItems: "center",
    justifyContent: "center",
  },
  chatBubbleLeft: {
    backgroundColor: "#fff",
    borderRadius: 12,
    borderTopLeftRadius: 2,
    padding: 10,
    maxWidth: "80%",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  chatBubbleRight: {
    backgroundColor: PRIMARY,
    borderRadius: 12,
    borderTopRightRadius: 2,
    padding: 10,
    maxWidth: "80%",
  },
  chatTextLeft: { fontSize: 12, color: "#475569", lineHeight: 18 },
  chatTextRight: { fontSize: 12, color: "#fff", lineHeight: 18 },
  chatInputRow: {
    borderTopWidth: 1,
    borderTopColor: `${PRIMARY}10`,
    backgroundColor: "rgba(248,246,246,0.6)",
    padding: 12,
  },
  chatInput: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 99,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: `${PRIMARY}15`,
  },
  chatInputPlaceholder: { flex: 1, fontSize: 11, color: "#94a3b8" },
});
