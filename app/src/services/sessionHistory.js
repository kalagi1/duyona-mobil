import apiClient from "../lib/apiClient";

export async function fetchSessionHistory() {
  const { data } = await apiClient.get("/appointments/my");
  return Array.isArray(data) ? data : [];
}
