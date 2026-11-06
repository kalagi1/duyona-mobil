import { useState } from "react";
import { StyleSheet, TextInput, useWindowDimensions } from "react-native";

// Grow with native text measurement, then keep long drafts scrollable.
export default function MessageComposerInput({ value, style, ...props }) {
  const { height: windowHeight, fontScale = 1 } = useWindowDimensions();
  const [contentHeight, setContentHeight] = useState(44);
  const minHeight = Math.max(44, Math.ceil(20 * fontScale + 24));
  const maxHeight = Math.max(minHeight, Math.min(148, Math.floor(windowHeight * 0.24)));
  const height = value ? Math.max(minHeight, Math.min(maxHeight, contentHeight)) : minHeight;
  return <TextInput
    {...props}
    value={value}
    multiline
    submitBehavior="newline"
    returnKeyType="default"
    scrollEnabled={Boolean(value) && contentHeight >= maxHeight}
    onContentSizeChange={event => {
      const measured = event.nativeEvent.contentSize.height;
      if (Number.isFinite(measured) && measured > 0) setContentHeight(Math.ceil(measured));
    }}
    style={[styles.input, style, { height, minHeight, maxHeight }]}
  />;
}

const styles = StyleSheet.create({
  input: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20, color: "#3D342F", paddingHorizontal: 4, paddingVertical: 12, textAlignVertical: "top", includeFontPadding: false },
});
