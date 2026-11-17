import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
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
  openActiveRoomSession: (session: ActiveRoomSession, entryScreen?: string) => Promise<void>;
  handleRoomScreenChange: (screenName?: string) => void;
  minimizeRoomSession: () => void;
  expandRoomSession: () => void;
  closeRoomSession: () => Promise<void>;
};

const RoomSessionContext = createContext<RoomSessionContextValue | null>(null);

export function RoomSessionProvider({ children }: { children: React.ReactNode }) {
  const [hydrationDone, setHydrationDone] = useState(false);
  const [pendingJoinRequest, setPendingJoinRequest] = useState<PendingJoinRequest | null>(null);
  const [activeRoomSession, setActiveRoomSession] = useState<ActiveRoomSession | null>(null);
  const activeRoomRef = useRef<ActiveRoomSession | null>(null);
  const activeRoomWrites = useRef(Promise.resolve());
  const entryScreenRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    let mounted = true;
    const initialActiveWrite = activeRoomWrites.current;

    const hydrate = async () => {
      try {
        const [pendingRaw, activeRaw] = await Promise.all([
          AsyncStorage.getItem(PENDING_JOIN_KEY),
          AsyncStorage.getItem(ACTIVE_ROOM_KEY),
        ]);

        if (!mounted) return;
        if (pendingRaw) setPendingJoinRequest(JSON.parse(pendingRaw));
        if (activeRaw && activeRoomWrites.current === initialActiveWrite) {
          activeRoomRef.current = JSON.parse(activeRaw);
          setActiveRoomSession(activeRoomRef.current);
        }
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

  const persistActiveRoomSession = useCallback((value: ActiveRoomSession | null) => {
    activeRoomRef.current = value;
    setActiveRoomSession(value);
    activeRoomWrites.current = activeRoomWrites.current.then(() => (
      value
        ? AsyncStorage.setItem(ACTIVE_ROOM_KEY, JSON.stringify(value))
        : AsyncStorage.removeItem(ACTIVE_ROOM_KEY)
    )).catch(() => {});
    return activeRoomWrites.current;
  }, []);

  const clearPendingJoinRequest = useCallback(() => persistPendingJoinRequest(null), [persistPendingJoinRequest]);
  const openActiveRoomSession = useCallback(async (session: ActiveRoomSession, entryScreen?: string) => {
    await clearPendingJoinRequest();
    entryScreenRef.current = entryScreen;
    await persistActiveRoomSession(session);
  }, [clearPendingJoinRequest, persistActiveRoomSession]);

  const closeRoomSession = useCallback(() => {
    entryScreenRef.current = undefined;
    return persistActiveRoomSession(null);
  }, [persistActiveRoomSession]);

  const setRoomMinimized = useCallback((minimized: boolean) => {
    entryScreenRef.current = undefined;
    const current = activeRoomRef.current;
    if (!current || current.minimized === minimized) return;
    void persistActiveRoomSession({ ...current, minimized });
  }, [persistActiveRoomSession]);
  const minimizeRoomSession = useCallback(() => setRoomMinimized(true), [setRoomMinimized]);
  const expandRoomSession = useCallback(() => setRoomMinimized(false), [setRoomMinimized]);
  const handleRoomScreenChange = useCallback((screenName?: string) => {
    // Creating or starting a room replaces its setup screen with Home.
    if (entryScreenRef.current && entryScreenRef.current === screenName) {
      entryScreenRef.current = undefined;
      return;
    }
    minimizeRoomSession();
  }, [minimizeRoomSession]);

  const activateApprovedJoinRequest = useCallback(
    async (request: PendingJoinRequest) => {
      await openActiveRoomSession({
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
    [openActiveRoomSession]
  );

  useEffect(() => {
    if (!pendingJoinRequest?.requestId || pendingJoinRequest.status !== "pending") return;

    const requestId = String(pendingJoinRequest.requestId);
    let unsubscribe = () => {};
    let disposed = false;
    let handled = false;

    const applyJoinStatus = async (status: string) => {
      if (disposed || handled || (status !== "approved" && status !== "rejected")) return;
      handled = true;
      if (status === "approved") {
        await activateApprovedJoinRequest(pendingJoinRequest);
      } else {
        await persistPendingJoinRequest({ ...pendingJoinRequest, status: "rejected" });
      }
    };
    const onApproved = (message: any) => {
      if (String(message?.data?.request_id || "") === requestId) void applyJoinStatus("approved");
    };
    const onRejected = (message: any) => {
      if (String(message?.data?.request_id || "") === requestId) void applyJoinStatus("rejected");
    };

    const syncJoinRequestStatus = async () => {
      if (handled) return;
      try {
        const { data } = await apiClient.get(`/rooms/${pendingJoinRequest.roomId}/join-request-status`, {
          params: { request_id: requestId },
        });

        await applyJoinStatus(String(data?.status || "").toLowerCase());
      } catch {
        // Real-time event yine gelirse onu kullanırız; sessizce bekle.
      }
    };

    syncJoinRequestStatus();
    const interval = setInterval(syncJoinRequestStatus, 4000);
    try {
      const channel = getAblyClient().channels.get(`room:user:${pendingJoinRequest.joinParams?.userId || ""}`);
      unsubscribe = () => {
        channel.unsubscribe("join_request.approved", onApproved);
        channel.unsubscribe("join_request.rejected", onRejected);
      };
      void Promise.allSettled([
        channel.subscribe("join_request.approved", onApproved),
        channel.subscribe("join_request.rejected", onRejected),
      ]);
    } catch {
      // Status polling stays active if realtime is unavailable.
    }

    return () => {
      disposed = true;
      clearInterval(interval);
      unsubscribe();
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
      clearPendingJoinRequest,
      openActiveRoomSession,
      handleRoomScreenChange,
      minimizeRoomSession,
      expandRoomSession,
      closeRoomSession,
    }),
    [
      activeRoomSession,
      hydrationDone,
      pendingJoinRequest,
      clearPendingJoinRequest,
      openActiveRoomSession,
      handleRoomScreenChange,
      minimizeRoomSession,
      expandRoomSession,
      closeRoomSession,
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
