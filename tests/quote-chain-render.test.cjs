const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

const root = { id: 1, caption: 'İlk düşünce', user: { name: 'Ayşe' }, quoted_post_id: null };
const parent = { id: 2, caption: 'Mehmet’in yorumu', user: { name: 'Mehmet' }, quoted_post_id: 1, is_quote: true, quoted_post: root };

function render(post) {
  const r = createRenderer();
  const Card = r.load('app/components/QuotedPostCard.jsx').default;
  const html = renderToStaticMarkup(r.React.createElement(Card, { post }));
  return { ...r, html };
}

test('a quote of a quote shows both authors and routes parent/source independently', () => {
  const r = render(parent);
  for (const text of ['Mehmet', 'Mehmet’in yorumu', 'Ayşe', 'İlk düşünce']) assert.ok(r.html.includes(text));
  let stopped = 0;
  for (const label of ['Alıntılanan gönderiyi aç', 'Alıntının kaynak gönderisini aç']) {
    r.interactions.find(p => p.accessibilityLabel === label).onPress({ stopPropagation() { stopped++; } });
  }
  assert.equal(stopped, 2);
  assert.deepEqual(r.calls.map(call => call.params.id), ['2', '1']);
  assert.ok(!r.html.includes('Önceki alıntıları gör'));
});

test('long chains stay flat and link to the next quote instead of rendering recursively', () => {
  const r = render({ id: 3, caption: 'Son yorum', user: { name: 'Deniz' }, quoted_post_id: 2, quoted_post: parent });
  assert.ok(r.html.includes('Son yorum'));
  assert.ok(r.html.includes('Mehmet’in yorumu'));
  assert.ok(!r.html.includes('İlk düşünce'));
  const link = r.interactions.find(p => p.accessibilityLabel === 'Önceki alıntıları gör');
  assert.ok(link);
  link.onPress({ stopPropagation() {} });
  assert.equal(r.calls[0].params.id, '2');
});

test('unavailable inner source preserves the parent but exposes no source action', () => {
  const r = render({ ...parent, quoted_post: null });
  assert.ok(r.html.includes('Mehmet’in yorumu'));
  assert.ok(r.html.includes('Alıntılanan kaynak artık görüntülenemiyor.'));
  assert.ok(!r.interactions.some(p => p.accessibilityLabel === 'Alıntının kaynak gönderisini aç'));
  const missing = render(null);
  assert.ok(missing.html.includes('Bu gönderi artık görüntülenemiyor.'));
  assert.equal(missing.interactions[0].disabled, true);
});

test('encoded layout metadata is never printed in parent or source captions', () => {
  const marker = '\n\n__DUYONA_TEXT_POST_META__=' + encodeURIComponent(JSON.stringify({ align: 'right' }));
  const r = render({ ...parent, caption: parent.caption + marker, quoted_post: { ...root, caption: root.caption + marker } });
  assert.ok(r.html.includes('İlk düşünce'));
  assert.ok(!r.html.includes('__DUYONA'));
});
