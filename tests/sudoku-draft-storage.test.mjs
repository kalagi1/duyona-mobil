import test from 'node:test';
import assert from 'node:assert/strict';
import { writeSudokuDraft, readSudokuDraft, listSudokuDrafts, sudokuDraftKey, sudokuCompletionPercent } from '../app/src/lib/sudokuDraft.js';

const fixture = () => ({ version: 1,
  grid: Array.from({ length: 9 }, () => Array(9).fill(0)),
  solution: Array.from({ length: 9 }, () => [1,2,3,4,5,6,7,8,9]),
  fixed: Array.from({ length: 9 }, () => Array(9).fill(false)),
  notes: Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => [])),
  selected: { row: 0, col: 0 }, lives: 2, mistakes: 1, elapsed: 12,
});
const storage = () => {
  const data = new Map();
  return { data, getItem: async key => data.get(key) || null, setItem: async (key, value) => { data.set(key, value); }, removeItem: async key => { data.delete(key); }, getAllKeys: async () => [...data.keys()], multiGet: async keys => keys.map(key => [key, data.get(key) || null]) };
};

test('discard runs after an in-flight autosave and readers wait until deletion finishes', async () => {
  const db = storage(), key = sudokuDraftKey('easy', 4), order = [];
  let release;
  db.setItem = async (key, value) => { order.push('write'); await new Promise(resolve => { release = resolve; }); db.data.set(key, value); };
  db.removeItem = async key => { order.push('delete'); db.data.delete(key); };
  const save = writeSudokuDraft(db, key, fixture());
  const discard = writeSudokuDraft(db, key, null);
  const read = readSudokuDraft(db, key);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(order, ['write']);
  release();
  await Promise.all([save, discard]);
  assert.equal(await read, null);
  assert.deepEqual(order, ['write', 'delete']);
});

test('a failed write propagates to the explicit save action and a later retry succeeds', async () => {
  const db = storage(), key = sudokuDraftKey('medium', 3);
  const set = db.setItem;
  db.setItem = async () => { throw Error('storage full'); };
  await assert.rejects(writeSudokuDraft(db, key, fixture()), /storage full/);
  db.setItem = set;
  await writeSudokuDraft(db, key, fixture());
  assert.deepEqual(await readSudokuDraft(db, key), fixture());
});

test('resume discovery ignores completed, lost and corrupt games and sorts remaining saves by recency', async () => {
  const db = storage(), older = { ...fixture(), updatedAt: 10 }, newer = { ...fixture(), updatedAt: 20 };
  newer.grid[0][0] = 1; newer.grid[0][1] = 3; // One correct value and one wrong value.
  db.data.set(sudokuDraftKey('easy', 1), JSON.stringify(older));
  db.data.set(sudokuDraftKey('hard', 12), JSON.stringify(newer));
  db.data.set(sudokuDraftKey('easy', 2), JSON.stringify({ ...fixture(), grid: fixture().solution }));
  db.data.set(sudokuDraftKey('easy', 3), JSON.stringify({ ...fixture(), lives: 0 }));
  db.data.set(sudokuDraftKey('easy', 4), 'broken');
  assert.deepEqual((await listSudokuDrafts(db)).map(item => [item.difficulty, item.level]), [['hard', 12], ['easy', 1]]);
  assert.equal(sudokuCompletionPercent(newer.grid, newer.solution), 1);
});
