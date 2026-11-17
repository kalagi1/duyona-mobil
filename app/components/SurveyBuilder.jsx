import { ROOM_COLORS, ROOM_SHEET } from "../src/theme/roomAppearance";
import { formFieldStyle } from "../src/theme/formInput";
import { RoomSheetHeader } from "./RoomSheetControls";
import { MaterialIcons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getAblyClient } from "../src/services/ablyClient";

const PRIMARY = ROOM_COLORS.accent;

export default function SurveyBuilder({ closeModel, socket, roomId, onPublished }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const scrollRef = useRef(null);
  const scrollOffset = useRef(0);
  const viewportHeight = useRef(0);
  const revealFrame = useRef(null);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);

  const filledOptions = useMemo(() => options.filter((item) => item.trim()), [options]);
  const canPublish = question.trim().length > 0 && filledOptions.length >= 2;

  const revealFocusedInput = useCallback(() => {
    if (revealFrame.current !== null) cancelAnimationFrame(revealFrame.current);
    revealFrame.current = requestAnimationFrame(() => {
      revealFrame.current = null;
      const scroll = scrollRef.current;
      const content = scroll?.getInnerViewRef();
      const input = TextInput.State.currentlyFocusedInput();
      if (!content || !input || viewportHeight.current <= 0) return;

      input.measureLayout(content, (_x, y, _width, inputHeight) => {
        if (scrollRef.current !== scroll || TextInput.State.currentlyFocusedInput() !== input) return;
        const offset = scrollOffset.current;
        const offsetForBottom = y + inputHeight + 8 - viewportHeight.current;
        const offsetForTop = y - 8;
        const target = Math.max(0, Math.min(offsetForTop, Math.max(offset, offsetForBottom)));
        if (Math.abs(target - offset) > 1) scroll.scrollTo({ y: target, animated: true });
      }, () => {});
    });
  }, []);

  useEffect(() => () => {
    if (revealFrame.current !== null) cancelAnimationFrame(revealFrame.current);
  }, []);

  const updateOption = (index, value) => {
    setOptions((prev) => prev.map((item, itemIndex) => (itemIndex === index ? value : item)));
  };

  const removeOption = (index) => {
    setOptions((prev) => prev.filter((_, itemIndex) => itemIndex !== index));
  };

  const addOption = () => {
    setOptions((prev) => [...prev, ""]);
  };

  const publishSurvey = () => {
    const normalizedQuestion = question.trim();
    const normalizedOptions = options.map((item) => item.trim()).filter(Boolean);

    if (!normalizedQuestion || normalizedOptions.length < 2) {
      Alert.alert("Eksik bilgi", "Bir soru ve en az iki seçenek girmelisin.");
      return;
    }

    const payload = {
      roomId,
      title: "Yeni Anket",
      createdAt: new Date().toISOString(),
      questions: [
        {
          id: `survey-${Date.now()}`,
          title: normalizedQuestion,
          type: "single",
          options: normalizedOptions,
          required: false,
        },
      ],
    };

    socket?.emit("room_survey", payload);
    try {
      const client = getAblyClient();
      const channel = client.channels.get(`room:live:${roomId}`);
      channel.publish("room_survey.created", payload);
    } catch {}
    setQuestion("");
    setOptions(["", ""]);
    closeModel(false);
    onPublished?.("Anket oluşturuldu.");
  };

  return (
    <KeyboardAvoidingView style={styles.chatBackdrop} behavior="padding">
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Paneli kapat" style={styles.chatBackdropPress} activeOpacity={1} onPress={() => closeModel(false)} />
      <View pointerEvents="box-none" style={[styles.safeArea, { paddingTop: insets.top }]}>
        <View style={[styles.sheet, { maxHeight: Math.round(height * 0.86) }]} accessibilityViewIsModal>
          <View style={styles.sheetHeader}>
            <RoomSheetHeader title="Anket oluştur" onClose={() => closeModel(false)} />
          </View>

          <ScrollView
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onLayout={({ nativeEvent }) => {
              viewportHeight.current = nativeEvent.layout.height;
              revealFocusedInput();
            }}
            onScroll={({ nativeEvent }) => { scrollOffset.current = nativeEvent.contentOffset.y; }}
            scrollEventThrottle={16}
            style={styles.contentScroll}
            contentContainerStyle={styles.content}
          >
            <View style={styles.infoChip}>
              <MaterialIcons name="bar-chart" size={20} color={PRIMARY} />
              <Text style={styles.infoChipText}>Bir soru yaz ve en az iki seçenek ekle.</Text>
            </View>
            <Text style={styles.label}>Soru</Text>
            <TextInput
              value={question}
              onChangeText={setQuestion}
              onFocus={revealFocusedInput}
              placeholder="Anket sorusunu yazın..."
              placeholderTextColor={ROOM_COLORS.muted}
              style={formFieldStyle(styles.input, false)}
            />

            <Text style={styles.label}>Seçenekler</Text>
            {options.map((option, index) => (
              <View key={`option-${index}`} style={styles.optionRow}>
                <View style={styles.optionIndex}>
                  <Text style={styles.optionIndexText}>{index + 1}</Text>
                </View>
                <TextInput
                  value={option}
                  onChangeText={(value) => updateOption(index, value)}
                  onFocus={revealFocusedInput}
                  placeholder={`Seçenek ${index + 1}`}
                  placeholderTextColor={ROOM_COLORS.muted}
                  style={formFieldStyle(styles.optionInput, false)}
                />
                {options.length > 2 ? (
                  <TouchableOpacity onPress={() => removeOption(index)}>
                    <MaterialIcons name="remove-circle" size={22} color="#EF4444" />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}

            {options.length < 5 ? (
              <TouchableOpacity onPress={addOption} style={styles.addOptionRow}>
                <MaterialIcons name="add-circle" size={20} color={PRIMARY} />
                <Text style={styles.addOptionText}>Seçenek Ekle</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>

          <View
            style={[
              styles.footer,
              { paddingBottom: Math.max(insets.bottom, 14) },
            ]}
          >
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={!canPublish}
              onPress={publishSurvey}
              style={[
                styles.publishBtn,
                !canPublish && styles.publishBtnDisabled,
              ]}
            >
              <MaterialIcons name="poll" size={18} color="#fff" />
              <Text style={styles.publishText}>Anketi Yayınla</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  chatBackdrop: {
    flex: 1,
    backgroundColor: ROOM_COLORS.scrim,
  },
  chatBackdropPress: {
    ...StyleSheet.absoluteFill,
  },
  safeArea: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    ...ROOM_SHEET,
    paddingTop: 10,
    flexShrink: 1,
    overflow: "hidden",
    flexDirection: "column",
  },
  sheetHeader: { paddingHorizontal: 20 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  headerSpacer: {
    width: 42,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1F2937",
  },
  closeBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  infoChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: ROOM_COLORS.tint,
    borderRadius: 16,
    padding: 12,
    marginBottom: 16,
  },
  infoChipText: {
    flex: 1,
    color: ROOM_COLORS.text,
    fontSize: 12,
    fontWeight: "700",
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  contentScroll: {
    flexShrink: 1,
    flexGrow: 0,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: ROOM_COLORS.tint,
    backgroundColor: "#fff",
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: ROOM_COLORS.muted,
    marginBottom: 6,
  },
  input: {
    backgroundColor: ROOM_COLORS.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: ROOM_COLORS.text,
    borderWidth: 1,
    borderColor: ROOM_COLORS.border,
    marginBottom: 14,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  optionIndex: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: ROOM_COLORS.tintStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  optionIndexText: {
    fontSize: 12,
    fontWeight: "700",
    color: PRIMARY,
  },
  optionInput: {
    flex: 1,
    backgroundColor: ROOM_COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: ROOM_COLORS.text,
    borderWidth: 1,
    borderColor: ROOM_COLORS.border,
  },
  addOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    marginBottom: 8,
  },
  addOptionText: {
    fontSize: 13,
    fontWeight: "600",
    color: PRIMARY,
  },
  publishBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 16,
    minHeight: 48,
    paddingVertical: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginTop: 6,
  },
  publishBtnDisabled: {
    backgroundColor: ROOM_COLORS.handle,
  },
  publishText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#fff",
  },
});
