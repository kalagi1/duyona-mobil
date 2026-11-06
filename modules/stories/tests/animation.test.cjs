/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { load } = require('./runtime.cjs');
const { animationFrame } = load('editor/animation.ts');
const { createComposition, centeredTransform } = load('core/composition.ts');
const { newSticker } = load('editor/tools.ts');
const { publicationInteractions } = load('viewer/interactions.ts');

function targets() {
  const jsx = (type, props) => ({ type, props });
  const dependencies = {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Pressable: 'Pressable', View: 'View' },
    '../editor/animation': load('editor/animation.ts'),
    '../editor/ObjectFrame': { default: 'ObjectFrame' },
    './WidgetTarget': { default: 'WidgetTarget' },
    '../stickers/widgets': load('stickers/widgets.ts'),
    '../editor/SceneObject': { ObjectContent: 'ObjectContent' },
  };
  const compiled = ts.transpileModule(fs.readFileSync(__dirname + '/../viewer/StickerTargets.tsx', 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${compiled}\n})`)(name => {
    assert.ok(name in dependencies, name);
    return dependencies[name];
  }, module, module.exports);
  return module.exports.default;
}

test('animation timing hides layers outside their range and matches fade and slide endpoints', () => {
  const animation = { startMs: 500, endMs: 2500, enter: 'fade', exit: 'slide' };
  assert.equal(animationFrame(animation, 200, 3000).opacity, 0);
  assert.equal(animationFrame(animation, 675, 3000).opacity, .5);
  assert.equal(animationFrame(animation, 1000, 3000).opacity, 1);
  assert.equal(animationFrame(animation, 2325, 3000).offsetY, -.02);
  assert.equal(animationFrame(animation, 2500, 3000).opacity, 0);
});

test('animated mention export retains the actual Story duration and its hit target follows the video clock', () => {
  const composition = createComposition('animation', {
    kind: 'single',
    asset: { id: 'photo', kind: 'photo', uri: 'file:///photo.jpg', width: 1080, height: 1920 },
    muted: true, transform: centeredTransform(),
  });
  composition.layers = [{ ...newSticker({ kind: 'mention', userId: '2', label: 'deniz' }),
    animation: { startMs: 500, enter: 'slide', exit: 'fade' } }];
  const items = publicationInteractions(composition).items;
  assert.equal(items[0].animation.endMs, 3000);
  const Component = targets();
  const props = { items, width: 400, height: 720, onHold() {}, onOpen() {} };
  assert.equal(Component({ ...props, timeMs: 100 }).props.children[0], null);
  const target = Component({ ...props, timeMs: 675 }).props.children[0].props.children;
  const expectedY = items[0].transform.y + .02;
  assert.equal(target.props.style.top, 720 * (expectedY - items[0].height / 2));
  assert.equal(Component({ ...props, timeMs: 3000 }).props.children[0], null);
});
