const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { loadNext, createShell, document } = require('./runtime.cjs');

const source = fs.readFileSync('app/home/index.jsx', 'utf8');
const home = ts.createSourceFile('home.jsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
function find(predicate) {
  let found;
  function visit(node) { if (predicate(node)) found = node; else ts.forEachChild(node, visit); }
  visit(home);
  assert.ok(found, 'Expected home entry node');
  return found;
}

test('actual Hikayen + handler selects next only with the development flag enabled', () => {
  const callback = find(node => ts.isVariableDeclaration(node) && node.name.getText(home) === 'openStoryComposer').initializer;
  const plus = find(node => ts.isJsxOpeningElement(node) && node.attributes.properties.some(attr => ts.isJsxAttribute(attr) && attr.name.getText(home) === 'accessibilityLabel' && attr.initializer?.text === 'Hikâye ekle'));
  const onPress = plus.attributes.properties.find(attr => ts.isJsxAttribute(attr) && attr.name.getText(home) === 'onPress');
  assert.equal(onPress.initializer.expression.getText(home), 'openStoryComposer');
  for (const [development, flag, expected] of [
    [true, 'true', '/story/next'], [true, 'false', '/story'], [true, undefined, '/story'], [false, 'true', '/story'],
  ]) {
    const routes = [];
    const { storyComposerRoute } = loadNext('navigation/featureFlag.ts', {}, { development, flag });
    const handler = vm.runInNewContext(callback.getText(home), {
      useCallback: fn => fn, router: { push: href => routes.push(href) }, storyComposerRoute,
    });
    handler();
    assert.deepEqual(routes, [expected]);
  }
});

test('camera stays minimal; pending editor marks unfinished features without fake publishing', () => {
  const h = createShell();
  try {
    assert.equal(h.find(node => node.props.testID === 'stories-next-development-status').length, 0);
    h.press('Galeriyi aç');
    assert.equal(h.find(node => node.props.children === 'Galeri henüz kullanıma hazır değil.').length, 1);
    h.back();
    h.find(node => node.type === 'CameraBoundary')[0].props.onCapture(document()); h.settle();
    h.find(node => node.type === 'PreviewBoundary')[0].props.onNext(); h.settle();
    const status = h.find(node => node.props.testID === 'stories-next-development-status');
    assert.equal(status.length, 1);
    const text = h.find(node => node.type === 'Text').map(node => node.props.children).join(' ');
    assert.match(text, /Fotoğraf\/video çekimi ve önizleme test edilebilir/);
    assert.match(text, /Henüz hazır değil: galeri, editör, taslak kaydetme, dışa aktarma ve paylaşım/);
    assert.equal(h.find(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Hikâyeyi paylaş').length, 0);
  } finally { h.unmount(); }
});

test('phone launch scripts explicitly select a flag and the LAN development client', () => {
  const { scripts } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  assert.match(scripts['start:stories-next'], /EXPO_PUBLIC_STORIES_NEXT_ENABLED=true/);
  assert.match(scripts['start:stories-legacy'], /EXPO_PUBLIC_STORIES_NEXT_ENABLED=false/);
  for (const key of ['start:stories-next', 'start:stories-legacy']) assert.match(scripts[key], /npm run start:device -- --clear/);
  assert.match(scripts['start:device'], /--dev-client --lan/);
});
