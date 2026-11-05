import { centeredTransform, createStoryDocument } from '../core/document';
import { storyCoverCrop } from '../core/framing';
import { CAPTURE_LIMITS, captureId } from '../camera/config';
import type { CaptureFileStore } from './captureFiles';
import { assertCaptureActive, captureErrorName, traceCamera } from '../camera/diagnostics';
export interface RawCapture { uri: string; width?: number; height?: number; format?: string; exif?: { Orientation?: number }; codec?: string }
export interface VideoMetadata { width: number; height: number; durationMs: number; hasAudio: boolean; codec: string; rotation?: number }
export interface CaptureMetadataReader {
  photo(uri: string, signal: AbortSignal): Promise<{ width: number; height: number; mime: string }>;
  video(uri: string, signal: AbortSignal): Promise<VideoMetadata>;
}
export function createCameraMediaAdapter(store: CaptureFileStore, reader: CaptureMetadataReader) {
  return {
    async prepare(raw: RawCapture, kind: 'image' | 'video', options: { facing: 'front' | 'back'; silent: boolean; signal: AbortSignal }) {
      const id = captureId(), extension = kind === 'image' ? raw.format === 'png' ? 'png' : 'jpg' : /\.mov$/i.test(raw.uri) ? 'mov' : 'mp4';
      const saved = await store.adopt(raw.uri, id, extension);
      try {
        assertCaptureActive(options.signal);
        traceCamera('capture.metadata.started', { kind });
        const video = kind === 'video' ? await reader.video(saved.uri, options.signal) : null;
        const photo = kind === 'image' ? await reader.photo(saved.uri, options.signal) : null;
        assertCaptureActive(options.signal);
        const width = (video || photo)!.width, height = (video || photo)!.height;
        if (![width, height].every(n => Number.isFinite(n) && n > 0)) throw new Error('Medya boyutları okunamadı.');
        if (video && (!Number.isFinite(video.durationMs) || video.durationMs < 100 || video.durationMs > (CAPTURE_LIMITS.maxDurationSeconds + 1) * 1000 || typeof video.hasAudio !== 'boolean' || typeof video.codec !== 'string' || !video.codec)) throw new Error('Video bilgisi geçersiz. Yeniden çek.');
        if (video && options.silent && video.hasAudio) throw new Error('Sessiz kayıt doğrulanamadı.');
        const mime = photo?.mime || (extension === 'mov' ? 'video/quicktime' : 'video/mp4');
        const document = createStoryDocument(id, {
          id, uri: saved.uri, kind, source: 'camera', width, height,
          durationMs: video?.durationMs || 0, muted: !video?.hasAudio,
          fit: 'cover', trim: { start: 0, end: 1 }, transform: centeredTransform(),
          capture: { bytes: saved.bytes, mime, mimeVerified: kind === 'image', codec: video?.codec,
            orientation: height === width ? 'square' : height > width ? 'portrait' : 'landscape',
            exifOrientation: raw.exif?.Orientation, rotationDegrees: video?.rotation, hasAudio: video?.hasAudio || false,
            facing: options.facing, mirrored: options.facing === 'front',
            temporary: { ownerId: store.ownerId, storage: 'app-cache', createdAt: new Date().toISOString() },
            framing: { aspectRatio: 9 / 16, crop: storyCoverCrop(width, height) },
          },
        });
        traceCamera('capture.file.validated', { kind, bytes: saved.bytes, width, height, durationMs: video?.durationMs || 0 });
        return document;
      } catch (error) { traceCamera('capture.metadata.failed', { kind, errorName: captureErrorName(error) }); await store.remove(saved.uri).catch(() => {}); throw error; }
    },
  };
}
export type CameraMediaAdapter = ReturnType<typeof createCameraMediaAdapter>;
