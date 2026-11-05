export const STICKER_TYPES = Object.freeze({
  emoji: { enabled: true }, date: { enabled: true }, time: { enabled: true },
  location: { enabled: true }, mention: { enabled: true }, duyona: { enabled: true },
  gif: { enabled: false, reason: 'GIF sağlayıcısı bağlı değil.' },
  question: { enabled: false, visual: true }, poll: { enabled: false, visual: true }, quiz: { enabled: false, visual: true },
  music: { enabled: false },
});
export const DUYONA_STICKER_GROUPS = [
  { title: 'Duygular', labels: ['Bugün huzurluyum.', 'Biraz yorgun, biraz umutlu.', 'İçimde kelebekler.', 'Kendimi dinliyorum.'] },
  { title: 'Günlük ruh hali', labels: ['Bugün de buradayım.', 'Yavaş bir gün.', 'Kendime zaman.', 'Enerjim yerinde.'] },
  { title: 'Düşünceler', labels: ['Küçük adımlar.', 'Şu an böyle hissediyorum.', 'Aklımdan geçenler…', 'Her duyguya yer var.'] },
  { title: 'Motivasyon', labels: ['Bir nefes al.', 'Kendine alan aç.', 'Olduğun hâlinle yeterlisin.', 'Bugün yeniden.'] },
  { title: 'Sohbet', labels: ['Bugün sana ne iyi geldi?', 'Birlikte düşünelim.', 'İçinden ne geçiyor?', 'Bir güzel şey söyle.'] },
];
export const DUYONA_STICKERS = DUYONA_STICKER_GROUPS.flatMap(group => group.labels);
export const VISUAL_STICKER_NOTE = 'Görsel sticker · Oy veya yanıt toplanmaz';
const clean = (value, max) => String(value || '').trim().slice(0, max);
export function createSticker(id, kind, value, now = new Date()) {
  const spec = STICKER_TYPES[kind];
  if (!spec?.enabled && !(spec?.visual && value?.mode === 'visual')) throw new Error('Bu sticker türü henüz desteklenmiyor.');
  let payload, width = 440, height = 140, fontSize = 44;
  if (kind === 'date' || kind === 'time') payload = { timestamp: now.toISOString(), label: kind === 'date' ? now.toLocaleDateString('tr-TR') : now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) };
  else if (kind === 'location') {
    payload = typeof value === 'object' && value ? { label: clean(value.label, 100), placeId: value.id || null, latitude: Number.isFinite(value.latitude) ? value.latitude : null, longitude: Number.isFinite(value.longitude) ? value.longitude : null, provider: value.provider || null } : { label: clean(value, 100), latitude: null, longitude: null };
    if (!payload.label) throw new Error('Bir konum seç.');
    width = 580; height = 170;
  } else if (kind === 'mention') {
    payload = typeof value === 'object' && value ? { username: clean(value.username, 40).replace(/^@+/, ''), userId: value.id, avatarUri: value.avatarUri || null } : { username: clean(value, 40).replace(/^@+/, '') };
    if (!payload.username) throw new Error('Bir kullanıcı seç.');
    width = 560; height = 140;
  } else if (spec.visual) {
    const question = clean(value.question, 120);
    if (!question) throw new Error('Önce sorunu yaz.');
    const options = kind === 'question' ? [] : (value.options || []).map(text => clean(text, 48));
    if (kind !== 'question' && (options.length < 2 || options.length > (kind === 'poll' ? 2 : 4) || options.some(text => !text))) throw new Error('En az iki cevap seçeneğini doldur.');
    if (kind === 'quiz' && (!Number.isInteger(value.correctIndex) || value.correctIndex < 0 || value.correctIndex >= options.length)) throw new Error('Doğru cevabı seç.');
    payload = { mode: 'visual', interactive: false, question, options, ...(kind === 'quiz' ? { correctIndex: value.correctIndex } : {}) };
    width = 640; height = kind === 'quiz' ? 330 + options.length * 110 : kind === 'poll' ? 440 : 360; fontSize = 46;
  } else {
    payload = { label: clean(value, 100) };
    if (!payload.label) throw new Error('Bir sticker seç.');
    if (kind === 'emoji') { width = 220; height = 220; fontSize = 166; }
    if (kind === 'duyona') { width = 620; height = 180; fontSize = 48; }
  }
  return { id, type: 'sticker', stickerType: kind, payload, x: (1080 - width) / 2, y: 760, width, height, scale: 1, rotation: 0, fontSize, color: kind === 'duyona' ? '#B55239' : '#242026', background: kind === 'emoji' ? 'transparent' : '#FFFFFF', visible: true };
}
export function stickerLabel(layer) {
  const data = layer.payload || {};
  return layer.stickerType === 'mention' ? `@${data.username || ''}` : layer.stickerType === 'location' ? `⌖ ${data.label || ''}` : data.question || data.label || '';
}
export function stickerAssetUri(layer) { return layer.type === 'sticker' && layer.stickerType === 'mention' ? layer.payload?.avatarUri || null : null; }
