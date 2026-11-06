import { router } from "expo-router";

export function filterSettingsSections(sections, query) {
  const search = String(query || "").trim().toLocaleLowerCase("tr-TR");
  if (!search) return sections;
  return sections.map(section => ({
    ...section,
    items: section.items.filter(item => `${section.title} ${item.label} ${item.description || ""}`.toLocaleLowerCase("tr-TR").includes(search)),
  })).filter(section => section.items.length > 0);
}

export function backToSettings() {
  // Settings pages share one history entry; never pop through the profile redirect.
  router.replace("/profile/menu");
}

const SETTINGS_PAGES = new Set([
  "/profile/edit", "/profile/account", "/profile/notification-settings",
  "/profile/close-friends", "/profile/saved-posts", "/profile/archived-posts",
  "/story/archive", "/rooms/my-reservations", "/profile/favorite-managers",
  "/profile/privacy", "/profile/blocked-users", "/profile/delete-account",
  "/profile/help-center", "/profile/terms", "/profile/about",
  "/profile/privacy-policy", "/profile/daily-quote",
]);

export function handleSettingsHardwareBack(pathname) {
  if (!SETTINGS_PAGES.has(String(pathname || "").replace(/\/+$/, ""))) return false;
  backToSettings();
  return true;
}
