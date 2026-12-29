const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('app/appointment/index.jsx', 'utf8');
const budgets = eval(source.match(/const OFFER_BUDGETS = (\[[\s\S]*?\]);/)[1]);

test('bütçe seçenekleri güncel seans ücretlerini kapsar', () => {
  assert.deepEqual(budgets.map((b) => b.amount), [2500, 3500, 4500, 4500, null]);
  assert.equal(new Set(budgets.map((b) => b.label)).size, budgets.length);
  assert.doesNotMatch(source, /₺1500\+|₺500 –/);
});

test('ekran ve gönderilen tutar aynı listeyi kullanır', () => {
  assert.match(source, /OFFER_BUDGETS\.map\(\(\{ label \}\)/);
  assert.match(source, /OFFER_BUDGETS\.find\(\(item\) => item\.label === offerBudgetLabel\)/);
  assert.match(source, /budget: selectedBudget \? selectedBudget\.amount/);
});
