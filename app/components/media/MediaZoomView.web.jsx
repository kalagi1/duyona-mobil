import React from "react";
import { Image, View } from "react-native";

export default function MediaZoomView({ uri, containerStyle, mediaStyle }) {
  return (
    <View style={containerStyle}>
      {uri ? (
        <Image source={{ uri }} style={mediaStyle} resizeMode="contain" />
      ) : null}
    </View>
  );
}
