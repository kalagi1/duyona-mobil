import { useFeedStyles } from "../src/theme/feedAppearance";
import { FEED } from "../src/theme/feed";
import { useContext, useState } from "react";
import { TabSwipeContext } from "../src/lib/tabSwipe";
import { Animated, Easing, Image, Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import ExpandablePostText from "./ExpandablePostText";

const PRIMARY = "#A34A38";
// Parsomen havasi: kenarlara dogru koyulasan sicak kahve tonu.
const AGED = ["#7A4E1D38", "#7A4E1D00", "#7A4E1D00", "#7A4E1D38"];
const AGED_STOPS = [0, 0.18, 0.82, 1];

// Eski Duyona prototipindeki kitap notu karti: sade, beyaz post kartinin
// uzerinde durur - parsomen/cerceve/cilt seridi YOK.
export default function BookNoteCard({
  meta,
  onCoverPress,
  title,
  author,
  body,
  textStyle,
  theme,
  onHashtagPress,
  hashtagStyle,
  postTextStyle,
  collapsedLines = 6,
}) {
  const styles = useFeedStyles(baseStyles);
  // Sayfalar: kitap bilgisi -> (varsa) spoiler uyarisi -> not.
  // Yalnizca gorunen sayfa cizilir; spoiler notu uyari gecilmeden hic olusmaz.
  const [page, setPage] = useState(0);
  // Sayfa gecisi: yeni sayfa kaydirma yonunden kayarak ve belirerek gelir.
  const [slide] = useState(() => (Animated?.Value ? new Animated.Value(0) : null));
  const [direction, setDirection] = useState(1);
  const animateIn = () => {
    if (!slide) return;
    slide.stopAnimation();
    slide.setValue(1);
    Animated.timing(slide, { toValue: 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  const tabSwipe = useContext(TabSwipeContext);
  const m = meta || {};
  const cover = m.cover || null;
  const genre = m.genre || "";
  const rating = Number(m.rating) || 0;
  const status = m.status || null;
  const isQuote = Boolean(m.isQuote);
  const isSpoiler = Boolean(m.isSpoiler);
  const summary = m.summary || "";

  // Yazarken secilen arka plan ve yazi rengi. "Sade" (beyaz) ve eski gonderiler cercevesiz kalir.
  const paper = theme?.book && theme.bgColor && theme.bgColor.toUpperCase() !== "#FFFFFF" ? theme.bgColor : null;
  const ink = paper && theme.color ? { color: theme.color } : null;
  const accent = ink ? theme.color : PRIMARY;

  const hasNote = Boolean(summary || body);
  const pages = [
    <View key="kitap">
      <View style={styles.headRow}>
        {cover ? (
          <TouchableOpacity disabled={!onCoverPress} accessibilityRole="button" accessibilityLabel="Kitap kapağını aç" onPress={onCoverPress}><Image accessibilityLabel={title ? `${title} kapağı` : "Kitap kapağı"} source={{ uri: cover }} style={styles.cover} resizeMode="contain" /></TouchableOpacity>
        ) : (
          <View style={[styles.cover, styles.coverEmpty]}>
            <MaterialIcons name="menu-book" size={32} color={`${PRIMARY}55`} />
          </View>
        )}

        <View style={styles.headInfo}>
          {title ? (
            <Text style={styles.title} numberOfLines={2}>
              {title}
            </Text>
          ) : null}
          {author ? (
            <Text style={styles.author} numberOfLines={1}>
              — {author}
            </Text>
          ) : null}
          {genre ? <Text style={styles.genre}>{genre}</Text> : null}

          {rating > 0 ? (
            <View accessible accessibilityLabel={`Kitap puanı ${rating} / 5`} style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((s) => (
                <MaterialIcons
                  key={s}
                  name={s <= rating ? "star" : s - 1 < rating ? "star-half" : "star-border"}
                  size={17}
                  color={s <= rating ? "#F59E0B" : "#D1D5DB"}
                />
              ))}
              <Text style={styles.genre}>{rating}/5</Text>
            </View>
          ) : null}

          {status ? (
            <View
              style={[
                styles.statusBadge,
                status === "bitti"
                  ? { backgroundColor: "#DCFCE7" }
                  : { backgroundColor: `${PRIMARY}0E` },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  { color: status === "bitti" ? "#16A34A" : PRIMARY },
                ]}
              >
                {status === "bitti" ? "Bitti" : "Okuyorum"}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>,
  ];
  if (hasNote && isSpoiler) {
    pages.push(
      <View key="uyari" style={styles.spoilerPage}>
        <LinearGradient pointerEvents="none" colors={["#3B2420", "#6E3428"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.spoilerIcon}>
          <MaterialIcons name="visibility-off" size={28} color="#FFE9D6" />
        </View>
        <Text style={styles.spoilerTitle}>Spoiler içerir</Text>
        <Text style={styles.spoilerText}>Bu notta kitabın gidişatı anlatılıyor olabilir.</Text>
        <View style={styles.spoilerButton}>
          <Text style={styles.spoilerButtonText}>Yine de oku</Text>
          <MaterialIcons name="arrow-forward" size={15} color="#6E3428" />
        </View>
      </View>,
    );
  }
  if (hasNote) {
    pages.push(
      <View key="not" style={[styles.noteArea, paper && styles.paper, paper && { backgroundColor: paper }]}>
          {paper ? (
            <>
              <LinearGradient pointerEvents="none" colors={AGED} locations={AGED_STOPS} style={StyleSheet.absoluteFill} />
              <LinearGradient pointerEvents="none" colors={AGED} locations={AGED_STOPS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
              <View pointerEvents="none" style={[styles.paperFrame, { borderColor: `${accent}40` }]} />
            </>
          ) : null}
          {summary ? <Text style={[styles.summary, ink]}>{summary}</Text> : null}

          {body ? (
            <ExpandablePostText
              key={body}
              text={body}
              textContainerStyle={styles.noteBox}
              textStyle={[postTextStyle, styles.bodyText, isQuote && styles.bodyQuote, textStyle, ink]}
              hashtagStyle={hashtagStyle}
              onHashtagPress={onHashtagPress}
              collapsedLines={collapsedLines}
              toggleStyle={styles.readMoreButton}
              toggleTextStyle={[styles.readMore, ink]}
            />
          ) : null}
      </View>,
    );
  }

  const current = Math.min(page, pages.length - 1);
  const goTo = (next, step) => {
    if (next === current || next < 0 || next >= pages.length) return;
    setDirection(step);
    animateIn();
    setPage(next);
  };
  const turn = (step) => goTo(current + step, step);
  const tapNext = () => (current + 1 < pages.length ? goTo(current + 1, 1) : goTo(0, -1));
  const motion = slide ? {
    opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, 36 * direction] }) }],
  } : null;
  const PageView = slide ? Animated.View : View;

  const content = (
    <View collapsable={false}>
      <TouchableOpacity activeOpacity={0.9} disabled={pages.length < 2} onPress={tapNext}>
        <PageView style={motion}>{pages[current]}</PageView>
      </TouchableOpacity>
      {pages.length > 1 ? (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Sayfa ${current + 1} / ${pages.length}, sonraki sayfa`} onPress={tapNext} style={styles.dots}>
          {pages.map((item, index) => (
            <View key={item.key} style={[styles.dot, index === current && styles.dotActive]} />
          ))}
          <Text style={styles.hint}>
            {current === 0 ? (isSpoiler ? "Spoiler içerir · kaydır" : "Notu oku · kaydır") : ""}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );

  // Kartin yatay hareketi sekme kaydirmasindan once devreye girer ve onu engeller.
  const swipeable = () => {
    const { Gesture, GestureDetector } = require("react-native-gesture-handler");
    let pan = Gesture.Pan()
      .runOnJS(true)
      .activeOffsetX([-10, 10])
      .failOffsetY([-14, 14])
      .onEnd(({ translationX }) => {
        if (translationX < -30) turn(1);
        else if (translationX > 30) turn(-1);
      });
    if (tabSwipe) pan = pan.blocksExternalGesture(tabSwipe);
    return <GestureDetector gesture={pan}>{content}</GestureDetector>;
  };

  return <View style={styles.wrap}>{pages.length > 1 && tabSwipe ? swipeable() : content}</View>;
}

const baseStyles = StyleSheet.create({
  wrap: {
    marginBottom: 4,
  },
  paper: {
    borderRadius: 8,
    paddingHorizontal: 22,
    paddingVertical: 20,
    borderWidth: 1,
    borderColor: "#7A4E1D40",
    overflow: "hidden",
  },
  paperFrame: {
    position: "absolute",
    top: 7,
    left: 7,
    right: 7,
    bottom: 7,
    borderWidth: 1,
    borderRadius: 4,
  },
  headRow: {
    flexDirection: "row",
    gap: 16,
  },
  cover: {
    width: 96,
    height: 142,
    borderRadius: 8,
    backgroundColor: "#F1E7E3",
  },
  coverEmpty: {
    backgroundColor: `${PRIMARY}0D`,
    borderWidth: 1,
    borderColor: `${PRIMARY}18`,
    alignItems: "center",
    justifyContent: "center",
  },
  headInfo: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    gap: 6,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1E293B",
    lineHeight: 26,
  },
  author: {
    fontSize: 14,
    color: PRIMARY,
    fontWeight: "500",
    opacity: 0.85,
  },
  genre: {
    fontSize: FEED.text.meta,
    color: FEED.colors.secondary,
    fontWeight: "600",
  },
  starsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginTop: 2,
  },
  noteArea: {
    minHeight: 142,
    justifyContent: "center",
  },
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "700",
  },
  summary: {
    fontSize: 12,
    color: "#64748B",
    lineHeight: 18,
    fontStyle: "italic",
    textAlign: "center",
    marginBottom: 8,
  },
  hint: { fontSize: 11, color: PRIMARY, fontWeight: "600", marginLeft: 6 },
  spoilerPage: {
    minHeight: 190,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    overflow: "hidden",
    paddingHorizontal: 24,
    paddingVertical: 22,
  },
  spoilerIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF1F",
  },
  spoilerTitle: { fontSize: 18, fontWeight: "700", color: "#FFFFFF" },
  spoilerText: { fontSize: 13, lineHeight: 19, color: "#F3DCCF", textAlign: "center" },
  spoilerButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: "#FFE9D6",
  },
  spoilerButtonText: { fontSize: 13, fontWeight: "700", color: "#6E3428" },
  dots: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, paddingTop: 10, minHeight: 28 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#D6CFCB" },
  dotActive: { width: 16, backgroundColor: PRIMARY },
  noteBox: {
    borderRadius: 10,
    paddingVertical: FEED.space.sm,
    paddingHorizontal: FEED.space.xs,
    paddingBottom: 2,
  },
  bodyText: {
    fontSize: FEED.text.body,
    lineHeight: FEED.text.line,
    color: "#334155",
    marginBottom: 0,
  },
  bodyQuote: {
    fontStyle: "italic",
  },
  readMoreButton: { marginTop: 8 },
  readMore: {
    fontSize: 13,
    fontWeight: "700",
    color: PRIMARY,
  },
});
