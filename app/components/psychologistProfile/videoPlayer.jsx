import { EMPTY_LAYOUT, EMPTY_DESCRIPTION } from "../../src/theme/emptyState";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEventListener } from "expo";
import { useMemo, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";

export default function VideoPlayer({ videoUrl, poster, showPoster = false }) {
  const [statusText, setStatusText] = useState("");
  const [isReady, setIsReady] = useState(false);

  const source = useMemo(() => {
    if (typeof videoUrl === "number") return videoUrl;
    if (!videoUrl) return null;
    return {
      uri: videoUrl,
      headers: {
        "Cache-Control": "no-cache",
      },
    };
  }, [videoUrl]);

  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
  });

  useEventListener(player, "statusChange", ({ status, error }) => {
    if (status === "loading") {
      setStatusText("Yükleniyor...");
    } else if (status === "readyToPlay") {
      setStatusText("");
      setIsReady(true);
    } else if (status === "error") {
      setStatusText(error?.message || "Video yüklenemedi");
    }
  });

  return (
    <View style={styles.container}>
      <View style={styles.videoFrame}>
        {source ? (
          <>
            <VideoView player={player} contentFit="contain" style={styles.video} nativeControls />
            {showPoster && poster && !isReady ? (
              <Image source={poster} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : null}
          </>
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Video bulunamadı.</Text>
          </View>
        )}
        {statusText ? (
          <View style={styles.statusOverlay}>
            <ActivityIndicator color="#fff" />
            <Text style={styles.statusText}>{statusText}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.controlsReserve} pointerEvents="none">
        <Text style={styles.controlsReserveText}> </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    height: 224,
    borderRadius: 12,
    overflow: "visible",
    backgroundColor: "#000",
  },
  videoFrame: {
    flex: 1,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  video: {
    width: "100%",
    height: "100%",
  },
  emptyState: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#111",
   ...EMPTY_LAYOUT },
  emptyText: {
    color: "#fff",
    fontSize: 13,
   ...EMPTY_DESCRIPTION },
  statusOverlay: {
    position: "absolute",
    inset: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  statusText: {
    color: "#fff",
    fontSize: 12,
  },
  controlsReserve: {
    height: 24,
    backgroundColor: "#000",
  },
  controlsReserveText: {
    opacity: 0,
    fontSize: 1,
  },
});
