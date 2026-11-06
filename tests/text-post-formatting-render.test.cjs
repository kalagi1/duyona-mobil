const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const React = require('react');
const RN = require('react-native-web');
const { createRenderer } = require('./helpers/feed-render.cjs');

test('published poetry and notes pass exact editor text to the renderer at different widths', () => {
 const body = '\n  İlk   satır  \n\n\n    İkinci paragraf\nKaynak: metnin içinde\n[Gece]\n\n#şiir  #not  \n';
 for (const width of [320, 390, 768]) {
  const texts = [];
  const Hashtag = props => { texts.push(props); return React.createElement(RN.Text, null, props.text); };
  const r = createRenderer(width, 'Açık', { '../HashtagText': { __esModule: true, default: Hashtag }, './HashtagText': { __esModule: true, default: Hashtag } });
  const { buildTextPostCaption } = r.load('app/src/lib/textPostLayout.js');
  const Card = r.load('app/components/FeedPostCard.jsx').default;
  for (const category of ['poem', 'book', 'thought']) {
   texts.length = 0;
   const layout = { fontSize: 21, lineHeight: 32, align: 'right', fontStyle: 'italic', letterSpacing: 0.2 };
   const caption = buildTextPostCaption({ category, title: 'Başlık', source: 'Yazar', body, layout });
   renderToStaticMarkup(React.createElement(Card, { post: { id: 42, user: { id: 2, name: 'Deniz' }, caption, title: 'Başlık', text_category: category, media: [] } }));
   const rendered = texts.find(props => props.text === body);
   assert.ok(rendered, `${category} at ${width}px must preserve text including trailing hashtags`);
   if (category !== 'thought') {
    const style = RN.StyleSheet.flatten(rendered.style);
    assert.equal(style.fontSize, 21);
    assert.equal(style.lineHeight, 32);
    assert.equal(style.textAlign, 'right');
    assert.equal(style.letterSpacing, 0.2);
   }
  }
 }
});
