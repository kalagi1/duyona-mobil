import type { PhotoAsset, VideoAsset } from '../core/media';
export type CameraAccess = 'unknown' | 'granted' | 'denied' | 'blocked';
export type CameraSettings = Readonly<{ facing: 'front' | 'back'; flash: 'off' | 'on' | 'auto' }>;
export type CaptureState =
  | { status: 'idle' }
  | { status: 'taking-photo'; operationId: string }
  | { status: 'recording'; operationId: string; startedAtMs: number }
  | { status: 'stopping'; operationId: string }
  | { status: 'failed'; message: string };
export type CaptureResult = PhotoAsset | VideoAsset;
// Future Expo Camera controller owns the mounted ref and operationId. Only one
// capture can run at a time; late completion after blur/unmount is discarded.
// Tap takes a photo; hold begins real recording. Release stops it. Microphone
// permission is requested for video, never preemptively on app startup.
