export function mentionResults(data) {
  const list = Array.isArray(data) ? data : data?.items || data?.data || [];
  return (Array.isArray(list) ? list : []).filter(user => user?.id && typeof user.username === 'string' && user.username.trim()).map(user => ({ id: user.id, name: user.name || user.username, username: user.username, avatarUri: user.profile_image || user.avatar_url || null }));
}
export function locationResults(data) {
  return (Array.isArray(data?.features) ? data.features : []).flatMap(feature => {
    const p = feature.properties || {}, coordinates = feature.geometry?.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length < 2) return [];
    const [longitude, latitude] = coordinates, label = p.name || p.city || p.street;
    if (!label || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return [];
    return [{ id: `${p.osm_type || 'place'}-${p.osm_id || `${latitude}:${longitude}`}`, label, subtitle: [...new Set([p.city, p.state, p.country].filter(value => value && value !== label))].join(', '), latitude, longitude, provider: 'photon' }];
  });
}
export function createStickerSearch({ apiGet, fetchImpl, endpoint = 'https://photon.komoot.io/api/' }) {
  const places = new Map();
  return {
    async mentions(query, signal) {
      const q = String(query || '').trim().replace(/^@+/, '').slice(0, 80);
      if (q.length < 2) return [];
      const response = await apiGet('/users/search', { params: { q }, signal });
      return mentionResults(response.data);
    },
    async locations(query, signal) {
      const q = String(query || '').trim().slice(0, 120);
      if (q.length < 2) return [];
      const cached = places.get(q);
      if (cached && Date.now() - cached.at < 300000) return cached.items;
      // Only the typed search term leaves the device; never add GPS coordinates.
      const response = await fetchImpl(`${endpoint}?q=${encodeURIComponent(q)}&limit=12`, { signal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(response.status === 429 ? 'Konum araması yoğun. Biraz sonra tekrar dene.' : 'Konumlar yüklenemedi. Tekrar dene.');
      const items = locationResults(await response.json());
      if (places.size >= 40) places.delete(places.keys().next().value);
      places.set(q, { at: Date.now(), items });
      return items;
    },
  };
}
