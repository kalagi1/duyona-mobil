import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from "react-native";
import Modal from "./AppModal";

let activeHost = null;
const listeners = new Set();
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
const snapshot = () => activeHost;
export const dismissSheetOverlay = () => activeHost?.dismiss();
export const useSheetOverlayHost = () => useSyncExternalStore(subscribe, snapshot, () => null);

// Menu sheets opened by the underlying feed are rendered inside the media modal.
export default function SheetOverlayHost({ onOpenChange }) {
  const [sheets, setSheets] = useState({});
  const sheetsRef = useRef({});
  useEffect(() => { sheetsRef.current = sheets; }, [sheets]);
  const dismiss = useCallback(() => Object.values(sheetsRef.current).at(-1)?.onClose?.(), []);
  const put = useCallback((id, content, onClose) => setSheets(previous => ({ ...previous, [id]: { content, onClose } })), []);
  const remove = useCallback(id => setSheets(previous => {
    if (!(id in previous)) return previous;
    const next = { ...previous }; delete next[id]; return next;
  }), []);
  const host = useMemo(() => ({ put, remove, dismiss }), [put, remove, dismiss]);
  useEffect(() => {
    activeHost = host; listeners.forEach(listener => listener());
    return () => {
      if (activeHost === host) { activeHost = null; listeners.forEach(listener => listener()); }
    };
  }, [host]);
  const open = Object.keys(sheets).length > 0;
  useEffect(() => { onOpenChange?.(open); }, [open, onOpenChange]);
  return (
    <Modal transparent visible={open} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <View style={styles.host} accessibilityViewIsModal>
        {Object.entries(sheets).map(([id, sheet]) => <View key={id} style={StyleSheet.absoluteFill} pointerEvents="box-none">{sheet.content}</View>)}
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({ host: { flex: 1 } });
