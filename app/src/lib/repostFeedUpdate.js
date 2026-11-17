// Remove only the current user's repost entry, not another person's share or the author's post.
export function applyRepostFeedEvent(items, event, viewerId, profileOwnerId = null) {
  if (!event.data) return items;
  return items.flatMap(item => {
    if (String(item.id) !== String(event.postId)) return [item];
    if (event.unavailable) return [];
    const reposterId = item.reposted_by?.id;
    const authorId = item.user?.id || item.user_id;
    const ownRepost = viewerId && reposterId && String(reposterId) === String(viewerId);
    const ownProfileRepost = viewerId && profileOwnerId &&
      String(profileOwnerId) === String(viewerId) && String(authorId) !== String(viewerId);
    if (event.removed && (ownRepost || ownProfileRepost)) return [];
    return [{ ...item, ...event.data }];
  });
}
