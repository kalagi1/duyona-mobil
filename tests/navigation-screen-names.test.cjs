const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

// Exercise Expo's actual uniqueness check without mounting native navigation.
const Screen = () => null;
const mod = { exports: {} };
const installed = require.resolve('expo-router/build/layouts/withLayoutContext');
vm.runInThisContext('(function(require,module,exports){' + fs.readFileSync(installed, 'utf8') + '\n})')(name => {
  if (name === 'react') return { ...React, useMemo: fn => fn() };
  if (name === 'react/jsx-runtime') return require(name);
  if (name === '../views/Screen') return { Screen, isScreen: child => React.isValidElement(child) && child.type === Screen };
  if (name === '../views/Protected') return { isProtectedReactElement: () => false };
  if (name === '../native-tabs/NativeTabTrigger') return { isNativeTabTrigger: () => false };
  return {};
}, mod, mod.exports);
const validate = names => mod.exports.useFilterScreenChildren(names.map((name, i) => React.createElement(Screen, { key: i, name })), { contextKey: '/' });

function layouts(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? layouts(file) : /^_layout\.[jt]sx?$/.test(entry.name) ? [file] : [];
  });
}

test('Expo rejects duplicate screen names, including index aliases', () => {
  assert.throws(() => validate(['rooms', 'rooms']), /Screen names must be unique/);
  assert.throws(() => validate(['rooms', 'rooms/index']), /Screen names must be unique/);
});

test('all application layouts pass the installed Expo screen name uniqueness check', () => {
  for (const file of layouts('app')) {
    const ast = parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx', 'typescript'] });
    const navigators = new Map();
    traverse(ast, { JSXOpeningElement({ node }) {
      if (node.name.type !== 'JSXMemberExpression' || node.name.property.name !== 'Screen') return;
      const name = node.attributes.find(a => a.name?.name === 'name')?.value;
      if (name?.type !== 'StringLiteral') return;
      const parent = node.name.object.name;
      if (!navigators.has(parent)) navigators.set(parent, []);
      navigators.get(parent).push(name.value);
    } });
    for (const [navigator, names] of navigators) assert.doesNotThrow(() => validate(names), `${file}: ${navigator}`);
  }
});
