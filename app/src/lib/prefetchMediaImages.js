import { Image, Platform } from 'react-native';

// Native image cache only. At most two prefetches can run, even during rapid swipes.
const running = new Map();
let desired = new Set();
let revision = 0;
function pump() {
  for (const uri of desired) {
    if (running.size >= 2) break;
    if (running.has(uri)) continue;
    const job = { requestId: null };
    running.set(uri, job);
    Image.prefetch(uri, requestId => { job.requestId = requestId; }).catch(() => {}).finally(() => {
      running.delete(uri); desired.delete(uri); pump();
    });
  }
}
export function prefetchMediaImages(uris) {
  const generation = ++revision;
  desired = new Set(uris.filter(Boolean).slice(0, 2));
  for (const [uri, job] of running) {
    if (!desired.has(uri) && Platform.OS === 'android' && job.requestId != null) Image.abortPrefetch?.(job.requestId);
  }
  pump();
  return () => {
    if (generation !== revision) return;
    desired.clear();
    for (const job of running.values()) {
      if (Platform.OS === 'android' && job.requestId != null) Image.abortPrefetch?.(job.requestId);
    }
  };
}
