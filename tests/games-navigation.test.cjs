const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

function constant(file, name, scope = {}) {
  const source = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  let initializer;
  function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) initializer = node.initializer.getText(ast); ts.forEachChild(node, visit); }
  visit(ast); assert.ok(initializer, name);
  return vm.runInNewContext('(' + initializer + ')', scope);
}
test('settings omits games without empty sections or changes to neighboring navigation', () => {
  const sections = constant('app/profile/menu.jsx', 'SETTINGS_SECTIONS', { CLOSE_FRIENDS: { primary: '#2E7D32' } });
  assert.deepEqual(Array.from(sections, section => section.title), ['Hesabım', 'Bağlantılar', 'İçeriklerim', 'Gizlilik ve Güvenlik', 'Destek ve Bilgi']);
  assert.ok(sections.every(section => section.items.length > 0));
  const routes = sections.flatMap(section => section.items.map(item => item.route));
  assert.ok(routes.includes('/profile/account'));
  assert.ok(routes.includes('/profile/privacy'));
  assert.ok(!routes.some(route => /games|game-2048|snake|son-yaprak|sudoku|memory-game|stroop/.test(route || '')));
});

test('discover and profile shortcuts retain the same six-game destination', () => {
  const discover = constant('app/discover/index.jsx', 'DISCOVER_CARDS').find(item => item.id === 'games');
  assert.equal(discover.route, '/games');
  const r = createRenderer(320);
  const Shortcuts = r.load('app/components/ProfileShortcuts.jsx').default;
  const tree = Shortcuts();
  const button = tree.props.children.find(node => node.props.accessibilityLabel === 'Oyunlar');
  assert.ok(button); button.props.onPress();
  assert.deepEqual(r.calls, ['/games']);
});

test('shared games hub retains all seven launch actions and existing game routes', () => {
  const cards = constant('app/games/index.jsx', 'GAME_CARDS');
  assert.equal(cards.length, 7);
  assert.equal(new Set(cards.map(card => card.route)).size, 7);
  const expected = ['/profile/son-yaprak', '/sudoku', '/profile/snake', '/profile/game-2048', '/profile/memory-game', '/profile/stroop', '/profile/mangala'];
  for (const width of [320, 390, 768]) {
    const r = createRenderer(width, 'Açık', {
      '../components/AppHeader': { __esModule: true, default: () => null },
      'expo-status-bar': { StatusBar: () => null },
      '@expo/vector-icons': { Ionicons: () => null, MaterialCommunityIcons: () => null },
      'react-native-safe-area-context': { SafeAreaView: require('react-native-web').View },
    });
    const Hub = r.load('app/games/index.jsx').default;
    renderToStaticMarkup(React.createElement(Hub));
    const buttons = r.interactions.filter(button => button.accessibilityRole === 'button');
    assert.equal(buttons.length, 7);
    for (const button of buttons) button.onPress();
    assert.deepEqual(r.calls, expected);
  }
  for (const route of expected) assert.ok([`app${route}.jsx`, `app${route}/index.jsx`].some(file => fs.existsSync(file)), route);
});
