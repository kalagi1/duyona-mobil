// Bound only file resolution, never the time a person spends in the native picker.
export function resolvePhotoWithTimeout(resolve, timeoutMs = 45000) {
  let timer;
  return Promise.race([
    Promise.resolve().then(resolve),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Fotoğraf cihazdan alınamadı. iCloud fotoğrafını indirip tekrar seç.')), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function resolvePhotoSelection(assets, resolve) {
  const results = await Promise.allSettled(assets.map((asset, index) => resolvePhotoWithTimeout(() => resolve(asset, index))));
  const selected = results.filter(result => result.status === 'fulfilled' && result.value?.uri).map(result => result.value);
  return { selected, failedCount: results.length - selected.length };
}
