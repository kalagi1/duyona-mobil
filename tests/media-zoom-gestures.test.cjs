const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const path = require('node:path');

function harness() {
  const gestures = [], reports = [];
  const shared = value => ({ value, set(next) { this.value = next; } });
  const create = kind => {
    const handlers = { kind };
    const proxy = new Proxy(handlers, { get(target, prop) {
      if (prop in target) return target[prop];
      return value => { target[prop] = value; return proxy; };
    } });
    gestures.push(handlers); return proxy;
  };
  const Gesture = Object.fromEntries(['Pinch', 'Pan', 'Tap', 'LongPress'].map(kind => [kind, () => create(kind)]));
  for (const method of ['Simultaneous', 'Race', 'Exclusive']) Gesture[method] = (...items) => items;
  function load(file) {
    const mod = { exports: {} };
    const code = babel.transformSync(fs.readFileSync(file, 'utf8'), {
      filename: file, configFile: false, babelrc: false,
      plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const req = name => {
      if (name === 'react') return { useCallback: f => f, useEffect() {}, useState: value => [value, () => {}] };
      if (name === 'react-native') return { StyleSheet: { create: x => x }, View: 'View' };
      if (name === 'react-native-gesture-handler') return { Gesture, GestureDetector: 'GestureDetector' };
      if (name === 'react-native-reanimated') return { __esModule: true, default: { View: 'AnimatedView' },
        useSharedValue: shared, useAnimatedStyle: f => f(), withTiming: x => x, runOnJS: f => f };
      if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.js'));
      return require(name);
    };
    vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(req, mod, mod.exports);
    return mod.exports;
  }
  const Component = load(path.resolve('app/components/feed/ZoomableMedia.jsx')).default;
  Component({ width: 400, height: 800, mediaWidth: 400, mediaHeight: 800, onZoomChange: value => reports.push(value) });
  return { gestures, reports };
}

test('failed pinch recognition cannot undo double-tap zoom', () => {
  const { gestures, reports } = harness();
  const double = gestures.find(g => g.numberOfTaps === 2);
  double.onEnd({ x: 100, y: 200 }, true);
  gestures.find(g => g.kind === 'Pinch').onFinalize();
  assert.deepEqual(reports, [true]);
  double.onEnd({ x: 100, y: 200 }, true);
  assert.deepEqual(reports, [true, false]);
});

test('pinch keeps paging locked while enlarged and releases it at original size', () => {
  const { gestures, reports } = harness();
  const pinch = gestures.find(g => g.kind === 'Pinch');
  pinch.onStart({ focalX: 200, focalY: 400 });
  pinch.onUpdate({ scale: 9, focalX: 200, focalY: 400 });
  pinch.onFinalize();
  assert.deepEqual(reports, [true, true]);
  pinch.onStart({ focalX: 200, focalY: 400 });
  pinch.onUpdate({ scale: 0.1, focalX: 200, focalY: 400 });
  pinch.onFinalize();
  assert.deepEqual(reports, [true, true, true, false]);
});
