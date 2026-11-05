/** Center-cover in source fractions; do not destructively crop captured bytes. */
export function storyCoverCrop(width: number, height: number, aspectRatio = 9 / 16) {
  if (![width, height, aspectRatio].every(n => Number.isFinite(n) && n > 0)) throw new Error('Medya boyutları okunamadı.');
  const sourceRatio = width / height;
  const w = sourceRatio > aspectRatio ? aspectRatio / sourceRatio : 1;
  const h = sourceRatio < aspectRatio ? sourceRatio / aspectRatio : 1;
  return { x: (1 - w) / 2, y: (1 - h) / 2, width: w, height: h };
}
