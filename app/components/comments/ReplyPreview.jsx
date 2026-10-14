import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const PRIMARY = "#A34A38";

export default function ReplyPreview({ replyTarget, onCancel }) {
  if (!replyTarget) return null;

  return (
    <View style={styles.container}>
      <View style={styles.copyWrap}>
        <Text style={styles.label}>Yanıt</Text>
        <Text style={styles.text} numberOfLines={1}>
          {replyTarget?.user?.name || "Kullanıcı"} kullanıcısına yanıt veriyorsun
        </Text>
      </View>
      <Pressable onPress={onCancel} style={styles.closeButton} hitSlop={10}>
        <Ionicons name="close" size={16} color="#6B7280" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F1DDD3",
    backgroundColor: "#FFF7F3",
  },
  copyWrap: {
    flex: 1,
  },
  label: {
    fontSize: 11,
    fontWeight: "700",
    color: PRIMARY,
    marginBottom: 2,
  },
  text: {
    fontSize: 12.5,
    color: "#6B7280",
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
});
