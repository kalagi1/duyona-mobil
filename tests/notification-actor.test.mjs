import test from 'node:test';
import assert from 'node:assert/strict';
import { getNotificationActor, profileAvatarPath } from '../app/src/lib/notificationActor.js';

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
