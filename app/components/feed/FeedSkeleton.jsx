import { Animated, StyleSheet, View, useWindowDimensions } from "react-native";
import { FEED, feedGeometry } from "../../src/theme/feed";
import { useFeedAppearance } from "../../src/theme/feedAppearance";

export default function FeedSkeleton({ animatedStyle }) {
  const { width } = useWindowDimensions();
  const colors = useFeedAppearance();
  const geometry = feedGeometry(width);
  const block = (style) => (
    <Animated.View style={[styles.block, { backgroundColor: colors.border }, animatedStyle, style]} />
  );

  return (
    <View accessible accessibilityLabel="Gönderiler yükleniyor" accessibilityState={{ busy: true }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {["media", "text", "media"].map((kind, index) => (
          <View key={index} style={[styles.post, { backgroundColor: colors.background }]}>
            <View style={[styles.row, { paddingHorizontal: geometry.inset }]}>
              {block(styles.avatar)}
              <View style={styles.body}>
                <View style={styles.header}>
                  <View style={styles.identity}>
                    {block(styles.name)}
                    {block(styles.meta)}
                  </View>
                  {block(styles.more)}
                </View>
                <View style={styles.copy}>
                  {block(styles.line)}
                  {block(styles.shortLine)}
                  {kind === "text" ? block(styles.lastLine) : null}
                </View>
                {kind === "media" ? block([styles.media, { height: Math.min(geometry.content * 0.65, 190) }]) : null}
                <View style={styles.actions}>
                  {[0, 1, 2, 3].map((action) => (
                    <View key={action} style={styles.action}>
                      {block(styles.actionIcon)}
                      {block(styles.actionCount)}
                    </View>
                  ))}
                </View>
              </View>
            </View>
            <View style={[styles.separator, { backgroundColor: colors.border }]} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderRadius: 5 },
  post: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", paddingTop: FEED.space.md },
  row: { flexDirection: "row", alignItems: "flex-start", gap: FEED.avatarGap },
  avatar: { width: FEED.avatar, height: FEED.avatar, borderRadius: FEED.avatar / 2 },
  body: { flex: 1, minWidth: 0 },
  header: { minHeight: 40, marginBottom: FEED.space.xs, flexDirection: "row", alignItems: "flex-start", gap: 12 },
  identity: { flex: 1, minWidth: 0, gap: 7, paddingTop: 3 },
  name: { width: "55%", height: 14 },
  meta: { width: "72%", height: 10 },
  more: { width: 20, height: 5, marginTop: 8 },
  copy: { gap: 8, paddingTop: 4, paddingBottom: 12 },
  line: { width: "94%", height: 12 },
  shortLine: { width: "72%", height: 12 },
  lastLine: { width: "48%", height: 12 },
  media: { width: "100%", borderRadius: FEED.radius.media, marginBottom: 8 },
  actions: { flexDirection: "row", justifyContent: "space-between", gap: 4, paddingTop: 8, paddingBottom: 14 },
  action: { flexDirection: "row", alignItems: "center", gap: 5 },
  actionIcon: { width: 19, height: 19, borderRadius: 7 },
  actionCount: { width: 12, height: 8 },
  separator: { height: StyleSheet.hairlineWidth },
});
