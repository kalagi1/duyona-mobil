import React, { memo, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Modal from "../../../app/components/AppModal";

import { useTheme } from "../../../../contexts/ThemeContext";

function StoryInlineEditorModal({
  visible,
  title,
  fields,
  initialValues,
  onClose,
  onSave,
}) {
  const theme = useTheme();
  const [draft, setDraft] = useState(initialValues || {});

  useEffect(() => {
    if (visible) {
      setDraft(initialValues || {});
    }
  }, [initialValues, visible]);

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.isDark ? "#11141A" : "#FFFFFF",
              borderColor: theme.isDark ? "rgba(255,255,255,0.08)" : "#E5E7EB",
            },
          ]}
        >
          <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
          {fields.map((field) => (
            <View key={field.key} style={styles.fieldWrap}>
              <Text style={[styles.label, { color: theme.colors.subText }]}>
                {field.label}
              </Text>
              <TextInput
                value={String(draft?.[field.key] || "")}
                onChangeText={(value) =>
                  setDraft((prev) => ({
                    ...prev,
                    [field.key]: value,
                  }))
                }
                placeholder={field.placeholder}
                placeholderTextColor={theme.isDark ? "rgba(255,255,255,0.34)" : "#98A2B3"}
                multiline={!!field.multiline}
                style={[
                  styles.input,
                  field.multiline && styles.inputMultiline,
                  {
                    color: theme.colors.text,
                    backgroundColor: theme.isDark ? "#0B0F14" : "#F9FAFB",
                    borderColor: theme.isDark ? "rgba(255,255,255,0.08)" : "#E5E7EB",
                    textAlignVertical: field.multiline ? "top" : "center",
                  },
                ]}
              />
            </View>
          ))}
          <View style={styles.actions}>
            <Pressable
              onPress={onClose}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: theme.isDark ? "rgba(255,255,255,0.08)" : "#F3F4F6",
                },
              ]}
            >
              <Text style={[styles.actionText, { color: theme.colors.text }]}>Vazgeç</Text>
            </Pressable>
            <Pressable
              onPress={() => onSave?.(draft)}
              style={[
                styles.actionBtn,
                styles.actionPrimary,
                {
                  backgroundColor: theme.isDark ? "#FFFFFF" : "#111827",
                },
              ]}
            >
              <Text
                style={[
                  styles.actionText,
                  { color: theme.isDark ? "#111827" : "#FFFFFF" },
                ]}
              >
                Kaydet
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
    paddingHorizontal: 0,
  },
  card: {
    borderRadius: 0,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  width: "100%", maxWidth: 560, alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 36,
},
  title: {
    fontSize: 18,
    fontWeight: "800",
  },
  fieldWrap: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  inputMultiline: {
    minHeight: 110,
    paddingTop: 12,
    paddingBottom: 12,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  actionPrimary: {
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  actionText: {
    fontSize: 15,
    fontWeight: "800",
  },
});

export default memo(StoryInlineEditorModal);
