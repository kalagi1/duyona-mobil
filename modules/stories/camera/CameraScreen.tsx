import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORY_BRAND_COLOR } from '../config';
import type { MediaAsset } from '../core/media';
import { inspectVideo, latestCapture, persistCapture, photoDimensions } from '../storage/captures';
import { createCaptureController, type CaptureSnapshot } from './captureController';
import { pinchZoom } from './zoom';
import type { CameraSettings } from './contracts';

export default function StoryCameraScreen() {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [microphone, requestMicrophone] = useMicrophonePermissions();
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
  const [picking, setPicking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const held = useRef(false), longPress = useRef(false), permissionRequested = useRef(false);
  const controller = useRef<ReturnType<typeof createCaptureController> | null>(null);
  const active = focused && foreground;
  const busy = !['idle', 'error'].includes(capture.status) || picking || preparing;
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
      stopVideo: () => camera.current?.stopRecording(), save: persistCapture,
      onChange: setCapture, onSaved: setSessionId,
    });
    controller.current = instance;
    return () => { modeWait.current?.reject(new Error('Kamera kapatıldı.')); instance.dispose(); controller.current = null; };
  }, [prepareMode]);
  useFocusEffect(useCallback(() => { setFocused(true); return () => { held.current = false; controller.current?.stop(); setFocused(false); setReady(false); }; }, []));
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') { held.current = false; controller.current?.stop(); setReady(false); } setForeground(state === 'active'); });
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!permission || permission.granted || !permission.canAskAgain || permissionRequested.current) return;
    permissionRequested.current = true;
    requestPermission().catch(() => setCameraError('Kamera izni alınamadı.'));
  }, [permission, requestPermission]);
  useEffect(() => { let alive = true; latestCapture().then(id => { if (alive) setSavedId(id); }); return () => { alive = false; }; }, []);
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
  const pickMedia = async () => {
    if (busy || controller.current?.hasPendingMedia) return;
    setPicking(true); setCameraError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: false, quality: 1, videoExportPreset: ImagePicker.VideoExportPreset.Passthrough });
      if (result.canceled || !result.assets[0]) return;
      const item = result.assets[0];
      const asset: MediaAsset = item.type === 'video'
        ? { id: `gallery-${Date.now()}`, ...(await inspectVideo(item.uri)) }
        : { id: `gallery-${Date.now()}`, kind: 'photo', uri: item.uri, ...(item.width > 0 && item.height > 0 ? { width: item.width, height: item.height } : await photoDimensions(item.uri)) };
      setSessionId(await persistCapture(asset));
    } catch { setCameraError('Galeri medyası alınamadı. Yeniden dene.'); }
    finally { setPicking(false); }
  };
  const close = () => { if (!busy) { if (router.canGoBack()) router.back(); else router.replace('/home'); } };
  const message = capture.error || cameraError;
  return <View style={styles.root}>
    <StatusBar hidden />
    {active && permission?.granted && <CameraView key={`${facing}-${mountKey}`} ref={camera} style={StyleSheet.absoluteFill} facing={facing} mode={mode} autofocus="on" mute={!microphone?.granted} mirror={facing === 'front'} flash={flash} enableTorch={facing === 'back' && flash === 'on' && capture.status === 'recording'} zoom={zoom} videoQuality="1080p" onCameraReady={() => { modeWait.current?.resolve(); setReady(true); setCameraError(null); }} onMountError={() => { modeWait.current?.reject(new Error('Kamera başlatılamadı.')); setReady(false); setCameraError('Kamera başlatılamadı. Yeniden dene.'); }} />}
    <View style={StyleSheet.absoluteFill} {...zoomResponder.panHandlers} />
    {!permission?.granted && <View style={styles.permission}>
      <Ionicons name="camera-outline" color="white" size={36} />
      <Text style={styles.permissionText}>Kamera erişimine izin ver</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Kamera izni ver" onPress={() => permission?.canAskAgain ? void requestPermission() : void Linking.openSettings()} style={styles.permissionButton}><Text style={styles.white}> {permission?.canAskAgain ? 'İzin ver' : 'Ayarları aç'} </Text></Pressable>
    </View>}
    <View style={[styles.top, { top: Math.max(insets.top, 18) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Kamerayı kapat" onPress={close} disabled={busy} style={styles.icon}><Ionicons name="close" size={31} color={busy ? '#777' : '#fff'} /></Pressable>
      {capture.status === 'recording' && <View style={styles.timer}><View style={styles.dot} /><Text style={styles.white}>{`0:${String(elapsed).padStart(2, '0')}`}</Text></View>}
      <Pressable accessibilityRole="button" accessibilityLabel={`Flaş: ${flash === 'off' ? 'kapalı' : flash === 'on' ? 'açık' : 'otomatik'}`} onPress={() => setFlash(v => v === 'off' ? 'on' : v === 'on' ? 'auto' : 'off')} disabled={busy || !permission?.granted} style={styles.icon}>
        <Ionicons name={flash === 'off' ? 'flash-off' : 'flash'} size={25} color={flash === 'off' ? '#fff' : STORY_BRAND_COLOR} />{flash === 'auto' && <Text style={styles.auto}>A</Text>}
      </Pressable>
    </View>
    {message && <View style={[styles.error, { bottom: insets.bottom + 155 }]}><Text style={styles.errorText}>{message}</Text>
      {capture.hasPendingMedia ? <Pressable onPress={() => void controller.current?.retrySave()}><Text style={styles.retry}>Kaydetmeyi yeniden dene</Text></Pressable> : capture.status === 'error' || (!ready && permission?.granted) ? <Pressable onPress={() => { setCameraError(null); setMountKey(k => k + 1); }}><Text style={styles.retry}>Yeniden dene</Text></Pressable> : microphone && !microphone.granted && !microphone.canAskAgain ? <Pressable onPress={() => void Linking.openSettings()}><Text style={styles.retry}>Ayarları aç</Text></Pressable> : null}
    </View>}
    <View style={[styles.bottom, { bottom: Math.max(insets.bottom + 22, 36) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Galeriyi aç" onPress={() => void pickMedia()} disabled={busy} style={styles.icon}><Ionicons name="images-outline" size={28} color="white" /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Fotoğraf çek; video için basılı tut" onPressIn={() => { held.current = true; longPress.current = false; }} onLongPress={() => void beginVideo()} delayLongPress={280} onPressOut={() => { held.current = false; if (longPress.current) controller.current?.stop(); }} onPress={() => { if (!longPress.current && ready && !busy) { setCameraError(null); void controller.current?.capture('photo'); } }} style={[styles.shutter, capture.status === 'recording' && styles.shutterRecording, (!ready || picking) && { opacity: 0.45 }]}>
        {capture.status === 'photo' || capture.status === 'saving' || picking ? <ActivityIndicator color="white" /> : <View style={[styles.shutterFill, capture.status === 'recording' && styles.stopFill]} />}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Kamerayı değiştir" disabled={busy || !ready} onPress={() => { setReady(false); setFacing(v => v === 'back' ? 'front' : 'back'); setZoom(0); zoomValue.current = 0; }} style={styles.icon}><Ionicons name="camera-reverse-outline" size={31} color="white" /></Pressable>
    </View>
    {savedId && !busy && <Pressable accessibilityRole="button" accessibilityLabel="Son çekime dön" onPress={() => setSessionId(savedId)} style={[styles.resume, { bottom: Math.max(insets.bottom, 10) }]}><Text style={styles.resumeText}>Son çekim</Text></Pressable>}
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: '#00000025' },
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
