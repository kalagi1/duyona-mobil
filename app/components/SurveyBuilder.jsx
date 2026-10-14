import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getAblyClient } from "../src/services/ablyClient";

const PRIMARY = "#8B5CF6";
const SCREEN_HEIGHT = Dimensions.get("window").height;

export default function SurveyBuilder({ closeModel, socket, roomId, onPublished }) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  const filledOptions = useMemo(() => options.filter((item) => item.trim()), [options]);
  const canPublish = question.trim().length > 0 && filledOptions.length >= 2;
  const sheetMaxHeight = Math.round(SCREEN_HEIGHT * 0.86);
  const keyboardLift =
    Platform.OS === "ios" && keyboardOffset > 0
      ? Math.max(0, keyboardOffset - insets.bottom)
      : 0;
  const sheetBottomOffset = keyboardOffset > 0 ? keyboardLift : 0;

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardOffset(Math.max(0, event.endCoordinates?.height || 0));
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardOffset(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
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
    <View style={styles.chatBackdrop}>
      <TouchableOpacity style={styles.chatBackdropPress} activeOpacity={1} onPress={() => closeModel(false)} />
      <View style={styles.safeArea}>
        <View
          style={[
            styles.sheet,
            {
              bottom: sheetBottomOffset,
              maxHeight: sheetMaxHeight,
            },
          ]}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.headerSpacer} />
            <Text style={styles.title}>Anket Oluştur</Text>
            <TouchableOpacity style={styles.closeBtn} onPress={() => closeModel(false)}>
              <MaterialIcons name="close" size={22} color="#7A7A7A" />
            </TouchableOpacity>
          </View>
          <View style={styles.divider} />

          <View style={styles.infoChip}>
            <Text style={styles.infoChipText}>Sorunu ve seçeneklerini ekleyerek anketi yayınla</Text>
          </View>

          <ScrollView
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.contentScroll}
            contentContainerStyle={styles.content}
          >
            <Text style={styles.label}>Soru</Text>
            <TextInput
              value={question}
              onChangeText={setQuestion}
              placeholder="Anket sorusunu yazın..."
              placeholderTextColor="#94A3B8"
              style={styles.input}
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
                  placeholder={`Seçenek ${index + 1}`}
                  placeholderTextColor="#94A3B8"
                  style={styles.optionInput}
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
    </View>
  );
}

const styles = StyleSheet.create({
  chatBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  chatBackdropPress: {
    flex: 1,
  },
  safeArea: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    backgroundColor: "#fff",
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingTop: 10,
    paddingBottom: 0,
    minHeight: 320,
    overflow: "hidden",
    flexDirection: "column",
  },
  handle: {
    width: 56,
    height: 8,
    borderRadius: 8,
    backgroundColor: "#D5D9DF",
    alignSelf: "center",
    marginBottom: 10,
  },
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
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginBottom: 12,
  },
  infoChip: {
    alignSelf: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 12,
  },
  infoChipText: {
    color: "#64748B",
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
    borderTopColor: "#F1F5F9",
    backgroundColor: "#fff",
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#F8F6F6",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#0F172A",
    borderWidth: 1,
    borderColor: "#E2E8F0",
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
    backgroundColor: "#8B5CF614",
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
    backgroundColor: "#F8F6F6",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: "#0F172A",
    borderWidth: 1,
    borderColor: "#E2E8F0",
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
    borderRadius: 99,
    paddingVertical: 14,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginTop: 6,
  },
  publishBtnDisabled: {
    backgroundColor: "#CBD5E1",
  },
  publishText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#fff",
  },
});
