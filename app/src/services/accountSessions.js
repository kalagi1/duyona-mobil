import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo";

const ACTIVE_KEYS = ["token", "access_token", "refresh_token", "user"];
const ACCOUNTS_KEY = "@duyona_saved_accounts";
const credentialKey = id => `duyona.account.${id}`;
const listeners = new Set();
let revision = 0;
let changing = false;
let writes = Promise.resolve();

function serialize(write) {
  const next = writes.then(write);
  writes = next.catch(() => {});
  return next;
}

export const getAccountRevision = () => revision;
export const isCurrentAccountRevision = value => value === revision && !changing;

export function subscribeActiveAccount(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(user) {
  for (const listener of listeners) {
    try { listener(user); } catch { /* Other listeners should still update. */ }
  }
}

export function parseAccountSession(payload) {
  const user = payload?.user;
  const accessToken = payload?.access_token || payload?.token;
  if (!/^\d+$/.test(String(user?.id || "")) || !accessToken) {
    throw new Error("Geçersiz oturum verisi");
  }
  return { user, accessToken, refreshToken: payload.refresh_token || "" };
}

export async function readActiveAccount() {
  const stored = Object.fromEntries(await AsyncStorage.multiGet(ACTIVE_KEYS));
  const accessToken = stored.access_token || stored.token;
  if (!accessToken || !stored.user) return null;
  try {
    return parseAccountSession({ access_token: accessToken, refresh_token: stored.refresh_token, user: JSON.parse(stored.user) });
  } catch {
    return null;
  }
}

function accountPreview(user) {
  return {
    id: String(user.id),
    name: user.full_name || user.name || user.username || "Kullanıcı",
    username: user.username || "",
    avatar_url: user.profile_image || user.avatar_url || "",
  };
}

async function readSavedAccounts() {
  const raw = await AsyncStorage.getItem(ACCOUNTS_KEY);
  try {
    const accounts = JSON.parse(raw || "[]");
    return Array.isArray(accounts) ? accounts.filter(account => /^\d+$/.test(account?.id)) : [];
  } catch {
    return [];
  }
}

export async function listAccounts() {
  const [active, saved] = await Promise.all([readActiveAccount(), readSavedAccounts()]);
  if (!active) return saved;
  const current = accountPreview(active.user);
  return [{ ...current, active: true }, ...saved.filter(account => account.id !== current.id)];
}

export function ensureAccountStorageAvailable() {
  if (!requireOptionalNativeModule("ExpoSecureStore")) {
    throw Object.assign(new Error("Hesap değiştirmek için uygulamanı güncelle."), { code: "ACCOUNT_STORAGE_UNAVAILABLE" });
  }
}

function secureStorage() {
  ensureAccountStorageAvailable();
  const store = require("expo-secure-store");
  return { store, options: { keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY } };
}

export async function readSavedCredentials(id) {
  if (!/^\d+$/.test(String(id))) return null;
  const { store, options } = secureStorage();
  const raw = await store.getItemAsync(credentialKey(id), options);
  return raw ? JSON.parse(raw) : null;
}

export async function storeSavedCredentials(id, { accessToken, refreshToken }) {
  const { store, options } = secureStorage();
  await store.setItemAsync(credentialKey(id), JSON.stringify({ accessToken, refreshToken }), options);
}

function activeEntries({ user, accessToken, refreshToken }) {
  return [["token", accessToken], ["access_token", accessToken], ["refresh_token", refreshToken], ["user", JSON.stringify(user)]];
}

async function removeSavedCredentials(id) {
  try {
    const { store, options } = secureStorage();
    await store.deleteItemAsync(credentialKey(id), options);
  } catch {
    // The credential is no longer listed even if the storage cannot be reached.
  }
}

export function activateAccount(session, reset, expectedRevision, { signal, rememberCurrent = true } = {}) {
  return serialize(async () => {
    if (signal?.aborted || !isCurrentAccountRevision(expectedRevision)) throw new Error("Hesap değişikliği iptal edildi.");
    const [current, saved] = await Promise.all([readActiveAccount(), readSavedAccounts()]);
    const userId = String(session.user.id);
    const outgoing = current && String(current.user.id) !== userId ? current : null;
    const outgoingId = outgoing && String(outgoing.user.id);
    const nextAccounts = saved.filter(account => account.id !== userId && account.id !== outgoingId);
    if (outgoing && rememberCurrent) {
      const preview = accountPreview(outgoing.user);
      await storeSavedCredentials(preview.id, outgoing);
      nextAccounts.unshift(preview);
    }

    if (signal?.aborted) throw new Error("Hesap değişikliği iptal edildi.");
    changing = true;
    try {
      await AsyncStorage.multiSet([...activeEntries(session), [ACCOUNTS_KEY, JSON.stringify(nextAccounts)]]);
      revision++;
      reset();
    } finally {
      changing = false;
    }
    notify(session.user);
    if (saved.some(account => account.id === userId)) await removeSavedCredentials(userId);
    if (outgoingId && !rememberCurrent) await removeSavedCredentials(outgoingId);
  });
}

export function clearActiveAccount(expectedRevision, reset) {
  return serialize(async () => {
    if (!isCurrentAccountRevision(expectedRevision)) return false;
    const current = await readActiveAccount();
    changing = true;
    try {
      await AsyncStorage.multiRemove(ACTIVE_KEYS);
      if (current) await removeSavedCredentials(String(current.user.id));
      revision++;
      reset();
    } finally {
      changing = false;
    }
    notify(null);
    return true;
  });
}

export function refreshCurrentAccount(expectedRevision, refresh) {
  return serialize(async () => {
    if (!isCurrentAccountRevision(expectedRevision)) return false;
    const current = await readActiveAccount();
    const renewed = await refresh(current);
    if (renewed) {
      const { accessToken, refreshToken } = renewed;
      await AsyncStorage.multiSet([["token", accessToken], ["access_token", accessToken], ["refresh_token", refreshToken]]);
    }
    return true;
  });
}

export function saveActiveProfile(user, expectedRevision) {
  return serialize(async () => {
    if (!isCurrentAccountRevision(expectedRevision)) return false;
    const current = await readActiveAccount();
    if (!current || String(current.user.id) !== String(user?.id)) return false;
    await AsyncStorage.setItem("user", JSON.stringify({ ...current.user, ...user }));
    return true;
  });
}
