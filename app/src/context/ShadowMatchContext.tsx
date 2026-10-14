import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

type ShadowMatchStatus = "idle" | "searching";

type ShadowMatchState = {
  status: ShadowMatchStatus;
  startedAt: string | null;
  statusText: string;
};

type ShadowMatchContextValue = {
  shadowMatch: ShadowMatchState;
  beginShadowMatch: (payload?: { startedAt?: string; statusText?: string }) => void;
  updateShadowMatch: (payload?: { statusText?: string }) => void;
  clearShadowMatch: () => void;
  registerShadowCancel: (fn: (() => Promise<void> | void) | null) => void;
  cancelShadowMatch: () => Promise<void>;
};

const defaultState: ShadowMatchState = {
  status: "idle",
  startedAt: null,
  statusText: "",
};

const ShadowMatchContext = createContext<ShadowMatchContextValue | null>(null);

export function ShadowMatchProvider({ children }: { children: React.ReactNode }) {
  const [shadowMatch, setShadowMatch] = useState<ShadowMatchState>(defaultState);
  const cancelHandlerRef = useRef<(() => Promise<void> | void) | null>(null);

  const beginShadowMatch = useCallback((payload?: { startedAt?: string; statusText?: string }) => {
    setShadowMatch({
      status: "searching",
      startedAt: payload?.startedAt || new Date().toISOString(),
      statusText: payload?.statusText || "Bağlantı kuruluyor",
    });
  }, []);

  const updateShadowMatch = useCallback((payload?: { statusText?: string }) => {
    setShadowMatch((prev) => {
      if (prev.status !== "searching") return prev;
      return {
        ...prev,
        statusText: payload?.statusText || prev.statusText,
      };
    });
  }, []);

  const clearShadowMatch = useCallback(() => {
    setShadowMatch(defaultState);
  }, []);

  const registerShadowCancel = useCallback((fn: (() => Promise<void> | void) | null) => {
    cancelHandlerRef.current = fn;
  }, []);

  const cancelShadowMatch = useCallback(async () => {
    if (cancelHandlerRef.current) {
      await cancelHandlerRef.current();
    }
    setShadowMatch(defaultState);
  }, []);

  const value = useMemo(
    () => ({
      shadowMatch,
      beginShadowMatch,
      updateShadowMatch,
      clearShadowMatch,
      registerShadowCancel,
      cancelShadowMatch,
    }),
    [
      shadowMatch,
      beginShadowMatch,
      updateShadowMatch,
      clearShadowMatch,
      registerShadowCancel,
      cancelShadowMatch,
    ]
  );

  return <ShadowMatchContext.Provider value={value}>{children}</ShadowMatchContext.Provider>;
}

export function useShadowMatch() {
  const context = useContext(ShadowMatchContext);
  if (!context) {
    throw new Error("useShadowMatch must be used within ShadowMatchProvider");
  }
  return context;
}
