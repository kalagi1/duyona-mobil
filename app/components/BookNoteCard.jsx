import { useFeedStyles } from "../src/theme/feedAppearance";
import { FEED } from "../src/theme/feed";
import { useState } from "react";
import { Image, Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import HashtagText from "./HashtagText";

const PRIMARY = "#A34A38";

// Eski Duyona prototipindeki kitap notu karti: sade, beyaz post kartinin
// uzerinde durur - parsomen/cerceve/cilt seridi YOK.
export default function BookNoteCard({
  meta,
  onCoverPress,
  title,
  author,
  body,
  textStyle,
  expanded,
  truncated,
  spoilerRevealed: spoilerRevealedProp,
  onRevealSpoiler,
  onToggleExpand,
  onTextLayout,
  onHashtagPress,
  hashtagStyle,
  postTextStyle,
  collapsedLines = 6,
}) {
  const styles = useFeedStyles(baseStyles);
  const [localReveal, setLocalReveal] = useState(false);
  const spoilerRevealed = spoilerRevealedProp ?? localReveal;
  const revealSpoiler = () => {
    setLocalReveal(true);
    onRevealSpoiler?.();
  };

  const m = meta || {};
  const cover = m.cover || null;
  const genre = m.genre || "";
  const rating = Number(m.rating) || 0;
  const status = m.status || null;
  const isQuote = Boolean(m.isQuote);
  const isSpoiler = Boolean(m.isSpoiler);
  const summary = m.summary || "";

  const hideBody = isSpoiler && !spoilerRevealed;

  return (
    <View style={styles.wrap}>
      <View style={styles.headRow}>
        {cover ? (
          <TouchableOpacity disabled={!onCoverPress} accessibilityRole="button" accessibilityLabel="Kitap kapağını aç" onPress={onCoverPress}><Image accessibilityLabel={title ? `${title} kapağı` : "Kitap kapağı"} source={{ uri: cover }} style={styles.cover} resizeMode="contain" /></TouchableOpacity>
        ) : (
          <View style={[styles.cover, styles.coverEmpty]}>
            <MaterialIcons name="menu-book" size={24} color={`${PRIMARY}55`} />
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
                  size={14}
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

      {summary ? <Text style={styles.summary}>{summary}</Text> : null}

      {isSpoiler ? (
        <TouchableOpacity
          accessibilityRole="button" accessibilityLabel={hideBody ? "Spoiler içeriğini göster" : "Spoiler gösteriliyor"}
          activeOpacity={hideBody ? 0.8 : 1}
          onPress={hideBody ? revealSpoiler : undefined}
          style={styles.spoilerStrip}
        >
          <MaterialIcons name="warning-amber" size={14} color="#D97706" />
          <Text style={styles.spoilerText}>
            {hideBody ? "Spoiler İçerir — dokunup göster" : "Spoiler İçerir"}
          </Text>
        </TouchableOpacity>
      ) : null}

      {body && !hideBody ? (
        <View
          style={[
            styles.noteBox,
            isQuote
              ? {
                  backgroundColor: `${PRIMARY}08`,
                  borderLeftWidth: 3,
                  borderLeftColor: `${PRIMARY}45`,
                }
              : { backgroundColor: "transparent" },
          ]}
        >
          <HashtagText
            text={body}
            style={[
              postTextStyle,
              styles.bodyText,
              isQuote && styles.bodyQuote,
              textStyle,
            ]}
            hashtagStyle={hashtagStyle}
            onHashtagPress={onHashtagPress}
            numberOfLines={expanded || !truncated ? undefined : collapsedLines}
            onTextLayout={expanded ? undefined : onTextLayout}
          />
        </View>
      ) : null}

      {body && !hideBody && truncated && onToggleExpand ? (
        <TouchableOpacity onPress={onToggleExpand} style={{ marginTop: 8 }}>
          <Text style={styles.readMore}>
            {expanded ? "Daha az gör" : "Devamını gör"}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  wrap: {
    marginBottom: 4,
  },
  headRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 10,
  },
  cover: {
    width: 64,
    height: 90,
    borderRadius: 7,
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
    gap: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1E293B",
    lineHeight: 22,
  },
  author: {
    fontSize: 13,
    color: PRIMARY,
    fontWeight: "600",
  },
  genre: {
    fontSize: FEED.text.meta,
    color: FEED.colors.secondary,
    fontWeight: "600",
  },
  starsRow: {
    flexDirection: "row",
    gap: 1,
    marginTop: 2,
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
    marginBottom: 8,
  },
  spoilerStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFF7ED",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#FED7AA",
  },
  spoilerText: {
    fontSize: FEED.text.meta,
    color: "#D97706",
    fontWeight: "700",
  },
  noteBox: {
    borderRadius: 10,
    paddingVertical: FEED.space.sm,
    paddingHorizontal: FEED.space.xs,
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
  readMore: {
    fontSize: 13,
    fontWeight: "700",
    color: PRIMARY,
  },
});
