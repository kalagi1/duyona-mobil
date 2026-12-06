const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

for (const width of [320, 390, 430]) test(`memory and Stroop open with readable instructions at ${width}px`, () => {
  for (const [file, expected] of [['MemoryGame', 'İki kart aç, aynı sembolleri bul'], ['StroopGame', 'Yazının rengini seç']]) {
    const r = createRenderer(width, 'Açık', {
      'expo-haptics': {},
      '@expo/vector-icons': { Ionicons: () => null, MaterialIcons: () => null, MaterialCommunityIcons: () => null },
      'react-native-safe-area-context': { SafeAreaView: RN.View },
      '../AppHeader': { __esModule: true, default: props => React.createElement(RN.Text, null, props.subtitle) },
      '../../src/services/gameScores': { fetchGameBestScore: async () => 0, syncGameBestScore: async () => {} },
    });
    const Game = r.load(`app/components/games/${file}.jsx`).default;
    const html = renderToStaticMarkup(React.createElement(Game, { onBack() {} }));
    assert.ok(html.includes(expected));
    if (file === 'StroopGame') {
      const choices = r.interactions.filter(button => button.accessibilityLabel?.endsWith('rengini seç'));
      assert.equal(choices.length, 6);
      for (const choice of choices) assert.ok(RN.StyleSheet.flatten(choice.style).height >= 48);
      assert.ok(html.includes('Kırmızı') && html.includes('dokun') && html.includes('60 sn') && html.includes('Yazıya değil'));
      assert.ok(r.interactions.some(button => button.accessibilityLabel === 'Stroop başla'));
    }
  }
});

test('direction buttons provide four large independent touch actions', () => {
  const r = createRenderer(320);
  const Directions = r.load('app/components/games/GameDirections.jsx').default;
  const moves = [];
  renderToStaticMarkup(React.createElement(Directions, { onDirection: direction => moves.push(direction) }));
  assert.equal(r.interactions.length, 4);
  for (const button of r.interactions) {
    const style = RN.StyleSheet.flatten(button.style);
    assert.ok(style.width >= 44 && style.height >= 44);
    button.onPress();
  }
  assert.deepEqual(moves, ['left', 'up', 'down', 'right']);
});
