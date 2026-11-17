import apiClient from "../lib/apiClient";
import {
  activateAccount, ensureAccountStorageAvailable, getAccountRevision, isCurrentAccountRevision, parseAccountSession,
  listAccounts, readActiveAccount, readSavedCredentials, storeSavedCredentials,
} from "./accountSessions";
import { registerForPushNotifications, sendPushTokenToBackend, unregisterPushToken } from "./pushNotifications";
import { forceLogout, resetSessionData } from "./sessionGuard";

let pendingActivation = false;

async function activate(session, signal, revision = getAccountRevision()) {
  if (pendingActivation) throw new Error("Hesap değiştiriliyor. Biraz bekle.");
  if (signal?.aborted || !isCurrentAccountRevision(revision)) throw new Error("Hesap değişikliği iptal edildi.");
  pendingActivation = true;
  let detachedPush = false;
  try {
    const current = await readActiveAccount();
    if (current && String(current.user.id) !== String(session.user.id)) {
      ensureAccountStorageAvailable();
      await unregisterPushToken(current.accessToken);
      detachedPush = true;
    }
    if (signal?.aborted || !isCurrentAccountRevision(revision)) throw new Error("Hesap değişikliği iptal edildi.");
    await activateAccount(session, () => resetSessionData(session.user), revision, { signal });
    return session.user;
  } catch (error) {
    if (detachedPush && isCurrentAccountRevision(revision)) {
      void registerForPushNotifications()
        .then(token => token && sendPushTokenToBackend(token, revision))
        .catch(() => {});
    }
    throw error;
  } finally {
    pendingActivation = false;
  }
}

export const persistAuthSession = (payload, signal) => activate(parseAccountSession(payload), signal);

export const login = async (identifier, password, { signal, addingAccount = false } = {}) => {
  if (addingAccount) ensureAccountStorageAvailable();
  const value = String(identifier || "").trim();
  const credentials = { identifier: value.includes("@") ? value.toLowerCase() : value, password };
  const response = signal
    ? await apiClient.post("/login", credentials, { signal })
    : await apiClient.post("/login", credentials);
  return persistAuthSession(response.data, signal);
};

function reauthRequired() {
  return Object.assign(new Error("Bu hesap için yeniden giriş yap."), { code: "ACCOUNT_REAUTH_REQUIRED" });
}

async function loadSavedSession(accountId) {
  const saved = await readSavedCredentials(accountId);
  if (!saved?.accessToken) throw reauthRequired();
  const options = { skipAuth: true, headers: { Authorization: `Bearer ${saved.accessToken}` } };
  let session;
  try {
    const { data: user } = await apiClient.get("/profile", options);
    session = { ...saved, user };
  } catch (error) {
    if (error?.response?.status === 403) throw reauthRequired();
    if (error?.response?.status !== 401) throw error;
    if (!saved.refreshToken) throw reauthRequired();

    try {
      const { data } = await apiClient.post("/refresh-token", { refresh_token: saved.refreshToken }, options);
      session = parseAccountSession(data);
    } catch (refreshError) {
      if ([401, 403].includes(refreshError?.response?.status)) throw reauthRequired();
      throw refreshError;
    }
    if (String(session.user.id) !== String(accountId)) throw reauthRequired();
    await storeSavedCredentials(accountId, session);
  }

  if (String(session.user?.id) !== String(accountId)) throw reauthRequired();
  return session;
}

export async function switchAccount(accountId) {
  const revision = getAccountRevision();
  return activate(await loadSavedSession(accountId), undefined, revision);
}

export async function logout() {
  if (pendingActivation) return null;
  pendingActivation = true;
  const revision = getAccountRevision();
  try {
    const current = await readActiveAccount();
    let nextSession = null;
    if (current) {
      const accounts = await listAccounts();
      for (const account of accounts) {
        if (account.id === String(current.user.id)) continue;
        if (!isCurrentAccountRevision(revision)) return null;
        try {
          nextSession = await loadSavedSession(account.id);
          break;
        } catch {
          // Try the next saved account if this one cannot be restored.
        }
      }
    }

    if (!isCurrentAccountRevision(revision)) return null;
    if (current) {
      await unregisterPushToken(current.accessToken).catch(() => {});
    }
    if (!isCurrentAccountRevision(revision)) return null;

    if (nextSession) {
      await activateAccount(nextSession, () => resetSessionData(nextSession.user), revision, { rememberCurrent: false });
    } else {
      await forceLogout(null, revision);
    }

    if (current) {
      // Use the outgoing token explicitly. The active account may already have changed.
      await apiClient.post("/logout", null, {
        skipAuth: true,
        headers: { Authorization: `Bearer ${current.accessToken}` },
      }).catch(() => {});
    }
    return nextSession?.user ?? null;
  } finally {
    pendingActivation = false;
  }
}

export const requestForgotPasswordCode = async (email) => {
  const response = await apiClient.post("/forgot-password/request", {
    method: "email",
    email,
  });
  return response.data;
};

export const verifyForgotPasswordCode = async (email, code) => {
  const response = await apiClient.post("/forgot-password/verify", {
    method: "email",
    email,
    code,
  });
  return response.data;
};

export const resetForgotPassword = async (email, password, passwordConfirmation) => {
  const response = await apiClient.post("/forgot-password/reset", {
    method: "email",
    email,
    password,
    password_confirmation: passwordConfirmation,
  });
  return response.data;
};
