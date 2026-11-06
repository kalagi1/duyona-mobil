const test = require('node:test');
const assert = require('node:assert/strict');
const { createSudokuRenderer } = require('./helpers/sudoku-render.cjs');

const action = (h, label) => h.find(n => n.props?.accessibilityLabel === label)[0];
const press = async (h, label) => { assert.ok(action(h, label), label); await action(h, label).props.onPress(); h.render(); };
const wrongCell = h => action(h, '1. satır, 1. sütun, 2, yanlış');
const key = '@duyona_sudoku_draft_v1:easy:1';

test('wrong entry remains red after time passes, selecting another cell and returning', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const h = createSudokuRenderer();
  t.after(() => h.cleanup());
  await press(h, '2 sayısını yerleştir');
  t.mock.timers.tick(60000); h.render();
  assert.ok(wrongCell(h));
  const text = wrongCell(h).props.children;
  assert.equal(h.RN.StyleSheet.flatten(text.props.style).color, '#DC2626');
  await press(h, '1. satır, 2. sütun, boş');
  await press(h, '1. satır, 1. sütun, 2, yanlış');
  assert.ok(wrongCell(h));
});

test('correcting or erasing a wrong number clears red styling; undo restores the wrong value', async () => {
  const h = createSudokuRenderer();
  await press(h, '2 sayısını yerleştir');
  await press(h, '1 sayısını yerleştir');
  const correct = action(h, '1. satır, 1. sütun, 1');
  assert.ok(correct);
  assert.notEqual(h.RN.StyleSheet.flatten(correct.props.children.props.style).color, '#DC2626');
  await press(h, 'Geri Al');
  assert.ok(wrongCell(h));
  await press(h, 'Sil');
  assert.ok(action(h, '1. satır, 1. sütun, boş'));
  await press(h, 'Geri Al');
  assert.ok(wrongCell(h));
  await press(h, '3 sayısını yerleştir');
  assert.ok(action(h, '1. satır, 1. sütun, 3, yanlış'));
});

test('returning to an unfinished game restores wrong entries, selection and remaining lives', async t => {
  const h = createSudokuRenderer({ loading: true });
  t.after(() => h.cleanup());
  await h.flushEffects();
  await press(h, '2 sayısını yerleştir');
  await h.flushEffects();
  assert.equal(JSON.parse(h.storage.get(key)).lives, 2);
  h.cleanup();
  const resumed = createSudokuRenderer({ storage: h.storage, loading: true });
  t.after(() => resumed.cleanup());
  await resumed.flushEffects();
  assert.ok(wrongCell(resumed));
  assert.equal(wrongCell(resumed).props.accessibilityState.selected, true);
  assert.deepEqual(resumed.requests, []); // Resume the existing game without a new start.
  await press(resumed, 'Sil');
  await resumed.flushEffects();
  assert.equal(JSON.parse(resumed.storage.get(key)).grid[0][0], 0);
});

test('filling the last empty cell cannot complete a board with another wrong value', async () => {
  const solution = Array.from({ length: 9 }, () => [1,2,3,4,5,6,7,8,9]);
  const grid = solution.map(row => [...row]); grid[0][0] = 0; grid[0][1] = 0;
  const h = createSudokuRenderer({ grid, solution });
  await press(h, '2 sayısını yerleştir');
  await press(h, '1. satır, 2. sütun, boş');
  await press(h, '2 sayısını yerleştir');
  assert.ok(wrongCell(h));
  const modals = h.find(n => n.props?.transparent && n.props?.animationType === 'slide');
  assert.equal(modals[0].props.visible, false);
  assert.deepEqual(h.requests, []);
});

test('fixed cells reject edits, and a lost game clears the resumable draft', async t => {
  const h = createSudokuRenderer({ loading: true });
  t.after(() => h.cleanup());
  await h.flushEffects();
  for (const n of [2, 3, 4]) await press(h, `${n} sayısını yerleştir`);
  await h.flushEffects();
  assert.ok(action(h, '1. satır, 1. sütun, 4, yanlış'));
  assert.equal(h.storage.has(key), false);
  const grid = Array.from({ length: 9 }, () => Array(9).fill(0)); grid[0][0] = 1;
  const fixed = grid.map(row => row.map(Boolean));
  const fixedGame = createSudokuRenderer({ grid, fixed });
  await press(fixedGame, '2 sayısını yerleştir'); await press(fixedGame, 'Sil');
  assert.ok(action(fixedGame, '1. satır, 1. sütun, 1'));
});


test('a saved correction stays correct after reopening, while malformed drafts start a new game', async t => {
  const h = createSudokuRenderer({ loading: true });
  t.after(() => h.cleanup());
  await h.flushEffects();
  await press(h, '2 sayısını yerleştir');
  await press(h, '1 sayısını yerleştir');
  await h.flushEffects(); h.cleanup();
  const resumed = createSudokuRenderer({ storage: h.storage, loading: true });
  t.after(() => resumed.cleanup());
  await resumed.flushEffects();
  assert.ok(action(resumed, '1. satır, 1. sütun, 1'));
  assert.ok(!wrongCell(resumed));
  const malformed = createSudokuRenderer({ storage: new Map([[key, '{bad json']]), loading: true });
  t.after(() => malformed.cleanup());
  await malformed.flushEffects();
  assert.equal(malformed.requests[0].url, '/sudoku/start');
  assert.ok(action(malformed, '1. satır, 1. sütun, boş'));
});


test('number correction and hints complete the game only when every value is correct', async () => {
  const solution = Array.from({ length: 9 }, () => [1,2,3,4,5,6,7,8,9]);
  for (const label of ['1 sayısını yerleştir', 'İpucu, bugün kalan hak 3/3']) {
    const grid = solution.map(row => [...row]); grid[0][0] = 2;
    const h = createSudokuRenderer({ grid, solution });
    await press(h, label);
    assert.ok(action(h, '1. satır, 1. sütun, 1'));
    const success = h.find(n => n.props?.transparent && n.props?.animationType === 'slide')[0];
    assert.equal(success.props.visible, true);
  }
});
