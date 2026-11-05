import { composerReducer, initialComposerState } from '../core/composerMachine';
import type { ComposerEvent } from '../core/composerMachine';
import type { StoryExporter } from '../export/contracts';
import type { StoryDraftWriter } from '../storage/contracts';
import { isCurrentExport } from '../core/exportResult';

export interface ComposerPorts { exporter?: StoryExporter; drafts?: StoryDraftWriter }

/** Per-screen controller. No global state, native calls or default persistence. */
export function createComposerController(source: 'camera' | 'gallery' = 'camera', ports: ComposerPorts = {}) {
  let state = initialComposerState(source);
  let pending: AbortController | null = null;
  const listeners = new Set<() => void>();
  const send = (event: ComposerEvent): void => {
    if ((event.type === 'START_EXPORT' && !ports.exporter) || (event.type === 'SAVE_DRAFT' && !ports.drafts)) {
      event = { type: 'PROBLEM', issue: 'unavailable' };
    }
    const previous = state;
    state = composerReducer(state, event);
    if (state === previous) return;
    if (previous.operation && state.operation !== previous.operation) { pending?.abort(); pending = null; }
    // Start before notifying; a synchronous second tap cannot enqueue another job.
    const operation = state.operation;
    if (operation && operation !== previous.operation) {
      const abort = new AbortController(); pending = abort;
      const documents = state.documents;
      const retained = state.exportResults.filter(result => documents.some(doc => isCurrentExport(result, doc)));
      const remaining = documents.filter(doc => !retained.some(result => result.documentId === doc.id));
      void Promise.resolve().then(async () => {
        if (abort.signal.aborted) return;
        if (operation.kind === 'export') {
          try {
            const results = await ports.exporter!.export(remaining, abort.signal);
            send({ type: 'EXPORT_FINISHED', operationId: operation.id, results: [...retained, ...results] });
          } catch {
            send({ type: 'EXPORT_FINISHED', operationId: operation.id, results: [...retained, ...remaining.map(doc => ({ documentId: doc.id, revision: doc.revision, status: 'failed' as const, message: 'Medya hazırlanamadı.' }))] });
          }
        } else {
          try { await ports.drafts!.save(documents, abort.signal); send({ type: 'DRAFT_FINISHED', operationId: operation.id, ok: true }); }
          catch { send({ type: 'DRAFT_FINISHED', operationId: operation.id, ok: false }); }
        }
      });
    }
    listeners.forEach(listener => listener());
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    send,
  };
}
