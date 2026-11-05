import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Platform } from 'react-native';

// Browser history belongs to the modal; native navigation stays on the source feed.
export function useMediaSelection(postId, initialSelection = null) {
  const [selection, setSelection] = useState(() => {
    const saved = Platform.OS === 'web' && typeof window !== 'undefined' ? window.history.state?.duyonaMedia : null;
    if (saved && String(saved.postId) === String(postId)) return saved;
    return typeof initialSelection === 'function' ? initialSelection() : initialSelection;
  });
  const trigger = useRef(null);
  const historyOwner = useRef(Platform.OS === 'web' && typeof window !== 'undefined' && String(window.history.state?.duyonaMedia?.postId) === String(postId) ? { url: window.location.href, id: window.history.state?.id } : null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const restore = event => {
      const value = window.history.state?.duyonaMedia;
      const restored = value && String(value.postId) === String(postId) ? value : null;
      const owner = historyOwner.current;
      // Expo Router must not rebuild the source route for a modal-only history entry.
      if (restored || (owner && owner.url === window.location.href && owner.id === window.history.state?.id)) {
        event.stopImmediatePropagation();
        historyOwner.current = restored ? { url: window.location.href, id: window.history.state?.id } : null;
      }
      setSelection(restored);
      if (!restored) requestAnimationFrame(() => trigger.current?.focus?.());
    };
    window.addEventListener('popstate', restore, true);
    return () => window.removeEventListener('popstate', restore, true);
  }, [postId]);
  const open = useCallback((value, target) => {
    trigger.current = target || (Platform.OS === 'web' && typeof document !== 'undefined' ? document.activeElement : null);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      historyOwner.current = { url: window.location.href, id: window.history.state?.id };
      window.history.pushState({ ...window.history.state, duyonaMedia: value }, '', window.location.href);
    }
    setSelection(value);
  }, []);
  const close = useCallback(() => {
    if (Platform.OS === 'web' && String(window.history.state?.duyonaMedia?.postId) === String(postId)) window.history.back();
    setSelection(null);
    const target = trigger.current;
    requestAnimationFrame(() => {
      if (Platform.OS === 'web') target?.focus?.();
      else if (target) { const node = typeof target === 'number' ? target : findNodeHandle(target); if (node) AccessibilityInfo.setAccessibilityFocus(node); }
    });
  }, [postId]);
  return [selection, open, close];
}
