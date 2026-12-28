const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

const { outputText } = ts.transpileModule(
  fs.readFileSync('app/src/services/pushNotifications.js', 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } }
);

function loadPushService(getExpoPushTokenAsync, register = async () => {}, platform = "ios") {
  const opened = [];
  const storage = new Map([['push_device_id', 'test-device']]);
  const registrations = [];
  const mocks = {
    './accountSessions': { getAccountRevision: () => 0, isCurrentAccountRevision: revision => revision === 0 },
    '../lib/storyNotification': { isStoryNotification: () => false },
    '../lib/postNotification': require('../app/src/lib/postNotification.js'),
    '../lib/roomNotification': require('../app/src/lib/roomNotification.js'),
    '../lib/notificationWebPage': require('../app/src/lib/notificationWebPage.js'),
    'expo-notifications': {
      AndroidImportance: { MAX: 5 },
      setNotificationHandler() {},
      getExpoPushTokenAsync
    },
    'expo-constants': { __esModule: true, default: { easConfig: { projectId: 'test-project' } } },
    'react-native': { Platform: { OS: platform }, Linking: { openURL: async url => { opened.push(url); } } },
    '@react-native-async-storage/async-storage': {
      __esModule: true,
      default: {
        getItem: async key => storage.get(key),
        setItem: async (key, value) => storage.set(key, value)
      }
    },
    '../lib/apiClient': {
      __esModule: true,
      default: {
        post: async (path, body) => {
          assert.equal(path, '/devices/register');
          registrations.push(body);
          await register(body);
        },
        put: async () => ({})
      }
    }
  };
  const service = {};
  new Function('require', 'exports', 'console', outputText)(
    name => mocks[name] ?? {}, service, { log() {} }
  );
  return { service, storage, registrations, opened };
}

test('the Expo transport converts the full native token during rotation', async () => {
  const devicePushToken = { type: 'android', data: 'new-raw-fcm-token' };
  const { service, storage, registrations } = loadPushService(async options => {
    assert.deepEqual(options, { projectId: 'test-project', devicePushToken });
    return { data: 'ExpoPushToken[updated]' };
  });

  await service.sendPushTokenToBackend(devicePushToken.data);
  await service.refreshPushToken(devicePushToken);
  assert.deepEqual(registrations.map(body => body.expo_push_token), ['ExpoPushToken[updated]']);
  assert.equal(storage.get('expo_push_token'), 'ExpoPushToken[updated]');
});

test('a rotation during another registration is synced after the pending request', async () => {
  let finishFirst;
  const firstRequest = new Promise(resolve => { finishFirst = resolve; });
  let notifyStarted;
  const started = new Promise(resolve => { notifyStarted = resolve; });
  const { service, registrations } = loadPushService(
    async () => ({ data: 'ExpoPushToken[new]' }),
    async body => {
      if (body.expo_push_token === 'ExpoPushToken[old]') {
        notifyStarted();
        await firstRequest;
      }
    }
  );

  const initial = service.sendPushTokenToBackend('ExpoPushToken[old]');
  await started;
  const rotation = service.refreshPushToken({ type: 'android', data: 'raw-fcm' });
  await new Promise(setImmediate);
  assert.equal(registrations.length, 1);
  finishFirst();
  await Promise.all([initial, rotation]);
  assert.deepEqual(registrations.map(body => body.expo_push_token), [
    'ExpoPushToken[old]', 'ExpoPushToken[new]'
  ]);
});

test('a failed Expo conversion keeps the saved token and a later event can retry', async () => {
  let fail = true;
  const { service, storage, registrations } = loadPushService(async () => {
    if (fail) throw new Error('network unavailable');
    return { data: 'ExponentPushToken[recovered]' };
  });
  storage.set('expo_push_token', 'ExpoPushToken[previous]');
  const devicePushToken = { type: 'android', data: 'raw-fcm' };

  await service.refreshPushToken(devicePushToken);
  assert.equal(storage.get('expo_push_token'), 'ExpoPushToken[previous]');
  assert.equal(registrations.length, 0);

  fail = false;
  await service.refreshPushToken(devicePushToken);
  assert.equal(registrations[0].expo_push_token, 'ExponentPushToken[recovered]');
});

test('Android registers native Firebase tokens and updates them on rotation', async () => {
  const { service, storage, registrations } = loadPushService(
    async () => assert.fail('Expo must not be used for configured Firebase'),
    async () => {}, 'android'
  );
  await service.refreshPushToken({ type: 'android', data: 'firebase:old' });
  await service.refreshPushToken({ type: 'android', data: 'firebase:new' });
  assert.deepEqual(registrations.map(body => body.fcm_push_token), ['firebase:old', 'firebase:new']);
  assert.ok(registrations.every(body => body.expo_push_token === undefined));
  assert.equal(storage.get('expo_push_token'), 'fcm:firebase:new');
});

test('Android keeps Expo delivery while the server does not support FCM', async () => {
  const { service, storage, registrations } = loadPushService(
    async ({ devicePushToken }) => {
      assert.deepEqual(devicePushToken, { type: 'android', data: 'firebase:current' });
      return { data: 'ExpoPushToken[fallback]' };
    },
    async body => {
      if (body.fcm_push_token) throw { response: { status: 422 } };
    }, 'android'
  );
  await service.refreshPushToken({ type: 'android', data: 'firebase:current' });
  assert.equal(registrations[0].fcm_push_token, 'firebase:current');
  assert.equal(registrations[1].expo_push_token, 'ExpoPushToken[fallback]');
  assert.equal(storage.get('expo_push_token'), 'ExpoPushToken[fallback]');
});

test('a refused Firebase token is tried once per launch, a new one is tried again', async () => {
  const { service, registrations } = loadPushService(
    async ({ devicePushToken }) => ({ data: `ExpoPushToken[${devicePushToken.data}]` }),
    async body => {
      if (body.fcm_push_token) throw { response: { status: 409 } };
    }, 'android'
  );
  await service.refreshPushToken({ type: 'android', data: 'one' });
  await service.refreshPushToken({ type: 'android', data: 'one' });
  assert.deepEqual(registrations.map(body => body.fcm_push_token || body.expo_push_token), ['one', 'ExpoPushToken[one]']);
  await service.refreshPushToken({ type: 'android', data: 'two' });
  assert.deepEqual(registrations.slice(2).map(body => body.fcm_push_token || body.expo_push_token), ['two', 'ExpoPushToken[two]']);
});

test('normal notification taps reach their screen without an action error', async () => {
  const { service } = loadPushService(async () => {});
  const response = { notification: { request: { content: { data: { screen_path: '/rooms' } } } } };
  assert.equal(await service.handleNotificationResponseAction(response), false);
  assert.deepEqual(service.getRouteFromNotification(response), { pathname: '/rooms' });
});

test('tapping the group-room-started push opens its detail without auto-joining', async () => {
  const { service } = loadPushService(async () => {});
  const response = { notification: { request: { content: { data: { type: 'room_started', room_id: 'live-room-42' } } } } };
  assert.equal(await service.handleNotificationResponseAction(response), false);
  assert.deepEqual(service.getRouteFromNotification(response), {
    pathname: '/rooms/live-room-42',
    params: { id: 'live-room-42' },
  });
});

test('planned, opened and starting-soon announcements open that group chat page', async () => {
  const { service } = loadPushService(async () => {});
  for (const type of ['room_planned', 'room_opened', 'room_starting_soon']) {
    const data = { type, room_id: 'room-42', room_title: 'Sohbet', room_url: 'https://duyona.com/room/room-42' };
    const response = { notification: { request: { content: { data } } } };
    assert.equal(await service.handleNotificationResponseAction(response), false);
    assert.deepEqual(service.getRouteFromNotification(response), { pathname: '/rooms/room-42', params: { id: 'room-42' } });
  }
});

test('an approval push keeps the request id on the room route', () => {
  const { service } = loadPushService(async () => {});
  const response = { notification: { request: { content: { data: {
    type: 'room_join_request_approved', room_id: 'room-42', request_id: '73',
  } } } } };
  assert.deepEqual(service.getRouteFromNotification(response), {
    pathname: '/rooms/room-42',
    params: { id: 'room-42', approvalRequestId: '73' },
  });
});

test('follow pushes open the request list or the profile of the person involved', () => {
  const { service } = loadPushService(async () => {});
  const route = data => service.getRouteFromNotification({ notification: { request: { content: { data } } } });
  assert.deepEqual(route({ type: 'follow_request', follower_id: 7, follow_id: 1 }), { pathname: '/profile/follow-requests' });
  for (const data of [{ type: 'follow_accepted', follower_id: 7 }, { type: 'follow_request_accepted', followed_id: 7, follow_id: 1 }]) {
    assert.equal(route(data).pathname, '/appointment/detail');
    assert.equal(route(data).params.id, '7');
  }
});

test('appointment pushes open the appointments page instead of the site home page', async () => {
  const { service, opened } = loadPushService(async () => {});
  const tap = data => service.handleNotificationResponseAction({ notification: { request: { content: { data } } } });
  const page = 'https://duyona.com/?git=randevularim';
  const types = ['appointment_created', 'appointment_cancelled', 'appointment_rescheduled', 'appointment_reminder', 'appointment_complete_request', 'appointment_complete_confirmed', 'appointment_rating_received'];
  for (const type of types) {
    for (const web_url of ['https://duyona.com/', 'https://www.duyona.com', undefined]) {
      assert.equal(await tap({ type, appointment_id: 5, ...(web_url ? { web_url } : {}) }), true);
      assert.equal(opened.at(-1), page, `${type} ${web_url}`);
    }
  }
  await tap({ type: 'appointment_participant_joined', web_url: 'https://duyona.com/' });
  assert.equal(opened.at(-1), 'https://duyona.com/?git=seans');
  // Sunucunun verdigi ozel adresler ve randevu disi bildirimler degismez; yabanci adres acilmaz.
  await tap({ type: 'appointment_created', web_url: 'https://duyona.com/psikologlar' });
  assert.equal(opened.at(-1), 'https://duyona.com/psikologlar');
  await tap({ type: 'announcement', web_url: 'https://duyona.com/' });
  assert.equal(opened.at(-1), 'https://duyona.com/');
  await tap({ type: 'appointment_created', web_url: 'https://duyona.com.kotu.example/' });
  assert.equal(opened.at(-1), page);
  const count = opened.length;
  assert.equal(await tap({ type: 'room_started', web_url: 'https://kotu.example/' }), false);
  assert.equal(opened.length, count);
});

test('the evening mood push opens the mood page whatever its text is', () => {
  const { service } = loadPushService(async () => {});
  for (const title of ['Günün nasıl geçti?', 'Küren seni bekliyor']) {
    assert.deepEqual(service.getRouteFromNotification({ notification: { request: { content: { title, data: { type: 'mood_daily_reminder', date: '2026-12-28' } } } } }), { pathname: '/profile/mood-history' });
  }
});

test('a repost push follows social preferences and opens the original post', async () => {
  const { service, storage } = loadPushService(async () => {});
  const notification = { request: { content: { data: { type: 'post_repost', post_id: 42, actor_id: 7 } } } };
  assert.deepEqual(service.getRouteFromNotification({ notification }), {
    pathname: '/post/detail',
    params: { id: '42' },
  });
  assert.equal(await service.shouldPresentInAppNotification(notification), true);
  storage.set(service.NOTIFICATION_SETTINGS_KEY, JSON.stringify({ social: false }));
  assert.equal(await service.shouldPresentInAppNotification(notification), false);
});
