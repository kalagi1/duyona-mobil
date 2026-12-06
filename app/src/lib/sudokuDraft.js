export const sudokuDraftKey = (difficulty, level) => `@duyona_sudoku_draft_v1:${difficulty}:${level}`;

const matrix = (value, validCell) => Array.isArray(value) && value.length === 9
  && value.every(row => Array.isArray(row) && row.length === 9 && row.every(validCell));
const digit = value => Number.isInteger(value) && value >= 1 && value <= 9;
const nonnegative = value => Number.isInteger(value) && value >= 0;

export const parseSudokuDraft = (raw) => {
  try {
    const draft = JSON.parse(raw);
    if (draft?.version !== 1
      || !matrix(draft.grid, value => value === 0 || digit(value))
      || !matrix(draft.solution, digit)
      || !matrix(draft.fixed, value => typeof value === "boolean")
      || !matrix(draft.notes, value => Array.isArray(value) && value.every(digit))
      || !Number.isInteger(draft.lives) || draft.lives < 1 || draft.lives > 3
      || !nonnegative(draft.mistakes) || !nonnegative(draft.elapsed)
      || !nonnegative(draft.selected?.row) || draft.selected.row > 8
      || !nonnegative(draft.selected?.col) || draft.selected.col > 8
      || draft.grid.some((row, r) => row.some((value, c) => draft.fixed[r][c] && value !== draft.solution[r][c]))
      || draft.grid.every((row, r) => row.every((value, c) => value === draft.solution[r][c]))) return null;
    return draft;
  } catch {
    return null;
  }
};

const pendingWrites = new Map();

export const flushSudokuDraftWrites = async (key) => {
  const pending = key ? [pendingWrites.get(key)] : [...pendingWrites.values()];
  await Promise.all(pending.filter(Boolean).map(write => write.catch(() => {})));
};

export const writeSudokuDraft = (storage, key, draft) => {
  const previous = pendingWrites.get(key) || Promise.resolve();
  const write = previous.catch(() => {}).then(() => draft
    ? storage.setItem(key, JSON.stringify(draft))
    : storage.removeItem(key));
  pendingWrites.set(key, write);
  const clean = () => { if (pendingWrites.get(key) === write) pendingWrites.delete(key); };
  write.then(clean, clean);
  return write;
};

export const readSudokuDraft = async (storage, key) => {
  await flushSudokuDraftWrites(key);
  return parseSudokuDraft(await storage.getItem(key));
};

export const sudokuCompletionPercent = (grid, solution) => {
  const filled = grid.reduce((total, row, r) => total + row.filter((value, c) => value !== 0 && value === solution[r]?.[c]).length, 0);
  return Math.round(filled / 81 * 100);
};

export const listSudokuDrafts = async (storage) => {
  await flushSudokuDraftWrites();
  const keys = (await storage.getAllKeys()).filter(key => /^@duyona_sudoku_draft_v1:(easy|medium|hard|expert):([1-9]\d?|100|daily|free)$/.test(key));
  if (!keys.length) return [];
  const records = await storage.multiGet(keys);
  return records.flatMap(([key, raw]) => {
    const draft = parseSudokuDraft(raw);
    if (!draft) return [];
    const [, difficulty, level] = key.split(":");
    const numeric = /^\d+$/.test(level);
    return [{ difficulty, level: numeric ? Number(level) : level, mode: numeric ? "level" : level, draft }];
  }).sort((a, b) => (Number(b.draft.updatedAt) || 0) - (Number(a.draft.updatedAt) || 0));
};
