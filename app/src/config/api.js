import Constants from "expo-constants";
import { Platform } from "react-native";

const normalizeOrigin = (value) => String(value || "").trim().replace(/\/+$/, "");
const DEV_REMOTE_FALLBACK_ORIGIN = "https://test.gumrukapp.com.tr/duyona/public";
const isProductionLike = !__DEV__;

const getExpoHost = () => {
  const candidates = [
    Constants.expoConfig?.hostUri,
    Constants.manifest2?.extra?.expoClient?.hostUri,
    Constants.manifest?.debuggerHost,
  ];

  for (const candidate of candidates) {
    const raw = String(candidate || "").trim();
    if (!raw) continue;
    const host = raw.split(":")[0];
    if (host) return host;
  }

  return "";
};

const buildBaseOrigin = () => {

  const apiPort = String(process.env.EXPO_PUBLIC_API_PORT || "8000").trim();
  const expoHost = getExpoHost();


  if (Platform.OS === "android") {
    return "https://test.gumrukapp.com.tr/duyona/public";
  }

  if (Platform.OS === "ios") {
    return "https://test.gumrukapp.com.tr/duyona/public";
  }

  if (!isProductionLike && DEV_REMOTE_FALLBACK_ORIGIN) {
    return DEV_REMOTE_FALLBACK_ORIGIN;
  }

  return "https://test.gumrukapp.com.tr/duyona/public";
};

const RESOLVED_ENV_ORIGIN = normalizeOrigin(
  process.env.EXPO_PUBLIC_API_ORIGIN || Constants.expoConfig?.extra?.apiOrigin
);
const DEV_IOS_SIMULATOR_ORIGIN =
  __DEV__ && Platform.OS === "ios" ? "https://test.gumrukapp.com.tr/duyona/public" : "";
const BASE_ORIGIN =
  DEV_IOS_SIMULATOR_ORIGIN || RESOLVED_ENV_ORIGIN || buildBaseOrigin();
const API_CONFIG_SOURCE = DEV_IOS_SIMULATOR_ORIGIN
  ? "ios-simulator-fallback"
  : RESOLVED_ENV_ORIGIN
    ? "env"
  : BASE_ORIGIN === DEV_REMOTE_FALLBACK_ORIGIN
    ? "dev-remote-fallback"
    : "local-fallback";
const API_CONFIG_MISCONFIGURED =
  isProductionLike &&
  (!BASE_ORIGIN || API_CONFIG_SOURCE !== "env" || !/^https:\/\//i.test(BASE_ORIGIN));

export const API_CONFIG = {
  BASE_URL: `${BASE_ORIGIN}/api`,
  TIMEOUT: 20000,
  FRONT_URL: `${BASE_ORIGIN}/`,
  ORIGIN: BASE_ORIGIN,
  SOURCE: API_CONFIG_SOURCE,
  IS_PRODUCTION_LIKE: isProductionLike,
  IS_MISCONFIGURED: API_CONFIG_MISCONFIGURED,
};
