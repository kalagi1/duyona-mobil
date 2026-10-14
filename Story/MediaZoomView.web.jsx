import React from "react";
import { Image, View } from "react-native";

// Web platform stub. The real implementation (MediaZoomView.jsx) pulls in
// native-only packages (react-native-video, react-native-color-matrix-image-filters)
// that break Metro's web/SSR bundle. This app ships iOS/Android only, so the
// web build never needs the real zoom/gesture/filter behavior - it just needs
// to resolve without crashing the bundler.
export default function MediaZoomView({ uri, containerStyle, mediaStyle }) {
  return (
    <View style={containerStyle}>
      {uri ? (
        <Image source={{ uri }} style={mediaStyle} resizeMode="contain" />
      ) : null}
    </View>
  );
}
