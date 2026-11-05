import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { collageTemplates } from '../collage/templates';
import { STORY_BRAND_COLOR } from '../config';
import { readCapture, saveCaptureComposition, type CaptureSession } from '../storage/captures';
import { createCompositionWriter, type SaveState } from '../storage/compositionWriter';
import { createEditorHistory, editHistory, editorDirty, type EditorAction } from './history';
import TransformSurface from './TransformSurface';
import EditorVideo, { type VideoControl, type VideoState } from './EditorVideo';

type IconName = ComponentProps<typeof Ionicons>['name'];
function IconButton({ name, label, disabled = false, onPress }: { name: IconName; label: string; disabled?: boolean; onPress?: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.icon, disabled && styles.disabled]}><Ionicons name={name} size={24} color="white" /></Pressable>;
}
function SharePlaceholders() {
  return <View style={styles.shareArea}>
    <Text style={styles.comingSoon}>Paylaşım yakında</Text>
    <View style={styles.shareRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Hikâyen — paylaşım henüz kullanılamıyor" accessibilityState={{ disabled: true }} disabled style={styles.shareButton}>
        <View style={[styles.shareAvatar, { backgroundColor: STORY_BRAND_COLOR }]}><Ionicons name="add" size={21} color="white" /></View><Text style={styles.shareText}>Hikâyen</Text><Ionicons name="lock-closed-outline" size={12} color="#aaa" />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Yakın Arkadaşlar — paylaşım henüz kullanılamıyor" accessibilityState={{ disabled: true }} disabled style={styles.shareButton}>
        <View style={[styles.shareAvatar, { backgroundColor: '#357a53' }]}><Ionicons name="star" size={17} color="white" /></View><Text style={styles.shareText}>Yakın Arkadaşlar</Text><Ionicons name="lock-closed-outline" size={12} color="#aaa" />
      </Pressable>
    </View>
  </View>;
}
function EditorWorkspace({ session }: { session: CaptureSession }) {
  const [history, setHistory] = useState(() => createEditorHistory(session.composition));
  const current = useRef(history);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [closing, setClosing] = useState(false);
  const [gestureBusy, setGestureBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [videoState, setVideoState] = useState<VideoState>({ ready: false, playing: false, error: false });
  const [imageError, setImageError] = useState(false);
  const video = useRef<VideoControl>(null);
  const writer = useRef<ReturnType<typeof createCompositionWriter> | null>(null);
  const mounted = useRef(true), exitPending = useRef(false);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const canvasWidth = Math.min(width, Math.max(0, height - insets.bottom - 78) * 9 / 16);
  const canvasHeight = canvasWidth * 16 / 9;
  const canvasTop = Math.max(0, (height - insets.bottom - 78 - canvasHeight) / 2);
  const toolbarTop = Math.max(insets.top + 6, canvasTop + 8);
  const composition = history.present, background = composition.background;
  const isVideo = background.kind === 'single' && background.asset.kind === 'video';
  useEffect(() => {
    mounted.current = true;
    const instance = createCompositionWriter(value => saveCaptureComposition(session.id, value), setSaveState);
    writer.current = instance;
    return () => { mounted.current = false; instance.dispose(); writer.current = null; };
  }, [session.id]);
  const act = useCallback((action: EditorAction) => {
    const next = editHistory(current.current, action);
    if (next === current.current) return;
    current.current = next; setHistory(next); writer.current?.write(next.present);
  }, []);
  const leave = useCallback(async (discard: boolean) => {
    if (exitPending.current) return;
    exitPending.current = true; setClosing(true);
    try {
      if (discard) act({ type: 'cancel' });
      const persistence = writer.current;
      if (!persistence) throw new Error('Editör hazır değil.');
      persistence.retry();
      await persistence.whenSaved();
      if (mounted.current) { if (router.canGoBack()) router.back(); else router.replace('/story'); }
    } catch { /* The save error stays visible and the scene is retained for retry. */ }
    finally { exitPending.current = false; if (mounted.current) setClosing(false); }
  }, [act]);
  const close = useCallback(() => {
    if (gestureBusy || exitPending.current) return;
    if (!editorDirty(current.current)) { void leave(false); return; }
    Alert.alert('Düzenlemeden çık?', 'Kaynak fotoğraf ve videoların korunur.', [
      { text: 'Devam et', style: 'cancel' },
      { text: 'Değişiklikleri iptal et', style: 'destructive', onPress: () => void leave(true) },
      { text: 'Koru ve çık', onPress: () => void leave(false) },
    ]);
  }, [gestureBusy, leave]);
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; }); return () => sub.remove(); }, [close]);
  const busy = closing || gestureBusy;
  const reportVideo = useCallback((value: VideoState) => setVideoState(value), []);
  return <View style={styles.root}>
    <StatusBar hidden />
    <View testID="story-editor-canvas" style={{ position: 'absolute', top: canvasTop, left: (width - canvasWidth) / 2, width: canvasWidth, height: canvasHeight, overflow: 'hidden', backgroundColor: '#121212', borderRadius: 14 }}>
      {background.kind === 'single' ? <TransformSurface asset={background.asset} width={canvasWidth} height={canvasHeight} value={background.transform} cell={false} selected={selected === 'media'} disabled={closing} onSelect={() => setSelected('media')} onBusy={setGestureBusy} onCommit={transform => act({ type: 'transform', transform })} onTap={isVideo && videoState.ready ? () => video.current?.toggle() : undefined}>
        {background.asset.kind === 'photo' ? <Image source={{ uri: background.asset.uri }} contentFit="fill" style={StyleSheet.absoluteFill} onError={() => setImageError(true)} /> : <EditorVideo uri={background.asset.uri} muted={background.muted} controlRef={video} onState={reportVideo} />}
      </TransformSurface> : background.cells.map(cell => <View key={cell.id} style={{ position: 'absolute', left: cell.frame.x * canvasWidth, top: cell.frame.y * canvasHeight }}>
        <TransformSurface asset={cell.photo} width={cell.frame.width * canvasWidth} height={cell.frame.height * canvasHeight} value={cell.transform} cell selected={selected === cell.id} disabled={closing} onSelect={() => setSelected(cell.id)} onBusy={setGestureBusy} onCommit={transform => act({ type: 'transform', cellId: cell.id, transform })}>
          <Image source={{ uri: cell.photo.uri }} contentFit="fill" style={StyleSheet.absoluteFill} onError={() => setImageError(true)} />
        </TransformSurface>
      </View>)}
      <LinearGradient pointerEvents="none" colors={['#0008', '#0000']} style={styles.topShade} />
      <LinearGradient pointerEvents="none" colors={['#0000', '#0006']} style={styles.bottomShade} />
    </View>
    <View style={[styles.toolbar, { top: toolbarTop }]}>
      <IconButton name="chevron-back" label="Editörden çık" disabled={busy} onPress={close} />
      <View style={styles.tools}>
        <Pressable accessibilityRole="button" accessibilityLabel="Metin — yakında" accessibilityState={{ disabled: true }} disabled style={[styles.icon, styles.disabled]}><Text style={styles.aa}>Aa</Text></Pressable>
        <IconButton name="happy-outline" label="Sticker ve GIF — yakında" disabled />
        <IconButton name="musical-notes-outline" label="Müzik — henüz kullanılamıyor" disabled />
        <IconButton name="brush-outline" label="Çizim — yakında" disabled />
        <IconButton name="download-outline" label="Medya dışa aktarma — yakında" disabled />
      </View>
    </View>
    <View style={[styles.actions, { top: toolbarTop + 52 }]}>
      <View style={styles.actionGroup}>
        <IconButton name="arrow-undo-outline" label="Geri al" disabled={!history.past.length || busy} onPress={() => act({ type: 'undo' })} />
        <IconButton name="arrow-redo-outline" label="Yeniden yap" disabled={!history.future.length || busy} onPress={() => act({ type: 'redo' })} />
      </View>
      <View style={styles.actionGroup}>
        {(saveState === 'saving' || closing) && <ActivityIndicator color="white" style={styles.smallLoader} />}
        {isVideo && <>
          <IconButton name={videoState.playing ? 'pause' : 'play'} label={videoState.playing ? 'Videoyu duraklat' : 'Videoyu oynat'} disabled={!videoState.ready || busy} onPress={() => video.current?.toggle()} />
          <IconButton name={background.kind === 'single' && background.muted ? 'volume-mute' : 'volume-high'} label={background.kind === 'single' && background.muted ? 'Sesi aç' : 'Sesi kapat'} disabled={!videoState.ready || busy} onPress={() => act({ type: 'mute' })} />
        </>}
      </View>
    </View>
    {background.kind === 'collage' && <View style={[styles.templates, { top: canvasTop + canvasHeight - 66 }]}>
      {collageTemplates(background.cells.length).map(template => <Pressable key={template.id} accessibilityRole="button" accessibilityLabel={`${template.label} şablonu`} accessibilityState={{ selected: background.templateId === template.id, disabled: busy }} disabled={busy} onPress={() => act({ type: 'template', templateId: template.id })} style={[styles.template, background.templateId === template.id && styles.activeTemplate]}>
        <View style={{ width: 22, height: 38 }}>{template.frames.map((frame, index) => <View key={index} style={{ position: 'absolute', left: frame.x * 22, top: frame.y * 38, width: frame.width * 22, height: frame.height * 38, backgroundColor: '#eee', borderWidth: .7, borderColor: '#111' }} />)}</View>
      </Pressable>)}
    </View>}
    {(saveState === 'error' || videoState.error || imageError) && <View style={[styles.error, { top: canvasTop + canvasHeight - (background.kind === 'collage' ? 124 : 64) }]}>
      <Text style={styles.errorText}>{saveState === 'error' ? 'Düzenlemeler kaydedilemedi.' : 'Medya görüntülenemedi. Kaynak dosyan korunuyor.'}</Text>
      {saveState === 'error' && <Pressable onPress={() => writer.current?.retry()}><Text style={styles.retry}>Yeniden dene</Text></Pressable>}
    </View>}
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 4 }}><SharePlaceholders /></View>
  </View>;
}
export default function EditorScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const [loaded, setLoaded] = useState<{ id: string; session: CaptureSession | null; error: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    readCapture(sessionId || '').then(session => { if (alive) setLoaded({ id: sessionId, session, error: false }); })
      .catch(() => { if (alive) setLoaded({ id: sessionId, session: null, error: true }); });
    return () => { alive = false; };
  }, [sessionId]);
  if (loaded?.id === sessionId && loaded.session) return <EditorWorkspace key={sessionId} session={loaded.session} />;
  return <View style={[styles.root, styles.loading]}><StatusBar hidden />{loaded?.id === sessionId && loaded.error ? <>
    <Text style={styles.errorText}>Medya açılamadı.</Text><Pressable onPress={() => router.replace('/story')}><Text style={styles.retry}>Kameraya dön</Text></Pressable>
  </> : <ActivityIndicator color="white" />}</View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' }, loading: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  toolbar: { position: 'absolute', left: 10, right: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, tools: { flexDirection: 'row', gap: 4 },
  icon: { width: 39, height: 39, borderRadius: 20, backgroundColor: '#0005', alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: .4 }, aa: { color: 'white', fontSize: 23, fontWeight: '600' },
  actions: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' }, actionGroup: { flexDirection: 'row', alignItems: 'center', gap: 5 }, smallLoader: { width: 28 },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 140 }, bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 90 },
  templates: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', gap: 10 }, template: { width: 43, height: 54, borderRadius: 10, borderWidth: 2, borderColor: '#ffffff55', backgroundColor: '#0007', alignItems: 'center', justifyContent: 'center' }, activeTemplate: { borderColor: STORY_BRAND_COLOR },
  shareArea: { paddingHorizontal: 14 }, comingSoon: { color: '#8b8b8b', fontSize: 10, textAlign: 'center', marginBottom: 8 }, shareRow: { flexDirection: 'row', gap: 9 }, shareButton: { flex: 1, height: 48, borderRadius: 28, backgroundColor: '#ffffff16', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, opacity: .6 }, shareAvatar: { width: 29, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, shareText: { color: 'white', fontSize: 12, fontWeight: '600', flexShrink: 1 },
  error: { position: 'absolute', alignSelf: 'center', maxWidth: '90%', backgroundColor: '#000b', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, errorText: { color: '#eee', fontSize: 12 }, retry: { color: '#efb19e', fontSize: 13, fontWeight: '600' },
});
