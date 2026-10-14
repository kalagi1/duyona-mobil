import React, { useCallback } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "react-native-vector-icons/Ionicons";

import {
  SCREEN_APPEARANCE,
  useScreenAppearance,
} from "../../system/screenAppearance";
import FullScreenContainer from "../../components/layout/FullScreenContainer";
import { APP_FULLSCREEN_STATUS_BG } from "../../system/statusBar";
import StoryCreateCamera from "./StoryCreateCamera";

export default function StoryCameraAdd({ route }) {
  useScreenAppearance(SCREEN_APPEARANCE.FORCED_DARK_MEDIA);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const initialCameraPosition = route?.params?.initialCameraPosition || "back";

  const handleCapture = useCallback(
    (uri, type, source = "camera", meta = null) => {
      if (!uri) return;
      navigation.replace("StoryEditorScreen", {
        initialMedia: {
          uri,
          type: type === "video" ? "video" : "image",
          source,
          width: Number(meta?.width) || null,
          height: Number(meta?.height) || null,
          orientation: meta?.orientation || null,
        },
      });
    },
    [navigation]
  );

  return (
    <FullScreenContainer
      backgroundColor={APP_FULLSCREEN_STATUS_BG}
      topBackgroundColor={APP_FULLSCREEN_STATUS_BG}
      bottomBackgroundColor={APP_FULLSCREEN_STATUS_BG}
      includeTopSafeArea={false}
      includeBottomSafeArea={false}
      contentInsetTop={insets.top}
      barStyle="light-content"
      safeAreaStyle={styles.safeArea}
      contentStyle={styles.screen}
    >
      <View style={styles.editorArea}>
        <StoryCreateCamera
          onCapture={handleCapture}
          initialCameraPosition={initialCameraPosition}
          bottomInsetOverride={14}
          stageRadius={30}
          stageBackgroundColor="#000000"
        />
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.closeButton}>
          <Ionicons name="close" size={26} color="#FFFFFF" />
        </Pressable>
      </View>
      <View style={[styles.footerSpacer, { paddingBottom: Math.max(insets.bottom, 10) }]} />
    </FullScreenContainer>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: APP_FULLSCREEN_STATUS_BG,
  },
  screen: {
    flex: 1,
    backgroundColor: APP_FULLSCREEN_STATUS_BG,
  },
  editorArea: {
    flex: 1,
    marginTop: 8,
    borderRadius: 30,
    overflow: "hidden",
  },
  closeButton: {
    position: "absolute",
    top: 14,
    left: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.42)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 30,
    elevation: 30,
  },
  footerSpacer: {
    minHeight: 74,
  },
});
