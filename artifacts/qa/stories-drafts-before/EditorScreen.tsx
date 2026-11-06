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
import SceneObject from './SceneObject';
import DrawingPlane from './DrawingPlane';
import TextTool, { Swatches } from './TextTool';
import StickerTool from './StickerTool';
import StickerTrayHandle from './StickerTrayHandle';
import { newText, newSticker, stickerSize, type ObjectLayer, type TextLayer } from './tools';
import type { Layer } from './model';
import { NO_GUIDES, type CenterGuides } from './objectGesture';
import SnapshotRenderer, { type SnapshotControl } from '../export/SnapshotRenderer';
import ExportControl, { useStoryExport } from '../export/ExportControl';
import ShareControls, { useStoryPublication } from '../publish/ShareControls';
import EditorVideo, { type VideoControl, type VideoState } from './EditorVideo';

type IconName = ComponentProps<typeof Ionicons>['name'];
function IconButton({ name, label, disabled = false, onPress }: { name: IconName; label: string; disabled?: boolean; onPress?: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.icon, disabled && styles.disabled]}><Ionicons name={name} size={24} color="white" /></Pressable>;
}
function EditorWorkspace({ session }: { session: CaptureSession }) {
  const exportRenderer = useRef<SnapshotControl>(null);
  const mediaExport = useStoryExport(exportRenderer);
  const publication = useStoryPublication();
  const [history, setHistory] = useState(() => createEditorHistory(session.composition));
  const current = useRef(history);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [closing, setClosing] = useState(false);
  const [gestureBusy, setGestureBusy] = useState(false);
  const [textDraft, setTextDraft] = useState<TextLayer | null>(null);
  const [stickerDraft, setStickerDraft] = useState<Extract<Layer, { kind: 'sticker' }> | 'new' | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [brush, setBrush] = useState<'brush' | 'eraser'>('brush');
  const [ink, setInk] = useState('#FFFFFF'), [thickness, setThickness] = useState(.012);
  const [dragging, setDragging] = useState(false), [deleting, setDeleting] = useState(false);
  const [trashVisible,setTrashVisible]=useState(false);
  const [guides,setGuides]=useState<CenterGuides>(NO_GUIDES);
  const [toolError, setToolError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [videoState, setVideoState] = useState<VideoState>({ ready: false, playing: false, error: false });
  const [imageError, setImageError] = useState(false);
  const video = useRef<VideoControl>(null);
  const writer = useRef<ReturnType<typeof createCompositionWriter> | null>(null);
  const mounted = useRef(true), exitPending = useRef(false);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const canvasWidth = Math.min(width, Math.max(0, height - insets.top - insets.bottom - 64) * 9 / 16);
  const canvasHeight = canvasWidth * 16 / 9;
  const canvasTop = Math.max(insets.top, height - insets.bottom - 64 - canvasHeight);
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
    let next;
    try { next = editHistory(current.current, action); setToolError(''); }
    catch (error) { setToolError(error instanceof Error ? error.message : 'Düzenleme uygulanamadı.'); return false; }
    if (next === current.current) return true;
    current.current = next; setHistory(next); writer.current?.write(next.present); return true;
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
    if (gestureBusy || mediaExport.busy || publication.busy || exitPending.current) return;
    if (textDraft) { setTextDraft(null); return; }
    if (stickerDraft) { setStickerDraft(null); return; }
    if (drawing) { setDrawing(false); return; }
    if (!editorDirty(current.current)) { void leave(false); return; }
    Alert.alert('Düzenlemeden çık?', 'Kaynak fotoğraf ve videoların korunur.', [
      { text: 'Devam et', style: 'cancel' },
      { text: 'Değişiklikleri iptal et', style: 'destructive', onPress: () => void leave(true) },
      { text: 'Koru ve çık', onPress: () => void leave(false) },
    ]);
  }, [gestureBusy, mediaExport.busy, publication.busy, leave, textDraft, stickerDraft, drawing]);
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; }); return () => sub.remove(); }, [close]);
  const busy = closing || gestureBusy || mediaExport.busy || publication.busy;
  const toolOpen = !!textDraft || !!stickerDraft || drawing;
  const editObject = (layer: ObjectLayer) => { if (layer.kind === 'text') setTextDraft(layer); else setStickerDraft(layer); };
  const drag = useCallback((active: boolean, trash: boolean, showTrash: boolean) => { setGestureBusy(active); setDragging(active); setDeleting(trash); setTrashVisible(showTrash); },[]);
  const guideChange = useCallback((next:CenterGuides)=>setGuides(previous=>previous.x===next.x&&previous.y===next.y?previous:next),[]);
  const selectedObject=composition.layers.find((layer):layer is ObjectLayer=>layer.kind!=='stroke'&&layer.id===selected);
  const reportVideo = useCallback((value: VideoState) => setVideoState(value), []);
  return <View style={styles.root}>
    <StatusBar hidden />
    <View testID="story-editor-canvas" style={{ position: 'absolute', top: canvasTop, left: (width - canvasWidth) / 2, width: canvasWidth, height: canvasHeight, overflow: 'hidden', backgroundColor: '#121212', borderRadius: 14 }}>
      {background.kind === 'single' ? <TransformSurface asset={background.asset} width={canvasWidth} height={canvasHeight} value={background.transform} cell={false} selected={selected === 'media'} disabled={closing || toolOpen || mediaExport.busy || publication.busy} onSelect={() => setSelected('media')} onBusy={setGestureBusy} onCommit={transform => act({ type: 'transform', transform })} onTap={()=>{setSelected(null);if(!selected&&isVideo&&videoState.ready)video.current?.toggle();}}>
        {background.asset.kind === 'photo' ? <Image source={{ uri: background.asset.uri }} contentFit="fill" style={StyleSheet.absoluteFill} onError={() => setImageError(true)} /> : <EditorVideo uri={background.asset.uri} muted={background.muted} controlRef={video} onState={reportVideo} />}
      </TransformSurface> : background.cells.map(cell => <View key={cell.id} style={{ position: 'absolute', left: cell.frame.x * canvasWidth, top: cell.frame.y * canvasHeight }}>
        <TransformSurface asset={cell.photo} width={cell.frame.width * canvasWidth} height={cell.frame.height * canvasHeight} value={cell.transform} cell selected={selected === cell.id} disabled={closing || toolOpen || mediaExport.busy || publication.busy} onSelect={() => setSelected(cell.id)} onTap={()=>setSelected(null)} onBusy={setGestureBusy} onCommit={transform => act({ type: 'transform', cellId: cell.id, transform })}>
          <Image source={{ uri: cell.photo.uri }} contentFit="fill" style={StyleSheet.absoluteFill} onError={() => setImageError(true)} />
        </TransformSurface>
      </View>)}
      <DrawingPlane strokes={composition.layers.filter((layer): layer is Extract<Layer, { kind: 'stroke' }> => layer.kind === 'stroke')} width={canvasWidth} height={canvasHeight} active={drawing && !closing} tool={brush} color={ink} thickness={thickness} onBusy={setGestureBusy} onCommit={layer => act({ type: 'put-layer', layer })} />
      <View pointerEvents={toolOpen ? 'none' : 'box-none'} style={StyleSheet.absoluteFill}>
        {composition.layers.filter((layer): layer is ObjectLayer => layer.kind !== 'stroke' && layer.id !== textDraft?.id).map(layer => <SceneObject key={layer.id} layer={layer} width={canvasWidth} height={canvasHeight} canvasTop={canvasTop} canvasLeft={(width-canvasWidth)/2} onGuides={guideChange} disabled={closing || toolOpen || mediaExport.busy || publication.busy} selected={selected === layer.id} onSelect={() => setSelected(layer.id)} onEdit={() => editObject(layer)} onCommit={value => act({ type: 'put-layer', layer: value })} onDelete={() => { act({ type: 'delete-layer', id: layer.id }); setSelected(null); }} onDrag={drag} onError={() => setToolError('Sticker görüntülenemedi. Yeniden seçebilirsin.')} />)}
      </View>
      <LinearGradient pointerEvents="none" colors={['#0008', '#0000']} style={styles.topShade} />
      <LinearGradient pointerEvents="none" colors={['#0000', '#0006']} style={styles.bottomShade} />
      {dragging&&guides.x&&<View testID="story-align-x" pointerEvents="none" style={{position:'absolute',left:'50%',top:0,bottom:0,width:1,backgroundColor:'#80D8FF'}}/>}
      {dragging&&guides.y&&<View testID="story-align-y" pointerEvents="none" style={{position:'absolute',top:'50%',left:0,right:0,height:1,backgroundColor:'#80D8FF'}}/>}
    </View>
    <View pointerEvents={toolOpen || dragging ? 'none' : 'auto'} style={[styles.toolbar, { top: toolbarTop, opacity: toolOpen || dragging ? 0 : 1 }]}>
      <IconButton name="chevron-back" label="Editörden çık" disabled={busy} onPress={close} />
    </View>
    <View pointerEvents={toolOpen || dragging ? 'none' : 'auto'} style={[styles.tools,{top:toolbarTop+48,opacity:toolOpen||dragging?0:1}]}>
      {selectedObject ? <>
        <IconButton name="create-outline" label="Öğeyi düzenle" disabled={busy} onPress={()=>editObject(selectedObject)}/>
        <IconButton name="trash-outline" label="Seçili öğeyi sil" disabled={busy} onPress={()=>{act({type:'delete-layer',id:selectedObject.id});setSelected(null);}}/>
        <IconButton name="checkmark" label="Seçimi bırak" disabled={busy} onPress={()=>setSelected(null)}/>
      </> : <>
        <Pressable accessibilityRole="button" accessibilityLabel="Metin ekle" disabled={busy} onPress={() => { if (composition.layers.filter(layer => layer.kind !== 'stroke').length >= 20) { setToolError('Bir Story’ye en fazla 20 metin veya sticker ekleyebilirsin.'); return; } setToolError(''); setTextDraft(newText()); }} style={styles.icon}><Text style={styles.aa}>Aa</Text></Pressable>
        <IconButton name="happy-outline" label="Çıkartma ekle" disabled={busy} onPress={() => { if (composition.layers.filter(layer => layer.kind !== 'stroke').length >= 20) { setToolError('Bir Story’ye en fazla 20 metin veya sticker ekleyebilirsin.'); return; } setToolError(''); setStickerDraft('new'); }} />
        <IconButton name="brush-outline" label="Çizim yap" disabled={busy} onPress={() => { setSelected(null); setDrawing(true); }} />
        <IconButton name="download-outline" label="Galeriye kaydet" disabled={busy || imageError || videoState.error} onPress={() => { setSelected(null); video.current?.pause(); void mediaExport.start(current.current.present); }} />
        {isVideo && <>
          <IconButton name={videoState.playing ? 'pause' : 'play'} label={videoState.playing ? 'Videoyu duraklat' : 'Videoyu oynat'} disabled={!videoState.ready || busy} onPress={() => video.current?.toggle()} />
          <IconButton name={background.kind === 'single' && background.muted ? 'volume-mute' : 'volume-high'} label={background.kind === 'single' && background.muted ? 'Sesi aç' : 'Sesi kapat'} disabled={!videoState.ready || busy} onPress={() => act({ type: 'mute' })} />
        </>}
      </>}
    </View>
    {(saveState === 'saving' || closing) && <ActivityIndicator color="white" style={{position:'absolute',top:toolbarTop+8,left:60}}/>}
    {background.kind === 'collage' && !toolOpen && !dragging && <View style={[styles.templates, { top: canvasTop + canvasHeight - 66 }]}>
      {collageTemplates(background.cells.length).map(template => <Pressable key={template.id} accessibilityRole="button" accessibilityLabel={`${template.label} şablonu`} accessibilityState={{ selected: background.templateId === template.id, disabled: busy }} disabled={busy} onPress={() => act({ type: 'template', templateId: template.id })} style={[styles.template, background.templateId === template.id && styles.activeTemplate]}>
        <View style={{ width: 22, height: 38 }}>{template.frames.map((frame, index) => <View key={index} style={{ position: 'absolute', left: frame.x * 22, top: frame.y * 38, width: frame.width * 22, height: frame.height * 38, backgroundColor: '#eee', borderWidth: .7, borderColor: '#111' }} />)}</View>
      </Pressable>)}
    </View>}
    {(saveState === 'error' || videoState.error || imageError || toolError) && <View style={[styles.error, { top: canvasTop + canvasHeight - (background.kind === 'collage' ? 124 : 64) }]}>
      <Text style={styles.errorText}>{toolError || (saveState === 'error' ? 'Düzenlemeler kaydedilemedi.' : 'Medya görüntülenemedi. Kaynak dosyan korunuyor.')}</Text>
      {saveState === 'error' && <Pressable onPress={() => writer.current?.retry()}><Text style={styles.retry}>Yeniden dene</Text></Pressable>}
    </View>}
    {!toolOpen && !dragging && <View style={{ position: 'absolute', alignSelf: 'center', top: canvasTop + canvasHeight - 26 }}><StickerTrayHandle disabled={busy} onOpen={() => { setSelected(null); setStickerDraft('new'); }} /></View>}
    {!toolOpen && !dragging && <View style={{ position: 'absolute', left: 0, right: 0, top: canvasTop + canvasHeight + 8 }}><ShareControls publication={publication} composition={composition} disabled={busy || imageError || videoState.error || toolOpen || saveState === 'error'} onShare={audience => {
      setSelected(null); video.current?.pause();
      void publication.start(current.current.present, audience, { width: canvasWidth, height: canvasHeight }, async () => {
        if (!writer.current) throw new Error('Editör hazır değil.');
        writer.current.retry(); await writer.current.whenSaved();
      });
    }} /></View>}
    {dragging && trashVisible && <View testID="story-trash-target" pointerEvents="none" style={{ position: 'absolute', top: canvasTop + canvasHeight - 70, alignSelf: 'center', width: 58, height: 58, borderRadius: 29, backgroundColor: deleting ? STORY_BRAND_COLOR : '#000a', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="trash-outline" size={27} color="white" /></View>}
    {drawing && <>
      <View style={[styles.toolbar, { top: toolbarTop }]}><IconButton name={brush === 'brush' ? 'brush' : 'backspace-outline'} label={brush === 'brush' ? 'Silgiye geç' : 'Fırçaya geç'} disabled={busy} onPress={() => setBrush(value => value === 'brush' ? 'eraser' : 'brush')} /><View style={styles.actionGroup}><IconButton name="remove" label="Fırçayı incelt" disabled={busy} onPress={() => setThickness(value => Math.max(.003, value - .004))} /><View style={{ width: 30, alignItems: 'center' }}><View style={{ width: Math.max(3, thickness * canvasWidth), height: Math.max(3, thickness * canvasWidth), borderRadius: 20, backgroundColor: ink }} /></View><IconButton name="add" label="Fırçayı kalınlaştır" disabled={busy} onPress={() => setThickness(value => Math.min(.08, value + .004))} /></View><Pressable accessibilityLabel="Çizimi bitir" disabled={busy} onPress={() => setDrawing(false)}><Text style={styles.shareText}>Bitti</Text></Pressable></View>
      <View pointerEvents={busy ? 'none' : 'auto'} style={{ position: 'absolute', bottom: insets.bottom + 25, alignSelf: 'center' }}><Swatches color={ink} onColor={setInk} /></View>
    </>}
    {textDraft && <TextTool error={toolError} key={textDraft.id} initial={textDraft} width={canvasWidth} top={toolbarTop} onCancel={() => setTextDraft(null)} onDone={layer => { if (act({ type: 'put-layer', layer })) { setSelected(layer.id); setTextDraft(null); } }} />}
    {stickerDraft && <StickerTool initial={stickerDraft === 'new' ? undefined : stickerDraft.content} onCancel={() => setStickerDraft(null)} onDone={(content, aspect) => { const fresh = newSticker(content, aspect); const layer = stickerDraft === 'new' ? fresh : { ...fresh, ...stickerSize(content,stickerDraft.appearance || 'paper',aspect), id: stickerDraft.id, transform: stickerDraft.transform, appearance: stickerDraft.appearance }; if (act({ type: 'put-layer', layer })) { setSelected(layer.id); setStickerDraft(null); } }} />}

    <SnapshotRenderer ref={exportRenderer} width={canvasWidth} height={canvasHeight} top={canvasTop} left={(width - canvasWidth) / 2} />
    <ExportControl state={mediaExport.state} cancel={mediaExport.cancel} dismiss={mediaExport.dismiss} retry={() => void mediaExport.start(current.current.present)} />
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
  toolbar: { position: 'absolute', left: 10, right: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, tools: { position:'absolute', right:12, flexDirection:'column', gap:10 },
  icon: { width: 39, height: 39, borderRadius: 20, backgroundColor: '#0005', alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: .4 }, aa: { color: 'white', fontSize: 23, fontWeight: '600' },
  actions: { position: 'absolute', left: 12, flexDirection: 'row' }, actionGroup: { flexDirection: 'row', alignItems: 'center', gap: 5 }, smallLoader: { width: 28 },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 140 }, bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 90 },
  templates: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', gap: 10 }, template: { width: 43, height: 54, borderRadius: 10, borderWidth: 2, borderColor: '#ffffff55', backgroundColor: '#0007', alignItems: 'center', justifyContent: 'center' }, activeTemplate: { borderColor: STORY_BRAND_COLOR },
  shareArea: { paddingHorizontal: 14 }, comingSoon: { color: '#8b8b8b', fontSize: 10, textAlign: 'center', marginBottom: 8 }, shareRow: { flexDirection: 'row', gap: 9 }, shareButton: { flex: 1, height: 48, borderRadius: 28, backgroundColor: '#ffffff16', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, opacity: .6 }, shareAvatar: { width: 29, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, shareText: { color: 'white', fontSize: 12, fontWeight: '600', flexShrink: 1 },
  error: { position: 'absolute', alignSelf: 'center', maxWidth: '90%', backgroundColor: '#000b', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, errorText: { color: '#eee', fontSize: 12 }, retry: { color: '#efb19e', fontSize: 13, fontWeight: '600' },
});
