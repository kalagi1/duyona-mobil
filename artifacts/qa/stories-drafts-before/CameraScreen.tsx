import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, PanResponder, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORY_BRAND_COLOR } from '../config';
import { inspectVideo, latestCapture, persistCapture, persistCollage } from '../storage/captures';
import { createCaptureController, type CaptureSnapshot } from './captureController';
import { pinchZoom } from './zoom';
import type { CameraSettings } from './contracts';
import { chooseLayout, finishLayout, layoutTemplate, type LayoutDraft } from '../collage/draft';
import { addLayoutPhoto, readLayoutDraft, updateLayoutDraft } from '../storage/layoutDraft';
import LayoutOverlay, { LayoutChoices } from './LayoutOverlay';
import type { Transform } from '../editor/model';

export default function StoryCameraScreen() {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const { width, height } = useWindowDimensions();
  const [layout, setLayout] = useState<LayoutDraft | null>(null);
  const [layoutSaving, setLayoutSaving] = useState(false), [layoutGesture, setLayoutGesture] = useState(false);
  const [cameraCell, setCameraCell] = useState<number | null>(null);
  const layoutRef = useRef<LayoutDraft | null>(null);
  useLayoutEffect(()=>{ layoutRef.current=layout; },[layout]);
  const canvasTop=Math.max(insets.top,18)+52;
  const canvasWidth=Math.min(width,Math.max(160,height-canvasTop-Math.max(insets.bottom+22,36)-148)*9/16),canvasHeight=canvasWidth*16/9;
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
  const [savedId, setSavedId] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const held = useRef(false), longPress = useRef(false), permissionRequested = useRef(false);
  const controller = useRef<ReturnType<typeof createCaptureController> | null>(null);
  const active = focused && foreground;
  const operationBusy = !['idle', 'error'].includes(capture.status) || capture.hasPendingMedia || preparing || layoutSaving;
  const busy = operationBusy || layoutGesture;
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
        return { id: `photo-${Date.now()}`, kind: 'photo', uri: result.uri, width: result.width, height: result.height };
      },
      video: async () => {
        if (!camera.current) throw new Error('Kamera hazır değil.');
        const result = await camera.current.recordAsync({ maxDuration: 60, codec: 'avc1' });
        if (!result?.uri) throw new Error('Video kaydedilemedi.');
        return { id: `video-${Date.now()}`, ...(await inspectVideo(result.uri)) };
      },
      stopVideo: () => camera.current?.stopRecording(), save: async asset => {
        const draft=layoutRef.current;
        if(!draft)return persistCapture(asset);
        if(asset.kind!=='photo')throw new Error('Layout için fotoğraf çek.');
        const next=await addLayoutPhoto(draft.selected,asset);setLayout(next);setCameraCell(next.slots[next.selected]?null:next.selected);
        return '@layout';
      },
      onChange: setCapture, onSaved: id=>{if(id!=='@layout')setSessionId(id);},
    });
    controller.current = instance;
    return () => { modeWait.current?.reject(new Error('Kamera kapatıldı.')); instance.dispose(); controller.current = null; };
  }, [prepareMode]);
  useFocusEffect(useCallback(() => { setFocused(true); if(layoutRef.current)void readLayoutDraft().then(next=>{setLayout(next);setCameraCell(next.slots[next.selected]?null:next.selected);}).catch(()=>setCameraError('Layout taslağı açılamadı.')); return () => { held.current = false; controller.current?.stop(); setFocused(false); setReady(false); }; }, []));
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') { held.current = false; controller.current?.stop(); setReady(false); } setForeground(state === 'active'); if (state === 'active') { void refreshPermission().catch(() => setCameraError('Kamera izni kontrol edilemedi.')); void refreshMicrophone().catch(() => {}); } });
    return () => listener.remove();
  }, [refreshPermission, refreshMicrophone]);
  useEffect(() => {
    if (!permission || permission.granted || !permission.canAskAgain || permissionRequested.current) return;
    permissionRequested.current = true;
    requestPermission().catch(() => setCameraError('Kamera izni alınamadı.'));
  }, [permission, requestPermission, refreshPermission]);
  useEffect(() => { let alive = true; latestCapture().then(id => { if (alive) setSavedId(id); }).catch(() => { /* A missing draft must not block the camera. */ }); return () => { alive = false; }; }, []);
  useEffect(() => { if (active && sessionId) router.replace({ pathname: '/story/editor', params: { sessionId } }); }, [active, sessionId]);
  useEffect(() => {
    if (capture.status !== 'recording') return;
    const start = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 200);
    return () => clearInterval(timer);
  }, [capture.status]);

  const pinch = useRef({ distance: 0, zoom: 0 });
  const zoomValue = useRef(0);
  // PanResponder registers these handlers; refs are read only when a gesture fires.
  // eslint-disable-next-line react-hooks/refs
  const [zoomResponder] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: e => e.nativeEvent.touches.length === 2,
    onMoveShouldSetPanResponder: e => e.nativeEvent.touches.length === 2,
    onPanResponderGrant: e => { const [a, b] = e.nativeEvent.touches; if (a && b) pinch.current = { distance: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY), zoom: zoomValue.current }; },
    onPanResponderMove: e => { const [a, b] = e.nativeEvent.touches; if (a && b) { const next = pinchZoom(pinch.current.zoom, pinch.current.distance, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)); zoomValue.current = next; setZoom(next); } },
  }));
  const beginVideo = async () => {
    if(layout)return;
    longPress.current = true;
    if (!ready || busy || controller.current?.hasPendingMedia) return;
    setCameraError(null);
    if (!microphone?.granted) {
      const result = await requestMicrophone().catch(() => null);
      held.current = false;
      if (result?.granted) { setReady(false); setMountKey(k => k + 1); setCameraError('Video için yeniden basılı tut.'); }
      else setCameraError('Sesli video için mikrofon izni gerekli.');
      return;
    }
    try {
      await prepareMode('video');
      if (held.current) { setElapsed(0); void controller.current?.capture('video'); }
    } catch { setCameraError('Video kamerası hazırlanamadı. Yeniden dene.'); }
  };
  const pickMedia = () => {
    if (!busy && !controller.current?.hasPendingMedia) router.push(layout ? {pathname:'/story/gallery',params:{layoutCell:String(layout.selected)}} : '/story/gallery');
  };
  const close = () => { if (!busy) { if (router.canGoBack()) router.back(); else router.replace('/home'); } };
  const changeLayout = async (update:(draft:LayoutDraft)=>LayoutDraft) => {
    if(operationBusy)return null;setLayoutSaving(true);
    try{const next=await updateLayoutDraft(update);setLayout(next);setCameraCell(next.slots[next.selected]?null:next.selected);return next;}
    catch{setCameraError('Layout kaydedilemedi. Fotoğrafların korunuyor.');return null;}finally{setLayoutSaving(false);}
  };
  const toggleLayout = async()=>{
    if(busy||controller.current?.hasPendingMedia)return;
    if(layout){setLayout(null);setCameraCell(null);return;}
    setLayoutSaving(true);
    try{const draft=await readLayoutDraft();setLayout(draft);setCameraCell(draft.slots[draft.selected]?null:draft.selected);}
    catch{setCameraError('Layout taslağı açılamadı.');}finally{setLayoutSaving(false);}
  };
  const cellOptions=(index:number)=>{
    if(operationBusy||!layout)return;
    Alert.alert('Fotoğraf',undefined,[
      {text:'Kamera',onPress:()=>{void changeLayout(d=>({...d,selected:index})).then(next=>{if(next)setCameraCell(index);});}},
      {text:'Galeriden seç',onPress:()=>router.push({pathname:'/story/gallery',params:{layoutCell:String(index)}})},
      ...(layout.slots[index]?[{text:'Fotoğrafı kaldır',style:'destructive' as const,onPress:()=>void changeLayout(d=>({...d,selected:index,slots:d.slots.map((slot,i)=>i===index?null:slot)}))}]:[]),
      ...(Platform.OS==='ios'||!layout.slots[index]?[{text:'İptal',style:'cancel' as const}]:[]),
    ],{cancelable:true});
  };
  const commitCell=(index:number,value:Transform)=>{void changeLayout(d=>({...d,slots:d.slots.map((slot,i)=>i===index&&slot?{...slot,transform:value}:slot)}));};
  const completeLayout=async()=>{
    if(!layout||busy)return;setLayoutSaving(true);
    try{const collage=finishLayout(layout);setSessionId(await persistCollage(collage.cells.map(c=>c.photo),collage));}
    catch(error){setCameraError((error as Error).message);}finally{setLayoutSaving(false);}
  };
  const previewFrame=layout&&cameraCell!==null?layoutTemplate(layout).frames[cameraCell]:null;
  const message = capture.error || cameraError;
  return <View style={styles.root}>
    <StatusBar hidden />
    {active && permission?.granted && <CameraView key={`${facing}-${mountKey}`} ref={camera} style={layout ? {position:'absolute',left:(width-canvasWidth)/2+(previewFrame?.x||0)*canvasWidth,top:canvasTop+(previewFrame?.y||0)*canvasHeight,width:(previewFrame?.width||1)*canvasWidth,height:(previewFrame?.height||1)*canvasHeight} : StyleSheet.absoluteFill} facing={facing} mode={mode} autofocus="on" mute={!microphone?.granted} mirror={facing === 'front'} flash={flash} enableTorch={facing === 'back' && flash === 'on' && capture.status === 'recording'} zoom={zoom} videoQuality="1080p" onCameraReady={() => { modeWait.current?.resolve(); setReady(true); setCameraError(null); }} onMountError={() => { modeWait.current?.reject(new Error('Kamera başlatılamadı.')); setReady(false); setCameraError('Kamera başlatılamadı. Yeniden dene.'); }} />}
    {!layout&&<View style={StyleSheet.absoluteFill} {...zoomResponder.panHandlers} />}
    {layout&&<View style={{position:'absolute',left:(width-canvasWidth)/2,top:canvasTop}}><LayoutOverlay draft={layout} width={canvasWidth} height={canvasHeight} cameraCell={cameraCell} disabled={busy} onCell={cellOptions} onTransform={commitCell} onBusy={setLayoutGesture}/></View>}
    {layout&&<View style={{position:'absolute',top:canvasTop+canvasHeight+8,alignSelf:'center'}}><LayoutChoices draft={layout} disabled={busy} onChoose={id=>void changeLayout(d=>chooseLayout(d,id))}/></View>}
    {(!permission || active && permission.granted && !ready && !cameraError) && <View pointerEvents="none" style={styles.permission}><ActivityIndicator color="white" accessibilityLabel="Kamera hazırlanıyor" /></View>}
    {permission && !permission.granted && <View style={styles.permission}>
      <Ionicons name="camera-outline" color="white" size={36} />
      <Text style={styles.permissionText}>Kamera erişimine izin ver</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Kamera izni ver" onPress={() => permission?.canAskAgain ? void requestPermission().catch(() => setCameraError('Kamera izni alınamadı.')) : void Linking.openSettings()} style={styles.permissionButton}><Text style={styles.white}> {permission?.canAskAgain ? 'İzin ver' : 'Ayarları aç'} </Text></Pressable>
    </View>}
    <View style={[styles.top, { top: Math.max(insets.top, 18) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Kamerayı kapat" onPress={close} disabled={busy} style={styles.icon}><Ionicons name="close" size={31} color={busy ? '#777' : '#fff'} /></Pressable>
      {capture.status === 'recording' && <View style={styles.timer}><View style={styles.dot} /><Text style={styles.white}>{`0:${String(elapsed).padStart(2, '0')}`}</Text></View>}

    </View>
    <View style={[styles.rail,{top:Math.max(insets.top,18)+58}]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Flaş: ${flash === 'off' ? 'kapalı' : flash === 'on' ? 'açık' : 'otomatik'}`} onPress={() => setFlash(v => v === 'off' ? 'on' : v === 'on' ? 'auto' : 'off')} disabled={busy || !permission?.granted} style={styles.icon}>
        <Ionicons name={flash === 'off' ? 'flash-off' : 'flash'} size={25} color={flash === 'off' ? '#fff' : STORY_BRAND_COLOR} />{flash === 'auto' && <Text style={styles.auto}>A</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Layout modu" accessibilityState={{selected:!!layout}} disabled={busy} onPress={()=>void toggleLayout()} style={styles.icon}><Ionicons name="grid-outline" size={23} color={layout?STORY_BRAND_COLOR:'white'}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Kamerayı değiştir" disabled={busy || !ready} onPress={() => { setReady(false); setFacing(v => v === 'back' ? 'front' : 'back'); setZoom(0); zoomValue.current = 0; }} style={styles.icon}><Ionicons name="camera-reverse-outline" size={25} color="white" /></Pressable>
    </View>
    {message && <View style={[styles.error, { bottom: insets.bottom + 155 }]}><Text style={styles.errorText}>{message}</Text>
      {capture.hasPendingMedia ? <Pressable onPress={() => void controller.current?.retrySave()}><Text style={styles.retry}>Kaydetmeyi yeniden dene</Text></Pressable> : capture.status === 'error' || (!ready && permission?.granted) ? <Pressable onPress={() => { setCameraError(null); setMountKey(k => k + 1); }}><Text style={styles.retry}>Yeniden dene</Text></Pressable> : microphone && !microphone.granted && !microphone.canAskAgain ? <Pressable onPress={() => void Linking.openSettings()}><Text style={styles.retry}>Ayarları aç</Text></Pressable> : null}
    </View>}
    <View style={[styles.bottom, { bottom: Math.max(insets.bottom + 22, 36) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Galeriyi aç" onPress={() => void pickMedia()} disabled={busy} style={styles.icon}><Ionicons name="images-outline" size={28} color="white" /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={layout?"Seçili karoya fotoğraf çek":"Fotoğraf çek; video için basılı tut"} disabled={!!layout&&cameraCell===null} onPressIn={() => { held.current = true; longPress.current = false; }} onLongPress={() => void beginVideo()} delayLongPress={280} onPressOut={() => { held.current = false; if (longPress.current) controller.current?.stop(); }} onPress={() => { if (!longPress.current && ready && !busy) { setCameraError(null); void controller.current?.capture('photo'); } }} style={[styles.shutter, capture.status === 'recording' && styles.shutterRecording, (!ready || preparing) && { opacity: 0.45 }]}>
        {capture.status === 'photo' || capture.status === 'saving' || preparing ? <ActivityIndicator color="white" /> : <View style={[styles.shutterFill, capture.status === 'recording' && styles.stopFill]} />}
      </Pressable>
      {layout ? <Pressable accessibilityRole="button" accessibilityLabel="Layout tamamla" disabled={busy||layoutTemplate(layout).frames.some((_,i)=>!layout.slots[i])} onPress={()=>void completeLayout()} style={styles.icon}><Ionicons name="checkmark" size={30} color={layoutTemplate(layout).frames.every((_,i)=>layout.slots[i])?'white':'#ffffff44'}/></Pressable> : <View style={styles.icon}/>}

    </View>
    {savedId && !layout && !busy && <Pressable accessibilityRole="button" accessibilityLabel="Son çekime dön" onPress={() => setSessionId(savedId)} style={[styles.resume, { bottom: Math.max(insets.bottom, 10) }]}><Text style={styles.resumeText}>Son çekim</Text></Pressable>}
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rail: { position: 'absolute', right: 12, gap: 10 },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: '#00000025' },
  auto: { color: 'white', position: 'absolute', right: 1, bottom: 7, fontSize: 10 },
  bottom: { position: 'absolute', left: 30, right: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  shutter: { width: 86, height: 86, borderRadius: 43, borderWidth: 4, borderColor: 'white', padding: 5, alignItems: 'center', justifyContent: 'center' },
  shutterFill: { width: 66, height: 66, borderRadius: 33, backgroundColor: 'white' },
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
