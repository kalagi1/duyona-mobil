import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORY_UI, STORY_BRAND_COLOR, STORY_PANEL } from '../config';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { VideoAsset } from '../core/media';
import { exportNative } from '../export/native';

type Clip = { uri: string; durationMs: number; start: string; end: string; speed: number; volume: number };
const seconds = (text: string) => text.trim() ? Number(text.replace(',', '.')) : NaN;
const clip = (uri: string, durationMs: number): Clip => ({ uri, durationMs, start: '0', end: String(durationMs / 1000), speed: 1, volume: 1 });
const text = { color: 'white' };
const field = { ...text, backgroundColor: '#303030', padding: 10, flex: 1, borderRadius: 8 };
export default function VideoTool({ asset, frameMs, hasCaptions, onApply, onClose }: {
  asset: VideoAsset; frameMs: number; hasCaptions: boolean;
  onApply: (asset: VideoAsset, changed: boolean) => Promise<void>; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [clips, setClips] = useState(() => [clip(asset.uri, asset.durationMs)]);
  const [cover, setCover] = useState(String((asset.coverTimeMs ?? 0) / 1000));
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false);
  const edited = clips.length !== 1 || clips[0].uri !== asset.uri || seconds(clips[0].start) !== 0 ||
    seconds(clips[0].end) * 1000 !== asset.durationMs && clips[0].end !== String(asset.durationMs / 1000) || clips[0].speed !== 1 || clips[0].volume !== 1;
  const update = (i: number, patch: Partial<Clip>) => setClips(list => list.map((value, index) => index === i ? { ...value, ...patch } : value));
  const move = (from: number, to: number) => setClips(list => list.map((value, index) => index === from ? list[to] : index === to ? list[from] : value));
  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await work(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Video düzenlenemedi.'); }
    finally { lock.current = false; setBusy(false); }
  }
  const add = () => run(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsMultipleSelection: true, selectionLimit: 6 - clips.length });
    if (result.canceled) return;
    const additions = result.assets.slice(0, 6 - clips.length).map(item => {
      if (!item.duration || !item.uri.startsWith('file://')) throw new Error('Klip süresi okunamadı.');
      return clip(item.uri, item.duration);
    });
    setClips(list => [...list, ...additions]);
  });
  const apply = () => run(async () => {
    const coverTimeMs = seconds(cover) * 1000;
    if (edited && hasCaptions) throw new Error('Klip zamanlamasını değiştirmeden önce altyazıları kaldır. Ardından yeni videodan altyazı oluşturabilirsin.');
    const plan = clips.map(value => {
      const startMs = seconds(value.start) * 1000, endMs = Math.min(value.durationMs, seconds(value.end) * 1000);
      if (!Number.isFinite(startMs) || startMs < 0 || !Number.isFinite(endMs) || seconds(value.end) * 1000 > value.durationMs + .001 || (endMs - startMs) / value.speed < 100) throw new Error('Her klip için geçerli bir başlangıç ve bitiş gir.');
      return { uri: value.uri, startMs, endMs, speed: value.speed, volume: value.volume };
    });
    const duration = plan.reduce((total, value) => total + (value.endMs - value.startMs) / value.speed, 0);
    if (edited && duration > 60000) throw new Error('Birleştirilen video en fazla 60 saniye olabilir.');
    if (!Number.isFinite(coverTimeMs) || coverTimeMs < 0 || coverTimeMs >= duration) throw new Error('Kapak saniyesi video süresinin içinde olmalı.');
    const native = exportNative();
    if (native.clipEditingVersion !== 1) throw new Error('Video düzenleme için güncel iOS derlemesi gerekli.');
    if (!edited) { await onApply({ ...asset, coverTimeMs }, false); return; }
    const result = await native.assembleClipsAsync(JSON.stringify(plan));
    try {
      if (!result.durationMs || result.mime !== 'video/mp4' || Math.abs(result.durationMs - duration) > 250) throw new Error('İşlenen video süresi doğrulanamadı.');
      await onApply({ ...asset, uri: result.uri, durationMs: result.durationMs, width: result.width, height: result.height,
        hasAudio: result.hasAudio === true, coverTimeMs: Math.min(coverTimeMs, Math.max(0, result.durationMs - 1)) }, true);
    } finally { await FileSystem.deleteAsync(result.uri, { idempotent: true }).catch(() => {}); }
  });
  const button = (label: string, onPress: () => void, disabled = false) => <ToolButton label={label} onPress={onPress} disabled={busy || disabled} />;
  return <Modal animationType="slide" onRequestClose={() => { if (!lock.current) onClose(); }} transparent>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0007' }}>
      <View style={{ ...STORY_PANEL, maxHeight: '78%', padding: 20, paddingBottom: Math.max(16,insets.bottom), backgroundColor: STORY_UI.surface, borderTopLeftRadius: STORY_UI.sheetRadius, borderTopRightRadius: STORY_UI.sheetRadius }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{button('İptal', onClose)}<ToolButton label="Videoyu uygula" onPress={apply} disabled={busy} /></View>
        <ScrollView keyboardShouldPersistTaps="handled">
          {clips.map((value, i) => <View key={i} style={{ paddingVertical: 8, gap: 5 }}>
            <Text style={text}>Klip {i + 1} · {(value.durationMs / 1000).toFixed(2)} sn</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput accessibilityLabel={`Klip ${i + 1} başlangıç saniyesi`} keyboardType="decimal-pad" editable={!busy} value={value.start} onChangeText={start => update(i, { start })} style={field} />
              <TextInput accessibilityLabel={`Klip ${i + 1} bitiş saniyesi`} keyboardType="decimal-pad" editable={!busy} value={value.end} onChangeText={end => update(i, { end })} style={field} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {button(`Hız ${value.speed}×`, () => update(i, { speed: value.speed === 2 ? .5 : value.speed === .5 ? 1 : 2 }))}
              {button(`Ses %${value.volume * 100}`, () => update(i, { volume: value.volume === 0 ? 1 : value.volume - .25 }))}
              {button('↑', () => move(i, i - 1), i === 0)}{button('↓', () => move(i, i + 1), i === clips.length - 1)}
              {button('Sil', () => setClips(list => list.filter((_, index) => index !== i)), clips.length === 1)}
            </View>
          </View>)}
          <ToolButton label="Galeriden klip ekle" onPress={add} disabled={busy || clips.length >= 6} />
          <Text style={text}>Kapak karesi (saniye)</Text>
          <TextInput accessibilityLabel="Kapak karesi saniyesi" keyboardType="decimal-pad" editable={!busy} value={cover} onChangeText={setCover} style={field} />
          {button('Editördeki kareyi kapak yap', () => setCover(String(Math.floor(frameMs) / 1000)), edited)}
          {busy && <ActivityIndicator color="white" />}
          {!!error && <Text accessibilityRole="alert" style={{ color: '#ffb9a7' }}>{error}</Text>}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

function ToolButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} accessibilityState={{disabled}} disabled={disabled} style={{ minHeight:STORY_UI.touchSize,justifyContent:'center',padding: 10,borderRadius:22,backgroundColor:STORY_UI.control,margin:3, opacity: disabled ? .4 : 1 }}><Text style={[text,label==='Videoyu uygula'&&{color:STORY_BRAND_COLOR}]}>{label}</Text></Pressable>;
}
