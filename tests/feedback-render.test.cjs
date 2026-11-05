const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const babel = require('@babel/core');

function setup() {
  const interactions = [];
  const scheduled = [];
  function compile(file, req) {
    const module = { exports: {} };
    const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), {
      babelrc: false, configFile: false,
      plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
    });
    vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(req, module, module.exports);
    return module.exports;
  }
  const { createFeedbackStore } = compile('app/src/lib/feedback/store.js', require);
  const feedback = createFeedbackStore(fn => scheduled.push(fn));
  feedback.registerHost('modal', 1);
  const Host = compile('app/components/FeedbackHost.jsx', name => {
    if (name.includes('/feedback/store')) return { feedback };
    if (name === 'react-native') return {
      ...RN, useWindowDimensions: () => ({ width: 390, height: 844 }),
      Pressable: props => { interactions.push(props); return React.createElement(RN.Pressable, props); },
    };
    if (name === '@expo/vector-icons') return { Ionicons: () => null };
    if (name === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 47, bottom: 34 }) };
    return require(name);
  }).default;
  return { feedback, interactions, flush: () => { while (scheduled.length) scheduled.shift()(); }, render: () => renderToStaticMarkup(React.createElement(Host, { hostId: 'modal', depth: 1 })) };
}

test('deleted-post feedback renders as a compact dismissible notice with no confirmation buttons', () => {
  const r = setup();
  r.feedback.alert('Tamam', 'Gönderi silindi.');
  const html = r.render();
  assert.match(html, /Gönderi silindi\./);
  assert.doesNotMatch(html, />Tamam</);
  assert.equal(r.interactions.length, 1);
  assert.equal(r.interactions[0].accessibilityLabel, 'Bildirimi kapat');
  r.interactions[0].onPress(); r.flush();
  assert.equal(r.feedback.getSnapshot().current, null);
});

test('confirmation renders inside its existing modal, puts cancel last, and only the destructive button deletes', () => {
  const r = setup(); let deleted = 0;
  r.feedback.alert('Gönderi silinsin mi?', 'Bu işlem geri alınamaz.', [
    { text: 'Vazgeç', style: 'cancel' },
    { text: 'Sil', style: 'destructive', onPress: () => deleted++ },
  ]);
  const html = r.render();
  assert.match(html, /Gönderi silinsin mi/);
  assert.ok(html.indexOf('>Sil<') < html.indexOf('>Vazgeç<'));
  assert.equal(deleted, 0);
  r.interactions[1].onPress(); r.flush();
  assert.equal(deleted, 1);
});
