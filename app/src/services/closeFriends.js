import apiClient from "../lib/apiClient";

export async function fetchCloseFriends() {
  try {
    const { data } = await apiClient.get("/close-friends");
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function addCloseFriend(userId) {
  if (!userId) return false;
  try {
    await apiClient.post(`/users/${userId}/close-friend`);
    return true;
  } catch {
    return false;
  }
}

export async function removeCloseFriend(userId) {
  if (!userId) return false;
  try {
    await apiClient.delete(`/users/${userId}/close-friend`);
    return true;
  } catch {
    return false;
  }
}
