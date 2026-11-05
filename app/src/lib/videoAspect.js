// Keep decoded dimensions across feed card unmounts and navigation.
const ratios = new Map();
const MAX_ENTRIES = 300;

function validRatio(width, height) {
  const w = Number(width);
  const h = Number(height);
  return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? w / h : null;
}

export function rememberVideoAspect(uri, width, height) {
  const ratio = validRatio(width, height);
  if (!uri || !ratio) return null;
  ratios.delete(uri);
  ratios.set(uri, ratio);
  if (ratios.size > MAX_ENTRIES) ratios.delete(ratios.keys().next().value);
  return ratio;
}

export function resolveVideoAspect(uri, width, height) {
  // Native track dimensions supersede stale thumbnail dimensions in post data.
  return ratios.get(uri) || validRatio(width, height) || null;
}
