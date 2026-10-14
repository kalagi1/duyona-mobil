import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import apiClient from "../lib/apiClient";
import { getAblyClient } from "../services/ablyClient";

const PENDING_JOIN_KEY = "@duyona_room_pending_join_v1";
const ACTIVE_ROOM_KEY = "@duyona_active_room_session_v1";

type PendingJoinRequest = {
  requestId: string;
  roomId: string;
  roomTitle?: string;
  roomMode?: string;
  requestedAt: string;
  username?: string;
  profileImage?: string;
  isAnonim?: number;
  status: "pending" | "approved" | "rejected";
  joinParams?: any;
};

type ActiveRoomSession = {
  roomId: string;
  roomTitle?: string;
  params: any;
  minimized: boolean;
};

type RoomSessionContextValue = {
  hydrationDone: boolean;
  pendingJoinRequest: PendingJoinRequest | null;
  activeRoomSession: ActiveRoomSession | null;
  requestJoinForRoom: (request: PendingJoinRequest) => Promise<void>;
  cancelPendingJoinRequest: () => Promise<void>;
  clearPendingJoinRequest: () => Promise<void>;
  openActiveRoomSession: (session: ActiveRoomSession) => Promise<void>;
  minimizeRoomSession: () => void;
  expandRoomSession: () => void;
  closeRoomSession: () => Promise<void>;
};

const RoomSessionContext = createContext<RoomSessionContextValue | null>(null);

export function RoomSessionProvider({ children }: { children: React.ReactNode }) {
  const [hydrationDone, setHydrationDone] = useState(false);
  const [pendingJoinRequest, setPendingJoinRequest] = useState<PendingJoinRequest | null>(null);
  const [activeRoomSession, setActiveRoomSession] = useState<ActiveRoomSession | null>(null);

  useEffect(() => {
    let mounted = true;

    const hydrate = async () => {
      try {
        const [pendingRaw, activeRaw] = await Promise.all([
          AsyncStorage.getItem(PENDING_JOIN_KEY),
          AsyncStorage.getItem(ACTIVE_ROOM_KEY),
        ]);

        if (!mounted) return;
        if (pendingRaw) setPendingJoinRequest(JSON.parse(pendingRaw));
        if (activeRaw) setActiveRoomSession(JSON.parse(activeRaw));
      } catch {}
      if (mounted) setHydrationDone(true);
    };

    hydrate();
    return () => {
      mounted = false;
    };
  }, []);

  const persistPendingJoinRequest = useCallback(async (value: PendingJoinRequest | null) => {
    setPendingJoinRequest(value);
    try {
      if (value) {
        await AsyncStorage.setItem(PENDING_JOIN_KEY, JSON.stringify(value));
      } else {
        await AsyncStorage.removeItem(PENDING_JOIN_KEY);
      }
    } catch {}
  }, []);

  const persistActiveRoomSession = useCallback(async (value: ActiveRoomSession | null) => {
    setActiveRoomSession(value);
    try {
      if (value) {
        await AsyncStorage.setItem(ACTIVE_ROOM_KEY, JSON.stringify(value));
      } else {
        await AsyncStorage.removeItem(ACTIVE_ROOM_KEY);
      }
    } catch {}
  }, []);

  const activateApprovedJoinRequest = useCallback(
    async (request: PendingJoinRequest) => {
      await persistPendingJoinRequest(null);
      await persistActiveRoomSession({
        roomId: request.roomId,
        roomTitle: request.roomTitle,
        minimized: false,
        params:
          request.joinParams || {
            roomId: request.roomId,
            username: request.username,
            isAnonim: request.isAnonim ? 1 : 0,
            isAdmin: 0,
            profileImage: request.profileImage || "",
          },
      });
    },
    [persistActiveRoomSession, persistPendingJoinRequest]
  );

  useEffect(() => {
    if (!pendingJoinRequest?.requestId || pendingJoinRequest.status !== "pending") return;

    const client = getAblyClient();
    const channel = client.channels.get(`room:user:${pendingJoinRequest.joinParams?.userId || ""}`);
    const requestId = String(pendingJoinRequest.requestId);
    let disposed = false;

    const onApproved = async (message: any) => {
      const data = message?.data || {};
      if (String(data?.request_id || "") !== requestId) return;
      await activateApprovedJoinRequest(pendingJoinRequest);
    };

    const onRejected = async (message: any) => {
      const data = message?.data || {};
      if (String(data?.request_id || "") !== requestId) return;
      await persistPendingJoinRequest({
        ...pendingJoinRequest,
        status: "rejected",
      });
    };

    const syncJoinRequestStatus = async () => {
      try {
        const { data } = await apiClient.get(`/rooms/${pendingJoinRequest.roomId}/join-request-status`, {
          params: { request_id: requestId },
        });

        if (disposed) return;

        const status = String(data?.status || "").toLowerCase();
        if (status === "approved") {
          await activateApprovedJoinRequest(pendingJoinRequest);
          return;
        }

        if (status === "rejected") {
          await persistPendingJoinRequest({
            ...pendingJoinRequest,
            status: "rejected",
          });
        }
      } catch {
        // Real-time event yine gelirse onu kullanırız; sessizce bekle.
      }
    };

    channel.subscribe("join_request.approved", onApproved);
    channel.subscribe("join_request.rejected", onRejected);

    syncJoinRequestStatus();
    const interval = setInterval(syncJoinRequestStatus, 4000);

    return () => {
      disposed = true;
      clearInterval(interval);
      channel.unsubscribe("join_request.approved", onApproved);
      channel.unsubscribe("join_request.rejected", onRejected);
    };
  }, [activateApprovedJoinRequest, pendingJoinRequest, persistPendingJoinRequest]);

  const value = useMemo<RoomSessionContextValue>(
    () => ({
      hydrationDone,
      pendingJoinRequest,
      activeRoomSession,
      requestJoinForRoom: persistPendingJoinRequest,
      cancelPendingJoinRequest: async () => {
        if (pendingJoinRequest?.requestId && pendingJoinRequest?.roomId) {
          try {
            await apiClient.post(
              `/rooms/${pendingJoinRequest.roomId}/join-requests/${pendingJoinRequest.requestId}/cancel`
            );
          } catch {}
        }
        await persistPendingJoinRequest(null);
      },
      clearPendingJoinRequest: async () => {
        await persistPendingJoinRequest(null);
      },
      openActiveRoomSession: async (session) => {
        await persistPendingJoinRequest(null);
        await persistActiveRoomSession(session);
      },
      minimizeRoomSession: () => {
        setActiveRoomSession((prev) => {
          const next = prev ? { ...prev, minimized: true } : prev;
          if (next) {
            AsyncStorage.setItem(ACTIVE_ROOM_KEY, JSON.stringify(next)).catch(() => {});
          }
          return next;
        });
      },
      expandRoomSession: () => {
        setActiveRoomSession((prev) => {
          const next = prev ? { ...prev, minimized: false } : prev;
          if (next) {
            AsyncStorage.setItem(ACTIVE_ROOM_KEY, JSON.stringify(next)).catch(() => {});
          }
          return next;
        });
      },
      closeRoomSession: async () => {
        await persistActiveRoomSession(null);
      },
    }),
    [
      activeRoomSession,
      hydrationDone,
      pendingJoinRequest,
      persistActiveRoomSession,
      persistPendingJoinRequest,
    ]
  );

  return <RoomSessionContext.Provider value={value}>{children}</RoomSessionContext.Provider>;
}

export function useRoomSession() {
  const context = useContext(RoomSessionContext);
  if (!context) {
    throw new Error("useRoomSession must be used within RoomSessionProvider");
  }
  return context;
}
