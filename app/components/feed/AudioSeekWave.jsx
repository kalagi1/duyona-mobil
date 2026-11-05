import { useFeedStyles } from "../../src/theme/feedAppearance";
import { useState, useMemo, useCallback } from "react";
import { View, PanResponder } from "react-native";
import { styles as baseStyles } from "./styles";
export function AudioSeekWave({
  progress = 0,
  onSeekPreview,
  onSeekCommit,
  onSeekStart,
  onSeekEnd,
}) {
  const styles = useFeedStyles(baseStyles);
  const [trackWidth, setTrackWidth] = useState(0);
  const clampRatio = (value) => Math.max(0, Math.min(1, Number(value) || 0));

  const emitSeek = useCallback((locationX, commit = false) => {
    const width = trackWidth;
    if (!width) return;
    const ratio = clampRatio(locationX / width);
    if (commit) {
      onSeekCommit?.(ratio);
    } else {
      onSeekPreview?.(ratio);
    }
  }, [onSeekCommit, onSeekPreview, trackWidth]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: (_, gestureState) =>
          Math.abs(Number(gestureState?.dx || 0)) >= Math.abs(Number(gestureState?.dy || 0)),
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (event) => {
          onSeekStart?.();
          emitSeek(event?.nativeEvent?.locationX, false);
        },
        onPanResponderMove: (event) => {
          emitSeek(event?.nativeEvent?.locationX, false);
        },
        onPanResponderRelease: (event) => {
          emitSeek(event?.nativeEvent?.locationX, true);
          onSeekEnd?.();
        },
        onPanResponderTerminate: (event) => {
          emitSeek(event?.nativeEvent?.locationX, true);
          onSeekEnd?.();
        },
      }),
    [emitSeek, onSeekEnd, onSeekStart]
  );

  return (
    <View
      style={styles.postAudioSeekWrap}
      accessible accessibilityRole="adjustable" accessibilityLabel="Ses ilerlemesi"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
      accessibilityActions={[{ name: "increment", label: "İleri sar" }, { name: "decrement", label: "Geri sar" }]}
      onAccessibilityAction={({ nativeEvent }) => onSeekCommit?.(clampRatio(progress + (nativeEvent.actionName === "increment" ? 0.05 : -0.05)))}
      onLayout={(event) => {
        setTrackWidth(Number(event?.nativeEvent?.layout?.width || 0));
      }}
      {...panResponder.panHandlers}
    >
      <View style={{ height: 24 }} />
      <View style={styles.postAudioProgressTrack}>
        <View style={[styles.postAudioProgressFill, { width: `${clampRatio(progress) * 100}%` }]} />
      </View>
    </View>
  );
}

