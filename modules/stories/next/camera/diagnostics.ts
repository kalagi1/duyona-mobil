const fields = new Set(['stage', 'status', 'mode', 'generation', 'active', 'hasRef', 'hasUri', 'granted', 'canAskAgain', 'kind', 'bytes', 'width', 'height', 'durationMs', 'safePath', 'errorName', 'reason', 'probeAvailable', 'capabilitiesAvailable', 'fallback', 'accepted']);
export type CameraTrace = (event: string, data?: Readonly<Record<string, unknown>>) => void;

/** Development console only. Never accept paths, media IDs, captions or user data. */
export const traceCamera: CameraTrace = (event, data = {}) => {
  if (typeof __DEV__ === 'undefined' || !__DEV__ || process.env.EXPO_PUBLIC_STORIES_CAMERA_DIAGNOSTICS === 'false') return;
  const safe = Object.fromEntries(Object.entries(data).filter(([key, value]) => fields.has(key) &&
    (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)) ||
      (typeof value === 'string' && /^[\w .:-]{1,100}$/.test(value)))));
  console.info('[stories.camera]', JSON.stringify({ event, ...safe }));
};
export function captureErrorName(error: unknown): string {
  return error instanceof Error ? error.name : 'UnknownError';
}
export function assertCaptureActive(signal: Pick<AbortSignal, 'aborted'>): void {
  // RN 0.86 ships abort-controller 3: throwIfAborted() is NOT implemented.
  if (signal.aborted) { const error = new Error('Çekim işlemi iptal edildi.'); error.name = 'AbortError'; throw error; }
}
