import StoryProgress from '../ui/StoryProgress';
import GridIcon from '../ui/GridIcon';
import StoryActionSheet, { type StoryActionMenu } from '../ui/StoryActionSheet';
import * as FileSystem from 'expo-file-system/legacy';
import { storyHaptic } from '../feedback/haptics';
import FilterSwipe from '../filters/FilterSwipe';
import NativePreview, { filtersAvailable } from '../filters/NativePreview';
import FilterControls from '../filters/FilterControls';
import { ORIGINAL, filterParameters, originalFilter, type FilterSettings } from '../filters/model';
import { useProfileQuery } from '../../../app/src/hooks/useAppQueries';
import { DraftsLink } from '../drafts/DraftsScreen';
import Ionicons from '../ui/StoryIcon';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, BackHandler, findNodeHandle, Linking, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { exportNative, type CameraPhotoEffect, type PhotoCameraCapabilities } from '../export/native';
import { processCameraCapture } from './processing';
import { cameraModes, captureLimit, createCameraCountdown, MODE_LABELS, parseCameraCapabilities, swipeMode, type CaptureMode, type CaptureSpeed, type CameraRecipe, type CameraCapabilities } from './modes';
import { STORY_BRAND_COLOR, STORY_UI, storyFrame } from '../config';
import { inspectVideo, persistCapture, persistCollage, persistCreateDraft } from '../storage/captures';
import { createCaptureController, type CaptureSnapshot } from './captureController';
import { pinchZoom } from './zoom';
import type { CameraSettings } from './contracts';
import { chooseLayout, finishLayout, layoutTemplate, type LayoutDraft } from '../collage/draft';
import { addLayoutPhoto, readLayoutDraft, updateLayoutDraft } from '../storage/layoutDraft';
import LayoutOverlay, { LayoutChoices } from './LayoutOverlay';
import type { Transform } from '../editor/model';

const PHOTO_EFFECTS: { value: CameraPhotoEffect; label: string }[] = [
  { value: 'enhance', label: 'Otomatik iyileştir' },
  { value: 'low-light', label: 'Düşük ışığı düzelt' },
  { value: 'portrait', label: 'Portre bulanıklığı' },
];

export default function StoryCameraScreen() {
  const profile = useProfileQuery({ placeholderData: undefined }), ownerId = Number((profile.data as any)?.id);
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) return <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 16 }}><Text style={{ color: 'white' }}>{profile.isError ? 'Hesap yüklenemedi.' : 'Hesabın yükleniyor…'}</Text><Pressable accessibilityRole="button" onPress={() => void profile.refetch()}><Text style={{ color: '#efb19e' }}>Yeniden dene</Text></Pressable></View>;
  return <AccountWorkspace key={String(ownerId)} draftOwner={ownerId} />;
}
function AccountWorkspace({ draftOwner }: { draftOwner: number }) {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [photoControls, setPhotoControls] = useState<PhotoCameraCapabilities | null>(null);
  const [photoEffect, setPhotoEffect] = useState<CameraPhotoEffect>();
  const [exposure, setExposure] = useState(0);
  const effectRef = useRef<CameraPhotoEffect>(undefined);
  const processedPhoto = useRef<string>(undefined);
  const exposureBusy = useRef(false);
  useLayoutEffect(() => { effectRef.current = photoEffect; }, [photoEffect]);
  const [filter,setFilter]=useState<FilterSettings>({...ORIGINAL}),[filtersOpen,setFiltersOpen]=useState(false);
  const [filterThumbnail,setFilterThumbnail]=useState<string>();
  const filterRef=useRef(filter);useLayoutEffect(()=>{filterRef.current=filter;},[filter]);
  const window = useWindowDimensions();
  const [viewport, setViewport] = useState({ width: window.width, height: window.height });
  const { width, height } = viewport;
  const [captureMode, setCaptureMode] = useState<CaptureMode>('normal'), [speed, setSpeed] = useState<CaptureSpeed>(1);
  const modeStrip = useRef<ScrollView>(null);
  const modeDragging = useRef(false);
  const modeItemWidth = 124;
  useEffect(()=>{
    if(!modeDragging.current)modeStrip.current?.scrollTo({x:cameraModes(capabilitiesRef.current).indexOf(captureMode)*modeItemWidth,animated:true});
  },[captureMode,width]);
  const capabilitiesRef=useRef(false);
  const [capabilities, setCapabilities] = useState<CameraCapabilities | null>(null);
  const [timerSeconds, setTimerSeconds] = useState<3 | 10>(3), [countdown, setCountdown] = useState<number | null>(null);
  const countdownControl = useRef<ReturnType<typeof createCameraCountdown> | null>(null);
  const starting = useRef(false), generation = useRef(0);
  const [processingFraction,setProcessingFraction]=useState<number>();
  const [startingUI, setStartingUI] = useState(false), [processingLabel, setProcessingLabel] = useState('');
  const recordingRecipe = useRef<CameraRecipe>({ mode: 'video', speed: 1 }), recoveryId = useRef<string | undefined>(undefined);
  const [recordingLimit, setRecordingLimit] = useState(60);
  const [layout, setLayout] = useState<LayoutDraft | null>(null);
  const createLock = useRef(false);
  const [creating, setCreating] = useState(false);
  const [layoutSaving, setLayoutSaving] = useState(false), [layoutGesture, setLayoutGesture] = useState(false);
  const [actionMenu,setActionMenu] = useState<StoryActionMenu | null>(null);
  const [settingsOpen,setSettingsOpen] = useState(false);
  const [toolsExpanded,setToolsExpanded] = useState(true);
  const [layoutChoicesOpen, setLayoutChoicesOpen] = useState(false);
  const [capturedCells,setCapturedCells] = useState<number[]>([]);
  const [cameraCell, setCameraCell] = useState<number | null>(null);
  const layoutRef = useRef<LayoutDraft | null>(null);
  useLayoutEffect(()=>{ layoutRef.current=layout; },[layout]);
  const [permission, requestPermission, refreshPermission] = useCameraPermissions();
  const [microphone, requestMicrophone, refreshMicrophone] = useMicrophonePermissions();
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [facing, setFacing] = useState<CameraSettings['facing']>('back');
  const [flash, setFlash] = useState<CameraSettings['flash']>('off');
  const [mode, setMode] = useState<'picture' | 'video'>(Platform.OS === 'ios' ? 'video' : 'picture');
  const nativeMode = useRef(mode);
  const modeWait = useRef<{ resolve: () => void; reject: (error: Error) => void } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [ready, setReady] = useState(false);
  const [mountKey, setMountKey] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capture, setCapture] = useState<CaptureSnapshot>({ status: 'idle', error: null, hasPendingMedia: false });
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const held = useRef(false), longPress = useRef(false), permissionRequested = useRef(false);
  const controller = useRef<ReturnType<typeof createCaptureController> | null>(null);
  const active = focused && foreground;
  useEffect(() => {
    if (!active || !ready || Platform.OS !== 'ios') return;
    let alive = true;
    try {
      const native = exportNative(), tag = findNodeHandle(camera.current);
      if (tag !== null && native.applyStoryPhotoEffectAsync) void native.photoCameraCapabilitiesAsync?.(tag).then(value => {
        if (alive) setPhotoControls(value);
      }).catch(() => {});
    } catch { /* Older builds retain the existing camera controls. */ }
    return () => { alive = false; setPhotoControls(null); setPhotoEffect(undefined); setExposure(0); };
  }, [active, ready, facing, mountKey]);
  const operationBusy = !['idle', 'error'].includes(capture.status) || capture.hasPendingMedia || preparing || startingUI || countdown !== null || layoutSaving || creating;
  const busy = operationBusy || layoutGesture;
  const ui = useRef({ ready, busy, active, captureMode, speed, filtersOpen, layout: !!layout, boomerang: false });
  const selectMode = (value:CaptureMode, fromScroll=false) => {
    if(ui.current.busy||ui.current.layout||starting.current||!cameraModes(ui.current.boomerang).includes(value))return;
    if(value!==ui.current.captureMode){
      ui.current.captureMode=value;
      setCaptureMode(value);setFiltersOpen(false);setSettingsOpen(false);
      longPress.current=false;held.current=false;setCameraError(null);storyHaptic();
    }
    if(!fromScroll){modeDragging.current=false;modeStrip.current?.scrollTo({x:cameraModes(ui.current.boomerang).indexOf(value)*modeItemWidth,animated:true});}
  };
  const modeSelection = useRef(selectMode);
  useLayoutEffect(()=>{modeSelection.current=selectMode;capabilitiesRef.current=capabilities?.boomerang===true;});
  const scrollMode = (offset:number) => {
    if(!modeDragging.current)return;
    const available=cameraModes(ui.current.boomerang);
    const index=Math.max(0,Math.min(available.length-1,Math.round(offset/modeItemWidth)));
    modeSelection.current(available[index],true);
  };
  useLayoutEffect(() => { ui.current = { ready, busy, active, captureMode, speed, filtersOpen, layout: !!layout, boomerang: capabilities?.boomerang === true }; }, [ready, busy, active, captureMode, speed, filtersOpen, layout, capabilities]);
  useEffect(() => {
    let alive = true;
    try { const native = exportNative(); if (native.cameraEffectsVersion === 1 && native.cameraCapabilitiesAsync) void native.cameraCapabilitiesAsync().then(value => { if (alive) setCapabilities(parseCameraCapabilities(value)); }).catch(() => {}); } catch { /* Basic camera modes remain available without native processing. */ }
    const instance = createCameraCountdown({ onTick: value => { if (alive) setCountdown(value); }, onFire: () => {
      if (alive && ui.current.active && AppState.currentState === 'active' && ui.current.ready && !controller.current?.hasPendingMedia && ['idle','error'].includes(controller.current?.status || '')) { setCameraError(null); void controller.current?.capture('photo'); }
    } });
    countdownControl.current = instance;
    const invalidate = () => { generation.current++; };
    return () => { alive = false; invalidate(); instance.cancel(); countdownControl.current = null; };
  }, []);
  const prepareMode = useCallback(async (requested: 'picture' | 'video') => {
    // iOS keeps both native outputs attached. Android binds only the selected
    // use case, so wait for its camera-ready event before calling native APIs.
    if (Platform.OS === 'ios' || nativeMode.current === requested) return;
    setPreparing(true); setReady(false);
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { modeWait.current = null; reject(new Error('Kamera hazırlanamadı. Yeniden dene.')); }, 10000);
        modeWait.current = {
          resolve: () => { clearTimeout(timer); modeWait.current = null; resolve(); },
          reject: error => { clearTimeout(timer); modeWait.current = null; reject(error); },
        };
        nativeMode.current = requested; setMode(requested);
      });
    } finally { setPreparing(false); }
  }, []);

  useEffect(() => {
    const instance = createCaptureController({
      photo: async () => {
        await prepareMode('picture');
        if (!camera.current) throw new Error('Kamera hazır değil.');
        const result = await camera.current.takePictureAsync({ quality: 1, skipProcessing: false });
        if (!result?.uri) throw new Error('Fotoğraf çekilemedi.');
        let photo = { uri: result.uri, width: result.width, height: result.height };
        if (effectRef.current && !layoutRef.current) {
          try {
            const apply = exportNative().applyStoryPhotoEffectAsync;
            if (!apply) throw new Error('Fotoğraf efekti kullanılamıyor.');
            photo = await apply(photo.uri, effectRef.current);
            processedPhoto.current = photo.uri;
          } catch (error) {
            Alert.alert('Fotoğraf efekti', error instanceof Error ? error.message : 'Fotoğraf efekti uygulanamadı.');
          }
        }
        return { filter: filterRef.current, id: `photo-${Date.now()}`, kind: 'photo', ...photo };
      },
      video: async () => {
        if (!camera.current) throw new Error('Kamera hazır değil.');
        const videoFilter=filterRef.current;
        const recipe = recordingRecipe.current;
        // Native maxDuration is a backstop; stop explicitly for short Boomerang clips.
        const recording = camera.current.recordAsync({ maxDuration: recipe.mode === 'boomerang' ? 2 : recipe.speed === .5 ? 30 : 60, codec: 'avc1' });
        const deadline = recipe.mode === 'boomerang' ? setTimeout(()=>controller.current?.stop(),2000) : undefined;
        let result;
        try { result=await recording; }
        finally { if(deadline!==undefined)clearTimeout(deadline); }
        if (!result?.uri) throw new Error('Video kaydedilemedi.');
        return { filter:videoFilter, id: `video-${Date.now()}`, ...(await inspectVideo(result.uri)) };
      },
      stopVideo: () => camera.current?.stopRecording(), save: async asset => {
        const draft=layoutRef.current;
        if(!draft) {
          const recipe = recordingRecipe.current;
          if (asset.kind === 'video' && (recipe.mode === 'boomerang' || recipe.speed !== 1)) {
            setProcessingFraction(0);setProcessingLabel(recipe.mode === 'boomerang' ? 'Boomerang hazırlanıyor…' : 'Video hızı işleniyor…');
            try { return await processCameraCapture(asset, recipe, draftOwner, recoveryId.current, id => { recoveryId.current = id; },setProcessingFraction); }
            catch (error) { throw new Error(`${error instanceof Error ? error.message : 'Video işlenemedi.'} Orijinal kayıt taslakta korunuyor.`); }
            finally { setProcessingLabel(''); }
          }
          const id = await persistCapture(asset, draftOwner);
          if (processedPhoto.current === asset.uri) {
            processedPhoto.current = undefined;
            void FileSystem.deleteAsync(asset.uri, { idempotent: true }).catch(() => {});
          }
          return id;
        }
        if(asset.kind!=='photo')throw new Error('Layout için fotoğraf çek.');
        const next=await addLayoutPhoto(draft.selected,asset,draftOwner);setLayout(next);setCapturedCells(cells=>[...cells.filter(i=>i!==draft.selected),draft.selected]);setCameraCell(next.slots[next.selected]?null:next.selected);
        return '@layout';
      },
      onChange: setCapture, onSaved: id=>{if(id!=='@layout')setSessionId(id);},
    });
    controller.current = instance;
    return () => { modeWait.current?.reject(new Error('Kamera kapatıldı.')); instance.dispose(); controller.current = null; };
  }, [prepareMode, draftOwner]);
  useFocusEffect(useCallback(() => { setFocused(true); if(layoutRef.current)void readLayoutDraft(draftOwner).then(next=>{setLayout(next);setCameraCell(next.slots[next.selected]?null:next.selected);}).catch(()=>setCameraError('Layout taslağı açılamadı.')); return () => { held.current = false; generation.current++; countdownControl.current?.cancel(); controller.current?.stop(); setFocused(false); setReady(false); }; }, [draftOwner]));
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') { held.current = false; generation.current++; countdownControl.current?.cancel(); controller.current?.stop(); setReady(false); } setForeground(state === 'active'); if (state === 'active') { void refreshPermission().catch(() => setCameraError('Kamera izni kontrol edilemedi.')); void refreshMicrophone().catch(() => {}); } });
    return () => listener.remove();
  }, [refreshPermission, refreshMicrophone]);
  useEffect(() => {
    if (!permission || permission.granted || !permission.canAskAgain || permissionRequested.current) return;
    permissionRequested.current = true;
    requestPermission().catch(() => setCameraError('Kamera izni alınamadı.'));
  }, [permission, requestPermission, refreshPermission]);
  useEffect(() => { if (active && sessionId) router.replace({ pathname: '/story/editor', params: { sessionId } }); }, [active, sessionId]);
  useEffect(() => {
    if (capture.status !== 'recording') return;
    const start = Date.now();
    const timer = setInterval(() => setElapsed((Date.now() - start) / 1000), 100);
    return () => clearInterval(timer);
  }, [capture.status]);

  const pinch = useRef({ distance: 0, zoom: 0 });
  const zoomValue = useRef(0), pinched = useRef(false);
  // Registered gesture callbacks read the current mode/lock, never a stale render.
  const [zoomResponder] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: e => e.nativeEvent.touches.length === 2,
    onMoveShouldSetPanResponder: (e, g) => e.nativeEvent.touches.length === 2 || !ui.current.busy && !ui.current.filtersOpen && Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
    onPanResponderGrant: e => { pinched.current = e.nativeEvent.touches.length === 2; const [a, b] = e.nativeEvent.touches; if (a && b) pinch.current = { distance: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY), zoom: zoomValue.current }; },
    onPanResponderMove: e => { const [a, b] = e.nativeEvent.touches; if (a && b) { if (!pinched.current) { pinched.current = true; pinch.current = { distance: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY), zoom: zoomValue.current }; } const next = pinchZoom(pinch.current.zoom, pinch.current.distance, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)); zoomValue.current = next; setZoom(next); } },
    onPanResponderRelease: (_, g) => { if (!pinched.current && !ui.current.busy && !ui.current.layout && !ui.current.filtersOpen) { modeSelection.current(swipeMode(ui.current.captureMode, g.dx, g.dy, cameraModes(ui.current.boomerang))); } pinched.current = false; },
    onPanResponderTerminate: () => { pinched.current = false; },
  }));
  const beginVideo = async (requested: CaptureMode = captureMode) => {
    if (requested === 'normal') longPress.current = true;
    if (layout || !ready || busy || starting.current || controller.current?.hasPendingMedia || !active || AppState.currentState !== 'active') return;
    if (requested === 'boomerang' && !capabilities?.boomerang) return;
    starting.current = true; setStartingUI(true); const token = ++generation.current;
    setCameraError(null); setFiltersOpen(false);
    try {
      if (requested !== 'boomerang' && !microphone?.granted) {
        const result = await requestMicrophone().catch(() => null);
        held.current = false;
        if (result?.granted) { setReady(false); setMountKey(k => k + 1); setCameraError(requested === 'normal' ? 'Video için yeniden basılı tut.' : 'Videoyu başlatmak için tekrar dokun.'); }
        else setCameraError('Sesli video için mikrofon izni gerekli.');
        return;
      }
      await prepareMode('video');
      if (token !== generation.current || AppState.currentState !== 'active' || !ui.current.active || requested === 'normal' && !held.current) return;
      recordingRecipe.current = { mode: requested === 'boomerang' ? 'boomerang' : 'video', speed: requested === 'boomerang' ? 1 : speed };
      recoveryId.current = undefined;
      setRecordingLimit(captureLimit(requested, speed)); setElapsed(0);
      storyHaptic('impact');
      void controller.current?.capture('video');
    } catch { setCameraError('Video kamerası hazırlanamadı. Yeniden dene.'); }
    finally { starting.current = false; setStartingUI(false); }
  };
  const shutterPress = () => {
    if (controller.current?.status === 'recording') { storyHaptic('impact'); controller.current.stop(); return; }
    if (countdownControl.current?.running) { countdownControl.current.cancel(); return; }
    if (!ready || busy || starting.current || !active || AppState.currentState !== 'active') return;
    if (captureMode === 'boomerang' || captureMode === 'hands-free') { void beginVideo(); return; }
    if (captureMode === 'timer' && !layout) { setFiltersOpen(false); countdownControl.current?.start(timerSeconds); return; }
    if (!longPress.current) { storyHaptic('impact'); setCameraError(null); void controller.current?.capture('photo'); }
  };
  const pickMedia = () => {
    if (!busy && !controller.current?.hasPendingMedia) {storyHaptic();router.push(layout ? {pathname:'/story/gallery',params:{layoutCell:String(layout.selected)}} : '/story/gallery');}
  };
  const close = () => { if (countdownControl.current?.running) { countdownControl.current.cancel(); return; } if (!busy && !starting.current) { if (router.canGoBack()) router.back(); else router.replace('/home'); } };
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; }); return () => sub.remove(); });
  const changeLayout = async (update:(draft:LayoutDraft)=>LayoutDraft) => {
    if(operationBusy)return null;setLayoutSaving(true);
    try{const next=await updateLayoutDraft(update, draftOwner);setLayout(next);setCameraCell(next.slots[next.selected]?null:next.selected);return next;}
    catch{setCameraError('Layout kaydedilemedi. Fotoğrafların korunuyor.');return null;}finally{setLayoutSaving(false);}
  };
  const toggleLayout = async()=>{
    if(busy||controller.current?.hasPendingMedia)return;
    storyHaptic();
    if(layout){setCapturedCells([]);setLayout(null);setCameraCell(null);setLayoutChoicesOpen(false);return;}
    setLayoutSaving(true);
    try{const draft=await updateLayoutDraft(d=>chooseLayout(d,d.templateId),draftOwner);setCapturedCells([]);setCaptureMode('normal');setFiltersOpen(false);setLayout(draft);setSettingsOpen(false);setLayoutChoicesOpen(false);setCameraCell(0);}
    catch{setCameraError('Layout taslağı açılamadı.');}finally{setLayoutSaving(false);}
  };
  const cellOptions=(index:number)=>{
    if(operationBusy||!layout)return;
    if(!layout.slots[index]){if(index!==cameraCell)storyHaptic();void changeLayout(d=>({...d,selected:index}));return;}
    setActionMenu({title:`${index+1}. kare`,actions:[
      {text:'Kamera',onPress:()=>{void changeLayout(d=>({...d,selected:index})).then(next=>{if(next)setCameraCell(index);});}},
      {text:'Galeriden seç',onPress:()=>router.push({pathname:'/story/gallery',params:{layoutCell:String(index)}})},
      ...(layout.slots[index]?[{text:'Fotoğrafı kaldır',destructive:true,onPress:()=>void changeLayout(d=>({...d,selected:index,slots:d.slots.map((slot,i)=>i===index?null:slot)}))}]:[]),
    ]});
  };
  const commitCell=(index:number,value:Transform)=>{void changeLayout(d=>({...d,slots:d.slots.map((slot,i)=>i===index&&slot?{...slot,transform:value}:slot)}));};
  const completeLayout=async()=>{
    if(!layout||busy)return;setLayoutSaving(true);
    try{const collage=finishLayout(layout);setSessionId(await persistCollage(collage.cells.map(c=>c.photo),collage,draftOwner));}
    catch(error){setCameraError((error as Error).message);}finally{setLayoutSaving(false);}
  };
  async function openCreate() {
    if (busy || createLock.current || controller.current?.hasPendingMedia) return;
    createLock.current = true;
    setCreating(true);
    try {
      const id = await persistCreateDraft(draftOwner);
      if (ui.current.active) router.push({ pathname: '/story/editor', params: { sessionId: id, startText: '1' } });
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : 'Story taslağı oluşturulamadı.');
    } finally {
      createLock.current = false;
      setCreating(false);
    }
  }
  const visibleFrames=layout?layoutTemplate(layout).frames:[];
  const filledCells=layout?visibleFrames.filter((_,i)=>layout.slots[i]).length:0;
  const layoutComplete=!!layout&&filledCells===visibleFrames.length;
  const lastFilled=layout?visibleFrames.reduce((last,_,i)=>layout.slots[i]?i:last,-1):-1;
  const undoCell=layout?capturedCells.reduce((previous,index)=>index<visibleFrames.length&&layout.slots[index]?index:previous,layout.slots[layout.selected]?layout.selected:lastFilled):-1;
  const previewFrame=layout&&cameraCell!==null?layoutTemplate(layout).frames[cameraCell]:null;
  const { top: captureTop, left: captureLeft, width: captureWidth, height: captureHeight } = storyFrame(width, height, insets);
  const captureStyle = { position: 'absolute' as const, left: captureLeft, top: captureTop, width: captureWidth, height: captureHeight, borderRadius: STORY_UI.frameRadius, overflow: 'hidden' as const, backgroundColor: STORY_UI.surface };
  const previewStyle = {
    position: 'absolute' as const,
    left: (previewFrame?.x ?? 0) * captureWidth,
    top: (previewFrame?.y ?? 0) * captureHeight,
    width: (previewFrame?.width ?? 1) * captureWidth,
    height: (previewFrame?.height ?? 1) * captureHeight,
  };
  function focusAt(x: number, y: number) {
    const tag = findNodeHandle(camera.current);
    if (tag !== null && photoControls?.focus && !busy && !filtersOpen) {
      void exportNative().focusStoryCameraAsync?.(tag, x / captureWidth, y / captureHeight).catch(() => setCameraError('Odak ayarlanamadı.'));
    }
  }

  async function changeExposure(step: number) {
    const tag = findNodeHandle(camera.current);
    if (tag === null || exposureBusy.current) return;
    exposureBusy.current = true;
    try {
      const value = await exportNative().exposeStoryCameraAsync?.(tag, Math.max(-2, Math.min(2, exposure + step)));
      if (typeof value === 'number') setExposure(value);
    } catch { setCameraError('Pozlama ayarlanamadı.'); }
    finally { exposureBusy.current = false; }
  }

  const message = capture.error || cameraError;
  return <View style={styles.root} onLayout={event=>{
    const { width: nextWidth, height: nextHeight } = event.nativeEvent.layout;
    if(nextWidth>0&&nextHeight>0&&(nextWidth!==width||nextHeight!==height))setViewport({width:nextWidth,height:nextHeight});
  }}>
    <StatusBar style="light" />
    <View testID="story-camera-frame" style={captureStyle}>
    {(active || capture.status === 'recording') && permission?.granted && <CameraView key={`${facing}-${mountKey}`} ref={camera} style={previewStyle} facing={facing} mode={mode} autofocus="on" mute={!microphone?.granted || captureMode === 'boomerang'} mirror={facing === 'front'} flash={flash} enableTorch={facing === 'back' && flash === 'on' && capture.status === 'recording'} zoom={zoom} videoQuality="1080p" videoBitrate={8_000_000} onCameraReady={() => { modeWait.current?.resolve(); setReady(true); setCameraError(null); }} onMountError={() => { modeWait.current?.reject(new Error('Kamera başlatılamadı.')); setReady(false); setCameraError('Kamera başlatılamadı. Yeniden dene.'); }} />}
    {!layout && <View style={StyleSheet.absoluteFill} {...zoomResponder.panHandlers}>
      {photoControls?.focus && <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={event => focusAt(event.nativeEvent.locationX, event.nativeEvent.locationY)} />}
    </View>}
    {active && ready && filtersAvailable() && (filtersOpen || !originalFilter(filter)) && <NativePreview key={`filter-${facing}-${mountKey}`} pointerEvents="none" camera filterJSON={JSON.stringify(filterParameters(filter))} style={previewStyle} onState={event=>{if(event.nativeEvent.thumbnailUri)setFilterThumbnail(event.nativeEvent.thumbnailUri);if(event.nativeEvent.error){setFilter({...ORIGINAL});setCameraError('Canlı filtre başlatılamadı. Orijinal görüntüye dönüldü.');}}}/>}
    {layout&&<View style={StyleSheet.absoluteFill}><LayoutOverlay draft={layout} width={captureWidth} height={captureHeight} cameraCell={cameraCell} disabled={busy} onCell={cellOptions} onTransform={commitCell} onBusy={setLayoutGesture}/></View>}
    </View>
    {actionMenu&&<StoryActionSheet menu={actionMenu} disabled={operationBusy} onClose={()=>setActionMenu(null)}/>}
    {layout&&layoutChoicesOpen&&<View pointerEvents="box-none" style={[StyleSheet.absoluteFill,{zIndex:40}]}><Pressable accessibilityRole="button" accessibilityLabel="Grid seçeneklerini kapat" style={StyleSheet.absoluteFill} onPress={()=>setLayoutChoicesOpen(false)}/><View style={{position:'absolute',left:captureLeft+66,top:captureTop+captureHeight*.37+48,width:Math.min(244,captureWidth-80)}}><LayoutChoices draft={layout} disabled={busy} onClose={()=>setLayoutChoicesOpen(false)} onChoose={id=>{void changeLayout(d=>chooseLayout(d,id)).then(next=>{if(next){storyHaptic();setCapturedCells([]);setLayoutChoicesOpen(false);}});}}/></View></View>}
    {(!permission || active && permission.granted && !ready && !cameraError) && <View pointerEvents="none" style={styles.permission}><ActivityIndicator color="white" accessibilityLabel="Kamera hazırlanıyor" /></View>}
    {permission && !permission.granted && <View style={styles.permission}>
      <Ionicons name="camera-outline" color="white" size={36} />
      <Text style={styles.permissionText}>Kamera erişimine izin ver</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Kamera izni ver" onPress={() => permission?.canAskAgain ? void requestPermission().catch(() => setCameraError('Kamera izni alınamadı.')) : void Linking.openSettings()} style={styles.permissionButton}><Text style={styles.white}> {permission?.canAskAgain ? 'İzin ver' : 'Ayarları aç'} </Text></Pressable>
    </View>}
    <View style={[styles.top, { top: captureTop + 14, left: captureLeft + 14, right: captureLeft + 14 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Kamerayı kapat" onPress={close} disabled={busy} style={styles.icon}><Ionicons name="close" size={31} color={busy ? '#777' : '#fff'} /></Pressable>
      {capture.status === 'recording' && <View pointerEvents="none" style={[styles.timer,{position:'absolute',top:52,left:0,right:0,alignSelf:'center',justifyContent:'center'}]}><View style={styles.dot} /><Text style={styles.white}>{`${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed) % 60).padStart(2, '0')} / ${recordingLimit} sn`}</Text></View>}
      <Pressable accessibilityRole="button" accessibilityLabel="Kamera ayarları" accessibilityState={{expanded:settingsOpen}} disabled={busy} onPress={()=>setSettingsOpen(open=>!open)} style={styles.icon}><Ionicons name="settings-outline" size={26}/></Pressable>

    </View>
    <View style={{position:'absolute',top:captureTop+14,left:width/2-22,zIndex:31}}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Flaş: ${flash === 'off' ? 'kapalı' : flash === 'on' ? 'açık' : 'otomatik'}`} onPress={() => {storyHaptic();setFlash(v => v === 'off' ? 'on' : v === 'on' ? 'auto' : 'off');}} disabled={busy || !permission?.granted} style={styles.icon}>
        <Ionicons name={flash === 'off' ? 'flash-off' : 'flash'} size={25} color={flash === 'off' ? '#fff' : STORY_BRAND_COLOR} />{flash === 'auto' && <Text style={styles.auto}>A</Text>}
      </Pressable>
    </View>
    <View style={[styles.rail,{left:captureLeft+16,top:captureTop+captureHeight*.37}]}>

      {!layout && <Pressable accessibilityRole="button" accessibilityLabel="Fotoğrafsız Story oluştur" disabled={busy} onPress={() => void openCreate()} style={styles.tool}><View style={styles.toolGlyph}><Text style={{color:'white',fontSize:25,fontWeight:'400'}}>Aa</Text></View></Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel="Layout modu" accessibilityState={{selected:!!layout}} disabled={busy} onPress={()=>void toggleLayout()} style={styles.tool}><View style={[styles.toolGlyph,layout&&styles.activeGlyph]}><GridIcon frames={layout?visibleFrames:undefined} size={27} color={layout?'#111':'white'}/>{layout&&<View style={styles.exitBadge}><Ionicons name="close" size={11}/></View>}</View></Pressable>
      {layout && <Pressable accessibilityRole="button" accessibilityLabel="Grid şablonunu değiştir" accessibilityState={{expanded:layoutChoicesOpen}} disabled={busy} onPress={()=>setLayoutChoicesOpen(open=>!open)} style={styles.tool}><View style={styles.toolGlyph}><GridIcon frames={visibleFrames} size={27} color="white"/></View>{toolsExpanded&&<Text style={styles.toolLabel}>Izgarayı Değiştir</Text>}</Pressable>}
      {layout&&<Pressable accessibilityRole="button" accessibilityLabel={toolsExpanded?'Araçları daralt':'Araçları genişlet'} accessibilityState={{expanded:toolsExpanded}} disabled={busy} onPress={()=>setToolsExpanded(open=>!open)} style={styles.icon}><Ionicons name={toolsExpanded?'chevron-down':'chevron-up'} size={28}/></Pressable>}
    </View>
    {settingsOpen&&<Pressable accessibilityRole="button" accessibilityLabel="Kamera ayarlarını kapat" onPress={()=>setSettingsOpen(false)} style={[StyleSheet.absoluteFill,{zIndex:34}]}/>}
    {settingsOpen&&<ScrollView keyboardShouldPersistTaps="handled" style={[styles.settings,{right:captureLeft+12,top:captureTop+70,maxHeight:Math.max(120,captureHeight-184)}]} contentContainerStyle={{gap:8}}>
      {!layout&&!busy&&<DraftsLink ownerId={draftOwner}/>}
      {!layout && captureMode !== 'boomerang' && capabilities && <Pressable accessibilityRole="button" accessibilityLabel={`Çekim hızı ${speed}x`} disabled={busy} onPress={() => {storyHaptic();setSpeed(v => v === .5 ? 1 : v === 1 ? 2 : .5);}} style={styles.icon}><Text style={[styles.white, speed !== 1 && { color: STORY_BRAND_COLOR }]}>{speed}x</Text></Pressable>}
      {!layout && captureMode === 'timer' && <Pressable accessibilityRole="button" accessibilityLabel={`Zamanlayıcı ${timerSeconds} saniye`} disabled={busy} onPress={() => {storyHaptic();setTimerSeconds(v => v === 3 ? 10 : 3);}} style={styles.icon}><Ionicons name="timer-outline" size={23} color="white" /><Text style={styles.auto}>{timerSeconds}</Text></Pressable>}
    {photoControls && !layout && !filtersOpen && !busy && <View style={{gap:8}}>
      {(captureMode === 'normal' || captureMode === 'timer') && PHOTO_EFFECTS.filter(effect => effect.value !== 'portrait' || photoControls.portrait).map(effect =>
        <Pressable key={effect.value} accessibilityRole="button" accessibilityState={{ selected: photoEffect === effect.value }} onPress={() => setPhotoEffect(current => current === effect.value ? undefined : effect.value)}>
          <Text style={[styles.white, { padding: 8, backgroundColor: photoEffect === effect.value ? STORY_BRAND_COLOR : '#0009' }]}>{effect.label}</Text>
        </Pressable>
      )}
      {photoControls.exposure && <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#0009' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Pozlamayı azalt" style={{ padding: 8 }} onPress={() => void changeExposure(-0.5)}><Text style={styles.white}>−</Text></Pressable>
        <Text style={styles.white}>{exposure.toFixed(1)} EV</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Pozlamayı artır" style={{ padding: 8 }} onPress={() => void changeExposure(0.5)}><Text style={styles.white}>+</Text></Pressable>
      </View>}
    </View>}
    </ScrollView>}
    {message && <View style={[styles.error, { bottom: insets.bottom + 155 }]}><Text style={styles.errorText}>{message}</Text>
      {capture.hasPendingMedia ? <Pressable onPress={() => void controller.current?.retrySave()}><Text style={styles.retry}>Kaydetmeyi yeniden dene</Text></Pressable> : capture.status === 'error' || (!ready && permission?.granted) ? <Pressable onPress={() => { setCameraError(null); setMountKey(k => k + 1); }}><Text style={styles.retry}>Yeniden dene</Text></Pressable> : microphone && !microphone.granted && !microphone.canAskAgain ? <Pressable onPress={() => void Linking.openSettings()}><Text style={styles.retry}>Ayarları aç</Text></Pressable> : null}
    </View>}
    {filtersOpen && !busy && <FilterSwipe value={filter} onChange={setFilter} style={{position:'absolute',left:captureLeft,top:captureTop+64,width:captureWidth,height:Math.max(0,captureHeight-190)}}/>}
    {filtersOpen && !busy && <View style={{position:'absolute',left:captureLeft+4,width:captureWidth-8,top:captureTop+captureHeight-210,zIndex:20}}><FilterControls uri={filterThumbnail} value={filter} onChange={setFilter} onClose={()=>setFiltersOpen(false)}/></View>}
    <View style={[styles.bottom, { top: captureTop + captureHeight - 104, left:captureLeft+24,right:captureLeft+24 }]}>
      {layout&&undoCell>=0?<Pressable accessibilityRole="button" accessibilityLabel="Son kareyi geri al" disabled={busy} onPress={()=>{void changeLayout(d=>({...d,selected:undoCell,slots:d.slots.map((slot,i)=>i===undoCell?null:slot)})).then(next=>{if(next)setCapturedCells(cells=>cells.filter(i=>i!==undoCell));});}} style={styles.icon}><Ionicons name="arrow-undo" size={25}/></Pressable>:<View style={styles.icon}/>}
      <Pressable accessibilityRole="button" accessibilityLabel={countdown !== null ? 'Geri sayımı iptal et' : capture.status === 'recording' ? 'Kaydı durdur' : layoutComplete ? 'Layout tamamla' : layout ? 'Seçili karoya fotoğraf çek' : captureMode === 'normal' ? 'Fotoğraf çek; video için basılı tut' : `${MODE_LABELS[captureMode]} çekimini başlat`} disabled={!permission?.granted || !!layout && !layoutComplete && cameraCell === null || busy && capture.status !== 'recording' && countdown === null && !startingUI && !preparing} onPressIn={() => { held.current = true; longPress.current = false; }} onLongPress={() => { if (captureMode === 'normal') void beginVideo('normal'); }} delayLongPress={280} onPressOut={() => { held.current = false; if (longPress.current && captureMode === 'normal') controller.current?.stop(); }} onPress={()=>layoutComplete?void completeLayout():shutterPress()} style={[styles.shutter, capture.status === 'recording' && styles.shutterRecording, (!ready || preparing) && { opacity: .45 }]}>
        {capture.status === 'recording' && <Svg pointerEvents="none" width={100} height={100} style={{ position:'absolute',left:-11,top:-11,transform:[{rotate:'-90deg'}] }}><Circle cx={50} cy={50} r={47} fill="none" stroke="#ffffff44" strokeWidth={3}/><Circle cx={50} cy={50} r={47} fill="none" stroke={STORY_BRAND_COLOR} strokeWidth={3} strokeDasharray={`${2*Math.PI*47}`} strokeDashoffset={2*Math.PI*47*(1-Math.min(1,elapsed/recordingLimit))}/></Svg>}
        {capture.status === 'photo' || capture.status === 'saving' || preparing || startingUI ? <ActivityIndicator color="white" /> : <View style={[styles.shutterFill, capture.status === 'recording' && styles.stopFill]}>{!layout&&capture.status!=='recording'&&(captureMode==='boomerang'?<Text style={{color:'#111',fontSize:38,lineHeight:42}}>∞</Text>:captureMode==='hands-free'?<Ionicons name="play" size={28} color="#111"/>:captureMode==='timer'?<Text style={{color:'#111',fontSize:22,fontWeight:'500'}}>{timerSeconds}</Text>:null)}{layout&&capture.status!=='recording'&&(layoutComplete?<Ionicons name="checkmark" size={34} color="#111"/>:<GridIcon frames={visibleFrames} size={34} color="#111"/>)}</View>}
      </Pressable>
      {!layout && filtersAvailable() ? <Pressable accessibilityRole="button" accessibilityLabel="Filtreleri seç" accessibilityState={{expanded:filtersOpen}} disabled={busy||!ready} onPress={()=>{storyHaptic();setSettingsOpen(false);setFiltersOpen(open=>!open);}} style={styles.icon}><Ionicons name="color-filter-outline" size={26} color="white"/></Pressable> : <View style={styles.icon}/>}

    </View>

    <View style={{position:'absolute',left:16,bottom:Math.max(insets.bottom+10,16),zIndex:10}}><Pressable accessibilityRole="button" accessibilityLabel="Galeriyi aç" onPress={() => void pickMedia()} disabled={busy} style={styles.icon}><Ionicons name="images-outline" size={23} color="white"/></Pressable></View>
    <View style={{position:'absolute',right:14,bottom:Math.max(insets.bottom+7,13),zIndex:10}}>
      <Pressable accessibilityRole="button" accessibilityLabel="Kamerayı değiştir" disabled={busy || !ready} onPress={() => { storyHaptic();setReady(false); setFacing(v => v === 'back' ? 'front' : 'back'); setZoom(0); zoomValue.current = 0; }} style={styles.icon}><Ionicons name="camera-reverse-outline" size={25} color="white" /></Pressable>
    </View>
    {layout&&<View pointerEvents="none" style={{position:'absolute',bottom:Math.max(insets.bottom+6,12),left:70,right:70,height:44,alignItems:'center',justifyContent:'center'}}><Text style={{color:'white',fontWeight:'600',fontSize:13}}>HİKAYE</Text></View>}
    {layout&&<View pointerEvents="none" style={{position:'absolute',top:captureTop+captureHeight-132,left:0,right:0,alignItems:'center'}}><Text style={{fontSize:11,color:'#ffffffbb',letterSpacing:2}}>{filledCells} / {visibleFrames.length}</Text></View>}
    {!layout && <View style={{position:'absolute',bottom:Math.max(insets.bottom+6,12),left:60,right:60}}>
      <ScrollView ref={modeStrip} testID="story-mode-strip" horizontal scrollEnabled={!busy} showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={modeItemWidth} snapToAlignment="start" disableIntervalMomentum scrollEventThrottle={16}
        onScrollBeginDrag={()=>{modeDragging.current=true;}}
        onScroll={event=>scrollMode(event.nativeEvent.contentOffset.x)}
        onScrollEndDrag={event=>scrollMode(event.nativeEvent.contentOffset.x)}
        onMomentumScrollEnd={event=>{scrollMode(event.nativeEvent.contentOffset.x);modeDragging.current=false;}}
        contentContainerStyle={{paddingHorizontal:Math.max(0,(width-120-modeItemWidth)/2),alignItems:'center'}}>
        {cameraModes(capabilities?.boomerang===true).map(value=><Pressable key={value} accessibilityRole="tab" accessibilityLabel={`${MODE_LABELS[value]} çekim modu`} accessibilityState={{selected:captureMode===value,disabled:busy}} disabled={busy} onPress={()=>selectMode(value)} style={{width:modeItemWidth,minHeight:44,alignItems:'center',justifyContent:'center'}}><Text style={{color:captureMode===value?'white':'#ffffff66',fontWeight:captureMode===value?'700':'500',fontSize:12,letterSpacing:.4}}>{value==='normal'?'HİKAYE':MODE_LABELS[value].toLocaleUpperCase('tr-TR')}</Text></Pressable>)}
      </ScrollView>
      <View pointerEvents="none" style={{position:'absolute',bottom:0,alignSelf:'center',width:4,height:4,borderRadius:2,backgroundColor:'white'}}/>
    </View>}

    {!layout&&captureMode!=='normal'&&!busy&&<View pointerEvents="none" style={{position:'absolute',top:captureTop+captureHeight-132,left:0,right:0,alignItems:'center'}}><Text style={{color:'#ffffffbb',fontSize:11}}>{captureMode==='boomerang'?'2 sn · Boomerang':captureMode==='hands-free'?'Başlatmak ve durdurmak için dokun':`${timerSeconds} sn sonra fotoğraf`}</Text></View>}
    {countdown !== null && <View pointerEvents="none" style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center'}]}><Text accessibilityLiveRegion="assertive" style={{color:'white',fontSize:100,fontWeight:'600',textShadowColor:'#0008',textShadowRadius:15}}>{countdown}</Text></View>}
    {!!processingLabel && <View pointerEvents="none" style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center',backgroundColor:'#0006',padding:24}]}><StoryProgress label={processingLabel} fraction={processingFraction} detail="Çekimin hazırlanıyor"/></View>}
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: STORY_UI.background },
  top: { position: 'absolute', zIndex: 30, elevation: 30, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  settings:{position:'absolute',zIndex:35,backgroundColor:'#151719ee',borderRadius:18,padding:10,gap:8},
  toolGlyph:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center'},
  activeGlyph:{backgroundColor:'white'},
  exitBadge:{position:'absolute',right:-2,bottom:-2,width:18,height:18,borderRadius:9,backgroundColor:'#080b0e',alignItems:'center',justifyContent:'center'},
  tool: { minHeight:44,flexDirection:'row',alignItems:'center',gap:12 },
  toolLabel:{color:'white',fontSize:14,fontWeight:'600',textShadowColor:'#0008',textShadowRadius:4},
  rail: { position: 'absolute', gap: 12 },
  icon: { width: STORY_UI.touchSize, height: STORY_UI.touchSize, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: 'transparent' },
  auto: { color: 'white', position: 'absolute', right: 1, bottom: 7, fontSize: 10 },
  bottom: { position: 'absolute', left: 30, right: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  shutter: { width: 86, height: 86, borderRadius: 43, borderWidth: 4, borderColor: 'white', padding: 5, alignItems: 'center', justifyContent: 'center' },
  shutterFill: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#f0f0f0e8',alignItems:'center',justifyContent:'center' },
  shutterRecording: { borderColor: STORY_BRAND_COLOR, transform: [{ scale: 1.12 }] },
  stopFill: { backgroundColor: STORY_BRAND_COLOR, width: 34, height: 34, borderRadius: 7 },
  timer: { flexDirection: 'row', gap: 7, alignItems: 'center', padding: 8, backgroundColor: '#0007', borderRadius: 16 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: STORY_BRAND_COLOR },
  white: { color: '#fff', fontSize: 14, fontWeight: '600' },
  permission: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', gap: 16 },
  permissionText: { color: 'white', fontSize: 16 },
  permissionButton: { borderRadius: 22, padding: 12, backgroundColor: STORY_BRAND_COLOR },
  error: { position: 'absolute', left: 24, right: 24, alignItems: 'center', backgroundColor: '#0009', padding: 12, borderRadius: 12 },
  errorText: { color: '#fff', textAlign: 'center', fontSize: 13 },
  retry: { color: '#fff', fontWeight: '700', padding: 8 },
  resume: { position: 'absolute', alignSelf: 'center', padding: 6 },
  resumeText: { color: '#fff', fontSize: 11, opacity: 0.8 },
});
