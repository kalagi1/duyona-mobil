import test from 'node:test';
import assert from 'node:assert/strict';
import { getNewFollowerId, getNotificationActor, profileAvatarPath } from '../app/src/lib/notificationActor.js';

test('follow notifications resolve the sender, not the notification recipient', () => {
  assert.equal(getNotificationActor({ user_id: 99, data: { type: 'follow_request', follower_id: 12 } }).id, '12');
  assert.equal(getNotificationActor({ data: { type: 'follow_request_accepted', followed_id: 34, follower_id: 99 } }).id, '34');
  assert.equal(getNotificationActor({ data: { type: 'follow_request_rejected', followed_id: 34 } }).id, '34');
  assert.equal(getNotificationActor({ user_id: 99, data: { type: 'system' } }).id, '');
});
test('nested senders and empty legacy avatar fields fall back correctly', () => {
  assert.deepEqual(getNotificationActor({ data: { actor_profile_image: 'null', sender: { id: 8, name: 'Ada', avatar_url: ' avatars/ada.jpg ' } } }), { id: '8', name: 'Ada', avatar: 'avatars/ada.jpg' });
  assert.equal(profileAvatarPath({ profile_image: 'undefined', avatar_url: 'avatar.jpg' }), 'avatar.jpg');
});

test('only a new follower notification with a valid follower id offers removal', () => {
  assert.equal(getNewFollowerId({ data: { type: 'follow_accepted', follower_id: 12, actor_id: 99, follow_id: 25 } }), '12');
  for (const type of ['follow_request', 'follow_request_accepted', 'follow_request_rejected', 'post_like']) {
    assert.equal(getNewFollowerId({ data: { type, follower_id: 12 } }), '');
  }
  assert.equal(getNewFollowerId({ data: { type: 'follow_accepted', actor_id: 99 } }), '');
  assert.equal(getNewFollowerId({ data: { type: 'follow_accepted', follower_id: '12/a' } }), '');
});
