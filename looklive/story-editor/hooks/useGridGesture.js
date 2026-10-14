import { useCallback, useState } from "react";

export default function useGridGesture({ onSwap } = {}) {
  const [selectedId, setSelectedId] = useState(null);
  const [swapSourceId, setSwapSourceId] = useState(null);

  const handlePressItem = useCallback(
    (itemId) => {
      if (!itemId) return;
      if (swapSourceId && swapSourceId !== itemId) {
        onSwap?.(swapSourceId, itemId);
        setSelectedId(itemId);
        setSwapSourceId(null);
        return;
      }
      setSelectedId(itemId);
    },
    [onSwap, swapSourceId]
  );

  const handleLongPressItem = useCallback((itemId) => {
    if (!itemId) return;
    setSelectedId(itemId);
    setSwapSourceId(itemId);
  }, []);

  const clearSwap = useCallback(() => {
    setSwapSourceId(null);
  }, []);

  return {
    selectedId,
    swapSourceId,
    setSelectedId,
    handlePressItem,
    handleLongPressItem,
    clearSwap,
  };
}

