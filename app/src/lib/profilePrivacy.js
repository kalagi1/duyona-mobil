export function privateAccountValue(value) {
  if ([true, 1, "1"].includes(value)) return true;
  if ([false, 0, "0"].includes(value)) return false;
  return null;
}

export function profilePostsLocked(profile, isOwnProfile, serverLocked = false) {
  if (isOwnProfile) return false;
  if (serverLocked || privateAccountValue(profile?.can_view_posts) === false) return true;
  return privateAccountValue(profile?.is_private_account) === true && profile?.follow_status !== "following";
}
