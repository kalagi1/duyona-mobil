import { AppState, Dimensions } from "react-native";

const entries = new Map();
let timer;
let appSubscription;
let activeId = null;
let revision = 0;
let suspensions = 0;

export function suspendPostVideos() {
  suspensions += 1;
  ++revision;
  select(null);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    suspensions = Math.max(0, suspensions - 1);
    scan();
  };
}


// Favor the video nearest the usable viewport center; require most of it to be visible.
export function videoVisibilityScore({ x, y, width, height }, viewport) {
  const top = 70;
  const bottom = viewport.height - 90;
  if (width <= 0 || height <= 0 || x + width <= 0 || x >= viewport.width) return -Infinity;
  const visible = Math.max(0, Math.min(y + height, bottom) - Math.max(y, top));
  if (visible / Math.min(height, Math.max(1, bottom - top)) < 0.6) return -Infinity;
  return -Math.abs(y + height / 2 - (top + bottom) / 2);
}

function select(id) {
  if (id === activeId) return;
  const previous = entries.get(activeId);
  activeId = id;
  previous?.onActive(false);
  entries.get(id)?.onActive(true);
}

function scan() {
  const scanRevision = ++revision;
  if (suspensions > 0 || AppState.currentState !== "active") { select(null); return; }
  const viewport = Dimensions.get("window");
  const scores = [];
  let pending = entries.size;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (scanRevision !== revision) return;
    scores.sort((a, b) => b.score - a.score);
    select(scores.find(item => entries.has(item.id) && Number.isFinite(item.score))?.id ?? null);
  };
  if (!pending) { select(null); return; }
  // A detached native view may never invoke its measurement callback.
  const deadline = setTimeout(finish, 100);
  for (const [id, entry] of entries) {
    const view = entry.ref.current;
    if (!view) { if (--pending === 0) { clearTimeout(deadline); finish(); } continue; }
    view.measureInWindow((x, y, width, height) => {
      scores.push({ id, score: videoVisibilityScore({ x, y, width, height }, viewport) });
      if (--pending === 0) { clearTimeout(deadline); finish(); }
    });
  }
}

export function registerPostVideo(ref, onActive) {
  const id = Symbol("post-video");
  entries.set(id, { ref, onActive });
  if (!timer) {
    timer = setInterval(scan, 180);
    appSubscription = AppState.addEventListener("change", () => {
      ++revision;
      if (AppState.currentState !== "active") select(null);
      else scan();
    });
  }
  scan();
  return () => {
    if (activeId === id) select(null);
    entries.delete(id);
    ++revision;
    if (!entries.size) {
      clearInterval(timer);
      timer = null;
      appSubscription?.remove();
      appSubscription = null;
    } else scan();
  };
}
