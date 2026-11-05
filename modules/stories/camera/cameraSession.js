export const STORY_VIDEO_LIMIT_SECONDS = 60;
export const STORY_HOLD_DELAY_MS = 280;
// Existing Story uploads accept 30 MiB; leave room below that bound.
export const STORY_VIDEO_MAX_BYTES = 28 * 1024 * 1024;
export const STORY_VIDEO_BITRATE = 3_000_000;
export const cameraClock = milliseconds => {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

// Native handles, permissions, clock and cache cleanup are injected so gesture
// races and late camera results can be exercised without pretending to film.
export function createStoryCameraSession({ getCamera, ensureMicrophone, onCapture, removeFile = async () => {}, now = () => performance.now(), schedule = setTimeout, unschedule = clearTimeout, every = setInterval, clearEvery = clearInterval }) {
  let state = { status: 'suspended', mode: 'picture', nativeMode: 'picture', facing: 'back', flash: 'off', zoom: 0, generation: 0, ready: false, elapsedMs: 0, captured: null, error: null, permissionIssue: null, photoDelay: 0, countdown: 0 };
  let active = false, disposed = false, operation = 0, intent = null, gesture = { down: false, long: false };
  let tick = null, deadline = null, countdownTimer = null, recordingCamera = null, stopSent = false, started = 0, measuredDuration = 0, microphoneReady = false, ownsCapture = false;
  const listeners = new Set();
  const emit = patch => { if (!disposed) { state = { ...state, ...patch }; listeners.forEach(listener => listener()); } };
  const cleanupFile = uri => { if (uri) void Promise.resolve().then(() => removeFile(uri)).catch(() => {}); };
  const clearTimers = () => { clearEvery(tick); unschedule(deadline); unschedule(countdownTimer); tick = deadline = countdownTimer = null; };
  const valid = token => !disposed && active && token === operation;
  const configure = patch => emit({ ...patch, ready: false, generation: state.generation + 1 });
  const stopNative = () => {
    if (!recordingCamera || stopSent) return;
    stopSent = true;
    try { void Promise.resolve(recordingCamera.stopRecording()).catch(() => {}); } catch { /* Native unmount may already have stopped it. */ }
  };
  const failure = (error, status = 'ready') => {
    if (status === 'ready' && state.nativeMode !== state.mode && active) configure({ nativeMode: state.mode, status: 'starting' });
    emit({ status: status === 'ready' && !state.ready ? 'starting' : status, error: error?.message || 'Kamera işlemi tamamlanamadı. Tekrar deneyebilirsin.', permissionIssue: error?.code === 'MICROPHONE_DENIED' ? 'microphone' : null });
  };
  const settleCapture = (asset, token) => {
    if (!valid(token)) { cleanupFile(asset?.uri); return; }
    if (!asset?.uri) throw new Error('Kamera bir medya dosyası döndürmedi. Tekrar çekebilirsin.');
    ownsCapture = true;
    emit({ captured: asset, status: 'preview', ready: false, elapsedMs: 0, countdown: 0 });
  };
  const takePhoto = async token => {
    if (!valid(token)) return;
    emit({ status: 'capturing', countdown: 0, error: null });
    try {
      const camera = getCamera();
      if (!camera) throw new Error('Kamera henüz hazır değil.');
      const photo = await camera.takePictureAsync({ quality: 0.95, skipProcessing: false });
      settleCapture({ ...photo, type: 'image', mediaType: 'photo', thumbnailUri: photo?.uri, duration: 0 }, token);
    } catch (error) { if (valid(token)) failure(error); }
  };
  const record = async () => {
    const pending = intent;
    if (!pending?.approved || !valid(pending.token) || !state.ready || state.nativeMode !== 'video') return;
    if (pending.held && !gesture.down) { intent = null; return; }
    intent = null;
    const token = pending.token;
    recordingCamera = getCamera();
    if (!recordingCamera) { failure(new Error('Kamera henüz hazır değil.')); return; }
    started = now(); measuredDuration = 0; stopSent = false;
    emit({ status: 'recording', elapsedMs: 0, error: null });
    tick = every(() => { if (valid(token)) emit({ elapsedMs: Math.min(STORY_VIDEO_LIMIT_SECONDS * 1000, now() - started) }); }, 100);
    deadline = schedule(() => api.stop(), STORY_VIDEO_LIMIT_SECONDS * 1000);
    try {
      const result = await recordingCamera.recordAsync({ maxDuration: STORY_VIDEO_LIMIT_SECONDS, maxFileSize: STORY_VIDEO_MAX_BYTES, codec: 'avc1' });
      const duration = Math.max(0, Math.min(STORY_VIDEO_LIMIT_SECONDS * 1000, measuredDuration || now() - started));
      settleCapture({ ...result, type: 'video', mediaType: 'video', duration, width: 0, height: 0 }, token);
    } catch (error) { if (valid(token)) failure(error); }
    finally {
      clearTimers(); recordingCamera = null;
      if (!disposed && active && !state.captured && state.status !== 'error' && token !== operation) configure({ status: 'starting', nativeMode: state.mode });
    }
  };
  const beginVideo = async held => {
    if (!active || disposed || !state.ready || state.status !== 'ready') return;
    const token = ++operation;
    intent = { token, held, approved: false };
    emit({ status: 'preparing', error: null, permissionIssue: null });
    try {
      const allowed = await ensureMicrophone({ isCurrent: () => valid(token) && !!intent && (!held || gesture.down) });
      if (!valid(token) || !intent || (held && !gesture.down)) return;
      if (!allowed) { const error = new Error('Sesli video için mikrofon erişimine izin ver. Fotoğraf çekmeye devam edebilirsin.'); error.code = 'MICROPHONE_DENIED'; throw error; }
      intent.approved = true;
      if (state.nativeMode !== 'video' || !microphoneReady) {
        microphoneReady = true;
        configure({ nativeMode: 'video', status: 'preparing', flash: state.flash === 'auto' ? 'off' : state.flash });
      } else void record();
    } catch (error) { if (valid(token)) { intent = null; failure(error); } }
  };
  const cancelPending = () => {
    if (!intent) return;
    operation++; intent = null;
    if (state.nativeMode !== state.mode) configure({ nativeMode: state.mode, status: 'starting' });
    else emit({ status: state.ready ? 'ready' : 'starting' });
  };
  const api = {
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    setActive(value) {
      if (disposed || active === value) return;
      active = value;
      if (!value) {
        operation++; intent = null; gesture.down = false; clearTimers(); stopNative(); microphoneReady = false;
        emit({ status: state.captured ? (state.status === 'transferring' ? 'transferring' : 'preview') : 'suspended', ready: false, elapsedMs: 0, countdown: 0 });
      } else if (!state.captured) configure({ status: 'starting', nativeMode: state.mode, error: null });
    },
    ready(generation) {
      if (!active || disposed || generation !== state.generation || state.captured || recordingCamera || !['starting', 'preparing'].includes(state.status)) return;
      emit({ ready: true, status: intent ? 'preparing' : 'ready' });
      if (intent?.approved) void record();
    },
    mountError(error, generation) {
      if (disposed || generation !== state.generation) return;
      operation++; intent = null; clearTimers(); stopNative(); failure(new Error(error?.message || 'Kamera açılamadı. Başka bir uygulamanın kamerayı kullanmadığından emin ol.'), 'error');
    },
    retry() { if (active && !recordingCamera && !state.captured) configure({ status: 'starting', error: null, nativeMode: state.mode }); },
    setMode(mode) {
      if (!['picture', 'video'].includes(mode) || state.status !== 'ready' || mode === state.mode) return;
      configure({ mode, nativeMode: mode, status: 'starting', error: null, flash: mode === 'video' && state.flash === 'auto' ? 'off' : state.flash });
    },
    flip() {
      if (state.status !== 'ready') return;
      configure({ facing: state.facing === 'back' ? 'front' : 'back', zoom: 0, flash: 'off', status: 'starting' });
    },
    toggleFlash() {
      if (state.facing !== 'back' || !['ready', 'recording'].includes(state.status)) return;
      const choices = state.nativeMode === 'video' ? ['off', 'on'] : ['off', 'on', 'auto'];
      emit({ flash: choices[(choices.indexOf(state.flash) + 1) % choices.length] });
    },
    zoom(delta) { if (['ready', 'recording'].includes(state.status)) emit({ zoom: Math.min(1, Math.max(0, state.zoom + delta)) }); },
    toggleTimer() { if (state.status === 'ready' && state.mode === 'picture') emit({ photoDelay: ({ 0: 3, 3: 10, 10: 0 })[state.photoDelay] }); },
    pressIn() { gesture = { down: true, long: false }; },
    longPress() { if (gesture.down) { gesture.long = true; void beginVideo(true); } },
    pressOut() { gesture.down = false; if (gesture.long) { if (intent) cancelPending(); else api.stop(); } },
    press() {
      if (gesture.long || disposed || !active) return;
      if (state.status === 'recording') { api.stop(); return; }
      if (state.status !== 'ready') return;
      if (state.mode === 'video') { void beginVideo(false); return; }
      const token = ++operation;
      if (!state.photoDelay) { void takePhoto(token); return; }
      emit({ status: 'countdown', countdown: state.photoDelay });
      const countdown = () => {
        if (!valid(token)) return;
        if (state.countdown <= 1) { void takePhoto(token); return; }
        emit({ countdown: state.countdown - 1 });
        countdownTimer = schedule(countdown, 1000);
      };
      countdownTimer = schedule(countdown, 1000);
    },
    stop() {
      if (state.status !== 'recording') return;
      measuredDuration = Math.min(STORY_VIDEO_LIMIT_SECONDS * 1000, now() - started);
      emit({ status: 'stopping', elapsedMs: measuredDuration }); stopNative();
    },
    retake() {
      if (state.status !== 'preview') return;
      if (ownsCapture) cleanupFile(state.captured?.uri);
      ownsCapture = false; operation++;
      configure({ captured: null, status: active ? 'starting' : 'suspended', nativeMode: state.mode, error: null });
    },
    updateVideoMetadata(uri, metadata) {
      if (state.captured?.uri !== uri || state.captured.type !== 'video') return;
      if (Object.keys(metadata).some(key => state.captured[key] !== metadata[key])) emit({ captured: { ...state.captured, ...metadata, uri } });
    },
    async confirm() {
      if (state.status !== 'preview' || !state.captured || !active) return;
      const asset = state.captured;
      ownsCapture = false; emit({ status: 'transferring', error: null });
      try { await onCapture(asset); }
      catch (error) { if (!disposed) { ownsCapture = true; failure(error, 'preview'); } }
    },
    dispose() {
      if (disposed) return;
      operation++; active = false; intent = null; clearTimers(); stopNative();
      if (ownsCapture) cleanupFile(state.captured?.uri);
      ownsCapture = false; disposed = true; listeners.clear();
    },
  };
  return api;
}
