// Keep visible profiles current without polling hidden screens or background apps.
export function watchProfileMembership({ navigation, appState, refresh, every = 60000, repeat = setInterval, cancel = clearInterval }) {
  let focused = navigation?.isFocused ? navigation.isFocused() : true;
  let active = !appState.currentState || appState.currentState === "active";
  let timer = null, stopped = false, pending = false;
  const run = async () => {
    if (stopped || !focused || !active || pending) return;
    pending = true;
    try { await refresh(); } catch { /* Preserve the displayed profile on a transient failure. */ }
    finally { pending = false; }
  };
  const update = () => {
    if (timer !== null) cancel(timer);
    timer = !stopped && focused && active ? repeat(run, every) : null;
  };
  const focus = navigation?.addListener?.("focus", () => { focused = true; update(); void run(); });
  const blur = navigation?.addListener?.("blur", () => { focused = false; update(); });
  const app = appState.addEventListener("change", state => {
    const wasActive = active;
    active = state === "active";
    update();
    if (active && !wasActive) void run();
  });
  update();
  return () => { stopped = true; update(); focus?.(); blur?.(); app.remove(); };
}
