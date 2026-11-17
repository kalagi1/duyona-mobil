export function isAnonymousRoomJoinNotification(data) {
  return data?.type === "room_join_request" &&
    [data.is_anonymous, data.isAnonim, data.is_anonim].some(flag => [true, 1, "1"].includes(flag));
}

export function getRoomJoinApprovalRoute(data) {
  const type = String(data?.type || data?.notification_type || "").trim().toLowerCase();
  if (type !== "room_join_request_approved") return null;

  const roomId = String(data.room_id || data.roomId || data.target_room_id || "").trim();
  if (!roomId) return null;
  const requestId = String(data.request_id || "").trim();

  return {
    pathname: `/rooms/${encodeURIComponent(roomId)}`,
    params: {
      id: roomId,
      ...(/^[1-9]\d*$/.test(requestId) ? { approvalRequestId: requestId } : {}),
    },
  };
}
