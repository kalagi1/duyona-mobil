import { Ionicons } from "@expo/vector-icons";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEvent } from "expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useIsFocused } from "../src/lib/safeNavigation";
import { registerPostVideo, selectPostVideo } from "../src/lib/visiblePostVideo";
import { rememberVideoAspect, resolveVideoAspect } from "../src/lib/videoAspect";

const formatDuration = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

function toggleMute(player) {
  player.muted = !player.muted;
}

function ActivePlayer({ uri, durationSeconds, onOpenMedia, inlineOnly, onSelect, onDimensions, layoutReady }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.timeUpdateEventInterval = 0.5;
    p.play();
  });
  const videoRef = useRef(null);
  const { status } = useEvent(player, "statusChange", { status: player.status });
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: true });
  const { muted } = useEvent(player, "mutedChange", { muted: true });
  const { currentTime } = useEvent(player, "timeUpdate", { currentTime: 0 });
  const source = useEvent(player, "sourceLoad", { duration: durationSeconds || 0 });
  const { duration } = source;
  const { videoTrack } = useEvent(player, "videoTrackChange", { videoTrack: player.videoTrack });
  const size = videoTrack?.size || player.videoTrack?.size || source.availableVideoTracks?.[0]?.size || player.availableVideoTracks?.[0]?.size;
  useEffect(() => {
    if (size?.width > 0 && size?.height > 0) onDimensions(size.width, size.height);
  }, [size?.width, size?.height, onDimensions]);
  const playbackLabel = isPlaying ? "Videoyu duraklat" : "Videoyu oynat";
  const togglePlayback = event => {
    event.stopPropagation();
    if (inlineOnly) onSelect();
    if (isPlaying) player.pause();
    else player.play();
  };
  return (
    <View style={styles.fill}>
      <VideoView ref={videoRef} fullscreenOptions={{ enable: !inlineOnly }} player={player} style={[styles.fill, !layoutReady && styles.hidden]} contentFit="contain" nativeControls={false} />
      {(inlineOnly || onOpenMedia) && <TouchableOpacity accessibilityRole="button" accessibilityLabel={inlineOnly ? playbackLabel : "Videoyu tam ekran akışta aç"}
        accessible={!inlineOnly || !layoutReady} style={styles.fill}
        onPress={inlineOnly ? togglePlayback : event => { event.stopPropagation(); onOpenMedia(event.currentTarget || event.nativeEvent?.target); }} />}
      {(status === "loading" || (!layoutReady && status !== "error")) && <View pointerEvents="none" style={styles.center}><ActivityIndicator color="#FFFFFF" accessibilityLabel="Video yükleniyor" /></View>}
      {status === "error" && <View pointerEvents="none" style={styles.center}><Text accessibilityRole="alert" style={styles.durationText}>Video oynatılamadı.</Text></View>}
      {layoutReady && <View pointerEvents="box-none" style={styles.controls}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={playbackLabel} style={styles.soundButton}
          onPress={togglePlayback}>
          <Ionicons name={isPlaying ? "pause" : "play"} size={20} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.durationText}>{formatDuration(Math.max(0, duration - currentTime))}</Text>
        {!inlineOnly && !onOpenMedia && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Videoyu tam ekran aç" style={styles.soundButton}
          onPress={event => { event.stopPropagation(); videoRef.current?.enterFullscreen().catch(() => {}); }}>
          <Ionicons name="expand-outline" size={20} color="#FFFFFF" />
        </TouchableOpacity>}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={muted ? "Videonun sesini aç" : "Videonun sesini kapat"}
          onPress={event => { event.stopPropagation(); toggleMute(player); }}
          style={styles.soundButton}
        >
          <Ionicons name={muted ? "volume-mute" : "volume-high"} size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>}
    </View>
  );
}

export default function PostVideo({ uri, durationSeconds, style, onOpenMedia, inlineOnly = false, width, height }) {
  const frameRef = useRef(null);
  const [measured, setMeasured] = useState(null);
  const onDimensions = useCallback((w, h) => {
    const ratio = rememberVideoAspect(uri, w, h);
    if (ratio) setMeasured(previous => previous?.uri === uri && previous.ratio === ratio ? previous : { uri, ratio });
  }, [uri]);
  const aspectRatio = resolveVideoAspect(uri, width, height) || (measured?.uri === uri ? measured.ratio : null);
  const frameWidth = StyleSheet.flatten(style)?.width;
  const frameHeight = aspectRatio && typeof frameWidth === "number" ? frameWidth / aspectRatio : undefined;
  const focused = useIsFocused();
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!focused || !uri) return;
    return registerPostVideo(frameRef, setActive);
  }, [focused, uri]);
  const selectInlineVideo = () => selectPostVideo(frameRef);

  if (!uri) return null;
  return (
    <View ref={frameRef} collapsable={false} style={[styles.frame, style, aspectRatio ? { aspectRatio, height: frameHeight } : styles.pendingFrame]}>
      {focused && active ? (
        <ActivePlayer layoutReady={Boolean(aspectRatio)} onDimensions={onDimensions} key={uri} uri={uri} durationSeconds={durationSeconds}
          inlineOnly={inlineOnly} onSelect={selectInlineVideo} onOpenMedia={onOpenMedia} />
      ) : (
        <>
        {(inlineOnly || onOpenMedia) && <TouchableOpacity accessibilityRole="button" accessibilityLabel={inlineOnly ? "Videoyu oynat" : "Videoyu tam ekran akışta aç"}
          style={styles.fill} onPress={event => {
            event.stopPropagation();
            if (inlineOnly) selectInlineVideo();
            else onOpenMedia(event.currentTarget || event.nativeEvent?.target);
          }} />}
        {!aspectRatio && <View pointerEvents="none" style={styles.center}><ActivityIndicator color="#FFFFFF" accessibilityLabel="Video yükleniyor" /></View>}
        {aspectRatio && <View pointerEvents="none" style={styles.controls}>
          <Text style={styles.durationText}>{formatDuration(durationSeconds)}</Text>
          <View style={styles.soundButton}><Ionicons name="volume-mute" size={20} color="#FFFFFF" /></View>
        </View>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  frame: {
    position: "relative", width: "100%", borderRadius: 16,
    overflow: "hidden", backgroundColor: "#0B111C", marginTop: 10,
  },
  pendingFrame: { height: 52 },
  hidden: { opacity: 0 },
  fill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  controls: {
    position: "absolute", left: 10, right: 10, bottom: 10,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
  },
  soundButton: {
    width: 44, height: 44, borderRadius: 20, alignItems: "center",
    justifyContent: "center", backgroundColor: "rgba(0,0,0,0.6)",
  },
  durationText: {
    color: "#FFFFFF", fontSize: 12, fontWeight: "700", backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, overflow: "hidden",
  },
});
