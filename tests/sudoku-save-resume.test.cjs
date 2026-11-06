const test = require('node:test');
const assert = require('node:assert/strict');
const { createSudokuRenderer } = require('./helpers/sudoku-render.cjs');
const key = '@duyona_sudoku_draft_v1:easy:1';
const action = (h, label) => h.find(n => n.props?.accessibilityLabel === label)[0];
const press = async (h, label) => { assert.ok(action(h, label), label); await action(h, label).props.onPress(); h.render(); };
const exitSheet = h => h.find(n => n.props?.animationType === 'fade')[0];
const headerBack = h => { h.find(n => n.props?.title === 'Sudoku' && n.props?.onBackPress)[0].props.onBackPress(); h.render(); };
async function start(t, options = {}) {
  const h = createSudokuRenderer({ ...options, loading: true });
  t.after(() => h.cleanup());
  await h.flushEffects();
  return h;
}

test('header and system back both offer all exit choices; returning keeps the game', async t => {
  const h = await start(t);
  await press(h, '2 sayısını yerleştir');
  headerBack(h);
  assert.equal(exitSheet(h).props.visible, true);
  for (const label of ['Kaydet ve Çık', 'Kaydetmeden Çık', 'Oyuna Dön']) assert.ok(action(h, label));
  await press(h, 'Oyuna Dön');
  assert.equal(exitSheet(h).props.visible, false);
  assert.ok(action(h, '1. satır, 1. sütun, 2, yanlış'));
  assert.deepEqual(h.navigations, []);
  h.requestRemoval();
  assert.equal(exitSheet(h).props.visible, true);
  exitSheet(h).props.onRequestClose(); h.render();
  assert.equal(exitSheet(h).props.visible, false);
  assert.deepEqual(h.navigations, []);
});

test('save and exit persists the latest move before replaying the original navigation', async t => {
  const h = await start(t);
  await press(h, '2 sayısını yerleştir');
  const back = { type: 'GO_BACK', source: 'sudoku-play' };
  h.requestRemoval(back);
  await press(h, 'Kaydet ve Çık');
  assert.equal(JSON.parse(h.storage.get(key)).grid[0][0], 2);
  assert.deepEqual(h.navigations, []);
  await h.flushEffects();
  assert.deepEqual(h.navigations, [back]);
  const reopened = await start(t, { storage: h.storage });
  assert.ok(action(reopened, '1. satır, 1. sütun, 2, yanlış'));
});

test('discard waits for pending autosaves, removes the game and cannot resurrect it', async t => {
  const h = await start(t);
  await press(h, '2 sayısını yerleştir');
  await h.flushEffects();
  headerBack(h);
  await press(h, 'Kaydetmeden Çık');
  h.changeAppState('background');
  await h.flushEffects();
  assert.equal(h.storage.has(key), false);
  assert.equal(h.navigations.length, 1);
  const reopened = await start(t, { storage: h.storage });
  assert.ok(action(reopened, '1. satır, 1. sütun, boş'));
  assert.equal(reopened.requests[0].url, '/sudoku/start');
});

test('a failed explicit save leaves the player in the game and allows retry', async t => {
  const h = await start(t);
  await press(h, '2 sayısını yerleştir');
  await h.flushEffects();
  const set = h.storage.set.bind(h.storage);
  h.storage.set = () => { throw Error('disk unavailable'); };
  headerBack(h);
  await press(h, 'Kaydet ve Çık');
  assert.equal(exitSheet(h).props.visible, true);
  assert.deepEqual(h.navigations, []);
  assert.ok(h.find(n => n.props?.accessibilityRole === 'alert' && n.props?.children.includes('kaydedilemedi')).length);
  h.storage.set = set;
  await press(h, 'Kaydet ve Çık');
  await h.flushEffects();
  assert.equal(JSON.parse(h.storage.get(key)).grid[0][0], 2);
  assert.equal(h.navigations.length, 1);
});

test('background recovery restores entries, wrong numbers, notes, selection, time and progress after a restart', async t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const h = await start(t);
  await press(h, '1 sayısını yerleştir');
  await press(h, '1. satır, 2. sütun, boş');
  await press(h, '3 sayısını yerleştir');
  await press(h, '1. satır, 3. sütun, boş');
  await press(h, 'Notlar'); await press(h, '9 sayısını yerleştir');
  t.mock.timers.tick(5000); h.render();
  h.changeAppState('background'); await h.flushEffects();
  const saved = JSON.parse(h.storage.get(key));
  assert.equal(saved.grid[0][0], 1); assert.equal(saved.grid[0][1], 3);
  assert.deepEqual(saved.notes[0][2], [9]); assert.equal(saved.elapsed, 5);
  assert.equal(saved.lives, 2); assert.equal(saved.mistakes, 1);
  t.mock.timers.tick(10000); h.render(); await h.flushEffects();
  assert.equal(JSON.parse(h.storage.get(key)).elapsed, 5);
  h.cleanup();
  const reopened = await start(t, { storage: h.storage });
  assert.ok(action(reopened, '1. satır, 1. sütun, 1'));
  assert.ok(action(reopened, '1. satır, 2. sütun, 3, yanlış'));
  assert.equal(action(reopened, '1. satır, 3. sütun, boş').props.accessibilityState.selected, true);
  const restored = JSON.parse(reopened.storage.get(key));
  for (const field of ['grid', 'notes', 'fixed', 'selected', 'elapsed', 'lives', 'mistakes', 'progressId']) assert.deepEqual(restored[field], saved[field], field);
  assert.deepEqual(reopened.requests, []);
});

test('levels show the latest saved game and resume the correct difficulty and level', async t => {
  const h = await start(t);
  await press(h, '1 sayısını yerleştir'); await h.flushEffects(); h.cleanup();
  const saved = JSON.parse(h.storage.get(key));
  h.storage.set('@duyona_sudoku_draft_v1:hard:12', JSON.stringify({ ...saved, updatedAt: saved.updatedAt + 100 }));
  const levels = createSudokuRenderer({ screen: 'levels', storage: h.storage });
  t.after(() => levels.cleanup());
  await levels.flushEffects();
  assert.ok(action(levels, 'Kaldığın Yerden Devam Et'));
  await press(levels, 'Kaldığın Yerden Devam Et');
  assert.deepEqual(levels.navigations, [{ pathname: '/sudoku/play', params: { difficulty: 'hard', level: '12', resume: '1' } }]);
});

test('levels hide resume when only invalid or completed drafts exist', async t => {
  const levels = createSudokuRenderer({ screen: 'levels', storage: new Map([[key, '{invalid']]) });
  t.after(() => levels.cleanup());
  await levels.flushEffects();
  assert.equal(action(levels, 'Kaldığın Yerden Devam Et'), undefined);
});
