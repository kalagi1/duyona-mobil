import test from 'node:test';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const sequenceSource = await readFile(new URL('../modules/stories/core/sequence.js', import.meta.url), 'utf8');
const sequenceUrl = `data:text/javascript;base64,${Buffer.from(sequenceSource).toString('base64')}`;
const selectionSource = (await readFile(new URL('../modules/stories/media-picker/selection.js', import.meta.url), 'utf8')).replace("'../core/sequence'", JSON.stringify(sequenceUrl));
const { initialPickerSelection, pickerSelectionReducer: reduce, STORY_SELECTION_LIMIT, formatMediaDuration } = await import(`data:text/javascript;base64,${Buffer.from(selectionSource).toString('base64')}`);
const librarySource = await readFile(new URL('../modules/stories/media-picker/library.js', import.meta.url), 'utf8');
const { canReadLibrary, createStoryMediaLibrary, createMediaPager, RECENT_ALBUM, VIDEO_ALBUM, MEDIA_PAGE_SIZE } = await import(`data:text/javascript;base64,${Buffer.from(librarySource).toString('base64')}`);
const photo = id => ({ id, uri: `ph://${id}`, mediaType: 'photo', width: 1080, height: 1920, duration: 0 });
const video = id => ({ ...photo(id), mediaType: 'video', duration: 12.5 });
const toggle = (state, asset, limit) => reduce(state, { type: 'toggle', asset, limit });

test('single selection replaces, deselects, and survives entering multi mode', () => {
  let state = toggle(initialPickerSelection, photo('a'));
  state = toggle(state, video('b'));
  assert.deepEqual(state.assets.map(a => a.id), ['b']);
  state = reduce(state, { type: 'mode', multi: true });
  state = toggle(state, photo('a'));
  assert.deepEqual(state.assets.map(a => a.id), ['b', 'a']);
  state = toggle(state, video('b'));
  assert.deepEqual(state.assets.map(a => a.id), ['a']);
});
test('mixed selections preserve insertion order and renumber after removal', () => {
  let state = { ...initialPickerSelection, multi: true };
  for (const item of [photo('a'), video('b'), photo('c')]) state = toggle(state, item);
  state = reduce(state, { type: 'remove', id: 'b' });
  state = toggle(state, video('b'));
  assert.deepEqual(state.assets.map(a => a.id), ['a', 'c', 'b']);
  state = reduce(state, { type: 'mode', multi: false });
  assert.deepEqual(state.assets.map(a => a.id), ['a']);
});
test('central limit respects remaining slots, reports overflow and still permits removal', () => {
  let state = { ...initialPickerSelection, multi: true };
  state = toggle(toggle(state, photo('a'), 2), video('b'), 2);
  state = toggle(state, photo('c'), 2);
  assert.equal(state.assets.length, 2);
  assert.match(state.notice, /En fazla 2/);
  assert.equal(toggle(state, photo('a'), 2).assets.length, 1);
  assert.equal(toggle(initialPickerSelection, photo('a'), 0).assets.length, 0);
  for (let i = 0; i < 20; i++) state = toggle(state, photo(`x${i}`), 100);
  assert.equal(state.assets.length, STORY_SELECTION_LIMIT);
});
test('revoked access removes inaccessible selections without changing retained order', () => {
  const state = { ...initialPickerSelection, assets: [photo('a'), video('b'), photo('c')] };
  assert.deepEqual(reduce(state, { type: 'retain', ids: ['c', 'a'] }).assets.map(a => a.id), ['a', 'c']);
  assert.equal(canReadLibrary({ granted: false, accessPrivileges: 'limited' }), true);
  assert.equal(canReadLibrary({ granted: false, accessPrivileges: 'none' }), false);
});
test('page queries use native album IDs, newest first, mixed media and bounded pages', async () => {
  const calls = [];
  const library = createStoryMediaLibrary({ getAssetsAsync: async query => { calls.push(query); return {}; } });
  await library.page(RECENT_ALBUM);
  await library.page({ id: 'native-album', title: 'Kamera' }, 'real-cursor');
  await library.page(VIDEO_ALBUM);
  assert.deepEqual(calls[0], { first: MEDIA_PAGE_SIZE, mediaType: ['photo', 'video'], sortBy: [['creationTime', false]] });
  assert.equal(calls[1].album, 'native-album');
  assert.equal(calls[1].after, 'real-cursor');
  assert.deepEqual(calls[2].mediaType, ['video']);
  assert.equal(calls[2].album, undefined);
});
test('albums expose actual counts and synthetic recent/video filters', async () => {
  const library = createStoryMediaLibrary({ getAlbumsAsync: async () => [{ id: 'screenshots', title: 'Ekran Görüntüleri', assetCount: 5 }, { id: 'empty', assetCount: 0 }], getAssetsAsync: async query => ({ totalCount: query.mediaType.length === 1 ? 3 : 8 }) });
  const albums = await library.albums();
  assert.deepEqual(albums.map(a => a.assetCount), [8, 3, 5]);
  assert.equal(albums[2].id, 'screenshots');
});
test('pagination deduplicates and stops when the final page arrives', async () => {
  const calls = [];
  const pager = createMediaPager({ page: async (_, cursor) => { calls.push(cursor); return cursor ? { assets: [video('b'), photo('c')], endCursor: 'end', hasNextPage: false } : { assets: [photo('a'), video('b')], endCursor: 'cursor', hasNextPage: true }; } });
  await pager.load(RECENT_ALBUM);
  const next = await pager.load(RECENT_ALBUM, true);
  assert.deepEqual(next.assets.map(a => a.id), ['a', 'b', 'c']);
  assert.equal(await pager.load(RECENT_ALBUM, true), null);
  assert.deepEqual(calls, [null, 'cursor']);
});
test('rapid album switches discard stale responses and duplicate pagination requests', async () => {
  const pending = [];
  const pager = createMediaPager({ page: () => new Promise(resolve => pending.push(resolve)) });
  const old = pager.load(RECENT_ALBUM);
  assert.equal(await pager.load(RECENT_ALBUM, true), null);
  const current = pager.load(VIDEO_ALBUM);
  pending[1]({ assets: [video('b')], endCursor: 'new', hasNextPage: true });
  assert.equal((await current).assets[0].id, 'b');
  pending[0]({ assets: [photo('a')], hasNextPage: false });
  assert.equal(await old, null);
  assert.equal(pager.hasMore, true);
});
test('invalidating on permission change prevents an in-flight page from restoring revoked media', async () => {
  let resolve;
  const pager = createMediaPager({ page: () => new Promise(done => { resolve = done; }) });
  const pending = pager.load(RECENT_ALBUM);
  pager.invalidate();
  resolve({ assets: [photo('a')], hasNextPage: false });
  assert.equal(await pending, null);
});
test('editor handoff resolves only selected real URIs and retains metadata, duration in ms and selection order', async () => {
  const calls = [];
  const library = createStoryMediaLibrary({ getAssetInfoAsync: async (id, options) => { calls.push({ id, options }); return { localUri: `file:///real/${id}`, width: 720, height: 1280, duration: 12.5 }; } }, async () => 2048);
  const selected = [video('b'), photo('a')];
  const resolved = [];
  for (const [index, asset] of selected.entries()) resolved.push(await library.resolve(asset, index + 1));
  assert.deepEqual(resolved.map(a => a.assetId), ['b', 'a']);
  assert.deepEqual(resolved.map(a => a.selectionOrder), [1, 2]);
  assert.equal(resolved[0].duration, 12500);
  assert.equal(resolved[0].thumbnailUri, 'ph://b');
  assert.equal(resolved[0].fileSize, 2048);
  assert.equal(resolved[0].width, 720);
  assert.equal(resolved[0].uri, 'file:///real/b');
  assert.ok(calls.every(call => call.options.shouldDownloadFromNetwork));
});
test('cloud failures block handoff; unknown file size stays null; access checks never download originals', async () => {
  await assert.rejects(createStoryMediaLibrary({ getAssetInfoAsync: async () => ({ uri: 'ph://a' }) }).resolve(photo('a')), /indirilemedi/);
  const library = createStoryMediaLibrary({ getAssetInfoAsync: async (id, options) => {
    if (id === 'revoked') throw Error('denied');
    return { uri: 'content://provider/real', duration: 0 };
  } }, async () => { throw Error('size unavailable'); });
  assert.equal((await library.resolve(photo('a'))).fileSize, null);
  assert.deepEqual(await library.accessibleIds([photo('revoked'), photo('a')]), ['a']);
});
test('permission API asks only for photo and video and duration labels are stable', async () => {
  let args;
  const library = createStoryMediaLibrary({ requestPermissionsAsync: async (...values) => { args = values; return { granted: true }; } });
  await library.permission(true);
  assert.deepEqual(args, [false, ['photo', 'video']]);
  assert.equal(formatMediaDuration(125.9), '2:05');
  assert.equal(formatMediaDuration(-1), '0:00');
});

test('explicit single confirmation is idempotent, limited, and cannot replace a multi sequence', () => {
  const confirm = (state, asset, limit=10) => reduce(state, { type:'single', asset, limit });
  const state = confirm(initialPickerSelection, photo('a'));
  assert.equal(confirm(state, photo('a')), state);
  assert.equal(confirm(initialPickerSelection, photo('a'), 0).assets.length, 0);
  assert.equal(confirm({ ...state, multi:true }, video('b')).assets[0].id, 'a');
});
test('an asynchronous access audit cannot remove a newly selected item outside its snapshot', () => {
  const state={...initialPickerSelection,multi:true,assets:[photo('a'),video('b'),photo('new')]};
  assert.deepEqual(reduce(state,{type:'retain',ids:['a'],checkedIds:['a','b']}).assets.map(a=>a.id),['a','new']);
});
test('refresh replaces visited pages atomically, reuses unchanged thumbnails, and rebases pagination', async () => {
  let media=Array.from({length:1000},(_,i)=>({...photo(String(i)),modificationTime:1}));
  const requests=[];
  const library=createStoryMediaLibrary({getAssetsAsync:async query=>{
    requests.push(query);
    const start=query.after ? media.findIndex(a=>a.id===query.after)+1 : 0;
    const page=media.slice(start,start+query.first).map(a=>({...a}));
    return {assets:page,totalCount:media.length,endCursor:page.at(-1)?.id,hasNextPage:start+query.first<media.length};
  }});
  const pager=createMediaPager(library);
  let page=await pager.load(RECENT_ALBUM);
  page=await pager.load(RECENT_ALBUM,true);page=await pager.load(RECENT_ALBUM,true);
  const unchanged=page.assets[70];
  media=[photo('new'),...media.filter(a=>a.id!=='20')];
  requests.length=0;
  const next=await pager.load(RECENT_ALBUM,false,{preserve:true});
  assert.equal(requests.length,3);assert.ok(requests.every(q=>q.first===60));
  assert.equal(next.assets.length,180);assert.equal(next.assets[0].id,'new');
  assert.ok(!next.assets.some(a=>a.id==='20'));
  assert.equal(next.assets.find(a=>a.id===unchanged.id),unchanged);
  assert.equal((await pager.load(RECENT_ALBUM,true)).assets.length,240);
});
test('a stuck native cursor cannot trigger an infinite refresh loop', async()=>{
  let calls=0;
  const pager=createMediaPager({page:async()=>{calls++;return {assets:[photo('a')],endCursor:'same',hasNextPage:true};}});
  await pager.load(RECENT_ALBUM);
  const page=await pager.load(RECENT_ALBUM,false,{preserve:true});
  assert.equal(calls,3);assert.equal(page.hasNextPage,false);
});
test('album covers are lazy, deduplicated, limited to three concurrent reads, and reset after permission changes',async()=>{
  const pending=[];let reads=0;
  const library=createStoryMediaLibrary({getAssetsAsync:query=>new Promise(resolve=>{reads++;assert.equal(query.first,1);pending.push(()=>resolve({assets:[photo(query.album)]}));})});
  const covers=Array.from({length:6},(_,i)=>library.cover({id:`album-${i}`}));
  const duplicate=library.cover({id:'album-0'});
  assert.equal(duplicate,covers[0]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(reads,3);
  library.clearCovers();
  pending.splice(0).forEach(resolve=>resolve());
  const values=await Promise.all(covers);
  assert.equal(reads,3);assert.deepEqual(values.slice(3),[null,null,null]);
});
test('Android photo-only permission still lists allowed photos and never queries forbidden video files',async()=>{
  const queries=[];
  const library=createStoryMediaLibrary({
    getPermissionsAsync:async (_,types)=>types.length===1 && types[0]==='photo' ? {granted:true,status:'granted',accessPrivileges:'all'} : {granted:false,status:'denied',accessPrivileges:'none'},
    getAssetsAsync:async query=>{queries.push(query);return {assets:[photo('a')],hasNextPage:false};},
  },undefined,{platform:'android'});
  const permission=await library.permission();
  assert.equal(canReadLibrary(permission),true);assert.equal(permission.partialTypes,true);
  assert.deepEqual(permission.permittedMediaTypes,['photo']);
  await library.page(RECENT_ALBUM);
  assert.deepEqual(queries[0].mediaType,['photo']);
  const videos=await library.page(VIDEO_ALBUM);
  assert.equal(videos.assets.length,0);assert.equal(queries.length,1);
});
