const normalizeButtons = buttons => Array.isArray(buttons) && buttons.length
  ? buttons.map(button => ({ ...button, text: String(button?.text || "Tamam") }))
  : [{ text: "Tamam" }];

export function createFeedbackStore(schedule = setTimeout) {
  let state = { current: null, host: null };
  let sequence = 0;
  let closing = false;
  const queue = [];
  const hosts = new Map();
  const listeners = new Set();
  const emit = patch => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
  const next = () => {
    if (!state.current && !closing && queue.length) emit({ current: queue.shift() });
  };
  const enqueue = item => {
    const payload = { ...item, id: ++sequence };
    queue.push(payload);
    next();
    return payload.id;
  };
  const alert = (title = "", message = "", buttons = [], options = {}) => {
    const actions = normalizeButtons(buttons);
    const needsChoice = actions.length > 1 || actions.some(b => typeof b.onPress === "function" || b.style === "destructive");
    return enqueue({
      title: String(title || ""), message: String(message || ""), buttons: actions, options,
      kind: needsChoice || String(message || "").length > 240 ? "sheet" : "toast",
    });
  };
  const finish = (id, button, dismissed = false) => {
    const item = state.current;
    if (!item || item.id !== id) return;
    closing = true;
    emit({ current: null });
    // Wait for the native presentation to dismiss before callbacks navigate or
    // enqueue another sheet. A callback is never run by a toast timeout.
    schedule(() => {
      try {
        const result = button?.onPress?.();
        if (result?.catch) result.catch(() => alert("İşlem tamamlanamadı", "Lütfen tekrar dene."));
        if (dismissed) item.options?.onDismiss?.();
        item.onClose?.();
      } catch {
        alert("İşlem tamamlanamadı", "Lütfen tekrar dene.");
      } finally { closing = false; next(); }
    }, item.kind === "sheet" ? 350 : 0);
  };
  const dismiss = id => {
    const item = state.current;
    if (!item || item.id !== id) return;
    const cancel = item.buttons?.find(button => button.style === "cancel");
    if (item.kind === "sheet" && item.options?.cancelable === false) return;
    if (item.kind === "sheet" && !cancel && !item.options?.cancelable) return;
    finish(id, cancel, true);
  };
  return {
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    getSnapshot: () => state,
    alert,
    notify: (title, message, onClose, options = {}) => enqueue({ title, message, onClose, options, buttons: [{ text: options.buttonText || "Tamam" }], kind: options.requireAcknowledgement || String(message || "").length > 240 ? "sheet" : "toast" }),
    finish, dismiss,
    remove: id => {
      const index = queue.findIndex(item => item.id === id);
      if (index >= 0) queue.splice(index, 1);
      if (state.current?.id === id) { emit({ current: null }); next(); }
    },
    registerHost: (id, depth) => {
      hosts.set(id, { depth, order: ++sequence });
      const select = () => emit({ host: [...hosts].sort((a, b) => b[1].depth - a[1].depth || b[1].order - a[1].order)[0]?.[0] || null });
      select();
      return () => { hosts.delete(id); select(); };
    },
    handleBack: id => {
      if (state.host !== id || state.current?.kind !== "sheet") return false;
      dismiss(state.current.id);
      return true;
    },
  };
}

export const feedback = createFeedbackStore();
export const Alert = { alert: feedback.alert };
