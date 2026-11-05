import apiClient from "../lib/apiClient";
import { API_CONFIG } from "../config/api";

export const COMMENTS_STALE_TIME = 60 * 1000;

export const commentQueryKeys = {
  postComments: (postId) => ["post-comments", String(postId || "")],
};

export const mediaUrl = (raw) => {
  if (!raw) return null;
  const value = String(raw);
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  const cleaned = value.replace(/^\/+/, "");
  const baseFront =
    API_CONFIG.FRONT_URL ||
    (API_CONFIG.BASE_URL ? API_CONFIG.BASE_URL.replace(/\/api\/?$/, "/") : "");
  if (cleaned.startsWith("storage/")) return `${baseFront}${cleaned}`;
  return `${baseFront}storage/${cleaned}`;
};

export const formatCommentRelativeTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 45) return "Şimdi";
  if (diffSec < 3600) return `${Math.max(1, Math.floor(diffSec / 60))} dk önce`;
  if (diffSec < 86400) return `${Math.max(1, Math.floor(diffSec / 3600))} sa önce`;
  const diffDay = Math.max(1, Math.floor(diffSec / 86400));
  if (diffDay < 7) return `${diffDay} gün önce`;
  return date.toLocaleDateString("tr-TR", { day: "2-digit", month: "short" });
};

const isFallbackFriendlyError = (error) => {
  const status = Number(error?.response?.status || 0);
  const message = String(
    error?.response?.data?.message || error?.message || ""
  ).toLowerCase();

  return (
    !status ||
    status === 404 ||
    status === 405 ||
    status === 501 ||
    message.includes("not found") ||
    message.includes("method not allowed") ||
    message.includes("route") ||
    message.includes("endpoint")
  );
};

const requestWithFallbacks = async (requests) => {
  let lastError = null;

  for (let index = 0; index < requests.length; index += 1) {
    try {
      return await requests[index]();
    } catch (error) {
      lastError = error;
      if (index === requests.length - 1 || !isFallbackFriendlyError(error)) {
        throw error;
      }
    }
  }

  throw lastError;
};

const slugifyHandle = (value) =>
  String(value || "")
    .trim()
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/^@+/, "")
    .replace(/\s+/g, "")
    .replace(/[^\p{L}\p{N}_.]/gu, "");

export const resolveUserUsername = (user) =>
  slugifyHandle(
    user?.username ||
      user?.user_name ||
      user?.userName ||
      user?.screen_name ||
      user?.handle ||
      user?.nick_name ||
      user?.nickname ||
      user?.profile?.username ||
      user?.profile?.user_name ||
      user?.profile?.userName ||
      user?.full_name ||
      user?.name ||
      ""
  );

export const resolveUserId = (entity) =>
  Number(
    entity?.id ??
      entity?.user_id ??
      entity?.userId ??
      entity?.user?.id ??
      entity?.user?.user_id ??
      entity?.profile?.id ??
      0
  );

const normalizeUser = (user) => {
  if (!user) return null;
  const username = resolveUserUsername(user);
  return {
    ...user,
    id: user?.id ?? null,
    name: user?.name || user?.full_name || user?.username || "Kullanıcı",
    username,
    avatar:
      user?.avatar ||
      user?.profile_image ||
      user?.avatar_url ||
      user?.profile_photo ||
      null,
  };
};

export const normalizeComment = (comment) => {
  const normalizedUser = normalizeUser({
    ...(comment?.user || {}),
    username:
      comment?.user?.username ||
      comment?.user?.user_name ||
      comment?.user?.userName ||
      comment?.username ||
      comment?.user_name ||
      comment?.userName ||
      comment?.screen_name ||
      comment?.handle ||
      comment?.nick_name ||
      comment?.nickname ||
      "",
  });
  const repliesRaw = Array.isArray(comment?.replies)
    ? comment.replies
    : Array.isArray(comment?.children)
      ? comment.children
      : Array.isArray(comment?.replies?.data)
        ? comment.replies.data
        : [];

  const replies = repliesRaw.map(normalizeComment);
  const likesCount = Number(
    comment?.likes_count ??
      comment?.likesCount ??
      (Array.isArray(comment?.likes) ? comment.likes.length : 0) ??
      0
  );
  const repliesCount = Number(comment?.replies_count ?? comment?.reply_count ?? replies.length ?? 0);

  return {
    ...comment,
    id: Number(comment?.id ?? 0),
    post_id: Number(comment?.post_id ?? comment?.postId ?? 0),
    user_id: Number(comment?.user_id ?? comment?.user?.id ?? comment?.user?.user_id ?? 0),
    parent_id: comment?.parent_id ?? comment?.parentId ?? null,
    body: String(comment?.body || ""),
    image_url: mediaUrl(comment?.image_url || comment?.image_path),
    created_at: comment?.created_at || comment?.createdAt || null,
    updated_at: comment?.updated_at || comment?.updatedAt || null,
    likes_count: Number.isFinite(likesCount) ? likesCount : 0,
    replies_count: Number.isFinite(repliesCount) ? repliesCount : 0,
    is_liked_by_me: Boolean(
      comment?.is_liked_by_me ?? comment?.liked_by_me ?? comment?.isLikedByMe ?? false
    ),
    like_pending: Boolean(comment?.like_pending),
    user: normalizedUser,
    replies,
  };
};

const flattenNormalizedComments = (comments, bucket = []) => {
  (Array.isArray(comments) ? comments : []).forEach((comment) => {
    if (!comment?.id) return;
    const shallow = {
      ...comment,
      replies: [],
      replies_count: Number(comment?.replies_count || 0),
    };
    bucket.push(shallow);
    if (Array.isArray(comment?.replies) && comment.replies.length) {
      flattenNormalizedComments(comment.replies, bucket);
    }
  });
  return bucket;
};

const attachRepliesFromFlatList = (comments) => {
  const byId = new Map();
  const roots = [];

  comments.forEach((item) => {
    byId.set(item.id, { ...item, replies: [] });
  });

  const resolveRootId = (item) => {
    let current = item;
    const visited = new Set();

    while (current?.parent_id && byId.has(Number(current.parent_id))) {
      const parentId = Number(current.parent_id);
      if (visited.has(parentId)) break;
      visited.add(parentId);
      current = byId.get(parentId);
    }

    return Number(current?.id || item?.id || 0);
  };

  byId.forEach((item) => {
    if (item.parent_id && byId.has(Number(item.parent_id))) {
      const rootId = resolveRootId(item);
      const parent = byId.get(rootId);
      if (!parent || parent.id === item.id) {
        roots.push(item);
        return;
      }
      const alreadyExists = parent.replies.some((reply) => reply.id === item.id);
      if (!alreadyExists) {
        parent.replies.push({
          ...item,
          replies: [],
          replies_count: 0,
        });
      }
      parent.replies_count = Math.max(Number(parent.replies_count || 0), parent.replies.length);
    } else {
      roots.push(item);
    }
  });

  const sortComments = (items) =>
    items
      .map((item) => ({
        ...item,
        replies: sortComments(item.replies || []),
        replies_count: Math.max(Number(item.replies_count || 0), Array.isArray(item.replies) ? item.replies.length : 0),
      }))
      .sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime());

  return sortComments(roots);
};

const flattenRepliesForDisplay = (comments) =>
  (Array.isArray(comments) ? comments : []).map((comment) => {
    const flattenedReplies = [];

    const collectReplies = (items) => {
      (Array.isArray(items) ? items : []).forEach((item) => {
        if (!item?.id) return;
        flattenedReplies.push({
          ...item,
          replies: [],
          replies_count: 0,
        });
        if (Array.isArray(item?.replies) && item.replies.length) {
          collectReplies(item.replies);
        }
      });
    };

    collectReplies(comment?.replies || []);

    return {
      ...comment,
      replies: flattenedReplies.sort(
        (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
      ),
      replies_count: Math.max(
        Number(comment?.replies_count || 0),
        flattenedReplies.length
      ),
    };
  });

export const normalizeCommentThread = (payload) => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];

  return flattenRepliesForDisplay(
    attachRepliesFromFlatList(flattenNormalizedComments(list.map(normalizeComment)))
  );
};

export const updateCommentInThread = (comments, commentId, updater) =>
  (comments || []).map((comment) => {
    if (comment.id === commentId) {
      return updater(comment);
    }
    if (!Array.isArray(comment.replies) || comment.replies.length === 0) {
      return comment;
    }
    return {
      ...comment,
      replies: updateCommentInThread(comment.replies, commentId, updater),
    };
  });

export const removeCommentFromThread = (comments, commentId) => {
  const next = [];

  (comments || []).forEach((comment) => {
    if (Number(comment?.id) === Number(commentId)) {
      return;
    }

    const nextReplies = Array.isArray(comment?.replies)
      ? removeCommentFromThread(comment.replies, commentId)
      : [];

    next.push({
      ...comment,
      replies: nextReplies,
      replies_count:
        Number(comment?.replies_count || 0) > 0 && nextReplies.length !== (comment?.replies || []).length
          ? Math.max(0, Number(comment?.replies_count || 0) - 1)
          : Number(comment?.replies_count || nextReplies.length || 0),
    });
  });

  return next;
};

export const removeCommentsByUserFromThread = (comments, userId) =>
  (comments || []).reduce((next, comment) => {
    if (Number(comment?.user?.id || comment?.user_id || 0) === Number(userId || 0)) {
      return next;
    }

    const nextReplies = Array.isArray(comment?.replies)
      ? removeCommentsByUserFromThread(comment.replies, userId)
      : [];

    next.push({
      ...comment,
      replies: nextReplies,
      replies_count: nextReplies.length,
    });
    return next;
  }, []);

export const insertCommentIntoThread = (comments, newComment, parentId = null) => {
  const nextComment = normalizeComment(newComment);

  if (!parentId) {
    return [...(comments || []), { ...nextComment, replies: nextComment.replies || [] }];
  }

  const targetParentId = Number(parentId);
  let attached = false;

  const nextThread = (comments || []).map((comment) => {
    if (Number(comment?.id) === targetParentId) {
      attached = true;
      return {
        ...comment,
        replies_count: Number(comment?.replies_count || 0) + 1,
        replies: [...(comment?.replies || []), { ...nextComment, replies: [], replies_count: 0 }],
      };
    }

    const hasDescendantMatch = Array.isArray(comment?.replies)
      ? comment.replies.some((reply) => Number(reply?.id) === targetParentId)
      : false;

    if (hasDescendantMatch) {
      attached = true;
      return {
        ...comment,
        replies_count: Number(comment?.replies_count || 0) + 1,
        replies: [...(comment?.replies || []), { ...nextComment, replies: [], replies_count: 0 }],
      };
    }

    return comment;
  });

  if (attached) {
    return nextThread;
  }

  return [...(comments || []), { ...nextComment, replies: nextComment.replies || [] }];
};

export const fetchPostComments = async (postId, signal) => {
  const { data } = await apiClient.get(`/posts/${postId}/comments`, { signal });
  return normalizeCommentThread(data);
};

export const createPostComment = async ({ postId, body, parentId = null, attachment = null }) => {
  const payload = { body };
  if (attachment?.uri) {
    const { fileToBase64DataUri } = await import("../lib/mediaUpload");
    payload.image_base64 = await fileToBase64DataUri(attachment.uri, attachment.name, attachment.mimeType);
  }
  if (parentId) payload.parent_id = parentId;
  const { data } = await apiClient.post(`/posts/${postId}/comments`, payload);
  return normalizeComment(data);
};

export const toggleCommentLikeRequest = async (commentId) => {
  const { data } = await apiClient.post(`/comments/${commentId}/like`);
  return {
    comment_id: Number(data?.comment_id ?? commentId),
    liked: Boolean(data?.liked),
    likes_count: Number(data?.likes_count ?? 0),
  };
};

export const editCommentRequest = async ({ commentId, body }) => {
  const { data } = await apiClient.patch(`/comments/${commentId}`, { body });
  return normalizeComment(data);
};

export const deleteCommentRequest = async (commentId) => {
  const { data } = await requestWithFallbacks([
    () => apiClient.delete(`/comments/${commentId}`),
    () => apiClient.post(`/comments/${commentId}/delete`),
    () => apiClient.post(`/comments/${commentId}`, { _method: "DELETE" }),
    () => apiClient.delete(`/posts/comments/${commentId}`),
    () => apiClient.post(`/posts/comments/${commentId}/delete`),
  ]);
  return { comment_id: Number(commentId), deleted_count: Number(data?.deleted_count || 1) };
};

export const reportCommentRequest = async (commentId, reason = "Uygunsuz yorum") => {
  await requestWithFallbacks([
    () => apiClient.post(`/comments/${commentId}/report`, { reason }),
    () => apiClient.post(`/comments/report`, { comment_id: commentId, reason }),
    () => apiClient.post(`/comment-reports`, { comment_id: commentId, reason }),
  ]);
  return { comment_id: Number(commentId) };
};

export const blockUserRequest = async (userId) => {
  await requestWithFallbacks([
    () => apiClient.post(`/users/${userId}/block`),
    () => apiClient.post(`/user-blocks`, { blocked_user_id: userId }),
    () => apiClient.post(`/blocks`, { user_id: userId }),
  ]);
  return { user_id: Number(userId) };
};
