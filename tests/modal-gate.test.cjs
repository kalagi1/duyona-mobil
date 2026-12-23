const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

// Efekt sirasi React ile ayni: once tum temizlikler, sonra tum efektler.
function setup(os) {
  let now = 1000, current;
  const timers = [];
  const components = new Map();
  const react = {
    useState(initial) { const c = current, i = c.i++; if (!(i in c.slots)) c.slots[i] = initial; return [c.slots[i], v => { if (c.slots[i] !== v) { c.slots[i] = v; c.dirty = true; } }]; },
    useLayoutEffect(fn, deps) { const c = current, i = c.i++; const old = c.slots[i]; if (old && old.deps.every((d, n) => Object.is(d, deps[n]))) return; c.slots[i] = { deps }; c.pending.push({ clean: old?.clean, run: () => { c.slots[i].clean = fn(); } }); },
  };
  const code = ts.transpileModule(fs.readFileSync('app/src/lib/modalGate.js', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  vm.runInThisContext('(function(require,module,exports,Date,setTimeout,clearTimeout){' + code + '\n})')(
    name => name === 'react' ? react : { Platform: { OS: os } }, module, module.exports,
    { now: () => now },
    (fn, ms) => { const t = { fn, at: now + ms }; timers.push(t); return t; },
    t => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); });
  const commit = wanted => {
    for (const [name, visible] of Object.entries(wanted)) { if (!components.has(name)) components.set(name, { slots: [], pending: [] }); components.get(name).visible = visible; }
    let again = true;
    while (again) {
      for (const c of components.values()) { current = c; c.i = 0; c.dirty = false; c.shown = module.exports.useModalGate(c.visible); }
      const effects = [...components.values()].flatMap(c => c.pending.splice(0));
      effects.forEach(e => e.clean?.()); effects.forEach(e => e.run());
      again = [...components.values()].some(c => c.dirty);
    }
  };
  const advance = ms => { now += ms; for (const t of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(t), 1); t.fn(); } commit({}); };
  return { commit, advance, shown: name => components.get(name).shown };
}

test('iPhone: the second window waits until the first one has closed, in either order', () => {
  for (const [first, second] of [['a', 'b'], ['b', 'a']]) {
    const app = setup('ios');
    app.commit({ a: false, b: false });
    app.commit({ [first]: true });
    assert.equal(app.shown(first), true, 'a lone window opens at once');
    app.commit({ [first]: false, [second]: true });
    assert.equal(app.shown(first), false);
    assert.equal(app.shown(second), false);
    app.advance(499); assert.equal(app.shown(second), false);
    app.advance(1); assert.equal(app.shown(second), true);
  }
});

test('iPhone: a window cancelled while waiting never opens', () => {
  const app = setup('ios');
  app.commit({ a: true, b: false });
  app.commit({ a: false, b: true });
  app.commit({ b: false });
  app.advance(1000);
  assert.equal(app.shown('b'), false);
});

test('Android: windows still switch immediately', () => {
  const app = setup('android');
  app.commit({ a: true, b: false });
  app.commit({ a: false, b: true });
  assert.equal(app.shown('b'), true);
});
