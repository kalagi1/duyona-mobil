export function removeStoryFromGroups(groups, storyId) {
  if (!Array.isArray(groups)) return groups;
  const id = String(storyId);
  return groups.flatMap(group => {
    if (!Array.isArray(group?.items)) return [group];
    const items = group.items.filter(item => String(item?.id) !== id);
    if (items.length === group.items.length) return [group];
    if (!items.length) return [];
    return [{ ...group, items, seen_all: items.every(item => Boolean(item?.seen ?? item?.is_seen ?? item?.seen_by_me ?? false)) }];
  });
}

export function createStoryDeletion({ apiClient, queryClient, queryKey }) {
  const listeners = new Set();
  const deletedIds = new Set();
  const prune = groups => {
    let next = groups;
    deletedIds.forEach(id => { next = removeStoryFromGroups(next, id); });
    return next;
  };
  return {
    prune,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async remove(storyId) {
      await apiClient.delete(`/stories/${storyId}`);
      deletedIds.add(String(storyId));
      // Stop an older list request from restoring the item after deletion.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, prune);
      listeners.forEach(listener => listener(storyId));
      // Keep the updated cache visible; refresh from the server on the next visit.
      await queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
    },
  };
}
