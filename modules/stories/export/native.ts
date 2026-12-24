import { requireOptionalNativeModule } from 'expo';
import type { ExportedFile } from './contracts';
type Result = Omit<ExportedFile, 'compositionId' | 'revision'> & { coverUri?: string; hasAudio?: boolean; codec?: string; audioCodec?: string; frameRate?: number };
export type CameraPhotoEffect = 'enhance' | 'low-light' | 'portrait';
export type PhotoCameraCapabilities = { focus: boolean; exposure: boolean; portrait: boolean };
type ProcessedPhoto = { uri: string; width: number; height: number };
type ExportNative = {
  videoExportVersion?: number;
  personalStickerAvailable?: boolean;
  createPersonalStickerAsync?: (uri: string) => Promise<ProcessedPhoto>;
  photoCameraCapabilitiesAsync?: (tag: number) => Promise<PhotoCameraCapabilities>;
  focusStoryCameraAsync?: (tag: number, x: number, y: number) => Promise<void>;
  exposeStoryCameraAsync?: (tag: number, bias: number) => Promise<number>;
  applyStoryPhotoEffectAsync?: (uri: string, effect: CameraPhotoEffect) => Promise<ProcessedPhoto>;
 layerAnimationVersion?: number; clipEditingVersion?: number; assembleClipsAsync: (json: string) => Promise<Result>; captionsVersion?:number; captionLanguagesAsync:()=>Promise<string[]>; transcribeAsync:(uri:string,locale:string,consented:boolean,automatic:boolean)=>Promise<{language:string;cues:{id:string;text:string;startMs:number;endMs:number}[];empty:boolean}>;cancelTranscription:()=>void; cameraEffectsVersion?: number; cameraCapabilitiesAsync?: () => Promise<unknown>; audioVersion?: number; inspectAudioAsync: (uri: string) => Promise<{ durationMs: number; waveform: number[]; title: string; artist: string }>;  filtersVersion?: number; filterVideoThumbnailAsync: (uri: string) => Promise<string>; filterPhotoAsync: (uri: string, json: string) => Promise<string>; exportAsync: (plan: string) => Promise<Result>; cancel: (id: string) => void; inspectAsync: (uri: string) => Promise<Result>; saveToLibraryAsync: (uri: string) => Promise<string>; addListener: (event: 'progress', listener: (value: { jobId: string; fraction: number }) => void) => { remove: () => void } };
// Android kodlayicisi yeni magaza surumuyle gelir; onceki surumlerde bu modul hic yoktur.
export function videoExportAvailable(): boolean {
  return requireOptionalNativeModule<ExportNative>('StoryMediaExport')?.videoExportVersion === 1;
}
// Expo asil nedenin onune "Call to function ... has been rejected" ekler; kullaniciya yalniz neden gosterilir.
export function nativeError(error: unknown): unknown {
  const reason = error instanceof Error ? error.message.split('Caused by: ') : [];
  return reason.length > 1 ? new Error(reason[reason.length - 1].trim()) : error;
}
export function exportNative() {
  const native = requireOptionalNativeModule<ExportNative>('StoryMediaExport');
  if (!native) throw new Error('Medya export bu uygulama derlemesinde kullanılamıyor. Uygulamanın güncel sürümünü yükle.');
  return native;
}
