const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

function render(width, state) {
  const pan = {};
  for (const name of ['runOnJS','enabled','minDistance','maxPointers','shouldCancelWhenOutside','onEnd']) pan[name] = () => pan;
  const r = createRenderer(width, 'Açık', {
    react: { ...React, useState: initial => React.useState(() => {
      const value = typeof initial === 'function' ? initial() : initial;
      return value?.board && state ? state : value;
    }) },
    'react-native-safe-area-context': { SafeAreaView: RN.View, useSafeAreaInsets: () => ({top:0,bottom:0,left:0,right:0}) },
    'react-native-gesture-handler': { Gesture: { Pan: () => pan }, GestureDetector: p => p.children },
    '../../src/services/gameScores': { fetchGameBestScore: async () => 0, syncGameBestScore: async () => {} },
  });
  const Component = r.load('app/components/games/Game2048.jsx').default;
  return { ...r, html: renderToStaticMarkup(React.createElement(Component, { onBack() {} })) };
}

test('initial tiles render before any animation or storage callback runs on every screen width', () => {
  for (const width of [320, 375, 430, 768]) {
    const r = render(width);
    assert.equal((r.html.match(/aria-label="\d\. satır, \d\. sütun, /g) || []).length, 16);
    assert.equal((r.html.match(/aria-label="\d\. satır, \d\. sütun, [24]"/g) || []).length, 2);
    assert.match(r.html, /Hedefin 2048/);
    assert.match(r.html, /PUAN/); assert.match(r.html, /EN İYİ/); assert.match(r.html, /EN BÜYÜK/);
    const sheet = r.styleSheets.find(s => s.tile && s.resultCard);
    assert.equal(sheet.tile.position, 'absolute');
    for (const name of ['fillCell', 'tileLayer', 'overlay']) {
      assert.equal(sheet[name].position, 'absolute');
      for (const edge of ['top','bottom','left','right']) assert.equal(sheet[name][edge], 0);
    }
  }
});

test('large numbers and result screens render with readable text and working action labels', () => {
  const board = [[2,4,8,16],[32,64,128,256],[512,1024,2048,4096],[8192,16384,32768,65536]];
  const base = { board, score: 10000, bestScore: 20000, moves: 24, lastGain: 2048, hasWon: true, spawnedCell: null, mergedCells: [] };
  for (const status of ['won', 'lost']) {
    const r = render(390, { ...base, status });
    for (const value of board.flat()) assert.match(r.html, new RegExp(`aria-label="\\d\\. satır, \\d\\. sütun, ${value}"`));
    assert.match(r.html, status === 'won' ? /2048&#x27;e ulaştın!/ : /Hamle kalmadı/);
    assert.ok(r.interactions.some(p => p.accessibilityLabel === 'Tekrar Oyna'));
    assert.equal(r.interactions.some(p => p.accessibilityLabel === 'Devam Et'), status === 'won');
  }
});
