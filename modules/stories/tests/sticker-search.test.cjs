/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const { load } = require('./runtime.cjs');
function search({ key, fetch, api }) {
  const m = { exports: {} }, deps = { '../core/user':load('core/user.ts'), '../../../app/src/lib/apiClient': { default: api, __esModule: true }, './gif': load('stickers/gif.ts') };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../stickers/search.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInNewContext(`(function(require,module,exports){${code}\n})`, { URL, URLSearchParams, fetch, process: { env: { EXPO_PUBLIC_GIPHY_API_KEY: key } } })(name => deps[name], m, m.exports);
  return m.exports;
}
test('missing GIF credential never issues a request or fabricates results', async () => {
  const s = search({ fetch() { throw Error('must not fetch'); } });
  assert.equal(s.gifConfigured(), false);
  await assert.rejects(s.searchStickers('gif', 'hello', new AbortController().signal), /yapılandırılmadı/);
});
test('real GIF request uses encoded search, paging and cancellation; results require an HTTPS GIPHY GIF', async () => {
  let captured;
  const s = search({ key: 'test-only-key', fetch: async (url, options) => { captured = { url: new URL(url), ...options }; return { ok: true, json: async () => ({ meta: {status:200}, pagination:{total_count:80}, data:[{id:'a',title:'Animated', images:{fixed_height:{url:'https://media.giphy.com/a.gif',width:'200',height:'150'}}}, {id:'bad',images:{fixed_height:{url:'https://example.com/a.gif',width:'200',height:'150'}}}] }) }; } });
  const signal = new AbortController().signal, page = await s.searchStickers('gif', 'iyi günler & selam', signal, 24);
  assert.equal(captured.url.pathname, '/v1/stickers/search'); assert.equal(captured.url.searchParams.get('q'), 'iyi günler & selam'); assert.equal(captured.url.searchParams.get('offset'), '24'); assert.equal(captured.url.searchParams.get('rating'), 'g'); assert.equal(captured.signal, signal);
  assert.equal(page.items.length, 1); assert.equal(page.items[0].gif.id, 'a'); assert.equal(page.more, true);
});
test('provider failures are errors, not empty-success states; empty user searches are legitimate', async () => {
  const s = search({ key:'test-only', fetch:async()=>({ok:false,status:429}), api:{get:async()=>({data:[]})} });
  await assert.rejects(s.searchStickers('gif','',new AbortController().signal), /sınırına/);
  assert.equal((await s.searchStickers('mention','someone',new AbortController().signal)).items.length, 0);
});
test('mention and location selection keep canonical IDs and coordinates for later export/publishing', async () => {
  const s = search({ api:{get:async()=>({data:{items:[{id:7,username:'person',name:'Name'},{id:7,username:'person'}]}})}, fetch:async()=>({ok:true,json:async()=>({results:[{id:745044,name:'İstanbul',latitude:41.01,longitude:28.95}]})}) });
  const people = await s.searchStickers('mention','person',new AbortController().signal);
  assert.equal(people.items.length,1); assert.equal(people.items[0].content.userId,'7');
  const places = await s.searchStickers('location','Istanbul',new AbortController().signal);
  assert.equal(places.items[0].content.placeId,'geonames:745044'); assert.equal(places.items[0].content.latitude,41.01);
});
test('mention picker receives user avatars without putting profile metadata into the published sticker',async()=>{
 const s=search({api:{get:async()=>({data:[{id:7,username:'person',name:'User',profile_image:'avatars/person.jpg',avatar_url:'https://cdn.example.com/person.jpg'}]})}});
 const item=(await s.searchStickers('mention','person',new AbortController().signal)).items[0];
 assert.equal(item.user.profile_image,'avatars/person.jpg');assert.equal(item.user.avatar_url,'https://cdn.example.com/person.jpg');assert.equal(item.content.userId,'7');assert.equal(item.content.profile_image,undefined);
});
