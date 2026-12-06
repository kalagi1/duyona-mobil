import { LinearGradient } from "expo-linear-gradient";
import { Image, StyleSheet, View } from "react-native";

// Siir gonderisinin kagidi: secilen tema rengi uzerinde hafif eskitme, ic cerceve
// ve ust/alt susleme. Yazi rengi, fontu ve hizalamasi yazarin secimi olarak kalir.
const SHADE = ["#7A542455", "#7A542412", "#7A542400", "#7A542400", "#7A542412", "#7A542455"];
const STOPS = [0, 0.07, 0.24, 0.76, 0.93, 1];
// Leke, tane ve lif dokusu (seffaf PNG); tema renginin ustune biner.
const TEXTURE = require("../../assets/images/paper-texture.png");

function isDark(hex) {
  const value = parseInt(String(hex).slice(1), 16);
  return ((value >> 16) * 299 + ((value >> 8) & 255) * 587 + (value & 255) * 114) / 1000 < 90;
}

// Sag ust kose: kagidin arkasi yumusak bir kivrimla one dogru katlanir.
function PageCurl({ paper }) {
  const { default: Svg, Defs, LinearGradient: Gradient, Path, Stop } = require("react-native-svg");
  const flap = "M10 0 C14 12 14 26 12 35 C11 40 14 43 19 42 C29 40 42 41 54 44 Z";
  return (
    <Svg pointerEvents="none" width={54} height={54} viewBox="0 0 54 54" style={styles.curl}>
      <Defs>
        <Gradient id="poemCurl" x1="1" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#000000" stopOpacity="0.22" />
          <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0.75" />
          <Stop offset="1" stopColor="#000000" stopOpacity="0.10" />
        </Gradient>
      </Defs>
      {/* kivrimin altindaki golge */}
      <Path d={flap} fill="#3A2610" opacity={0.1} transform="translate(-4 5)" />
      <Path d={flap} fill="#3A2610" opacity={0.12} transform="translate(-2 2.5)" />
      {/* kopan kose: arkadaki sayfa gorunur */}
      <Path d="M10 0 L54 0 L54 44 Z" fill="#FFFFFF" />
      <Path d={flap} fill={paper} />
      <Path d={flap} fill="url(#poemCurl)" />
    </Svg>
  );
}

function Ornament({ color }) {
  return (
    <View style={styles.ornament}>
      <View style={[styles.line, { backgroundColor: `${color}55` }]} />
      <View style={[styles.diamond, { backgroundColor: `${color}99` }]} />
      <View style={[styles.line, { backgroundColor: `${color}55` }]} />
    </View>
  );
}

export default function PoemPaper({ background, color, heading, children }) {
  const ink = /^#[0-9a-f]{6}$/i.test(color || "") ? color : "#7C5A4A";
  // Rengi secilmemis (eski) siirler parsomen olur; "Sade" secen beyaz kalir.
  const bg = background || "#F3E7CC";
  const textured = bg.toUpperCase() !== "#FFFFFF";
  return (
    <View style={[styles.paper, { backgroundColor: bg }]}>
      {textured ? (
        <>
          <View pointerEvents="none" style={styles.textureWrap}>
            <Image source={TEXTURE} resizeMode="cover" style={[styles.texture, isDark(bg) && styles.textureDark]} />
          </View>
          <LinearGradient pointerEvents="none" colors={SHADE} locations={STOPS} style={StyleSheet.absoluteFill} />
          <LinearGradient pointerEvents="none" colors={SHADE} locations={STOPS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </>
      ) : null}
      <View pointerEvents="none" style={[styles.frame, { borderColor: `${ink}38` }]} />
      <PageCurl paper={bg} />
      {heading}
      <Ornament color={ink} />
      {children}
      <Ornament color={ink} />
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { borderRadius: 4, overflow: "hidden", paddingHorizontal: 26, paddingVertical: 24 },
  textureWrap: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  // flex ile kapsayiciyi doldurur; gorselin kendi olcusu devre disi kalir.
  texture: { flex: 1, width: undefined, height: undefined, opacity: 0.85 },
  textureDark: { opacity: 0.35 },
  curl: { position: "absolute", top: -1, right: -1 },
  frame: { position: "absolute", top: 8, bottom: 8, left: 8, right: 8, borderWidth: 1, borderRadius: 10 },
  ornament: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginVertical: 8 },
  line: { width: 36, height: 1 },
  diamond: { width: 6, height: 6, transform: [{ rotate: "45deg" }] },
});
