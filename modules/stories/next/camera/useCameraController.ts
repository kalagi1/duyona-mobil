import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { Camera, CameraView } from 'expo-camera';
import { useStoryFocused } from '../navigation/useStoryFocused';
import { createCaptureSession } from './captureSession';
import { captureCapabilities, videoMetadataAvailable } from '../media/nativeCapture';
import type { createNativeCaptureRuntime } from '../media/nativeCapture';
import type { StoryDocument } from '../core/types';
import { traceCamera } from './diagnostics';

export function useCameraController(runtime: ReturnType<typeof createNativeCaptureRuntime>, onCapture: (document: StoryDocument) => void, enabled: boolean) {
  const camera = useRef<CameraView | null>(null), focused = useStoryFocused();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [session] = useState(() => createCaptureSession({
    camera: () => camera.current, media: runtime.adapter, files: runtime.store, onCapture,
    videoAvailable: videoMetadataAvailable,
    capabilities: () => captureCapabilities(Platform.OS === 'ios' && !Platform.isPad),
    permissions: {
      camera: request => request ? Camera.requestCameraPermissionsAsync() : Camera.getCameraPermissionsAsync(),
      microphone: request => request ? Camera.requestMicrophonePermissionsAsync() : Camera.getMicrophonePermissionsAsync(),
      // isAvailableAsync is web-only in expo-camera. Native hardware is checked
      // by captureCapabilities and CameraView's onMountError instead.
      available: async () => Platform.OS === 'ios' || Platform.OS === 'android',
    },
  }));
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const active = enabled && focused && foreground;
  useEffect(() => { session.setActive(active); return () => session.setActive(false); }, [active, session]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', value => {
      if (value !== 'active') session.setActive(false);
      setForeground(value === 'active');
    });
    return () => sub.remove();
  }, [session]);
  const mountCamera = active && ['starting', 'ready', 'preparing-video', 'capturing', 'recording', 'stopping'].includes(state.status);
  useEffect(() => {
    if (!mountCamera) return;
    traceCamera('camera.mounted', { generation: state.generation, mode: state.nativeMode });
    return () => traceCamera('camera.unmounted', { generation: state.generation, mode: state.nativeMode });
  }, [mountCamera, state.generation, state.nativeMode]);
  return { camera, session, state, active, mountCamera };
}
