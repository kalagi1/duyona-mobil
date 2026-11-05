import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { createComposerController } from './composerController';

export default function useStoryComposer(source: 'camera' | 'gallery' = 'camera') {
  const [controller] = useState(() => createComposerController(source));
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => {
    controller.send({ type: 'APP_STATE', active: AppState.currentState === 'active' });
    const subscription = AppState.addEventListener('change', value => controller.send({ type: 'APP_STATE', active: value === 'active' }));
    return () => { subscription.remove(); controller.send({ type: 'APP_STATE', active: false }); };
  }, [controller]);
  return { state, send: controller.send };
}
