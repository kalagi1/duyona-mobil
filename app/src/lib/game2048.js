export const GRID_SIZE = 4;
export const WINNING_VALUE = 2048;
export const emptyBoard = () => Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(0));

// Read each line from the edge towards which the player is moving.
const coordinates = (direction, line, index) => {
  if (direction === 'right') return [line, GRID_SIZE - 1 - index];
  if (direction === 'up') return [index, line];
  if (direction === 'down') return [GRID_SIZE - 1 - index, line];
  return [line, index];
};

export const slideLine = (line) => {
  const values = line.filter(value => value !== 0);
  const result = [], merged = [];
  let score = 0;
  for (let i = 0; i < values.length; i++) {
    if (i + 1 < values.length && values[i] === values[i + 1]) {
      const value = values[i] * 2;
      merged.push(result.length);
      result.push(value);
      score += value;
      i++; // A tile produced by this move cannot merge again in the same move.
    } else result.push(values[i]);
  }
  while (result.length < GRID_SIZE) result.push(0);
  return { values: result, merged, score };
};

export const slideBoard = (board, direction) => {
  if (!['left', 'right', 'up', 'down'].includes(direction)) return { board, changed: false, score: 0, mergedCells: [] };
  const next = emptyBoard(), mergedCells = [];
  let score = 0;
  for (let line = 0; line < GRID_SIZE; line++) {
    const cells = Array.from({ length: GRID_SIZE }, (_, index) => coordinates(direction, line, index));
    const moved = slideLine(cells.map(([row, col]) => board[row][col]));
    cells.forEach(([row, col], index) => { next[row][col] = moved.values[index]; });
    moved.merged.forEach(index => { const [row, col] = cells[index]; mergedCells.push({ row, col }); });
    score += moved.score;
  }
  const changed = next.some((row, r) => row.some((value, c) => value !== board[r][c]));
  return { board: next, changed, score, mergedCells };
};

export const spawnTile = (board, random) => {
  const empty = [];
  board.forEach((row, r) => row.forEach((value, c) => { if (value === 0) empty.push({ row: r, col: c }); }));
  if (!empty.length) return { board, spawnedCell: null };
  const cell = empty[Math.min(empty.length - 1, Math.floor(Math.max(0, random.position) * empty.length))];
  const next = board.map(row => [...row]);
  next[cell.row][cell.col] = random.value < 0.9 ? 2 : 4;
  return { board: next, spawnedCell: cell };
};

export const canMove = (board) => board.some((row, r) => row.some((value, c) => value === 0
  || (c + 1 < GRID_SIZE && value === board[r][c + 1])
  || (r + 1 < GRID_SIZE && value === board[r + 1][c])));

export const createGame = (firstRandom, secondRandom, bestScore = 0) => {
  const first = spawnTile(emptyBoard(), firstRandom);
  const second = spawnTile(first.board, secondRandom);
  return { board: second.board, score: 0, bestScore, moves: 0, status: 'playing', hasWon: false, lastGain: 0, spawnedCell: second.spawnedCell, mergedCells: [] };
};

export const moveGame = (game, direction, random) => {
  if (game.status !== 'playing') return game;
  const move = slideBoard(game.board, direction);
  if (!move.changed) return canMove(game.board) ? game : { ...game, status: 'lost' };
  const spawned = spawnTile(move.board, random);
  const score = game.score + move.score;
  const justWon = !game.hasWon && spawned.board.some(row => row.some(value => value >= WINNING_VALUE));
  return { ...game, board: spawned.board, score, bestScore: Math.max(game.bestScore, score), moves: game.moves + 1,
    hasWon: game.hasWon || justWon, status: justWon ? 'won' : canMove(spawned.board) ? 'playing' : 'lost',
    lastGain: move.score, spawnedCell: spawned.spawnedCell, mergedCells: move.mergedCells };
};

export const continueGame = game => game.status === 'won'
  ? { ...game, status: canMove(game.board) ? 'playing' : 'lost' }
  : game;
