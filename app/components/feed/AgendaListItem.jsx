import { Ionicons } from "@expo/vector-icons";
import { Animated, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { FEED, feedGeometry } from "../../src/theme/feed";
import { AGENDA } from "../../src/theme/agenda";
import { agendaCategoryLabel, agendaDateLabel } from "../../src/lib/agendaPresentation";

export function AgendaMetadata({ agenda }) {
  const date = agendaDateLabel(agenda.published_at || agenda.created_at);
  return (
    <View style={styles.metadata}>
      {/* Varsayilan "Gundem" etiketi gosterilmez; yalniz ozel etiket. */}
      {agendaCategoryLabel(agenda) !== "Gündem" ? (
        <>
          <View style={styles.categoryMark} />
          <Text style={styles.category}>{agendaCategoryLabel(agenda)}</Text>
        </>
      ) : null}
      {date ? <Text style={styles.date}>{date}</Text> : null}
    </View>
  );
}

export function AgendaMasthead({ date = new Date() }) {
  const { width } = useWindowDimensions();
  const issueDate = date.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long" });
  return (
    <View style={[styles.masthead, { paddingHorizontal: feedGeometry(width).inset }]}>
      <View style={styles.mastheadBody}>
        <View style={styles.mastheadHeading}>
          <View style={styles.mastheadIcon}><Ionicons name="newspaper-outline" size={18} color={AGENDA.accent} /></View>
          <Text accessibilityRole="header" style={styles.mastheadTitle}>Gündem</Text>
        </View>
        <Text style={styles.editionDate}>{issueDate}</Text>
      </View>
      <View style={styles.headerRule}><View style={styles.headerAccent} /></View>
    </View>
  );
}

export default function AgendaListItem({ agenda, onPress, featured = false, column = false }) {
  const { width } = useWindowDimensions();
  const count = Math.max(0, Number(agenda.post_count) || 0);
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${agenda.title || "Gündem"}, ${count} paylaşım. Gündemi aç.`} activeOpacity={0.7} onPress={onPress} style={[styles.row, { paddingHorizontal: feedGeometry(width).inset }, column && styles.columnRow]}>
      <View style={[styles.article, featured && styles.leadArticle, column && styles.columnArticle]}>
        <View style={styles.articleTop}>
          <AgendaMetadata agenda={agenda} />
          {featured && <Text style={styles.leadLabel}>MANŞET</Text>}
        </View>
        <Text accessibilityRole="header" style={[styles.title, featured && styles.leadTitle, column && styles.columnTitle]}>{agenda.title || "Gündem"}</Text>
        {agenda.description ? <Text numberOfLines={featured ? 4 : 3} style={[styles.description, featured && styles.leadDescription, column && styles.columnDescription]}>{agenda.description}</Text> : null}
        <View style={[styles.footer, column && styles.columnFooter]}>
          <View style={styles.participation}>
            <Ionicons name="chatbubble-outline" size={13} color={AGENDA.secondary} />
            <Text style={styles.count}>{count} paylaşım</Text>
          </View>
          <View style={styles.readLink}>
            <Text style={styles.readText}>{column ? "Oku" : "Gündemi oku"}</Text>
            <Ionicons name="arrow-forward" size={15} color={AGENDA.accent} />
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export function AgendaNewspaper({ agendas, onOpen }) {
  const { width, fontScale = 1 } = useWindowDimensions();
  const twoColumns = width >= 360 && fontScale <= 1.25;
  const lead = agendas[0];
  const remaining = agendas.slice(1);
  const pairs = [];
  for (let index = 0; index < remaining.length; index += 2) pairs.push(remaining.slice(index, index + 2));
  return (
    <View style={styles.newspaper}>
      <AgendaMasthead />
      {lead && <AgendaListItem agenda={lead} featured onPress={() => onOpen(lead)} />}
      {remaining.length > 0 && <View style={[styles.continued, { marginHorizontal: feedGeometry(width).inset }]}>
        <Text style={styles.continuedLabel}>Diğer gündemler</Text>
        <View style={styles.continuedRule} />
      </View>}
      {twoColumns ? pairs.map((pair, index) => pair.length === 1 ? (
        <AgendaListItem key={pair[0].id || index} agenda={pair[0]} onPress={() => onOpen(pair[0])} />
      ) : (
        <View key={index} style={[styles.columns, { marginHorizontal: feedGeometry(width).inset }]}>
          {pair.map((agenda, columnIndex) => (
            <View key={agenda.id || columnIndex} style={[styles.column, columnIndex > 0 && styles.secondColumn]}>
              <AgendaListItem agenda={agenda} column onPress={() => onOpen(agenda)} />
            </View>
          ))}
        </View>
      )) : remaining.map((agenda, index) => <AgendaListItem key={agenda.id || index} agenda={agenda} onPress={() => onOpen(agenda)} />)}
      {agendas.length > 0 && <View style={[styles.editionFooter, { marginHorizontal: feedGeometry(width).inset }]}>
        <Text style={styles.editionFooterText}>Gündem · {agendas.length} konu</Text>
      </View>}
    </View>
  );
}

export function AgendaListSkeleton({ animatedStyle }) {
  const { width } = useWindowDimensions();
  return <View accessible accessibilityLabel="Gündemler yükleniyor" accessibilityState={{ busy: true }}>
    {[0, 1, 2].map(key => <View key={key} style={[styles.row, { paddingHorizontal: feedGeometry(width).inset }]}>
      <Animated.View style={[styles.article, styles.placeholderBody, animatedStyle]}>
        <View style={[styles.placeholder, { width: "35%", height: 10 }]} />
        <View style={[styles.placeholder, { width: "88%", height: key === 0 ? 24 : 20 }]} />
        <View style={[styles.placeholder, { width: "70%", height: 18 }]} />
        <View style={[styles.placeholder, { width: "96%", height: 12 }]} />
        <View style={[styles.placeholder, { width: "76%", height: 12 }]} />
        <View style={[styles.placeholder, { width: "28%", height: 10 }]} />
      </Animated.View>
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  newspaper: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", backgroundColor: AGENDA.paper, paddingBottom: 18 },
  continued: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 12, paddingBottom: 2 },
  continuedLabel: { color: AGENDA.ink, fontSize: 13, lineHeight: 19, fontWeight: "600" },
  continuedRule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: AGENDA.rule },
  columns: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: AGENDA.rule },
  column: { flex: 1, minWidth: 0, paddingRight: 12 },
  secondColumn: { paddingRight: 0, paddingLeft: 12, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: AGENDA.rule },
  columnRow: { flex: 1, width: "100%", paddingHorizontal: 0, alignSelf: "stretch" },
  columnArticle: { flex: 1, borderBottomWidth: 0, paddingVertical: 14 },
  columnTitle: { fontSize: 16, lineHeight: 23, letterSpacing: -0.2 },
  columnDescription: { fontSize: 12, lineHeight: 19, color: AGENDA.secondary },
  columnFooter: { paddingTop: 12, marginTop: "auto", gap: 7 },
  editionFooter: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, borderTopWidth: 1, borderTopColor: AGENDA.rule, marginTop: 4, paddingTop: 9 },
  editionFooterText: { color: AGENDA.secondary, fontSize: 9, lineHeight: 14 },
  masthead: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", backgroundColor: AGENDA.paper, paddingTop: 16 },
  mastheadBody: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, paddingBottom: 14 },
  mastheadHeading: { flexDirection: "row", alignItems: "center", gap: 9 },
  mastheadIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: AGENDA.accentSoft, alignItems: "center", justifyContent: "center" },
  mastheadTitle: { fontSize: 20, lineHeight: 28, fontWeight: "700", letterSpacing: -0.4, color: AGENDA.ink },
  editionDate: { fontSize: 10, lineHeight: 16, color: AGENDA.secondary, flexShrink: 1 },
  headerRule: { height: 2, backgroundColor: AGENDA.rule },
  headerAccent: { width: 32, height: 2, backgroundColor: AGENDA.accent, borderRadius: 1 },
  row: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", backgroundColor: AGENDA.paper },
  article: { paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: AGENDA.rule },
  leadArticle: { padding: 14, marginTop: 14, marginBottom: 4, borderRadius: FEED.radius.media, backgroundColor: AGENDA.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: AGENDA.rule },
  articleTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 },
  metadata: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7, flexShrink: 1 },
  categoryMark: { width: 4, height: 4, borderRadius: 2, backgroundColor: AGENDA.accent },
  category: { flexShrink: 1, color: AGENDA.accent, fontSize: 10, lineHeight: 16, fontWeight: "600", letterSpacing: 0.3 },
  date: { color: AGENDA.secondary, fontSize: 10, lineHeight: 16 },
  leadLabel: { color: AGENDA.accent, fontSize: 9, lineHeight: 14, fontWeight: "600", backgroundColor: AGENDA.accentSoft, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 3 },
  title: { color: AGENDA.ink, fontFamily: AGENDA.serif, fontSize: 18, fontWeight: "700", lineHeight: 25, letterSpacing: -0.3 },
  leadTitle: { fontSize: 21, lineHeight: 29, letterSpacing: -0.3 },
  description: { marginTop: 7, fontSize: 13, lineHeight: 20, color: AGENDA.secondary },
  leadDescription: { fontSize: 13, lineHeight: 21, color: AGENDA.secondary },
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12 },
  participation: { flexDirection: "row", alignItems: "center", gap: 5 },
  count: { fontSize: 11, lineHeight: 17, color: AGENDA.secondary },
  readLink: { flexDirection: "row", alignItems: "center", gap: 6 },
  readText: { color: AGENDA.accent, fontSize: 11, lineHeight: 17, fontWeight: "600" },
  placeholder: { backgroundColor: "#EAE5DE", borderRadius: 3 },
  placeholderBody: { gap: 12 },
});
