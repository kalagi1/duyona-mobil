import { Ionicons } from "@expo/vector-icons";
import { useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Animated, Keyboard, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { useIsFocused } from "../src/lib/safeNavigation";

const time = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
// Decorative waveform; progress follows playback, heights are not audio samples.
const WAVE_HEIGHTS = [7, 15, 23, 17, 11, 21, 28, 16, 25, 18, 10, 7, 16, 20, 13, 26, 18, 22, 29, 15, 8];
const PLAYBACK_RATES = [1, 1.5, 2];

export function VoiceMessage({ uri, mine = false }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const focused = useIsFocused();
  const [rate, setRate] = useState(1);
  useEffect(() => { if (!focused) player.pause(); }, [focused, player]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => { if (state !== "active") player.pause(); });
    return () => sub.remove();
  }, [player]);
  const progress = status.duration > 0 ? status.currentTime / status.duration : 0;
  const toggle = async () => {
    try {
      if (status.playing) player.pause();
      else {
        if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration)) await player.seekTo(0);
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
        player.shouldCorrectPitch = true;
        player.setPlaybackRate(rate);
        player.play();
      }
    } catch { Alert.alert("Ses açılamadı", "Sesli mesajı tekrar açmayı dene."); }
  };
  const changeRate = () => {
    const next = PLAYBACK_RATES[(PLAYBACK_RATES.indexOf(rate) + 1) % PLAYBACK_RATES.length];
    try {
      player.shouldCorrectPitch = true;
      player.setPlaybackRate(next);
      setRate(next);
    } catch { Alert.alert("Hız değiştirilemedi", "Sesli mesajı açıp tekrar dene."); }
  };
  return <View style={audioStyles.row}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={status.playing ? "Sesli mesajı duraklat" : "Sesli mesajı dinle"} onPress={toggle} style={[audioStyles.play, mine && audioStyles.playMine]}>
      {status.isBuffering ? <ActivityIndicator size="small" color="#AD4935" /> :
        <Ionicons name={status.playing ? "pause" : "play"} size={21} color="#AD4935" />}
    </TouchableOpacity>
    <View style={audioStyles.wave} importantForAccessibility="no" accessibilityElementsHidden>
      {WAVE_HEIGHTS.map((height, i) => <View key={i} style={{
        width: 3, borderRadius: 2, height,
        backgroundColor: mine ? "#fff" : (i / WAVE_HEIGHTS.length < progress ? "#AD4935" : "#9D9CA3"),
        opacity: mine && i / WAVE_HEIGHTS.length >= progress ? 0.45 : 1,
      }} />)}
    </View>
    <Text style={[audioStyles.time, mine && { color: "#fff" }]}>{time(status.playing || status.currentTime > 0 ? status.currentTime : status.duration || 0)}</Text>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Oynatma hızı ${rate}x`} accessibilityHint="Dokunarak 1x, 1.5x ve 2x arasında değiştir" onPress={changeRate} style={[audioStyles.rate, mine && audioStyles.rateMine]}>
      <Text style={[audioStyles.rateText, mine && { color: "#fff" }]}>{rate}x</Text>
    </TouchableOpacity>
  </View>;
}

const audioStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 2, width: 242, maxWidth: "100%" },
  play: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#F8E5DF", alignItems: "center", justifyContent: "center" },
  playMine: { backgroundColor: "#fff" },
  wave: { flex: 1, minWidth: 30, overflow: "hidden", flexDirection: "row", gap: 2, height: 32, alignItems: "center" },
  time: { fontSize: 13, color: "#171721", fontVariant: ["tabular-nums"], minWidth: 32 },
  rate: { minWidth: 49, minHeight: 44, borderRadius: 24, paddingHorizontal: 8, flexDirection: "row", gap: 3, alignItems: "center", justifyContent: "center", backgroundColor: "#F8EDE9" },
  rateMine: { backgroundColor: "#913C2B" },
  rateText: { color: "#8E493A", fontSize: 12, fontWeight: "600" },
});

export function VoiceRecorderButton({ onRecorded, disabled, renderIdle, triggerStyle }) {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const state = useAudioRecorderState(recorder, 250);
  const focused = useIsFocused();
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!recording) { pulse.setValue(0); return; }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [recording, pulse]);
  const active = useRef(false);
  const locked = useRef(false);
  const cancelled = useRef(false);
  const onRecordedRef = useRef(onRecorded);
  useEffect(() => { onRecordedRef.current = onRecorded; }, [onRecorded]);
  const finish = useCallback(async (keep) => {
    if (!active.current || locked.current) return;
    locked.current = true;
    active.current = false;
    setBusy(true);
    try {
      const duration = recorder.getStatus().durationMillis;
      await recorder.stop();
      if (keep && !cancelled.current && recorder.uri) {
        if (duration < 500) Alert.alert("Kayıt çok kısa", "En az bir saniye ses kaydet.");
        else onRecordedRef.current({ uri: recorder.uri, name: `voice-${Date.now()}.m4a`, mimeType: "audio/mp4", type: "audio" });
      }
    } catch { if (keep) Alert.alert("Kayıt alınamadı", "Lütfen tekrar dene."); }
    finally {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      locked.current = false; setRecording(false); setBusy(false);
    }
  }, [recorder]);
  useEffect(() => {
    if (!focused) { cancelled.current = true; void finish(false); }
  }, [focused, finish]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") { cancelled.current = true; void finish(false); }
    });
    return () => { cancelled.current = true; sub.remove(); void finish(false); };
  }, [finish]);
  useEffect(() => { if (state.durationMillis >= 120000 && recording) void finish(true); }, [state.durationMillis, recording, finish]);
  const start = async () => {
    if (locked.current) return;
    if (active.current) return finish(true);
    locked.current = true; cancelled.current = false; setBusy(true);
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) { Alert.alert("Mikrofon izni", "Sesli mesaj için mikrofon izni gerekli."); return; }
      // The permission dialog itself may temporarily background the application.
      if (!focused || AppState.currentState !== "active") return;
      cancelled.current = false;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (cancelled.current) { await recorder.stop(); return; }
      Keyboard.dismiss();
      recorder.record(); active.current = true; setRecording(true);
    } catch { Alert.alert("Kayıt başlatılamadı", "Mikrofonunu kontrol edip tekrar dene."); }
    finally {
      if (!active.current) await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      locked.current = false; setBusy(false);
    }
  };
  const trigger = <TouchableOpacity onPress={start} disabled={busy || disabled} accessibilityRole="button" accessibilityLabel="Sesli mesaj kaydet" accessibilityHint="Kaydı başlatır. Göndermeden önce dinleyebilirsin." accessibilityState={{ disabled: Boolean(busy || disabled), busy }} activeOpacity={0.7} style={[recordStyles.trigger, triggerStyle, (busy || disabled) && recordStyles.disabled]}>
    {busy ? <ActivityIndicator color="#A34A38" /> : <Ionicons name="mic-outline" size={21} color="#737782" />}
  </TouchableOpacity>;
  if (!recording) return renderIdle ? renderIdle(trigger) : trigger;
  return <View style={recordStyles.panel}>
    <View style={recordStyles.recordingHeader}>
      <Animated.View style={[recordStyles.recordingDot, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }]} />
      <Text style={recordStyles.recordingTitle}>Ses kaydediliyor</Text>
      <Text accessibilityLabel="Kayıt süresi" style={recordStyles.timer}>{time(state.durationMillis / 1000)}</Text>
    </View>
    <Text style={recordStyles.hint}>Bitirdiğinde dinleyip gönderebilirsin.</Text>
    <View style={recordStyles.controls}>
      <TouchableOpacity onPress={() => finish(false)} disabled={busy} accessibilityRole="button" accessibilityLabel="Kaydı sil" style={[recordStyles.cancel, busy && recordStyles.disabled]}>
        <Ionicons name="trash-outline" size={20} color="#A34A38" />
      </TouchableOpacity>
      <TouchableOpacity onPress={() => finish(true)} disabled={busy} accessibilityRole="button" accessibilityLabel="Kaydı bitir ve dinle" style={[recordStyles.send, busy && recordStyles.disabled]}>
        {busy ? <ActivityIndicator color="#fff" /> : <><Text style={recordStyles.sendText}>Bitir ve dinle</Text><Ionicons name="checkmark" size={20} color="#fff" /></>}
      </TouchableOpacity>
    </View>
  </View>;
}

const recordStyles = StyleSheet.create({
  trigger: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E6E7EB", alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
  panel: { padding: 12 },
  recordingHeader: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, paddingTop: 4 },
  recordingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#C45144" },
  recordingTitle: { flex: 1, fontSize: 14, fontWeight: "600", color: "#303440" },
  timer: { color: "#A34A38", fontSize: 17, fontWeight: "600", fontVariant: ["tabular-nums"] },
  hint: { color: "#8A909C", fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 16, paddingHorizontal: 4 },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  cancel: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: "#E9D6D0", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  send: { minHeight: 44, paddingHorizontal: 16, gap: 8, flexDirection: "row", borderRadius: 22, backgroundColor: "#A34A38", alignItems: "center", justifyContent: "center" },
  sendText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
});
