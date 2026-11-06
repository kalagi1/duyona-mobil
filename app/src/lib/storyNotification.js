const id = value => /^[1-9]\d{0,14}$/.test(String(value || '')) ? String(value) : '';
export const isStoryNotification = data => /^story_(mention|like|reply|interaction|comment|notification|unavailable)$/.test(String(data?.type || ''));
export function storyNotificationRoute(data) {
  if (!isStoryNotification(data)) return null;
  if (data.type === 'story_notification') return { pathname: '/notifications', params: { notificationId: id(data.notification_id) } };
  if (data.type === 'story_reply' && id(data.conversation_id)) return { pathname: '/messages/chat', params: { conversationId: id(data.conversation_id), targetUserId: id(data.actor_id), targetName: String(data.actor_name || 'Kullanıcı'), ...(id(data.message_id) ? { messageId: id(data.message_id) } : {}) } };
  if (data.type === 'story_unavailable') return { pathname: '/story/viewer', params: { unavailable: '1' } };
  if (!id(data.story_id) || !id(data.story_user_id)) return { pathname: '/notifications' };
  return { pathname: '/story/viewer', params: { storyId: id(data.story_id), userId: id(data.story_user_id), scope: 'profile' } };
}
