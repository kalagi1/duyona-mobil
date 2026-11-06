// Reachability probes may fail on an otherwise connected Wi-Fi/cellular network.
// Only a confirmed device disconnection can produce the global offline warning.
export function createDeviceNetworkMonitor({ netInfo, appState, onStatus, delay = 2000, schedule = setTimeout, cancel = clearTimeout }) {
  let active = !appState.currentState || appState.currentState === "active";
  let stopped = false;
  let pending = null;
  let revision = 0;
  let status = "unknown";
  const publish = next => {
    if (stopped || status === next) return;
    status = next;
    onStatus(next);
  };
  const invalidate = () => {
    revision++;
    if (pending !== null) cancel(pending);
    pending = null;
  };
  const accept = state => {
    if (stopped || !active) return;
    if (state?.isConnected !== false) {
      invalidate();
      publish(state?.isConnected === true ? "connected" : "unknown");
      return;
    }
    if (pending !== null || status === "offline") return;
    const ticket = revision;
    pending = schedule(async () => {
      try {
        const confirmed = await netInfo.fetch();
        if (stopped || !active || ticket !== revision) return;
        pending = null;
        if (confirmed?.isConnected === false) publish("offline");
        else accept(confirmed);
      } catch {
        if (!stopped && ticket === revision) { pending = null; publish("unknown"); }
      }
    }, delay);
  };
  const refresh = async () => {
    const ticket = revision;
    try {
      const state = await (netInfo.refresh ? netInfo.refresh() : netInfo.fetch());
      if (!stopped && active && ticket === revision) accept(state);
    } catch { /* An unsuccessful probe is not evidence of a disconnected device. */ }
  };
  const unsubscribe = netInfo.addEventListener(accept);
  const appSubscription = appState.addEventListener("change", next => {
    active = next === "active";
    invalidate();
    publish("unknown");
    if (active) void refresh();
  });
  if (active) void refresh();
  return {
    refresh,
    stop() {
      stopped = true;
      invalidate();
      unsubscribe?.();
      appSubscription?.remove();
    },
  };
}
