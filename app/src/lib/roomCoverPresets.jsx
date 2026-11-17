import { useId } from "react";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  FeGaussianBlur,
  Filter,
  G,
  LinearGradient,
  Mask,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

// Grup sohbet odalari icin hazir kapak gorselleri.
// Sunucu tarafi dosya yukleme sorunu cozulene kadar kullanicilar
// kendi gorselini yuklemek yerine bu hazir (vektor) kapaklardan secebilir.
// Secilen kapak "preset:<key>" olarak saklanir (hem local override hem backend).

export const ROOM_COVER_PREFIX = "preset:";

export const ROOM_COVER_PRESETS = [
  {
    key: "sahil",
    label: "Sahil",
    scene: "waves",
    colors: ["#0B6B77", "#3FA9AE", "#BFE9E4"],
    tint: "#0E7C86",
  },
  {
    key: "safak",
    label: "Şafak",
    scene: "sunrise",
    colors: ["#E98A63", "#F4B183", "#FBE3C6"],
    tint: "#E07B4C",
  },
  {
    key: "gece",
    label: "Yıldızlı Gece",
    scene: "moon",
    colors: ["#20224E", "#3B3D7A", "#6F71B4"],
    tint: "#3A3C77",
  },
  {
    key: "tepeler",
    label: "Yeşil Tepeler",
    scene: "hills",
    colors: ["#8FD0E6", "#C8E9DA", "#EAF6E7"],
    tint: "#3F8F5B",
  },
  {
    key: "yagmur",
    label: "Sakin Yağmur",
    scene: "rain",
    colors: ["#4C6A85", "#7C97AE", "#C4D3DE"],
    tint: "#5B7C99",
  },
  {
    key: "nefes",
    label: "Nefes",
    scene: "breath",
    colors: ["#A8452F", "#C9765C", "#F0C7B4"],
    tint: "#B55340",
  },
];

export const normalizePresetKey = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return raw.startsWith(ROOM_COVER_PREFIX)
    ? raw.slice(ROOM_COVER_PREFIX.length)
    : raw;
};

export const isRoomCoverPreset = (value) =>
  String(value || "")
    .trim()
    .startsWith(ROOM_COVER_PREFIX);

export const parseRoomCoverPreset = (value) => {
  const key = normalizePresetKey(value);
  if (!key) return null;
  return ROOM_COVER_PRESETS.find((preset) => preset.key === key) || null;
};

export const toRoomCoverPresetValue = (key) =>
  key ? `${ROOM_COVER_PREFIX}${normalizePresetKey(key)}` : "";

const range = (count) => Array.from({ length: count }, (_, index) => index);

// Kabarik, alti duz bulut
function CloudPuff({ cx, cy, scale = 14, fill = "#FFFFFF", opacity = 0.8 }) {
  return (
    <G opacity={opacity}>
      <Ellipse cx={cx} cy={cy} rx={scale * 1.7} ry={scale * 0.5} fill={fill} />
      <Circle cx={cx - scale * 0.85} cy={cy - scale * 0.15} r={scale * 0.6} fill={fill} />
      <Circle cx={cx + scale * 0.05} cy={cy - scale * 0.55} r={scale * 0.82} fill={fill} />
      <Circle cx={cx + scale * 0.9} cy={cy - scale * 0.05} r={scale * 0.55} fill={fill} />
    </G>
  );
}

// Tum sahnelerde ortak: ustte hafif isik, altta hafif golge -> derinlik
function DepthOverlay({ id }) {
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}-top`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.16" />
          <Stop offset="0.4" stopColor="#FFFFFF" stopOpacity="0" />
        </LinearGradient>
        <LinearGradient id={`${id}-bot`} x1="0" y1="1" x2="0" y2="0">
          <Stop offset="0" stopColor="#000000" stopOpacity="0.16" />
          <Stop offset="0.5" stopColor="#000000" stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="320" height="130" fill={`url(#${id}-top)`} />
      <Rect x="0" y="0" width="320" height="130" fill={`url(#${id}-bot)`} />
    </>
  );
}

function Scene({ scene, uid }) {
  if (scene === "waves") {
    return (
      <G>
        <Defs>
          <RadialGradient
            id={`${uid}-sun`}
            cx="0.82"
            cy="0.18"
            r="0.5"
            gradientUnits="objectBoundingBox"
          >
            <Stop offset="0" stopColor="#FFF7E8" stopOpacity="0.9" />
            <Stop offset="1" stopColor="#FFF7E8" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id={`${uid}-w1`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.28" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.1" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="320" height="130" fill={`url(#${uid}-sun)`} />
        <Circle cx={258} cy={26} r={13} fill="#FFF7E8" opacity={0.85} />
        <Path
          d="M0,80 C 50,64 95,96 150,82 C 205,68 255,98 320,80 L320,130 L0,130 Z"
          fill="#FFFFFF"
          opacity={0.1}
        />
        <Path
          d="M0,94 C 55,80 100,110 155,95 C 215,79 262,108 320,92 L320,130 L0,130 Z"
          fill={`url(#${uid}-w1)`}
        />
        <Path
          d="M0,94 C 55,80 100,110 155,95 C 215,79 262,108 320,92"
          stroke="#FFFFFF"
          strokeWidth={1.4}
          strokeOpacity={0.5}
          fill="none"
        />
        <Path
          d="M0,110 C 60,98 108,122 160,110 C 220,96 268,120 320,108 L320,130 L0,130 Z"
          fill="#FFFFFF"
          opacity={0.32}
        />
        <Path
          d="M0,110 C 60,98 108,122 160,110 C 220,96 268,120 320,108"
          stroke="#FFFFFF"
          strokeWidth={1.6}
          strokeOpacity={0.65}
          fill="none"
        />
      </G>
    );
  }

  if (scene === "sunrise") {
    return (
      <G>
        <Defs>
          <RadialGradient
            id={`${uid}-glow`}
            cx="0.72"
            cy="0.62"
            r="0.6"
            gradientUnits="objectBoundingBox"
          >
            <Stop offset="0" stopColor="#FFF3DE" stopOpacity="0.95" />
            <Stop offset="0.55" stopColor="#FCD9AE" stopOpacity="0.45" />
            <Stop offset="1" stopColor="#FCD9AE" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id={`${uid}-h1`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#E7936B" stopOpacity="0.55" />
            <Stop offset="1" stopColor="#D97C55" stopOpacity="0.7" />
          </LinearGradient>
          <LinearGradient id={`${uid}-h2`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#C86A4A" stopOpacity="0.6" />
            <Stop offset="1" stopColor="#A9543A" stopOpacity="0.8" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="320" height="130" fill={`url(#${uid}-glow)`} />
        {range(9).map((i) => {
          const angle = -96 + i * 15;
          const rad = (angle * Math.PI) / 180;
          return (
            <Path
              key={`ray-${i}`}
              d={`M232,74 L${232 + Math.cos(rad) * 52},${74 + Math.sin(rad) * 52}`}
              stroke="#FFF6EA"
              strokeWidth={2.2}
              strokeLinecap="round"
              opacity={0.18}
            />
          );
        })}
        <Circle cx={232} cy={74} r={20} fill="#FFF7EC" opacity={0.96} />
        <Circle cx={232} cy={74} r={26} fill="#FFF7EC" opacity={0.18} />
        {[
          [72, 34],
          [88, 30],
        ].map(([x, y], i) => (
          <Path
            key={`bird-${i}`}
            d={`M${x},${y} q 5,-5 10,0 q 5,-5 10,0`}
            stroke="#FFF1E4"
            strokeWidth={1.6}
            strokeLinecap="round"
            fill="none"
            opacity={0.6}
          />
        ))}
        <Path
          d="M0,90 Q 80,66 175,88 T 320,84 L320,130 L0,130 Z"
          fill={`url(#${uid}-h1)`}
        />
        <Path
          d="M0,110 Q 100,88 205,108 T 320,104 L320,130 L0,130 Z"
          fill={`url(#${uid}-h2)`}
        />
      </G>
    );
  }

  if (scene === "moon") {
    const stars = [
      [34, 26, 1.6],
      [58, 52, 1.1],
      [96, 20, 1.3],
      [128, 40, 1.8],
      [166, 24, 1],
      [198, 46, 1.4],
      [232, 20, 1.1],
      [286, 34, 1.7],
      [300, 60, 1.1],
      [150, 66, 1.2],
      [74, 78, 1],
      [258, 74, 1.3],
    ];
    return (
      <G>
        <Defs>
          <RadialGradient
            id={`${uid}-mglow`}
            cx="0.5"
            cy="0.5"
            r="0.5"
            gradientUnits="objectBoundingBox"
          >
            <Stop offset="0" stopColor="#FDF6E3" stopOpacity="0.55" />
            <Stop offset="1" stopColor="#FDF6E3" stopOpacity="0" />
          </RadialGradient>
          <Mask id={`${uid}-crescent`}>
            <Circle cx={252} cy={40} r={19} fill="#FFFFFF" />
            <Circle cx={261} cy={35} r={17} fill="#000000" />
          </Mask>
        </Defs>
        <Circle cx={252} cy={40} r={44} fill={`url(#${uid}-mglow)`} />
        <Path
          d="M40,44 q 60,-26 130,-6 q 70,20 130,2"
          stroke="#FFFFFF"
          strokeWidth={14}
          strokeOpacity={0.05}
          strokeLinecap="round"
          fill="none"
        />
        {stars.map(([cx, cy, r], i) => (
          <Circle
            key={`star-${i}`}
            cx={cx}
            cy={cy}
            r={r}
            fill="#FFFFFF"
            opacity={0.55 + (i % 3) * 0.18}
          />
        ))}
        {[
          [110, 30],
          [214, 62],
        ].map(([x, y], i) => (
          <Path
            key={`spark-${i}`}
            d={`M${x},${y - 4} L${x},${y + 4} M${x - 4},${y} L${x + 4},${y}`}
            stroke="#FFFFFF"
            strokeWidth={1}
            strokeLinecap="round"
            opacity={0.8}
          />
        ))}
        <Circle
          cx={252}
          cy={40}
          r={19}
          fill="#FDF6E3"
          mask={`url(#${uid}-crescent)`}
        />
        <Path
          d="M0,100 Q 90,78 180,98 T 320,94 L320,130 L0,130 Z"
          fill="#171A3E"
          opacity={0.6}
        />
        <Path
          d="M0,116 Q 110,102 210,116 T 320,112 L320,130 L0,130 Z"
          fill="#10123A"
          opacity={0.7}
        />
      </G>
    );
  }

  if (scene === "hills") {
    return (
      <G>
        <Defs>
          <RadialGradient
            id={`${uid}-hsun`}
            cx="0.2"
            cy="0.24"
            r="0.5"
            gradientUnits="objectBoundingBox"
          >
            <Stop offset="0" stopColor="#FFF7E0" stopOpacity="0.9" />
            <Stop offset="1" stopColor="#FFF7E0" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id={`${uid}-hb`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#7FC08C" />
            <Stop offset="1" stopColor="#4E9A63" />
          </LinearGradient>
          <LinearGradient id={`${uid}-hf`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#5BA871" />
            <Stop offset="1" stopColor="#3C8253" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="320" height="130" fill={`url(#${uid}-hsun)`} />
        <Circle cx={58} cy={30} r={13} fill="#FFFBEA" opacity={0.95} />
        <Circle cx={58} cy={30} r={20} fill="#FFFBEA" opacity={0.2} />
        <CloudPuff cx={244} cy={32} scale={13} opacity={0.78} />
        <CloudPuff cx={288} cy={22} scale={8} opacity={0.6} />
        <Path
          d="M0,78 Q 90,50 175,74 T 320,68 L320,130 L0,130 Z"
          fill="#FFFFFF"
          opacity={0.28}
        />
        <Path
          d="M0,96 Q 80,72 170,92 T 320,86 L320,130 L0,130 Z"
          fill={`url(#${uid}-hb)`}
        />
        <Path
          d="M0,116 Q 110,96 210,114 T 320,110 L320,130 L0,130 Z"
          fill={`url(#${uid}-hf)`}
        />
        {[
          [210, 100],
          [232, 106],
          [248, 101],
        ].map(([x, y], i) => (
          <G key={`tree-${i}`}>
            <Rect x={x - 1.4} y={y} width={2.8} height={9} fill="#3A6B45" />
            <Circle cx={x} cy={y - 2} r={7} fill="#2F7A4B" />
          </G>
        ))}
      </G>
    );
  }

  if (scene === "rain") {
    const drops = [];
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        drops.push([
          8 + col * 27 + row * 11,
          22 + row * 24,
          6 + ((col + row) % 3) * 3,
        ]);
      }
    }
    return (
      <G>
        <Defs>
          <LinearGradient id={`${uid}-cloud`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.32" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.1" />
          </LinearGradient>
        </Defs>
        <CloudPuff cx={78} cy={30} scale={17} fill={`url(#${uid}-cloud)`} opacity={1} />
        <CloudPuff cx={180} cy={24} scale={14} fill={`url(#${uid}-cloud)`} opacity={1} />
        <CloudPuff cx={262} cy={30} scale={16} fill={`url(#${uid}-cloud)`} opacity={1} />
        {drops.map(([x, y, len], i) => (
          <Path
            key={`drop-${i}`}
            d={`M${x},${y} l -3,${len}`}
            stroke="#FFFFFF"
            strokeWidth={1.4}
            strokeLinecap="round"
            opacity={0.22 + (i % 3) * 0.12}
          />
        ))}
        <Path
          d="M0,112 Q 110,100 210,111 T 320,109 L320,130 L0,130 Z"
          fill="#FFFFFF"
          opacity={0.16}
        />
        {[
          [70, 122, 22],
          [170, 125, 30],
          [260, 121, 20],
        ].map(([cx, cy, rx], i) => (
          <Ellipse
            key={`rip-${i}`}
            cx={cx}
            cy={cy}
            rx={rx}
            ry={3}
            stroke="#FFFFFF"
            strokeOpacity={0.35}
            strokeWidth={1}
            fill="none"
          />
        ))}
      </G>
    );
  }

  if (scene === "breath") {
    return (
      <G>
        <Defs>
          <RadialGradient
            id={`${uid}-bc`}
            cx="0.5"
            cy="0.5"
            r="0.5"
            gradientUnits="objectBoundingBox"
          >
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.7" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={160} cy={65} r={58} fill={`url(#${uid}-bc)`} />
        {[52, 40, 28, 17].map((r, i) => (
          <Circle
            key={`ring-${i}`}
            cx={160}
            cy={65}
            r={r}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={1.6}
            opacity={0.14 + i * 0.07}
          />
        ))}
        <Circle cx={160} cy={65} r={8} fill="#FFFFFF" opacity={0.65} />
        {[
          [60, 34, 2],
          [250, 30, 1.6],
          [86, 100, 1.8],
          [244, 104, 2.2],
          [40, 74, 1.4],
          [288, 78, 1.6],
        ].map(([cx, cy, r], i) => (
          <Circle
            key={`p-${i}`}
            cx={cx}
            cy={cy}
            r={r}
            fill="#FFFFFF"
            opacity={0.4}
          />
        ))}
      </G>
    );
  }

  return null;
}

export function RoomCoverArt({
  presetKey,
  style,
  borderRadius = 0,
  blurRadius = 0,
  width = "100%",
  height = "100%",
}) {
  const reactId = useId();
  const uid = String(reactId).replace(/[^a-zA-Z0-9_-]/g, "");
  const preset = parseRoomCoverPreset(presetKey) || ROOM_COVER_PRESETS[0];
  const bgId = `${uid}-bg`;
  const blurId = `${uid}-blur`;
  const stops = preset.colors;
  const art = (
    <>
      <Rect x="0" y="0" width="320" height="130" rx={borderRadius} ry={borderRadius} fill={`url(#${bgId})`} />
      <Scene scene={preset.scene} uid={uid} />
      <DepthOverlay id={`${uid}-d`} />
    </>
  );

  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 320 130"
      preserveAspectRatio="xMidYMid slice"
      style={style}
    >
      <Defs>
        {blurRadius > 0 && (
          <Filter id={blurId}>
            <FeGaussianBlur stdDeviation={blurRadius} />
          </Filter>
        )}
        <LinearGradient id={bgId} x1="0.1" y1="0" x2="0.9" y2="1">
          {stops.map((color, index) => (
            <Stop
              key={index}
              offset={index / (stops.length - 1)}
              stopColor={color}
            />
          ))}
        </LinearGradient>
      </Defs>
      {blurRadius > 0 ? <G filter={`url(#${blurId})`}>{art}</G> : art}
    </Svg>
  );
}

export default RoomCoverArt;
