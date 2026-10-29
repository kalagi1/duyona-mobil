import { Ionicons } from "@expo/vector-icons";
import { useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "../src/lib/safeNavigation";

export function VoiceMessage({ uri }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  useFocusEffect(useCallback(() => () => { player.pause(); }, [player]));
  return <TouchableOpacity accessibilityLabel={status.playing ? "Sesli mesajı duraklat" : "Sesli mesajı dinle"} onPress={async () => {
    if (status.playing) player.pause();
    else { if (status.didJustFinish) await player.seekTo(0); await setAudioModeAsync({ allowsRecording:false, playsInSilentMode:true }); player.play(); }
  }} style={{flexDirection:"row",alignItems:"center",gap:10,padding:12,minWidth:180}}>
    <Ionicons name={status.playing ? "pause-circle" : "play-circle"} size={32} color="#258CF4" />
    <Text>Sesli mesaj · {Math.floor(status.currentTime || 0)} / {Math.floor(status.duration || 0)} sn</Text>
  </TouchableOpacity>;
}

export function VoiceRecorderButton({ onRecorded, disabled }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const timer = useRef(null);
  const finish = useCallback(async (keep) => {
    if (!active.current) return;
    active.current = false; clearTimeout(timer.current); setBusy(true);
    try { await recorder.stop(); const uri = recorder.uri;
      if (keep && uri) onRecorded({ uri, name:`voice-${Date.now()}.m4a`, mimeType:"audio/mp4", type:"audio" });
    } catch { if (keep) Alert.alert("Kayıt alınamadı", "Lütfen tekrar dene."); }
    finally { setRecording(false); setBusy(false); await setAudioModeAsync({allowsRecording:false}).catch(() => {}); }
  }, [recorder, onRecorded]);
  useFocusEffect(useCallback(() => () => { finish(false); }, [finish]));
  useEffect(() => { const sub = AppState.addEventListener("change", state => {if (state !== "active") finish(false);}); return () => sub.remove(); }, [finish]);
  const start = async () => {
    if (busy) return;
    if (recording) return finish(true);
    setBusy(true);
    try { const perm = await requestRecordingPermissionsAsync(); if (!perm.granted) { Alert.alert("Mikrofon izni", "Sesli mesaj için mikrofon izni gerekli."); return; }
      await setAudioModeAsync({allowsRecording:true, playsInSilentMode:true});
      await recorder.prepareToRecordAsync(); recorder.record(); active.current=true; setRecording(true);
      timer.current=setTimeout(() => finish(true),120000);
    } catch { Alert.alert("Kayıt başlatılamadı", "Mikrofonunu kontrol edip tekrar dene."); }
    finally { setBusy(false); }
  };
  return <View style={{flexDirection:"row",alignItems:"center"}}><TouchableOpacity onPress={start} disabled={disabled || busy} accessibilityLabel={recording ? "Kaydı bitir" : "Sesli mesaj kaydet"} style={{padding:10}}>
    {busy ? <ActivityIndicator /> : <Ionicons name={recording ? "stop-circle" : "mic-outline"} size={26} color={recording ? "#DC2626" : "#64748B"} />}
  </TouchableOpacity>{recording && <TouchableOpacity onPress={() => finish(false)} accessibilityLabel="Kaydı iptal et" style={{padding:8}}><Text style={{color:"#DC2626"}}>İptal</Text></TouchableOpacity>}</View>;
}
