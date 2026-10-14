import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput
} from "react-native";
import Image from "../../components/ui/AppImage";
import Ionicons from "react-native-vector-icons/Ionicons";
import Video from "react-native-video";
import { useTheme } from "../../contexts/ThemeContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppBackButton } from "../../components/ui";
import FullScreenContainer from "../../components/layout/FullScreenContainer";
import { APP_FULLSCREEN_STATUS_BG } from "../../system/statusBar";
import ZoomGestureHandler from "../../components/globalZoom/ZoomGestureHandler";

export default function StoryPreview({ media, onBack }) {
  const [caption, setCaption] = useState("");
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isPhoto =
    String(media?.type || "")
      .toLowerCase()
      .trim() !== "video";

  return (
    <FullScreenContainer
      backgroundColor="#000000"
      topBackgroundColor={APP_FULLSCREEN_STATUS_BG}
      barStyle="light-content"
      keyboardAvoiding
      safeAreaStyle={styles.container}
    >
      {/* 🔹 Arka plan medya */}
      {isPhoto ? (
        <ZoomGestureHandler
          imageUri={media?.uri}
          enabled={!!media?.uri}
          openOnPinch
          openOnTap={false}
          openOnDoubleTap={false}
          resizeMode="contain"
          dismissOnReleaseAtMinScale
          containerStyle={styles.preview}
        >
          <Image source={{ uri: media.uri }} style={styles.preview} resizeMode="contain" />
        </ZoomGestureHandler>
      ) : (
        <Video
          source={{ uri: media.uri }}
          style={styles.preview}
          resizeMode="contain"
          repeat
        />
      )}

      {/* 🔹 Üst bar */}
      <View style={[styles.header, { top: insets.top + 8 }]}>
        <AppBackButton onPress={onBack} style={styles.headerBtn} variant="overlay" iconColor={theme.colors.text} />

        <Text style={styles.headerTitle}>LookLive</Text>

        <TouchableOpacity disabled style={{ opacity: 0.3 }}>
          <Ionicons name="ellipsis-vertical-outline" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* 🔹 Caption (metin kutusu) */}
      <View style={styles.captionContainer}>
        <TextInput
          placeholder="Bir şeyler yaz..."
          placeholderTextColor="rgba(255,255,255,0.6)"
          value={caption}
          onChangeText={setCaption}
          style={styles.captionInput}
          multiline
          maxLength={200}
        />
      </View>

      {/* 🔹 Hafif gradient overlay */}
      <View style={styles.overlayGradient} />
    </FullScreenContainer>
  );
}

/* 🎨 Styles */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  preview: {
    width: "100%",
    height: "100%",
  },

  header: {
    position: "absolute",
    width: "100%",
    height: 55,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 15,
    backgroundColor: "rgba(0,0,0,0.45)",
    zIndex: 10,
  },
  headerBtn: {
    padding: 4,
  },
  headerTitle: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 16,
  },

  captionContainer: {
    position: "absolute",
    bottom: 100,
    left: 20,
    right: 20,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "rgba(0,0,0,0.35)",
    backdropFilter: "blur(8px)",
  },
  captionInput: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "500",
    textAlignVertical: "top",
    lineHeight: 20,
  },

  overlayGradient: {
    position: "absolute",
    bottom: 0,
    width: "100%",
    height: 180,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
});
