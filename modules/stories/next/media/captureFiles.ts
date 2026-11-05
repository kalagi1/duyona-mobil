import { CAPTURE_LIMITS } from '../camera/config';
import { captureErrorName, traceCamera } from '../camera/diagnostics';

export interface CaptureFileInfo { exists: boolean; isDirectory?: boolean; size?: number; modificationTime?: number }
export interface CaptureFiles {
  cacheDirectory: string | null;
  getInfoAsync(uri: string): Promise<CaptureFileInfo>;
  makeDirectoryAsync(uri: string, options: { intermediates: boolean }): Promise<void>;
  copyAsync(options: { from: string; to: string }): Promise<void>;
  deleteAsync(uri: string, options: { idempotent: boolean }): Promise<void>;
  readDirectoryAsync(uri: string): Promise<string[]>;
}
const safeId = (id: string) => /^[a-zA-Z0-9_-]+$/.test(id);
function localFilePath(uri: string): string | null {
  try {
    const match = /^file:\/\/(\/[^?#]*)$/i.exec(uri);
    if (!match) return null;
    const path = decodeURIComponent(match[1]);
    if (/[\\\u0000-\u001f]/.test(path) || /%2f|%5c|%2e/i.test(path)) return null;
    const parts = path.split('/').filter(Boolean);
    if (parts.some(part => part === '.' || part === '..')) return null;
    return ('/' + parts.join('/')).replace(/^\/private\/var\//, '/var/');
  } catch { return null; }
}
export function isFileWithinDirectory(uri: string, directory: string): boolean {
  // RN's URL.pathname only parses HTTP(S), returning '/' for ALL file:// URLs.
  const path = localFilePath(uri), root = localFilePath(directory);
  return !!path && !!root && path.startsWith(root.replace(/\/$/, '') + '/');
}
const inside = isFileWithinDirectory;

/** Owns only one app cache directory. Never deletes a gallery or external URI. */
export function createCaptureFileStore(files: CaptureFiles, ownerId: string) {
  if (!safeId(ownerId)) throw new Error('Geçersiz çekim oturumu.');
  const base = files.cacheDirectory ? `${files.cacheDirectory}stories-next-capture/` : null;
  const folder = base ? `${base}${ownerId}/` : null;
  let closed = false, initialized: Promise<void> | null = null;
  const pending = new Set<Promise<unknown>>();
  const requireOpen = () => { if (closed || !folder) throw new Error('Çekim alanı kullanılamıyor.'); return folder; };
  const initialize = () => initialized ||= (async () => {
    requireOpen(); await files.makeDirectoryAsync(base!, { intermediates: true });
    // Reclaim only expired directories from this namespace after process death.
    const names = await files.readDirectoryAsync(base!);
    for (const name of names) if (safeId(name) && name !== ownerId) {
      const path = `${base}${name}/`, info = await files.getInfoAsync(path);
      if (info.exists && info.isDirectory && info.modificationTime && Date.now() - info.modificationTime * 1000 > CAPTURE_LIMITS.staleSessionMs) await files.deleteAsync(path, { idempotent: true });
    }
    requireOpen(); await files.makeDirectoryAsync(folder!, { intermediates: true });
  })().catch(error => { initialized = null; throw error; });
  const remove = async (uri: string) => { if (folder && inside(uri, folder)) await files.deleteAsync(uri, { idempotent: true }); };
  const releaseCameraSource = async (uri: string) => {
    if (files.cacheDirectory && inside(uri, `${files.cacheDirectory}Camera/`)) await files.deleteAsync(uri, { idempotent: true });
  };
  return {
    ownerId,
    async exists(uri: string) {
      if (!folder || !inside(uri, folder) || closed) return false;
      try { const info = await files.getInfoAsync(uri); return !!(info.exists && !info.isDirectory && info.size && info.size > 0); }
      catch { return false; }
    },
    async adopt(uri: string, id: string, extension: 'jpg' | 'png' | 'mp4' | 'mov') {
      const work = (async () => {
        const destination = `${requireOpen()}${id}.${extension}`;
        traceCamera('capture.file.received', { hasUri: !!uri, safePath: !!files.cacheDirectory && inside(uri, files.cacheDirectory) });
        if (!safeId(id) || !files.cacheDirectory || !inside(uri, files.cacheDirectory)) throw new Error('Kamera yerel bir cache dosyası döndürmedi.');
        const original = await files.getInfoAsync(uri);
        if (!original.exists || original.isDirectory || !original.size || original.size > CAPTURE_LIMITS.maxCaptureBytes) throw new Error('Çekim dosyası eksik, boş veya 28 MiB sınırını aşıyor.');
        await initialize(); requireOpen();
        if ((await files.getInfoAsync(destination)).exists) throw new Error('Çekim dosyası zaten var.');
        try {
          await files.copyAsync({ from: uri, to: destination });
          const copy = await files.getInfoAsync(destination);
          if (closed || !copy.exists || copy.size !== original.size) throw new Error('Çekim dosyası güvenli alana alınamadı.');
          traceCamera('capture.file.copied', { bytes: copy.size });
          return { uri: destination, bytes: copy.size! };
        } catch (error) { traceCamera('capture.file.failed', { errorName: captureErrorName(error) }); await remove(destination).catch(() => {}); throw error; }
      })();
      pending.add(work);
      try { return await work; } finally { pending.delete(work); await releaseCameraSource(uri).catch(() => {}); }
    },
    remove,
    releaseCameraSource,
    async close() {
      closed = true; await Promise.allSettled([...pending]);
      if (folder) await files.deleteAsync(folder, { idempotent: true });
    },
  };
}
export type CaptureFileStore = ReturnType<typeof createCaptureFileStore>;
