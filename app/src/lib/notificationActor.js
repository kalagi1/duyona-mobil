const text = value => typeof value === 'string' && value.trim() && !['null', 'undefined'].includes(value.trim().toLowerCase()) ? value.trim() : '';

export function profileAvatarPath(profile) {
  return [profile?.profile_image, profile?.avatar_url, profile?.profile_photo_url, profile?.profile_photo]
    .map(text).find(Boolean) || '';
}

export function getNotificationActor(item) {
  const data = item?.data || {};
  const actor = data.actor || data.sender || data.from_user || {};
  const followReply = ['follow_request_accepted', 'follow_request_rejected'].includes(data.type);
  const id = data.actor_id || data.sender_id || data.from_user_id || (followReply ? data.followed_id : data.follower_id) || actor.id || data.user_id || '';
  return {
    id: String(id).trim(),
    name: text(data.actor_name) || text(data.sender_name) || text(actor.name),
    avatar: [data.actor_profile_image, data.actor_avatar_url, data.sender_profile_image, data.sender_avatar_url, profileAvatarPath(actor)]
      .map(text).find(Boolean) || '',
  };
}

export function getNewFollowerId(item) {
  if (item?.data?.type !== 'follow_accepted') return '';
  const id = String(item.data.follower_id ?? '').trim();
  return /^[1-9]\d*$/.test(id) ? id : '';
}
