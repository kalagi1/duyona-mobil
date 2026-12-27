import { useMemo } from "react";
import { StyleSheet, Text } from "react-native";

const HASHTAG_PATTERN = /(#[\p{L}\p{N}_]+)/gu;

// Acik kod araliklari: \p{Emoji} her Hermes surumunde desteklenmiyor.
const EMOJI_PATTERN = /((?:[0-9*#]\uFE0F?\u20E3|[\u{1F000}-\u{1FAFF}\u231A\u231B\u23E9-\u23FF\u2600-\u27BF\u2B05-\u2B55][\uFE0F\u200D\u{E0020}-\u{E007F}]*)+)/gu;

// Italik yazida emoji de yana yatip basik gorunur; emojiyi dik ciz.
const renderPlain = (segment, italic) => {
  if (!italic) return segment;
  const parts = segment.split(EMOJI_PATTERN);
  if (parts.length === 1) return segment;
  return parts.map((part, index) => (
    index % 2 ? <Text key={`emoji-${index}`} style={styles.emoji}>{part}</Text> : part
  ));
};

const isHashtagSegment = (value) => /^#[\p{L}\p{N}_]+$/u.test(String(value || ""));

export default function HashtagText({
  text,
  style,
  hashtagStyle,
  onHashtagPress,
  numberOfLines,
  onTextLayout,
}) {
  const rawText = String(text || "");
  const segments = useMemo(() => rawText.split(HASHTAG_PATTERN), [rawText]);
  const italic = StyleSheet.flatten(style)?.fontStyle === "italic";

  return (
    <Text style={style} numberOfLines={numberOfLines} onTextLayout={onTextLayout}>
      {segments.map((segment, index) => {
        if (!segment) return null;
        if (!isHashtagSegment(segment)) {
          return <Text key={`text-${index}`}>{renderPlain(segment, italic)}</Text>;
        }

        const normalized = String(segment).replace(/^#+/, "");
        return (
          <Text
            key={`hashtag-${index}`}
            style={hashtagStyle}
            suppressHighlighting
            onPress={normalized ? () => onHashtagPress?.(normalized) : undefined}
          >
            {segment}
          </Text>
        );
      })}
    </Text>
  );
}

const styles = StyleSheet.create({
  emoji: { fontStyle: "normal" },
});
