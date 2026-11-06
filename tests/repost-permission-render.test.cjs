const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

function render(allowed, { ownerId = 7, busy = false } = {}) {
  const r = createRenderer();
  const Item = r.load('app/components/RepostPermissionMenuItem.jsx').default;
  const updates = [];
  const post = { id: 42, user_id: 7, reposts_allowed: allowed };
  const html = renderToStaticMarkup(r.React.createElement(Item, {
    post, ownerId, busy, onUpdate: (...args) => updates.push(args),
  }));
  return { ...r, html, updates, post };
}

test('owner sees the saved preference and can turn reposts off or back on', () => {
  for (const [saved, allowed] of [[undefined, true], [true, true], [false, false], [0, false], ['0', false]]) {
    const r = render(saved);
    const label = allowed ? 'Repost Yapılmasına İzin Verme' : 'Repost Yapılmasına İzin Ver';
    assert.ok(r.html.includes(label));
    r.interactions[0].onPress();
    assert.deepEqual(r.updates, [[r.post, { reposts_allowed: !allowed }]]);
  }
});

test('other users have no preference control; pending saves disable the owner button', () => {
  assert.equal(render(true, { ownerId: 8 }).html, '');
  const r = render(false, { busy: true });
  assert.equal(r.interactions[0].disabled, true);
  assert.deepEqual(r.updates, []);
});

test('repost action disappears when disabled but an existing repost can still be undone', () => {
  for (const active of [false, true]) {
    const r = createRenderer();
    const Action = r.load('app/components/RepostAction.jsx').default;
    const html = renderToStaticMarkup(r.React.createElement(Action, {
      post: { id: 42, can_repost: false, reposts_allowed: false, reposted_by_me: active },
    }));
    assert.equal(html.includes('Yeniden paylaşımı geri al'), active);
    assert.equal(html === '', !active);
  }
});
