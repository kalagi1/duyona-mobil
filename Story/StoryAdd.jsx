import React, { useCallback } from "react";
import { StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import MediaPickerScreen from "../Look/MediaPickerScreen";
import {
  SCREEN_APPEARANCE,
  useScreenAppearance,
} from "../../system/screenAppearance";

export default function StoryAdd({ route }) {
  useScreenAppearance(SCREEN_APPEARANCE.FORCED_DARK_MEDIA);
  const navigation = useNavigation();
  const galleryOnly = !!route?.params?.galleryOnly;

  const handleNext = useCallback(
    (selected) => {
      const items = (Array.isArray(selected) ? selected : [])
        .filter((item) => item?.uri)
        .map((item) => {
          const isVideo = String(item.type || "").toLowerCase().startsWith("video");
          return {
            uri: item.uri,
            type: isVideo ? "video" : "image",
            width: Number(item?.width) || undefined,
            height: Number(item?.height) || undefined,
            source: "gallery",
          };
        });
      const item = items[0];
      if (!item?.uri) return;
      navigation.replace("StoryEditorScreen", {
        initialMedia: item,
        initialMediaList: items,
      });
    },
    [navigation]
  );

  return (
    <View style={styles.screen}>
      <MediaPickerScreen
        maxSelect={9}
        hidePreview
        headerVariant="story"
        onNext={handleNext}
        onOpenCamera={() => navigation.replace("StoryCameraAdd")}
        instantSelect={false}
        hideStoryActions={false}
        hideCameraTile={galleryOnly}
        gridColumns={3}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
