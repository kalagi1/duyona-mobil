import type { Composition } from '../core/composition';
export type SaveState = 'saved' | 'saving' | 'error';
export function createCompositionWriter(save: (value: Composition) => Promise<void>, onChange: (state: SaveState) => void) {
  let pending: Composition | null = null, running = false, disposed = false;
  const notify = (state: SaveState) => { if (!disposed) onChange(state); };
  const flush = async () => {
    if (running || !pending) return;
    running = true; notify('saving');
    while (pending) {
      const value: Composition = pending;
      try { await save(value); }
      catch {
        if (pending !== value) continue;
        running = false; notify('error'); return;
      }
      if (pending === value) pending = null;
    }
    running = false; notify('saved');
  };
  return {
    write(value: Composition) { pending = value; void flush(); },
    retry() { void flush(); },
    // Native writes continue, but no state updates after leaving the screen.
    dispose() { disposed = true; },
  };
}
