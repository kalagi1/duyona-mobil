const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const generate = require('@babel/generator').default;
const traverse = require('@babel/traverse').default;
const { createRenderer } = require('./helpers/feed-render.cjs');
const navigation = createRenderer().load('app/src/lib/settingsNavigation.js');

function options(file, screen, pathname) {
  const ast = babel.parseSync(fs.readFileSync(file, 'utf8'), { babelrc: false, configFile: false, parserOpts: { plugins: ['jsx', 'typescript'] } });
  let expression;
  traverse(ast, { JSXOpeningElement({ node }) {
    if (node.name.type !== 'JSXMemberExpression' || node.name.object.name !== 'Stack' || node.name.property.name !== 'Screen') return;
    if (node.attributes.find(a => a.name?.name === 'name')?.value?.value !== screen) return;
    expression = node.attributes.find(a => a.name?.name === 'options').value.expression;
  } });
  assert.ok(expression, `${file}: ${screen}`);
  const code = babel.transformSync(`(${generate(expression).code})`, {
    babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'classic' }]],
  }).code;
  return vm.runInNewContext(code, { ...navigation, pathname });
}

test('settings children enable native edge back while the profile parent cannot dismiss to the main profile', () => {
  for (const name of ['account', 'edit', 'notification-settings', 'close-friends', 'saved-posts', 'archived-posts', 'favorite-managers', 'privacy', 'blocked-users', 'delete-account', 'help-center', 'terms', 'about', 'privacy-policy', 'daily-quote']) {
    const path = '/profile/' + name;
    const child = options('app/profile/_layout.jsx', name, path);
    const parent = options('app/_navigation/AppRoot.tsx', 'profile', path);
    assert.equal(child.gestureEnabled, true, path);
    assert.equal(child.fullScreenGestureEnabled, false, path);
    assert.equal(parent.gestureEnabled, false, path);
    assert.equal(parent.fullScreenGestureEnabled, false, path);
  }
});

test('archive and reservations allow edge exits while Story capture and editing stay protected', () => {
  assert.equal(options('app/_navigation/AppRoot.tsx', 'story', '/story/archive').gestureEnabled, true);
  assert.equal(options('app/_navigation/AppRoot.tsx', 'story', '/story/archive').fullScreenGestureEnabled, false);
  for (const path of ['/story', '/story/editor', '/story/viewer']) assert.equal(options('app/_navigation/AppRoot.tsx', 'story', path).gestureEnabled, false);
  assert.equal(options('app/rooms/_layout.jsx', 'my-reservations', '/rooms/my-reservations').gestureEnabled, true);
  assert.equal(options('app/_navigation/AppRoot.tsx', 'rooms', '/rooms/my-reservations').fullScreenGestureEnabled, false);
});
