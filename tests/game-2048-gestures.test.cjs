const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const { StyleSheet } = require('react-native-web');
const babel = require('@babel/core');
const generate = require('@babel/generator').default;
const traverse = require('@babel/traverse').default;

function screenOptions(file, screen) {
  const ast = babel.parseSync(fs.readFileSync(file, 'utf8'), { babelrc: false, configFile: false, parserOpts: { plugins: ['jsx', 'typescript'] } });
  let expression;
  traverse(ast, { JSXOpeningElement({ node }) {
    if (node.name.type !== 'JSXMemberExpression' || node.name.object.name !== 'Stack' || node.name.property.name !== 'Screen') return;
    if (!node.attributes.some(a => a.name?.name === 'name' && a.value?.value === screen)) return;
    expression = node.attributes.find(a => a.name?.name === 'options').value.expression;
  } });
  assert.ok(expression, `${file}: ${screen}`);
  return vm.runInNewContext(`pathname => (${generate(expression).code})`, require('./helpers/feed-render.cjs').createRenderer().load('app/src/lib/settingsNavigation.js'));
}

function compile(file, mocks, exportDefault = true) {
  const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] });
  const mod = { exports: {} };
  vm.runInNewContext(code, { require: name => name in mocks ? mocks[name] : name.endsWith("/lib/game2048") ? compile("app/src/lib/game2048.js", mocks, false) : require(name), module: mod, exports: mod.exports, Math: Object.assign(Object.create(Math), { random: () => 0 }) }, { filename: file });
  return exportDefault ? mod.exports.default : mod.exports;
}

function setup({ deferAnimations = false, game } = {}) {
  let cursor = 0, refCursor = 0, hookCursor = 0, backCount = 0, endGesture, dirty;
  const engine = compile('app/src/lib/game2048.js', {}, false);
  const initial = engine.createGame({position:0,value:0}, {position:0,value:0});
  initial.board = engine.emptyBoard(); initial.board[1][1] = 2;
  const states = [game || initial], refs = [], hooks = [], effects = [], completions = [], config = {}, timings = [];
  const depsChanged = (previous, next) => !previous || next.some((dep, index) => !Object.is(dep, previous[index]));
  class Value {
    constructor(value) { this.value = value; }
    interpolate({ outputRange }) { return outputRange; }
  }
  const timing = (value, options) => {
    timings.push(options);
    return {
      start(callback) {
        const finish = () => { value.value = options.toValue; callback({ finished: true }); };
        if (deferAnimations) completions.push(finish);
        else finish();
      },
      stop() {},
    };
  };
  const pan = {};
  for (const name of ['runOnJS', 'enabled', 'minDistance', 'maxPointers', 'shouldCancelWhenOutside']) pan[name] = value => { config[name] = value; return pan; };
  pan.onEnd = callback => { endGesture = callback; return pan; };
  const Component = compile('app/components/games/Game2048.jsx', {
    react: {
      ...React,
      useState: initial => {
        const key = cursor++;
        if (!(key in states)) states[key] = typeof initial === 'function' ? initial() : initial;
        return [states[key], value => {
          const next = typeof value === 'function' ? value(states[key]) : value;
          dirty ||= !Object.is(next, states[key]);
          states[key] = next;
        }];
      },
      useRef: initial => refs[refCursor++] ??= { current: initial },
      useCallback(fn, deps) {
        const key = hookCursor++;
        if (depsChanged(hooks[key]?.deps, deps)) hooks[key] = { deps, fn };
        return hooks[key].fn;
      },
      useMemo(fn) { return fn(); },
      useEffect(fn, deps) {
        const key = hookCursor++;
        const previous = hooks[key];
        if (!depsChanged(previous?.deps, deps)) return;
        effects.push(() => {
          previous?.cleanup?.();
          hooks[key] = { deps, cleanup: fn() };
        });
      },
    },
    'react-native': { Animated: { Value, View: 'AnimatedView', timing }, Easing: { cubic: 'cubic', out: curve => curve }, StyleSheet, useWindowDimensions: () => ({ width: 390, height: 844 }), StatusBar: { setBackgroundColor() {}, setBarStyle() {} }, Text: 'Text', View: 'View', TouchableOpacity: 'Button' },
    'react-native-gesture-handler': { Gesture: { Pan: () => pan }, GestureDetector: 'GestureDetector' },
    'react-native-safe-area-context': { SafeAreaView: 'Safe' },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    '@react-native-async-storage/async-storage': { getItem: async () => null, setItem: async () => {} },
    '../../src/services/gameScores': { fetchGameBestScore: async () => 0, syncGameBestScore: async () => {} },
    './GameDirections': { __esModule: true, default: 'Directions' },
    '../AppHeader': { __esModule: true, default: 'Header' },
    './GameHowTo': { __esModule: true, default: () => null, HowToButton: () => null, useGameHowTo: () => ({ visible: false, open() {}, close() {} }) },
  });
  let tree;
  const render = () => {
    do {
      dirty = false;
      cursor = 0; refCursor = 0; hookCursor = 0;
      tree = Component({ onBack: () => { backCount++; } });
      effects.splice(0).forEach(fn => fn());
    } while (dirty);
  };
  const find = (predicate, node = tree) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(n => find(predicate, n)) : [...(predicate(node) ? [node] : []), ...(node.props?.children !== undefined ? find(predicate, node.props.children) : [])];
  render();
  return {
    states, config, find, timings,
    press(label) { find(n => n.props?.accessibilityLabel === label)[0].props.onPress(); render(); },
    get backCount() { return backCount; },
    swipe(dx, dy, extra = {}, success = true) { endGesture({ translationX: dx, translationY: dy, ...extra }, success); render(); },
    finishAnimations() {
      while (completions.length) {
        completions.shift()();
        render();
      }
    },
  };
}

test('2048 and Snake disable edge and full-screen back gestures in both navigation layers', () => {
  const parent = screenOptions('app/_navigation/AppRoot.tsx', 'profile');
  for (const path of ['/profile/game-2048', '/profile/snake']) {
    for (const options of [parent(path), screenOptions('app/profile/_layout.jsx', path.split('/').at(-1))(path)]) {
      assert.equal(options.gestureEnabled, false);
      assert.equal(options.fullScreenGestureEnabled, false);
    }
  }
  assert.equal(parent('/profile/menu').gestureEnabled, true);
  assert.equal(parent('/profile/menu').fullScreenGestureEnabled, true);
  assert.equal(parent('/profile/account').gestureEnabled, false);
  assert.equal(parent('/profile/account').fullScreenGestureEnabled, false);
});

test('four directional swipes move tiles without invoking back navigation', () => {
  for (const [dx, dy, row, col] of [[-100,0,1,0],[100,0,1,3],[0,-100,0,1],[0,100,3,1]]) {
    const h = setup(); h.swipe(dx, dy);
    assert.equal(h.states[0].board[row][col], 2);
    assert.equal(h.backCount, 0);
    assert.equal(h.find(n => n.type === 'GestureDetector').length, 1);
    assert.equal(h.config.shouldCancelWhenOutside, false);
    assert.equal(h.config.maxPointers, 1);
  }
});

test('rapid edge-originating swipes use the latest board without navigation or lost tiles', () => {
  const engine = compile('app/src/lib/game2048.js', {}, false);
  for (const origin of [0, 1, 389, 390]) {
    const h = setup({ deferAnimations: true });
    let expected = h.states[0];
    for (let i = 0; i < 20; i++) {
      expected = engine.moveGame(expected, i % 2 ? 'right' : 'left', { position: 0, value: 0 });
      h.swipe(i % 2 ? 200 : -200, 0, { absoluteX: origin, x: origin, velocityX: 3000 });
    }
    assert.equal(h.backCount, 0);
    assert.equal(h.timings.length, 1);
    h.finishAnimations();
    assert.ok(h.states[0].moves > 1);
    assert.equal(h.states[0].board.flat().reduce((a,b)=>a+b,0), 2 + 2 * h.states[0].moves);
    assert.equal(JSON.stringify(h.states[0]), JSON.stringify(expected));
    assert.equal(h.backCount, 0);
  }
});

test('merging tiles travel from their original cells before showing the merged and spawned numbers', () => {
  const engine = compile('app/src/lib/game2048.js', {}, false);
  const game = engine.createGame({ position: 0, value: 0 }, { position: 0, value: 0 });
  game.board = engine.emptyBoard();
  game.board[1] = [0, 2, 0, 2];
  const h = setup({ deferAnimations: true, game });
  h.swipe(-90, 0);
  const layer = h.find(node => node.props?.transition)[0];
  const tiles = layer.type(layer.props).props.children;
  assert.equal(tiles.length, 2);
  assert.ok(tiles.every(tile => tile.props.value === 2));
  const step = layer.props.cellSize + 8;
  assert.equal(tiles[0].props.style.transform[0].translateX[1], -step);
  assert.equal(tiles[1].props.style.transform[0].translateX[1], -3 * step);
  assert.equal(h.states[0].score, 0);
  assert.equal(h.timings[0].useNativeDriver, true);
  h.finishAnimations();
  assert.equal(h.find(node => node.props?.transition).length, 0);
  assert.equal(h.states[0].board[1][0], 4);
  assert.equal(h.states[0].board[0][0], 2);
  assert.equal(h.states[0].score, 4);
});

test('a fresh game cancels the active slide and discards old queued moves', () => {
  const h = setup({ deferAnimations: true });
  h.swipe(-90, 0);
  h.swipe(90, 0);
  h.press('Yeni Oyun');
  const board = h.states[0].board;
  h.finishAnimations();
  assert.equal(h.states[0].moves, 0);
  assert.equal(h.states[0].board, board);
  assert.equal(h.timings.length, 1);
});

test('cancelled swipes and short touches do not perform moves; the separate back button works', () => {
  const h = setup(); h.swipe(100, 0, {}, false); h.swipe(5, 4);
  assert.equal(h.states[0].board.flat().filter(Boolean).length, 1);
  assert.equal(h.backCount, 0);
  const header = h.find(n => n.type === 'Header')[0];
  assert.equal(header.props.showBack, true);
  header.props.onBackPress();
  assert.equal(h.backCount, 1);
  let routeBack = 0;
  const Screen = compile('app/profile/game-2048.jsx', { 'expo-router': { router: { back: () => { routeBack++; } } }, '../components/games/Game2048': { __esModule: true, default: 'Game2048' } });
  Screen().props.onBack(); assert.equal(routeBack, 1);
});


test('winning can continue, loss blocks swipes, and restarting keeps the best score', () => {
  const engine = compile('app/src/lib/game2048.js', {}, false);
  const initial = engine.createGame({position:0,value:0}, {position:0,value:0}, 4000);
  const board = engine.emptyBoard(); board[0][0] = 2048;
  const won = setup({ game: { ...initial, board, score: 2048, hasWon: true, status: 'won' } });
  assert.equal(won.config.enabled, false);
  won.press('Devam Et');
  assert.equal(won.states[0].status, 'playing');
  assert.equal(won.config.enabled, true);
  won.press('Yeni Oyun');
  assert.equal(won.states[0].score, 0);
  assert.equal(won.states[0].bestScore, 4000);
  assert.equal(won.states[0].board.flat().filter(Boolean).length, 2);
  const lost = setup({ game: { ...initial, status: 'lost' } });
  assert.equal(lost.config.enabled, false);
  const before = JSON.stringify(lost.states[0]); lost.swipe(100, 0);
  assert.equal(JSON.stringify(lost.states[0]), before);
  lost.press('Tekrar Oyna');
  assert.equal(lost.states[0].status, 'playing');
});
