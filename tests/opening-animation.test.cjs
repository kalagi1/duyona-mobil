/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRenderer } = require('./helpers/feed-render.cjs');

const root = path.join(__dirname, '..');

function setup({ reduced = false } = {}) {
  const cells = [], effects = [], starts = [], timers = [];
  let cursor = 0;
  class Value {
    constructor(value) { this.value = value; }
    setValue(value) { this.value = value; }
    interpolate(config) { return config; }
  }
  const cell = init => {
    const i = cursor++;
    if (!(i in cells)) cells[i] = init();
    return [cells, i];
  };
  const r = createRenderer(390, 'Açık', {
    react: {
      useState: init => {
        const [, i] = cell(() => (typeof init === 'function' ? init() : init));
        return [cells[i], value => { cells[i] = value; }];
      },
      useRef: init => cells[cell(() => ({ current: init }))[1]],
      useCallback: fn => fn,
      useEffect: fn => { effects.push(fn); },
    },
    'expo-image': { Image: 'Image' },
    '../../assets/images/duyona-splash-motion.webp': 'motion',
    '../../assets/images/opening-clouds-left.webp': 'left',
    '../../assets/images/opening-clouds-right.webp': 'right',
    '../../assets/images/opening-glow.webp': 'glow',
  });
  r.RN.AccessibilityInfo = { isReduceMotionEnabled: () => ({ then(fn) { fn(reduced); return { catch() {} }; } }) };
  r.RN.Animated.Value = Value;
  r.RN.Animated.timing = (value, config) => ({ value, config, start(done) { starts.push({ value, config, done }); }, stop() {} });
  r.RN.Animated.parallel = items => ({ start(done) { starts.push({ items, done }); }, stop() {} });
  r.RN.Easing = { bezier: () => 0, out: fn => fn, quad: () => 0 };
  const Opening = r.load('app/components/OpeningAnimation.jsx').default;
  const render = props => {
    cursor = 0; effects.length = 0;
    const real = global.setTimeout;
    global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
    try {
      const tree = Opening(props);
      effects.forEach(fn => fn());
      return tree;
    } finally { global.setTimeout = real; }
  };
  const images = tree => {
    const found = {};
    const walk = node => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!node?.props) return;
      if (node.type === 'Image') found[typeof node.props.source === 'string' ? node.props.source : 'still'] = node.props;
      walk(node.props.children);
    };
    walk(tree);
    return found;
  };
  const load = (props, handler) => {
    const real = global.setTimeout;
    global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
    try { handler(props); } finally { global.setTimeout = real; }
  };
  return { render, starts, timers, images, load };
}

test('clouds gather once every picture is in, and open only after the lap when the app is ready', () => {
  const { render, starts, timers, images, load } = setup();
  let shown = 0, started = 0;
  const props = { ready: false, onShown: () => { shown++; }, onStarted: () => { started++; } };
  const tree = render(props);
  assert.equal(tree.props.pointerEvents, 'auto');
  const pictures = images(tree);
  load(pictures.motion, p => p.onLoad());
  assert.equal(shown, 1);
  load(pictures.left, p => p.onLoad());
  assert.equal(starts.length, 0);
  load(pictures.right, p => p.onError());
  assert.equal(starts.length, 1);
  assert.equal(starts[0].config.toValue, 0);
  assert.equal(shown, 1);

  assert.equal(started, 0);
  timers.at(-1).fn();
  assert.equal(started, 1);

  const lap = timers.at(-2);
  lap.fn();
  assert.equal(render(props).props.pointerEvents, 'auto');
  assert.equal(starts.length, 1);

  assert.equal(render({ ...props, ready: true }).props.pointerEvents, 'none');
  assert.equal(starts.length, 2);
  starts[1].done();
  assert.equal(render({ ...props, ready: true }), null);
});

test('pictures that never arrive do not keep the app closed', () => {
  const { render, starts, timers } = setup();
  let started = 0;
  render({ ready: false, onStarted: () => { started++; } });
  assert.ok(timers[0].ms <= 700);
  timers[0].fn();
  assert.equal(started, 1);
  render({ ready: true });
  assert.equal(starts.length, 0);
  assert.ok(timers.at(-1).ms <= 2500);
  timers.at(-1).fn();
  assert.equal(render({ ready: true }).props.pointerEvents, 'none');
  assert.equal(starts.length, 1);
});

test('reduced motion shows the still logo without clouds or waiting', () => {
  const { render, images, load, starts } = setup({ reduced: true });
  render({ ready: true });
  const pictures = images(render({ ready: true }));
  assert.deepEqual(Object.keys(pictures).sort(), ['glow', 'still']);
  load(pictures.still, p => p.onLoad());
  assert.equal(render({ ready: true }).props.pointerEvents, 'none');
  assert.equal(starts.length, 1);
});

test('the root file stays light and loads the app only after the animation has started', () => {
  const layout = fs.readFileSync(path.join(root, 'app/_layout.tsx'), 'utf8');
  const imports = [...layout.matchAll(/^import .* from "(.+)";$/gm)].map(match => match[1]).sort();
  assert.deepEqual(imports, ['./components/OpeningAnimation', 'expo-splash-screen', 'react']);
  assert.match(layout, /<OpeningAnimation ready=\{ready\} onShown=\{hideNativeSplash\} onStarted=\{loadApp\} \/>/);
  assert.match(layout, /if \(ready\) hideNativeSplash\(\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'app/components/OpeningAnimation.jsx'), 'utf8'), /from "react-native-reanimated"/);
  const app = fs.readFileSync(path.join(root, 'app/_navigation/AppRoot.tsx'), 'utf8');
  assert.match(app, /if \(!appReady\) return;\s+onReady\(\);/);
});
