import { STORY_UI, STORY_BRAND_COLOR, STORY_PANEL } from '../config';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AudioPreview from './AudioPreview';
import { importTrack, listTracks } from './storage';
import { MAX_MUSIC_CLIP_MS, searchTracks, validateMusic, type AudioTrack, type Music } from './model';
import type { StickerAppearance } from '../editor/model';
const brand = STORY_BRAND_COLOR;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} sn`;
function Button({ children, onPress, disabled = false, selected = false }: { children: string; onPress: () => void; disabled?: boolean; selected?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress} style={[styles.button, selected && { borderColor: brand, backgroundColor: STORY_UI.control }, disabled && { opacity: .4 }]}><Text style={styles.text}>{children}</Text></Pressable>;
}
export function AudioSlider({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const width = useRef(1);
  const change = (event: GestureResponderEvent) => onChange(Math.max(0, Math.min(1, event.nativeEvent.locationX / width.current)));
  return <View style={{ gap: 8 }}><Text style={styles.text}>{label} · %{Math.round(value * 100)}</Text><View accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => onChange(Math.max(0, Math.min(1, value + (event.nativeEvent.actionName === 'increment' ? .05 : -.05))))} onLayout={event => { width.current = event.nativeEvent.layout.width; }} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={change} onResponderMove={change} style={{ height: STORY_UI.touchSize, justifyContent: 'center' }}><View pointerEvents="none" style={{ height: 5, backgroundColor: '#444', borderRadius: 3 }}><View style={{ width: `${value * 100}%`, height: 5, backgroundColor: brand, borderRadius: 3 }} /><View style={{ position: 'absolute', left: `${value * 100}%`, marginLeft: -7, top: -5, width: 15, height: 15, borderRadius: 8, backgroundColor: 'white' }} /></View></View></View>;
}
export default function AudioTool({ sessionId, ownerId, initial, originalVolume, videoDurationMs, appearance: initialAppearance, onDone, onCancel }: { sessionId: string; ownerId?: number; initial?: Music | null; originalVolume: number; videoDurationMs?: number; appearance?: StickerAppearance; onDone: (music: Music | null, volume: number, appearance: StickerAppearance) => void; onCancel: () => void }) {
  const insets = useSafeAreaInsets();
  const [tracks, setTracks] = useState<AudioTrack[]>(initial ? [initial.track] : []), [query, setQuery] = useState('');
  const [music, setMusic] = useState<Music | null>(initial ?? null), [volume, setVolume] = useState(originalVolume);
  const [appearance, setAppearance] = useState<StickerAppearance>(initialAppearance ?? 'paper');
  const [basis, setBasis] = useState<Music['rights']['basis'] | null>(initial?.rights.basis ?? null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [playing, setPlaying] = useState(false), [position, setPosition] = useState(0);
  const [edge, setEdge] = useState<'start' | 'end'>('start');
  const waveformWidth = useRef(1), alive = useRef(true);
  useEffect(() => { alive.current = true; void listTracks(sessionId, ownerId).then(items => { if (alive.current) setTracks(items); }).catch(e => { if (alive.current) setError(e.message); }); return () => { alive.current = false; }; }, [sessionId, ownerId]);
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!busy) onCancel(); return true; }); return () => sub.remove(); }, [busy, onCancel]);
  const select = (track: AudioTrack) => {
    setPlaying(false); setBasis(null); setPosition(0); setError('');
    setMusic({ track, startMs: 0, endMs: Math.min(track.durationMs, Math.max(1000, videoDurationMs ?? 15000), MAX_MUSIC_CLIP_MS), volume: .65, rights: { basis: 'owner', confirmedAt: Date.now(), version: 1 } });
  };
  const trim = (value: number) => {
    if (!music) return;
    setPlaying(false); setPosition(0);
    const ms = Math.round(Math.max(0, Math.min(music.track.durationMs, value)) / 100) * 100;
    if (edge === 'start') {
      const startMs = Math.min(music.track.durationMs - 1000, ms);
      setMusic({ ...music, startMs, endMs: Math.min(music.track.durationMs, Math.max(startMs + 1000, Math.min(music.endMs, startMs + MAX_MUSIC_CLIP_MS))) });
    } else setMusic({ ...music, endMs: Math.min(music.track.durationMs, Math.max(music.startMs + 1000, Math.min(ms, music.startMs + MAX_MUSIC_CLIP_MS))) });
  };
  const importFile = async () => {
    setBusy(true); setPlaying(false); setError('');
    try { const track = await importTrack(sessionId, ownerId); if (track && alive.current) { setTracks(items => [...items, track]); select(track); } }
    catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Ses içe aktarılamadı.'); }
    finally { if (alive.current) setBusy(false); }
  };
  const save = () => {
    try {
      if (music && !basis) throw new Error('Sesin Story’de kullanımı ve paylaşımı için hakkını onayla.');
      const next = music ? { ...music, rights: { basis: basis!, confirmedAt: Date.now(), version: 1 as const } } : null;
      if (next) validateMusic(next);
      setPlaying(false); onDone(next, volume, appearance);
    } catch (e) { setError(e instanceof Error ? e.message : 'Ses kaydedilemedi.'); }
  };
  const filtered = searchTracks(tracks, query);
  const point = (event: GestureResponderEvent) => { if (music) trim(event.nativeEvent.locationX / waveformWidth.current * music.track.durationMs); };
  return <Modal transparent animationType="slide" onRequestClose={() => { if (!busy) onCancel(); }}><View style={styles.root}><Pressable accessibilityLabel="Ses düzenlemeyi iptal et" disabled={busy} onPress={onCancel} style={{ flex: 1, minHeight: 30 }} /><View style={[styles.sheet, { paddingBottom: Math.max(16, insets.bottom), maxHeight: '68%' }]}><View style={styles.header}><Button disabled={busy} onPress={onCancel}>İptal</Button><Text style={styles.title}>Müzik ve ses</Text><Button disabled={busy} onPress={save}>Bitti</Button></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16, paddingBottom: 12 }}>
    <View style={styles.row}><TextInput accessibilityLabel="İçe aktarılan şarkılarda ara" placeholder="Eklediğin parçalarda ara" placeholderTextColor="#999" value={query} onChangeText={setQuery} style={[styles.input, { flex: 1 }]} /><Button disabled={busy} onPress={() => void importFile()}>Dosya seç</Button></View>
    {busy && <ActivityIndicator color={brand} />}
    {query !== '' && filtered.length === 0 && <Text style={styles.secondary}>Eşleşen parça yok.</Text>}
    {!tracks.length && !busy && <Text style={styles.secondary}>Cihazından MP3, M4A, AAC, WAV, AIFF veya CAF ekle. En fazla 50 MB / 10 dakika.</Text>}
    <ScrollView style={{ maxHeight: 100 }} nestedScrollEnabled>{filtered.map(track => <Pressable key={track.id} accessibilityRole="button" accessibilityLabel={`${track.title} seç`} accessibilityState={{selected:music?.track.id===track.id,disabled:busy}} disabled={busy} onPress={() => select(track)} style={[styles.track, music?.track.id === track.id && { borderColor: brand }]}><Text numberOfLines={1} style={styles.text}>♫ {track.title}</Text><Text style={styles.secondary}>{track.artist || 'Cihazdan'} · {seconds(track.durationMs)}</Text></Pressable>)}</ScrollView>
    {music && <>
      <View style={styles.row}><TextInput accessibilityLabel="Şarkı adı" maxLength={120} value={music.track.title} onChangeText={title => setMusic({ ...music, track: { ...music.track, title } })} style={[styles.input, { flex: 1 }]} /><TextInput accessibilityLabel="Sanatçı" placeholder="Sanatçı" placeholderTextColor="#999" maxLength={120} value={music.track.artist} onChangeText={artist => setMusic({ ...music, track: { ...music.track, artist } })} style={[styles.input, { flex: 1 }]} /></View>
      <View style={styles.row}><Button selected={edge === 'start'} onPress={() => setEdge('start')}>{`Başlangıç ${seconds(music.startMs)}`}</Button><Button selected={edge === 'end'} onPress={() => setEdge('end')}>{`Bitiş ${seconds(music.endMs)}`}</Button></View>
      <View accessibilityLabel="Gerçek ses dalga formu; seçili sınırı ayarlamak için sürükle" onLayout={event => { waveformWidth.current = event.nativeEvent.layout.width; }} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={point} onResponderMove={point} style={styles.waveform}><View pointerEvents="none" style={styles.bars}>{music.track.waveform.map((peak, index) => <View key={index} style={{ flex: 1, marginHorizontal: .5, height: Math.max(2, peak * 54), backgroundColor: index / 80 >= music.startMs / music.track.durationMs && index / 80 <= music.endMs / music.track.durationMs ? brand : '#666' }} />)}</View><View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: `${music.startMs / music.track.durationMs * 100}%`, width: `${(music.endMs - music.startMs) / music.track.durationMs * 100}%`, borderWidth: 2, borderColor: brand, borderRadius: 4 }} /><View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: 'white', left: `${(music.startMs + position) / music.track.durationMs * 100}%` }} /></View>
      <View style={styles.row}><Button onPress={() => trim((edge === 'start' ? music.startMs : music.endMs) - 500)}>−0.5 sn</Button><Button onPress={() => { setError(''); setPlaying(v => !v); }}>{playing ? 'Duraklat' : 'Bölümü dinle'}</Button><Button onPress={() => trim((edge === 'start' ? music.startMs : music.endMs) + 500)}>+0.5 sn</Button></View>
      <Text style={styles.secondary}>{seconds(music.endMs - music.startMs)} seçildi. {videoDurationMs ? 'Müzik video başında başlar; bölüm bitince video kendi sesiyle devam eder.' : 'Fotoğraf / kolaj bu süreyle sesli video olur.'}</Text>
      <AudioSlider label="Müzik sesi" value={music.volume} onChange={value => setMusic({ ...music, volume: value })} />
      <View style={styles.row}>{(['paper','clear','brand','dark'] as const).map((style, index) => <Button key={style} selected={appearance === style} onPress={() => setAppearance(style)}>{['Beyaz','Şeffaf','Duyona','Koyu'][index]}</Button>)}</View>
      <Text style={styles.secondary}>Bu sesi Story’de kullanma, video ile birleştirme ve paylaşma hakkım:</Text><View style={styles.row}><Button selected={basis === 'owner'} onPress={() => setBasis('owner')}>Eser ve kayıt bana ait</Button><Button selected={basis === 'permission'} onPress={() => setBasis('permission')}>Gerekli iznim var</Button></View>
      <Button onPress={() => { setMusic(null); setBasis(null); setPlaying(false); }}>Müziği kaldır</Button>
      {playing && <AudioPreview music={music} enabled={!busy} durationMs={Math.min(videoDurationMs ?? Infinity, music.endMs - music.startMs)} onError={message => { setError(message); setPlaying(false); }} onProgress={setPosition} />}
    </>}
    {videoDurationMs !== undefined && <AudioSlider label="Orijinal video sesi (0 = kapalı)" value={volume} onChange={setVolume} />}
    {!!error && <Text accessibilityRole="alert" style={{ color: '#ffb9a7' }}>{error}</Text>}
    <Text style={styles.secondary}>Yalnızca cihazından eklediğin parçalar aranır. Lisanslı çevrim içi katalog ve şarkı sözü sağlayıcısı bağlı değil.</Text>
    </ScrollView></View></View></Modal>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: '#0006' }, sheet: { ...STORY_PANEL, backgroundColor: STORY_UI.surface, borderTopLeftRadius: STORY_UI.sheetRadius, borderTopRightRadius: STORY_UI.sheetRadius, padding: 16, gap: 16 }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, title: { color: 'white', fontSize: 17, fontWeight: '700' }, text: { color: 'white', fontSize: 13 }, secondary: { color: '#aaa', fontSize: 11, lineHeight: 16 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, input: { color: 'white', borderRadius: 12, backgroundColor: '#292929', padding: 11, fontSize: 13 }, button: { minHeight:44,justifyContent:'center',padding: 10, borderRadius: 22, borderWidth:1,borderColor:STORY_UI.border,backgroundColor:STORY_UI.control }, track: { borderWidth: 1, borderColor: STORY_UI.panelBorder, backgroundColor: STORY_UI.card, padding: 12, borderRadius: STORY_UI.cardRadius, marginBottom: 6 }, waveform: { height: 64, position: 'relative', justifyContent: 'center' }, bars: { flexDirection: 'row', alignItems: 'center', height: 60 } });
