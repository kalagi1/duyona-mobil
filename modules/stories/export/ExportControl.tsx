import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Composition } from '../core/composition';
import type { SnapshotControl } from './SnapshotRenderer';
import { renderExport, type StoryExport } from './exporter';
import { exportNative } from './native';
export type ExportState = { phase: 'rendering' | 'saving' | 'saved' | 'error'; fraction: number; error?: string } | null;
export function useStoryExport(renderer: React.RefObject<SnapshotControl | null>) {
  const [state, setState] = useState<ExportState>(null);
  const controller = useRef<AbortController | null>(null), cached = useRef<StoryExport | null>(null), saving = useRef(false), mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener('change', value => { if (value !== 'active' && !saving.current) controller.current?.abort(); });
    return () => { mounted.current = false; controller.current?.abort(); sub.remove(); };
  }, []);
  async function start(composition: Composition) {
    if (controller.current) return;
    const abort = new AbortController(); controller.current = abort;
    setState({ phase: 'rendering', fraction: 0 });
    try {
      let file = cached.current;
      if (!file || file.compositionId !== composition.id || file.revision !== composition.revision) {
        file = await renderExport(composition, part => {
          if (!renderer.current) throw new Error('Editör görüntüsü hazır değil.');
          return renderer.current.capture(composition, part, abort.signal);
        }, abort.signal, fraction => { if (mounted.current) setState({ phase: 'rendering', fraction }); });
        cached.current = file;
      }
      if (abort.signal.aborted) throw new Error('EXPORT_CANCELLED');
      saving.current = true; if (mounted.current) setState({ phase: 'saving', fraction: 1 });
      await exportNative().saveToLibraryAsync(file.uri);
      if (mounted.current) setState({ phase: 'saved', fraction: 1 });
    } catch (error) {
      if (mounted.current) setState(abort.signal.aborted ? null : { phase: 'error', fraction: 0, error: error instanceof Error ? error.message : 'Medya dışa aktarılamadı.' });
    } finally { controller.current = null; saving.current = false; }
  }
  return { state, start, cancel: () => controller.current?.abort(), dismiss: () => setState(null), busy: state?.phase === 'rendering' || state?.phase === 'saving' };
}
export default function ExportControl({ state, cancel, dismiss, retry }: { state: ExportState; cancel: () => void; dismiss: () => void; retry: () => void }) {
  if (!state) return null;
  const working = state.phase === 'rendering' || state.phase === 'saving';
  return <Modal transparent animationType="fade" onRequestClose={() => { if (state.phase === 'rendering') cancel(); else if (!working) dismiss(); }}><View style={styles.backdrop}>
    {working && <ActivityIndicator color="#B55239" size="large" />}
    <Text style={styles.title}>{state.phase === 'saved' ? 'Galeriye kaydedildi' : state.phase === 'error' ? 'Kaydedilemedi' : state.phase === 'saving' ? 'Galeriye kaydediliyor…' : `Hazırlanıyor · %${Math.round(state.fraction * 100)}`}</Text>
    {state.phase === 'rendering' && <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(state.fraction * 100)}%` }]} /></View>}
    {!!state.error && <Text style={styles.message}>{state.error}</Text>}
    {state.phase === 'error' && <Pressable accessibilityRole="button" onPress={retry} style={styles.button}><Text style={styles.text}>Yeniden dene</Text></Pressable>}
    {state.phase !== 'saving' && <Pressable accessibilityRole="button" onPress={state.phase === 'rendering' ? cancel : dismiss} style={styles.button}><Text style={styles.text}>{state.phase === 'rendering' ? 'İptal' : 'Bitti'}</Text></Pressable>}
  </View></Modal>;
}
const styles = StyleSheet.create({ backdrop: { flex: 1, backgroundColor: '#000e', alignItems: 'center', justifyContent: 'center', gap: 22, padding: 32 }, title: { color: '#fff', fontSize: 18, fontWeight: '600' }, text: { color: '#fff', fontSize: 15 }, message: { color: '#ddd', textAlign: 'center', lineHeight: 21 }, button: { padding: 15, minWidth: 110, alignItems: 'center' }, track: { width: 220, height: 4, borderRadius: 2, backgroundColor: '#ffffff33', overflow: 'hidden' }, fill: { height: 4, backgroundColor: '#B55239' } });
