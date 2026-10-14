import Constants from "expo-constants";
import { io } from "socket.io-client";

const normalizeOrigin = (value) => String(value || "").trim().replace(/\/+$/, "");

const configuredOrigin = normalizeOrigin(
  process.env.EXPO_PUBLIC_SOCKET_ORIGIN ||
    Constants.expoConfig?.extra?.socketOrigin ||
    Constants.expoConfig?.extra?.apiOrigin ||
    "https://test.gumrukapp.com.tr/duyona/public"
);

const socketBaseUrl = configuredOrigin.replace(/\/duyona\/public$/i, "");
const socketPath = "/public/socket.io";

const socket = io(socketBaseUrl, {
  path: socketPath,
  transports: ["websocket", "polling"],
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  timeout: 20000,
});

export default socket;
