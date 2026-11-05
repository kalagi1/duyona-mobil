import AsyncStorage from "@react-native-async-storage/async-storage";
import { DeviceEventEmitter } from "react-native";

export const PINS_CHANGED = "dm:conversation-pins-changed";
const PINNED_KEY = "dm_pinned_conversations";
const ARCHIVED_KEY = "dm_archived_conversations";
const parseIds = raw => {
  const value = raw ? JSON.parse(raw) : [];
  return Array.isArray(value) ? [...new Set(value.map(String))] : [];
};
let pending = Promise.resolve();
export const togglePinnedConversation = id => {
  const run = async () => {
    const key = String(id);
    const current = parseIds(await AsyncStorage.getItem(PINNED_KEY));
    const pinned = !current.includes(key);
    const ids = pinned ? [key, ...current] : current.filter(value => value !== key);
    if (pinned) {
      const archived = parseIds(await AsyncStorage.getItem(ARCHIVED_KEY));
      await AsyncStorage.setItem(ARCHIVED_KEY, JSON.stringify(archived.filter(value => value !== key)));
    }
    await AsyncStorage.setItem(PINNED_KEY, JSON.stringify(ids));
    DeviceEventEmitter.emit(PINS_CHANGED, ids);
    return ids;
  };
  const result = pending.then(run);
  pending = result.catch(() => {});
  return result;
};

export const getPinnedConversations = (conversations, ids) => {
  const byId = new Map(conversations.map(item => [String(item.id), item]));
  return ids.map(id => byId.get(String(id))).filter(Boolean);
};
