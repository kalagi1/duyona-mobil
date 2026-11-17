import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDiscoveryRooms, filterDiscoveryRooms, sortUpcomingRooms, isOpenDemoRoom } from '../app/src/lib/roomDiscovery.js';

const now = Date.parse('2026-11-01T10:00:00Z');
test('upcoming discovery orders nearest future first and retains waiting sessions', () => {
  const rooms = [
    { id: 'later', scheduled_at: '2026-11-03T10:00:00Z' },
    { id: 'waiting', scheduled_at: '2026-10-31T10:00:00Z' },
    { id: 'nearest', scheduled_at: '2026-11-01T11:00:00Z' },
    { id: 'undated' },
    { id: 'invalid', scheduled_at: 'invalid' },
  ];
  assert.deepEqual(sortUpcomingRooms(rooms, now).map(r => r.id), ['nearest', 'later', 'waiting', 'undated', 'invalid']);
  assert.equal(rooms[0].id, 'later');
});
test('search matches Turkish titles, host names and topics without accent sensitivity', () => {
  const rooms = [{ room_title: 'İlişkiler Üzerine', creator_name: 'Işıl', tags: ['Özgüven'] }, { room_title: 'Uyku', creator_name: 'Ada', tags: [] }];
  assert.equal(filterDiscoveryRooms(rooms, 'iliskiler isil').length, 1);
  assert.equal(filterDiscoveryRooms(rooms, 'ozguven').length, 1);
  assert.equal(filterDiscoveryRooms(rooms, 'Ada')[0].room_title, 'Uyku');
  assert.equal(filterDiscoveryRooms(rooms, 'uyku iliskiler').length, 0);
  assert.equal(filterDiscoveryRooms(rooms, ' ').length, 2);
});
test('empty discovery results and undated schedules remain safe', () => {
  assert.deepEqual(sortUpcomingRooms([], now), []);
  assert.deepEqual(filterDiscoveryRooms([], 'kaygı'), []);
  assert.deepEqual(filterDiscoveryRooms([{}], 'uzman'), []);
  assert.equal(sortUpcomingRooms([{ id: 1 }, { id: 2 }], now)[0].id, 1);
});

test('only explicitly marked, unexpired demo rooms may be shown without participants', () => {
  const demo = { is_demo: true, demo_expires_at: '2026-11-01T10:20:00Z', is_ended: false };
  assert.equal(isOpenDemoRoom(demo, now), true);
  assert.equal(isOpenDemoRoom(demo, Date.parse(demo.demo_expires_at)), false);
  assert.equal(isOpenDemoRoom({ ...demo, is_ended: true }, now), false);
  assert.equal(isOpenDemoRoom({ ...demo, is_demo: false }, now), false);
  assert.equal(isOpenDemoRoom({ ...demo, demo_expires_at: 'invalid' }, now), false);
});

test('shared room feed deduplicates live rooms and keeps future rooms out of the live fallback', () => {
  const now = Date.parse('2026-11-09T11:00:00Z');
  const active = { id: 1, participant_count: 2 };
  const future = { id: 2, participant_count: 1, scheduled_at: '2026-11-09T13:00:00Z' };
  const ended = { id: 3, participant_count: 3, is_ended: true };
  const due = { id: 4, participant_count: 1, room_mode: 'planned', scheduled_at: '2026-11-09T10:00:00Z' };
  const rooms = classifyDiscoveryRooms([active, due, ended], [future, due], now);
  assert.deepEqual(rooms.liveRooms, [active, due]);
  assert.deepEqual(rooms.scheduledRooms, [future]);
  assert.deepEqual(classifyDiscoveryRooms([], [future], now).liveRooms, []);
});
