import { useMemo } from "react";
import { Text } from "react-native";

const HASHTAG_PATTERN = /(#[\p{L}\p{N}_]+)/gu;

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

  return (
    <Text style={style} numberOfLines={numberOfLines} onTextLayout={onTextLayout}>
      {segments.map((segment, index) => {
        if (!segment) return null;
        if (!isHashtagSegment(segment)) {
          return <Text key={`text-${index}`}>{segment}</Text>;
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
