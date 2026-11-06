import test from 'node:test';
import assert from 'node:assert/strict';
import { appendTextPostLayoutMeta, buildTextPostCaption, parseTextPostCaption, readTextPostContent } from '../app/src/lib/textPostLayout.js';
import { resolveDisplayCaption, extractSpecialPostParts } from '../app/src/lib/feedPresentation.js';
import { formatQuotedThoughtText } from '../app/src/lib/postClassification.js';

const bodies = [
  '\n  İlk dize  \n    İkinci   dize\n\n\nSon kıta  \n\n',
  '\tİlk paragraf.\n\nİkinci paragraf.\n  Girintili   not.  ',
  '\r\n  İlk dize\r\n\r\n\r\nSon dize\r\n',
  'Başlık\n\nKaynak: metnin bir parçası\nYazar\n[Gece]\n\n#şiir  #not\n\n',
  'Bir işaret: __DUYONA_TEXT_POST_META__=metne ait\n  Son satır  ',
];
for (const category of ['poem', 'book', 'thought']) {
 test(`${category}: composing, storage and publication preserve the exact preview body`, () => {
  for (const body of bodies) {
   const caption = buildTextPostCaption({ category, title: 'Başlık', source: 'Yazar', body, layout: { align: 'left' } });
   // Laravel's outer trimming and JSON transport must not affect body whitespace.
   const stored = JSON.parse(JSON.stringify({ caption: caption.trim(), text_category: category, title: 'Başlık' }));
   const display = resolveDisplayCaption(stored, false, '');
   assert.equal(display, body);
   assert.equal(extractSpecialPostParts(stored, display).body, body);
   assert.equal(readTextPostContent(parseTextPostCaption(caption)).body, body);
   if (category === 'thought') assert.equal(formatQuotedThoughtText(display, category), `“${body}”`);
  }
 });
}
test('layout metadata round trip preserves leading, trailing and internal whitespace', () => {
 for (const body of bodies) {
  assert.equal(parseTextPostCaption(appendTextPostLayoutMeta(body, {})).text, body);
  assert.equal(parseTextPostCaption(body.replace('__DUYONA_TEXT_POST_META__=', 'marker=')).text, body.replace('__DUYONA_TEXT_POST_META__=', 'marker='));
 }
});
test('legacy poetry headers are removed without deleting matching body lines', () => {
 const body = '\n  Başlık\nKaynak: metnin parçası\nYazar\n[Gece]\n\nSon  \n';
 const post = { title: 'Başlık', text_category: 'poem', caption: `[Şiir]\n\nBaşlık\n\nKaynak: Yazar\n\n${body}` };
 const parts = extractSpecialPostParts(post, resolveDisplayCaption(post, false, ''));
 assert.deepEqual(parts, { title: 'Başlık', source: 'Yazar', body });
});
test('legacy notes retain empty paragraphs and indented lines', () => {
 const body = '\n  Not\n\n\nİkinci paragraf   \n';
 assert.equal(resolveDisplayCaption({ text_category: 'thought', caption: `[Düşünce]\n\n${body}` }, false, ''), body);
});
