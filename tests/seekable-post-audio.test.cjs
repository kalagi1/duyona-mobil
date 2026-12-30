const { Buffer } = require('node:buffer');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');

function load(file, mocks = {}, globals = {}) {
  const code = babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports,${Object.keys(globals).join(',') || '_'}){${code}\n})`)((name) => mocks[name] || require(name), mod, mod.exports, ...Object.values(globals));
  return mod.exports;
}
const { adtsToM4a } = load('app/src/lib/adtsToM4a.js');

// 44.1 kHz, tek kanal, AAC-LC; her karede sırasını taşıyan 5 bayt veri.
const adts = (count) => Uint8Array.from(Array.from({ length: count }, (_, i) => {
  const size = 12;
  return [0xff, 0xf1, 0x50, 0x40 | size >> 11, (size >> 3) & 255, (size & 7) << 5 | 31, 0xfc, 1, 2, 3, i >> 8, i & 255];
}).flat());

test('aac kareleri aynı veriyle, zaman tablolu m4a dosyasına taşınır', () => {
  const output = Buffer.from(adtsToM4a(adts(300)));
  assert.equal(output.toString('latin1', 4, 8), 'ftyp');
  const table = output.indexOf('stco');
  const offset = output.readUInt32BE(table + 12);
  assert.equal(output.toString('latin1', offset - 4, offset), 'mdat');
  assert.deepEqual([...output.subarray(offset + 299 * 5)], [1, 2, 3, 1, 43]);
  assert.equal(output.readUInt32BE(output.indexOf('stts') + 12), 300);
  assert.equal(output.length, offset + 300 * 5);
});

test('yarım kalan son kare atılır, aac olmayan veri reddedilir', () => {
  const cut = Buffer.from(adtsToM4a(adts(10).subarray(0, 115)));
  assert.equal(cut.readUInt32BE(cut.indexOf('stts') + 12), 9);
  assert.equal(adtsToM4a(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8])), null);
  assert.equal(adtsToM4a(new Uint8Array()), null);
});

function setup({ os = 'android', ok = true } = {}) {
  const calls = [];
  class Directory { exists = false; create() {} delete() {} }
  class File { constructor(folder, name) { this.uri = `file:///cache/${name}`; } create() {} write(value) { calls.push(['write', value.length > 0]); } }
  const fetch = async (url) => { calls.push(['fetch', url]); return { ok, status: ok ? 200 : 500, arrayBuffer: async () => adts(20).buffer }; };
  const lib = load('app/src/lib/seekablePostAudio.js', {
    'expo-file-system': { Directory, File, Paths: { cache: {} } }, 'react-native': { Platform: { OS: os } }, './adtsToM4a': { adtsToM4a },
  }, { fetch });
  const player = { replace: ({ uri }) => calls.push(['replace', uri.endsWith('.m4a')]), seekTo: async (seconds) => { calls.push(['seek', seconds]); } };
  return { calls, player, seek: lib.seekPostAudioPlayer };
}
const AAC = 'https://ornek.test/ses.aac';

test('Android eski aac sesi önce sarılabilir kopyaya geçirir, sonra saniyeye gider', async () => {
  const { calls, player, seek } = setup();
  assert.equal(await seek(player, AAC, 12, () => true), true);
  assert.deepEqual(calls, [['fetch', AAC], ['write', true], ['replace', true], ['seek', 12]]);
  await seek(player, AAC, 5, () => true);
  assert.deepEqual(calls.slice(4), [['seek', 5]]);
});

test('art arda iki sarma sesi bir kez hazırlar', async () => {
  const { calls, player, seek } = setup();
  await Promise.all([seek(player, AAC, 3, () => true), seek(player, AAC, 9, () => true)]);
  assert.equal(calls.filter(([name]) => name === 'fetch').length, 1);
  assert.deepEqual(calls.at(-1), ['seek', 9]);
});

test('kopya hazırlanamazsa ses başa döndürülmez ve sonra yeniden denenebilir', async () => {
  const { calls, player, seek } = setup({ ok: false });
  assert.equal(await seek(player, AAC, 12, () => true), false);
  await seek(player, AAC, 12, () => true);
  assert.deepEqual(calls, [['fetch', AAC], ['fetch', AAC]]);
});

test('hazırlanırken kapatılan ses yeniden açılmaz', async () => {
  const { calls, player, seek } = setup();
  assert.equal(await seek(player, AAC, 12, () => false), false);
  assert.ok(!calls.some(([name]) => name === 'replace' || name === 'seek'));
});

test('m4a sesler ve iPhone doğrudan sarar', async () => {
  for (const [os, url] of [['android', 'https://ornek.test/ses.m4a'], ['ios', AAC]]) {
    const { calls, player, seek } = setup({ os });
    await seek(player, url, 7, () => true);
    assert.deepEqual(calls, [['seek', 7]]);
  }
});

test('Android yeni sesleri sarılabilir biçimde kaydeder', () => {
  const source = fs.readFileSync('app/post/create.jsx', 'utf8');
  assert.match(source, /android: \{\s+extension: "\.m4a",\s+outputFormat: "mpeg4"/);
  assert.doesNotMatch(source, /aac_adts/);
});
