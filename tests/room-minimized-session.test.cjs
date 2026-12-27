const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const React = require('react');
const ts = require('typescript');
const { renderToStaticMarkup } = require('react-dom/server');

function load(file, mocks, functionName) {
  let source = fs.readFileSync(file, 'utf8');
  if (functionName) {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const declaration = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === functionName);
    assert.ok(declaration);
    source = `module.exports = ${declaration.getText(tree)};`;
  }
  const code = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, {
    require: name => Object.hasOwn(mocks, name) ? mocks[name] : require(name),
    module, exports: module.exports, ...mocks,
  });
  return module.exports;
}

const session = { roomId: 'room-42', roomTitle: 'Akşam sohbeti', minimized: false, params: { roomId: 'room-42' } };

test('entering a newly started room keeps it open across the initial Home replacement', async () => {
  const state = [];
  let cursor = 0;
  let releaseFirstWrite;
  const blockedWrite = new Promise(resolve => { releaseFirstWrite = resolve; });
  const writes = [];
  const storage = {
    async removeItem(key) { writes.push({ key, removed: true }); },
    async setItem(key, value) {
      if (writes.length === 1) await blockedWrite;
      writes.push({ key, minimized: JSON.parse(value).minimized });
    },
  };
  const { RoomSessionProvider } = load('app/src/context/RoomSessionContext.tsx', {
    react: {
      ...React, useMemo: factory => factory(), useCallback: callback => callback, useEffect() {},
      useState: initial => { const index = cursor++; state[index] = initial; return [initial, value => { state[index] = value; }]; },
      useRef: current => ({ current }),
    },
    '@react-native-async-storage/async-storage': { __esModule: true, default: storage },
    '../lib/apiClient': {}, '../services/ablyClient': {},
  });
  const { value } = RoomSessionProvider({}).props;
  const opening = value.openActiveRoomSession(session, 'index');
  await new Promise(resolve => setImmediate(resolve));
  value.handleRoomScreenChange('index');
  assert.equal(state[2].minimized, false);
  value.handleRoomScreenChange('detail');
  assert.equal(state[2].minimized, true);
  assert.equal(state[2].params, session.params);
  value.expandRoomSession();
  assert.equal(state[2].minimized, false);
  const closing = value.closeRoomSession();
  assert.equal(state[2], null);
  releaseFirstWrite();
  await Promise.all([opening, closing]);
  assert.deepEqual(writes.filter(entry => entry.key.includes('active_room')).map(entry => entry.minimized ?? 'closed'),
    [false, true, false, 'closed']);
});

test('the Küçült button keeps the room mounted and the return pill available across pages', () => {
  const effects = [];
  const liveRoom = () => null;
  const suspended = React.createContext(false);
  let route = { name: 'detail', key: 'profile-a' };
  let onNavigation;
  let active = session;
  const minimizeRoomSession = () => { active = { ...active, minimized: true }; };
  const RoomTopBar = load('app/components/LiveRoomExperience.tsx', {
    View: 'View', Text: 'Text', TouchableOpacity: 'Pressable',
    AppHeader: { IconButton: 'IconButton' }, Ionicons: 'Icon',
    ROOM_COLORS: {}, styles: {},
  }, 'RoomTopBar');
  const layer = load('app/_navigation/AppRoot.tsx', {
    useSafeAreaInsets: () => ({ top: 40, bottom: 20 }),
    useNavigationContainerRef: () => ({
      isReady: () => true,
      getCurrentRoute: () => route,
      addListener: (_, listener) => { onNavigation = listener; return () => {}; },
    }),
    useRoomSession: () => ({
      hydrationDone: true, activeRoomSession: active,
      handleRoomScreenChange: minimizeRoomSession,
      expandRoomSession: () => { active = { ...active, minimized: false }; },
    }),
    useShadowMatch: () => ({ shadowMatch: { status: 'idle' } }),
    useState: initial => [initial, () => {}], useEffect: effect => effects.push(effect),
    Platform: { OS: 'android' }, View: 'View', Text: 'Text', Pressable: 'Pressable',
    StyleSheet: { absoluteFill: {} }, styles: {},
    LiveRoomExperience: liveRoom, ModalSuspendedContext: suspended, Ionicons: 'Icon',
  }, 'GlobalRoomSessionLayer');
  const children = tree => tree.props.children.at(-1).props.children;
  const [expanded] = children(layer({ hasTopBanner: false }));
  effects.forEach(effect => effect());
  onNavigation();
  assert.equal(active.minimized, false);

  const topBar = RoomTopBar({ title: session.roomTitle, onMinimize: minimizeRoomSession });
  const button = topBar.props.children.props.children[1].props.children[0];
  assert.equal(button.props.children[1].props.children, 'Küçült');
  button.props.onPress();
  assert.equal(active.minimized, true);
  assert.ok(children(layer({ hasTopBanner: false }))[1]);

  route = { name: 'detail', key: 'profile-b' };
  onNavigation();
  const [hidden, pillWrap] = children(layer({ hasTopBanner: false }));
  assert.equal(hidden.props.pointerEvents, 'none');
  assert.equal(hidden.props.accessibilityElementsHidden, true);
  assert.equal(hidden.props.children.props.value, true);
  assert.equal(hidden.props.children.props.children.key, expanded.props.children.props.children.key);
  assert.equal(hidden.props.children.props.children.props.item, session.params);
  assert.equal(pillWrap.props.style[1].bottom, 98);
  pillWrap.props.children.props.onPress();
  const [restored, pill] = children(layer({ hasTopBanner: false }));
  assert.equal(restored.props.pointerEvents, 'auto');
  assert.equal(restored.props.children.props.children.type, liveRoom);
  assert.equal(restored.props.children.props.children.key, expanded.props.children.props.children.key);
  assert.equal(pill, null);

  route = { name: 'index', key: 'home' };
  onNavigation();
  assert.equal(active.minimized, true);
  assert.ok(children(layer({ hasTopBanner: false }))[1]);
});

test('approval opens the named room when realtime subscription is unavailable', async () => {
  const pending = {
    requestId: '73', roomId: session.roomId, status: 'pending',
    joinParams: { roomId: session.roomId, userId: 2, displayName: 'Deniz', isAnonim: 0 },
  };
  const effects = [];
  const writes = [];
  const requests = [];
  let stateIndex = 0;
  const { RoomSessionProvider } = load('app/src/context/RoomSessionContext.tsx', {
    react: {
      ...React, useMemo: factory => factory(), useCallback: callback => callback,
      useRef: current => ({ current }), useEffect: effect => effects.push(effect),
      useState: initial => [stateIndex++ === 1 ? pending : initial, () => {}],
    },
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      async removeItem() {},
      async setItem(key, value) { writes.push([key, JSON.parse(value)]); },
    } },
    '../lib/apiClient': { __esModule: true, default: {
      async get(url, { params }) {
        requests.push([url, params.request_id]);
        return { data: { status: 'approved' } };
      },
    } },
    '../services/ablyClient': { getAblyClient() { throw new Error('offline'); } },
    setInterval: () => 1, clearInterval() {},
  });
  RoomSessionProvider({});
  const cleanup = effects.at(-1)();
  await new Promise(resolve => setImmediate(resolve));
  cleanup();
  assert.deepEqual(requests, [['/rooms/room-42/join-request-status', '73']]);
  assert.equal(writes.length, 1);
  assert.equal(writes[0][1].minimized, false);
  assert.deepEqual(writes[0][1].params, pending.joinParams);
});

test('native modals belonging to the room are hidden while it is minimized', () => {
  const shown = [];
  const { default: Modal, ModalSuspendedContext } = load('app/components/AppModal.jsx', {
    './FeedbackHost': { __esModule: true, default: () => null },
    '../src/lib/feedback/store': { feedback: {} },
    '../src/lib/modalGate': { useModalGate: Boolean },
    'react-native': { Modal: props => { shown.push(props.visible); return null; }, View: 'div' },
  });
  for (const minimized of [false, true, false]) {
    renderToStaticMarkup(React.createElement(ModalSuspendedContext.Provider, { value: minimized },
      React.createElement(Modal, { visible: true })));
  }
  assert.deepEqual(shown, [true, false, true]);
});

test('room privacy notice appears once after the participant connects', () => {
  const file = 'app/components/LiveRoomExperience.tsx';
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let noticeEffect;
  function visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(source) === 'useEffect'
      && node.arguments[0]?.getText(source).includes('setPrivacyNotice(')) {
      noticeEffect = node.arguments[0].getText(source);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(noticeEffect);

  const context = {
    ConnectionState: { Connected: 'connected' },
    connectionState: 'connecting',
    isRoomAdmin: false,
    roomBootstrapReady: false,
    roomMinimized: false,
    notice: 'pending',
    setPrivacyNotice(update) { context.notice = update(context.notice); },
  };
  const update = (patch = {}) => {
    Object.assign(context, patch);
    vm.runInNewContext(`(${noticeEffect})()`, context);
    return context.notice;
  };
  assert.equal(update(), 'pending');
  assert.equal(update({ connectionState: 'connected' }), 'pending');
  assert.equal(update({ roomBootstrapReady: true, isRoomAdmin: true }), 'pending');
  assert.equal(update({ isRoomAdmin: false, roomMinimized: true }), 'pending');
  assert.equal(update({ roomMinimized: false }), 'visible');
  assert.equal(update({ connectionState: 'reconnecting' }), 'visible');
  assert.equal(update({ connectionState: 'connected' }), 'visible');
  assert.equal(update({ roomMinimized: true }), 'dismissed');
  assert.equal(update({ roomMinimized: false }), 'dismissed');
  assert.equal(update({ notice: 'dismissed', connectionState: 'reconnecting' }), 'dismissed');
  assert.equal(update({ connectionState: 'connected' }), 'dismissed');
});
