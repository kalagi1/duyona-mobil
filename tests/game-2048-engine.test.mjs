import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyBoard, slideLine, slideBoard, spawnTile, canMove, createGame, moveGame, continueGame } from '../app/src/lib/game2048.js';
const random = { position: 0, value: 0 };
const boardWithRow = values => [values, ...emptyBoard().slice(1)];
const game = board => ({ ...createGame(random, random), board });
const sum = board => board.flat().reduce((a,b) => a+b, 0);

test('single, multiple, spaced and unequal merges follow the one-merge-per-tile rule', () => {
  for (const [input, output, score] of [
    [[2,2,0,0],[4,0,0,0],4], [[2,2,2,2],[4,4,0,0],8],
    [[2,2,4,0],[4,4,0,0],4], [[4,4,8,8],[8,16,0,0],24],
    [[2,0,2,2],[4,2,0,0],4], [[2,4,8,16],[2,4,8,16],0],
    [[2,4,4,4],[2,8,4,0],8], [[0,0,0,0],[0,0,0,0],0],
  ]) {
    const before = [...input], result = slideLine(input);
    assert.deepEqual(result.values, output); assert.equal(result.score, score);
    assert.deepEqual(input, before);
  }
});

test('all four directions merge toward the correct edge', () => {
  const board = [[2,2,0,0],[2,0,0,0],[0,0,0,0],[0,0,0,0]];
  assert.deepEqual(slideBoard(board,'left').board, [[4,0,0,0],[2,0,0,0],[0,0,0,0],[0,0,0,0]]);
  assert.deepEqual(slideBoard(board,'right').board, [[0,0,0,4],[0,0,0,2],[0,0,0,0],[0,0,0,0]]);
  assert.deepEqual(slideBoard(board,'up').board, [[4,2,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]]);
  assert.deepEqual(slideBoard(board,'down').board, [[0,0,0,0],[0,0,0,0],[0,0,0,0],[4,2,0,0]]);
});

test('full rows with unequal values stay unchanged and full mergeable rows remain playable', () => {
  const board = [[2,4,2,4],[4,2,4,2],[2,4,2,4],[4,2,4,2]];
  assert.equal(canMove(board), false);
  assert.equal(moveGame(game(board),'left', random).status,'lost');
  for (const dir of ['left','right','up','down']) assert.equal(slideBoard(board,dir).changed,false);
  board[0][0] = 4;
  assert.equal(canMove(board),true);
  assert.equal(moveGame(game(board),'left',random).score,8);
});

test('valid moves spawn exactly one tile; no-op moves do not spawn or change score', () => {
  const initial = game(boardWithRow([0,2,0,0]));
  const next = moveGame(initial,'left',random);
  assert.equal(next.moves,1); assert.equal(next.board.flat().filter(Boolean).length,2);
  assert.equal(sum(next.board),sum(initial.board)+2);
  const still = game(boardWithRow([2,0,0,0]));
  assert.equal(moveGame(still,'left',random),still);
  assert.equal(still.score,0);
});

test('new tiles choose only free cells with the 90/10 value threshold, including full-board safety', () => {
  const board = Array.from({length:4},()=>[2,4,8,16]); board[3][3]=0;
  const two=spawnTile(board,{position:0.999999,value:0.899999});
  const four=spawnTile(board,{position:0,value:0.9});
  assert.equal(two.board[3][3],2); assert.equal(four.board[3][3],4);
  assert.equal(board[3][3],0);
  assert.equal(spawnTile(two.board,random).spawnedCell,null);
  const fresh=createGame({position:0,value:0.9},{position:0,value:0});
  assert.equal(fresh.board.flat().filter(Boolean).length,2);
  assert.deepEqual(fresh.board[0],[4,2,0,0]);
});

test('merge score accumulates, best score never falls, and 2048 wins only once before continuing', () => {
  const initial={...game(boardWithRow([1024,1024,0,0])),score:12,bestScore:100};
  const won=moveGame(initial,'left',random);
  assert.equal(won.status,'won'); assert.equal(won.score,2060); assert.equal(won.bestScore,2060);
  assert.equal(won.lastGain,2048); assert.equal(won.hasWon,true);
  assert.equal(moveGame(won,'right',random),won);
  const resumed=continueGame(won);
  assert.equal(resumed.status,'playing');
  assert.notEqual(moveGame(resumed,'right',random).status,'won');
});

test('a final spawn that fills the board without neighbours ends the game', () => {
  const initial=game([[2,4,2,4],[4,2,4,2],[2,4,2,4],[0,8,16,8]]);
  const lost=moveGame(initial,'left',{position:0,value:0});
  assert.equal(lost.status,'lost'); assert.equal(lost.board[3][3],2);
  assert.equal(moveGame(lost,'up',random),lost);
});

test('all 256 four-cell lines conserve tile values in every direction and repeated updates are deterministic', () => {
  const values=[0,2,4,8];
  for(const a of values)for(const b of values)for(const c of values)for(const d of values){
    const board=boardWithRow([a,b,c,d]), before=JSON.stringify(board);
    for(const dir of ['left','right','up','down']){
      const moved=slideBoard(board,dir);
      assert.equal(sum(moved.board),sum(board));
      assert.ok(moved.board.flat().filter(Boolean).length<=board.flat().filter(Boolean).length);
      const arrived = emptyBoard();
      const sources = new Set();
      for (const { fromRow, fromCol, toRow, toCol, value } of moved.tileMoves) {
        sources.add(`${fromRow},${fromCol}`);
        assert.equal(board[fromRow][fromCol], value);
        if (dir === 'left' || dir === 'right') assert.equal(fromRow, toRow);
        else assert.equal(fromCol, toCol);
        arrived[toRow][toCol] += value;
      }
      assert.equal(sources.size, board.flat().filter(Boolean).length);
      assert.deepEqual(arrived, moved.board);
      const initial=game(board);
      assert.deepEqual(moveGame(initial,dir,random),moveGame(initial,dir,random));
    }
    assert.equal(JSON.stringify(board),before);
  }
});
