import apiClient from "../lib/apiClient";

export function roomDonationId(entry) {
  for (const value of [entry?.donation_id, entry?.id, entry?.payment_id]) {
    const id = String(value ?? "").trim();
    if (/^\d+$/.test(id)) return `store-${id}`;
    if (/^(store|paytr)-\d+$/.test(id)) return id;
  }
  return "";
}

export function isAnonymousRoomDonation(entry) {
  const donorName = String(entry?.donorName || entry?.donor_name || "").trim().toLocaleLowerCase("tr-TR");
  return [true, 1, "1"].includes(entry?.is_anonymous) ||
    donorName === "rumuz" || donorName === "rumuz bağışçı";
}

export function mergeRoomDonationEntries(serverEntries, liveEntries) {
  const byId = new Map();
  for (const entry of [...liveEntries, ...serverEntries]) {
    const id = roomDonationId(entry);
    if (!id) continue;
    const previous = byId.get(id);
    const anonymous = isAnonymousRoomDonation(entry) || isAnonymousRoomDonation(previous);
    byId.set(id, {
      ...previous,
      ...entry,
      id,
      is_anonymous: anonymous,
      donorName: anonymous ? "Rumuz" : entry.donorName || previous?.donorName || "Bağışçı",
      donorAvatar: anonymous ? "" : entry.donorAvatar || previous?.donorAvatar || "",
    });
  }
  return [...byId.values()].sort((a, b) => (Date.parse(b.dateRaw) || 0) - (Date.parse(a.dateRaw) || 0));
}

export async function fetchRoomDonationHistory(roomId, signal) {
  const { data } = await apiClient.get("/earnings/room-donations", {
    params: roomId ? { room_id: roomId } : undefined,
    signal,
  });
  return Array.isArray(data?.donations) ? data.donations : [];
}
