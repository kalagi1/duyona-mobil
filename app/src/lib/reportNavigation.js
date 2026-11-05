import { router } from "expo-router";

export function openReportPage(type, id, extra = {}) {
  if (!id) return;
  // Allow native menus/story modals to finish dismissing before pushing a screen.
  setTimeout(() => router.push({
    pathname: "/report",
    params: { ...extra, type, id: String(id) },
  }), 350);
}
