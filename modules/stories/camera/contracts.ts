import type { PhotoAsset, VideoAsset } from '../core/media';
export type CameraAccess = 'unknown' | 'granted' | 'denied' | 'blocked';
export type CameraSettings = Readonly<{ facing: 'front' | 'back'; flash: 'off' | 'on' | 'auto' }>;
export type CaptureState = Readonly<{
  status: 'idle' | 'photo' | 'recording' | 'saving' | 'error';
  error: string | null;
  hasPendingMedia: boolean;
}>;
export type CaptureResult = PhotoAsset | VideoAsset;
// The Expo Camera controller permits one capture at a time. Late completion
// after unmount still preserves media, but must never navigate or update UI.
// Tap takes a photo; hold begins real recording. Release stops it. Microphone
// permission is requested for video, never preemptively on app startup.
