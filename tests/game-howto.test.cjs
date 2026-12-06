const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

function load(seen = false) {
  const saved = {};
  const r = createRenderer(390, 'Açık', {
    '@react-native-async-storage/async-storage': {
      getItem: async key => (seen ? '1' : saved[key] ?? null),
      setItem: async (key, value) => { saved[key] = value; },
    },
    '../AppHeader': { AppHeaderIconButton: () => null },
    'react-native': { ...RN, Modal: ({ visible, children }) => (visible ? React.createElement('div', { 'data-modal': true }, children) : null) },
  });
  return { mod: r.load('app/components/games/GameHowTo.jsx'), saved };
}

test('every hub game has how-to content with 3 steps', () => {
  const { mod } = load();
  for (const key of ['sudoku', 'snake', '2048', 'memory', 'stroop', 'mangala']) {
    const content = mod.GAME_HOWTO[key];
    assert.ok(content, key);
    assert.ok(content.title.includes('Nasıl Oynanır'), key);
    assert.equal(content.steps.length, 3, key);
  }
});

test('modal renders title, steps and the confirm button when visible', () => {
  const { mod } = load();
  const html = renderToStaticMarkup(React.createElement(mod.default, { gameKey: 'stroop', visible: true, onClose() {} }));
  assert.ok(html.includes('Stroop Nasıl Oynanır?'));
  assert.ok(html.includes('1. Rengi seç') && html.includes('3. Seri yap'));
  assert.ok(html.includes('Anladım'));
  assert.equal(renderToStaticMarkup(React.createElement(mod.default, { gameKey: 'stroop', visible: false, onClose() {} })), '');
  assert.equal(renderToStaticMarkup(React.createElement(mod.default, { gameKey: 'bilinmeyen', visible: true, onClose() {} })), '');
});
