import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, G, LinearGradient, Line, Path, Rect, Stop } from "react-native-svg";

const INK = "#1F1B17";
const GRAY = "#9CA3AF";

const star = (cx, cy, r) => `M${cx} ${cy - r} L${cx + r * 0.28} ${cy - r * 0.28} L${cx + r} ${cy} L${cx + r * 0.28} ${cy + r * 0.28} L${cx} ${cy + r} L${cx - r * 0.28} ${cy + r * 0.28} L${cx - r} ${cy} L${cx - r * 0.28} ${cy - r * 0.28}Z`;

// Ortadaki suslu simgeler (24x24 cizim). Web admin onizlemesiyle ayni yollar.
const SYMBOLS = {
  infinity: { filled: false, paths: ["M12 12 C14 8.5 17 7.5 19 8.5 C21.5 9.8 21.5 14.2 19 15.5 C17 16.5 14 15.5 12 12 C10 8.5 7 7.5 5 8.5 C2.5 9.8 2.5 14.2 5 15.5 C7 16.5 10 15.5 12 12Z"] },
  ornament: { filled: false, paths: ["M12 3 C17.5 7 17.5 14 12 21 C6.5 14 6.5 7 12 3Z", "M12 7 V18"] },
  stars: { filled: true, paths: [star(4, 12, 4), star(12, 12, 6.5), star(20, 12, 4)] },
  moon: { filled: true, paths: ["M15.5 3.5 A9 9 0 1 0 20.5 16 A7.2 7.2 0 0 1 15.5 3.5Z", star(19, 7, 3)] },
  lotus: { filled: false, paths: ["M12 4 C14.6 7.6 14.6 12 12 15.5 C9.4 12 9.4 7.6 12 4Z", "M12 15.5 C8 15 4.8 12.6 3.6 8.6 C7.6 8.6 10.6 10.6 12 15.5Z", "M12 15.5 C16 15 19.2 12.6 20.4 8.6 C16.4 8.6 13.4 10.6 12 15.5Z", "M12 15.5 C7.4 16.4 3.6 15 1.8 12 C5.8 11.4 9.6 12.8 12 15.5Z", "M12 15.5 C16.6 16.4 20.4 15 22.2 12 C18.2 11.4 14.4 12.8 12 15.5Z", "M4 19.5 H20"] },
  bird: { filled: true, paths: ["M2.5 13.5 C5.5 8.5 9.8 8.4 12 12.4 C14.2 8.4 18.5 8.5 21.5 13.5 C18.4 11.8 14.6 12.4 12 16 C9.4 12.4 5.6 11.8 2.5 13.5Z"] },
};
const SYMBOL_SIZE = 26;

// Gundem basligi altindaki cizgi. "double" eski gorunumdur (iki ince cizgi).
export default function AgendaRule({ ruleStyle = "double", ruleColor = "ink", accent = "#A34A38" }) {
  const [width, setWidth] = useState(0);
  const color = ruleColor === "accent" ? accent : ruleColor === "gray" ? GRAY : INK;

  if (ruleStyle === "none") return <View style={styles.gap} />;
  if (ruleStyle === "double") {
    const line = { height: 1, backgroundColor: color, opacity: ruleColor === "ink" ? 0.55 : 0.9 };
    return <View style={styles.double}><View style={line} /><View style={line} /></View>;
  }

  const symbol = SYMBOLS[ruleStyle];
  const height = symbol ? SYMBOL_SIZE : 10;
  let body = null;
  if (width > 0) {
    const mid = height / 2;
    if (ruleStyle === "wavy") {
      let d = `M0 ${mid}`;
      for (let x = 0; x < width; x += 12) d += ` Q${x + 3} ${mid - 4} ${x + 6} ${mid} T${x + 12} ${mid}`;
      body = <Path d={d} fill="none" stroke={color} strokeWidth={1.3} />;
    } else if (ruleStyle === "fade") {
      body = (
        <>
          <Defs>
            <LinearGradient id="agendaFade" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={color} stopOpacity="0" />
              <Stop offset="0.5" stopColor={color} stopOpacity="1" />
              <Stop offset="1" stopColor={color} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y={mid - 0.75} width={width} height="1.5" fill="url(#agendaFade)" />
        </>
      );
    } else if (ruleStyle === "dotted") {
      body = <Line x1="1" y1={mid} x2={width} y2={mid} stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeDasharray="0.1 5" />;
    } else if (ruleStyle === "dashed") {
      body = <Line x1="0" y1={mid} x2={width} y2={mid} stroke={color} strokeWidth={1.5} strokeDasharray="8 5" />;
    } else if (symbol) {
      const lineEnd = width / 2 - SYMBOL_SIZE / 2 - 8;
      const scale = SYMBOL_SIZE / 24;
      body = (
        <>
          <Defs>
            <LinearGradient id="agendaLeft" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={color} stopOpacity="0" />
              <Stop offset="1" stopColor={color} stopOpacity="1" />
            </LinearGradient>
            <LinearGradient id="agendaRight" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={color} stopOpacity="1" />
              <Stop offset="1" stopColor={color} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y={mid - 0.5} width={Math.max(0, lineEnd)} height="1" fill="url(#agendaLeft)" />
          <Rect x={width - Math.max(0, lineEnd)} y={mid - 0.5} width={Math.max(0, lineEnd)} height="1" fill="url(#agendaRight)" />
          <G transform={`translate(${width / 2 - SYMBOL_SIZE / 2} 0) scale(${scale})`} fill={symbol.filled ? color : "none"} stroke={symbol.filled ? "none" : color} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round">
            {symbol.paths.map((d, i) => <Path key={i} d={d} />)}
          </G>
        </>
      );
    }
  }
  return (
    <View style={styles.gap} onLayout={e => setWidth(Math.floor(e.nativeEvent.layout.width))} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={width || "100%"} height={height}>{body}</Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  double: { gap: 3, marginTop: 6, marginBottom: 8 },
  gap: { marginTop: 6, marginBottom: 8 },
});
