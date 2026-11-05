import test from 'node:test';
import assert from 'node:assert/strict';
import { getPostMediaEntries, mediaStartIndex, mediaPageIndex, visibleMediaPageIndex } from '../app/src/lib/postMediaFeed.js';

test('media viewer follows source order, includes galleries and skips audio and empty posts', () => {
  const posts = [
    { id: 1, caption: 'Text' },
    { id: 2, media: [{path:'one.jpg'}, {path:'two.jpg'}] },
    { id: 3, video_path: 'clip.mp4', media: [{path:'clip.mp4',type:'video/mp4'},{path:'voice.m4a'},{path:'cover.jpg'}] },
    { id: 4, images: [{url:'last.png'}] },
  ];
  const entries = getPostMediaEntries(posts);
  assert.deepEqual(entries.map(item => [item.post.id,item.kind,item.path]), [[2,'image','one.jpg'],[2,'image','two.jpg'],[3,'video','clip.mp4'],[3,'image','cover.jpg'],[4,'image','last.png']]);
  assert.equal(entries[0].post, posts[1]);
});
test('opens exactly the tapped gallery image or video without jumping to first media', () => {
  const entries = getPostMediaEntries([{id:2,media:[{path:'one.jpg'},{path:'two.jpg'}]},{id:3,video_path:'clip.mp4'}]);
  assert.equal(mediaStartIndex(entries, '2', 'two.jpg'), 1);
  assert.equal(mediaStartIndex(entries, 3, 'clip.mp4', 'video'), 2);
  assert.equal(mediaStartIndex(entries, 3, 'removed.mp4'), 2);
  assert.equal(mediaStartIndex([], 3, 'removed.mp4'), 0);
});
test('source-only access, duplicate reposts and malformed media are handled safely', () => {
  const post={id:1,media:[null,{path:''},{url:'photo.jpg?x=1'},{path:'audio.mp3?key=1'},{path:'movie.mov?key=1'}]};
  const entries=getPostMediaEntries([post,post,null,{caption:'missing id'}]);
  assert.equal(entries.length,2);
  assert.deepEqual(entries.map(item=>item.kind),['image','video']);
  assert.deepEqual(getPostMediaEntries([]),[]);
});
test('vertical page snapping stays bounded across screen sizes and overscroll', () => {
  for (const height of [568,844,900,1024]) {
    assert.equal(mediaPageIndex(height * 2, height, 5),2);
    assert.equal(mediaPageIndex(-100,height,5),0);
    assert.equal(mediaPageIndex(height * 20,height,5),4);
  }
  assert.equal(mediaPageIndex(0,0,0),0);
});

test('opening and layout transitions keep the tapped video selected until a new page is visible', () => {
  let index = mediaStartIndex(getPostMediaEntries([{id:1,media:[{path:'photo.jpg'}]}, {id:2,video_path:'clip.mp4'}]), 2, 'clip.mp4', 'video');
  assert.equal(index, 1);
  index = visibleMediaPageIndex([], index);
  assert.equal(index, 1);
  index = visibleMediaPageIndex([{index:0,isViewable:false}], index);
  assert.equal(index, 1);
  index = visibleMediaPageIndex([{index:0,isViewable:true}], index);
  assert.equal(index, 0);
});

test('photos and videos share one queue regardless of the tapped media type', async () => {
  const { getMediaViewerEntries } = await import('../app/src/lib/postMediaFeed.js');
  const posts = [{id:1,media:[{path:'a.jpg'},{path:'b.jpg'}]}, {id:2,video_path:'a.mp4'}, {id:3,media:[],images:[{url:'c.jpg'}]}, {id:4,video_path:'b.mp4'}];
  for (const selection of [{postId:2,path:'a.mp4',kind:'video'}, {postId:1,path:'b.jpg',kind:'image'}]) {
    const { entries } = getMediaViewerEntries(posts, selection);
    assert.equal(entries[0].path, selection.path);
    assert.deepEqual(entries.slice(1).map(item => item.path), ['a.jpg', 'b.jpg', 'a.mp4', 'c.jpg', 'b.mp4'].filter(path => path !== selection.path));
    assert.equal(entries.filter(item => item.kind === 'image').length, 3);
    assert.equal(entries.filter(item => item.kind === 'video').length, 2);
    assert.equal(entries[mediaStartIndex(entries, selection.postId, selection.path, selection.kind)].path, selection.path);
  }
});

test('both image response fields are read without repeating the same media', () => {
  const entries = getPostMediaEntries([{id:1,media:[{path:'a.jpg'}],images:[{url:'a.jpg'},{url:'b.jpg'}]}]);
  assert.deepEqual(entries.map(item => item.path), ['a.jpg','b.jpg']);
});
test('portrait video can fill the screen while landscape and square video remain uncropped', async () => {
  const { mediaContentFit } = await import('../app/src/lib/postMediaFeed.js');
  assert.equal(mediaContentFit(1080,1920),'cover');
  assert.equal(mediaContentFit(1920,1080),'contain');
  assert.equal(mediaContentFit(1080,1080),'contain');
  assert.equal(mediaContentFit(undefined,undefined),'contain');
});

// Regression: source photos can precede every video on the home feed.
test('swiping forward from a video includes earlier photos and appended media', async () => {
  const { getMediaViewerEntries } = await import('../app/src/lib/postMediaFeed.js');
  const posts = [{ id: 1, media: [{ path: 'photo.jpg' }] }, { id: 2, video_path: 'first.mp4' }, { id: 3, video_path: 'second.mp4' }];
  const selection = { postId: 2, path: 'first.mp4', kind: 'video' };
  const initial = getMediaViewerEntries(posts, selection).entries;
  assert.deepEqual(initial.map(item => item.path), ['first.mp4', 'photo.jpg', 'second.mp4']);
  const next = getMediaViewerEntries([...posts, { id: 4, images: [{ url: 'next.jpg' }] }], selection).entries;
  assert.deepEqual(next.slice(0, initial.length), initial);
  assert.equal(next.at(-1).path, 'next.jpg');
});
