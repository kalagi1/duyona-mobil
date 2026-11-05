import { STORY } from '../theme';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, interpolateColor, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { CameraView } from 'expo-camera';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useStoryCamera from './useStoryCamera';
import useStoryCameraGestures from './useStoryCameraGestures';
import StoryCameraReview from './StoryCameraReview';
import { CAMERA_MODE_WIDTH, storyCameraUiLayout } from './cameraUi';
import { cameraClock, STORY_HOLD_DELAY_MS, STORY_VIDEO_LIMIT_SECONDS, STORY_VIDEO_BITRATE } from './cameraSession';

const Control = memo(function Control({ label, icon, onPress, disabled, selected, expanded, badge, iconStyle }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, selected: !!selected, ...(expanded == null ? {} : { expanded }) }} disabled={disabled} onPress={onPress} style={[s.control, disabled && s.disabled, selected && s.selected]}>
    <Animated.View style={iconStyle}><Ionicons name={icon} size={22} color="#fff" /></Animated.View>
    {!!badge && <Text style={s.badge}>{badge}</Text>}
  </Pressable>;
});
// Timer and control animations never become props of the native camera view.
const CameraPreview = memo(function CameraPreview({ camera, frame, generation, active, mode, facing, flash, microphoneGranted, zoom, onReady, onError }) {
  return <View style={frame}><CameraView key={generation} ref={camera} style={StyleSheet.absoluteFill} active={active} mode={mode} facing={facing} flash={mode === 'picture' ? flash : 'off'} enableTorch={mode === 'video' && facing === 'back' && flash === 'on'} mute={!microphoneGranted} mirror={facing === 'front'} zoom={zoom} videoQuality="1080p" videoBitrate={STORY_VIDEO_BITRATE} animateShutter onCameraReady={onReady} onMountError={onError} /></View>;
});

export default function StoryCameraScreen({ onCapture, onClose, onGallery, onBusyChange, galleryThumbnail }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { state, session, camera, permission, microphone, permissionError, refreshPermission, openSettings, leave, active } = useStoryCamera({ onCapture, onClose, onGallery });
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [zooming, setZooming] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const leaving = useRef(false), holdConsumed = useRef(false);
  const reveal = useSharedValue(0.14), captureFeedback = useSharedValue(0);
  const shutterScale = useSharedValue(1), recordingMorph = useSharedValue(0);
  const modeOffset = useSharedValue(0), flipRotation = useSharedValue(0), chromeOpacity = useSharedValue(1);
  const reviewing = !!state.captured;
  const recording = state.status === 'recording', stopping = state.status === 'stopping';
  const idle = state.status === 'ready';
  const shutterEnabled = active && !transitioning && ['ready', 'preparing', 'recording'].includes(state.status);
  const waiting = ['starting', 'preparing', 'stopping', 'capturing'].includes(state.status);
  const showCamera = active && !reviewing && !['error', 'suspended'].includes(state.status);
  const busy = ['preparing', 'recording', 'stopping', 'capturing', 'countdown', 'transferring'].includes(state.status);
  const { sideInset, headerTop, bottomSpace, shutterSize, compact, preview } = useMemo(() => storyCameraUiLayout(width, height, insets), [width, height, insets]);
  const cameraReady = useCallback(() => session.ready(state.generation), [session, state.generation]);
  const cameraError = useCallback(error => session.mountError(error, state.generation), [session, state.generation]);
  useEffect(() => { onBusyChange?.(busy); return () => onBusyChange?.(false); }, [busy, onBusyChange]);
  useEffect(() => {
    reveal.set(state.ready ? withTiming(0, { duration: 180 }) : 0.14);
    return () => cancelAnimation(reveal);
  }, [state.generation, state.ready, reveal]);
  useEffect(() => {
    if (state.captured?.type !== 'image') return;
    captureFeedback.set(0.24);
    captureFeedback.set(withTiming(0, { duration: 160 }));
    return () => cancelAnimation(captureFeedback);
  }, [state.captured?.uri, state.captured?.type, captureFeedback]);
  useEffect(() => {
    recordingMorph.set(withTiming(recording || stopping ? 1 : 0, { duration: 150 }));
  }, [recording, stopping, recordingMorph]);
  useEffect(() => { modeOffset.set(withTiming(state.mode === 'video' ? CAMERA_MODE_WIDTH : 0, { duration: 160 })); }, [state.mode, modeOffset]);
  useEffect(() => () => {
    [shutterScale, recordingMorph, modeOffset, flipRotation, chromeOpacity].forEach(cancelAnimation);
  }, [shutterScale, recordingMorph, modeOffset, flipRotation, chromeOpacity]);
  const revealStyle = useAnimatedStyle(() => ({ opacity: reveal.get() }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: captureFeedback.get() }));
  const shutterStyle = useAnimatedStyle(() => ({ transform: [{ scale: shutterScale.get() }] }));
  const ringStyle = useAnimatedStyle(() => ({ borderColor: interpolateColor(recordingMorph.get(), [0, 1], ['#FFFFFF', '#B55239']) }));
  const fillStyle = useAnimatedStyle(() => {
    const progress = recordingMorph.get(), size = shutterSize - 14;
    return { width: size + (28 - size) * progress, height: size + (28 - size) * progress, borderRadius: size / 2 + (7 - size / 2) * progress, backgroundColor: interpolateColor(progress, [0, 1], ['#FFFFFF', '#B55239']) };
  });
  const indicatorStyle = useAnimatedStyle(() => ({ transform: [{ translateX: modeOffset.get() }] }));
  const flipStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${flipRotation.get()}deg` }] }));
  const chromeStyle = useAnimatedStyle(() => ({ opacity: chromeOpacity.get() }));
  const changeMode = useCallback(mode => {
    const current = session.getSnapshot();
    if (leaving.current || current.status !== 'ready' || current.mode === mode) return;
    setOptionsOpen(false); session.setMode(mode);
  }, [session]);
  const flip = useCallback(() => {
    if (leaving.current || session.getSnapshot().status !== 'ready') return;
    flipRotation.set(withTiming(flipRotation.get() + 180, { duration: 180 }));
    setOptionsOpen(false); session.flip();
  }, [session, flipRotation]);
  const { pinch, modeSwipe } = useStoryCameraGestures({ session, enabled: (idle || recording) && !transitioning && !reviewing, idle: idle && !transitioning && !reviewing, onZoomActivity: setZooming, onModeChange: changeMode });
  const openGallery = useCallback(() => {
    if (leaving.current || busy) return;
    leaving.current = true; setTransitioning(true); setOptionsOpen(false);
    chromeOpacity.set(withTiming(0, { duration: 120 }, finished => { if (finished) runOnJS(leave)('gallery'); }));
  }, [busy, chromeOpacity, leave]);
  const close = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true; leave('close');
  }, [leave]);
  const animateShutter = value => shutterScale.set(withTiming(value, { duration: 90 }));
  const pressIn = () => { if (holdConsumed.current) return; session.pressIn(); setOptionsOpen(false); animateShutter(0.94); };
  const pressOut = () => { session.pressOut(); animateShutter(1); };
  const accessibilityCapture = () => { session.pressIn(); session.pressOut(); session.press(); };
  const flashLabel = state.flash === 'off' ? 'kapalı' : state.flash === 'auto' ? 'otomatik' : 'açık';
  const timerLabel = state.photoDelay ? `${state.photoDelay} saniye` : 'kapalı';
  return <View style={s.root}>
    {showCamera && <GestureDetector gesture={pinch}><View collapsable={false} style={s.previewViewport}>
      <CameraPreview camera={camera} frame={preview} generation={state.generation} active={active} mode={state.nativeMode} facing={state.facing} flash={state.flash} microphoneGranted={!!microphone?.granted} zoom={state.zoom} onReady={cameraReady} onError={cameraError} />
    </View></GestureDetector>}
    {showCamera && <Animated.View pointerEvents="none" style={[s.cameraReveal, revealStyle]} />}
    {reviewing && <StoryCameraReview key={state.captured.uri} asset={state.captured} session={session} insets={insets} active={active} transferring={state.status === 'transferring'} error={state.error} />}
    <Animated.View pointerEvents="none" style={[s.captureFlash, flashStyle]} />
    {!reviewing && <LinearGradient pointerEvents="none" colors={['#0008', '#0000']} style={[s.topShade, { height: headerTop + 110 }]} />}
    <Animated.View pointerEvents={transitioning ? 'none' : 'box-none'} style={[s.header, { top: headerTop, paddingHorizontal: sideInset }, chromeStyle]}>
      <Control label="Kamerayı kapat" icon="close" onPress={close} />
      {reviewing ? <Text style={s.title}>Önizleme</Text> : <View style={s.headerControls}>
        <Control label="Kamera seçenekleri" icon="options-outline" expanded={optionsOpen} disabled={!active || !idle || state.mode !== 'picture'} onPress={() => setOptionsOpen(value => !value)} />
        <Control label="Ön ve arka kamerayı değiştir" icon="camera-reverse-outline" iconStyle={flipStyle} disabled={!idle} onPress={flip} />
        {state.facing === 'back' && <Control label={`Flaş: ${flashLabel}`} icon={state.flash === 'off' ? 'flash-off-outline' : 'flash-outline'} badge={state.flash === 'auto' ? 'A' : undefined} disabled={!idle && !recording} selected={state.flash !== 'off'} onPress={session.toggleFlash} />}
      </View>}
    </Animated.View>
    {!reviewing && <>
      {!permission?.granted ? <ScrollView style={[s.permissionArea, { top: headerTop + 60, bottom: bottomSpace }]} contentContainerStyle={s.message}>
        {permission === null && !permissionError ? <ActivityIndicator color="#fff" /> : <>
          <Ionicons name="camera-outline" size={32} color="#fff" /><Text style={s.messageTitle}>Bir anını yakala</Text>
          <Text style={s.messageCopy}>{permissionError || 'Fotoğraf ve video için kamera erişimine izin ver.'}</Text>
          <Pressable accessibilityRole="button" onPress={() => permission?.canAskAgain === false ? openSettings() : refreshPermission(true)} style={s.permissionButton}><Text style={s.label}>{permission?.canAskAgain === false ? 'Ayarları aç' : 'Kamerayı aç'}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={openGallery} style={s.link}><Text style={s.label}>Galeriden seç</Text></Pressable>
        </>}
      </ScrollView> : <>
        {state.status === 'error' ? <View pointerEvents="box-none" style={s.loading}><Text accessibilityRole="alert" style={s.messageCopy}>{state.error}</Text><Pressable accessibilityRole="button" onPress={session.retry} style={s.permissionButton}><Text style={s.label}>Tekrar dene</Text></Pressable></View> : <>
          {waiting && !recording && <View pointerEvents="none" style={s.loading}><ActivityIndicator color="#fff" /><Text style={s.waiting}>{state.status === 'preparing' ? 'Video hazırlanıyor…' : stopping ? 'Kayıt tamamlanıyor…' : state.status === 'capturing' ? 'Fotoğraf çekiliyor…' : 'Kamera açılıyor…'}</Text></View>}
          {state.status === 'countdown' && <View pointerEvents="none" style={s.loading}><Text style={s.countdown}>{state.countdown}</Text></View>}
          {(recording || stopping) && <View pointerEvents="none" style={[s.recordingPill, { top: headerTop + 58 }]}><View style={s.recordDot} /><Text style={s.recordTime}>{cameraClock(state.elapsedMs)} / {cameraClock(STORY_VIDEO_LIMIT_SECONDS * 1000)}</Text></View>}
        </>}
        <Animated.View pointerEvents={transitioning ? 'none' : 'box-none'} style={[s.bottom, { paddingBottom: bottomSpace, paddingHorizontal: sideInset }, chromeStyle]}>
          <LinearGradient pointerEvents="none" colors={['#0000', '#0005', '#000A']} style={StyleSheet.absoluteFill} />
          {!!state.error && state.status !== 'error' && <View style={s.errorRow}><Text accessibilityRole="alert" style={s.error}>{state.error}</Text>{state.permissionIssue === 'microphone' && <Pressable accessibilityRole="button" onPress={openSettings} style={s.link}><Text style={s.label}>Ayarlar</Text></Pressable>}</View>}
          <View style={[s.shutterRow, { paddingTop: compact ? 16 : 24 }]}>
            <View style={s.sideSlot}><Pressable accessibilityRole="button" accessibilityLabel="Duyona Story galerisini aç" disabled={busy || transitioning} onPress={openGallery} style={[s.gallery, (busy || transitioning) && s.disabled]}>
              {galleryThumbnail?.uri ? <Image source={{ uri: galleryThumbnail.thumbnailUri || galleryThumbnail.uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={galleryThumbnail.id} allowDownscaling enforceEarlyResizing /> : <Ionicons name="images-outline" size={22} color="#fff" />}
            </Pressable></View>
            <Animated.View style={shutterStyle}><Pressable accessibilityRole="button" accessibilityLabel={recording ? 'Video kaydını durdur' : state.mode === 'video' ? 'Video kaydet' : 'Fotoğraf çek; video için basılı tut'} accessibilityHint="Dokun: fotoğraf. Basılı tut: video. Video modunda dokunarak başlat ve durdur." accessibilityState={{ disabled: !shutterEnabled }} disabled={!shutterEnabled} onAccessibilityTap={accessibilityCapture} delayLongPress={STORY_HOLD_DELAY_MS} pressRetentionOffset={0} onTouchStart={() => { holdConsumed.current = false; }} onTouchCancel={() => { holdConsumed.current = true; pressOut(); }} onPressIn={pressIn} onLongPress={() => { holdConsumed.current = true; session.longPress(); }} onPressOut={pressOut} onPress={() => { if (!holdConsumed.current) session.press(); }} style={[s.shutter, { width: shutterSize, height: shutterSize, borderRadius: shutterSize / 2 }, !shutterEnabled && s.shutterDisabled]}>
              <Animated.View pointerEvents="none" style={[s.shutterRing, ringStyle]} />
              <Animated.View pointerEvents="none" style={fillStyle} />
            </Pressable></Animated.View>
            <View style={s.sideSlot}>{(state.zoom > 0 || zooming) && <Pressable accessibilityRole="button" accessibilityLabel={`Yakınlaştırma yüzde ${Math.round(state.zoom * 100)}, sıfırla`} disabled={!idle && !recording} onPress={() => session.zoom(-session.getSnapshot().zoom)} style={s.zoomIndicator}><Text style={s.zoomLabel}>%{Math.round(state.zoom * 100)}</Text></Pressable>}</View>
          </View>
          <GestureDetector gesture={modeSwipe}><View collapsable={false} style={s.modeViewport}>
            <Animated.View pointerEvents="none" style={[s.modeIndicator, indicatorStyle]} />
            <View style={s.modeRow}>{[['picture', 'Fotoğraf'], ['video', 'Video']].map(([mode, label]) => <Pressable key={mode} accessibilityRole="button" accessibilityLabel={`${label} modu`} accessibilityState={{ selected: state.mode === mode, disabled: !idle }} disabled={!idle} onPress={() => changeMode(mode)} style={s.mode}><Text style={[s.modeLabel, state.mode === mode && s.modeSelected]}>{label}</Text><View style={[s.modeDot, state.mode !== mode && s.hiddenDot]} /></Pressable>)}</View>
          </View></GestureDetector>
        </Animated.View>
      </>}
      {optionsOpen && permission?.granted && <View style={[s.optionsLayer, { top: headerTop + (recording || stopping ? 100 : 52), bottom: bottomSpace + shutterSize + 60, left: sideInset, right: sideInset }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Kamera seçeneklerini kapat" onPress={() => setOptionsOpen(false)} style={StyleSheet.absoluteFill} />
        <View style={s.tools}><Text style={s.toolLabel}>Zamanlayıcı</Text><Control label={`Zamanlayıcı: ${timerLabel}`} icon="timer-outline" badge={state.photoDelay ? `${state.photoDelay}s` : undefined} selected={state.photoDelay > 0} disabled={!idle || state.mode !== 'picture'} onPress={session.toggleTimer} /></View>
      </View>}
    </>}
  </View>;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  previewViewport: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  cameraReveal: { ...StyleSheet.absoluteFill, backgroundColor: '#FFFFFF10' },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0 },
  header: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerControls: { flexDirection: 'row', gap: 4 },
  control: { width: 44, height: 44, borderRadius: 22, backgroundColor: STORY.glass, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: STORY.brand },
  badge: { position: 'absolute', right: 4, top: 2, fontSize: 9, fontWeight: '700', color: '#fff' },
  disabled: { opacity: 0.35 },
  title: { color: '#fff', fontSize: 14, fontWeight: '600', marginLeft: 12 },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  waiting: { color: '#fff', fontSize: 12 },
  captureFlash: { ...StyleSheet.absoluteFill, backgroundColor: '#fff' },
  countdown: { color: '#fff', fontSize: 72, fontWeight: '600' },
  recordingPill: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: '#0008' },
  recordDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: STORY.brand },
  recordTime: { color: '#fff', fontSize: 12, fontVariant: ['tabular-nums'], fontWeight: '600' },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  shutterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sideSlot: { width: 56, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  gallery: { width: 44, height: 44, borderRadius: 7, borderWidth: 1.5, borderColor: '#FFFFFFD9', backgroundColor: '#0004', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  shutter: { alignItems: 'center', justifyContent: 'center' },
  shutterRing: { ...StyleSheet.absoluteFill, borderWidth: 4, borderRadius: 100, borderColor: '#fff' },
  shutterDisabled: { opacity: 0.5 },
  zoomIndicator: { minWidth: 44, minHeight: 44, paddingHorizontal: 6, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0006' },
  zoomLabel: { color: '#fff', fontSize: 11, fontVariant: ['tabular-nums'], fontWeight: '600' },
  modeViewport: { width: CAMERA_MODE_WIDTH * 2 + 8, height: 44, alignSelf: 'center', marginTop: 12, position: 'relative' },
  modeIndicator: { position: 'absolute', left: 4, top: 0, width: CAMERA_MODE_WIDTH, height: 44, borderRadius: 22, backgroundColor: STORY.glass },
  modeRow: { flexDirection: 'row', paddingHorizontal: 4 },
  mode: { width: CAMERA_MODE_WIDTH, minHeight: 44, justifyContent: 'center', alignItems: 'center', gap: 5 },
  modeLabel: { color: '#FFFFFFAA', fontSize: 12, fontWeight: '600' },
  modeSelected: { color: '#fff' },
  modeDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#B55239' },
  hiddenDot: { opacity: 0 },
  optionsLayer: { position: 'absolute' },
  tools: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, backgroundColor: STORY.panel, borderRadius: 20 },
  toolLabel: { color: STORY.ink, fontSize: 12, paddingLeft: 6 },
  errorRow: { alignItems: 'center', marginBottom: 8 },
  error: { color: '#FFD7CA', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  permissionArea: { position: 'absolute', left: 24, right: 24 },
  message: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 24, gap: 14 },
  messageTitle: { color: '#fff', fontSize: 22, fontWeight: '600' },
  messageCopy: { color: '#E8D9D2', fontSize: 14, lineHeight: 22, textAlign: 'center' },
  permissionButton: { minHeight: 44, backgroundColor: '#B55239', paddingHorizontal: 22, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  label: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
