export const EMOJI_GROUPS = [
  { key: 'favorites', title: 'Sevilenler', words: 'kalp sevgi yıldız doğa', emojis: ['🌿','🤍','✨','☀️','🫶','🌙','❤️','🥰','😊','🧿','🦋','🌸'] },
  { key: 'faces', title: 'Yüzler', words: 'mutlu üzgün gülümse duygu', emojis: ['😀','😃','😄','😁','😆','😅','😂','🙂','🙃','😉','😍','🥹','😌','😎','🤔','😴','😢','😭','😤','😱','🤗','🫠','🫥','🥺'] },
  { key: 'hands', title: 'İşaretler', words: 'el alkış teşekkür selam', emojis: ['👋','✋','👌','✌️','🤞','🤟','👍','👎','👏','🙌','🙏','💪','🫰','🫶','🤝','✍️'] },
  { key: 'nature', title: 'Doğa', words: 'hayvan çiçek bitki hava', emojis: ['🌱','🌿','🍀','🌻','🌷','🌹','🌼','🌸','🐈','🐶','🦋','🐝','🌈','☁️','🌧️','❄️','🌊','🔥','🌍','⭐','🌙','☀️'] },
  { key: 'life', title: 'Günlük', words: 'kahve yemek spor müzik kitap', emojis: ['☕','🍵','🍰','🍓','🍋','🍎','🥑','🍕','🎂','🎧','🎵','📚','📖','💡','🎨','🎬','⚽','🏃','🧘','🛋️','🛌','🎯'] },
  { key: 'symbols', title: 'Simgeler', words: 'kalp sevgi ışık kutlama', emojis: ['❤️','🧡','💛','💚','💙','💜','🤍','🖤','🤎','💗','💞','💕','💔','❤️‍🩹','💯','✅','❣️','💫','✨','🎉','🎈','🎁'] },
];
const known = new Set(EMOJI_GROUPS.flatMap(group => group.emojis));
export const RECENT_EMOJI_KEY = '@duyona_story_recent_emoji_v1';
export function normalizeRecentEmoji(value) { return Array.isArray(value) ? [...new Set(value.filter(emoji => known.has(emoji)))].slice(0, 24) : []; }
export function rememberEmoji(recent, emoji) { return normalizeRecentEmoji([emoji, ...recent]); }
export function searchEmoji(query, group, recent = []) {
  const term = String(query || '').trim().toLocaleLowerCase('tr-TR');
  const groups = group === 'recent' ? [{ title: 'Son kullanılanlar', words: '', emojis: recent }] : EMOJI_GROUPS.filter(item => !group || item.key === group);
  return [...new Set(groups.flatMap(item => !term || `${item.title} ${item.words}`.toLocaleLowerCase('tr-TR').includes(term) ? item.emojis : item.emojis.filter(emoji => emoji.includes(term))))];
}
