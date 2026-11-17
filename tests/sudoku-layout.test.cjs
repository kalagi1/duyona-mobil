const test = require('node:test');
const assert = require('node:assert/strict');
const { createSudokuRenderer } = require('./helpers/sudoku-render.cjs');

test('Sudoku reserves a square board within the remaining area on small phones and tablets', () => {
  const h = createSudokuRenderer();
  for (const [width, height] of [[296, 260], [351, 350], [406, 440], [720, 700], [280, 210]]) {
    h.measure('sudoku-board-area', width, height);
    const style = h.RN.StyleSheet.flatten(h.find(n => n.props?.testID === 'sudoku-board')[0].props.style);
    assert.equal(style.width, style.height);
    assert.ok(style.width <= width && style.height <= height);
    assert.ok(style.width > 200);
  }
});

test('rotation moves controls beside the board and restores the portrait layout', () => {
  const h = createSudokuRenderer();
  for (const [width, height, direction] of [[320, 496, 'column'], [480, 248, 'row'], [568, 247, 'row'], [844, 317, 'row'], [390, 701, 'column']]) {
    h.measure('sudoku-game', width, height);
    const style = h.RN.StyleSheet.flatten(h.find(n => n.props?.testID === 'sudoku-game')[0].props.style);
    assert.equal(style.flexDirection || 'column', direction);
    assert.equal(h.find(n => n.props?.testID === 'sudoku-board').length, 1);
    assert.equal(h.find(n => n.props?.testID === 'sudoku-numbers').length, 1);
  }
});

test('all numbers remain usable and retain the selected cell across layout changes', async () => {
  const h = createSudokuRenderer();
  h.measure('sudoku-game', 320, 496);
  h.measure('sudoku-board-area', 296, 260);
  const action = label => h.find(n => n.props?.accessibilityLabel === label)[0];
  for (let n = 1; n <= 9; n++) assert.ok(action(`${n} sayısını yerleştir`));
  action('1. satır, 9. sütun, boş').props.onPress(); h.render();
  h.measure('sudoku-game', 568, 247);
  await action('9 sayısını yerleştir').props.onPress(); h.render();
  assert.ok(action('1. satır, 9. sütun, 9'));
  for (let n = 1; n <= 9; n++) {
    const style = h.RN.StyleSheet.flatten(action(`${n} sayısını yerleştir`).props.style);
    assert.ok(style.minHeight >= 44);
  }
});

test('game content does not use a scrolling container and respects the bottom safe area', () => {
  const h = createSudokuRenderer();
  assert.deepEqual(h.render().props.edges, ['top', 'bottom', 'left', 'right']);
  assert.equal(h.find(n => n.type === h.RN.ScrollView).length, 0);
  assert.equal(h.find(n => n.type === h.RN.Pressable && n.props.accessibilityLabel?.includes('satır')).length, 81);
});

test('filled cells have a positive font size before Android measures the board', () => {
  const grid = Array.from({ length: 9 }, () => Array(9).fill(0));
  grid[0][0] = 1;
  const h = createSudokuRenderer({ grid, fixed: grid.map(row => row.map(Boolean)) });
  const fontSize = () => {
    const clue = h.find(node => node.props?.accessibilityLabel === '1. satır, 1. sütun, 1')[0];
    return h.RN.StyleSheet.flatten(clue.props.children.props.style).fontSize;
  };

  assert.ok(fontSize() > 0);
  h.measure('sudoku-board-area', 360, 420);
  assert.equal(fontSize(), 22);
  h.measure('sudoku-board-area', 0, 0);
  assert.ok(fontSize() > 0);
});
