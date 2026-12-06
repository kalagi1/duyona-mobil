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
   // Kitap notu karti artik sayfali (bilgi -> not); ilk sayfada not govdesi yok, yalniz hata vermeden cizilmesi aranir.
   if (category === 'book') continue;
   const rendered = texts.find(props => props.text === body);
   assert.ok(rendered, `${category} at ${width}px must preserve text including trailing hashtags`);
   if (category !== 'thought') {
    const style = RN.StyleSheet.flatten(rendered.style);
    // Akista siir yazisi en fazla 17/28 (PostContent poemTextStyle); diger kategoriler editor olcusunde.
    assert.equal(style.fontSize, category === 'poem' ? 17 : 21);
    assert.equal(style.lineHeight, category === 'poem' ? 28 : 32);
    assert.equal(style.textAlign, 'right');
    assert.equal(style.letterSpacing, 0.2);
   }
  }
 }
});

test('published poems retain the editor palette and body typography in both feed themes', () => {
  const body = 'Birinci dize\n\nİkinci dize #şiir';
  const layout = {
    color: '#F1E9DA', canvasBgColor: '#1B2432', align: 'right',
    fontFamily: 'StorySerif', fontWeight: '400', fontStyle: 'italic',
    fontSize: 21, lineHeight: 32, letterSpacing: 0.1,
  };

  const themeBackground = /background-color:rgba\(27,36,50,1(?:\.0+)?\)/;
  for (const mode of ['Açık', 'Koyu']) {
    const renderedText = [];
    const Hashtag = props => {
      renderedText.push(props);
      return React.createElement(RN.Text, { style: props.style }, props.text);
    };
    const r = createRenderer(390, mode, {
      '../HashtagText': { __esModule: true, default: Hashtag },
      './HashtagText': { __esModule: true, default: Hashtag },
    });
    const { buildTextPostCaption, buildTextPostLayoutAppearance } = r.load('app/src/lib/textPostLayout.js');
    const Card = r.load('app/components/FeedPostCard.jsx').default;
    const caption = buildTextPostCaption({ category: 'poem', title: 'Başlık', source: 'Yazar', body, layout });
    const post = { id: 42, caption, title: 'Başlık', text_category: 'poem' };
    const html = renderToStaticMarkup(React.createElement(Card, { post }));
    assert.match(html, themeBackground);
    const poem = renderedText.find(props => props.text === body);
    const style = RN.StyleSheet.flatten(poem.style);
    const { textStyle } = buildTextPostLayoutAppearance(layout);
    const capped = { ...textStyle, fontSize: Math.min(textStyle.fontSize, 17), lineHeight: Math.min(textStyle.lineHeight, 28) };
    for (const [property, value] of Object.entries(capped)) {
      assert.equal(style[property], value, property);
    }
    assert.equal(RN.StyleSheet.flatten(poem.hashtagStyle).color, layout.color);

    const legacy = renderToStaticMarkup(React.createElement(Card, {
      post: { ...post, caption: '[Şiir]\n\nBaşlık\n\nKaynak: Yazar\n\n' + body },
    }));
    assert.doesNotMatch(legacy, themeBackground);
  }
});
