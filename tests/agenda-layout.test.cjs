const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

const None = () => null;
const mocks = {
  'expo-image': { Image: None },
  'react-native-video': { __esModule: true, default: None },
  'react-native-reanimated': { __esModule: true, default: {}, Easing: {}, runOnJS: f => f, useAnimatedStyle: f => f, useSharedValue: v => ({ value: v }), useAnimatedReaction: None, withSpring: v => v, withTiming: v => v, cancelAnimation: None },
  'react-native-svg': { __esModule: true, default: None, Defs: None, G: None, Line: None, LinearGradient: None, Path: None, Rect: None, Stop: None },
};
const load = (file, width) => createRenderer(width, 'Açık', mocks).load(file);
const img = 'https://example.test/a.jpg';

test('old agenda records keep the old look (top, full width, double rule, no extras)', () => {
  const { agendaImagesOf, agendaStyleOf } = load('app/src/lib/agendaStyle.js');
  const images = agendaImagesOf({ image: img });
  assert.equal(images.length, 1);
  assert.deepEqual([images[0].layout, images[0].size, images[0].side], ['top', 'full', 'right']);
  const stil = agendaStyleOf({});
  assert.equal(stil.ruleStyle, 'double'); assert.equal(stil.dropCap, false); assert.equal(stil.fontSize, 14); assert.equal(stil.lineHeight, 23);
  assert.deepEqual(agendaImagesOf({}), []);
  assert.doesNotThrow(() => agendaStyleOf({ agenda_style: 'bozuk' }));
});

test('garbage values fall back; side+full becomes medium; at most 4 images', () => {
  const { agendaImagesOf } = load('app/src/lib/agendaStyle.js');
  const list = agendaImagesOf({ image: img, image_layout: 'side', image_size: 'full', images_extra: [{ src: img, layout: 'zzz' }, { src: '' }, { src: img }, { src: img }, { src: img }] });
  assert.equal(list.length, 4);
  assert.equal(list[0].size, 'medium');
  assert.deepEqual([list[1].layout, list[1].size], ['bottom', 'medium']);
});

test('inline images split text in the middle', () => {
  const { splitForInlineImage } = load('app/src/lib/agendaStyle.js');
  assert.deepEqual(splitForInlineImage(['a', 'b', 'c', 'd']), [['a', 'b'], ['c', 'd']]);
  const [a, b] = splitForInlineImage(['Bir. İki. Üç. Dört.']);
  assert.ok(a[0].length && b[0].length);
});

test('Turkish hyphenation only inserts soft hyphens and keeps the letters', () => {
  const { trHyphenate } = load('app/src/lib/trHyphen.js');
  for (const t of ['Kelime', 'yaşamanın dayanışma', 'Ö', 'ağaç', 'merhaba dünya, güzelleştirmek']) assert.equal(trHyphenate(t).replace(/\u00AD/g, ''), t);
  assert.ok(trHyphenate('dayanışma').includes('\u00AD'));
  assert.ok(!trHyphenate('ağaç').includes('\u00AD'));
});

test('AgendaContent renders title, text, captions, pull quote and every divider style', () => {
  const r = createRenderer(390, 'Açık', mocks);
  const AgendaContent = r.load('app/components/agenda/AgendaContent.jsx').default;
  const base = { id: 1, title: 'Başlık Deneme', description: 'İlk paragraf burada.\n\n> Alıntı cümlesi\n\nSon paragraf.', image: img, image_caption: 'Ana alt yazı',
    images_extra: [{ src: img, layout: 'side', size: 'small', side: 'left', caption: 'Yan görsel' }, { src: img, layout: 'inline', caption: 'Ortadaki' }] };
  for (const rule of ['double', 'wavy', 'fade', 'dotted', 'dashed', 'infinity', 'ornament', 'stars', 'moon', 'lotus', 'bird', 'none']) {
    const html = renderToStaticMarkup(r.React.createElement(AgendaContent, { agenda: { ...base, agenda_style: { rule_style: rule, drop_cap: true, accent: 'navy', text_size: 'large', line_height: 'airy' } } }));
    for (const t of ['Başlık Deneme', 'Ana alt yazı', 'Yan görsel', 'Ortadaki', 'Son paragraf']) assert.ok(html.replace(/\u00AD/g, '').includes(t), `${rule}: ${t}`);
    assert.ok(html.replace(/\u00AD/g, '').includes('Alıntı cümlesi'), rule);
  }
  const plain = renderToStaticMarkup(r.React.createElement(AgendaContent, { agenda: { id: 2, title: 'Yalın', description: 'Metin.' } }));
  const flat = plain.replace(/\u00AD/g, ''); assert.ok(flat.includes('Yalın') && flat.includes('Metin.'));
});

test('side image layout renders all text (measured flow falls back to full text before layout)', () => {
  const r = createRenderer(390, 'Açık', mocks);
  const AgendaContent = r.load('app/components/agenda/AgendaContent.jsx').default;
  const html = renderToStaticMarkup(r.React.createElement(AgendaContent, { agenda: { id: 3, title: 'Yan', description: 'Birinci paragraf metni.\n\nİkinci paragraf metni.', image: img, image_layout: 'side', image_size: 'small', image_side: 'left', image_caption: 'Yan alt yazı' } }));
  const flat = html.replace(/\u00AD/g, '');
  for (const t of ['Birinci paragraf metni.', 'İkinci paragraf metni.', 'Yan alt yazı']) assert.ok(flat.includes(t), t);
});
