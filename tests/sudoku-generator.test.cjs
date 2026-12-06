const test = require('node:test');
const assert = require('node:assert/strict');
const { createRenderer } = require('./helpers/feed-render.cjs');

const r = createRenderer();
const gen = r.load('app/src/lib/sudokuGenerator.js');
const stats = r.load('app/src/lib/sudokuStats.js');

const valid = (solution) => {
  const ok = (cells) => new Set(cells).size === 9 && cells.every((v) => v >= 1 && v <= 9);
  for (let i = 0; i < 9; i += 1) {
    if (!ok(solution[i])) return false;
    if (!ok(solution.map((row) => row[i]))) return false;
    const br = Math.floor(i / 3) * 3; const bc = (i % 3) * 3;
    if (!ok([0, 1, 2].flatMap((a) => [0, 1, 2].map((b) => solution[br + a][bc + b])))) return false;
  }
  return true;
};

test('generator makes valid boards whose givens match the solution, deterministic per seed', () => {
  for (const { key, clues } of gen.SUDOKU_MODES) {
    const started = Date.now();
    const a = gen.generateSudoku(key, 12345);
    const b = gen.generateSudoku(key, 12345);
    assert.ok(valid(a.solution), key);
    assert.deepEqual(a, b, key);
    assert.ok(a.clues >= clues && a.clues <= clues + 6, `${key} clues ${a.clues}`);
    a.puzzle.forEach((row, i) => row.forEach((v, j) => { if (v) assert.equal(v, a.solution[i][j]); }));
    assert.ok(Date.now() - started < 4000, `${key} slow`);
  }
  assert.notDeepEqual(gen.generateSudoku('easy', 1).solution, gen.generateSudoku('easy', 2).solution);
});

test('daily seed depends on date and difficulty only', () => {
  assert.equal(gen.dailySeed('2026-12-06', 'medium'), gen.dailySeed('2026-12-06', 'medium'));
  assert.notEqual(gen.dailySeed('2026-12-06', 'medium'), gen.dailySeed('2026-12-07', 'medium'));
});

test('stats keep streaks across days, reset after a gap and track best time', async () => {
  const store = {};
  const storage = { getItem: async (k) => store[k] ?? null, setItem: async (k, v) => { store[k] = v; } };
  let res = await stats.recordSudokuWin(storage, { difficulty: 'medium', mode: 'daily', seconds: 300, today: '2026-12-05' });
  assert.equal(res.streak, 1); assert.equal(res.record, true);
  res = await stats.recordSudokuWin(storage, { difficulty: 'medium', mode: 'daily', seconds: 280, today: '2026-12-06' });
  assert.equal(res.streak, 2); assert.equal(res.record, true);
  res = await stats.recordSudokuWin(storage, { difficulty: 'medium', mode: 'free', seconds: 400, today: '2026-12-06' });
  assert.equal(res.record, false); assert.equal(res.streak, 2);
  const loaded = await stats.loadSudokuStats(storage);
  assert.equal(stats.currentStreak(loaded, '2026-12-07'), 2);
  assert.equal(stats.currentStreak(loaded, '2026-12-09'), 0);
  assert.equal(loaded.wins.medium, 3);
  assert.equal(stats.formatSudokuTime(125), '02:05');
});
