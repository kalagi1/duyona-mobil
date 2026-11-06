// Backwards-compatible with Story replies already stored by the DM API.
// Only the exact whole-message prefix is a reference; ordinary #numbers stay text.
export function parseStoryReply(value) {
  if (typeof value !== 'string') return null;
  const match = /^Hikâyene yanıt · #([1-9]\d{0,15})\r?\n([\s\S]+)$/.exec(value);
  if (!match || !match[2].trim()) return null;
  const storyId = Number(match[1]);
  return Number.isSafeInteger(storyId) ? { storyId, text: match[2] } : null;
}
export function storyReplyPreview(value) {
  const reply = parseStoryReply(value);
  return reply ? `Hikâyeye yanıt: ${reply.text}` : value;
}
export function storyReplyBody(value) {
  return parseStoryReply(value)?.text ?? value;
}
