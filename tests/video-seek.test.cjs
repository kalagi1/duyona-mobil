const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');

const file = process.env.SEEK_FILE || 'app/components/feed/MediaVideoPlayer.jsx';
const code = babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] }).code;

function mount({ playing = true, blocked = false } = {}) {
  const slots = [];
  let i = 0;
  const slot = (make) => { const s = slots[i] || (slots[i] = make()); i += 1; return s; };
  const react = {
    ...React,
    useState: (initial) => { const s = slot(() => ({ value: initial })); return [s.value, (next) => { s.value = next; }]; },
    useRef: (initial) => slot(() => ({ current: initial })),
  };
  const player = { playing, duration: 100, currentTime: 0, play() { this.playing = true; }, pause() { this.playing = false; } };
  const mocks = {
    react, 'react-native': RN,
    expo: { useEvent: (_, name, initial) => initial },
    'expo-video': {}, './MediaControls': { MediaButton: () => null },
    '../../src/lib/feedPresentation': { formatAudioClock: String },
  };
  const mod = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + code + '\n})')((name) => mocks[name] || require(name), mod, mod.exports);
  const bar = () => { i = 0; return mod.exports.MediaVideoControls({ playback: { player, setPaused() {} }, muted: false, onMute() {}, blocked }).props.children[0].props; };
  bar().onLayout({ nativeEvent: { layout: { width: 200 } } });
  return { player, bar };
}
const at = (pageX, locationX) => ({ nativeEvent: { pageX, locationX } });

test('parmak çubuktan taşıp locationX sıfırlansa da video parmağı izler', () => {
  const { player, bar } = mount();
  bar().onResponderGrant(at(50, 20));
  assert.equal(player.currentTime, 10);
  assert.equal(player.playing, false);
  bar().onResponderMove(at(100, 3));
  assert.equal(player.currentTime, 35);
  bar().onResponderMove(at(150, 0));
  assert.equal(player.currentTime, 60);
  bar().onResponderRelease(at(150, 0));
  assert.equal(player.currentTime, 60);
  assert.equal(player.playing, true);
});

test('sürükleme videonun başında ve sonunda durur', () => {
  const { player, bar } = mount();
  bar().onResponderGrant(at(50, 20));
  bar().onResponderMove(at(900, 0));
  assert.equal(player.currentTime, 100);
  bar().onResponderMove(at(-900, 0));
  assert.equal(player.currentTime, 0);
});

test('duraklatılmış video sarınca kendiliğinden başlamaz', () => {
  const { player, bar } = mount({ playing: false });
  bar().onResponderGrant(at(50, 20));
  bar().onResponderRelease(at(100, 0));
  assert.equal(player.playing, false);
  assert.equal(player.currentTime, 35);
});
