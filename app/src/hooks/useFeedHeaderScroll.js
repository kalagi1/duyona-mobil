import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState } from 'react-native';
import { useFocusEffect } from '../lib/safeNavigation';
import { initialFeedHeaderScroll, nextFeedHeaderScroll } from '../lib/feedHeaderScroll';

export function useFeedHeaderScroll(resetKey) {
  const [progress] = useState(() => new Animated.Value(1));
  const previous = useRef(initialFeedHeaderScroll());
  const reset = useCallback(() => {
    previous.current = initialFeedHeaderScroll();
    progress.stopAnimation();
    progress.setValue(1);
  }, [progress]);

  useEffect(() => {
    reset();
    return () => progress.stopAnimation();
  }, [progress, reset, resetKey]);

  useFocusEffect(useCallback(() => {
    reset();
    return () => progress.stopAnimation();
  }, [progress, reset]));

  useEffect(() => {
    let previousState = AppState.currentState;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && previousState !== 'active') reset();
      previousState = state;
    });
    return () => subscription.remove();
  }, [reset]);

  const onScroll = useCallback(({ contentOffset, contentSize, layoutMeasurement }) => {
    const next = nextFeedHeaderScroll(previous.current, contentOffset.y, contentSize.height - layoutMeasurement.height);
    const changed = next.hidden !== previous.current.hidden;
    previous.current = next;
    if (!changed) return;
    progress.stopAnimation();
    Animated.timing(progress, { toValue: next.hidden ? 0 : 1, duration: 160, useNativeDriver: false }).start();
  }, [progress]);

  return {
    onScroll,
    style: { height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 52] }), opacity: progress, overflow: 'hidden' },
  };
}
