import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { Platform } from "react-native";
import { API_CONFIG } from "../config/api";
import { getAccountRevision, isCurrentAccountRevision, refreshCurrentAccount } from "../services/accountSessions";
import { forceLogout } from "../services/sessionGuard";

const apiClient = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  timeout: API_CONFIG.TIMEOUT,
  headers: {},
});

const refreshes = new Map();

const PUBLIC_ENDPOINT_PATTERNS = [
  "/login",
  "/login/google",
  "/register",
  "/send-sms",
  "/check-code",
  "/check-username",
  "/check-register",
  "/agreements/psychologist/preview",
  "/verify-sms-code",
  "/forgot-password/request",
  "/forgot-password/verify",
  "/forgot-password/reset",
  "/refresh-token",
];

function accountChanged() {
  return Object.assign(new Error("Aktif hesap değişti"), { code: "ACCOUNT_CHANGED" });
}

async function refreshActiveSession(revision, failedAuthorization) {
  const updated = await refreshCurrentAccount(revision, async current => {
    if (current && failedAuthorization !== `Bearer ${current.accessToken}`) return null;
    if (!current?.refreshToken) throw Object.assign(new Error("Oturum sona erdi"), { code: "SESSION_EXPIRED" });
    const refreshClient = axios.create({ baseURL: API_CONFIG.BASE_URL, timeout: API_CONFIG.TIMEOUT });
    const { data } = await refreshClient.post("/refresh-token", { refresh_token: current.refreshToken }, {
      headers: { Authorization: `Bearer ${current.accessToken}` },
    });
    const accessToken = data?.access_token || data?.token;
    if (!accessToken || (data?.user && String(data.user.id) !== String(current.user.id))) {
      throw new Error("Token yenileme başarısız");
    }
    return { accessToken, refreshToken: data?.refresh_token || current.refreshToken };
  });
  if (!updated) throw accountChanged();
}

function refreshOnce(revision, failedAuthorization) {
  if (refreshes.has(revision)) return refreshes.get(revision);
  const promise = refreshActiveSession(revision, failedAuthorization).catch(async error => {
    const status = error?.response?.status;
    const data = error?.response?.data;
    const invalidRefresh = status === 401 && (
      ["REFRESH_TOKEN_INVALID", "REFRESH_TOKEN_EXPIRED"].includes(data?.code)
      || ["Refresh token geçersiz.", "Refresh token süresi dolmuş."].includes(data?.message)
    );
    const accountRestricted = status === 403 && ["banned", "suspended"].includes(data?.status);
    if (error?.code === "SESSION_EXPIRED" || invalidRefresh || accountRestricted) {
      await forceLogout(accountRestricted ? { title: "Oturum kapatıldı", message: data.message } : null, revision);
    }
    throw error;
  }).finally(() => refreshes.delete(revision));
  refreshes.set(revision, promise);
  return promise;
}

const shouldSkipAuth = (config) => {
  const url = String(config?.url || "");
  return config?.skipAuth === true || url.includes("/refresh-token");
};

const isPublicEndpoint = (url) =>
  PUBLIC_ENDPOINT_PATTERNS.some((pattern) => url === pattern || url.startsWith(`${pattern}?`));

apiClient.interceptors.request.use(async (config) => {
  config.headers = config.headers || {};
  config.headers["X-Platform"] = Platform.OS;
  config.headers["X-App-Env"] = API_CONFIG.IS_PRODUCTION_LIKE ? "production" : "development";

  if (API_CONFIG.IS_MISCONFIGURED) {
    const configError = new Error(
      "API yapılandırması eksik. Release için EXPO_PUBLIC_API_ORIGIN https tabanlı olarak tanımlanmalı."
    );
    configError.code = "API_CONFIG_ERROR";
    configError.config = config;
    throw configError;
  }

  if (shouldSkipAuth(config)) return config;

  const url = String(config?.url || "");
  if (isPublicEndpoint(url)) return config;

  const revision = config._accountRevision ?? getAccountRevision();
  config._accountRevision = revision;
  if (!isCurrentAccountRevision(revision)) throw accountChanged();

  const token =
    (await AsyncStorage.getItem("access_token")) ||
    (await AsyncStorage.getItem("token"));

  if (!isCurrentAccountRevision(revision)) throw accountChanged();

  if (!token) {
    const authError = new Error("Authentication required");
    authError.code = "AUTH_REQUIRED";
    authError.config = config;
    throw authError;
  }

  config.headers = config.headers || {};
  config.headers.Authorization = `Bearer ${token}`;

  return config;
});

apiClient.interceptors.response.use(
  response => {
    const revision = response.config._accountRevision;
    if (revision !== undefined && !isCurrentAccountRevision(revision)) throw accountChanged();
    return response;
  },
  async error => {
    const request = error?.config;
    const revision = request?._accountRevision;
    if (revision === undefined || !isCurrentAccountRevision(revision) || error?.response?.status !== 401 || request._retry) {
      throw error;
    }

    request._retry = true;
    await refreshOnce(revision, request.headers.Authorization);
    return apiClient(request);
  }
);

export default apiClient;
