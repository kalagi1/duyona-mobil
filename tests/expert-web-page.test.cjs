const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');

function load(get) {
  const opened = [], asked = [];
  const mocks = {
    'react-native': { Linking: { openURL: async url => { opened.push(url); } } },
    './apiClient': { __esModule: true, default: { get: async url => { asked.push(url); return get(); } } },
  };
  const file = 'app/src/lib/expertWebPage.js';
  const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] });
  const mod = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(name => mocks[name], mod, mod.exports);
  return { ...mod.exports, opened, asked };
}

test('session button opens the page of the viewed psychologist', async () => {
  const page = load(() => ({ data: {} }));
  assert.equal(await page.resolveExpertWebPage('psk.sezerdusgun'), 'https://duyona.com/psikolog/psk.sezerdusgun');
  assert.equal(await page.resolveExpertWebPage(' Burak Gündoğan '), 'https://duyona.com/psikolog/Burak%20G%C3%BCndo%C4%9Fan');
  assert.deepEqual(page.asked, ['/public/experts/psk.sezerdusgun', '/public/experts/Burak%20G%C3%BCndo%C4%9Fan']);
  await page.openWebPage('https://duyona.com/psikolog/a');
  assert.deepEqual(page.opened, ['https://duyona.com/psikolog/a']);
});

test('unpublished or unnamed psychologists fall back to the list, a network error does not', async () => {
  const missing = load(() => { throw { response: { status: 404 } }; });
  assert.equal(await missing.resolveExpertWebPage('yok'), 'https://duyona.com/psikologlar');
  assert.equal(await missing.resolveExpertWebPage(undefined), 'https://duyona.com/psikologlar');
  const offline = load(() => { throw new Error('network'); });
  assert.equal(await offline.resolveExpertWebPage('psk.sezerdusgun'), 'https://duyona.com/psikolog/psk.sezerdusgun');
});

test('profile screen passes the viewed username and no longer opens the home page', () => {
  const source = fs.readFileSync('app/components/UserProfileScreen.jsx', 'utf8');
  assert.match(source, /resolveExpertWebPage\(profile\?\.username\)/);
  assert.doesNotMatch(source, /openURL\("https:\/\/www\.duyona\.com"\)/);
});
