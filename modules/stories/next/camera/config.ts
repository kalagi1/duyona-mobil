/** Capture budgets leave room for future H.264/AAC export under 30 MiB. */
export const CAPTURE_LIMITS = Object.freeze({
  holdDelayMs: 280, maxDurationSeconds: 60, maxCaptureBytes: 28 * 1024 * 1024,
  videoBitrate: 3_000_000, photoQuality: 0.95, readyTimeoutMs: 15000,
  metadataTimeoutMs: 20000, staleSessionMs: 24 * 60 * 60 * 1000,
  photoTimeoutMs: 20000, finalizationTimeoutMs: 15000,
});
let sequence = 0;
export const captureId = () => `capture-${Date.now()}-${++sequence}-${Math.random().toString(36).slice(2, 10)}`;
