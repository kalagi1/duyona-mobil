export function getAvatarInitials(name, fallback = "K") {
  return String(name || "").trim().split(/\s+/).filter(Boolean).slice(0, 2)
    .map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("tr-TR") || fallback;
}

export function getRoomParticipantProfile(participant) {
  const user = participant?.roomUser || {};
  let metadata = {};
  try {
    metadata = typeof participant?.metadata === "string"
      ? JSON.parse(participant.metadata) : participant?.metadata || {};
  } catch {}
  if ([true, 1, "1"].includes(user.is_anonim) ||
      [true, 1, "1"].includes(metadata?.is_anonim)) return null;
  const candidates = [user.user_id, user.id, participant?.user_id, metadata?.user_id, participant?.identity, participant?.id];
  const id = candidates.find((value) => /^\d+$/.test(String(value || "")) && Number(value) > 0);
  if (!id) return null;
  return {
    pathname: "/appointment/detail",
    params: {
      id: String(id),
      role: String(user.role || metadata?.role || "user"),
      name: String(user.name || participant?.displayName || participant?.name || ""),
    },
  };
}
