export function getAvatarInitials(name, fallback = "K") {
  return String(name || "").trim().split(/\s+/).filter(Boolean).slice(0, 2)
    .map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("tr-TR") || fallback;
}

function participantMetadata(participant) {
  try {
    return typeof participant?.metadata === "string"
      ? JSON.parse(participant.metadata) : participant?.metadata || {};
  } catch {
    return {};
  }
}

function hasAnonymousIdentity(...sources) {
  return sources.some(source =>
    [source?.name, source?.username, source?.full_name, source?.displayName]
      .some(name => String(name || "").trim().toLowerCase() === "rumuz")
    || [source?.is_anonim, source?.isAnonim, source?.is_anonymous, source?.anonymousAvatar]
      .some(flag => [true, 1, "1"].includes(flag)),
  );
}

export function isAnonymousRoomParticipant(participant, roomUser) {
  if (participant?.anonymousAvatar === true) return true;
  const metadata = participantMetadata(participant);
  if (typeof metadata?.is_anonymous === "boolean") return metadata.is_anonymous;
  if (typeof participant?.is_anonymous === "boolean") return participant.is_anonymous;
  return hasAnonymousIdentity(participant, metadata, roomUser, roomUser?.user);
}

export function getRoomParticipantPremium(participant, roomUser) {
  const metadata = participantMetadata(participant);
  if (![true, 1, "1"].includes(metadata?.is_premium)) return null;
  return hasAnonymousIdentity(participant, metadata, roomUser, roomUser?.user) ? null : metadata;
}

export function formatRoomParticipantName(name, participant, roomUser, roomOwner) {
  const label = String(name || "").trim();
  const metadata = participantMetadata(participant);
  const participantRole = metadata?.role || roomUser?.role || roomUser?.user?.role;
  const isPsychologist = [roomOwner?.role, participantRole].some(role =>
    ["psychologist", "psikolog"].includes(String(role || "").trim().toLowerCase()),
  );
  if (!label || /^psk\./i.test(label) || !isPsychologist) return label;
  if (hasAnonymousIdentity({ name: label }, participant, metadata, roomUser, roomUser?.user, roomOwner)) return label;
  return `Psk. ${label}`;
}

export function getRoomParticipantProfile(participant) {
  const user = participant?.roomUser || {};
  const metadata = participantMetadata(participant);
  if (isAnonymousRoomParticipant(participant, user)) return null;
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
