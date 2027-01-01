const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');

const compile = (file) => babel.transformSync(fs.readFileSync(file, 'utf8'), {
  filename: file, babelrc: false, configFile: false,
  plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
}).code;

const guideCode = compile('app/components/RoomsEmptyGuide.jsx');
const personCode = compile('app/components/RoomsGuidePerson.jsx');
const svg = (tag) => function SvgStub({ children, d }) { return React.createElement(tag, { d }, children); };

// reduced: telefonda "hareketi azalt" acik. Odak etkisi elle calistirilir.
function setup({ planned, reduced = false, tabOpen = true }) {
  const log = { loops: [], icons: [], ranges: [], focus: null };
  const interpolate = RN.Animated.Value.prototype.interpolate;
  const mocks = {
    react: {
      ...React,
      useState: (initial) => {
        const state = React.useState(initial);
        return typeof initial === 'function' ? state : [reduced, state[1]];
      },
    },
    'react-native': {
      ...RN,
      Animated: {
        ...RN.Animated,
        Value: class extends RN.Animated.Value {
          constructor(value) { super(value); log.time = this; }
          interpolate(config) { log.ranges.push(config); return interpolate.call(this, config); }
        },
        timing: (value, config) => ({ value, config }),
        loop: (animation) => {
          const loop = { ...animation, running: false, start() { this.running = true; }, stop() { this.running = false; } };
          log.loops.push(loop);
          return loop;
        },
      },
    },
    'expo-router': { useFocusEffect: (effect) => { log.focus = effect; } },
    '../src/lib/safeNavigation': { useIsFocused: () => tabOpen },
    '@expo/vector-icons': { Ionicons: ({ name }) => { log.icons.push(name); return null; } },
    '../src/theme/emptyState': { EMPTY_DESCRIPTION: {} },
    '../../assets/images/notification-icon-duyona.png': { uri: '/logo.png' },
    'react-native-svg': { __esModule: true, default: svg('svg'), Circle: svg('circle'), Ellipse: svg('ellipse'), Path: svg('path'), Rect: svg('rect') },
  };
  const load = (code) => {
    const mod = { exports: {} };
    vm.runInThisContext(`(function(require,module,exports){${code}\n})`)((name) => mocks[name] ?? require(name), mod, mod.exports);
    return mod.exports;
  };
  mocks['./RoomsGuidePerson'] = load(personCode);
  const mod = { exports: load(guideCode) };
  log.html = renderToStaticMarkup(React.createElement(mod.exports.default, { planned }));
  return log;
}
const STEPS = ['Yerini ayır', 'Biz haber verelim', 'Dokun, odaya katıl', 'İstersen sadece dinle', 'İstersen sen de anlat'];
const count = (html, text) => html.split(`>${text}<`).length - 1;

test('with planned rooms it tells reserving, the notification, joining, listening and speaking in that order', () => {
  const { html } = setup({ planned: true });
  const order = STEPS.map((text) => html.indexOf(`>${text}<`));
  assert.ok(order.every((index) => index > 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  // Sahnedeki dugme, bildirim ve balonlar gercek ekrandaki yazilarla ayni kalmali.
  for (const text of ['Yer Ayırt', 'Yerin Ayrıldı', 'Grup sohbeti başladı', 'Şimdi katılabilirsin.', 'Hoş geldin!', 'İyi ki geldim.']) assert.equal(count(html, text), 1);
  const rooms = fs.readFileSync('app/components/Rooms.jsx', 'utf8');
  assert.ok(rooms.includes('"Yer Ayırt"') && rooms.includes('"Yerin Ayrıldı"'));
});

test('without planned rooms it never talks about reserving a place', () => {
  const { html } = setup({ planned: false });
  for (const text of ['Yerini ayır', 'Yer Ayırt', 'Yerin Ayrıldı', 'yerin seni bekliyor']) assert.ok(!html.includes(text));
  assert.ok(!html.includes('aşağıdan'));
  assert.ok(html.includes('Yukarıdan bildirimi aç'));
  assert.ok(html.includes('Grup sohbeti başladı') && html.includes('Masada sana da yer var.'));
});

test('the words are read once as one sentence and the drawing is hidden from screen readers', () => {
  const { html } = setup({ planned: true });
  assert.match(html, /aria-label="Yerini ayır\. [^"]*Biz haber verelim\. [^"]*Dokun, odaya katıl\. [^"]*İstersen sadece dinle\. [^"]*İstersen sen de anlat\. [^"]*"/);
});

test('it runs natively only while the tab is open and starts over each time', () => {
  for (const [planned, from, duration] of [[true, 0, 27700], [false, 3.4, 24300]]) {
    const log = setup({ planned });
    assert.equal(log.loops.length, 0);
    const leave = log.focus();
    const [loop] = log.loops;
    assert.equal(loop.running, true);
    assert.equal(loop.config.useNativeDriver, true);
    assert.equal(loop.config.toValue, 27.7);
    assert.equal(Math.round(loop.config.duration), duration);
    leave();
    assert.equal(loop.running, false);
    log.time.setValue(2);
    log.focus();
    assert.equal(log.time.__getValue(), from);
  }
});

test('it stays stopped while another tab is open', () => {
  // Sekme bilgisi expo-router'dan gelmez; oradaki odak acik kalsa da animasyon calismamali.
  const log = setup({ planned: true, tabOpen: false });
  assert.equal(log.focus(), undefined);
  assert.equal(log.loops.length, 0);
});

test('every timeline is in order, fits the loop and leaves the seat empty again at the end', () => {
  for (const planned of [true, false]) {
    const { ranges } = setup({ planned });
    assert.ok(ranges.length > 20);
    for (const { inputRange, outputRange } of ranges) {
      assert.equal(inputRange.length, outputRange.length);
      inputRange.reduce((before, now) => { assert.ok(now >= before, inputRange.join()); return now; });
      assert.ok(inputRange.at(-1) <= 27.7, inputRange.join());
    }
    // Bos sandalye hem basta hem sonda gorunur, basa donus sicramaz.
    const seat = ranges.find(({ inputRange, outputRange }) => inputRange[0] === 0 && inputRange.at(-1) === 27.7 && outputRange[0] === 1);
    assert.equal(seat.outputRange.at(-1), 1);
  }
});

test('with reduced motion nothing moves and all steps stay readable', () => {
  const log = setup({ planned: true, reduced: true });
  assert.equal(log.focus(), undefined);
  assert.equal(log.loops.length, 0);
  for (const text of STEPS) assert.equal(count(log.html, text), 1);
});

test('everyone sits behind the table and only the hands are on it', () => {
  const { html } = setup({ planned: true });
  const table = html.indexOf('data-testid="masa"');
  const places = (d) => [...html.matchAll(new RegExp(`d="${d}`, 'g'))].map(({ index }) => index);
  const bodies = places('M24 116C');
  const hands = places('M13\\.4 -11\\.6C');
  assert.ok(table > 0);
  assert.equal(bodies.length, 5);
  assert.equal(hands.length, 5);
  assert.ok(bodies.every((index) => index < table) && hands.every((index) => index > table));
});

test('nobody in the scene carries a beard, headscarf or glasses', () => {
  // Sezer Hoca'nin istegi: kisiler yalnizca sac ve kiyafet rengiyle ayrilsin.
  for (const file of ['app/components/RoomsEmptyGuide.jsx', 'app/components/RoomsGuidePerson.jsx']) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /beard|scarf|glasses/);
  }
});
