import PersonalStickers from '../stickers/PersonalStickers';
import type { PhotoAsset } from '../core/media';
import ColorBackdrop from '../create/ColorBackdrop';
import { CREATE_BACKGROUNDS, CREATE_TEMPLATES, createTemplateText } from '../create/presets';
import * as ImagePicker from 'expo-image-picker';
import VideoTool from './VideoTool';
import { persistCollagePhoto, persistEditedVideo } from '../storage/captures';
import { CREATIVE_TEMPLATES, creativePositions, isPhoto, photoLayer, type PhotoLayer } from '../collage/creative/model';
import PhotoTool from '../collage/creative/PhotoTool';
import FilterSwipe from '../filters/FilterSwipe';
import FilteredPhoto from '../filters/FilteredPhoto';
import FilterControls from '../filters/FilterControls';
import { filtersAvailable } from '../filters/NativePreview';
import { ORIGINAL, type FilterSettings } from '../filters/model';
import { useProfileQuery } from '../../../app/src/hooks/useAppQueries';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, AppState, BackHandler, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { collageTemplates } from '../collage/templates';
import { STORY_BRAND_COLOR } from '../config';
import { readCapture, removeCaptureDraft, saveCaptureComposition, type CaptureSession } from '../storage/captures';
import { createCompositionWriter, type SaveState } from '../storage/compositionWriter';
import { createEditorHistory, editHistory, type EditorAction } from './history';
import TransformSurface from './TransformSurface';
import SceneObject from './SceneObject';
import DrawingPlane from './DrawingPlane';
import TextTool, { Swatches } from './TextTool';
import StickerTool from './StickerTool';
import StickerTrayHandle from './StickerTrayHandle';
import { newLayerId, newText, newSticker, stickerSize, type ObjectLayer, type TextLayer } from './tools';
import { reviseComposition } from '../core/composition';
import type { Layer } from './model';
import { animationFrame, DEFAULT_ANIMATION, EFFECTS, type LayerAnimation } from './animation';
import { isWidget } from '../stickers/widgets';
import { NO_GUIDES, type CenterGuides } from './objectGesture';
import SnapshotRenderer, { type SnapshotControl } from '../export/SnapshotRenderer';
import ExportControl, { useStoryExport } from '../export/ExportControl';
import ShareControls, { useStoryPublication } from '../publish/ShareControls';
import { resumeCameraProcessing } from '../camera/processing';
import CaptionsTool from '../captions/CaptionsTool';
import {activeCaption,captionLayer} from '../captions/model';
import AudioTool from '../audio/AudioTool';
import AudioPreview from '../audio/AudioPreview';
import { storyDurationMs } from '../audio/model';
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
  const textOriginal = useRef<TextLayer | null>(null);
  const [stickerDraft, setStickerDraft] = useState<Extract<Layer, { kind: 'sticker' }> | 'new' | null>(null);
  const [videoToolOpen, setVideoToolOpen] = useState(false), [coverFrame, setCoverFrame] = useState(0);
  const [captionsOpen,setCaptionsOpen]=useState(false),[timelineMs,setTimelineMs]=useState(0);
  const [audioOpen, setAudioOpen] = useState(false), [audioPlaying, setAudioPlaying] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [brush, setBrush] = useState<'brush' | 'eraser'>('brush');
  const [ink, setInk] = useState('#FFFFFF'), [thickness, setThickness] = useState(.012);
  const [dragging, setDragging] = useState(false), [deleting, setDeleting] = useState(false);
  const [trashVisible,setTrashVisible]=useState(false);
  const [guides,setGuides]=useState<CenterGuides>(NO_GUIDES);
  const [toolError, setToolError] = useState('');
  const [photoDraft,setPhotoDraft]=useState<PhotoLayer|null>(null);
  const [photoPicking,setPhotoPicking]=useState(false), [creativeOpen,setCreativeOpen]=useState(false);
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
    const instance = createCompositionWriter(value => saveCaptureComposition(session.id, value, session.ownerId), setSaveState, 120);
    writer.current = instance;
    return () => { mounted.current = false; instance.dispose(); writer.current = null; };
  }, [session.id, session.ownerId]);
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
      const persistence = writer.current;
      if (!persistence) throw new Error('Editör hazır değil.');
      persistence.retry();
      await persistence.whenSaved();
      if (discard) await removeCaptureDraft(session.id, session.ownerId!);
      if (mounted.current) { if (router.canGoBack()) router.back(); else router.replace('/story'); }
    } catch (error) { if (mounted.current) setToolError(error instanceof Error ? error.message : 'Taslak kaydedilemedi. Depolama alanını kontrol et.'); }
    finally { exitPending.current = false; if (mounted.current) setClosing(false); }
  }, [session.id, session.ownerId]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') writer.current?.retry(); }); return () => sub.remove(); }, []);
  const cancelText = useCallback(() => { if (textDraft) { if (textOriginal.current) act({ type: 'put-layer', layer: textOriginal.current }); else act({ type: 'delete-layer', id: textDraft.id }); } setTextDraft(null); }, [textDraft, act]);
  const close = useCallback(() => {
    if (gestureBusy || mediaExport.busy || publication.busy || exitPending.current) return;
    if (createOpen) { setCreateOpen(false); return; }
    if (creativeOpen) { setCreativeOpen(false); return; }
    if (captionsOpen) {setCaptionsOpen(false);return;}
    if (audioOpen) { setAudioOpen(false); return; }
    if (textDraft) { cancelText(); return; }
    if (stickerDraft) { setStickerDraft(null); return; }
    if (drawing) { setDrawing(false); return; }
    Alert.alert('Taslak kaydedilsin mi?', 'Daha sonra kaldığın yerden devam edebilirsin.', [
      { text: 'İptal', style: 'cancel' },
      { text: 'Vazgeç', style: 'destructive', onPress: () => void leave(true) },
      { text: 'Kaydet', onPress: () => void leave(false) },
    ]);
  }, [gestureBusy, mediaExport.busy, publication.busy, leave, textDraft, stickerDraft, drawing, cancelText, audioOpen, captionsOpen, createOpen, creativeOpen]);
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; }); return () => sub.remove(); }, [close]);
  const busy = photoPicking || closing || gestureBusy || mediaExport.busy || publication.busy;
  const [filterDraft,setFilterDraft]=useState<FilterSettings|null>(null);
  const filterChanged=useRef(false);
  const selectedObject=composition.layers.find((layer):layer is ObjectLayer=>layer.kind!=='stroke'&&layer.id===selected);
  const canAnimate = selectedObject && (selectedObject.kind === 'text'
    ? !selectedObject.mentions?.length
    : !['mention', 'link', 'location', 'chain'].includes(selectedObject.content.kind) && !isWidget(selectedObject.content));
  const timing = selectedObject?.animation ?? DEFAULT_ANIMATION;
  const setTiming = (animation?: LayerAnimation) => {
    if (!selectedObject) return;
    act({ type: 'put-layer', layer: { ...selectedObject, animation } });
  };
  const chooseEffect = () => {
    const choose = (key: 'enter' | 'exit') => Alert.alert(key === 'enter' ? 'Giriş efekti' : 'Çıkış efekti', undefined,
      EFFECTS.map((effect, index) => ({ text: ['Yok', 'Solma', 'Kayma'][index], onPress: () => setTiming({ ...timing, [key]: effect }) })));
    Alert.alert('Katman animasyonu', undefined, [
      { text: 'Giriş', onPress: () => choose('enter') },
      { text: 'Çıkış', onPress: () => choose('exit') },
      { text: 'Animasyonu kaldır', onPress: () => setTiming() },
    ]);
  };
  const shownFilter=filterDraft;
  const toolOpen = createOpen || videoToolOpen || captionsOpen || photoPicking || !!photoDraft || creativeOpen || !!filterDraft || audioOpen || !!textDraft || !!stickerDraft || drawing;
  async function usePersonalSticker(asset: PhotoAsset) {
    const id = newLayerId();
    const saved = await persistCollagePhoto(session.id, { ...asset, id }, session.ownerId, true);
    const base = photoLayer(saved, id);
    const ratio = saved.width / saved.height;
    const width = Math.min(0.52, 0.72 * ratio);
    const layer: PhotoLayer = { ...base, width, height: width * 9 / (16 * ratio), content: { ...base.content, frame: 'plain', cutout: true } };
    if (!act({ type: 'put-layer', layer })) throw new Error('Çıkartma sahneye eklenemedi.');
    setSelected(id);
    setStickerDraft(null);
  }
  const editObject = (layer: ObjectLayer) => { if (isPhoto(layer)) { if (!layer.content.cutout) setPhotoDraft(layer); } else if (layer.kind === 'text') { textOriginal.current = layer; setTextDraft(layer); } else if (layer.content.kind === 'music') { video.current?.pause(); setAudioOpen(true); } else setStickerDraft(layer); };
  async function pickPhotos(camera: boolean, replace?: PhotoLayer) {
    if (photoPicking) return;
    const count = current.current.present.layers.filter(isPhoto).length;
    const remaining = Math.min(8-count,20-current.current.present.layers.filter(l=>l.kind!=='stroke').length);
    if (!replace && remaining <= 0) { setToolError('Fotoğraf veya öğe sınırına ulaştın.'); return; }
    setPhotoPicking(true); video.current?.pause();
    try {
      if (camera) { const permission = await ImagePicker.requestCameraPermissionsAsync(); if (!permission.granted) throw new Error('Fotoğraf eklemek için kamera izni gerekiyor.'); }
      const result = camera ? await ImagePicker.launchCameraAsync({mediaTypes:['images'],quality:1}) : await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsMultipleSelection:!replace,selectionLimit:replace?1:remaining,orderedSelection:true,quality:1});
      if (result.canceled || !mounted.current) return;
      const added: PhotoLayer[] = [];
      for (const picked of result.assets.slice(0,replace?1:remaining)) {
        const asset=await persistCollagePhoto(session.id,{id:newLayerId(),kind:'photo',uri:picked.uri,width:picked.width,height:picked.height},session.ownerId);
        const fresh=photoLayer(asset,newLayerId());
        added.push(replace ? {...replace,content:{...replace.content,asset,crop:fresh.content.crop}} : {...fresh,transform:{...fresh.transform,x:.45+added.length*.04,y:.45+added.length*.04}});
      }
      if (mounted.current && added.length) { if (replace) act({type:'put-layer',layer:added[0]}); else act({type:'add-layers',layers:added}); setSelected(added[added.length-1].id); }
    } catch(error) { if(mounted.current)setToolError(error instanceof Error?error.message:'Fotoğraf eklenemedi.'); }
    finally { if(mounted.current)setPhotoPicking(false); }
  }
  const photoSource = (replace?: PhotoLayer) => Alert.alert(replace?'Fotoğrafı değiştir':'Serbest kolaja fotoğraf ekle',undefined,[{text:'Galeri',onPress:()=>void pickPhotos(false,replace)},{text:'Kamera',onPress:()=>void pickPhotos(true,replace)},{text:'İptal',style:'cancel'}]);
  const drag = useCallback((active: boolean, trash: boolean, showTrash: boolean) => { setGestureBusy(active); setDragging(active); setDeleting(trash); setTrashVisible(showTrash); },[]);
  const guideChange = useCallback((next:CenterGuides)=>setGuides(previous=>previous.x===next.x&&previous.y===next.y?previous:next),[]);
  const duration = storyDurationMs(composition);
  const hasAnimation = composition.layers.some(layer => layer.kind !== 'stroke' && layer.animation);
  useEffect(() => {
    if (!isVideo && !hasAnimation) return;
    const started = Date.now();
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      const clock = video.current?.clock();
      if (isVideo ? clock?.playing : !selected) setTimelineMs(isVideo && clock ? clock.time * 1000 : (Date.now() - started) % duration);
    }, 40);
    return () => clearInterval(timer);
  }, [isVideo, hasAnimation, duration, selected]);
  const reportAudioError = useCallback((message: string) => { setToolError(message); setAudioPlaying(false); }, []);
  const videoClock = useCallback(() => video.current?.clock() ?? null, []);
  const reportVideo = useCallback((value: VideoState) => setVideoState(previous => previous.ready === value.ready && previous.playing === value.playing && previous.error === value.error ? previous : value), []);
  return <View style={styles.root}>
    <StatusBar hidden />
    <View testID="story-editor-canvas" style={{ position: 'absolute', top: canvasTop, left: (width - canvasWidth) / 2, width: canvasWidth, height: canvasHeight, overflow: 'hidden', backgroundColor: '#121212', borderRadius: 14 }}>
      {background.kind === 'color' ? <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelected(null)}><ColorBackdrop {...background} /></Pressable> : background.kind === 'single' ? <TransformSurface asset={background.asset} width={canvasWidth} height={canvasHeight} value={background.transform} cell={false} selected={selected === 'media'} disabled={closing || toolOpen || mediaExport.busy || publication.busy} onSelect={() => setSelected('media')} onBusy={setGestureBusy} onCommit={transform => act({ type: 'transform', transform })} onTap={()=>{setSelected(null);if(!selected&&isVideo&&videoState.ready)video.current?.toggle();}}>
        {background.asset.kind === 'photo' ? <FilteredPhoto uri={background.asset.uri} filter={shownFilter||background.asset.filter} contentFit="fill" style={StyleSheet.absoluteFill} onError={() => setImageError(true)} /> : <EditorVideo key={background.asset.uri} filter={shownFilter||background.asset.filter} uri={background.asset.uri} muted={background.muted} volume={composition.originalVolume ?? 1} controlRef={video} onState={reportVideo} />}
      </TransformSurface> : background.cells.map(cell => <View key={cell.id} style={{ position: 'absolute', left: cell.frame.x * canvasWidth, top: cell.frame.y * canvasHeight }}>
        <TransformSurface asset={cell.photo} width={cell.frame.width * canvasWidth} height={cell.frame.height * canvasHeight} value={cell.transform} cell selected={selected === cell.id} disabled={closing || toolOpen || mediaExport.busy || publication.busy} onSelect={() => setSelected(cell.id)} onTap={()=>setSelected(null)} onBusy={setGestureBusy} onCommit={transform => act({ type: 'transform', cellId: cell.id, transform })}>
          <FilteredPhoto uri={cell.photo.uri} filter={shownFilter||cell.photo.filter} contentFit="fill" style={StyleSheet.absoluteFill} onError={() => setImageError(true)} />
        </TransformSurface>
      </View>)}
      <DrawingPlane strokes={composition.layers.filter((layer): layer is Extract<Layer, { kind: 'stroke' }> => layer.kind === 'stroke')} width={canvasWidth} height={canvasHeight} active={drawing && !closing} tool={brush} color={ink} thickness={thickness} onBusy={setGestureBusy} onCommit={layer => act({ type: 'put-layer', layer })} />
      <View pointerEvents={toolOpen ? 'none' : 'box-none'} style={StyleSheet.absoluteFill}>
        {composition.layers.filter((layer): layer is ObjectLayer => layer.kind !== 'stroke' && layer.id !== textDraft?.id).map(layer => <SceneObject key={layer.id} layer={layer} animationFrame={layer.animation && animationFrame(layer.animation, timelineMs, duration)} width={canvasWidth} height={canvasHeight} canvasTop={canvasTop} canvasLeft={(width-canvasWidth)/2} onGuides={guideChange} disabled={closing || toolOpen || mediaExport.busy || publication.busy} selected={selected === layer.id} onSelect={() => setSelected(layer.id)} onEdit={() => editObject(layer)} onCommit={value => act({ type: 'put-layer', layer: value })} onDelete={() => { act({ type: 'delete-layer', id: layer.id }); setSelected(null); }} onDrag={drag} onError={() => setToolError('Sticker görüntülenemedi. Yeniden seçebilirsin.')} />)}
      </View>
      {composition.captions && activeCaption(composition.captions,timelineMs) && <SceneObject layer={captionLayer(composition.captions,activeCaption(composition.captions,timelineMs)!)} width={canvasWidth} height={canvasHeight} canvasTop={canvasTop} disabled={busy||toolOpen} selected={selected==='captions'} onSelect={()=>setSelected('captions')} onEdit={()=>{video.current?.pause();setCaptionsOpen(true);}} onCommit={layer=>{if(composition.captions)act({type:'captions',captions:{...composition.captions,x:Math.max(.15,Math.min(.85,layer.transform.x)),y:Math.max(.15,Math.min(.8,layer.transform.y)),scale:Math.max(.5,Math.min(1.5,layer.transform.scale)),rotation:layer.transform.rotation}});}} onDelete={()=>act({type:'captions',captions:null})} onDrag={drag} onError={()=>setToolError('Altyazı görüntülenemedi.')}/>}
      {background.kind !== 'color' && <LinearGradient pointerEvents="none" colors={['#0008', '#0000']} style={styles.topShade} />}
      {background.kind !== 'color' && <LinearGradient pointerEvents="none" colors={['#0000', '#0006']} style={styles.bottomShade} />}
      {dragging && <View testID="story-safe-area" pointerEvents="none" style={{ position: 'absolute', top: '12%', bottom: '16%', left: '6%', right: '6%', borderWidth: 1, borderStyle: 'dashed', borderColor: '#ffffff88' }} />}
      {dragging&&guides.x&&<View testID="story-align-x" pointerEvents="none" style={{position:'absolute',left:'50%',top:0,bottom:0,width:1,backgroundColor:'#80D8FF'}}/>}
      {dragging&&guides.y&&<View testID="story-align-y" pointerEvents="none" style={{position:'absolute',top:'50%',left:0,right:0,height:1,backgroundColor:'#80D8FF'}}/>}
    </View>
    <View pointerEvents={toolOpen || dragging ? 'none' : 'auto'} style={[styles.toolbar, { top: toolbarTop, opacity: toolOpen || dragging ? 0 : 1 }]}>
      <IconButton name="chevron-back" label="Editörden çık" disabled={busy} onPress={close} />
    </View>
    <View pointerEvents={toolOpen || dragging ? 'none' : 'auto'} style={[styles.tools,{top:toolbarTop+48,opacity:toolOpen||dragging?0:1}]}>
      {selectedObject ? <>
        {isPhoto(selectedObject) && !selectedObject.content.cutout && <>
          <IconButton name="images-outline" label="Fotoğrafı değiştir" disabled={busy} onPress={()=>photoSource(selectedObject)}/>
          <IconButton name="copy-outline" label="Fotoğrafı çoğalt" disabled={busy} onPress={()=>act({type:'put-layer',layer:{...selectedObject,id:newLayerId(),transform:{...selectedObject.transform,x:Math.min(.9,selectedObject.transform.x+.04),y:Math.min(.9,selectedObject.transform.y+.04)}}})}/>
        </>}
        <IconButton name="arrow-up" label="Katmanı öne getir" disabled={busy} onPress={()=>act({type:'reorder-layer',id:selectedObject.id,direction:'front'})}/>
        <IconButton name="arrow-down" label="Katmanı arkaya gönder" disabled={busy} onPress={()=>act({type:'reorder-layer',id:selectedObject.id,direction:'back'})}/>
        {canAnimate && <IconButton name="sparkles-outline" label="Katman animasyonu" disabled={busy} onPress={chooseEffect} />}
        <IconButton name="create-outline" label="Öğeyi düzenle" disabled={busy} onPress={()=>editObject(selectedObject)}/>
        <IconButton name="trash-outline" label="Seçili öğeyi sil" disabled={busy} onPress={()=>{act({type:'delete-layer',id:selectedObject.id});setSelected(null);}}/>
        <IconButton name="checkmark" label="Seçimi bırak" disabled={busy} onPress={()=>setSelected(null)}/>
      </> : <>
        {background.kind === 'color' && <IconButton name="color-palette-outline" label="Arka plan ve yazı şablonları" disabled={busy} onPress={() => setCreateOpen(true)} />}
        <Pressable accessibilityRole="button" accessibilityLabel="Metin ekle" disabled={busy} onPress={() => { if (composition.layers.filter(layer => layer.kind !== 'stroke').length >= 20) { setToolError('Bir Story’ye en fazla 20 metin veya sticker ekleyebilirsin.'); return; } setToolError(''); textOriginal.current = null; setTextDraft(newText()); }} style={styles.icon}><Text style={styles.aa}>Aa</Text></Pressable>
        <IconButton name="images-outline" label="Serbest kolaj fotoğrafı ekle" disabled={busy} onPress={()=>photoSource()}/>
        {composition.layers.some(isPhoto) && <IconButton name="albums-outline" label="Yaratıcı kolaj şablonları" disabled={busy} onPress={()=>setCreativeOpen(true)}/>}
        <IconButton name="happy-outline" label="Çıkartma ekle" disabled={busy} onPress={() => { if (composition.layers.filter(layer => layer.kind !== 'stroke').length >= 20) { setToolError('Bir Story’ye en fazla 20 metin veya sticker ekleyebilirsin.'); return; } setToolError(''); setStickerDraft('new'); }} />
        {isVideo && <IconButton name="cut-outline" label="Videoyu düzenle" disabled={busy} onPress={() => {
          setCoverFrame((video.current?.clock()?.time ?? 0) * 1000); video.current?.pause(); setVideoToolOpen(true);
        }} />}
        {isVideo&&<IconButton name="text-outline" label="Altyazılar" disabled={busy} onPress={()=>{video.current?.pause();setCaptionsOpen(true);}}/>}
        <IconButton name="musical-notes-outline" label="Müzik ve ses ekle veya düzenle" disabled={busy} onPress={() => { setSelected(null); video.current?.pause(); setAudioOpen(true); }} />
        {!isVideo && composition.music && <IconButton name={audioPlaying ? 'pause' : 'play'} label={audioPlaying ? 'Müziği duraklat' : 'Müziği dinle'} disabled={busy} onPress={() => setAudioPlaying(value => !value)} />}
        {background.kind !== 'color' && filtersAvailable() && <IconButton name="color-filter-outline" label="Filtreler" disabled={busy} onPress={()=>{filterChanged.current=false;setSelected(null);setFilterDraft(background.kind==='single'?background.asset.filter||{...ORIGINAL}:background.cells[0].photo.filter||{...ORIGINAL});}}/>}
        <IconButton name="brush-outline" label="Çizim yap" disabled={busy} onPress={() => { setSelected(null); setDrawing(true); }} />
        <IconButton name="download-outline" label="Galeriye kaydet" disabled={busy || imageError || videoState.error} onPress={() => { setSelected(null); video.current?.pause(); void mediaExport.start(current.current.present); }} />
        {isVideo && <>
          <IconButton name={videoState.playing ? 'pause' : 'play'} label={videoState.playing ? 'Videoyu duraklat' : 'Videoyu oynat'} disabled={!videoState.ready || busy} onPress={() => video.current?.toggle()} />
          <IconButton name={background.kind === 'single' && background.muted ? 'volume-mute' : 'volume-high'} label={background.kind === 'single' && background.muted ? 'Video sesini aç' : 'Video sesini kapat'} disabled={!videoState.ready || busy} onPress={() => act({ type: 'mute' })} />
        </>}
      </>}
    </View>
    {(saveState === 'saving' || closing) && <ActivityIndicator color="white" style={{position:'absolute',top:toolbarTop+8,left:60}}/>}
    {isVideo && !toolOpen && !dragging && !busy && videoState.ready && (
      <View style={{ position: 'absolute', left: 12, right: 12, top: canvasTop + canvasHeight - 63, padding: 8, backgroundColor: '#000c', borderRadius: 12 }}>
        <Pressable accessibilityRole="adjustable" accessibilityLabel="Video zaman çizelgesi"
          accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(Math.min(timelineMs, duration)) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={event => {
            const next = Math.max(0, Math.min(duration - 1, timelineMs + (event.nativeEvent.actionName === 'increment' ? 500 : -500)));
            video.current?.seek(next / 1000); setTimelineMs(next);
          }}
          onPress={event => {
            const next = Math.max(0, Math.min(duration - 1, event.nativeEvent.locationX / Math.max(1, width - 40) * duration));
            video.current?.seek(next / 1000); setTimelineMs(next);
          }}
          style={{ height: 24, justifyContent: 'center' }}>
          <View pointerEvents="none" style={{ height: 4, backgroundColor: '#666' }}>
            {canAnimate && <View style={{ position: 'absolute', left: `${Math.min(1, timing.startMs / duration) * 100}%`, width: `${Math.max(0, Math.min(duration, timing.endMs ?? duration) - timing.startMs) / duration * 100}%`, height: 4, backgroundColor: '#d78b74' }} />}
            <View style={{ position: 'absolute', left: `${Math.min(1, timelineMs / duration) * 100}%`, top: -4, width: 3, height: 12, backgroundColor: 'white' }} />
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Pressable onPress={() => { setSelected(null); video.current?.toggle(); }}><Text style={styles.shareText}>{videoState.playing ? 'Duraklat' : 'Oynat'} · {(timelineMs / 1000).toFixed(1)} sn</Text></Pressable>
          {canAnimate && <>
            <Pressable onPress={() => { const startMs = Math.round(timelineMs); if (startMs < Math.min(duration, timing.endMs ?? duration)) setTiming({ ...timing, startMs }); }}><Text style={styles.shareText}>Başlangıcı ayarla</Text></Pressable>
            <Pressable onPress={() => { const endMs = Math.round(timelineMs); if (endMs > timing.startMs) setTiming({ ...timing, endMs }); }}><Text style={styles.shareText}>Bitişi ayarla</Text></Pressable>
          </>}
        </View>
      </View>
    )}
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
    {photoDraft && <PhotoTool key={photoDraft.id} initial={photoDraft} onCancel={()=>setPhotoDraft(null)} onDone={layer=>{if(act({type:'put-layer',layer}))setPhotoDraft(null);}}/>}
    {creativeOpen && <View style={[styles.createTray, { bottom: insets.bottom + 12 }]}>
      <View style={styles.createHandle} />
      <View style={styles.createHeader}>
        <View><Text style={styles.createTitle}>Kolaj düzeni</Text><Text style={styles.createSubtitle}>Fotoğraflarını yerleştirecek bir düzen seç.</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Kolaj seçimlerini kapat" onPress={() => setCreativeOpen(false)} style={styles.createClose}><Ionicons name="close" size={20} color="white" /></Pressable>
      </View>
      <View style={styles.createChoices}>{CREATIVE_TEMPLATES.map(template => (
        <Pressable key={template.id} accessibilityRole="button" accessibilityLabel={template.label} style={({ pressed }) => [styles.collageChoice, pressed && styles.collageChoicePressed]}
          onPress={() => {
            if (act({ type: 'creative-template', templateId: template.id })) setCreativeOpen(false);
          }}>
          <View pointerEvents="none" style={styles.collagePreview}>
            {creativePositions(template, composition.layers.filter(isPhoto).length).map(([x, y, w, h, rotation], index) =>
              <View key={index} style={{ position: 'absolute', left: (x - w / 2) * 34, top: (y - h / 2) * 60, width: w * 34, height: h * 60, backgroundColor: '#E5C6BD', borderWidth: 1, borderColor: '#FFFFFF', transform: [{ rotate: `${rotation}rad` }] }} />)}
          </View>
          <Text style={styles.collageLabel}>{template.label}</Text>
        </Pressable>
      ))}</View>
    </View>}
    {textDraft && <TextTool error={toolError} key={textDraft.id} initial={textDraft} onDraftChange={layer => { if (layer.text.trim()) act({ type: 'put-layer', layer: layer.mentions?.length ? { ...layer, animation: undefined } : layer }); else act({ type: 'delete-layer', id: layer.id }); }} width={canvasWidth} top={toolbarTop} onCancel={cancelText} onDone={layer => { if (act({ type: 'put-layer', layer: layer.mentions?.length ? { ...layer, animation: undefined } : layer })) { setSelected(layer.id); setTextDraft(null); } }} />}
    {stickerDraft && <StickerTool personalStickers={stickerDraft === 'new' && session.ownerId ? <PersonalStickers ownerId={session.ownerId} onUse={usePersonalSticker} /> : undefined} initial={stickerDraft === 'new' ? undefined : stickerDraft.content} onCancel={() => setStickerDraft(null)} onDone={(content, aspect) => { const fresh = newSticker(content, aspect); const layer = stickerDraft === 'new' ? fresh : { ...fresh, ...stickerSize(content,stickerDraft.appearance || 'paper',aspect), id: stickerDraft.id, transform: stickerDraft.transform, appearance: stickerDraft.appearance, animation: ['mention', 'link', 'location'].includes(content.kind) || isWidget(content) ? undefined : stickerDraft.animation }; if (act({ type: 'put-layer', layer })) { setSelected(layer.id); setStickerDraft(null); } }} />}

    {composition.music && <AudioPreview music={composition.music} enabled={audioPlaying && !busy && !audioOpen} durationMs={storyDurationMs(composition)} clock={isVideo ? videoClock : undefined} onError={reportAudioError} />}
    {videoToolOpen && background.kind === 'single' && background.asset.kind === 'video' &&
      <VideoTool asset={background.asset} frameMs={coverFrame} hasCaptions={!!composition.captions?.cues.length} onClose={() => setVideoToolOpen(false)} onApply={async (asset, changed) => {
        const saved = changed ? await persistEditedVideo(session.id, asset, session.ownerId) : asset;
        if (mounted.current && act({ type: 'video', asset: saved })) { setVideoToolOpen(false); setTimelineMs(0); }
      }} />}
    {captionsOpen&&background.kind==='single'&&background.asset.kind==='video'&&<CaptionsTool uri={background.asset.uri} durationMs={background.asset.durationMs} initial={composition.captions} onCancel={()=>setCaptionsOpen(false)} onDone={captions=>{if(act({type:'captions',captions})){setCaptionsOpen(false);video.current?.restart();}}}/>}
    {audioOpen && <AudioTool sessionId={session.id} ownerId={session.ownerId} initial={composition.music} originalVolume={background.kind === 'single' && background.muted ? 0 : composition.originalVolume ?? 1} videoDurationMs={background.kind === 'single' && background.asset.kind === 'video' ? background.asset.durationMs : undefined} appearance={composition.layers.find((layer): layer is Extract<Layer, { kind: 'sticker' }> => layer.kind === 'sticker' && layer.content.kind === 'music')?.appearance} onCancel={() => setAudioOpen(false)} onDone={(music, originalVolume, appearance) => {
      const old = current.current.present.layers.find((layer): layer is Extract<Layer, { kind: 'sticker' }> => layer.kind === 'sticker' && layer.content.kind === 'music');
      const fresh = music ? newSticker({ kind: 'music', trackId: music.track.id, label: music.track.title, artist: music.track.artist }) : undefined;
      const sticker = fresh ? { ...fresh, id: old?.id ?? fresh.id, transform: old?.transform ?? { ...fresh.transform, y: .72 }, appearance } : undefined;
      if (act({ type: 'audio', music, originalVolume, sticker })) { setAudioOpen(false); setAudioPlaying(true); video.current?.restart(); }
    }} />}
    {createOpen && background.kind === 'color' && <View style={[styles.createTray, { bottom: insets.bottom + 12 }]}>
      <Text style={styles.createHeading}>Arka plan</Text>
      <View style={styles.createChoices}>{CREATE_BACKGROUNDS.map(({ label, value }) =>
        <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
          accessibilityState={{ selected: background.colors.join() === value.colors.join() }}
          onPress={() => act({ type: 'color-background', background: value })} style={styles.colorChoice}>
          <ColorBackdrop {...value} />
        </Pressable>)}</View>
      <Text style={styles.createHeading}>Yazı şablonları</Text>
      <View style={styles.createChoices}>{CREATE_TEMPLATES.map(template =>
        <Pressable key={template.label} accessibilityRole="button" style={styles.createChoice}
          onPress={() => {
            const layer = createTemplateText(template);
            if (act({ type: 'put-layer', layer })) {
              textOriginal.current = layer;
              setTextDraft(layer);
              setCreateOpen(false);
            }
          }}><Text style={styles.createHeading}>{template.label}</Text></Pressable>)}</View>
      <Pressable accessibilityRole="button" onPress={() => setCreateOpen(false)} style={styles.createChoice}><Text style={styles.createHeading}>Bitti</Text></Pressable>
    </View>}
    {filterDraft && <FilterSwipe value={filterDraft} onChange={value=>{filterChanged.current=true;setFilterDraft(value);}} style={{position:'absolute',top:canvasTop+60,left:(width-canvasWidth)/2,width:canvasWidth,height:Math.max(0,canvasHeight-360)}}/>}
    {filterDraft && <View style={{position:'absolute',left:8,right:8,bottom:insets.bottom+4}}><FilterControls videoUri={background.kind==='single'&&background.asset.kind==='video'?background.asset.uri:undefined} value={filterDraft} onChange={value=>{filterChanged.current=true;setFilterDraft(value);}} onClose={()=>{if(filterChanged.current)act({type:'filter',filter:filterDraft});setFilterDraft(null);}} uri={background.kind==='single'&&background.asset.kind==='photo'?background.asset.uri:background.kind==='collage'?background.cells[0].photo.uri:undefined}/></View>}
    <SnapshotRenderer ref={exportRenderer} width={canvasWidth} height={canvasHeight} top={canvasTop} left={(width - canvasWidth) / 2} />
    <ExportControl state={mediaExport.state} cancel={mediaExport.cancel} dismiss={mediaExport.dismiss} retry={() => void mediaExport.start(current.current.present)} />
  </View>;
}
export default function EditorScreen() {
  const draftProfile = useProfileQuery({ placeholderData: undefined }), draftOwner = Number((draftProfile.data as any)?.id);
  const { sessionId, chainStoryId } = useLocalSearchParams<{ sessionId: string; chainStoryId?: string }>();
  const [loaded, setLoaded] = useState<{ id: string; session: CaptureSession | null; error: boolean; message?: string } | null>(null);
  useEffect(() => {
    let alive = true;
    if (!Number.isSafeInteger(draftOwner) || draftOwner <= 0) return;
    readCapture(sessionId || '', draftOwner).then(session => resumeCameraProcessing(session, draftOwner)).then(async session => {
      const sourceStoryId = Number(chainStoryId);
      if (Number.isSafeInteger(sourceStoryId) && sourceStoryId > 0 && session.composition.revision === 0) {
        const sticker = newSticker({ kind: 'chain', label: 'Sen de Ekle', sourceStoryId });
        const composition = reviseComposition(session.composition, { background: session.composition.background, layers: [...session.composition.layers, sticker] });
        try { await saveCaptureComposition(session.id, composition, draftOwner); }
        catch (error) {
          const latest = await readCapture(session.id, draftOwner);
          if (latest.composition.revision < composition.revision) throw error;
          return latest;
        }
        return { ...session, composition };
      }
      return session;
    }).then(session => { if (alive) setLoaded({ id: sessionId, session, error: false }); })
      .catch(error => { if (alive) setLoaded({ id: sessionId, session: null, error: true, message: error instanceof Error ? error.message : 'Medya açılamadı.' }); });
    return () => { alive = false; };
  }, [sessionId, draftOwner, chainStoryId]);
  if (loaded?.id === sessionId && loaded.session && loaded.session.ownerId === draftOwner) return <EditorWorkspace key={sessionId} session={loaded.session} />;
  return <View style={[styles.root, styles.loading]}><StatusBar hidden />{draftProfile.isError ? <><Text style={styles.errorText}>Hesap yüklenemedi.</Text><Pressable onPress={() => void draftProfile.refetch()}><Text style={styles.retry}>Yeniden dene</Text></Pressable></> : loaded?.id === sessionId && loaded.error ? <>
    <Text style={styles.errorText}>{loaded.message || 'Medya açılamadı.'}</Text><Pressable onPress={() => router.replace('/story')}><Text style={styles.retry}>Kameraya dön</Text></Pressable>
  </> : <ActivityIndicator color="white" />}</View>;
}
const styles = StyleSheet.create({
  collageChoice: { width: '31%', alignItems: 'center', paddingVertical: 10, gap: 8, backgroundColor: '#2b2b2b', borderRadius: 14, borderWidth: 1, borderColor: '#ffffff12' },
  collageChoicePressed: { backgroundColor: '#432c26', borderColor: STORY_BRAND_COLOR },
  collagePreview: { width: 38, height: 66, borderRadius: 6, backgroundColor: '#151515', overflow: 'hidden' },
  collageLabel: { color: 'white', fontSize: 11, fontWeight: '600', textAlign: 'center' },
  createTray: { position: 'absolute', left: 12, right: 12, gap: 14, backgroundColor: '#202020', paddingHorizontal: 16, paddingBottom: 16, borderRadius: 22, borderWidth: 1, borderColor: '#ffffff12' },
  createHandle: { alignSelf: 'center', width: 34, height: 4, borderRadius: 3, marginTop: 9, backgroundColor: '#777' },
  createHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  createTitle: { color: 'white', fontSize: 17, fontWeight: '700' },
  createSubtitle: { color: '#b5b5b5', fontSize: 12, marginTop: 3 },
  createClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#ffffff14', alignItems: 'center', justifyContent: 'center' },
  createChoices: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 9 },
  createHeading: { color: 'white', fontWeight: '600' },
  createChoice: { padding: 12, backgroundColor: '#3A3A3A', borderRadius: 10 },
  colorChoice: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#FFFFFF80', overflow: 'hidden' },
  root: { flex: 1, backgroundColor: '#000' }, loading: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  toolbar: { position: 'absolute', left: 10, right: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, tools: { position:'absolute', right:12, flexDirection:'column', gap:10 },
  icon: { width: 39, height: 39, borderRadius: 20, backgroundColor: '#0005', alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: .4 }, aa: { color: 'white', fontSize: 23, fontWeight: '600' },
  actions: { position: 'absolute', left: 12, flexDirection: 'row' }, actionGroup: { flexDirection: 'row', alignItems: 'center', gap: 5 }, smallLoader: { width: 28 },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 140 }, bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 90 },
  templates: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', gap: 10 }, template: { width: 43, height: 54, borderRadius: 10, borderWidth: 2, borderColor: '#ffffff55', backgroundColor: '#0007', alignItems: 'center', justifyContent: 'center' }, activeTemplate: { borderColor: STORY_BRAND_COLOR },
  shareArea: { paddingHorizontal: 14 }, comingSoon: { color: '#8b8b8b', fontSize: 10, textAlign: 'center', marginBottom: 8 }, shareRow: { flexDirection: 'row', gap: 9 }, shareButton: { flex: 1, height: 48, borderRadius: 28, backgroundColor: '#ffffff16', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, opacity: .6 }, shareAvatar: { width: 29, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, shareText: { color: 'white', fontSize: 12, fontWeight: '600', flexShrink: 1 },
  error: { position: 'absolute', alignSelf: 'center', maxWidth: '90%', backgroundColor: '#000b', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, errorText: { color: '#eee', fontSize: 12 }, retry: { color: '#efb19e', fontSize: 13, fontWeight: '600' },
});
