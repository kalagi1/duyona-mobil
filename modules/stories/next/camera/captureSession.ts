import { CAPTURE_LIMITS } from './config';
import { cameraPermissionState } from './permissions';
import type { CapturePermissions } from './permissions';
import type { CameraMediaAdapter, RawCapture } from '../media/cameraMediaAdapter';
import type { CaptureFileStore } from '../media/captureFiles';
import type { StoryDocument } from '../core/types';
import type { CaptureCapabilities } from './capabilities';
import { captureErrorName, traceCamera } from './diagnostics';

export interface CaptureCamera {
  takePictureAsync(options: { quality: number; exif: boolean; skipProcessing: boolean }): Promise<RawCapture>;
  recordAsync(options: { maxDuration: number; maxFileSize: number; codec: 'avc1' }): Promise<RawCapture | undefined>;
  stopRecording(): void;
}
export type CaptureStatus = 'suspended' | 'checking' | 'required' | 'denied' | 'blocked' | 'requesting' | 'unavailable' | 'starting' | 'ready' | 'preparing-video' | 'capturing' | 'recording' | 'stopping' | 'processing' | 'captured' | 'error';
export interface CaptureState {
  status: CaptureStatus;
  generation: number;
  facing: 'front' | 'back';
  flash: 'off' | 'auto' | 'on';
  nativeMode: 'picture' | 'video';
  zoom: number;
  silent: boolean;
  microphoneDenied: boolean;
  microphoneBlocked: boolean;
  elapsedMs: number;
  holding: boolean;
  capabilities: CaptureCapabilities | null;
  error: string | null;
}
interface Dependencies {
  camera(): CaptureCamera | null;
  permissions: CapturePermissions;
  media: CameraMediaAdapter;
  files: Pick<CaptureFileStore, 'remove' | 'releaseCameraSource'>;
  onCapture(document: StoryDocument): void;
  videoAvailable: boolean;
  capabilities(): Promise<CaptureCapabilities | null>;
  now?: () => number;
}

/** Native handles/permissions/files are ports. Only one outstanding native capture. */
export function createCaptureSession(deps: Dependencies) {
  let state: CaptureState = { status: 'suspended', generation: 0, facing: 'back', flash: 'off', nativeMode: 'picture', zoom: 0, silent: false, microphoneDenied: false, microphoneBlocked: false, elapsedMs: 0, holding: false, capabilities: null, error: null };
  let active = false, operation = 0, nativeBusy = false, stopped = false;
  let recordingCamera: CaptureCamera | null = null, abort: AbortController | null = null;
  let intent: { token: number; approved: boolean } | null = null;
  let gesture = { down: false, long: false, cancelled: true };
  let pinchStartZoom = 0, lastZoomUpdate = 0;
  let timer: ReturnType<typeof setTimeout> | null = null, deadline: ReturnType<typeof setTimeout> | null = null;
  let tick: ReturnType<typeof setInterval> | null = null;
  let captureDeadline: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>(), now = deps.now || (() => performance.now());
  const emit = (patch: Partial<CaptureState>) => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
  const valid = (token: number) => active && operation === token;
  const clearReadyTimer = () => { if (timer) clearTimeout(timer); timer = null; };
  const clearRecordingTimers = () => { if (tick) clearInterval(tick); if (deadline) clearTimeout(deadline); if (captureDeadline) clearTimeout(captureDeadline); tick = deadline = captureDeadline = null; };
  const stopNative = () => {
    if (!recordingCamera || stopped) return;
    stopped = true;
    try { recordingCamera.stopRecording(); traceCamera('capture.video.stopped'); }
    catch (error) { traceCamera('capture.video.stop.failed', { errorName: captureErrorName(error) }); }
  };
  const invalidate = () => { operation++; intent = null; gesture.down = false; abort?.abort(); abort = null; clearReadyTimer(); clearRecordingTimers(); stopNative(); };
  const configure = (mode: 'picture' | 'video' = 'picture') => {
    clearReadyTimer();
    emit({ status: 'starting', nativeMode: mode, generation: state.generation + 1, elapsedMs: 0, error: null });
    const generation = state.generation;
    timer = setTimeout(() => { if (active && generation === state.generation && state.status === 'starting') fail(new Error('Kamera hazırlanamadı. Yeniden dene.')); }, CAPTURE_LIMITS.readyTimeoutMs);
  };
  const fail = (error: unknown) => {
    traceCamera('camera.failed', { status: state.status, mode: state.nativeMode, errorName: captureErrorName(error) });
    invalidate();
    emit({ status: active ? 'error' : 'suspended', error: error instanceof Error ? error.message : 'Çekim tamamlanamadı. Yeniden dene.' });
  };
  const refresh = async (request: boolean) => {
    const token = ++operation;
    emit({ status: request ? 'requesting' : 'checking', error: null });
    try {
      const permission = await deps.permissions.camera(request);
      if (!valid(token)) return;
      const status = cameraPermissionState(permission);
      traceCamera(`camera.permission.${status}`, { granted: permission.granted, canAskAgain: permission.canAskAgain });
      if (status !== 'granted') { emit({ status }); return; }
      const available = await deps.permissions.available();
      if (!valid(token)) return;
      const capabilities = available ? await deps.capabilities() : null;
      if (!valid(token)) return;
      const facing = capabilities && !capabilities[state.facing].available ? (state.facing === 'back' ? 'front' : 'back') : state.facing;
      emit({ capabilities, facing });
      if (!available || (capabilities && !capabilities.front.available && !capabilities.back.available)) emit({ status: 'unavailable' });
      else if (!nativeBusy) configure();
      else emit({ status: 'suspended' });
    } catch (error) { if (valid(token)) fail(error); }
  };
  const finish = async (raw: RawCapture | undefined, kind: 'image' | 'video', token: number) => {
    if (!raw?.uri) { if (valid(token)) fail(new Error('Kamera dosya oluşturamadı. Yeniden çek.')); return; }
    if (!valid(token)) { await deps.files.releaseCameraSource(raw.uri).catch(() => {}); return; }
    emit({ status: 'processing' });
    const controller = new AbortController(); abort = controller;
    try {
      const document = await deps.media.prepare(raw, kind, { facing: state.facing, silent: state.silent, signal: controller.signal });
      if (!valid(token)) { await deps.files.remove(document.media.uri).catch(() => {}); return; }
      traceCamera(`capture.${kind === 'image' ? 'photo' : 'video'}.completed`, { kind, width: document.media.width, height: document.media.height });
      emit({ status: 'captured' }); deps.onCapture(document);
    } catch (error) { traceCamera(`capture.${kind === 'image' ? 'photo' : 'video'}.failed`, { stage: 'processing', errorName: captureErrorName(error) }); if (valid(token)) fail(error); }
    finally { if (abort === controller) abort = null; }
  };
  const settledNative = (token: number) => {
    nativeBusy = false; recordingCamera = null;
    if (active && token !== operation && state.status === 'suspended') void refresh(false);
  };
  const photo = async () => {
    const camera = deps.camera();
    if (!active || nativeBusy || state.status !== 'ready' || state.nativeMode !== 'picture' || !camera) {
      traceCamera('capture.photo.rejected', { active, status: state.status, mode: state.nativeMode, hasRef: !!camera });
      if (active && state.status === 'ready' && !camera) fail(new Error('Kamera bağlantısı hazır değil. Yeniden dene.'));
      return;
    }
    nativeBusy = true; const token = ++operation;
    emit({ status: 'capturing', error: null });
    traceCamera('capture.photo.started', { mode: state.nativeMode, hasRef: !!camera });
    captureDeadline = setTimeout(() => { if (valid(token)) fail(new Error('Fotoğraf tamamlanamadı. Kamerayı kapatıp yeniden aç.')); }, CAPTURE_LIMITS.photoTimeoutMs);
    try {
      const raw = await camera.takePictureAsync({ quality: CAPTURE_LIMITS.photoQuality, exif: true, skipProcessing: false });
      traceCamera('capture.photo.native-completed', { hasUri: !!raw?.uri, width: raw?.width, height: raw?.height });
      clearRecordingTimers(); settledNative(token); await finish(raw, 'image', token);
    } catch (error) { traceCamera('capture.photo.failed', { stage: 'native', errorName: captureErrorName(error) }); clearRecordingTimers(); settledNative(token); if (valid(token)) fail(error); }
  };
  const record = async () => {
    const pending = intent;
    if (!pending?.approved || !valid(pending.token) || !gesture.down || nativeBusy || state.nativeMode !== 'video' || state.status !== 'ready') return;
    const camera = deps.camera(); if (!camera) return;
    intent = null; nativeBusy = true; recordingCamera = camera; stopped = false;
    const token = pending.token, startedAt = now();
    emit({ status: 'recording', elapsedMs: 0, error: null });
    traceCamera('capture.video.started', { mode: state.nativeMode, hasRef: !!camera });
    tick = setInterval(() => { if (valid(token)) emit({ elapsedMs: Math.min(CAPTURE_LIMITS.maxDurationSeconds * 1000, now() - startedAt) }); }, 250);
    deadline = setTimeout(() => api.stop(), CAPTURE_LIMITS.maxDurationSeconds * 1000);
    try {
      const raw = await camera.recordAsync({ maxDuration: CAPTURE_LIMITS.maxDurationSeconds, maxFileSize: CAPTURE_LIMITS.maxCaptureBytes, codec: 'avc1' });
      traceCamera('capture.video.native-completed', { hasUri: !!raw?.uri });
      clearRecordingTimers(); settledNative(token); await finish(raw, 'video', token);
    } catch (error) { traceCamera('capture.video.failed', { stage: 'native', errorName: captureErrorName(error) }); clearRecordingTimers(); settledNative(token); if (valid(token)) fail(error); }
  };
  const beginVideo = async () => {
    if (!active || state.status !== 'ready' || !gesture.down || nativeBusy) return;
    if (!deps.videoAvailable) { emit({ error: 'Video için güncel Duyona development build gerekli.' }); return; }
    const token = ++operation; intent = { token, approved: false };
    emit({ status: 'preparing-video', error: null });
    try {
      if (!state.silent) {
        const current = await deps.permissions.microphone(false);
        if (!valid(token) || !intent || !gesture.down) return;
        const permission = current.granted || !current.canAskAgain ? current : await deps.permissions.microphone(true);
        if (!valid(token) || !intent || !gesture.down) return;
        if (!permission.granted) {
          intent = null; emit({ status: 'ready', microphoneDenied: true, microphoneBlocked: !permission.canAskAgain }); return;
        }
      }
      if (!valid(token) || !intent || !gesture.down) return;
      intent.approved = true; configure('video');
    } catch (error) { if (valid(token)) fail(error); }
  };
  const api = {
    getSnapshot: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    setActive(value: boolean) {
      if (active === value) return;
      active = value;
      if (!value) { invalidate(); emit({ status: 'suspended', holding: false }); }
      else void refresh(false);
    },
    requestPermission() {
      if (active && nativeBusy) { emit({ status: 'error', error: 'Kamera işlemi henüz sonlanmadı. Kamerayı kapatıp yeniden aç.' }); return; }
      if (active && ['required', 'denied', 'blocked', 'error', 'unavailable'].includes(state.status)) void refresh(state.status !== 'blocked');
    },
    ready(generation: number) {
      traceCamera('camera.ready', { generation, hasRef: !!deps.camera(), mode: state.nativeMode, accepted: active && generation === state.generation && state.status === 'starting' });
      if (!active || generation !== state.generation || state.status !== 'starting') return;
      clearReadyTimer(); emit({ status: 'ready' });
      if (intent?.approved && gesture.down) void record();
    },
    mountError(generation: number, message: string) { if (active && generation === state.generation) fail(new Error(message || 'Kamera açılamadı. Başka bir uygulama kullanıyor olabilir.')); },
    flip() { const facing = state.facing === 'back' ? 'front' : 'back'; if (active && state.status === 'ready' && !nativeBusy && state.capabilities?.[facing].available) { operation++; emit({ facing, flash: 'off', zoom: 0 }); configure(); } },
    toggleFlash() { if (active && state.status === 'ready' && state.capabilities?.[state.facing].flash && state.nativeMode === 'picture') emit({ flash: state.flash === 'off' ? 'auto' : state.flash === 'auto' ? 'on' : 'off' }); },
    zoom(value: number) { if (active && state.capabilities?.[state.facing].zoom && ['ready', 'recording'].includes(state.status) && Number.isFinite(value)) emit({ zoom: Math.max(0, Math.min(1, value)) }); },
    beginZoom() { pinchStartZoom = state.zoom; lastZoomUpdate = 0; },
    pinchZoom(scale: number) { const at = now(); if (at - lastZoomUpdate >= 32 && Number.isFinite(scale)) { lastZoomUpdate = at; api.zoom(pinchStartZoom + Math.log(Math.max(.1, scale)) * .25); } },
    allowSilentVideo() { if (active && state.status === 'ready' && state.microphoneDenied) emit({ silent: true, microphoneDenied: false, error: null }); },
    pressIn() { traceCamera('capture.press', { active, status: state.status, mode: state.nativeMode, hasRef: !!deps.camera() }); gesture = { down: active && state.status === 'ready', long: false, cancelled: false }; emit({ holding: gesture.down }); },
    longPress() { if (gesture.down) { gesture.long = true; void beginVideo(); } },
    pressOut() {
      gesture.down = false;
      emit({ holding: false });
      if (!gesture.long) return;
      if (intent) { operation++; intent = null; configure(); }
      else api.stop();
    },
    press() { if (!gesture.long && !gesture.cancelled) { gesture.cancelled = true; void photo(); } },
    cancelGesture() { gesture.cancelled = true; gesture.down = false; emit({ holding: false }); if (intent) { operation++; intent = null; configure(); } else api.stop(); },
    stop() { if (state.status === 'recording') {
      emit({ status: 'stopping' }); stopNative();
      const token = operation;
      captureDeadline = setTimeout(() => { if (valid(token) && state.status === 'stopping') fail(new Error('Video tamamlanamadı. Kamerayı kapatıp yeniden aç.')); }, CAPTURE_LIMITS.finalizationTimeoutMs);
    } },
  };
  return api;
}
export type CaptureSession = ReturnType<typeof createCaptureSession>;
