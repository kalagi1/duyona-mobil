import test from 'node:test';
import assert from 'node:assert/strict';
import {
  carrySharedContent, contentShareUrl, normalizeShareParams,
  shareDestination, sharedContentAfterLogin, sharedContentLoginParams,
} from '../app/src/lib/shareLinks.js';

const root = 'https://api.duyona.com/public/share';

test('posts, media, profiles and rooms produce HTTPS URLs and open the right screen', () => {
  const room = '024be007-15c9-4707-a0a0-b59bed4892bd';
  assert.equal(contentShareUrl('post', 42), root + '/post/42');
  assert.equal(contentShareUrl('post', 42, { kind: 'image', index: 2 }), root + '/post/42?media=image&media_index=2');
  assert.equal(contentShareUrl('profile', 9), root + '/profile/9');
  assert.equal(contentShareUrl('room', room), root + '/room/' + room);
  assert.deepEqual(shareDestination({ kind: 'profile', id: '9' }), { pathname: '/appointment/detail', params: { id: '9' } });
  assert.deepEqual(shareDestination({ kind: 'room', id: room }), { pathname: '/rooms/[id]', params: { id: room } });
});

test('sign-in and registration preserve the selected video without accepting arbitrary redirects', () => {
  const params = normalizeShareParams('post', '42', 'video', '3');
  const loginParams = sharedContentLoginParams(params);
  assert.deepEqual(carrySharedContent({ ...loginParams, from: 'register' }), loginParams);
  assert.deepEqual(sharedContentAfterLogin(loginParams), {
    pathname: '/post/detail', params: { id: '42', media: 'video', media_index: '3' },
  });
  assert.deepEqual(carrySharedContent({ shareKind: 'post', shareId: '42/../login' }), {});
  assert.equal(sharedContentAfterLogin({ shareKind: 'https://other.example/', shareId: '42' }), null);
});

test('invalid targets are rejected and irrelevant query data is discarded', () => {
  for (const id of ['0', '42\n', 'a/b', '../rooms', ['42'], null]) {
    assert.equal(contentShareUrl('post', id), null);
  }
  assert.equal(contentShareUrl('post', 42, { kind: 'video', index: -1 }), root + '/post/42?media=video&media_index=0');
  assert.equal(contentShareUrl('profile', 42, { kind: 'video', index: 2 }), root + '/profile/42');
});
