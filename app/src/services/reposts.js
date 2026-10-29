import apiClient from "../lib/apiClient";

const listeners = new Set();
const pending = new Set();
export const subscribeReposts = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const isRepostPending = (id) => pending.has(String(id));
const publish = (event) => listeners.forEach((listener) => listener(event));

export async function setReposted(postId, reposted) {
  const key = String(postId);
  if (pending.has(key)) return;
  pending.add(key);
  publish({ postId, pending: true });
  try {
    const { data } = await apiClient[reposted ? "put" : "delete"](`/posts/${postId}/repost`);
    publish({ postId, pending: false, data });
    return data;
  } finally {
    pending.delete(key);
    publish({ postId, pending: false });
  }
}
