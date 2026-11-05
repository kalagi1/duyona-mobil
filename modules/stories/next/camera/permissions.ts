export interface PermissionValue { readonly granted: boolean; readonly canAskAgain: boolean; readonly status: string }
export type CameraPermissionState = 'granted' | 'required' | 'denied' | 'blocked';
export function cameraPermissionState(value: PermissionValue): CameraPermissionState {
  if (value.granted) return 'granted';
  if (!value.canAskAgain) return 'blocked';
  return value.status === 'undetermined' ? 'required' : 'denied';
}
export interface CapturePermissions {
  camera(request: boolean): Promise<PermissionValue>;
  microphone(request: boolean): Promise<PermissionValue>;
  available(): Promise<boolean>;
}
