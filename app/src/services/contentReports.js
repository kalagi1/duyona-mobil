import apiClient from "../lib/apiClient";
import { reportCommentRequest } from "./commentsService";

export async function submitContentReport(type, id, reason, context = {}) {
  if (!id || !reason.trim()) throw new Error("Bildirim nedenini yaz.");
  if (type === "comment") return reportCommentRequest(id, reason);
  if (type === "room") {
    const payload = {
      room_id: context.roomId || "", room_title: context.roomTitle || "",
      manager_user_id: id, manager_name: context.name || "", manager_username: context.username || "",
      description: reason, reason, type: "red_list_warning", category: "red_list_warning", source: "live_room_manager",
    };
    const paths = ["/room-manager-warnings", "/admin/red-list-warnings", "/reports/red-list"];
    for (const path of paths) {
      try { return await apiClient.post(path, payload); }
      catch (error) { if (![404, 405].includes(error?.response?.status)) throw error; }
    }
    return apiClient.post(`/users/${encodeURIComponent(id)}/report`, {
      reason, report_type: "red_list_warning", room_id: payload.room_id, room_title: payload.room_title, extra: payload,
    });
  }
  const resource = { post: "posts", story: "stories", user: "users" }[type];
  if (!resource) throw new Error("Geçersiz bildirim türü.");
  return apiClient.post(`/${resource}/${encodeURIComponent(id)}/report`, { reason });
}
