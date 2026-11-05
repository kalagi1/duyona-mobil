import type { Composition } from '../core/composition';
export type SaveState = 'saved' | 'saving' | 'error';
export function createCompositionWriter(save: (value: Composition) => Promise<void>, onChange: (state: SaveState) => void, delayMs = 0) {
  let pending: Composition | null = null, running = false, disposed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clearTimer = () => { if (timer) clearTimeout(timer); timer = null; };
  let state: SaveState = 'saved';
  let waiters: { resolve: () => void; reject: (error: Error) => void }[] = [];
  const notify = (next: SaveState) => {
    state = next;
    if (!disposed) onChange(next);
    if (next !== 'saving') {
      const queued = waiters; waiters = [];
      queued.forEach(waiter => next === 'saved' ? waiter.resolve() : waiter.reject(new Error('Düzenlemeler kaydedilemedi.')));
    }
  };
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
    write(value: Composition) { pending = value; if (!delayMs) void flush(); else if (!running && !timer) { notify('saving'); timer = setTimeout(() => { timer = null; void flush(); }, delayMs); } },
    retry() { clearTimer(); void flush(); },
    whenSaved(): Promise<void> {
      clearTimer(); void flush();
      if (state === 'error') return Promise.reject(new Error('Düzenlemeler kaydedilemedi.'));
      if (!pending && !running) return Promise.resolve();
      return new Promise((resolve, reject) => waiters.push({ resolve, reject }));
    },
    // Native writes continue, but no state updates after leaving the screen.
    dispose() { disposed = true; clearTimer(); void flush(); },
  };
}
