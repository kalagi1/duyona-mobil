import { Ionicons } from "@expo/vector-icons";
import { VideoView, useVideoPlayer } from "expo-video";
import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const formatDuration = (seconds) => {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

// Oynatici yalnizca basilinca olusturulur: akista onlarca video ayni anda yuklenmez.
function ActivePlayer({ uri, autoPlay = true }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    if (autoPlay) p.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls />;
}

export default function PostVideo({ uri, durationSeconds, style, autoPreview = false }) {
  const [active, setActive] = useState(false);
  if (!uri) return null;

  return (
    <View style={[styles.frame, style]}>
      {active || autoPreview ? (
        <ActivePlayer uri={uri} autoPlay={active} />
      ) : (
        <TouchableOpacity activeOpacity={0.9} style={styles.poster} onPress={() => setActive(true)}>
          <View style={styles.playCircle}>
            <Ionicons name="play" size={30} color="#FFFFFF" style={{ marginLeft: 3 }} />
          </View>
          {durationSeconds ? (
            <View style={styles.durationChip}>
              <Ionicons name="videocam" size={12} color="#FFFFFF" />
              <Text style={styles.durationText}>{formatDuration(durationSeconds)}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#0B111C",
    marginTop: 10,
  },
  poster: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  playCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: "rgba(163,74,56,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  durationChip: {
    position: "absolute",
    right: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  durationText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
});
