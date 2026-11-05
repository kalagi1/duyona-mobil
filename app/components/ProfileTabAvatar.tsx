import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";

export default function ProfileTabAvatar({
  uri,
  pending,
  size,
  color,
}: {
  uri?: string | null;
  pending: boolean;
  size: number;
  color: string;
}) {
  const [loadedUri, setLoadedUri] = useState<string | null>(null);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const hasImage = Boolean(uri && failedUri !== uri);
  const waiting = pending || (hasImage && loadedUri !== uri);
  const diameter = size + 6;

  return (
    <View
      accessibilityState={{ busy: waiting }}
      style={[
        styles.frame,
        { width: diameter, height: diameter },
      ]}
    >
      {(!hasImage || loadedUri !== uri) && (
        <Ionicons name="person" size={size} color={color} />
      )}
      {hasImage && (
        <Image
          key={uri}
          source={{ uri: uri! }}
          style={[styles.photo, { opacity: loadedUri === uri ? 1 : 0 }]}
          resizeMode="cover"
          fadeDuration={0}
          onLoad={() => setLoadedUri(uri!)}
          onError={() => setFailedUri(uri!)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
  },
  frame: {
    borderRadius: 999,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#8A3D2E",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.65)",
  },
});
