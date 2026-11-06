const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const babel = require('@babel/core');
const parser = require('@babel/parser');

function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? files(file) : [file];
  });
}

test('every file admitted by Expo Router compiles with the native Expo Babel preset', () => {
  const context = fs.readFileSync(require.resolve('expo-router/_ctx.ios.js'), 'utf8');
  const expression = parser.parse(context, { sourceType: 'module' }).program.body[0].declaration.declarations[0].init.arguments[2];
  const admitted = new RegExp(expression.pattern, expression.flags);
  const routes = files('app').filter(file => admitted.test('./' + path.relative('app', file).split(path.sep).join('/')));
  assert.ok(routes.length > 0);
  for (const file of routes) {
    assert.doesNotThrow(() => babel.transformFileSync(file, {
      babelrc: false, configFile: false, presets: ['babel-preset-expo'], code: false, ast: false,
      caller: { name: 'metro', platform: 'ios', isServer: false, supportsStaticESM: true },
    }), file);
  }
});
