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
    'react-native-reanimated': { useReducedMotion: () => reduced },
    'expo-image': { Image: 'Image' },
    '../../assets/images/duyona-splash-motion.webp': 'motion',
    '../../assets/images/opening-clouds-left.webp': 'left',
    '../../assets/images/opening-clouds-right.webp': 'right',
    '../../assets/images/opening-glow.webp': 'glow',
  });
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
  let shown = 0;
  const props = { ready: false, onShown: () => { shown++; } };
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

  const lap = timers.at(-1);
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
  render({ ready: true });
  assert.equal(starts.length, 0);
  assert.ok(timers.at(-1).ms <= 2500);
  timers.at(-1).fn();
  assert.equal(render({ ready: true }).props.pointerEvents, 'none');
  assert.equal(starts.length, 1);
});

test('reduced motion shows the still logo without clouds or waiting', () => {
  const { render, images, load, starts } = setup({ reduced: true });
  const pictures = images(render({ ready: true }));
  assert.deepEqual(Object.keys(pictures).sort(), ['glow', 'still']);
  load(pictures.still, p => p.onLoad());
  assert.equal(render({ ready: true }).props.pointerEvents, 'none');
  assert.equal(starts.length, 1);
});

test('layout keeps the native splash until the logo or the app is ready', () => {
  const layout = fs.readFileSync(path.join(root, 'app/_layout.tsx'), 'utf8');
  assert.match(layout, /<OpeningAnimation ready=\{ready\} onShown=\{hideNativeSplash\} \/>/);
  assert.match(layout, /if \(!appReady\) return;\s+hideNativeSplash\(\);\s+onReady\(\);/);
  assert.match(layout, /Boolean\(fontsLoaded \|\| fontError\) && hydrationDone/);
});
