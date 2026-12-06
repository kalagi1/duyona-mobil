// Telefonda çalışan Sudoku üretici: benzersiz çözümlü bulmaca, aynı tohum = aynı bulmaca.

export const SUDOKU_MODES = [
  { key: "easy", label: "Kolay", clues: 40 },
  { key: "medium", label: "Orta", clues: 33 },
  { key: "hard", label: "Zor", clues: 28 },
  { key: "expert", label: "Uzman", clues: 24 },
];

export const sudokuDifficultyLabel = (key) => SUDOKU_MODES.find((mode) => mode.key === key)?.label || "Kolay";

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shuffle = (items, random) => {
  const list = items.slice();
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

const popcount = (value) => {
  let count = 0;
  let v = value;
  while (v) { v &= v - 1; count += 1; }
  return count;
};

const boxOf = (index) => Math.floor(index / 27) * 3 + Math.floor((index % 9) / 3);

// Izgarayı (düz 81'lik dizi) çözer; en fazla `limit` çözüm sayar. Izgara işlem sonunda eski haline döner.
function solve(grid, limit) {
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  for (let i = 0; i < 81; i += 1) {
    if (grid[i]) {
      const bit = 1 << (grid[i] - 1);
      rows[Math.floor(i / 9)] |= bit; cols[i % 9] |= bit; boxes[boxOf(i)] |= bit;
    }
  }
  let count = 0;
  const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const step = () => {
    let best = -1; let bestMask = 0; let bestCount = 10;
    for (let i = 0; i < 81; i += 1) {
      if (grid[i]) continue;
      const mask = ~(rows[Math.floor(i / 9)] | cols[i % 9] | boxes[boxOf(i)]) & 511;
      const n = popcount(mask);
      if (n < bestCount) { best = i; bestMask = mask; bestCount = n; if (n <= 1) break; }
    }
    if (best < 0) { count += 1; return count >= limit; }
    if (bestCount === 0) return false;
    const r = Math.floor(best / 9); const c = best % 9; const b = boxOf(best);
    for (const d of digits) {
      const bit = 1 << d;
      if (!(bestMask & bit)) continue;
      grid[best] = d + 1; rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
      const stop = step();
      rows[r] &= ~bit; cols[c] &= ~bit; boxes[b] &= ~bit;
      grid[best] = 0;
      if (stop) return true;
    }
    return false;
  };
  step();
  return count;
}

const toMatrix = (flat) => Array.from({ length: 9 }, (_, r) => flat.slice(r * 9, r * 9 + 9));

export function generateSudoku(difficulty, seed) {
  const mode = SUDOKU_MODES.find((item) => item.key === difficulty) || SUDOKU_MODES[0];
  const random = createRandom(seed);

  // Dolu bir çözüm: rastgele rakam sırasıyla geri izleme.
  const full = new Array(81).fill(0);
  const filler = new Array(81).fill(0);
  const order = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8], random);
  // solve() ilk çözümde ızgarayı geri aldığı için çözümü ayrı yakalıyoruz.
  const rows = new Array(9).fill(0); const cols = new Array(9).fill(0); const boxes = new Array(9).fill(0);
  const fill = () => {
    let best = -1; let bestMask = 0; let bestCount = 10;
    for (let i = 0; i < 81; i += 1) {
      if (filler[i]) continue;
      const mask = ~(rows[Math.floor(i / 9)] | cols[i % 9] | boxes[boxOf(i)]) & 511;
      const n = popcount(mask);
      if (n < bestCount) { best = i; bestMask = mask; bestCount = n; if (n <= 1) break; }
    }
    if (best < 0) return true;
    if (bestCount === 0) return false;
    const r = Math.floor(best / 9); const c = best % 9; const b = boxOf(best);
    const tryOrder = shuffle(order, random);
    for (const d of tryOrder) {
      const bit = 1 << d;
      if (!(bestMask & bit)) continue;
      filler[best] = d + 1; rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
      if (fill()) return true;
      filler[best] = 0; rows[r] &= ~bit; cols[c] &= ~bit; boxes[b] &= ~bit;
    }
    return false;
  };
  fill();
  for (let i = 0; i < 81; i += 1) full[i] = filler[i];

  // Hücreleri karışık sırayla boşalt; çözüm benzersiz kalmalı.
  const puzzle = full.slice();
  let clues = 81;
  for (const index of shuffle(Array.from({ length: 81 }, (_, i) => i), random)) {
    if (clues <= mode.clues) break;
    const keep = puzzle[index];
    puzzle[index] = 0;
    if (solve(puzzle.slice(), 2) !== 1) puzzle[index] = keep; else clues -= 1;
  }
  return { puzzle: toMatrix(puzzle), solution: toMatrix(full), clues };
}

export const dailySeed = (dateKey, difficulty) => hashSeed(`duyona-sudoku:${dateKey}:${difficulty}`);
