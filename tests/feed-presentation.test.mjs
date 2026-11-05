import test from 'node:test';
import assert from 'node:assert/strict';
import { feedGeometry, imageAspect } from '../app/src/theme/feed.js';
import { resolveDisplayCaption, extractSpecialPostParts, formatAudioClock } from '../app/src/lib/feedPresentation.js';
import { appendTextPostLayoutMeta, parseTextPostCaption } from '../app/src/lib/textPostLayout.js';
import { parseBookMeta } from '../app/src/lib/bookNote.js';
import { formatQuotedThoughtText, resolvePostContentType } from '../app/src/lib/postClassification.js';

test('all target viewport widths fit the feed and retain a readable capped column', () => {
  for (const width of [320, 375, 390, 768, 1024, 1440]) {
    const g = feedGeometry(width);
    assert.ok(g.row <= width && g.row <= 660);
    assert.ok(g.content > 200);
    assert.ok(g.thumbnail * 3 + 8 <= g.content);
  }
});
test('portrait and panoramic images preserve original ratios with a fallback for missing dimensions', () => {
  assert.equal(imageAspect({ width: 400, height: 600 }), 400 / 600);
  assert.equal(imageAspect({ width: 600, height: 400 }), 1.5);
  assert.equal(imageAspect({ width: 1200, height: 100 }), 12);
  assert.equal(imageAspect({}, 2), .5);
  assert.equal(imageAspect({}), 1);
});
test('poetry preserves internal whitespace, indentation and multiple stanza gaps', () => {
  const body = 'İlk dize\n  İçeriden başlayan dize\n\n\nSon kıta';
  for (const align of ['left', 'center', 'right']) {
    const caption = appendTextPostLayoutMeta(body, { align, fontStyle: 'italic' });
    const post = { text_category: 'poem', caption };
    const display = resolveDisplayCaption(post, false, '');
    assert.equal(display, body);
    assert.equal(extractSpecialPostParts(post, display).body, body);
    assert.equal(parseTextPostCaption(caption).layout.align, align);
  }
});
test('thought quotes are presentation only and do not double-wrap existing quotes', () => {
  const p = { caption: 'Bir düşünce', text_category: 'thought' };
  assert.equal(formatQuotedThoughtText(p.caption, p), '“Bir düşünce”');
  for (const text of ['“Bir düşünce”', '"Bir düşünce"', "'Bir düşünce'"]) assert.equal(formatQuotedThoughtText(text, p), text);
  assert.equal(p.caption, 'Bir düşünce');
  assert.equal(resolveDisplayCaption({ ...p, caption: 'İlk satır\nİkinci satır\nÜçüncü satır' }, false, ''), 'İlk satır\nİkinci satır\nÜçüncü satır');
});
test('book metadata keeps fractional rating, spoilers, quote mode, status and summary', () => {
  const book = { rating: 4.5, author: 'Yazar', genre: 'Roman', status: 'bitti', isQuote: true, isSpoiler: true, summary: 'Özet', noteMode: 'tam' };
  const caption = appendTextPostLayoutMeta('Okur yorumu', { book });
  const meta = parseBookMeta(parseTextPostCaption(caption).layout);
  for (const [key, value] of Object.entries(book)) assert.equal(meta[key], value);
  assert.equal(meta.cover, null);
  assert.equal(parseBookMeta(null), null);
});
test('legacy categories and empty data remain supported', () => {
  for (const [type, expected] of [['şiir','poem'], ['kitap','book'], ['düşünce','thought'], ['ses','audio']]) assert.equal(resolvePostContentType({ text_category: type }), expected);
  assert.equal(resolveDisplayCaption({}, false, ''), '');
  assert.equal(formatAudioClock(125), '2:05');
  assert.equal(formatAudioClock(undefined), '0:00');
});
