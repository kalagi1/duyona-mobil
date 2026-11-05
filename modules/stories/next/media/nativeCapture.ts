import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import { requireOptionalNativeModule } from 'expo';
import { createVideoPlayer } from 'expo-video';
import { CAPTURE_LIMITS, captureId } from '../camera/config';
import { createCaptureFileStore } from './captureFiles';
import { createCameraMediaAdapter } from './cameraMediaAdapter';
import type { VideoMetadata } from './cameraMediaAdapter';
import type { CaptureCapabilities } from '../camera/capabilities';
import { captureErrorName, traceCamera } from '../camera/diagnostics';

// Existing platform media infrastructure only; no legacy camera/export JS imports.
const probe = requireOptionalNativeModule<{ probe(uri: string): Promise<VideoMetadata>; getCaptureCapabilities?: () => Promise<CaptureCapabilities> }>('DuyonaStoryVideo');
export const videoMetadataAvailable = typeof probe?.probe === 'function' || typeof createVideoPlayer === 'function';
export async function captureCapabilities(iPhone = false): Promise<CaptureCapabilities | null> {
  // Existing iPhone builds already support facing and photo flash through Expo.
  // Do not require the newly added optional bridge just to use those controls.
  const basic = iPhone ? { front: { available: true, flash: false, zoom: false }, back: { available: true, flash: true, zoom: false } } : null;
  if (!probe?.getCaptureCapabilities) return basic;
  const controller = new AbortController();
  try {
    const value = await cancellable(probe.getCaptureCapabilities(), controller.signal);
    return ['front', 'back'].every(key => {
      const side = value[key as 'front' | 'back'];
      return side && ['available', 'flash', 'zoom'].every(field => typeof side[field as keyof typeof side] === 'boolean');
    }) ? value : basic;
  } catch (error) { traceCamera('camera.capabilities.failed', { errorName: captureErrorName(error), fallback: !!basic }); return basic; }
}
function cancellable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => { clearTimeout(timeout); signal.removeEventListener('abort', abort); };
    const complete = (callback: () => void) => { if (!settled) { settled = true; cleanup(); callback(); } };
    const abort = () => complete(() => reject(new Error('Medya işlemi iptal edildi.')));
    const timeout = setTimeout(() => complete(() => reject(new Error('Medya bilgisi okunamadı. Yeniden çek.'))), CAPTURE_LIMITS.metadataTimeoutMs);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    work.then(value => complete(() => resolve(value)), error => complete(() => reject(error)));
  });
}
/** Expo Video is already in the existing development client. No custom probe required. */
function readVideoWithPlayer(uri: string, signal: AbortSignal): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    const player = createVideoPlayer(null);
    player.muted = true;
    let finished = false, inspecting = false;
    const subscriptions: { remove(): void }[] = [];
    const cleanup = () => {
      clearTimeout(timeout); signal.removeEventListener('abort', onAbort);
      subscriptions.forEach(sub => sub.remove()); player.release();
    };
    const finish = (value: VideoMetadata | Error) => {
      if (finished) return;
      finished = true;
      cleanup();
      if (value instanceof Error) reject(value); else resolve(value);
    };
    const onAbort = () => finish(new Error('Video incelemesi iptal edildi.'));
    const timeout = setTimeout(() => finish(new Error('Video bilgisi okunamadı. Yeniden çek.')), CAPTURE_LIMITS.metadataTimeoutMs);
    const inspect = async () => {
      if (finished || inspecting || player.status !== 'readyToPlay') return;
      const track = player.availableVideoTracks[0] || player.videoTrack;
      if (!track?.size?.width || !track.size.height || !(player.duration > 0)) return;
      inspecting = true;
      let frames: Awaited<ReturnType<typeof player.generateThumbnailsAsync>> = [];
      try {
        // Native thumbnail generation applies the source orientation. Track sizes
        // alone on iOS are encoded naturalSize and can be rotated 90 degrees.
        frames = await player.generateThumbnailsAsync([0]);
        if (finished) return;
        const frame = frames[0];
        if (!frame?.width || !frame.height) throw new Error('Video yönü okunamadı.');
        const ratio = frame.width / frame.height, natural = track.size.width / track.size.height;
        const rotated = Math.abs(ratio - 1 / natural) < Math.abs(ratio - natural);
        const width = rotated ? track.size.height : track.size.width;
        const height = rotated ? track.size.width : track.size.height;
        const value = { width, height, durationMs: Math.round(player.duration * 1000), hasAudio: player.availableAudioTracks.length > 0, codec: track.mimeType || 'unknown' };
        traceCamera('capture.video.inspected', { fallback: true, width, height, durationMs: value.durationMs });
        finish(value);
      } catch (error) { finish(error instanceof Error ? error : new Error('Video açılamadı.')); }
      finally { frames.forEach(frame => frame.release()); }
    };
    subscriptions.push(player.addListener('statusChange', event => { if (event.status === 'error') finish(new Error('Video dosyası oynatılamadı.')); else void inspect(); }));
    subscriptions.push(player.addListener('sourceLoad', () => { void inspect(); }));
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) { onAbort(); return; }
    void player.replaceAsync(uri).then(() => inspect()).catch(error => finish(error instanceof Error ? error : new Error('Video açılamadı.')));
  });
}
export function createNativeCaptureRuntime() {
  traceCamera('camera.native.contract', { probeAvailable: typeof probe?.probe === 'function', capabilitiesAvailable: typeof probe?.getCaptureCapabilities === 'function', fallback: typeof probe?.probe !== 'function' });
  const store = createCaptureFileStore(FileSystem, captureId());
  const adapter = createCameraMediaAdapter(store, {
    async photo(uri, signal) {
      const header = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64, position: 0, length: 32 });
      const mime = header.startsWith('/9j/') ? 'image/jpeg' : header.startsWith('iVBORw0KGgo') ? 'image/png' : null;
      if (!mime) throw new Error('Fotoğraf dosyası geçersiz.');
      const image = await cancellable(Image.loadAsync(uri).then(ref => {
        // Return only metadata and release the decoded bitmap even after cancellation.
        try { return { width: ref.width, height: ref.height, mime }; } finally { ref.release(); }
      }), signal);
      return image;
    },
    async video(uri, signal) {
      if (probe?.probe) {
        try { return await cancellable(probe.probe(uri), signal); }
        catch (error) {
          if (signal.aborted) throw error;
          traceCamera('capture.video.native-probe.failed', { errorName: captureErrorName(error), fallback: true });
        }
      }
      return readVideoWithPlayer(uri, signal);
    },
  });
  let leases = 0, generation = 0;
  return { store, adapter, retain() { leases++; generation++; return () => {
    leases--; const token = ++generation;
    void Promise.resolve().then(() => { if (!leases && token === generation) return store.close().catch(() => {}); });
  }; } };
}
