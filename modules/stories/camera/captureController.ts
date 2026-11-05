import type { CaptureResult as MediaAsset, CaptureState } from './contracts';
export type CaptureStatus = CaptureState['status'];
export type CaptureSnapshot = CaptureState;
export function createCaptureController(deps: {
  photo: () => Promise<MediaAsset>;
  video: () => Promise<MediaAsset>;
  stopVideo: () => void;
  save: (asset: MediaAsset) => Promise<string>;
  onSaved: (sessionId: string) => void;
  onChange: (value: CaptureSnapshot) => void;
  now?: () => number;
  schedule?: (fn: () => void, delay: number) => ReturnType<typeof setTimeout>;
  cancel?: (timer: ReturnType<typeof setTimeout>) => void;
}) {
  let status: CaptureStatus = 'idle';
  let disposed = false;
  let pending: MediaAsset | null = null;
  let startedAt = 0, stopRequested = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const now = deps.now ?? Date.now;
  const notify = (next: CaptureStatus, error: string | null = null) => {
    status = next;
    if (!disposed) deps.onChange({ status, error, hasPendingMedia: pending !== null });
  };
  const save = async (asset: MediaAsset) => {
    pending = asset;
    notify('saving');
    const id = await deps.save(asset);
    pending = null;
    notify('idle');
    if (!disposed) deps.onSaved(id);
  };
  const fail = (error: unknown) => notify('error', error instanceof Error ? error.message : 'Çekim tamamlanamadı. Yeniden dene.');
  const capture = async (kind: 'photo' | 'video') => {
    if (disposed || !['idle', 'error'].includes(status) || pending) return;
    startedAt = now(); stopRequested = false;
    notify(kind === 'photo' ? 'photo' : 'recording');
    try { await save(await (kind === 'photo' ? deps.photo() : deps.video())); }
    catch (error) { fail(error); }
    finally { if (timer !== undefined) (deps.cancel ?? clearTimeout)(timer); timer = undefined; }
  };
  const stop = () => {
    if (status !== 'recording' || stopRequested) return;
    stopRequested = true;
    // AVCapture may ignore stop while startRecording is being scheduled. Keep a
    // minimum clip interval; maxDuration on the native recorder is the backstop.
    const delay = Math.max(0, 400 - (now() - startedAt));
    timer = (deps.schedule ?? setTimeout)(() => { timer = undefined; try { deps.stopVideo(); } catch (error) { fail(error); } }, delay);
  };
  return {
    capture, stop,
    async retrySave() { if (!pending || disposed || status !== 'error') return; try { await save(pending); } catch (error) { fail(error); } },
    get hasPendingMedia() { return pending !== null; },
    get status() { return status; },
    dispose() { disposed = true; stop(); },
  };
}
