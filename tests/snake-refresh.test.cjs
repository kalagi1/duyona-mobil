const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { createRenderer } = require('./helpers/feed-render.cjs');

// Kancalari elle yurutur: her render ayni hucreleri sirayla kullanir, zaman ve animasyon elle ilerler.
function setup(os) {
  let cells = [], cursor = 0, now = 0, timers = [], effects = [];
  const changed = (a, b) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const r = createRenderer(390, 'Açık', {
    ...Object.fromEntries(['hang', 'coil', 'loader'].map(name => [`../../assets/images/snake-${name}.webp`, `snake-${name}.webp`])),
    react: {
      ...React,
      useState: init => {
        const cell = cells[cursor++] ||= { value: typeof init === 'function' ? init() : init };
        return [cell.value, next => { cell.value = typeof next === 'function' ? next(cell.value) : next; }];
      },
      useRef: value => (cells[cursor++] ||= { value: { current: value } }).value,
      useEffect: (fn, deps) => { const cell = cells[cursor++] ||= {}; if (changed(cell.deps, deps)) effects.push(cell, fn, deps); },
    },
  });
  const animations = [];
  class Value { constructor(v) { this.value = v; } setValue(v) { this.value = v; } interpolate(o) { return { of: this, ...o }; } }
  r.RN.Animated.Value = Value;
  r.RN.Animated.timing = (value, options) => ({
    start(done) { this.done = done; animations.push({ value, ...options, finish: () => { value.value = options.toValue; done?.({ finished: true }); } }); },
    stop() { this.done?.({ finished: false }); },
  });
  r.RN.Platform.OS = os;
  const real = { setTimeout: global.setTimeout, clearTimeout: global.clearTimeout, now: Date.now };
  const clock = {
    on() { global.setTimeout = (fn, ms = 0) => { const t = { fn, at: now + ms }; timers.push(t); return t; }; global.clearTimeout = t => { timers = timers.filter(x => x !== t); }; Date.now = () => now + 1e6; },
    off() { Object.assign(global, { setTimeout: real.setTimeout, clearTimeout: real.clearTimeout }); Date.now = real.now; },
  };
  const Control = r.load('app/components/SnakeRefreshControl.jsx').default;
  const call = (Component, props) => {
    clock.on();
    try {
      cursor = 0;
      const tree = Component(props);
      const pending = effects; effects = [];
      for (let i = 0; i < pending.length; i += 3) { pending[i].clean?.(); pending[i].clean = pending[i + 1](); pending[i].deps = pending[i + 2]; }
      return tree;
    } finally { clock.off(); }
  };
  const act = fn => { clock.on(); try { return fn(); } finally { clock.off(); } };
  const pass = ms => act(() => { now += ms; const due = timers.filter(t => t.at <= now); timers = timers.filter(t => t.at > now); due.forEach(t => t.fn()); });
  return { r, Control, render: props => call(Control, props), call, act, pass, animations, reset: () => { cells = []; } };
}

const kids = node => [].concat(node.props.children).filter(Boolean);
const list = React.createElement('LIST', { id: 'list' });
const at = y => ({ nativeEvent: { contentOffset: { y } } });
const finger = (x, y) => ({ nativeEvent: { pageX: x, pageY: y } });

function android(props = {}) {
  const s = setup('android');
  const draw = extra => {
    const tree = s.render({ refreshing: false, onRefresh() {}, children: list, ...props, ...extra });
    const [native, window] = kids(tree);
    return { tree, native, list: native.props.children, window, snake: kids(kids(window)[0])[0] };
  };
  const drag = (dx, dy, offset = 0) => {
    const v = draw();
    s.act(() => { v.tree.props.onTouchStart(finger(100, 200)); v.tree.props.onTouchMove(finger(100 + dx, 200 + dy)); v.list.props.onScrollBeginDrag(at(offset)); });
    return draw();
  };
  const emit = (name, event) => { const v = draw(); s.act(() => v.list.props[name](event)); };
  return { ...s, draw, drag, emit };
}

test('Android keeps the native pull gesture but moves its round spinner off the screen', () => {
  const onRefresh = () => {};
  const outer = { flex: 1 };
  const { tree, native, list: child, snake } = android({ onRefresh, style: outer }).draw();
  assert.equal(tree.props.style, outer);
  assert.equal(native.props.onRefresh, onRefresh);
  assert.equal(native.props.refreshing, false);
  assert.equal(native.props.progressViewOffset, -1000);
  assert.deepEqual(native.props.style, { flexGrow: 1, flexShrink: 1 });
  assert.equal(child.props.id, 'list');
  assert.equal(snake.props.phase, 'idle');
});

test('the straight snake appears as soon as the list is pulled down from the top', () => {
  const s = android();
  assert.equal(s.drag(2, 14).snake.props.phase, 'pull');
  s.emit('onScrollEndDrag', at(0));
  s.pass(300);
  assert.equal(s.draw().snake.props.phase, 'pull');
  assert.equal(s.draw({ refreshing: true }).snake.props.phase, 'refresh');
});

test('it goes back up when released early, scrolled away or never released', () => {
  const early = android();
  early.drag(0, 12);
  early.emit('onScrollEndDrag', at(0));
  early.pass(450);
  assert.equal(early.draw().snake.props.phase, 'idle');

  const away = android();
  away.drag(0, 12);
  away.emit('onScroll', at(40));
  away.pass(0);
  assert.equal(away.draw().snake.props.phase, 'idle');

  const stuck = android();
  stuck.drag(0, 12);
  stuck.pass(1500);
  assert.equal(stuck.draw().snake.props.phase, 'idle');
});

test('normal scrolling, sideways swipes and disabled lists never show it', () => {
  assert.equal(android().drag(0, -20).snake.props.phase, 'idle');
  assert.equal(android().drag(30, 12).snake.props.phase, 'idle');
  assert.equal(android().drag(0, 20, 300).snake.props.phase, 'idle');
  assert.equal(android({ enabled: false }).drag(0, 20).snake.props.phase, 'idle');
});

test('a list that fits the screen has no scroll events, so the cancelled touch starts it', () => {
  const s = android();
  const { tree } = s.draw();
  s.act(() => { tree.props.onTouchStart(finger(100, 200)); tree.props.onTouchMove(finger(101, 215)); tree.props.onTouchCancel(); });
  assert.equal(s.draw().snake.props.phase, 'pull');
});

test('the list keeps its own scroll handlers', () => {
  const seen = [];
  const own = Object.fromEntries(['onScroll', 'onScrollBeginDrag', 'onScrollEndDrag'].map(name => [name, event => seen.push([name, event])]));
  const s = android({ children: React.createElement('LIST', own) });
  const event = at(5);
  for (const name of Object.keys(own)) s.emit(name, event);
  assert.deepEqual(seen, Object.keys(own).map(name => [name, event]));
});

test('iOS keeps the native control first and hangs the snake in the gap without changing the list size', () => {
  const { render } = setup('ios');
  const [native, anchor] = kids(render({ refreshing: true, onRefresh() {}, tintColor: '#A34A38' }));
  assert.equal(native.props.refreshing, true);
  assert.equal(native.props.tintColor, 'transparent');
  assert.equal(anchor.props.pointerEvents, 'none');
  // ScrollView olcusunu bu kutudan alir; 0 disinda bir konum/yukseklik listeyi kaydirir.
  assert.deepEqual([anchor.props.style.position, anchor.props.style.top, anchor.props.style.height], ['absolute', 0, 0]);
  const [snake] = kids(anchor);
  assert.equal(snake.props.phase, 'refresh');
  assert.equal(snake.props.open, undefined);
});

test('Android opens the gap by moving only the list content, never the scroll view under the finger', () => {
  const contentStyle = { padding: 12 };
  const content = React.createElement('CONTENT', { id: 'content', style: contentStyle }, 'rows');
  const child = React.createElement('LIST', { id: 'list', style: { flex: 1 } }, content);
  const s = android({ children: child });
  const first = s.draw();
  assert.deepEqual(first.list.props.style, { flex: 1 });
  const moved = first.list.props.children;
  assert.equal(moved.props.id, 'content');
  assert.equal(moved.props.children, 'rows');
  assert.equal(moved.props.style[0], contentStyle);
  const shift = moved.props.style[1].transform[0].translateY;
  assert.deepEqual(shift.outputRange, [0, 60]);
  // Yilan ayni degerle iner, boylece iPhone'daki gibi listeye bagli gorunur.
  const anchor = kids(first.window)[0];
  assert.equal(anchor.props.style[1].transform[0].translateY.of, shift.of);
  assert.equal(first.snake.props.open, shift.of);
  // Tur her cizimde ayni kalmali, yoksa butun liste bastan kurulur.
  assert.equal(s.draw().list.props.children.type, moved.type);
});

test('the snake hangs straight, coils once and keeps turning until the refresh ends', () => {
  const { s, draw, sources, last } = snake();
  draw('idle');
  assert.deepEqual(sources(draw('pull')), ['snake-hang']);
  assert.ok(last().toValue > 1);
  s.act(() => last().finish());
  draw('refresh');
  assert.equal(last().toValue, 1);
  let tree = draw('refresh');
  // Duz resim, kivrilma ekrana gelene kadar altta kalir.
  assert.deepEqual(sources(tree), ['snake-hang', 'snake-coil']);
  s.act(() => images(tree)[1].props.onDisplay());
  tree = draw('refresh');
  assert.deepEqual(sources(tree), ['snake-coil']);
  s.pass(1122);
  tree = draw('refresh');
  assert.deepEqual(sources(tree), ['snake-coil', 'snake-loader']);
  s.act(() => images(tree)[1].props.onDisplay());
  assert.deepEqual(sources(draw('refresh')), ['snake-loader']);
  draw('idle');
  s.pass(0);
  assert.equal(last().toValue, 0);
  s.act(() => last().finish());
  assert.deepEqual(sources(draw('idle')), ['snake-hang']);
});

test('a refresh without a pull opens the gap first; one that ends at once stays visible for a moment', () => {
  const { s, draw, sources, last } = snake();
  assert.deepEqual(sources(draw('refresh')), ['snake-hang']);
  assert.equal(last().toValue, 1);
  s.act(() => last().finish());
  assert.deepEqual(sources(draw('refresh')), ['snake-hang', 'snake-coil']);
  const count = s.animations.length;
  draw('idle');
  s.pass(400);
  assert.equal(s.animations.length, count);
  s.pass(200);
  assert.equal(last().toValue, 0);
});

test('an early release closes the gap without coiling', () => {
  const { draw, sources, last } = snake();
  draw('pull');
  draw('idle');
  assert.equal(last().toValue, 0);
  assert.deepEqual(sources(draw('idle')), ['snake-hang']);
});

test('on iOS the snake coils at once and leaves the gap to the system', () => {
  const { s, draw, sources } = snake('ios');
  draw('idle');
  draw('refresh');
  assert.deepEqual(sources(draw('refresh')), ['snake-hang', 'snake-coil']);
  draw('idle');
  s.pass(350);
  assert.deepEqual(sources(draw('idle')), ['snake-hang']);
  assert.equal(s.animations.length, 0);
});

const images = tree => kids(tree).filter(node => node.props.source);
function snake(os = 'android') {
  // Yilan bileseni disari acik degil; kontrolun ciktisindan alinir.
  const s = setup(os);
  const anchor = kids(s.render({ refreshing: false, children: list }))[1];
  const { type: Snake, props: { open } } = os === 'ios' ? kids(anchor)[0] : kids(kids(anchor)[0])[0];
  s.reset();
  return {
    s,
    draw: phase => s.call(Snake, { phase, open }),
    last: () => s.animations.at(-1),
    sources: tree => images(tree).map(node => node.props.source.replace('.webp', '')),
  };
}
