const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const { createRenderer } = require('./helpers/feed-render.cjs');

function setup(get, state = {}) {
  let options;
  const module = { exports: {} };
  const { code } = babel.transformSync(fs.readFileSync('app/src/hooks/useQuotedPostPreview.js', 'utf8'), {
    babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const requireMock = name => {
    if (name === '@tanstack/react-query') return { useQuery: value => { options = value; return state; } };
    if (name.endsWith('apiClient')) return { get };
    if (name.endsWith('postNotification')) return createRenderer().load('app/src/lib/postNotification.js');
    throw new Error(name);
  };
  vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(requireMock, module, module.exports);
  return { hook: module.exports.default, options: () => options };
}

test('old preview loads only its direct parent detail and supports response envelopes', async () => {
  const requests = [];
  const expected = { id: 2, quoted_post_id: 1, quoted_post: { id: 1 } };
  const r = setup(async (...args) => { requests.push(args); return { data: { data: { post: expected } } }; });
  r.hook({ id: 2 });
  assert.equal(r.options().enabled, true);
  const signal = new AbortController().signal;
  assert.deepEqual(await r.options().queryFn({ signal }), expected);
  assert.deepEqual(requests, [['/posts/2', { signal }]]);
  r.hook(expected);
  assert.equal(r.options().enabled, false);
});

test('legacy detail cannot reveal private, anonymous, blocked or deleted sources', async () => {
  for (const forbidden of [{ can_repost: false }, { is_anonymous: true }, { user: { is_private_account: true } }]) {
    const r = setup(async () => ({ data: { id: 2, ...forbidden } }));
    r.hook({ id: 2 });
    assert.equal(await r.options().queryFn({}), null);
  }
  for (const status of [403, 404, 410]) {
    const r = setup(async () => { throw { response: { status } }; });
    r.hook({ id: 2 });
    assert.equal(await r.options().queryFn({}), null);
  }
});

test('unrelated responses and network failures stay retryable, not fabricated missing sources', async () => {
  for (const get of [async () => ({ data: { id: 99 } }), async () => { throw Error('offline'); }]) {
    const r = setup(get);
    r.hook({ id: 2 });
    await assert.rejects(r.options().queryFn({}));
  }
  const r = setup(null, { data: null });
  assert.equal(r.hook({ id: 2 }).post, null);
});
