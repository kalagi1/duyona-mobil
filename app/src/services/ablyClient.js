import Constants from "expo-constants";
import apiClient from "../lib/apiClient";

let client = null;
let connectionHandlersBound = false;

const noopPromise = Promise.resolve();

const createNoopChannel = () => ({
  publish: () => noopPromise,
  subscribe: () => noopPromise,
  unsubscribe: () => {},
  attach: () => noopPromise,
  detach: () => noopPromise,
  presence: {
    enter: () => noopPromise,
    leave: () => noopPromise,
    subscribe: () => noopPromise,
    unsubscribe: () => {},
  },
});

const createNoopClient = () => ({
  close: () => {},
  channels: {
    get: () => createNoopChannel(),
  },
  connection: {
    state: "disabled",
    on: () => {},
    off: () => {},
  },
});

const getConfiguredAblyKey = () =>
  String(
    process.env.EXPO_PUBLIC_ABLY_API_KEY ||
      Constants.expoConfig?.extra?.ablyApiKey ||
      ""
  ).trim();

const isAblyEnabled = () => Constants.expoConfig?.extra?.enableAblyRealtime === true;

export const getAblyClient = () => {
  if (!isAblyEnabled()) {
    client = createNoopClient();
    connectionHandlersBound = false;
    return client;
  }

  const currentState = String(client?.connection?.state || "").toLowerCase();
  if (
    client &&
    currentState !== "failed" &&
    currentState !== "suspended" &&
    currentState !== "closed"
  ) {
    return client;
  }

  if (client && currentState) {
    try {
      client.close?.();
    } catch {}
    client = null;
    connectionHandlersBound = false;
  }

  const ablyKey = getConfiguredAblyKey();

  try {
    const Ably = require("ably");

    client = new Ably.Realtime({
      autoConnect: true,
      useBinaryProtocol: false,
      ...(ablyKey
        ? {
            key: ablyKey,
          }
        : {
            authCallback: async (_params, callback) => {
              try {
                const { data } = await apiClient.get("/ably/token");
                callback(null, data);
              } catch (error) {
                callback(error, null);
              }
            },
          }),
    });

    if (!connectionHandlersBound && client?.connection?.on) {
      client.connection.on("failed", () => {
        try {
          client?.close?.();
        } catch {}
        client = null;
        connectionHandlersBound = false;
      });

      client.connection.on("closed", () => {
        client = null;
        connectionHandlersBound = false;
      });

      client.connection.on("suspended", () => {
        client = null;
        connectionHandlersBound = false;
      });

      connectionHandlersBound = true;
    }
  } catch {
    client = createNoopClient();
    connectionHandlersBound = false;
  }

  return client;
};

export const closeAblyClient = () => {
  if (client) {
    try {
      client.close?.();
    } catch {}
    client = null;
  }
  connectionHandlersBound = false;
};
