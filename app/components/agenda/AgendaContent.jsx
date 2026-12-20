import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { AGENDA } from "../../src/theme/agenda";
import { IMAGE_WIDTH, SIDE_IMAGE_WIDTH, agendaImagesOf, agendaParagraphs, agendaStyleOf, splitForInlineImage } from "../../src/lib/agendaStyle";
import { resolveMediaUrl } from "../../src/lib/mediaUrl";
import { trHyphenate } from "../../src/lib/trHyphen";
import AgendaImage from "../AgendaImage";
import AgendaImageViewer from "./AgendaImageViewer";
import AgendaRule from "./AgendaRule";

const INK = "#1F1B17";
const BODY = "#524B43";
const MUTED = "#8A8379";

function Tile({ img, widthPct, onOpen }) {
  return (
    <View style={{ width: `${widthPct}%`, marginBottom: 10 }}>
      <TouchableOpacity activeOpacity={0.9} accessibilityRole="imagebutton" accessibilityLabel={img.caption || "Görseli büyüt"} onPress={() => onOpen(img.index)}>
        <AgendaImage uri={img.src} style={styles.image} />
      </TouchableOpacity>
      {img.caption ? <Text style={styles.caption}>{img.caption}</Text> : null}
    </View>
  );
}

// Gundem sayfasinin govdesi: gorseller (yer/boyut/yon/alt yazi), baslik, cizgi ve metin.
// Gorsele dokununca tam ekran acilir. Stil alanlari yoksa eski gorunum kullanilir.
export default function AgendaContent({ agenda, kicker, titleStyle }) {
  const [viewer, setViewer] = useState(null);
  const stil = useMemo(() => agendaStyleOf(agenda), [agenda]);
  const images = useMemo(
    () => agendaImagesOf(agenda).map(img => ({ ...img, src: resolveMediaUrl(img.src) })).filter(img => img.src).map((img, index) => ({ ...img, index })),
    [agenda],
  );
  const paragraphs = useMemo(() => agendaParagraphs(agenda?.description), [agenda?.description]);

  const of = layout => images.filter(img => img.layout === layout);
  const block = list => list.map(img => <Tile key={img.index} img={img} widthPct={IMAGE_WIDTH[img.size]} onOpen={setViewer} />);
  const sideLeft = images.filter(img => img.layout === "side" && img.side === "left");
  const sideRight = images.filter(img => img.layout === "side" && img.side === "right");
  const bothSides = sideLeft.length > 0 && sideRight.length > 0;
  const [colH, setColH] = useState({ left: 0, right: 0 });
  const sideColumn = (list, key) => {
    if (!list.length) return null;
    const widest = Math.max(...list.map(img => SIDE_IMAGE_WIDTH[img.size]));
    const column = bothSides ? Math.min(widest, 30) : widest;
    return (
      <View style={{ width: `${column}%` }} onLayout={e => { const h = Math.round(e.nativeEvent.layout.height); setColH(prev => (prev[key] === h ? prev : { ...prev, [key]: h })); }}>
        {list.map(img => <Tile key={img.index} img={img} widthPct={Math.min(100, (SIDE_IMAGE_WIDTH[img.size] / widest) * 100)} onOpen={setViewer} />)}
      </View>
    );
  };

  const textStyle = { fontFamily: AGENDA.serif, color: BODY, fontSize: stil.fontSize, lineHeight: stil.lineHeight, textAlign: "justify" };
  const quoteSize = stil.fontSize * 1.2;
  const quoteLine = Math.round(quoteSize * 1.4);
  const paragraph = (text, i, first, extra = {}) => {
    if (/^>\s*/.test(text)) {
      return (
        <View key={i} style={[styles.quote, { borderLeftColor: stil.accent }, extra.style]}>
          <Text onTextLayout={extra.onTextLayout} style={[styles.quoteText, { fontSize: quoteSize, lineHeight: quoteLine }]} android_hyphenationFrequency="full">{trHyphenate(text.replace(/^>\s*/, ""))}</Text>
        </View>
      );
    }
    const letters = Array.from(text);
    return (
      <Text key={i} onTextLayout={extra.onTextLayout} style={[textStyle, styles.paragraph, extra.style]} android_hyphenationFrequency="full">
        {first && stil.dropCap
          ? <><Text style={{ fontSize: Math.round(stil.lineHeight * 0.85), fontWeight: "700", color: stil.accent }}>{letters[0]}</Text>{trHyphenate(letters.slice(1).join(""))}</>
          : trHyphenate(text)}
      </Text>
    );
  };

  // Android'de ic ice Text'in satir yuksekligi butun paragrafa yayilir; dar sutunda iki yana yaslama da aralik acar.
  const inline = of("inline");
  const sideImgH = Math.max(colH.left, colH.right);
  const flowSide = inline.length === 0 && paragraphs.length > 0 && (sideLeft.length > 0 || sideRight.length > 0);
  const renderBody = extra => {
    if (inline.length && paragraphs.length) {
      const [before, after] = splitForInlineImage(paragraphs);
      return <>{before.map((t, i) => paragraph(t, i, i === 0, extra))}<View style={styles.inlineBlock}>{block(inline)}</View>{after.map((t, i) => paragraph(t, i + before.length, false, extra))}</>;
    }
    if (paragraphs.length) return paragraphs.map((t, i) => paragraph(t, i, i === 0, extra));
    return inline.length ? <View style={styles.inlineBlock}>{block(inline)}</View> : null;
  };
  const body = renderBody();

  const [lineMap, setLineMap] = useState({});
  const [textW, setTextW] = useState(0);
  const measure = useCallback((i, e) => {
    const texts = (e?.nativeEvent?.lines || []).map(l => l.text);
    setLineMap(prev => (JSON.stringify(prev[i]) === JSON.stringify(texts) ? prev : { ...prev, [i]: texts }));
  }, []);
  // Yanda gorsel varken metin gorselin bittigi satirdan sonra tam genislige gecer.
  const flow = (() => {
    const ready = flowSide && sideImgH > 0 && textW > 0 && paragraphs.every((_, i) => lineMap[i]);
    if (!ready) return null;
    const narrow = [];
    const rest = [];
    let y = 0;
    let wide = false;
    paragraphs.forEach((text, i) => {
      if (wide) { rest.push({ text, i }); return; }
      const lines = lineMap[i];
      const isQuote = /^>\s*/.test(text);
      const lh = isQuote ? quoteLine : stil.lineHeight;
      const need = lines.length * lh + (isQuote ? 20 : 8);
      const fit = Math.floor((sideImgH - y) / lh);
      if (fit >= lines.length) { narrow.push({ text, i }); y += need; return; }
      wide = true;
      if (!isQuote && fit >= 2) {
        // Cihaz satir sonundaki boslugu veriyorsa ona bak; vermiyorsa tire ile bitmeyen satir kelime sinirindadir.
        const stripped = lines.slice(0, -1).every(t => !/\s$/.test(t));
        const hy = /[\u00AD-]$/;
        // Satirlari birlestir: tireyle biten satirda kelime devam eder (bosluk koyma), digerlerinde bosluk koru.
        const joinLines = arr => arr.reduce((s, t, idx) => {
          if (idx === arr.length - 1) return s + t;
          return s + (hy.test(t) ? t.replace(hy, "") : (stripped ? t + " " : t));
        }, "");
        for (let k = Math.min(fit, lines.length - 1); k >= 2; k--) {
          const last = lines[k - 1];
          const wordBreak = stripped ? !hy.test(last) : /\s$/.test(last);
          if (wordBreak) {
            narrow.push({ text: joinLines(lines.slice(0, k)).trimEnd(), i });
            rest.push({ text: joinLines(lines.slice(k)).trimStart(), i, cont: true });
            return;
          }
          if (hy.test(last)) {
            // Tireli satirda bol: gorselin yanindaki son satir tireyle biter, kalan tam genislikte surer.
            narrow.push({ text: joinLines(lines.slice(0, k - 1).concat(last.replace(hy, ""))) + "-", i });
            rest.push({ text: joinLines(lines.slice(k)).trimStart(), i, cont: true });
            return;
          }
        }
      }
      rest.push({ text, i });
    });
    return { narrow, rest };
  })();

  const top = of("top");
  const bottom = of("bottom");
  return (
    <View>
      {top.length ? <View style={styles.topBlock}>{block(top)}</View> : null}
      {kicker}
      <Text accessibilityRole="header" style={[styles.title, titleStyle]}>{agenda?.title || "Gündem"}</Text>
      <AgendaRule ruleStyle={stil.ruleStyle} ruleColor={stil.ruleColor} accent={stil.accent} />
      {sideLeft.length || sideRight.length ? (
        <View>
          <View style={styles.sideRow}>
            {sideColumn(sideLeft, "left")}
            <View style={styles.sideText} onLayout={e => setTextW(Math.floor(e.nativeEvent.layout.width))}>
              {flowSide && textW > 0 ? (
                <View pointerEvents="none" style={styles.hidden}>
                  {paragraphs.map((t, i) => paragraph(t, `m${i}`, i === 0, { style: [styles.narrow, styles.measure], onTextLayout: e => measure(i, e) }))}
                </View>
              ) : null}
              {flow ? flow.narrow.map(({ text, i }) => paragraph(text, i, i === 0, { style: styles.narrow })) : renderBody({ style: styles.narrow })}
            </View>
            {sideColumn(sideRight, "right")}
          </View>
          {flow && flow.rest.length ? <View style={styles.restBlock}>{flow.rest.map(({ text, i, cont }) => paragraph(text, `r${i}`, i === 0 && !cont))}</View> : null}
        </View>
      ) : body}
      {bottom.length ? <View style={styles.bottomBlock}>{block(bottom)}</View> : null}
      {viewer !== null ? <AgendaImageViewer images={images} startIndex={viewer} onClose={() => setViewer(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  image: { width: "100%", borderRadius: 10 },
  caption: { marginTop: 5, fontSize: 11, lineHeight: 15, fontStyle: "italic", color: MUTED },
  topBlock: { marginBottom: 8 },
  bottomBlock: { marginTop: 8 },
  inlineBlock: { marginVertical: 6 },
  title: { marginTop: 4, fontFamily: AGENDA.serif, fontSize: 23, lineHeight: 30, fontWeight: "700", color: INK },
  paragraph: { marginBottom: 8 },
  narrow: { textAlign: "left" },
  quote: { borderLeftWidth: 3, paddingLeft: 12, marginVertical: 6, marginBottom: 14 },
  quoteText: { fontFamily: AGENDA.serif, fontStyle: "italic", color: INK },
  sideRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  sideText: { flex: 1 },
  hidden: { position: "absolute", top: 0, left: 0, right: 0, opacity: 0 },
  measure: { position: "absolute", top: 0, left: 0, right: 0 },
  restBlock: { marginTop: 2 },
});
