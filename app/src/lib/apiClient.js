import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { Platform } from "react-native";
import { API_CONFIG } from "../config/api";
import { forceLogout } from "../services/sessionGuard";

const apiClient = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  timeout: API_CONFIG.TIMEOUT,
  headers: {},
});

let isRefreshing = false;
let refreshQueue = [];

const PUBLIC_ENDPOINT_PATTERNS = [
  "/login",
  "/login/google",
  "/logout",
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

const resolveRefreshQueue = (error, token = null) => {
  refreshQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  refreshQueue = [];
};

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

  const token =
    (await AsyncStorage.getItem("access_token")) ||
    (await AsyncStorage.getItem("token"));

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
  (response) => response,
  async (error) => {
    const originalRequest = error?.config || {};
    const status = error?.response?.status;
    const reqUrl = String(originalRequest?.url || "");

    if (error?.code === "AUTH_REQUIRED") {
      return Promise.reject(error);
    }

    if (__DEV__) {
      console.log("AXIOS ERROR FULL:", {
        message: error?.message,
        code: error?.code,
        status,
        data: error?.response?.data,
        headers: error?.response?.headers,
        url: reqUrl,
      });
    }

    const isAuthEndpoint = reqUrl.includes("/login") || reqUrl.includes("/refresh-token");

    if (status !== 401 || originalRequest._retry || isAuthEndpoint) {
      return Promise.reject(error);
    }

    const refreshToken = await AsyncStorage.getItem("refresh_token");
    if (!refreshToken) {
      await forceLogout();
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        refreshQueue.push({
          resolve: (newToken) => {
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            resolve(apiClient(originalRequest));
          },
          reject,
        });
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const currentAccessToken =
        (await AsyncStorage.getItem("access_token")) ||
        (await AsyncStorage.getItem("token"));

      const refreshClient = axios.create({
        baseURL: API_CONFIG.BASE_URL,
        timeout: API_CONFIG.TIMEOUT,
      });

      const refreshRes = await refreshClient.post(
        "/refresh-token",
        { refresh_token: refreshToken },
        {
          headers: currentAccessToken
            ? { Authorization: `Bearer ${currentAccessToken}` }
            : undefined,
        }
      );

      const newAccessToken = refreshRes?.data?.access_token || refreshRes?.data?.token;
      const newRefreshToken = refreshRes?.data?.refresh_token || refreshToken;

      if (!newAccessToken) {
        throw new Error("Token yenileme başarısız");
      }

      const toSave = [
        ["token", newAccessToken],
        ["access_token", newAccessToken],
        ["refresh_token", newRefreshToken],
      ];

      if (refreshRes?.data?.user) {
        toSave.push(["user", JSON.stringify(refreshRes.data.user)]);
      }

      await AsyncStorage.multiSet(toSave);

      resolveRefreshQueue(null, newAccessToken);

      originalRequest.headers = originalRequest.headers || {};
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

      return apiClient(originalRequest);
    } catch (refreshError) {
      await forceLogout();
      resolveRefreshQueue(refreshError, null);
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

export default apiClient;
