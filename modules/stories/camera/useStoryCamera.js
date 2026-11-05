import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, BackHandler, Linking } from 'react-native';
import { Camera } from 'expo-camera';
import * as FileSystem from 'expo-file-system/legacy';
import { useIsFocused } from '../../../app/src/lib/safeNavigation';
import { createStoryCameraSession } from './cameraSession';

export default function useStoryCamera({ onCapture, onClose, onGallery }) {
  const camera = useRef(null), callbacks = useRef({ onCapture, onClose, onGallery });
  const leaving = useRef(false);
  const mounted = useRef(false), permissionGeneration = useRef(0);
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [permission, setPermission] = useState(null);
  const [microphone, setMicrophone] = useState(null);
  const [permissionError, setPermissionError] = useState('');
  useEffect(() => { callbacks.current = { onCapture, onClose, onGallery }; }, [onCapture, onClose, onGallery]);
  // eslint-disable-next-line react-hooks/refs -- The session factory stores these callbacks; it never invokes native refs during render.
  const [session] = useState(() => createStoryCameraSession({
    getCamera: () => camera.current,
    onCapture: asset => callbacks.current.onCapture(asset),
    removeFile: uri => FileSystem.deleteAsync(uri, { idempotent: true }),
    ensureMicrophone: async ({ isCurrent }) => {
      let result = await Camera.getMicrophonePermissionsAsync();
      if (!mounted.current || !isCurrent()) return false;
      if (!result.granted && result.canAskAgain) result = await Camera.requestMicrophonePermissionsAsync();
      if (mounted.current) setMicrophone(result);
      if (!result.granted) {
        const error = new Error(result.canAskAgain ? 'Video için mikrofon erişimine izin ver. Fotoğraf çekmeye devam edebilirsin.' : 'Video için Ayarlar’dan Duyona mikrofon iznini aç. Fotoğraf çekmeye devam edebilirsin.');
        error.code = 'MICROPHONE_DENIED'; throw error;
      }
      return true;
    },
  }));
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const refreshPermission = useCallback(async (request = false) => {
    const generation = ++permissionGeneration.current;
    setPermissionError('');
    try {
      let result = await Camera.getCameraPermissionsAsync();
      if (!mounted.current || generation !== permissionGeneration.current) return;
      if (request && !result.granted && result.canAskAgain) result = await Camera.requestCameraPermissionsAsync();
      if (!mounted.current || generation !== permissionGeneration.current) return;
      setPermission(result);
      if (!result.granted) session.setActive(false);
    } catch {
      if (mounted.current && generation === permissionGeneration.current) {
        setPermission(null); session.setActive(false);
        setPermissionError('Kamera izni kontrol edilemedi. Tekrar deneyebilirsin.');
      }
    }
  }, [session]);
  useEffect(() => {
    mounted.current = true;
    void Promise.resolve().then(() => { if (mounted.current) return refreshPermission(); });
    const subscription = AppState.addEventListener('change', value => {
      setForeground(value === 'active');
      // Stop immediately, before React commits removal of the native view.
      if (value !== 'active') session.setActive(false);
      else void refreshPermission();
    });
    return () => { mounted.current = false; subscription.remove(); session.setActive(false); };
  }, [refreshPermission, session]);
  useEffect(() => {
    session.setActive(!!permission?.granted && foreground && focused);
    return () => session.setActive(false);
  }, [session, permission, foreground, focused]);
  useEffect(() => () => {
    // Strict Mode replays effects; only a real unmount disposes the store.
    void Promise.resolve().then(() => { if (!mounted.current) session.dispose(); });
  }, [session]);
  const leave = useCallback(destination => {
    if (leaving.current) return;
    leaving.current = true;
    session.setActive(false);
    if (destination === 'gallery') callbacks.current.onGallery(); else callbacks.current.onClose();
  }, [session]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { leave('close'); return true; });
    return () => subscription.remove();
  }, [leave]);
  const openSettings = useCallback(() => Linking.openSettings().catch(() => setPermissionError('Ayarlar açılamadı. Cihaz ayarlarından Duyona izinlerini düzenleyebilirsin.')), []);
  return { state, session, camera, permission, microphone, permissionError, refreshPermission, openSettings, leave, active: !!permission?.granted && foreground && focused };
}
