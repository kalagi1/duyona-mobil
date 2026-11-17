import { formContainerStyle } from "../../src/theme/formInput";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AvatarWithFallback from "../AvatarWithFallback";
import { mediaUrl } from "../../src/services/commentsService";

const PRIMARY = "#A34A38";

export default function CommentInput({
  value,
  onChangeText,
  onSubmit,
  currentUser,
  replyTarget,
  onCancelReply,
  isSubmitting = false,
  attachment,
  onPickPhoto,
  onRemovePhoto,
  isPickingPhoto = false,
  keyboardVisible = false,
}) {
  const insets = useSafeAreaInsets();
  const paddingBottom = Platform.OS === "android" && keyboardVisible ? 6 : Math.max(insets.bottom, 10);
  const trimmedValue = String(value || "").trim();
  const canSend = Boolean(trimmedValue || attachment?.uri) && !isSubmitting && !isPickingPhoto;
  const avatarUri = mediaUrl(
    currentUser?.avatar ||
    currentUser?.profile_image ||
    currentUser?.avatar_url ||
    currentUser?.profile_photo ||
    currentUser?.user?.avatar ||
    currentUser?.user?.profile_image ||
    currentUser?.user?.avatar_url ||
    currentUser?.user?.profile_photo ||
    null
  );
  const label =
    currentUser?.name ||
    currentUser?.full_name ||
    currentUser?.username ||
    currentUser?.user?.name ||
    currentUser?.user?.full_name ||
    currentUser?.user?.username ||
    "Sen";

  return (
    <View style={[styles.wrap, { paddingBottom }]}>
      {attachment?.uri ? (
        <View style={styles.photoPreviewRow}>
          <Image source={{ uri: attachment.uri }} style={styles.photoPreview} />
          <View style={{ flex: 1 }}>
            <Text style={styles.photoPreviewTitle}>Fotoğraf eklendi</Text>
            <Text style={styles.photoPreviewHint}>Yorumda küçük görünecek</Text>
          </View>
          <Pressable disabled={isSubmitting} onPress={onRemovePhoto} accessibilityLabel="Fotoğrafı kaldır" hitSlop={8} style={styles.cancelReplyButton}>
            <Ionicons name="close" size={16} color="#7B8190" />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.row}>
        <AvatarWithFallback
          uri={avatarUri}
          label={label}
          fallback="S"
          style={styles.avatar}
          textStyle={styles.avatarText}
        />
        <View style={formContainerStyle(styles.inputShell)}>
          <Pressable onPress={onPickPhoto} disabled={isSubmitting || isPickingPhoto}
            accessibilityLabel="Yoruma fotoğraf ekle" hitSlop={6} style={styles.photoButton}>
            {isPickingPhoto ? <ActivityIndicator size="small" color={PRIMARY} /> : <Ionicons name="image-outline" size={22} color={PRIMARY} />}
          </Pressable>
          <TextInput
            value={value}
            onChangeText={onChangeText}
            placeholder={replyTarget ? "Yanıt yaz..." : "Yorum yaz..."}
            placeholderTextColor="#9CA3AF"
            multiline
            maxLength={1000}
            editable={!isSubmitting}
            style={styles.input}
          />
          {replyTarget ? (
            <Pressable onPress={onCancelReply} style={styles.cancelReplyButton} hitSlop={8}>
              <Ionicons name="close" size={15} color="#7B8190" />
            </Pressable>
          ) : null}
          <Pressable
            onPress={onSubmit}
            disabled={!canSend}
            style={({ pressed }) => [
              styles.sendButton,
              !canSend ? styles.sendButtonDisabled : null,
              pressed && canSend ? styles.sendButtonPressed : null,
            ]}
          >
            {isSubmitting ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="send" size={17} color="#FFFFFF" />}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photoPreviewRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: 14, backgroundColor: "#FBF4F0" },
  photoPreview: { width: 48, height: 48, borderRadius: 10 },
  photoPreviewTitle: { fontSize: 12, fontWeight: "600", color: "#54413A" },
  photoPreviewHint: { fontSize: 11, color: "#92736A", marginTop: 3 },
  photoButton: { width: 30, height: 32, alignItems: "center", justifyContent: "center" },
  wrap: {
    gap: 8,
    paddingTop: 8,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: "#EEF2F6",
    backgroundColor: "#FFFFFF",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F8EDE8",
    borderWidth: 1,
    borderColor: "#EDE6E1",
  },
  avatarText: {
    fontSize: 11,
  },
  inputShell: {
    flex: 1,
    minHeight: 42,
    maxHeight: 104,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 8,
    paddingRight: 6,
    paddingVertical: 4,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E8EAF0",
    backgroundColor: "#F9FAFB",
  },
  input: {
    flex: 1,
    maxHeight: 80,
    minHeight: 20,
    color: "#111827",
    fontSize: 14.5,
    lineHeight: 18,
    paddingTop: 0,
    paddingBottom: 0,
    paddingVertical: 0,
    marginVertical: 0,
    textAlignVertical: "center",
  },
  cancelReplyButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8EAF0",
  },
  sendButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY,
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
  sendButtonPressed: {
    transform: [{ scale: 0.97 }],
  },
});
