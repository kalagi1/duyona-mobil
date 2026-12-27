import test from 'node:test';
import assert from 'node:assert/strict';
import { blendFollowing, followingCandidates, rememberSeen, FIRST_SLOT, SLOT_GAP, MAX_PER_PERSON, END_LIMIT } from '../app/src/lib/followingBlend.js';

const NOW = Date.parse('2026-12-28T00:00:00Z');
const hour = 3600000;
const post = (id, person, hoursAgo = 1, extra = {}) => ({ id, user_id: person, user: { id: person }, created_at: new Date(NOW - hoursAgo * hour).toISOString(), ...extra });
const discover = (from, count) => Array.from({ length: count }, (_, i) => post(from + i, 900 + i));
const pick = (posts, options) => followingCandidates(posts, { viewerId: 1, now: NOW, ...options }).map(item => item.id);
const places = list => list.flatMap((item, index) => item.from_following ? [index] : []);

test('own, anonymous, old, seen, liked and saved posts are never brought into Keşfet', () => {
  assert.deepEqual(pick([
    post(1, 1), post(2, 5, 1, { is_anonymous: true, user: { id: null, name: 'Anonim' } }), post(3, 5, 1, { anonymous: true }),
    post(4, 5, 24 * 8), post(5, 5), post(6, 5, 1, { liked_by_me: true }), post(7, 5, 1, { saved_by_me: true }),
    post(8, 5, 30), post(9, 6, 2), post(10, 1, 1, { reposted_by: { id: 5 } }), post(11, 77, 1, { reposted_by: { id: 1 } }),
  ], { seen: new Set(['5']) }), [9, 8]);
});

test('a share by someone followed counts by its share time and by the person who shared it', () => {
  const shared = post(20, 77, 24 * 30, { reposted_by: { id: 5 }, reposted_at: new Date(NOW - hour).toISOString() });
  assert.deepEqual(pick([shared]), [20]);
  const list = blendFollowing([], discover(100, 12), [shared, post(21, 5, 2), post(22, 6, 3)]);
  assert.deepEqual(list.filter(item => item.from_following).map(item => item.id), [20, 22]);
});

test('Keşfet opens with its own posts and followed posts stay sparse across pages', () => {
  const pool = Array.from({ length: 20 }, (_, i) => post(500 + i, 10 + i));
  let list = blendFollowing([], discover(100, 10), pool);
  assert.deepEqual(places(list), [FIRST_SLOT, FIRST_SLOT + SLOT_GAP + 1]);
  const firstPage = list;
  list = blendFollowing(list, discover(200, 10), pool);
  list = blendFollowing(list, discover(300, 10), pool);
  assert.deepEqual(list.slice(0, firstPage.length), firstPage, 'posts already on screen must not move');
  const spots = places(list);
  spots.slice(1).forEach((spot, i) => assert.equal(spot - spots[i], SLOT_GAP + 1));
  assert.ok(spots.length / list.length <= 1 / 6 + 0.01);
  assert.equal(new Set(list.map(item => item.id)).size, list.length);
  assert.equal(list.filter(item => !item.from_following).length, 30, 'no Keşfet post is lost');
});

test('one busy person cannot fill the feed and never appears twice in a row', () => {
  const busy = Array.from({ length: 15 }, (_, i) => post(500 + i, 10, i));
  assert.equal(places(blendFollowing([], discover(100, 40), busy)).length, 1);
  const mixed = blendFollowing([], discover(100, 60), [...busy, post(600, 11, 20), post(601, 12, 21)]).filter(item => item.from_following);
  mixed.slice(1).forEach((item, i) => assert.notEqual(item.user_id, mixed[i].user_id));
  assert.ok(mixed.filter(item => item.user_id === 10).length <= MAX_PER_PERSON);
});

test('a post that is in Keşfet as well is shown once', () => {
  const list = blendFollowing([], discover(100, 10), [post(108, 5), post(500, 6)]);
  assert.equal(list.filter(item => item.id === 108).length, 1);
  assert.equal(blendFollowing(list, [post(500, 6), post(300, 7)], []).filter(item => item.id === 500).length, 1);
});

test('when Keşfet runs out only a few followed posts are added, also when it is empty', () => {
  const pool = Array.from({ length: 9 }, (_, i) => post(500 + i, 10 + i));
  assert.equal(blendFollowing([], [], pool, { ended: true }).length, END_LIMIT);
  assert.equal(blendFollowing([], discover(100, 2), pool, { ended: true }).length, 2 + END_LIMIT);
  assert.deepEqual(blendFollowing([], discover(100, 2), [], { ended: true }), discover(100, 2).map((item, i) => ({ ...item, id: 100 + i })));
});

test('the list of seen posts keeps the newest entries and does not grow forever', () => {
  let seen = new Set();
  for (let i = 0; i < 400; i += 1) seen = rememberSeen(seen, [String(i)]);
  assert.equal(seen.size, 300);
  assert.ok(seen.has('399') && !seen.has('0'));
});
