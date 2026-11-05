// Build a viewer from the caller's already-authorized feed, never a global cache.
export function getPostMediaEntries(posts = []) {
  const entries = [];
  const seen = new Set();
  for (const post of posts) {
    if (!post?.id) continue;
    const add = (kind, path, alt = '', dimensions = {}) => {
      if (typeof path !== 'string' || !path.trim()) return;
      const key = `${post.id}:${kind}:${path}`;
      if (seen.has(key)) return;
      seen.add(key);
      entries.push({ key, kind, path, alt, post, width: Number(dimensions.width) || 0, height: Number(dimensions.height) || 0 });
    };
    add('video', post.video_path || post.video_url, '', { width: post.video_width, height: post.video_height });
    const media = [
      ...(Array.isArray(post.media) ? post.media : []),
      ...(Array.isArray(post.images) ? post.images : []),
    ];
    for (const item of media) {
      const path = typeof item === 'string' ? item : item?.path || item?.url;
      const type = String(item?.type || item?.mime_type || item?.content_type || '').toLowerCase();
      const extension = String(path || '').split(/[?#]/)[0].toLowerCase();
      if (type.startsWith('audio') || /\.(mp3|m4a|wav|aac|ogg)$/.test(extension)) continue;
      const video = type.startsWith('video') || /\.(mp4|mov|m4v|webm)$/.test(extension);
      add(video ? 'video' : 'image', path, item?.alt_text || item?.alt || '', item);
    }
  }
  return entries;
}

export function mediaStartIndex(entries, postId, path, kind) {
  const exact = entries.findIndex(item => String(item.post.id) === String(postId) && item.path === path && (!kind || item.kind === kind));
  if (exact >= 0) return exact;
  const first = entries.findIndex(item => String(item.post.id) === String(postId));
  return first >= 0 ? first : 0;
}

export function mediaPageIndex(offset, height, count) {
  if (height <= 0 || count <= 0) return 0;
  return Math.max(0, Math.min(count - 1, Math.round(offset / height)));
}

// Native lists can report no visible items while a modal is being laid out.
// Preserve the tapped page until another page actually becomes visible.
export function visibleMediaPageIndex(viewableItems, previousIndex) {
  const visible = viewableItems.find(item => item.isViewable && item.index != null);
  return visible?.index ?? previousIndex;
}

export function getMediaViewerEntries(posts, selection) {
  const entries = getPostMediaEntries(posts);
  if (!selection || !entries.length) return { entries };
  const selectedIndex = mediaStartIndex(entries, selection.postId, selection.path, selection.kind);
  // Start with the tapped item, then expose the entire authorized feed below it.
  // Photos before the tapped video must remain reachable by swiping forward.
  return { entries: [entries[selectedIndex], ...entries.filter((_, index) => index !== selectedIndex)] };
}

export function mediaContentFit(width, height) {
  return width > 0 && height > width * 1.4 ? 'cover' : 'contain';
}

export function isFullScreenPortrait(width, height) {
  const ratio = Number(width) / Number(height);
  return Number(width) > 0 && Number(height) > 0 && Math.abs(ratio - 9 / 16) <= 0.02;
}
