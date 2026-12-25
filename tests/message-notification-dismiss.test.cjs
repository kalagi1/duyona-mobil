const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

const { outputText } = ts.transpileModule(
  fs.readFileSync('app/src/services/pushNotifications.js', 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } }
);

const foreign = (id, title) => ({ request: { identifier: `expo-notifications://foreign_notifications?tag=FCM-Notification%3A${id}&id=0`, content: { title, data: { 'android.title': title } } } });
const own = (id, conversation, title = 'x') => ({ request: { identifier: id, content: { title, data: { conversation_id: conversation } } } });

async function dismissed(presented, ...args) {
  const ids = [];
  const mocks = {
    'expo-notifications': {
      AndroidImportance: {}, setNotificationHandler() {},
      getPresentedNotificationsAsync: async () => presented,
      dismissNotificationAsync: async id => { ids.push(id); }
    },
    'react-native': { Platform: { OS: 'android' } }
  };
  const service = {};
  new Function('require', 'exports', outputText)(name => mocks[name] ?? {}, service);
  await service.dismissConversationNotifications(...args);
  return ids;
}

test('numarasi olan bildirimlerden yalnizca bu sohbetinkiler silinir', async () => {
  assert.deepEqual(await dismissed([own('a', 7), own('b', 8, 'Ayşe sana mesaj gönderdi')], '7', { name: 'Ayşe' }), ['a']);
});

test('Android sisteminin gosterdigi mesaj bildirimleri gonderen adindan bulunur', async () => {
  const list = [foreign(1, 'Ayşe sana mesaj gönderdi'), foreign(2, 'Ayşe sana mesaj gönderdi'), foreign(3, 'Ali sana mesaj gönderdi'), foreign(4, 'Ayşe seni takip etti')];
  assert.deepEqual(await dismissed(list, '7', { name: 'Ayşe' }), [list[0], list[1]].map(n => n.request.identifier));
});

test('grup bildirimi grup adindan bulunur, ad yoksa hicbir sey silinmez', async () => {
  const list = [foreign(1, 'Uyku Grubu'), foreign(2, 'Uyku Grubu sana mesaj gönderdi'), foreign(3, '')];
  assert.deepEqual(await dismissed(list, '7', { name: 'Uyku Grubu', isGroup: true }), [list[0].request.identifier]);
  assert.deepEqual(await dismissed(list, '7'), []);
});

test('sohbet numarasi belliyken kullanici bilgisi alinamazsa sohbet kapanmaz', () => {
  const source = fs.readFileSync('app/messages/chat.jsx', 'utf8');
  const start = source.indexOf('const ensureConversation');
  const body = source.slice(source.indexOf('} catch {', start), source.indexOf('ensureConversation();', start));
  assert.ok(body.indexOf('setUserRetry') > 0 && body.indexOf('setUserRetry') < body.indexOf('goBackSafe()'));
  assert.match(body, /if \(mounted && conversationId\)[\s\S]*?return;/);
});
