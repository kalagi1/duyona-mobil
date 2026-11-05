/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { load } = require('./runtime.cjs');
function component(file) {
  let responder;
  const element = name => function NativeBoundary({ children }) { return React.createElement(name, {}, children); };
  const rn = { View: element('div'), Text: element('span'), Platform: { OS: 'ios' }, StyleSheet: { absoluteFill: {} }, AppState: { addEventListener: () => ({ remove() {} }) }, PanResponder: { create: handlers => { responder = handlers; return { panHandlers: {} }; } } };
  const deps = { react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn, 'expo-image': { Image: element('img') }, './fonts': { fontStyle: () => ({}) }, './ObjectFrame': { __esModule: true, default: element('div') }, './tools': load('editor/tools.ts'), 'react-native-svg': { __esModule: true, default: element('svg'), Defs: element('defs'), Mask: props => React.createElement('mask', { id: props.id }, props.children), Rect: element('rect'), Path: props => React.createElement('path', { d: props.d, stroke: props.stroke, mask: props.mask }) } };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../editor/', file), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const m = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name => { if (!(name in deps)) throw Error(name); return deps[name]; }, m, m.exports);
  return { ...m.exports, handlers: () => responder };
}
const event = (...points) => ({ nativeEvent: { touches: points.map(([x,y], identifier) => ({ pageX:x, pageY:y, identifier })) } });
test('native object responder commits a combined pinch/rotation once and treats a tap as edit', () => {
  const c = component('SceneObject.tsx'), saved = [], edits = [], deleted = [];
  const layer = load('editor/tools.ts').newSticker({ kind: 'emoji', value: '✨' });
  renderToStaticMarkup(React.createElement(c.default, { layer, width: 400, height: 720, canvasTop: 0, onSelect() {}, onCommit: v => saved.push(v), onEdit: () => edits.push(true), onDelete: () => deleted.push(true), onDrag() {}, onError() {} }));
  const h = c.handlers(); h.onPanResponderGrant(event([100,200], [200,200])); h.onPanResponderMove(event([150,100], [150,300])); h.onPanResponderRelease();
  assert.equal(saved.length, 1); assert.equal(saved[0].transform.scale, 2); assert.equal(saved[0].transform.rotation, Math.PI / 2); assert.equal(edits.length, 0);
  h.onPanResponderGrant(event([100,200])); h.onPanResponderRelease(); assert.equal(edits.length, 1);
  h.onPanResponderGrant(event([100,200])); h.onPanResponderMove(event([100,710])); h.onPanResponderRelease(); assert.equal(deleted.length, 1);
  h.onPanResponderGrant(event([100,200])); h.onPanResponderMove(event([100,710])); h.onPanResponderTerminate(); assert.equal(deleted.length, 1); assert.equal(saved.length, 2);
});
test('eraser mask affects earlier ink but never the stroke painted after erasing', () => {
  const c = component('DrawingPlane.tsx');
  const brush = { id: 'first', kind: 'stroke', tool: 'brush', color: '#fff', width: .01, points: [{ x:.2,y:.3 }] };
  const markup = renderToStaticMarkup(React.createElement(c.Drawing, { strokes: [brush, { ...brush, id:'eraser', tool:'eraser' }, { ...brush, id:'last' }] }));
  assert.match(markup, /<mask id="ink-first">.*stroke="black"/);
  const last = markup.split('<mask id="ink-last">')[1].split('</mask>')[0]; assert.doesNotMatch(last, /stroke="black"/);
  assert.match(markup, /mask="url\(#ink-first\)"/); assert.match(markup, /mask="url\(#ink-last\)"/);
});
