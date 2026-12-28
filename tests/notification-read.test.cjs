const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const { outputText } = ts.transpileModule(fs.readFileSync('app/src/services/notificationSync.js', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});

function setup({ get, post }) {
  const module = { exports: {} };
  const dependencies = {
    '../lib/apiClient': { get, post },
    '../lib/queryClient': { queryClient: { removeQueries() {}, invalidateQueries() {}, setQueryData() {} } },
    './ablyClient': { getAblyClient: () => ({ channels: { get: () => ({ subscribe() {}, unsubscribe() {} }) } }) },
    'react-native': { AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    '../lib/storyNotification': {},
  };
  vm.runInThisContext('(function(require,module,exports,setInterval,clearInterval){' + outputText + '\n})')(
    name => dependencies[name], module, module.exports, () => 1, () => {},
  );
  module.exports.setNotificationOwner(7);
  return module.exports;
}

test('confirmed visible notifications refresh the orange indicator past a stale request', async () => {
  let releaseOldCount;
  let reads = 0;
  const posted = [];
  const sync = setup({
    get(path) {
      if (path === '/notifications') return Promise.resolve({ data: [] });
      if (++reads === 1) return new Promise(resolve => { releaseOldCount = resolve; });
      return Promise.resolve({ data: { owner_id: 7, unread_count: 1 } });
    },
    post: async path => {
      posted.push(path);
      if (path === '/notifications/3/read') throw new Error('offline');
    },
  });
  assert.deepEqual(await sync.markVisibleNotificationsRead(['2', '3']), ['2']);
  assert.deepEqual(posted, ['/notifications/2/read', '/notifications/3/read']);
  assert.equal(reads, 1);
  releaseOldCount({ data: { owner_id: 7, unread_count: 2 } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reads, 2);
  assert.equal(sync.notificationSnapshot().unreadCount, 1);
});

test('marking all notifications read clears the shared badge', async () => {
  let unread = 25;
  const sync = setup({
    get: async path => ({ data: path === '/notifications' ? [] : { owner_id: 7, unread_count: unread } }),
    post: async path => { assert.equal(path, '/notifications/read-all'); unread = 0; },
  });
  await sync.refreshNotifications();
  assert.equal(sync.notificationSnapshot().unreadCount, 25);
  assert.equal(await sync.markAllNotificationsRead(), true);
  assert.equal(sync.notificationSnapshot().unreadCount, 0);
});

function getNotificationScreenExpression(name) {
  const source = ts.createSourceFile('notifications.jsx', fs.readFileSync('app/notifications/index.jsx', 'utf8'),
    ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  let expression;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name && node.initializer) {
      expression = node.initializer.getText(source);
    }
    if (ts.isFunctionDeclaration(node) && node.name?.getText(source) === name) {
      expression = `(${node.getText(source)})`;
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(expression);
  return expression;
}

test('legacy approval notices are filtered from the cached notification list', () => {
  const context = vm.createContext({ isStoryNotification: () => false });
  for (const name of ['PSYCHOLOGY_TYPES', 'HIDDEN_NOTIFICATION_TYPES', 'NOTIFICATIONS_MAX_KEPT',
    'getNotificationTitleText', 'getNotificationBodyText']) {
    context[name] = vm.runInContext(getNotificationScreenExpression(name), context);
  }
  const normalize = vm.runInContext(getNotificationScreenExpression('normalizeNotifications'), context);
  const started = { data: { type: 'room_started' } };
  const approval = { data: { type: 'room_join_request_approved' } };
  assert.deepEqual([...normalize([approval, started])], [started]);
});

test('room notification badges follow the confirmed live list and disappear when a room closes', () => {
  const { isRoomEnded } = require('../app/src/lib/roomDiscovery.js');
  const liveRoomIdsExpression = getNotificationScreenExpression('liveRoomIds');
  const getLiveIds = query => vm.runInNewContext(liveRoomIdsExpression, {
    useMemo: calculate => calculate(),
    shouldCheckLiveRooms: true,
    liveRooms: query,
    isRoomEnded,
  });
  const getLiveNotificationRoomId = vm.runInNewContext(getNotificationScreenExpression('getLiveNotificationRoomId'));
  const getChip = vm.runInNewContext(getNotificationScreenExpression('getNotificationStatusChip'), { getLiveNotificationRoomId });
  const room = { room_id: 'room-42', is_ended: false };
  const live = { isSuccess: true, isFetchedAfterMount: true, data: [room] };

  for (const type of ['room_started', 'room_category_opened']) {
    const notification = { data: { type, room_id: room.room_id } };
    assert.equal(getChip(notification, getLiveIds(live)).label, 'CANLI');
    assert.equal(getChip(notification, getLiveIds({ ...live, data: [] })), null);
    assert.equal(getChip(notification, getLiveIds({ ...live, data: [{ ...room, is_ended: true }] })), null);
    assert.equal(getChip(notification, getLiveIds({ ...live, isFetchedAfterMount: false })), null);
    assert.equal(getChip(notification, getLiveIds({ ...live, isSuccess: false })), null);
  }
  assert.equal(getChip({ data: { type: 'room_reminder', room_id: room.room_id } }, getLiveIds(live)).label, 'YAKLAŞAN');
});

test('a room-started notification in the list opens the room detail without auto-joining', async () => {
  const opened = [], read = [], seen = new Set();
  const press = vm.runInNewContext(getNotificationScreenExpression('handleNotificationPress'), {
    router: { push: route => opened.push(route) },
    seenRef: { current: seen },
    markNotificationRead: async id => read.push(id),
    setNotifications() {},
    applyReadState() {},
    isStoryNotification: () => false,
    getRoomJoinApprovalRoute: () => null,
    notificationWebPage: require('../app/src/lib/notificationWebPage.js').notificationWebPage,
    getPostNotificationRoute: () => null,
  });

  await press({ id: 4, is_read: false, data: { type: 'room_started', room_id: 'live-room-42', actor_id: 8 } });
  assert.deepEqual(read, [4]);
  assert.ok(seen.has('4'));
  assert.equal(opened[0].pathname, '/rooms/live-room-42');
  assert.equal(opened[0].params?.autoJoin, undefined);
});

test('an approval notification in the list opens the room with its approval request id', async () => {
  const { getRoomJoinApprovalRoute } = require('../app/src/lib/roomNotification.js');
  const opened = [];
  const press = vm.runInNewContext(getNotificationScreenExpression('handleNotificationPress'), {
    router: { push: route => opened.push(route) },
    isStoryNotification: () => false,
    getRoomJoinApprovalRoute,
  });
  await press({ is_read: true, data: { type: 'room_join_request_approved', room_id: 'room-42', request_id: 73 } });
  assert.equal(opened[0].pathname, '/rooms/room-42');
  assert.equal(opened[0].params.approvalRequestId, '73');
});

test('a comment notification opens the actor from the avatar and the comment from the card', async () => {
  const React = require('react');
  const { getNotificationActor } = require('../app/src/lib/notificationActor.js');
  const { getPostNotificationRoute } = require('../app/src/lib/postNotification.js');
  const { isAnonymousRoomJoinNotification } = require('../app/src/lib/roomNotification.js');
  const opened = [];
  const context = vm.createContext({
    React,
    TouchableOpacity: 'Touch',
    View: 'View',
    Text: 'Text',
    Image: 'Image',
    SHADOW_GHOST_ICON: 42,
    NotificationAvatar: 'Avatar',
    Ionicons: 'Icon',
    styles: { anonymousJoinAvatar: 'orange-avatar' },
    router: { push: route => opened.push(route) },
    getNotificationActor,
    getPostNotificationRoute,
    isAnonymousRoomJoinNotification,
    getRoomJoinApprovalRoute: () => null,
    isStoryNotification: () => false,
    getNotificationIcon: () => 'chatbubble',
    getNotificationTitleText: () => 'Ada yorum yaptı',
    getNotificationTone: () => ({}),
    ...Object.fromEntries(['getNotificationBodyText', 'getInitialsLabel', 'getMetaLine', 'getNotificationStatusChip',
      'getNotificationSecondaryBadge', 'formatRelativeTime'].map(name => [name, () => null])),
    liveRoomIds: new Set(),
    followActionBusyId: null,
    roomReminderBusyId: null,
  });
  for (const name of ['openActorProfile', 'handleNotificationPress']) {
    context[name] = vm.runInContext(getNotificationScreenExpression(name), context);
  }
  const { outputText } = ts.transpileModule('(' + getNotificationScreenExpression('renderNotificationCard') + ')', {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  });
  const render = vm.runInContext(outputText, context);
  const item = { id: 4, is_read: true, data: { type: 'post_comment', post_id: 23, comment_id: 11,
    sender: { id: 8, name: 'Ada' } } };
  const card = render(item);
  const avatar = React.Children.toArray(React.Children.toArray(card.props.children)[0].props.children)[0];
  assert.equal(avatar.props.accessibilityLabel, 'Ada profilini aç');
  let stopped = 0;
  avatar.props.onPress({ stopPropagation: () => stopped++ });
  assert.equal(stopped, 1);
  assert.equal(opened.length, 1);
  assert.equal(opened[0].pathname, '/appointment/detail');
  assert.equal(opened[0].params.id, '8');
  await card.props.onPress();
  assert.equal(opened[1].pathname, '/post/detail');
  assert.equal(opened[1].params.comment_id, '11');

  const leading = notification => React.Children.toArray(React.Children.toArray(render(notification).props.children)[0].props.children)[0];
  const guest = { id: 5, data: { type: 'room_join_request', is_anonymous: true, actor_id: 8 } };
  const ghost = leading(guest);
  assert.ok(ghost.props.style.includes('orange-avatar'));
  assert.equal(ghost.props.children.props.source, 42);
  assert.equal(ghost.props.children.props.resizeMode, 'contain');
  assert.equal(ghost.props.onPress, undefined);
  assert.equal(leading({ ...guest, data: { ...guest.data, is_anonymous: false } }).type, 'Touch');
  assert.equal(leading({ ...guest, data: { ...guest.data, type: 'room_join_request_rejected' } }).type, 'Touch');
});

test('removing a follower calls the current account endpoint and updates its cached followers', async () => {
  const requests = [], invalidated = [], toasts = [];
  let followers = [{ id: 12 }, { id: 13 }];
  let currentOwner = 7;
  const removeFollower = vm.runInNewContext(getNotificationScreenExpression('handleRemoveFollower'), {
    snapshot: { ownerId: 7 },
    notificationSnapshot: () => ({ ownerId: currentOwner }),
    menuFollowerId: '12',
    removingFollowerRef: { current: false },
    setMenuNotificationId() {},
    apiClient: { delete: async url => { requests.push(url); } },
    queryKeys: { followers: id => ['users', String(id), 'followers'], profile: () => ['profile'] },
    queryClient: {
      setQueryData: (_key, update) => { followers = update(followers); },
      invalidateQueries: ({ queryKey }) => { invalidated.push(queryKey); },
    },
    showToast: text => { toasts.push(text); },
  });
  currentOwner = 8;
  await removeFollower();
  assert.deepEqual(requests, []);
  currentOwner = 7;
  await Promise.all([removeFollower(), removeFollower()]);
  assert.deepEqual(requests, ['/users/7/followers/12']);
  assert.deepEqual(followers, [{ id: 13 }]);
  assert.deepEqual(invalidated, [['users', '7', 'followers'], ['profile']]);
  assert.deepEqual(toasts, ['Takipçi çıkarıldı']);
});
