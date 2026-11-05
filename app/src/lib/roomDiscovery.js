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
