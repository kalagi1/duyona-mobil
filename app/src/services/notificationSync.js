import apiClient from '../lib/apiClient';
import { queryClient } from '../lib/queryClient';
import { getAblyClient } from './ablyClient';
import { AppState } from 'react-native';
import { isStoryNotification } from '../lib/storyNotification';
let owner = null, generation = 0, channel = null, polling = null, appSubscription = null, refreshing = null;
const listeners = new Set();
let snapshot = { ownerId: null, unreadCount: 0, items: [] };
export const subscribeNotifications = listener => { listeners.add(listener); return () => listeners.delete(listener); };
export const notificationSnapshot = () => snapshot;
function publish(next) { snapshot = next; listeners.forEach(fn => fn()); }
export function setNotificationOwner(id) {
  const next = Number.isSafeInteger(Number(id)) && Number(id) > 0 ? Number(id) : null;
  if (next === owner) return;
  generation++; owner = next; refreshing = null;
  channel?.unsubscribe?.(); channel = null;
  if (polling) clearInterval(polling); polling = null;
  appSubscription?.remove(); appSubscription = null;
  queryClient.removeQueries({ queryKey: ['notifications'] });
  publish({ ownerId: owner, unreadCount: 0, items: [] });
  if (!owner) return;
  const token = generation, expected = owner;
  try { channel = getAblyClient().channels.get(`notifications:user:${owner}`); Promise.resolve(channel.subscribe('notifications.changed', () => { if (token === generation) void refreshNotifications(); })).catch(() => {}); } catch { /* Polling remains available when realtime is disabled. */ }
  polling = setInterval(() => { if (AppState.currentState === 'active' && owner === expected) void refreshNotifications(); }, 15000);
  appSubscription = AppState.addEventListener('change', state => { if (state === 'active') void refreshNotifications(); });
  void refreshNotifications();
}
export function refreshNotifications() {
  if (!owner || AppState.currentState !== 'active') return Promise.resolve();
  if (refreshing) return refreshing;
  const expected = owner, token = generation;
  const request = Promise.all([apiClient.get('/notifications', { params: { limit: 20 } }), apiClient.get('/notifications/unread-count')]).then(([list, count]) => {
    if (token !== generation || owner !== expected || Number(count.data?.owner_id) !== expected) return;
    const items = Array.isArray(list.data) ? list.data : [];
    publish({ ownerId: expected, unreadCount: Math.max(0, Number(count.data.unread_count) || 0), items });
    queryClient.setQueryData(['notifications','20'], items);
    queryClient.invalidateQueries({ queryKey: ['notifications'], refetchType: 'none' });
  }).catch(() => {}).finally(() => { if (refreshing === request) refreshing = null; });
  refreshing = request; return request;
}
async function refreshAfterRead(token) {
  // A refresh already in flight may contain the count from before the write.
  await refreshing;
  if (token === generation) await refreshNotifications();
}

export async function markNotificationRead(id) {
  const token = generation;
  await apiClient.post(`/notifications/${id}/read`);
  await refreshAfterRead(token);
}

export async function markVisibleNotificationsRead(ids) {
  if (!owner || AppState.currentState !== 'active') return [];
  const token = generation;
  const results = await Promise.allSettled(ids.map(id => apiClient.post(`/notifications/${id}/read`)));
  if (token !== generation) return [];
  const readIds = ids.filter((_id, index) => results[index].status === 'fulfilled');
  if (readIds.length) void refreshAfterRead(token);
  return readIds;
}

export async function markAllNotificationsRead() {
  const token = generation;
  await apiClient.post('/notifications/read-all');
  await refreshAfterRead(token);
  return token === generation;
}

export async function resolveStoryNotification(data) {
  const recipient = Number(data?.recipient_id || owner);
  const initialOwner = owner, token = generation;
  const notificationId = String(data?.notification_id || '');
  if (!/^[1-9]\d*$/.test(notificationId) || (initialOwner && recipient !== initialOwner)) return null;
  const { data: item } = await apiClient.get(`/notifications/${notificationId}`);
  const authorized = Number(item?.data?.recipient_id);
  const current = () => (!owner || owner === authorized) &&
    (generation === token || (!initialOwner && generation === token + 1 && owner === authorized));
  if (!current() || authorized <= 0 || !Number.isSafeInteger(authorized) ||
      (recipient && recipient !== authorized) || String(item?.id) !== notificationId || !isStoryNotification(item?.data)) return null;
  await markNotificationRead(item.id).catch(() => {});
  return current() ? item.data : null;
}
