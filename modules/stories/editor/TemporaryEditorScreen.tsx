import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { readCapture, type CaptureSession } from '../storage/captures';
import { STORY_BRAND_COLOR } from '../config';
import CollageWorkspace from '../collage/CollageWorkspace';
// Expo Video exposes mutable native player properties as its supported API.
/* eslint-disable react-hooks/immutability */
function RecordedVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer({ uri }, p => { p.loop = true; p.muted = false; p.play(); });
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => { const sub = player.addListener('statusChange', value => setError(value.status === 'error')); return () => sub.remove(); }, [player]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') { player.pause(); setPlaying(false); } }); return () => sub.remove(); }, [player]);
  useFocusEffect(useCallback(() => () => {
    // useVideoPlayer may already have released its native object on unmount.
    try { player.pause(); } catch { /* No player remains to pause. */ }
  }, [player]));
  return <>
    <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
    {error && <Text style={styles.videoError}>Video oynatılamadı. Dosya cihazında korunuyor.</Text>}
    <View style={styles.videoControls}>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Videoyu duraklat' : 'Videoyu oynat'} onPress={() => { if (playing) player.pause(); else player.play(); setPlaying(!playing); }} style={styles.icon}><Ionicons name={playing ? 'pause' : 'play'} color="white" size={24} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Sesi aç' : 'Sesi kapat'} onPress={() => { player.muted = !muted; setMuted(!muted); }} style={styles.icon}><Ionicons name={muted ? 'volume-mute' : 'volume-high'} color="white" size={24} /></Pressable>
    </View>
  </>;
}
export default function TemporaryEditorScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const [session, setSession] = useState<CaptureSession | null>(null);
  const [error, setError] = useState(false);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const frameWidth = Math.min(width, Math.max(0, height - insets.top - insets.bottom - 116) * 9 / 16);
  useEffect(() => { let alive = true; readCapture(sessionId || '').then(value => { if (alive) setSession(value); }).catch(() => { if (alive) setError(true); }); return () => { alive = false; }; }, [sessionId]);
  if (session?.composition.background.kind === 'collage') return <CollageWorkspace session={session} />;
  const asset = session?.composition.background.kind === 'single' ? session.composition.background.asset : null;
  return <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
    <StatusBar hidden />
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Çekimi kapat" onPress={() => router.replace('/home')} style={styles.icon}><Ionicons name="close" size={29} color="white" /></Pressable><Text style={styles.label}>{asset ? 'Çekim cihazında korundu' : 'Çekim'}</Text><View style={styles.icon} /></View>
    <View style={styles.body}><View testID="story-editor-canvas" style={{ width: frameWidth, aspectRatio: 9 / 16, overflow: 'hidden', backgroundColor: '#171717' }}>
      {asset?.kind === 'photo' ? <Image source={{ uri: asset.uri }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : asset?.kind === 'video' ? <RecordedVideo uri={asset.uri} /> : error ? <Text style={styles.videoError}>Çekim açılamadı.</Text> : <ActivityIndicator color="white" style={StyleSheet.absoluteFill} />}
    </View></View>
    <View style={styles.footer}><Text style={styles.note}>Düzenleme araçları sonraki fazda.</Text><Pressable accessibilityRole="button" accessibilityLabel="Yeni çekim" onPress={() => router.replace('/story')} style={styles.newCapture}><Text style={styles.white}>Yeni çekim</Text></Pressable></View>
  </View>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: '#000' }, header: { height: 50, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12 }, label: { color: '#fff', fontSize: 12 }, body: { flex: 1, alignItems: 'center', justifyContent: 'center' }, icon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0004', borderRadius: 22 }, footer: { height: 66, paddingHorizontal: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, note: { color: '#aaa', fontSize: 11 }, newCapture: { backgroundColor: STORY_BRAND_COLOR, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 24 }, white: { color: '#fff', fontWeight: '600' }, videoControls: { position: 'absolute', bottom: 12, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' }, videoError: { color: '#fff', padding: 24, textAlign: 'center' } });
