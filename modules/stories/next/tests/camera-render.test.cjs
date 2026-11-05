const test = require('node:test');
const assert = require('node:assert/strict');
const { createShell, document, loadNext } = require('./runtime.cjs');
function renderCamera(initial = {}) {
  let state = { status: 'ready', generation: 1, facing: 'back', flash: 'off', nativeMode: 'picture', zoom: 0, silent: false, holding: false, microphoneDenied: false, elapsedMs: 0, error: null, capabilities: { front: { available: true, flash: false, zoom: true }, back: { available: true, flash: true, zoom: true } }, ...initial }, active = true;
  const calls = { ready: [], press: 0, flip: 0, flash: 0, gallery: 0, close: 0, permission: 0, silent: 0 };
  const session = { getSnapshot: () => state, ready: n => calls.ready.push(n), mountError() {}, beginZoom() {}, pinchZoom() {},
    setActive: value => { active = value; }, press: () => calls.press++, pressIn() {}, pressOut() {}, longPress() {}, cancelGesture() {},
    flip: () => calls.flip++, toggleFlash: () => calls.flash++, requestPermission: () => calls.permission++, allowSilentVideo: () => calls.silent++,
  };
  const chain = () => { const g = {}; for (const name of ['runOnJS', 'enabled', 'onStart', 'onUpdate']) g[name] = () => g; return g; };
  const h = createShell({ screenFile: 'camera/CameraScreen.tsx', props: { runtime: {}, active: true, onCapture() {}, onGallery: () => calls.gallery++, onClose: () => calls.close++ }, overrides: {
    './useCameraController': { useCameraController: () => ({ camera: { current: null }, session, state, active, mountCamera: active && ['ready', 'starting', 'recording', 'stopping', 'capturing'].includes(state.status) }) },
    './useGalleryThumbnail': { useGalleryThumbnail: () => null }, './RecordingRing': { __esModule: true, default: props => require('react').createElement('RecordingRing', props) },
    'expo-camera': { CameraView: 'CameraView' }, 'expo-image': { Image: 'Image' },
    'react-native-gesture-handler': { Gesture: { Pinch: chain }, GestureDetector: 'GestureDetector' },
  } });
  return { ...h, calls, set(patch) { state = { ...state, ...patch }; h.render(); }, background() { active = false; h.render(); } };
}
test('actual camera component binds one CameraView, flash, facing, zoom and release handlers', () => {
  const h = renderCamera({ zoom: .3 });
  try {
    const camera = h.find(n => n.type === 'CameraView'); assert.equal(camera.length, 1);
    assert.equal(camera[0].props.zoom, .3); assert.equal(camera[0].props.facing, 'back'); assert.equal(camera[0].props.flash, 'off');
    camera[0].props.onCameraReady(); assert.deepEqual(h.calls.ready, [1]);
    h.press('Flaş: kapalı'); h.press('Kamerayı çevir'); assert.equal(h.calls.flash, 1); assert.equal(h.calls.flip, 1);
    const shutter = h.find(n => n.props.testID === 'stories-next-shutter')[0]; assert.equal(shutter.props.delayLongPress, 280); assert.equal(typeof shutter.props.onPressOut, 'function'); assert.equal(typeof shutter.props.onTouchCancel, 'function');
    h.background(); assert.equal(h.find(n => n.type === 'CameraView').length, 0);
  } finally { h.unmount(); }
});
test('recording locks flip/gallery, binds video/audio configuration, and front camera hides flash', () => {
  const h = renderCamera({ status: 'recording', nativeMode: 'video', silent: true, holding: true });
  try {
    assert.equal(h.find(n => n.type === 'CameraView')[0].props.mute, true);
    assert.equal(h.find(n => n.type === 'RecordingRing')[0].props.recording, true);
    h.press('Kamerayı çevir'); h.press('Galeriyi aç'); assert.equal(h.calls.flip, 0); assert.equal(h.calls.gallery, 0);
    h.set({ status: 'ready', nativeMode: 'picture', facing: 'front' }); assert.equal(h.find(n => String(n.props.accessibilityLabel).startsWith('Flaş:')).length, 0);
    assert.equal(h.find(n => n.type === 'CameraView')[0].props.mirror, true);
  } finally { h.unmount(); }
});
test('permission screen is actionable and never mounts a blank native camera', () => {
  const h = renderCamera({ status: 'denied' });
  try {
    assert.equal(h.find(n => n.type === 'CameraView').length, 0); h.press('Kamera erişimine izin ver'); assert.equal(h.calls.permission, 1);
    h.press('Hikâyeyi kapat'); assert.equal(h.calls.close, 1);
  } finally { h.unmount(); }
});
test('unsupported or unknown flash/zoom/facing controls stay hidden in the actual camera UI', () => {
  const h = renderCamera({ capabilities: null });
  try {
    assert.equal(h.find(n => String(n.props.accessibilityLabel).startsWith('Flaş:')).length, 0);
    assert.equal(h.find(n => n.props.accessibilityLabel === 'Kamerayı çevir').length, 0);
    assert.equal(h.find(n => n.type === 'CameraView').length, 1);
  } finally { h.unmount(); }
});
test('actual image preview verifies the file, waits for decode and exposes retake/next', async () => {
  let next = 0, retake = 0;
  const h = createShell({ screenFile: 'camera/CapturePreview.tsx', props: { document: document(), active: true, editorPending: false, verifyMedia: async () => true, onNext: () => next++, onRetake: () => retake++, onClose() {}, onReturn() {} }, overrides: {
    'expo-image': { Image: 'Image' }, 'expo-video': {}, '@react-navigation/native': { useIsFocused: () => true },
  } });
  try {
    await h.flush(); h.press('Çekimle devam et'); assert.equal(next, 0);
    h.find(n => n.type === 'Image')[0].props.onLoad(); h.settle(); h.press('Çekimle devam et'); assert.equal(next, 1);
    h.press('Çekimi yeniden yap'); assert.equal(retake, 1);
  } finally { h.unmount(); }
});
test('missing preview file blocks next; actual video player pauses when inactive and has sound controls', async () => {
  let next = 0, plays = 0, pauses = 0;
  const missing = createShell({ screenFile: 'camera/CapturePreview.tsx', props: { document: document(), active: true, editorPending: false, verifyMedia: async () => false, onNext: () => next++, onRetake() {}, onClose() {}, onReturn() {} }, overrides: { 'expo-image': { Image: 'Image' }, 'expo-video': {}, '@react-navigation/native': { useIsFocused: () => true } } });
  await missing.flush(); missing.press('Çekimle devam et'); assert.equal(next, 0); assert.equal(missing.find(n => n.type === 'Image').length, 0); missing.unmount();
  const doc = document('video', 'video'); doc.media.capture = { hasAudio: true };
  const props = { document: doc, active: true, editorPending: false, verifyMedia: async () => true, onNext() {}, onRetake() {}, onClose() {}, onReturn() {} };
  const player = { status: 'readyToPlay', loop: false, muted: false, play() { plays++; }, pause() { pauses++; }, addListener: () => ({ remove() {} }) };
  const h = createShell({ screenFile: 'camera/CapturePreview.tsx', props, overrides: { 'expo-image': { Image: 'Image' }, 'expo-video': { VideoView: 'VideoView', useVideoPlayer: () => player }, '@react-navigation/native': { useIsFocused: () => true } } });
  try {
    await h.flush(); assert.equal(h.find(n => n.type === 'VideoView').length, 1); assert.ok(plays > 0);
    h.press('Video sesini kapat'); assert.equal(player.muted, true); h.press('Videoyu duraklat'); assert.ok(pauses > 0);
    props.active = false; h.render(); assert.ok(pauses > 1);
  } finally { h.unmount(); }
});
test('composer preview -> editor pending -> preview -> retake keeps media until discarded', () => {
  const h = createShell();
  try {
    const captured = document();
    captured.media.source = 'camera';
    h.find(n => n.type === 'CameraBoundary')[0].props.onCapture(captured); h.settle();
    let preview = h.find(n => n.type === 'PreviewBoundary')[0]; assert.equal(preview.props.editorPending, false);
    preview.props.onNext(); h.settle(); preview = h.find(n => n.type === 'PreviewBoundary')[0]; assert.equal(preview.props.editorPending, true);
    preview.props.onReturn(); h.settle(); preview = h.find(n => n.type === 'PreviewBoundary')[0]; assert.equal(preview.props.document.id, 'doc-1');
    preview.props.onRetake(); preview.props.onRetake(); h.settle(); assert.equal(h.find(n => n.type === 'CameraBoundary').length, 1); assert.equal(h.calls.back, 0);
  } finally { h.unmount(); }
});
test('pushing another Expo route deactivates camera and unregisters the old back handler', () => {
  const h = createShell();
  try {
    assert.equal(h.find(n => n.type === 'CameraBoundary')[0].props.active, true);
    h.navigate('/profile'); assert.equal(h.find(n => n.type === 'CameraBoundary')[0].props.active, false); assert.equal(h.back(), false);
    h.navigate('/story/next'); assert.equal(h.find(n => n.type === 'CameraBoundary')[0].props.active, true);
  } finally { h.unmount(); }
});

test('camera controller tolerates missing navigation and still respects focus and foreground', async () => {
  for (const focused of [undefined, true, false]) {
   for (const platform of ['ios', 'android', 'web']) {
    const effects = [], active = [];
    let dependencies;
    const session = { subscribe() {}, getSnapshot: () => ({ status: 'ready' }), setActive: value => active.push(value) };
    const { useCameraController: renderController } = loadNext('camera/useCameraController.ts', {
      react: {
        useRef: value => ({ current: value }), useState: init => [typeof init === 'function' ? init() : init, () => {}],
        useEffect: fn => effects.push(fn), useSyncExternalStore: (_, snapshot) => snapshot(),
      },
      'react-native': { Platform: { OS: platform }, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
      'expo-camera': { CameraView: { isAvailableAsync() { throw Error('Web-only API called on native'); } } },
      '@react-navigation/native': { useIsFocused() {
        if (focused === undefined) throw Error("Couldn't find a navigation object. Is your component inside NavigationContainer?");
        return focused;
      } },
      './captureSession': { createCaptureSession: deps => { dependencies = deps; return session; } }, '../media/nativeCapture': {},
    });
    const result = renderController({}, () => {}, true);
    assert.equal(await dependencies.permissions.available(), platform !== 'web');
    assert.equal(result.mountCamera, focused !== false);
    const cleanups = effects.map(fn => fn());
    assert.equal(active[0], focused !== false);
    cleanups.forEach(fn => fn?.());
    assert.equal(active.at(-1), false);
   }
  }
});

test('preview opens without a navigation context and blocks loading when unfocused', async () => {
  for (const focused of [undefined, false]) {
    let next = 0;
    const h = createShell({ screenFile: 'camera/CapturePreview.tsx', props: {
      document: document(), active: true, editorPending: false, verifyMedia: async () => true,
      onNext: () => next++, onRetake() {}, onClose() {}, onReturn() {},
    }, overrides: {
      'expo-image': { Image: 'Image' }, 'expo-video': {},
      '@react-navigation/native': { useIsFocused() {
        if (focused === undefined) throw Error("Couldn't find a navigation object. Is your component inside NavigationContainer?");
        return focused;
      } },
    } });
    try {
      await h.flush();
      const images = h.find(n => n.type === 'Image');
      assert.equal(images.length, focused === undefined ? 1 : 0);
      images[0]?.props.onLoad(); h.settle();
      h.press('Çekimle devam et');
      assert.equal(next, focused === undefined ? 1 : 0);
    } finally { h.unmount(); }
  }
});
