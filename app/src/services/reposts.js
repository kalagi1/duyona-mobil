import apiClient from "../lib/apiClient";

const listeners = new Set();
const pending = new Set();
export const subscribeReposts = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const isRepostPending = (id) => pending.has(String(id));
const publish = (event) => listeners.forEach((listener) => listener(event));
export const publishPostChange = (postId, data, { unavailable = false } = {}) =>
  publish({ postId, data, unavailable });

export async function setReposted(postId, reposted) {
  const key = String(postId);
  if (pending.has(key)) return;
  pending.add(key);
  publish({ postId, pending: true });
  try {
    const { data } = await apiClient[reposted ? "put" : "delete"](`/posts/${postId}/repost`);
    publish({ postId, pending: false, data, removed: !reposted });
    return data;
  } finally {
    pending.delete(key);
    publish({ postId, pending: false });
  }
}

export async function quotePost(postId, caption) {
  const { data } = await apiClient.post(`/posts/${postId}/quote`, { caption });
  publish({ postId, pending: false, createdPost: data });
  try {
    const response = await apiClient.get(`/posts/${postId}`);
    const original = response.data;
    publish({ postId, pending: false, data: {
      reposted_by_me: original.reposted_by_me,
      reposts_count: original.reposts_count,
    } });
  } catch { /* The quote has already been saved; never retry creation for a counter refresh. */ }
  return data;
}
