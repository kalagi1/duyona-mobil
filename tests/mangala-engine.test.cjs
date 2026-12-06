// games/mangala/engine/mangala.test.js dosyasını (vitest sözdizimi) node:test altında çalıştırır.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const nodeTest = require('node:test');

const dir = path.join(__dirname, '..', 'games', 'mangala', 'engine');
require(path.join(dir, 'mangala.js'));
require(path.join(dir, 'ai.js'));

function expect(actual) {
  return {
    toBe: (e) => assert.strictEqual(actual, e),
    toEqual: (e) => assert.deepStrictEqual(actual, e),
    toBeGreaterThan: (e) => assert.ok(actual > e),
    toBeLessThan: (e) => assert.ok(actual < e),
    toContain: (e) => assert.ok(actual.includes(e)),
    toThrow: () => assert.throws(actual),
  };
}
const suites = [];
let current = null;
const describe = (name, fn) => { current = []; fn(); suites.push([name, current]); current = null; };
const it = (name, fn) => current.push([name, fn]);

let src = fs.readFileSync(path.join(dir, 'mangala.test.js'), 'utf8')
  .replace(/^import .*$/gm, '');
new Function('describe', 'it', 'expect', src)(describe, it, expect);

for (const [name, cases] of suites) {
  nodeTest.describe(name, () => {
    for (const [caseName, fn] of cases) nodeTest.it(caseName, fn);
  });
}
