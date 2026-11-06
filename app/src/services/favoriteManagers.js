import { DeviceEventEmitter } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import apiClient from "../lib/apiClient";
const EVENT = "duyona:favorite-managers-changed";

export async function fetchRoomManagers({ favoritesOnly = false } = {}) {
  const items = new Map();
  let accountId;
  let page = 1;
  while (true) {
    const { data } = await apiClient.get("/room-managers", { params: { page, favorites_only: favoritesOnly ? 1 : 0 } });
    if (!Array.isArray(data?.items) || !data?.meta?.account_id) throw new Error("Yönetici listesi alınamadı.");
    const owner = String(data.meta.account_id);
    if (accountId && owner !== accountId) throw new Error("Hesap değişti. Listeyi yeniden yükle.");
    accountId = owner;
    for (const user of data.items) items.set(String(user.id), { ...user, is_favorite: user.is_favorite === true || user.is_favorite === 1 });
    const lastPage = Number(data.meta.last_page);
    if (!Number.isInteger(lastPage) || lastPage < page || Number(data.meta.current_page) !== page) throw new Error("Yönetici listesi tamamlanamadı.");
    if (page === lastPage) break;
    page++;
  }
  return [...items.values()];
}
export async function fetchFavoriteManagerIds() {
  return (await fetchRoomManagers({ favoritesOnly: true })).filter(user => user.is_favorite).map(user => String(user.id));
}
export async function setManagerFavorite(id, favorite) {
  if (!/^\d+$/.test(String(id))) throw new Error("Yönetici bilgisi bulunamadı.");
  const { data } = await apiClient[favorite ? "put" : "delete"](`/room-managers/${id}/favorite`);
  if (String(data?.manager_id) !== String(id) || data?.is_favorite !== favorite || !data?.account_id) throw new Error("Favori tercihin kaydedilemedi.");
  DeviceEventEmitter.emit(EVENT, data);
  return data;
}
export function subscribeFavoriteManagers(listener) {
  let active = true;
  const subscription = DeviceEventEmitter.addListener(EVENT, async event => {
    try {
      const me = JSON.parse(await AsyncStorage.getItem("user") || "null");
      if (active && String(me?.id || "") === String(event.account_id)) listener(event);
    } catch { /* A stale event must not cross accounts. */ }
  });
  return () => { active = false; subscription.remove(); };
}
export function managerIdentity(manager, room) {
  const id = manager?.roomUser?.id || manager?.roomUser?.user_id || room?.user?.id || manager?.identity || manager?.id;
  return /^\d+$/.test(String(id || "")) ? String(id) : "";
}
