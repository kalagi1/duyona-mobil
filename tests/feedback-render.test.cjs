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
    if (name.endsWith('/modalGate')) return { useModalGate: Boolean };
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

test('the profile menu opens story settings and preserves the platform privacy controls', async () => {
  const { createRenderer } = require('./helpers/feed-render.cjs');
  const ts = require('typescript');
  const source = fs.readFileSync('modules/stories/navigation/ProfileStoryControls.tsx', 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS,
  } });
  const load = vm.runInThisContext('(function(require,module,exports){' + outputText + '\n})');

  for (const platform of ['android', 'ios']) {
    const r = setup();
    const nativeAlerts = [], updates = [];
    const module = { exports: {} };
    const mocks = {
      'react-native': {
        ...RN,
        Platform: { OS: platform },
        Alert: { alert: (...args) => nativeAlerts.push(args) },
        Pressable: props => { r.interactions.push(props); return React.createElement(RN.Pressable, props); },
      },
      '@tanstack/react-query': { useQueryClient: () => ({ invalidateQueries: async () => {} }) },
      '../../../app/src/lib/feedback/store': { Alert: { alert: r.feedback.alert } },
      '../viewer/useStoryFeed': { useStoryFeed: () => ({ ownerId: 1 }) },
      '../viewer/safety': {
        getStoryControls: async () => ({ user_id: 2, muted: false, hidden: false, hide_from: false, replies_disabled: false }),
        setStoryControls: async (...args) => { updates.push(args); },
      },
      '../publish/api': { storyFeedKey: id => ['stories', id] },
    };
    load(name => Object.hasOwn(mocks, name) ? mocks[name] : require(name), module, module.exports);
    const menuRenderer = createRenderer(390, 'Açık', {
      './MenuBottomSheet': { default: ({ visible, children }) => visible ? children : null, __esModule: true },
      './AppModal': { default: () => null, __esModule: true },
      '../src/lib/reportNavigation': {},
      '../../modules/stories/navigation/ProfileStoryControls': module.exports,
    });
    const Menu = menuRenderer.load('app/components/ProfileActionMenu.jsx').default;
    const renderMenu = props => renderToStaticMarkup(React.createElement(Menu, props));
    assert.doesNotMatch(renderMenu({ visible: false, storyUserId: 2 }), /Hikâye ayarları/);
    assert.doesNotMatch(renderMenu({ visible: true }), /Hikâye ayarları/);
    assert.match(renderMenu({ visible: true, storyUserId: 2 }), /Hikâye ayarları/);
    const trigger = menuRenderer.interactions.find(item => item.accessibilityLabel === 'Hikâye ayarları');
    trigger.onPress();
    await new Promise(resolve => setImmediate(resolve));

    if (platform === 'android') {
      const menu = r.feedback.getSnapshot().current;
      assert.equal(menu?.kind, 'sheet');
      assert.match(r.render(), /Hikâye ayarları/);
      r.feedback.finish(menu.id, menu.buttons.find(button => button.text === 'Gizleme seçenekleri'));
      r.flush();
      const privacy = r.feedback.getSnapshot().current;
      assert.equal(privacy?.kind, 'sheet');
      assert.match(r.render(), /Hikâye gizliliği/);
      r.feedback.finish(privacy.id, privacy.buttons.find(button => button.text === 'Hikâyemi bu kişiden gizle'));
      r.flush();
      assert.deepEqual(nativeAlerts, []);
    } else {
      assert.equal(nativeAlerts[0]?.[0], 'Hikâye ayarları');
      nativeAlerts[0][2].find(button => button.text === 'Gizleme seçenekleri').onPress();
      assert.equal(nativeAlerts[1]?.[0], 'Hikâye gizliliği');
      nativeAlerts[1][2].find(button => button.text === 'Hikâyemi bu kişiden gizle').onPress();
      assert.equal(r.feedback.getSnapshot().current, null);
    }

    assert.deepEqual(updates, [[2, { hide_from: true }]]);
  }
});
