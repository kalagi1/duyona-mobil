export const getPostNotificationRoute = (data) => {
  if (typeof data === "string") {
    try { data = JSON.parse(data); } catch { return null; }
  }
  const type = String(data?.type || data?.notification_type || "").toLowerCase();
  const isPostTarget = String(data?.target_type || data?.entity_type || "").toLowerCase() === "post";
  const postId = data?.post_id || data?.postId || data?.post?.id ||
    (isPostTarget ? data?.target_id || data?.entity_id : null);
  if (!postId || !/^\d+$/.test(String(postId)) || Number(postId) <= 0) return null;
  const commentId = data?.comment_id || data?.commentId;
  const isComment = type === "post_comment" || type === "post_comment_reply" || Boolean(commentId);
  return {
    pathname: "/post/detail",
    params: {
      id: String(postId),
      ...(isComment ? { open_comments: "1" } : {}),
      ...(commentId ? { comment_id: String(commentId) } : {}),
    },
  };
};

// Never render an API envelope or an unrelated post as a post card.
export const unwrapPostResponse = (payload, postId) => {
  const candidates = [payload?.data?.post, payload?.data, payload?.post, payload];
  return candidates.find((post) => post && !Array.isArray(post) &&
    post.id != null && String(post.id) === String(postId)) || null;
};

export const findCommentTarget = (comments, commentId) => {
  if (!commentId) return null;
  for (let index = 0; index < comments.length; index += 1) {
    const root = comments[index];
    if (String(root.id) === String(commentId)) return { index, rootId: root.id, isReply: false };
    if ((root.replies || []).some((reply) => String(reply.id) === String(commentId))) {
      return { index, rootId: root.id, isReply: true };
    }
  }
  return null;
};
