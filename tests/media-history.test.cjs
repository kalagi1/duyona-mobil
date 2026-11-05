const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const { code } = babel.transformSync(fs.readFileSync('app/src/hooks/useMediaSelection.js', 'utf8'), { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] });
function setup(saved) {
  const listeners = new Map(); let selected, focus = 0, backs = 0;
  const win = { location: { href: 'https://example.test/home' }, history: { state: { id: 'home', ...(saved ? { duyonaMedia: saved } : {}) }, pushState(state) { this.state = state; }, back() { backs++; } }, addEventListener(name, fn, capture) { assert.equal(capture, true); listeners.set(name, fn); }, removeEventListener() {} };
  const mod = { exports: {} };
  const react = { useCallback: fn => fn, useEffect: fn => fn(), useRef: value => ({ current: value }), useState: value => { selected = typeof value === 'function' ? value() : value; return [selected, next => { selected = next; }]; } };
  vm.runInNewContext(code, { module: mod, exports: mod.exports, require: name => name === 'react' ? react : { Platform: { OS: 'web' } }, window: win, document: { activeElement: { focus() { focus++; } } }, requestAnimationFrame: fn => fn() });
  const hook = mod.exports.useMediaSelection(42);
  const pop = state => { win.history.state = state; let stopped = false; listeners.get('popstate')({ stopImmediatePropagation() { stopped = true; } }); return stopped; };
  return { hook, win, pop, get selected() { return selected; }, get focus() { return focus; }, get backs() { return backs; } };
}
test('modal back and forward preserve the source router entry and restore selection', () => {
  const s = setup(); const media = { postId: 42, path: 'video.mp4', kind: 'video' };
  s.hook[1](media); assert.equal(s.win.history.state.id, 'home');
  s.hook[2](); assert.equal(s.backs, 1); assert.equal(s.selected, null);
  assert.equal(s.pop({ id: 'home' }), true); assert.ok(s.focus > 0);
  assert.equal(s.pop({ id: 'home', duyonaMedia: media }), true); assert.equal(s.selected, media);
});
test('unrelated navigation and other cards do not consume browser history', () => {
  const s = setup({ postId: 99 }); assert.equal(s.selected, null);
  assert.equal(s.pop({ id: 'home' }), false);
  s.hook[1]({ postId: 42 }); s.win.location.href = 'https://example.test/profile';
  assert.equal(s.pop({ id: 'profile' }), false);
});
