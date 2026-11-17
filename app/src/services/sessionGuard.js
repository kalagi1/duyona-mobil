import AsyncStorage from "@react-native-async-storage/async-storage";
import { clearActiveAccount, getAccountRevision } from "./accountSessions";
import { queryClient } from "../lib/queryClient";

export const FORCED_LOGOUT_NOTICE_KEY = "@duyona_forced_logout_notice_v1";

let isForcingLogout = false;
const listeners = new Set();
const teardownHandlers = new Set();

export const subscribeForcedLogout = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const registerForcedLogoutTeardown = (handler) => {
  teardownHandlers.add(handler);
  return () => teardownHandlers.delete(handler);
};

const emitForcedLogout = (payload) => {
  listeners.forEach((listener) => {
    try {
      listener(payload);
    } catch {
      // ignore listener errors
    }
  });
};

export const consumeForcedLogoutNotice = async () => {
  try {
    const raw = await AsyncStorage.getItem(FORCED_LOGOUT_NOTICE_KEY);
    if (!raw) return null;
    await AsyncStorage.removeItem(FORCED_LOGOUT_NOTICE_KEY);
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export function resetSessionData(profile = null) {
  teardownHandlers.forEach(handler => {
    try {
      handler();
    } catch {
      // Teardown of one service must not prevent other services from resetting.
    }
  });
  queryClient.clear();
  if (profile) queryClient.setQueryData(["profile"], profile);
}

export const forceLogout = async (notice = null, revision = getAccountRevision()) => {
  if (isForcingLogout) return;
  isForcingLogout = true;

  try {
    if (!await clearActiveAccount(revision, resetSessionData)) return;
    if (notice) {
      await AsyncStorage.setItem(FORCED_LOGOUT_NOTICE_KEY, JSON.stringify(notice));
    } else {
      await AsyncStorage.removeItem(FORCED_LOGOUT_NOTICE_KEY);
    }
    if (getAccountRevision() === revision + 1) emitForcedLogout(notice);
  } finally {
    isForcingLogout = false;
  }
};
