import { useCallback, useMemo, useRef } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { modeAfterSwipe, pinchZoom } from './cameraUi';

export default function useStoryCameraGestures({ session, enabled, idle, onZoomActivity, onModeChange }) {
  const startZoom = useRef(0), lastCommit = useRef(0);
  const start = useCallback(() => {
    startZoom.current = session.getSnapshot().zoom;
    lastCommit.current = -Infinity;
    onZoomActivity(true);
  }, [session, onZoomActivity]);
  const commit = useCallback((event, force = false) => {
    const current = session.getSnapshot();
    if (!['ready', 'recording'].includes(current.status)) return;
    const now = performance.now();
    if (!force && now - lastCommit.current < 48) return;
    const target = pinchZoom(startZoom.current, event.scale);
    if (Math.abs(target - current.zoom) < 0.003) return;
    lastCommit.current = now;
    session.zoom(target - current.zoom);
  }, [session]);
  const update = useCallback(event => commit(event), [commit]);
  const end = useCallback(event => commit(event, true), [commit]);
  const finalize = useCallback(() => onZoomActivity(false), [onZoomActivity]);
  const switchMode = useCallback(event => {
    const current = session.getSnapshot();
    if (current.status !== 'ready') return;
    onModeChange(modeAfterSwipe(current.mode, event.translationX, event.velocityX));
  }, [session, onModeChange]);
  const pinch = useMemo(() => Gesture.Pinch().enabled(enabled).runOnJS(true)
    .onStart(start).onUpdate(update).onEnd(end).onFinalize(finalize), [enabled, start, update, end, finalize]); // eslint-disable-line react-hooks/refs -- RNGH only registers callbacks here; refs are read when native events arrive.
  const modeSwipe = useMemo(() => Gesture.Pan().enabled(idle).runOnJS(true)
    .maxPointers(1).activeOffsetX([-14, 14]).failOffsetY([-12, 12]).onEnd(switchMode), [idle, switchMode]);
  return { pinch, modeSwipe };
}
