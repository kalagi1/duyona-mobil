import { LinearGradient } from "expo-linear-gradient";
import { Image, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";

const DUYONA_LOGO = require("../../assets/images/duyona-logo.png");

// Profilde kapak fotografi yokken gorunen varsayilan kapak:
// sicak kiremit gecisi, yumusak isik lekeleri, ince akan dalga cizgileri ve
// sagda silik marka isareti.
export default function ProfileCoverFallback() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={["#8E3E2E", "#B55340", "#DE8767", "#F2BE9F"]}
        locations={[0, 0.38, 0.75, 1]}
        start={{ x: 0, y: 0.1 }}
        end={{ x: 1, y: 0.9 }}
        style={StyleSheet.absoluteFill}
      />

      <Svg
        style={StyleSheet.absoluteFill}
        viewBox="0 0 400 96"
        preserveAspectRatio="xMidYMid slice"
      >
        <Defs>
          <RadialGradient id="cover-glow-a" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="cover-glow-b" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFD7B5" stopOpacity="0.45" />
            <Stop offset="100%" stopColor="#FFD7B5" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="cover-glow-c" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#6E2A1E" stopOpacity="0.4" />
            <Stop offset="100%" stopColor="#6E2A1E" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Circle cx="320" cy="10" r="95" fill="url(#cover-glow-a)" />
        <Circle cx="80" cy="105" r="100" fill="url(#cover-glow-b)" />
        <Circle cx="-10" cy="-10" r="85" fill="url(#cover-glow-c)" />

        <Path
          d="M-20 66 C 60 42, 120 90, 200 64 S 340 42, 430 70"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.22"
          strokeWidth="1.6"
        />
        <Path
          d="M-20 78 C 70 56, 130 98, 210 75 S 350 54, 430 82"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.15"
          strokeWidth="1.4"
        />
        <Path
          d="M-20 54 C 50 30, 130 74, 205 50 S 330 28, 430 57"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.12"
          strokeWidth="1.2"
        />
      </Svg>

      <Image source={DUYONA_LOGO} resizeMode="contain" style={styles.mark} />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    position: "absolute",
    right: -10,
    top: -4,
    width: 120,
    height: 104,
    opacity: 0.14,
    transform: [{ rotate: "-8deg" }],
  },
});
