const searchKey = value => String(value || '').toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

export function filterDiscoveryRooms(rooms, query) {
  const words = searchKey(query).split(/\s+/).filter(Boolean);
  return rooms.filter(room => {
    const text = searchKey([room.room_title, room.creator_name, room.categoryTitle, ...(room.tags || [])].join(' '));
    return words.every(word => text.includes(word));
  });
}

// Future sessions first; waiting/undated sessions remain available afterwards.
export function sortUpcomingRooms(rooms, now = Date.now()) {
  const rank = room => {
    const time = room.scheduled_at ? new Date(room.scheduled_at).getTime() : NaN;
    return Number.isFinite(time) && time > now ? time : Infinity;
  };
  return [...rooms].sort((a, b) => {
    const left = rank(a), right = rank(b);
    return left === right ? 0 : left < right ? -1 : 1;
  });
}

export function isOpenDemoRoom(room, now = Date.now()) {
  return room?.is_demo === true && ![true, 1, '1'].includes(room?.is_ended)
    && Number.isFinite(Date.parse(room.demo_expires_at))
    && Date.parse(room.demo_expires_at) > now;
}

export const pickFirstNumber = (...values) => {
  for (const value of values) {
    const num = Number(value);
    if (Number.isFinite(num) && num >= 0) return num;
  }
  return null;
};

export const pickArrayLength = (...arrays) => {
  for (const arr of arrays) {
    if (Array.isArray(arr)) return arr.length;
  }
  return null;
};

export const pickRoomId = (room) =>
  room?.room_id ||
  room?.id ||
  room?.roomId ||
  room?.room?.room_id ||
  room?.room?.id ||
  null;

export const getRoomOwnerName = (room) =>
  room?.creator_name ||
  room?.user?.full_name ||
  room?.user?.name ||
  room?.user?.username ||
  room?.owner?.full_name ||
  room?.owner?.name ||
  room?.owner?.username ||
  room?.moderator_name ||
  room?.host_name ||
  "Uzman";

export const getRoomOwnerId = (room) =>
  String(room?.user_id || room?.user?.id || room?.owner_id || room?.owner?.id || room?.host_id || "");

export const getRoomOwnerAvatar = (room) =>
  room?.user?.profile_image ||
  room?.user?.avatar_url ||
  room?.user?.avatar ||
  room?.user?.profileImage ||
  room?.user?.profilePhoto ||
  room?.owner?.profile_image ||
  room?.owner?.avatar_url ||
  room?.owner?.avatar ||
  room?.owner?.profileImage ||
  room?.owner?.profilePhoto ||
  room?.creator_avatar_url ||
  room?.profile_image ||
  room?.avatar_url ||
  null;

const hasRoomOwner = (room) =>
  Boolean(
    room?.user_id ||
      room?.owner_id ||
      room?.host_id ||
      room?.moderator_id ||
      room?.user?.id ||
      room?.user?.name ||
      room?.creator_name ||
      room?.moderator_name ||
      room?.host_name
  );

const extractListPayload = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.rooms)) return payload.rooms;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
};

export const isRoomEnded = (room) =>
  room?.is_ended === true ||
  room?.is_ended === 1 ||
  room?.is_ended === "1" ||
  room?.ended === true ||
  room?.status === "ended";

const getRoomParticipantCount = (room) =>
  pickFirstNumber(
    room?.participant_count,
    room?.participants_count,
    room?.listener_count,
    room?.listeners_count,
    room?.current_participants
  ) ?? pickArrayLength(room?.participants, room?.room_users, room?.users);

export function classifyDiscoveryRooms(livePayload, allPayload, now = Date.now()) {
  const liveList = extractListPayload(livePayload).filter(
    (room) => hasRoomOwner(room) || pickRoomId(room)
  );

  const allList = extractListPayload(allPayload).filter(
    (room) => hasRoomOwner(room) || pickRoomId(room)
  );
  const hasParticipants = (room) => {
    if (isRoomEnded(room)) return false;
    const count = getRoomParticipantCount(room);
    return Number(count) > 0;
  };
  const shouldShowLiveRoom = (room) => {
    if (isRoomEnded(room)) return false;
    return hasParticipants(room) || isOpenDemoRoom(room, now);
  };

  const duePlannedRooms = allList.filter((room) => {
    const mode = String(room?.room_mode || room?.status || "").toLowerCase();
    const hasSchedule = Boolean(mode === "planned" || room?.scheduled_at);
    if (!hasSchedule || !room?.scheduled_at) return false;
    const scheduledAt = new Date(room.scheduled_at);
    if (Number.isNaN(scheduledAt.getTime())) return false;
    return scheduledAt.getTime() <= now && shouldShowLiveRoom(room);
  });

  const mergedLiveMap = new Map();
  [...liveList, ...duePlannedRooms].forEach((room) => {
    const roomId = String(pickRoomId(room) || "");
    if (!roomId) return;
    if (!mergedLiveMap.has(roomId)) {
      mergedLiveMap.set(roomId, room);
    }
  });

  let filteredLiveList = Array.from(mergedLiveMap.values()).filter((room) => {
    if (isRoomEnded(room)) return false;
    if (!shouldShowLiveRoom(room)) return false;
    const mode = String(room?.room_mode || "").toLowerCase();
    if (mode !== "planned" && !room?.scheduled_at) return true;
    const scheduledAt = room?.scheduled_at ? new Date(room.scheduled_at) : null;
    if (!scheduledAt || Number.isNaN(scheduledAt.getTime())) return mode !== "planned";
    return scheduledAt.getTime() <= now;
  });

  if (!filteredLiveList.length) {
    filteredLiveList = allList
      .filter((room) => {
        if (isRoomEnded(room)) return false;
        if (!shouldShowLiveRoom(room)) return false;
        const mode = String(room?.room_mode || room?.status || "").toLowerCase();
        return mode !== "planned" && !(new Date(room.scheduled_at).getTime() > now);
      })
      .slice(0, 8);
  }

  filteredLiveList = filteredLiveList.filter((room) => Number(getRoomParticipantCount(room)) > 0 || isOpenDemoRoom(room, now));

  const scheduledRooms = allList.filter((room) => {
    if (isRoomEnded(room)) return false;
    const mode = String(room?.room_mode || "").toLowerCase();
    if (mode !== "planned" && !room?.scheduled_at) return false;
    const scheduledAt = room.scheduled_at ? new Date(room.scheduled_at).getTime() : NaN;
    if (Number.isNaN(scheduledAt)) return mode === "planned";
    // Planlı oda, sahibi başlatana veya iptal edene kadar listede kalır.
    if (mode === "planned") return !hasParticipants(room);
    return scheduledAt > now;
  });
  return { liveRooms: filteredLiveList, scheduledRooms, allList };
}
