const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const { StyleSheet } = require('react-native-web');
const babel = require('@babel/core');
const file = 'app/components/games/SnakeGame.jsx';
const { code } = babel.transformSync(fs.readFileSync(file, 'utf8') + '\nexport { randFood, snakeStyles, CELL };', {
  filename: file, babelrc: false, configFile: false,
  plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
});

function setup({ snake, food, random = Math.random } = {}) {
  let cursor = 0, refCursor = 0, sharedCursor = 0, updateGesture, beginGesture, tick, tickDelay;
  const states = [], refs = [], effects = [], shared = [], timings = [], deliveredDirections = [], stateWrites = [];
  if (snake) states[0] = snake.length;
  if (food) states[1] = food;
  states[5] = true;
  const Value = class { constructor(value) { this.value = value; } setValue(value) { this.value = value; } };
  const animation = { start() {}, stop() {} };
  const gesture = { enabled() { return this; }, minDistance() { return this; }, maxPointers() { return this; }, shouldCancelWhenOutside() { return this; }, onBegin(fn) { beginGesture = fn; return this; }, onUpdate(fn) { updateGesture = fn; return this; } };
  const mocks = {
    react: {
      ...React,
      useState: initial => {
        const key = cursor++;
        if (!(key in states)) states[key] = typeof initial === 'function' ? initial() : initial;
        return [states[key], value => {
          stateWrites.push(key);
          states[key] = typeof value === 'function' ? value(states[key]) : value;
        }];
      },
      useRef: initial => {
        const key = refCursor++;
        const value = key === 0 ? { ...initial, snake: snake ?? initial.snake, food: food ?? initial.food } : initial;
        return refs[key] ||= { current: value };
      },
      useCallback: fn => fn,
      useMemo: fn => fn(),
      useEffect: fn => effects.push(fn),
    },
    'react-native': { StyleSheet, Dimensions: { get: () => ({ width: 390 }) }, Animated: { Value, View: 'AnimatedView', loop: () => animation, sequence: () => animation, timing: () => animation }, StatusBar: { setBackgroundColor() {}, setBarStyle() {} }, Text: 'Text', View: 'View', TouchableOpacity: 'Button' },
    'react-native-reanimated': {
      __esModule: true,
      default: { View: 'AnimatedSegment' },
      Easing: { linear: 'linear' },
      useSharedValue: value => shared[sharedCursor++] ??= { value },
      useAnimatedStyle: fn => fn(),
      withTiming: (value, options) => { timings.push(options); return value; },
    },
    'react-native-worklets': {
      scheduleOnUI: callback => callback(),
      scheduleOnRN: (callback, direction) => { deliveredDirections.push(direction); callback(direction); },
    },
    'react-native-gesture-handler': { Gesture: { Pan: () => gesture }, GestureDetector: 'GestureDetector', GestureHandlerRootView: 'GestureRoot' },
    'react-native-safe-area-context': { SafeAreaView: 'Safe' },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    '@react-native-async-storage/async-storage': { getItem: async () => null, setItem: async () => {} },
    '../../src/services/gameScores': { fetchGameBestScore: async () => 0, syncGameBestScore: async () => {} },
    './GameDirections': { __esModule: true, default: 'Directions' },
    '../AppHeader': { __esModule: true, default: 'Header' },
    './GameHowTo': { __esModule: true, default: () => null, HowToButton: () => null, useGameHowTo: () => ({ visible: false, open() {}, close() {} }) },
  };
  const mod = { exports: {} };
  vm.runInNewContext(code, { require: name => name in mocks ? mocks[name] : require(name), module: mod, exports: mod.exports, Math: Object.assign(Object.create(Math), { random }), setInterval: (fn, delay) => { tick = fn; tickDelay = delay; return 1; }, clearInterval() {} }, { filename: file });
  let tree;
  const render = () => { cursor = 0; refCursor = 0; sharedCursor = 0; tree = mod.exports.default({ onBack() {} }); };
  const find = (predicate, node = tree) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(n => find(predicate, n)) : [...(predicate(node) ? [node] : []), ...(node.props?.children !== undefined ? find(predicate, node.props.children) : [])];
  render();
  return { ...mod.exports, states, timings, deliveredDirections, stateWrites,
    delay: () => tickDelay,
    getSnake: () => refs[0].current.snake,
    press(label) { find(n => n.props?.accessibilityLabel === label)[0].props.onPress(); render(); },
    foodStyle() { return StyleSheet.flatten(find(n => n.type === "AnimatedView")[0].props.style); },
    layout(width, height) { find(n => n.props?.onLayout)[0].props.onLayout({ nativeEvent: { layout: { width, height } } }); render(); },
    startEffects() { effects.splice(0).forEach(fn => fn()); },
    swipe(x, y) { this.swipePath([[x, y]]); },
    swipePath(points) {
      beginGesture();
      for (const [translationX, translationY] of points) updateGesture({ translationX, translationY });
      render();
    },
    headTranslation(fraction) {
      const head = find(n => n.props?.frame && n.props.index === 0)[0];
      head.props.progress.value = fraction;
      return head.type.type(head.props).props.style[2].transform;
    },
    step() { tick(); render(); },
  };
}

const insideRoundedCard = (x, y, width, height, radius) => {
  if (x < 0 || y < 0 || x > width || y > height) return false;
  const cx = Math.max(radius, Math.min(width - radius, x));
  const cy = Math.max(radius, Math.min(height - radius, y));
  return Math.hypot(x - cx, y - cy) <= radius + 1e-6;
};

test('all four corner cells keep the entire pulsing apple and snake head inside the card', () => {
  const h = setup();
  const card = StyleSheet.flatten(h.snakeStyles.gameCard), food = StyleSheet.flatten(h.snakeStyles.food);
  const head = { ...StyleSheet.flatten(h.snakeStyles.segment), ...StyleSheet.flatten(h.snakeStyles.head) };
  const actualFood = h.foodStyle();
  const offset = actualFood.left - h.states[1].x * h.CELL;
  assert.equal(offset, (h.CELL - food.width) / 2);
  assert.equal(actualFood.top - h.states[1].y * h.CELL, offset);
  for (const [width, height] of [[288, 320], [358, 481], [398, 660], [728, 760]]) {
    const inset = card.padding + card.borderWidth;
    const areaWidth = width - inset * 2, areaHeight = height - inset * 2;
    const cols = Math.floor(areaWidth / h.CELL), rows = Math.floor(areaHeight / h.CELL);
    for (const x of [0, cols - 1]) for (const y of [0, rows - 1]) {
      for (const scale of [1, 1.3]) {
        const left = x * h.CELL + offset - food.width * (scale - 1) / 2;
        const top = y * h.CELL + offset - food.height * (scale - 1) / 2;
        assert.ok(left >= 0 && top >= 0);
        assert.ok(left + food.width * scale <= areaWidth && top + food.height * scale <= areaHeight);
        for (const dx of [0, food.width * scale]) for (const dy of [0, food.height * scale]) assert.ok(insideRoundedCard(inset + left + dx, inset + top + dy, width, height, card.borderRadius));
      }
      for (const dx of [0, head.width]) for (const dy of [0, head.height]) assert.ok(insideRoundedCard(inset + x * h.CELL + dx, inset + y * h.CELL + dy, width, height, card.borderRadius));
    }
  }
});

test('food generation can select each fully visible corner without overlapping the snake', () => {
  for (const x of [0, 13]) for (const y of [0, 19]) {
    let i = 0;
    const values = [x ? 0.999 : 0, y ? 0.999 : 0];
    const h = setup({ random: () => values[i++ % 2] });
    const food = h.randFood([{ x: 5, y: 5 }], 20, 14);
    assert.equal(food.x, x); assert.equal(food.y, y);
  }
});

test('the snake can enter and eat an apple in each corner using the real movement loop', () => {
  const cols = 14, rows = 20;
  for (const x of [0, cols - 1]) for (const y of [0, rows - 1]) {
    const h = setup({ snake: [{ x: x === 0 ? 1 : cols - 2, y: y === 0 ? 1 : rows - 2 }], food: { x, y }, random: () => 0.5 });
    h.layout(cols * h.CELL, rows * h.CELL);
    h.startEffects();
    h.swipe(0, y === 0 ? -20 : 20); h.step();
    h.swipe(x === 0 ? -20 : 20, 0); h.step();
    assert.equal(h.getSnake()[0].x, x); assert.equal(h.getSnake()[0].y, y);
    assert.equal(h.states[2], 10);
    assert.equal(h.states[0], 2);
    assert.equal(h.states[4], false);
  }
});

test('a continuous sharp turn preserves both directions, with one JS delivery per change', () => {
  const h = setup();
  h.startEffects();
  h.swipePath([[2, -3], [1, -12], [0, -24], [-12, -25], [-24, -26]]);
  assert.deepEqual(h.deliveredDirections, ['UP', 'LEFT']);
  h.step();
  assert.equal(h.getSnake()[0].x, 5);
  assert.equal(h.getSnake()[0].y, 4);
  h.step();
  assert.equal(h.getSnake()[0].x, 4);
  assert.equal(h.getSnake()[0].y, 4);
});

test('reversals are ignored and ordinary movement animates linearly for the full tick without React state writes', () => {
  const h = setup();
  h.startEffects();
  h.swipe(-20, 0);
  h.stateWrites.length = 0;
  h.step();
  assert.equal(h.getSnake()[0].x, 6);
  assert.equal(h.getSnake()[0].y, 5);
  assert.deepEqual(h.stateWrites, []);
  assert.equal(h.timings.length, 1);
  assert.equal(h.timings[0].duration, h.delay());
  assert.equal(h.timings[0].easing, 'linear');
  assert.equal(h.headTranslation(0.5)[0].translateX, 5.5 * h.CELL);
});


test('relaxed default pace and normal pace both drive the real timer and pause on speed changes', () => {
  const r = setup(); r.startEffects();
  assert.equal(r.delay(), 220);
  r.press('Normal hız'); assert.equal(r.states[5], false);
  r.press('Yılanı başlat'); r.startEffects();
  assert.equal(r.delay(), 160);
});
