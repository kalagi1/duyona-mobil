import { Animated, StyleSheet, View } from "react-native";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";

export const PERSON_WIDTH = 72;
// Govde masanin arkasina kadar uzar ve alta dogru daralir; kenarda oturanda da masanin altindan cikmaz.
export const PERSON_HEIGHT = 116;
const HEAD_HEIGHT = 68;

// Basin arkasini doldurur; sac ayrimindan arka plan gorunmesin.
const crown = (c) => <Ellipse cx="36" cy="22" rx="14.8" ry="15.5" fill={c} />;
const curls = (c, list) => list.map(([cx, cy, r]) => <Circle key={cx} cx={cx} cy={cy} r={r} fill={c} />);

// Sac cizimleri: back govdenin de arkasinda, front yuzun onunde kalir. ears: kulaklar gorunur mu.
// strands: sacin yonunu gosteren ince cizgiler.
const HAIR = {
  short: {
    ears: true,
    back: crown,
    front: "M21.3 29.5C19.5 21 19.8 13.500 25 9C26.4 6.2 29 5.4 30.8 5.8C32.6 3.4 36.4 3.2 38.6 4.4C41.4 3.6 44.8 4.8 46 7C51.4 10 53 18 50.700 29.5C50.2 26 49.6 23.6 48.2 21.4C46.6 20.6 45.6 19.400 45 17.6C39.6 20.2 33.2 19.6 29.400 16.6C28.4 19 26.6 20.6 24.4 21.4C22.8 23.6 21.9 26 21.3 29.5Z",
    strands: "M30.6 15.500C32.6 11.8 35.6 9.4 39.4 8.6M36 17C38 13.6 41 11.4 44.6 11M42.6 16.8C44 14.6 46 13.4 48.2 13.4",
  },
  side: {
    ears: true,
    back: crown,
    front: "M28 11.500C31 4.2 44.5 2.6 49.6 9.4C53.2 14.4 52.6 22 50.700 29.5C50.2 25.8 49.2 22.8 47.4 20.2C39.6 21 31.6 18.4 28 11.5ZM29.2 9.5C22 11 19.4 19 21.3 29.5C21.8 26 22.8 23.2 24.4 20.8C26.8 18.6 28.4 15.8 29.6 12.6Z",
    strands: "M31.5 11.500C35.5 15.6 41 17.6 47 17.4M34.5 8.6C38.5 12 43.500 13.8 49 13.6",
  },
  bob: {
    back: (c) => <Path d="M17.500 28C16 11 26.500 5 36 5C45.5 5 56 11 54.5 28C54 35 56 40.5 53.6 45.5C50.5 49.5 45 49 42 47H30C27 49 21.5 49.5 18.4 45.5C16 40.5 18 35 17.5 28Z" fill={c} />,
    front: "M27.5 11.500C32 4 47 4.500 51.6 13.5C54 18.5 53.4 30 53 39C52 43 50.2 44.6 47.6 44.6C50 37.500 50.2 29 47.4 22C39.500 22.4 31 18.6 27.5 11.5ZM29 9C20 11 17.8 22 19 39C20 43 21.8 44.6 24.4 44.6C22 37.5 21.6 29.500 24.2 23C26.8 20.2 28.6 16.500 29.8 12.6Z",
    strands: "M31.500 11.8C36 16.6 42 19 48 19.2M36 8.6C41 12 46 14.5 50.4 18.5M22 21C20.8 26 20.8 32 21.4 38M51 24C51.6 29 51.5 34 50.8 38.5",
  },
  long: {
    back: (c) => <Path d="M18 28C16.5 11 27 5 36 5C45 5 55.5 11 54 28C54 40 58 48 55 58H17C14 48 18 40 18 28Z" fill={c} />,
    front: "M37.500 6.5C25 5 18.4 14.5 18.6 27C18.8 37 14.6 43 15.6 53C16 58.5 18 62.5 20.4 65C24.8 62.5 26.6 57 25.6 51C24.8 46 22.6 41.500 22.6 35.5C22.6 27.5 29.5 20.5 37.5 12ZM34.5 6.500C47 5 53.6 14.5 53.4 27C53.2 37 57.4 43 56.4 53C56 58.5 54 62.5 51.6 65C47.2 62.5 45.4 57 46.4 51C47.2 46 49.4 41.5 49.4 35.5C49.4 27.500 42.5 20.5 34.5 12Z",
    strands: "M33.500 9.5C26 12.500 21.8 19.5 21.4 28M20.4 38C20 44 18 48 19.2 56M38.5 9.500C46 12.5 50.2 19.5 50.600 28M51.6 38C52 44 54 48 52.8 56",
  },
  curly: {
    ears: true,
    back: (c) => (
      <>
        {crown(c)}
        {curls(c, [[20.8, 28.5, 4.6], [19.6, 21.5, 5.6], [23, 14, 6.2], [29.5, 8.8, 6.2], [36.5, 7, 6.2], [43.5, 9, 6.2], [49.4, 14.2, 6], [52.4, 21.6, 5.6], [51.2, 28.6, 4.6]])}
      </>
    ),
    curls: [[24.8, 19, 4], [29.8, 16.4, 4.4], [35.6, 17, 4.4], [41.4, 16.2, 4.4], [46.8, 19, 4]],
    strands: "M25 13.500A3 3 0 0 1 29.5 11.5M33.8 9.5A3 3 0 0 1 38.6 9.6M43.400 11.6A3 3 0 0 1 47.6 14M28 18.5A2.6 2.6 0 0 1 31.6 17M38.8 18.500A2.6 2.6 0 0 1 42.6 17.2M19.400 23A2.6 2.6 0 0 1 21.4 19.6M50.6 19.8A2.6 2.6 0 0 1 52.8 23",
  },
};

// Kiyafet ayrintilari govdenin ustune cizilir.
const WEAR = {
  collar: ({ shade, neck }) => (
    <>
      <Path d="M28 57L36 66L44 57Z" fill={neck} />
      <Path d="M27.5 56.500L36 66L44.5 56.5L48 60.5L41 71L36 66L31 71L24 60.5Z" fill="#FFFDF8" />
      <Path d="M36 67V104" stroke={shade} strokeWidth="1.4" fill="none" />
    </>
  ),
  cardigan: ({ shade }) => (
    <>
      <Path d="M28 57.500C30 64.5 42 64.5 44 57.5L46.5 116H25.5Z" fill="#FBF3E7" />
      <Path d="M28 57L25.5 116M44 57L46.5 116" stroke={shade} strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </>
  ),
  stripe: ({ shade }) => (
    <>
      <Path d="M22 75.500H50M21.5 83H50.5M21.5 90.5H50.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity={0.5} fill="none" />
      <Path d="M28 57.500C30 65 42 65 44 57.5" stroke={shade} strokeWidth="2.2" strokeLinecap="round" fill="none" />
    </>
  ),
  round: ({ shade }) => <Path d="M28 57.500C30 65 42 65 44 57.5" stroke={shade} strokeWidth="2.4" strokeLinecap="round" fill="none" />,
};

// Boyun govdeye aittir: bas donerken yerinde kalir, bas govdeden kaymaz.
function Body({ look }) {
  return (
    <Svg width={PERSON_WIDTH} height={PERSON_HEIGHT} viewBox="0 0 72 116">
      <Path d="M24 116C13 108 10.5 98 10.5 88C10.5 77 12 71 16 65C20.5 58.5 27 56 36 56C45 56 51.5 58.5 56 65C60 71 61.5 77 61.5 88C61.5 98 59 108 48 116Z" fill={look.top} />
      <Path d="M29.500 44V54C29.5 56 28.6 57 28 57.5C30 65 42 65 44 57.5C43.4 57 42.5 56 42.5 54V44Z" fill={look.neck} />
      {WEAR[look.wear](look)}
      <Path d="M19.5 76C18.6 86 18.6 98 19.5 108M52.5 76C53.4 86 53.4 98 52.5 108" stroke={look.shade} strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

const Layer = ({ children }) => <Svg width={PERSON_WIDTH} height={HEAD_HEIGHT} viewBox={`0 0 72 ${HEAD_HEIGHT}`}>{children}</Svg>;

function Head({ look }) {
  const hair = HAIR[look.hair];
  return (
    <Layer>
      {hair.ears ? (
        <>
          <Circle cx="21.8" cy="31" r="3.2" fill={look.skin} />
          <Circle cx="50.2" cy="31" r="3.2" fill={look.skin} />
          <Circle cx="21.6" cy="31.2" r="1.5" fill={look.neck} />
          <Circle cx="50.4" cy="31.2" r="1.5" fill={look.neck} />
        </>
      ) : null}
      <Path d="M22 27.500C22 19.5 28 15.5 36 15.5C44 15.5 50 19.5 50 27.5C50 38.5 44 46.5 36 46.5C28 46.5 22 38.5 22 27.5Z" fill={look.skin} />
      {hair.front ? <Path d={hair.front} fill={look.hairColor} /> : curls(look.hairColor, hair.curls)}
      <Path d={hair.strands} stroke="#FFFFFF" strokeWidth="1.1" strokeLinecap="round" opacity={0.16} fill="none" />
    </Layer>
  );
}

const Features = ({ look }) => (
  <Layer>
    <Ellipse cx="27.6" cy="36" rx="2.9" ry="2.2" fill="#E8836B" opacity={0.3} />
    <Ellipse cx="44.4" cy="36" rx="2.9" ry="2.2" fill="#E8836B" opacity={0.3} />
    <Path d="M36 32.500Q37.3 34.8 35.4 35.3" stroke={look.neck} strokeWidth="1.3" strokeLinecap="round" fill="none" />
  </Layer>
);

const Brow = ({ look, d }) => (
  <Svg width={7} height={4} viewBox="0 0 7 4">
    <Path d={d} stroke={look.hairColor} strokeWidth="1.3" strokeLinecap="round" opacity={0.65} fill="none" />
  </Svg>
);

// Masanin ustune uzanan kollar; masadan sonra cizilir. Ust kol govdenin kenarini izleyerek omuzdan iner,
// yoksa masanin kenarinda kolla govde arasinda basamak gorunur. moving: o taraftaki on kol ayrica cizilir (RoomsGuideForearm).
const ARM_RISE = 14;
export function RoomsGuideArms({ look, moving }) {
  return (
    <Svg width={PERSON_WIDTH} height={22 + ARM_RISE} viewBox={`0 ${-ARM_RISE} 72 ${22 + ARM_RISE}`} style={{ marginTop: -ARM_RISE }}>
      {moving === "left" ? (
        <>
          <Path d="M13.4 -11.6C11.2 -7 10 1 9.8 6.5C9.4 14 11.6 16.6 15.5 16.7C20 16.7 21.6 11 20.8 8.4C19.6 6 19.4 2 20 -4.1Z" fill={look.top} />
          <Path d="M19.6 -5C19 0 19.2 4.5 20.4 7.4" stroke={look.shade} strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          <Path d="M26.8 8.8C30.3 8 34.4 9.5 35 12C34.8 14.8 30.8 16.2 26.8 15.4Z" fill={look.skin} />
          <Path d="M13.4 -11.6C11.2 -7 10 1 9.8 6.5C9.4 14 11.6 16.6 17.3 16.7L26.8 16.3V8.2L22.2 7.9C20.2 7 19.4 2 20 -4.1Z" fill={look.top} />
          <Path d="M19.6 -5C19 1 19.6 6.6 22.2 7.9" stroke={look.shade} strokeWidth="1.4" strokeLinecap="round" fill="none" />
          <Path d="M11.2 12.4C12.4 15.4 14.6 16.1 17.4 16.1L25.3 15.8" stroke={look.shade} strokeWidth="1.4" strokeLinecap="round" fill="none" />
          <Path d="M26.2 9.2V15.5" stroke={look.shade} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </>
      )}
      {moving === "right" ? (
        <>
          <Path d="M58.6 -11.6C60.8 -7 62 1 62.2 6.5C62.6 14 60.4 16.6 56.5 16.7C52 16.7 50.4 11 51.2 8.4C52.4 6 52.6 2 52 -4.1Z" fill={look.top} />
          <Path d="M52.4 -5C53 0 52.8 4.5 51.6 7.4" stroke={look.shade} strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          <Path d="M45.2 8.8C41.7 8 37.6 9.5 37 12C37.2 14.8 41.2 16.2 45.2 15.4Z" fill={look.skin} />
          <Path d="M58.6 -11.6C60.8 -7 62 1 62.2 6.5C62.6 14 60.4 16.6 54.7 16.7L45.2 16.3V8.2L49.8 7.9C51.8 7 52.6 2 52 -4.1Z" fill={look.top} />
          <Path d="M52.4 -5C53 1 52.4 6.6 49.8 7.9" stroke={look.shade} strokeWidth="1.4" strokeLinecap="round" fill="none" />
          <Path d="M60.8 12.4C59.6 15.4 57.4 16.1 54.6 16.1L46.7 15.8" stroke={look.shade} strokeWidth="1.4" strokeLinecap="round" fill="none" />
          <Path d="M45.8 9.2V15.5" stroke={look.shade} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </>
      )}
    </Svg>
  );
}

// Dirsekten kalkan on kol. Dirsek bu gorunumun sol ust kosesidir; el (x, y) kadar otededir.
export const FOREARM = 30;
export function RoomsGuideForearm({ look, right, rotate, stretch, x, y }) {
  return (
    <>
      <Animated.View style={[styles.sleeve, right ? styles.rightSleeve : styles.leftSleeve, { backgroundColor: look.top, borderColor: look.shade, transform: [{ rotate }, { scaleX: stretch }] }]} />
      <Animated.View style={[styles.hand, { transform: [{ translateX: x }, { translateY: y }, { rotate }] }]}>
        <Svg width={16} height={12} viewBox="0 0 16 12">
          <Path d="M5 2.300C9 1.4 14.4 2.8 14.8 6C14.4 9.2 9 10.6 5 9.7Z" fill={look.skin} />
          <Path d="M7.500 3.2C8.6 1.2 10.4 0.8 11 1.6" stroke={look.skin} strokeWidth="2" strokeLinecap="round" fill="none" />
          <Path d="M4 2.500V9.5" stroke={look.shade} strokeWidth="2.6" strokeLinecap="round" fill="none" />
        </Svg>
      </Animated.View>
    </>
  );
}

const Smile = () => (
  <Svg width={12} height={8} viewBox="0 0 12 8">
    <Path d="M1.2 1.500Q6 6.5 10.8 1.5" stroke="#8C4A3B" strokeWidth="1.6" strokeLinecap="round" fill="none" />
  </Svg>
);
// Konusurken de gulumser: ust dudak ayni kavis, icinde disler ve dil.
const OpenMouth = () => (
  <Svg width={12} height={8} viewBox="0 0 12 8">
    <Path d="M1.3 1.300C4 2.7 8 2.7 10.7 1.3C10.8 4.8 8.8 7.2 6 7.2C3.2 7.2 1.2 4.8 1.3 1.3Z" fill="#8C3A30" />
    <Path d="M2.2 1.900C4.5 2.8 7.5 2.8 9.8 1.9L9.4 3.200C7.3 3.8 4.7 3.8 2.6 3.2Z" fill="#FFF8F0" />
    <Path d="M3.700 6.2C4.8 5.1 7.2 5.1 8.3 6.2C7.6 6.9 6.8 7.2 6 7.2C5.2 7.2 4.4 6.9 3.7 6.2Z" fill="#D9705A" />
  </Svg>
);

// Dertli konusurken kucuk, gulumsemeyen agiz.
const SoftOpenMouth = () => (
  <Svg width={12} height={8} viewBox="0 0 12 8">
    <Path d="M3 2.400C4.6 1.6 7.4 1.6 9 2.4C9.4 4.8 8 6.4 6 6.4C4 6.4 2.6 4.8 3 2.4Z" fill="#8C3A30" />
    <Path d="M4.300 5.4C5.2 4.6 6.8 4.6 7.7 5.4C7.2 6.1 6.6 6.4 6 6.4C5.4 6.4 4.8 6.1 4.3 5.4Z" fill="#D9705A" />
  </Svg>
);
const Line = ({ d }) => (
  <Svg width={12} height={8} viewBox="0 0 12 8"><Path d={d} stroke="#8C4A3B" strokeWidth="1.6" strokeLinecap="round" fill="none" /></Svg>
);

// Govde ve boyun sabit durur; bas (motion) boynun ustunden doner, yuz (turn) konusana bakar.
// Goz (blink), agiz (mouth) ve duygu (mood) da disaridan gelen animasyon degerleriyle oynar.
// Ayni anda tek agiz gorunur: konusurken kapali agizlar, duygu degisirken eskisi kaybolur.
export default function RoomsGuidePerson({ look, motion, turn, blink, mouth, mood }) {
  const head = [styles.head, { transform: motion }];
  return (
    <View style={styles.person}>
      <Animated.View style={head}><Layer>{HAIR[look.hair].back(look.hairColor)}</Layer></Animated.View>
      <View style={styles.body}><Body look={look} /></View>
      <Animated.View style={head}>
        <Head look={look} />
        <Animated.View style={[styles.face, { transform: [{ translateX: turn }, { translateY: mood.droop }] }]}>
          <Features look={look} />
          <Animated.View style={[styles.brow, styles.leftBrow, { transform: [{ rotate: mood.leftBrow }] }]}><Brow look={look} d="M1 2.800Q3.4 1 6 2.4" /></Animated.View>
          <Animated.View style={[styles.brow, styles.rightBrow, { transform: [{ rotate: mood.rightBrow }] }]}><Brow look={look} d="M1 2.400Q3.6 1 6 2.8" /></Animated.View>
          <Animated.View style={[styles.eye, styles.leftEye, { transform: [{ scaleY: blink }] }]} />
          <Animated.View style={[styles.eye, styles.rightEye, { transform: [{ scaleY: blink }] }]} />
          <Animated.View style={[styles.mouth, { opacity: mouth.rest }]}>
            <Animated.View style={[styles.lips, { opacity: mood.smile }]}><Smile /></Animated.View>
            <Animated.View style={[styles.lips, { opacity: mood.calm }]}><Line d="M2.8 3.200Q6 4.8 9.2 3.2" /></Animated.View>
            <Animated.View style={[styles.lips, { opacity: mood.sad }]}><Line d="M3 4.400Q6 2.6 9 4.4" /></Animated.View>
          </Animated.View>
          <Animated.View style={[styles.mouth, { opacity: mouth.opacity, transform: [{ scaleY: mouth.open }] }]}>
            <Animated.View style={[styles.lips, { opacity: mood.smile }]}><OpenMouth /></Animated.View>
            <Animated.View style={[styles.lips, { opacity: mood.serious }]}><SoftOpenMouth /></Animated.View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  person: { width: PERSON_WIDTH, height: PERSON_HEIGHT },
  body: { position: "absolute", top: 0, left: 0 },
  head: { position: "absolute", top: 8, left: 0, width: PERSON_WIDTH, height: HEAD_HEIGHT, transformOrigin: "36px 44px" },
  face: { position: "absolute", top: 0, left: 0, width: PERSON_WIDTH, height: HEAD_HEIGHT },
  eye: { position: "absolute", top: 29, width: 3.2, height: 4, borderRadius: 1.6, backgroundColor: "#3B2A25" },
  leftEye: { left: 28.6 },
  rightEye: { left: 40.2 },
  brow: { position: "absolute", top: 23.4, width: 7, height: 4 },
  leftBrow: { left: 26.6 },
  rightBrow: { left: 38.4 },
  lips: { position: "absolute", top: 0, left: 0 },
  sleeve: { position: "absolute", left: 0, top: -4.5, width: FOREARM, height: 9, borderRadius: 4.5, transformOrigin: "0px 4.5px" },
  leftSleeve: { borderBottomWidth: 1.2 },
  rightSleeve: { borderTopWidth: 1.2 }, // Sag kol ters doner; golge yine altta kalir.
  hand: { position: "absolute", left: -8, top: -6, width: 16, height: 12 },
  mouth: { position: "absolute", top: 37, left: 30, width: 12, height: 8 },
});
