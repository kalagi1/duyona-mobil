import * as FileSystem from 'expo-file-system/legacy';
import { centeredTransform } from '../core/composition';
import type { VideoAsset } from '../core/media';
import { exportNative } from '../export/native';
import { MAX_EXPORT_BYTES } from '../export/plan';
import { beginCameraProcessing, completeCameraProcessing, readCapture, type CaptureSession } from '../storage/captures';
import { validateRecipe, type CameraRecipe } from './modes';
const running = new Map<string, Promise<CaptureSession>>();
export function resumeCameraProcessing(session: CaptureSession, ownerId: number, onProgress?: (fraction:number)=>void): Promise<CaptureSession> {
  if (!session.cameraProcessing) return Promise.resolve(session);
  const key = `${ownerId}-${session.id}`, current = running.get(key);
  if (current) return current;
  const job = (async () => {
    const latest = await readCapture(session.id, ownerId);
    if (!latest.cameraProcessing) return latest;
    const recipe = latest.cameraProcessing;
    validateRecipe(recipe);
    const background = latest.composition.background;
    if (background.kind !== 'single' || background.asset.kind !== 'video') throw new Error('İşlenecek kamera videosu bulunamadı.');
    const native = exportNative();
    if (native.cameraEffectsVersion !== 1) throw new Error('Bu çekimi tamamlamak için yeni iOS uygulama derlemesi gerekli. Orijinal kayıt taslakta korunuyor.');
    const jobId=`camera-${session.id}`;
    const progress=native.addListener?.('progress',event=>{if(event.jobId===jobId&&Number.isFinite(event.fraction))onProgress?.(Math.max(0,Math.min(1,event.fraction)));});
    let result: Awaited<ReturnType<typeof native.exportAsync>> | undefined;
    try {
      result = await native.exportAsync(JSON.stringify({ jobId, mime: 'video/mp4', sourceUri: background.asset.uri,
        transform: centeredTransform(), muted: recipe.mode === 'boomerang', originalVolume: 1, durationMs: background.asset.durationMs,
        maxBytes: MAX_EXPORT_BYTES, layers: [], cameraEffect: recipe }));
      const expected = recipe.mode === 'boomerang' ? (Math.max(2, Math.floor(Math.min(2000, background.asset.durationMs) / 1000 * 30)) * 2 - 2) / 30 * 1000 : background.asset.durationMs / recipe.speed;
      if (result.mime !== 'video/mp4' || !result.uri.startsWith('file:///') || result.width !== 1080 || result.height !== 1920 || !Number.isFinite(result.durationMs) || Math.abs(result.durationMs! - expected) > 150 || result.bytes <= 0 || result.bytes > MAX_EXPORT_BYTES || !Number.isFinite(result.frameRate) || Math.abs(result.frameRate! - 30) > .1 || recipe.mode === 'boomerang' && result.hasAudio !== false || recipe.mode === 'video' && result.hasAudio !== background.asset.hasAudio) throw new Error('İşlenen videonun süre, kare hızı veya ses doğrulaması başarısız.');
      const asset: VideoAsset = { ...background.asset, uri: result.uri, width: result.width, height: result.height, durationMs: result.durationMs!, hasAudio: result.hasAudio === true };
      await completeCameraProcessing(session.id, asset, ownerId);
      return await readCapture(session.id, ownerId);
    } finally {
      progress?.remove();
      // The manifest owns a durable copy before encoder temporaries are removed.
      if (result) for (const uri of [result.uri, result.coverUri]) if (uri) await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    }
  })();
  running.set(key, job);
  void job.finally(() => { if (running.get(key) === job) running.delete(key); }).catch(() => {});
  return job;
}
export async function processCameraCapture(asset: VideoAsset, recipe: CameraRecipe, ownerId: number, recoveryId?: string, onRecovery?: (id: string) => void, onProgress?: (fraction:number)=>void): Promise<string> {
  const session = recoveryId ? await readCapture(recoveryId, ownerId) : await beginCameraProcessing(asset, recipe, ownerId);
  onRecovery?.(session.id);
  return (await resumeCameraProcessing(session, ownerId, onProgress)).id;
}
