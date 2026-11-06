import AsyncStorage from "@react-native-async-storage/async-storage";
import apiClient from "../lib/apiClient";
import { queryClient } from "../lib/queryClient";
import { registerForPushNotifications, sendPushTokenToBackend } from "./pushNotifications";
import { queryKeys } from "./queryOptions";

export const persistAuthSession = async (payload) => {
  const { token, access_token, refresh_token, user } = payload || {};
  const accessToken = access_token || token;

  if (!accessToken || !user) {
    throw new Error("Geçersiz oturum verisi");
  }

  await AsyncStorage.multiSet([
    ["token", accessToken],
    ["access_token", accessToken],
    ["refresh_token", refresh_token || ""],
    ["user", JSON.stringify(user)],
  ]);

  try {
    queryClient.setQueryData(queryKeys.profile(), user);
    const pushToken = await registerForPushNotifications();
    if (pushToken) {
      await sendPushTokenToBackend(pushToken);
    }
  } catch (err) {
    console.log("Push kayıt hatası:", err?.message || err);
  }

  return user;
};

export const login = async (identifier, password) => {
  const value = String(identifier || "").trim();
  const response = await apiClient.post("/login", {
    identifier: value.includes("@") ? value.toLowerCase() : value,
    password,
  });
  return persistAuthSession(response.data);
};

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
