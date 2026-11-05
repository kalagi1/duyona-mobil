import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { CameraView } from 'expo-camera';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCameraController } from './useCameraController';
import { useGalleryThumbnail } from './useGalleryThumbnail';
import RecordingRing from './RecordingRing';
import { CAPTURE_LIMITS } from './config';
import { composerLayout } from '../theme/layout';
import { STORY_NEXT as T } from '../theme/tokens';
import StoryIconButton from '../components/StoryIconButton';
import type { createNativeCaptureRuntime } from '../media/nativeCapture';
import type { StoryDocument } from '../core/types';

export interface CameraScreenProps {
  runtime: ReturnType<typeof createNativeCaptureRuntime>;
  active: boolean;
  onCapture(document: StoryDocument): void;
  onClose(): void;
  onGallery(): void;
}
export default function CameraScreen({ runtime, active: enabled, onCapture, onClose, onGallery }: CameraScreenProps) {
  const { camera, session, state, active, mountCamera } = useCameraController(runtime, onCapture, enabled);
  const insets = useSafeAreaInsets(), window = useWindowDimensions(), thumbnail = useGalleryThumbnail(active);
  const [failedThumbnail, setFailedThumbnail] = useState<string | null>(null);
  const geometry = composerLayout(window.width, window.height, insets);
  const ready = state.status === 'ready', recording = state.status === 'recording';
  const capability = state.capabilities?.[state.facing];
  const canFlip = state.capabilities?.[state.facing === 'back' ? 'front' : 'back'].available;
  const pinch = useMemo(() => {
    return Gesture.Pinch().runOnJS(true).enabled(active && !!capability?.zoom && (ready || recording))
      .onStart(session.beginZoom)
      .onUpdate(event => session.pinchZoom(event.scale));
  }, [active, ready, recording, session, capability?.zoom]);
  const permission = ['required', 'denied', 'blocked'].includes(state.status);
  const unavailable = state.status === 'unavailable' || state.status === 'error';
  const settings = () => { void Linking.openSettings().catch(() => session.mountError(state.generation, 'Ayarlar açılamadı. Duyona izinlerini cihaz ayarlarından düzenle.')); };
  const close = () => { session.setActive(false); onClose(); };
  return <View testID="stories-next-camera" style={styles.root}>
    <GestureDetector gesture={pinch}>
      <View testID="stories-next-stage" style={[styles.stage, { top: geometry.top, width: geometry.stageWidth, height: geometry.stageHeight }]}>
        {mountCamera && <CameraView ref={camera} key={state.generation} testID="stories-next-native-camera" style={StyleSheet.absoluteFill}
          facing={state.facing} flash={state.flash} zoom={state.zoom} mode={state.nativeMode} mute={state.silent}
          mirror={state.facing === 'front'} active={active} videoQuality="1080p" videoBitrate={CAPTURE_LIMITS.videoBitrate}
          autofocus="on" animateShutter
          onCameraReady={() => session.ready(state.generation)}
          onMountError={event => session.mountError(state.generation, event.message)} />}
      </View>
    </GestureDetector>
    <View style={[styles.header, { top: insets.top + 4, left: insets.left + 8, right: insets.right + 8 }]}>
      <StoryIconButton label="Hikâyeyi kapat" icon="close" onPress={close} />
      {capability?.flash && state.nativeMode === 'picture' && <StoryIconButton label={`Flaş: ${state.flash === 'auto' ? 'otomatik' : state.flash === 'on' ? 'açık' : 'kapalı'}`} icon={state.flash === 'off' ? 'flash-off-outline' : 'flash-outline'} disabled={!ready} onPress={session.toggleFlash} />}
    </View>
    {(permission || unavailable) && <View pointerEvents="box-none" style={styles.notice}>
      <Ionicons name={permission ? 'camera-outline' : 'alert-circle-outline'} color={T.foreground} size={32} />
      <Text accessibilityRole="alert" style={styles.noticeText}>{permission ? 'Fotoğraf ve video çekmek için kamera erişimine izin ver.' : state.error || 'Kamera bu cihazda kullanılamıyor.'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={state.status === 'blocked' ? 'Kamera ayarlarını aç' : permission ? 'Kamera erişimine izin ver' : 'Kamerayı yeniden dene'} style={styles.action} onPress={state.status === 'blocked' ? settings : session.requestPermission}><Text style={styles.actionText}>{state.status === 'blocked' ? 'Ayarları aç' : permission ? 'Erişime izin ver' : 'Yeniden dene'}</Text></Pressable>
    </View>}
    {['checking', 'requesting', 'starting', 'processing', 'stopping'].includes(state.status) && <View pointerEvents="none" style={styles.loading}><ActivityIndicator color={T.foreground} /></View>}
    {state.microphoneDenied && <View style={[styles.micNotice, { top: insets.top + 64 }]}>
      <Text accessibilityRole="alert" style={styles.noticeText}>Sesli video için mikrofon erişimi gerekli.</Text>
      <View style={styles.micActions}><Pressable accessibilityRole="button" accessibilityLabel="Sessiz video çek" onPress={session.allowSilentVideo} style={styles.action}><Text style={styles.actionText}>Sessiz video çek</Text></Pressable>
        {state.microphoneBlocked && <Pressable accessibilityRole="button" onPress={settings} style={styles.action}><Text style={styles.actionText}>Ayarları aç</Text></Pressable>}</View>
    </View>}
    {state.error && !unavailable && <Text accessibilityRole="alert" style={[styles.error, { bottom: insets.bottom + 150 }]}>{state.error}</Text>}
    {recording && <View style={[styles.recording, { top: insets.top + 62 }]}><View style={styles.recordingDot} /><Text style={styles.clock}>{Math.floor(state.elapsedMs / 1000)} sn</Text></View>}
    {state.silent && !permission && <View style={[styles.silent, { top: insets.top + 60 }]}><Ionicons name="mic-off-outline" size={18} color={T.foreground} /><Text style={styles.silentText}>Sessiz video</Text></View>}
    <View style={[styles.controls, { bottom: insets.bottom + 38, left: insets.left + 22, right: insets.right + 22 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Galeriyi aç" disabled={!ready} onPress={() => { session.setActive(false); onGallery(); }} style={[styles.gallery, !ready && styles.dim]}>
        {thumbnail && !thumbnail.video && failedThumbnail !== thumbnail.uri ? <Image source={{ uri: thumbnail.uri }} contentFit="cover" style={StyleSheet.absoluteFill} onError={() => setFailedThumbnail(thumbnail.uri)} /> : <Ionicons name={thumbnail?.video ? 'videocam-outline' : 'images-outline'} size={24} color={T.foreground} />}
      </Pressable>
      <Pressable testID="stories-next-shutter" accessibilityRole="button" accessibilityLabel={recording ? 'Video kaydediliyor, bitirmek için bırak' : 'Fotoğraf çek; video için basılı tut'} accessibilityState={{ disabled: !ready && !state.holding }}
        disabled={!ready && !state.holding} delayLongPress={CAPTURE_LIMITS.holdDelayMs}
        onPressIn={session.pressIn} onLongPress={session.longPress} onPressOut={session.pressOut} onPress={session.press}
        onTouchCancel={session.cancelGesture} style={({ pressed }) => [styles.shutter, pressed && styles.pressed, !ready && !state.holding && styles.dim]}>
        <View style={[styles.shutterInner, recording && styles.recordingInner]} /><RecordingRing recording={recording} />
      </Pressable>
      {canFlip ? <StoryIconButton label="Kamerayı çevir" icon="camera-reverse-outline" disabled={!ready} onPress={session.flip} /> : <View style={{ width: 44 }} />}
    </View>
    <Text pointerEvents="none" style={[styles.mode, { bottom: insets.bottom + 8 }]}>HİKÂYE</Text>
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.background }, stage: { position: 'absolute', alignSelf: 'center', overflow: 'hidden' },
  header: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  controls: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gallery: { width: 44, height: 44, borderRadius: 5, borderWidth: 1, borderColor: '#FFFFFFAA', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  shutter: { width: 80, height: 80, borderWidth: 2, borderColor: T.foreground, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 68, height: 68, borderRadius: 34, backgroundColor: T.foreground },
  pressed: { transform: [{ scale: .94 }] }, recordingInner: { width: 32, height: 32, borderRadius: 5 }, dim: { opacity: .35 },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  notice: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 18, paddingHorizontal: 36 },
  noticeText: { color: T.foreground, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }, actionText: { color: T.foreground, fontSize: 14, fontWeight: '600' },
  micNotice: { position: 'absolute', alignSelf: 'center', backgroundColor: '#000000CC', padding: 12 }, micActions: { flexDirection: 'row', justifyContent: 'center' },
  error: { position: 'absolute', left: 24, right: 24, textAlign: 'center', color: T.foreground, fontSize: 13 },
  recording: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6 }, recordingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: T.brand }, clock: { color: T.foreground, fontSize: 13, fontVariant: ['tabular-nums'] },
  silent: { position: 'absolute', left: 20, flexDirection: 'row', alignItems: 'center', gap: 6 }, silentText: { color: T.foreground, fontSize: 12 },
  mode: { position: 'absolute', alignSelf: 'center', color: T.foreground, fontSize: 11, letterSpacing: 1.2, fontWeight: '600' },
});
