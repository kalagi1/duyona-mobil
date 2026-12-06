// Ana sayfadaki Gundem gazetesi acikken yuzen + butonunu gizlemek icin
// ana sayfa ile sekme kabugu arasinda paylasilan kucuk bir durum.
let hidden = false;
const listeners = new Set();

export const setCreateButtonHidden = value => {
  if (hidden === Boolean(value)) return;
  hidden = Boolean(value);
  listeners.forEach(listener => listener());
};
export const isCreateButtonHidden = () => hidden;
export const subscribeCreateButton = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
