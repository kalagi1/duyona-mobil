const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const babel = require('@babel/core');
const file = 'app/components/games/MemoryGame.jsx';
const { code } = babel.transformSync(fs.readFileSync(file, 'utf8') + '\nexport { MemoryCard, SYMBOLS };', {
  filename: file, babelrc: false, configFile: false,
  plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
});
function render({ revealed = false, matched = false, size = 80, symbolSet = 'ion' } = {}) {
  const gradients = [], buttons = [];
  const Icon = ({ name }) => React.createElement('span', { 'data-icon': name });
  const mocks = {
    react: React,
    'react-native': { ...RN, TouchableOpacity: props => { buttons.push(props); return React.createElement(RN.TouchableOpacity, props); } },
    '@expo/vector-icons': { Ionicons: Icon, MaterialCommunityIcons: Icon, MaterialIcons: Icon },
    'expo-linear-gradient': { LinearGradient: ({ style, colors, children }) => { gradients.push({ style: RN.StyleSheet.flatten(style), colors }); return React.createElement(RN.View, { style }, children); } },
    '@react-native-async-storage/async-storage': {}, 'expo-haptics': {},
    'react-native-safe-area-context': {}, '../../src/services/gameScores': {}, '../AppHeader': {},
  };
  const mod = { exports: {} };
  vm.runInNewContext(code, { require: name => name in mocks ? mocks[name] : require(name), exports: mod.exports, module: mod }, { filename: file });
  const symbol = mod.exports.SYMBOLS.find(s => s.set === symbolSet);
  let presses = 0;
  const html = renderToStaticMarkup(React.createElement(mod.exports.MemoryCard, {
    position: 3, symbol, matched, revealed: revealed || matched, cellSize: size,
    flipAnim: new RN.Animated.Value(revealed || matched ? 180 : 0),
    scaleAnim: new RN.Animated.Value(1), glowAnim: new RN.Animated.Value(0),
    disabled: matched || revealed, onPress: () => presses++,
  }));
  return { html, gradients, button: buttons[0], symbol, presses: () => presses };
}

test('closed cards use a question mark, dashed border and explicit closed label without revealing the symbol', () => {
  const r = render();
  assert.match(r.html, />\?</); assert.match(r.html, /KAPALI/);
  assert.equal(r.gradients[0].style.borderStyle, 'dashed');
  assert.equal(r.button.accessibilityLabel, '3. kart, kapalı');
  assert.ok(!r.button.accessibilityLabel.includes(r.symbol.label));
  assert.equal(r.button.accessibilityState.disabled, false);
  r.button.onPress(); assert.equal(r.presses(), 1);
});

test('open cards show a symbol and open label with a solid frame and no match checkmark', () => {
  for (const symbolSet of ['ion', 'mci']) {
    const r = render({ revealed: true, symbolSet });
    assert.match(r.html, /AÇIK/);
    assert.ok(r.html.includes(`data-icon="${r.symbol.icon}"`));
    assert.ok(!r.html.includes('data-icon="checkmark"'));
    assert.notEqual(r.gradients[1].style.borderStyle, 'dashed');
    assert.equal(r.button.accessibilityLabel, `3. kart, açık, ${r.symbol.label}`);
    assert.equal(r.button.accessibilityState.selected, true);
  }
});

test('matched cards add a checkmark and matched label, keep their symbol and are disabled', () => {
  const r = render({ matched: true });
  assert.match(r.html, /EŞLEŞTİ/); assert.match(r.html, /data-icon="checkmark"/);
  assert.ok(r.html.includes(`data-icon="${r.symbol.icon}"`));
  assert.equal(r.gradients[1].style.borderWidth, 2);
  assert.equal(r.button.accessibilityLabel, `3. kart, eşleşti, ${r.symbol.label}`);
  assert.equal(r.button.disabled, true);
  assert.equal(r.button.accessibilityState.disabled, true);
});

test('state labels and symbol cues remain available at small and large card sizes', () => {
  for (const size of [50, 64, 80, 100]) {
    for (const state of [{}, { revealed: true }, { matched: true }]) {
      const r = render({ ...state, size });
      assert.equal(r.button.style.width, size); assert.equal(r.button.style.height, size);
      assert.equal((r.html.match(/aria-hidden="true"/g) || []).length, 2); // Decorative faces are not separate accessibility items.
      assert.match(r.button.accessibilityLabel, state.matched ? /eşleşti/ : state.revealed ? /açık/ : /kapalı/);
    }
  }
});
