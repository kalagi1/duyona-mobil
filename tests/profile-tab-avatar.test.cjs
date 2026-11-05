const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');

function setup() {
  let state = [], cursor = 0;
  const { code } = babel.transformSync(fs.readFileSync('app/components/ProfileTabAvatar.tsx', 'utf8'), {
    filename: 'app/components/ProfileTabAvatar.tsx', babelrc: false, configFile: false,
    presets: ['@babel/preset-typescript'],
    plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
  });
  const jsx = (type, props) => ({ type, props });
  const mocks = {
    react: { useState(initial) { const i = cursor++; if (!(i in state)) state[i] = initial; return [state[i], value => state[i] = value]; } },
    'react-native': { Image: 'Image', View: 'View', StyleSheet: { create: styles => styles } },
    '@expo/vector-icons': { Ionicons: 'Icon' },
    'react/jsx-runtime': { jsx, jsxs: jsx },
  };
  const mod = { exports: {} };
  vm.runInNewContext('(function(require,module,exports){' + code + '\n})')(name => mocks[name], mod, mod.exports);
  return props => { cursor = 0; return mod.exports.default({ size: 22, color: '#fff', pending: false, ...props }); };
}
const child = (tree, type) => tree.props.children.find(node => node && node.type === type);

test('profile photo fills its frame without the removed absoluteFillObject API', () => {
  const render = setup();
  const props = { uri: 'https://example.test/profile.jpg' };
  let tree = render(props);
  let image = child(tree, 'Image');
  const style = Object.assign({}, ...image.props.style);
  assert.equal(style.position, 'absolute');
  assert.equal(style.width, '100%');
  assert.equal(style.height, '100%');
  assert.ok(child(tree, 'Icon'));
  image.props.onLoad();
  tree = render(props);
  assert.equal(child(tree, 'Image').props.style[1].opacity, 1);
  assert.equal(child(tree, 'Icon'), undefined);
});

test('loading and failed photos retain a visible profile icon', () => {
  const render = setup();
  assert.ok(child(render({ pending: true }), 'Icon'));
  const props = { uri: 'https://example.test/broken.jpg' };
  child(render(props), 'Image').props.onError();
  const tree = render(props);
  assert.ok(child(tree, 'Icon'));
  assert.equal(child(tree, 'Image'), undefined);
});
