export const getPostNotificationRoute = (data) => {
  const postId = data?.post_id || data?.postId;
  if (!postId) return null;
  const type = String(data?.type || data?.notification_type || "").toLowerCase();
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
