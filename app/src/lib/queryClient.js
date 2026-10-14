import { QueryClient } from "@tanstack/react-query";

const MINUTE = 60 * 1000;

export const QUERY_TTL = {
  CRITICAL: 1 * MINUTE,
  SHORT: 2 * MINUTE,
  PROFILE: 10 * MINUTE,
  APPOINTMENTS: 5 * MINUTE,
  THERAPY_CENTERS: 20 * MINUTE,
  STATIC: 30 * MINUTE,
  STORIES: 2 * MINUTE,
  NOTIFICATIONS: 1 * MINUTE,
  LONG_LIVED: 60 * MINUTE,
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: QUERY_TTL.SHORT,
      gcTime: QUERY_TTL.LONG_LIVED,
      retry: 1,
      refetchOnMount: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      networkMode: "online",
    },
    mutations: {
      retry: 1,
      networkMode: "online",
    },
  },
});

export const clearAppQueryCache = () => {
  queryClient.clear();
};
