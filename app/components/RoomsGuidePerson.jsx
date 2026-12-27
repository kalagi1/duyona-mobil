import { Animated, StyleSheet, View } from "react-native";
import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";

export const PERSON_WIDTH = 72;
export const PERSON_HEIGHT = 96;

// Sac cizimleri: back basin arkasinda, front basin onunde kalir.
const HAIR = {
  short: {
    front: (c) => <Path d="M21.5 29C19 11 30 7 38 8.500C49 9 53 18 50.5 29C49 22.5 45 19.5 36 19.500C28 19.5 23.5 22.5 21.5 29Z" fill={c} />,
  },
  long: {
    back: (c) => <Path d="M18 30C16 11 27 5.5 36 5.500C45 5.5 56 11 54 30C54 41 58 49 53 55C43 58 29 58 19 55C14 49 18 41 18 30Z" fill={c} />,
    front: (c) => <Path d="M22 28C21 14 31 10.5 39 12C48 13 52 20 50.5 29C46.5 23 40 20.5 35 16.500C32 22 26 23.5 22 28Z" fill={c} />,
  },
  bun: {
    back: (c) => <Circle cx="36" cy="7.5" r="6.5" fill={c} />,
    front: (c) => <Path d="M21.5 30C19 14 28 9.5 36 9.500C44 9.5 53 14 50.5 30C49 22 44 17 36 17C28 17 23 22 21.5 30Z" fill={c} />,
  },
  scarf: {
    back: (c) => <Path d="M16.5 32C15 12 27 6 36 6C45 6 57 12 55.5 32C55 44 59 52 53 58C45 62 27 62 19 58C13 52 17 44 16.5 32Z" fill={c} />,
    // Yuz acikligi disinda alnı, ceneyi ve boynu kapatir.
    front: (c) => (
      <>
        <Path fillRule="evenodd" d="M36 9C48 9 53 19 52 32C51 45 46 51 36 51C26 51 21 45 20 32C19 19 24 9 36 9ZM36 17C29 17 25.5 23 25.5 31C25.5 40 30 45 36 45C42 45 46.5 40 46.5 31C46.5 23 43 17 36 17Z" fill={c} />
        <Path d="M20 44C27 52 45 52 52 44C58 51 59 59 54 62C45 65 27 65 18 62C13 59 14 51 20 44Z" fill={c} />
        <Path d="M25 51C31 56 41 56 47 51" stroke="#00000022" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </>
    ),
  },
  curly: {
    back: (c) => [[21, 28, 6], [22, 19, 6.5], [28, 11.5, 6.5], [36.5, 9, 7], [45, 12, 6.5], [50.5, 19.5, 6.5], [51.5, 28.5, 5.5]]
      .map(([cx, cy, r]) => <Circle key={cx} cx={cx} cy={cy} r={r} fill={c} />),
    front: (c) => [[27, 19, 4.5], [33.5, 16.5, 5], [40.5, 17, 5], [46, 20.5, 4]]
      .map(([cx, cy, r]) => <Circle key={cx} cx={cx} cy={cy} r={r} fill={c} />),
  },
};

function Body({ look }) {
  return (
    <Svg width={PERSON_WIDTH} height={PERSON_HEIGHT} viewBox="0 0 72 96">
      <Ellipse cx="36" cy="89" rx="35" ry="6.5" fill={look.cushion} />
      <Path d="M14 84C11 65 20 54 36 54C52 54 61 65 58 84Z" fill={look.top} />
      <Path d="M3.5 85C3.5 77 16 74 36 76C56 74 68.5 77 68.5 85C68.5 90.5 60 91 36 91C12 91 3.5 90.5 3.5 85Z" fill={look.legs} />
      <Path d="M20.5 66C17.5 74 21 79 29 79.5M51.5 66C54.5 74 51 79 43 79.5" stroke={look.shade} strokeWidth="2" strokeLinecap="round" fill="none" />
      <Ellipse cx="32" cy="80" rx="4.5" ry="3.2" fill={look.skin} />
      <Ellipse cx="40.5" cy="80" rx="4.5" ry="3.2" fill={look.skin} />
    </Svg>
  );
}

function Head({ look }) {
  const hair = HAIR[look.hair];
  return (
    <Svg width={PERSON_WIDTH} height={66} viewBox="0 0 72 66">
      {hair.back?.(look.hairColor)}
      <Rect x="31" y="40" width="10" height="17" rx="5" fill={look.neck} />
      {look.hair === "scarf" ? null : (
        <>
          <Circle cx="22.5" cy="31.5" r="3" fill={look.neck} />
          <Circle cx="49.5" cy="31.5" r="3" fill={look.neck} />
        </>
      )}
      <Ellipse cx="36" cy="30.5" rx="13.5" ry="15.5" fill={look.skin} />
      {look.beard ? (
        <Path d="M22.7 31C22.5 43 29 48 36 48C43 48 49.5 43 49.3 31C47.5 36 43 36.5 36 36.500C29 36.5 24.5 36 22.7 31Z" fill={look.hairColor} />
      ) : null}
      <Circle cx="28.5" cy="35.5" r="2.6" fill="#E8836B" opacity={look.beard ? 0 : 0.28} />
      <Circle cx="43.5" cy="35.5" r="2.6" fill="#E8836B" opacity={look.beard ? 0 : 0.28} />
      <Path d="M32 38.500Q36 42 40 38.5" stroke={look.beard ? "#F6DCCB" : "#8C4A3B"} strokeWidth="1.6" strokeLinecap="round" fill="none" />
      {hair.front(look.hairColor)}
      {look.glasses ? (
        <Path d="M26 31A4.2 4.2 0 1 0 34.4 31A4.2 4.2 0 1 0 26 31M37.6 31A4.2 4.2 0 1 0 46 31A4.2 4.2 0 1 0 37.6 31M34.4 30.500Q36 29.5 37.6 30.5" stroke="#4A3A36" strokeWidth="1.2" fill="none" />
      ) : null}
    </Svg>
  );
}

// Govde sabit durur; bas (motion), goz (blink) ve agiz (mouth) disaridan gelen animasyon degerleriyle oynar.
export default function RoomsGuidePerson({ look, motion, blink, mouth }) {
  return (
    <View style={styles.person}>
      <Body look={look} />
      <Animated.View style={[styles.head, { transform: motion }]}>
        <Head look={look} />
        <Animated.View style={[styles.eye, styles.leftEye, { transform: [{ scaleY: blink }] }]} />
        <Animated.View style={[styles.eye, styles.rightEye, { transform: [{ scaleY: blink }] }]} />
        {mouth ? <Animated.View style={[styles.mouth, { opacity: mouth.opacity, transform: [{ scaleY: mouth.open }] }]} /> : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  person: { width: PERSON_WIDTH, height: PERSON_HEIGHT },
  head: { position: "absolute", top: 6, left: 0, width: PERSON_WIDTH, height: 66 },
  eye: { position: "absolute", top: 29, width: 3.2, height: 3.8, borderRadius: 1.6, backgroundColor: "#3B2A25" },
  leftEye: { left: 28.8 },
  rightEye: { left: 40 },
  mouth: { position: "absolute", top: 36.6, left: 32.2, width: 7.6, height: 6, borderRadius: 3.8, backgroundColor: "#8C3A30" },
});
