import { useFeedStyles } from "../../src/theme/feedAppearance";
import { useEffect, useState } from "react";
import { View, PanResponder } from "react-native";
import { styles as baseStyles } from "./styles";

const clampRatio = (value) => Math.max(0, Math.min(1, Number(value) || 0));

// Android'de locationX, parmağın o an üzerinde olduğu görünüme göredir; parmak çubuktan
// taşınca sıfıra düşer. Bu yüzden konum, ilk dokunuş + kayma mesafesinden (dx) hesaplanır.
function createSeekGesture() {
  let width = 0;
  let startX = 0;
  let handlers = {};
  const ratioAt = (dx) => clampRatio((startX + Number(dx || 0)) / width);
  const finish = (_, gestureState) => {
    if (width > 0) handlers.onSeekCommit?.(ratioAt(gestureState?.dx));
    handlers.onSeekEnd?.();
  };
  const { panHandlers } = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: (_, gestureState) =>
      Math.abs(Number(gestureState?.dx || 0)) >= Math.abs(Number(gestureState?.dy || 0)),
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (event) => {
      startX = Number(event?.nativeEvent?.locationX) || 0;
      handlers.onSeekStart?.();
      if (width > 0) handlers.onSeekPreview?.(ratioAt(0));
    },
    onPanResponderMove: (_, gestureState) => {
      if (width > 0) handlers.onSeekPreview?.(ratioAt(gestureState?.dx));
    },
    onPanResponderRelease: finish,
    onPanResponderTerminate: finish,
  });
  return {
    panHandlers,
    setWidth: (value) => { width = Number(value) || 0; },
    setHandlers: (next) => { handlers = next; },
  };
}

export function AudioSeekWave({
  progress = 0,
  onSeekPreview,
  onSeekCommit,
  onSeekStart,
  onSeekEnd,
}) {
  const styles = useFeedStyles(baseStyles);
  // Tek kez kurulur: sürükleme sırasında yeniden kurulursa kayma mesafesi sıfırlanır.
  const [gesture] = useState(createSeekGesture);
  useEffect(() => {
    gesture.setHandlers({ onSeekPreview, onSeekCommit, onSeekStart, onSeekEnd });
  }, [gesture, onSeekPreview, onSeekCommit, onSeekStart, onSeekEnd]);

  return (
    <View
      style={styles.postAudioSeekWrap}
      accessible accessibilityRole="adjustable" accessibilityLabel="Ses ilerlemesi"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
      accessibilityActions={[{ name: "increment", label: "İleri sar" }, { name: "decrement", label: "Geri sar" }]}
      onAccessibilityAction={({ nativeEvent }) => onSeekCommit?.(clampRatio(progress + (nativeEvent.actionName === "increment" ? 0.05 : -0.05)))}
      onLayout={(event) => {
        gesture.setWidth(event?.nativeEvent?.layout?.width);
      }}
      {...gesture.panHandlers}
    >
      <View pointerEvents="none" style={{ height: 24 }} />
      <View pointerEvents="none" style={styles.postAudioProgressTrack}>
        <View style={[styles.postAudioProgressFill, { width: `${clampRatio(progress) * 100}%` }]} />
      </View>
    </View>
  );
}

