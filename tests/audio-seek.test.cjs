const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');

const file = process.env.SEEK_FILE || 'app/components/feed/AudioSeekWave.jsx';
const code = babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] }).code;

// Bileşeni ekransız çalıştırır; her render() çağrısı gerçek bir yeniden çizim gibi davranır.
function mount() {
  const slots = [];
  let i = 0;
  const memo = (make, deps) => {
    const slot = slots[i] || (slots[i] = {});
    i += 1;
    if (!slot.deps || deps.some((d, k) => !Object.is(d, slot.deps[k]))) { slot.value = make(); slot.deps = deps; }
    return slot.value;
  };
  const react = {
    ...React,
    useState: (initial) => {
      const slot = slots[i] || (slots[i] = { value: typeof initial === 'function' ? initial() : initial });
      i += 1;
      return [slot.value, (next) => { slot.value = next; }];
    },
    useMemo: memo,
    useCallback: (fn, deps) => memo(() => fn, deps),
    useEffect: (fn, deps) => { memo(fn, deps); },
  };
  const mod = { exports: {} };
  const mocks = { react, 'react-native': RN, './styles': { styles: {} }, '../../src/theme/feedAppearance': { useFeedStyles: (s) => s } };
  vm.runInThisContext('(function(require,module,exports){' + code + '\n})')((name) => mocks[name] || require(name), mod, mod.exports);
  const log = [];
  const render = () => {
    i = 0;
    return mod.exports.AudioSeekWave({
      progress: 0,
      onSeekStart: () => log.push(['start']),
      onSeekPreview: (r) => log.push(['preview', r]),
      onSeekCommit: (r) => log.push(['commit', r]),
      onSeekEnd: () => log.push(['end']),
    }).props;
  };
  return { render, log };
}

let clock = 1;
const touch = (pageX, previousPageX, locationX, active = 1) => {
  clock += 16;
  const record = { touchActive: active > 0, startPageX: 100, startPageY: 0, startTimeStamp: 1, currentPageX: pageX, currentPageY: 0, currentTimeStamp: clock, previousPageX, previousPageY: 0, previousTimeStamp: clock - 16 };
  return { nativeEvent: { locationX, pageX, touches: [], changedTouches: [] }, touchHistory: { numberActiveTouches: active, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: clock, touchBank: [record] }, persist() {}, cancelable: false };
};

test('parmak çubuktan taşıp locationX sıfırlansa da kayıt parmağı izler', () => {
  const { render, log } = mount();
  render().onLayout({ nativeEvent: { layout: { width: 200 } } });
  // Çubuğun 20. noktasına dokun, 100 birim sağa kay; locationX ise başka görünüme göre 3 gelsin.
  let props = render();
  props.onResponderGrant(touch(100, 100, 20));
  props = render();
  props.onResponderMove(touch(150, 100, 3));
  props = render();
  props.onResponderMove(touch(200, 150, 3));
  props = render();
  props.onResponderRelease(touch(200, 200, 3, 0));
  assert.deepEqual(log, [['start'], ['preview', 0.1], ['preview', 0.35], ['preview', 0.6], ['commit', 0.6], ['end']]);
});

test('çubuğun dışına sürükleme başta ve sonda durur', () => {
  const { render, log } = mount();
  render().onLayout({ nativeEvent: { layout: { width: 200 } } });
  const props = render();
  props.onResponderGrant(touch(100, 100, 20));
  props.onResponderMove(touch(900, 100, 0));
  props.onResponderMove(touch(-900, 900, 0));
  assert.deepEqual(log.filter(([k]) => k === 'preview').map(([, r]) => r), [0.1, 1, 0]);
});
