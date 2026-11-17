const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const React = require('react');
const RN = require('react-native-web');
const { createRenderer } = require('./helpers/feed-render.cjs');

function chatRenderer(messages, width = 390, isGroup = true, routeParams = {}) {
 let slot = 0;
 const frames = [], storyFrames = [];
 let r, Row, headerContent;
 const mocks = {
  react: { ...React, useState(initial) { const index = slot++; return [index === 5 ? messages : index === 23 ? false : typeof initial === 'function' ? initial() : initial, () => {}]; } },
  'expo-router': { router: { push: route => r.calls.push(route) }, useLocalSearchParams: () => ({ conversationId: '1', myUserId: '99', targetUserId: '2', isGroup: isGroup ? '1' : '0', ...routeParams }) },
  'react-native-safe-area-context': { SafeAreaView: RN.View, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
  'expo-image-picker': {},
  '../src/lib/safeNavigation': { useFocusEffect() {} },
  '../../modules/stories/viewer/StoryReplyCard': { __esModule: true, default: props => { storyFrames.push(props); return React.createElement(RN.Text, null, 'Hikâye yanıtı'); } },
  '../components/AppHeader': { __esModule: true, default: ({ centerContent }) => { headerContent = centerContent; return null; } },
  '../components/MenuBottomSheet': { __esModule: true, default: () => null },
  '../components/AppModal': { __esModule: true, default: () => null },
  '../components/SwipeDeleteMessage': { __esModule: true, default: ({ children }) => children },
  '../components/VoiceMessage': { VoiceMessage: () => null, VoiceRecorderButton: () => null },
  '../components/GroupMessageRow': { __esModule: true, default: props => { frames.push(props); return React.createElement(Row, props); } },
  '../src/lib/reportNavigation': {},
  '../src/services/conversationPins': {},
  '../src/lib/optimizeImageUpload': {},
  '../src/lib/blockedUsers': {},
  '../src/lib/queryClient': {},
  '../src/services/queryOptions': { queryKeys: {} },
  '../src/services/ablyClient': {},
  '../src/services/directMessages': { formatMessageTime: () => '12:00', formatLastSeenLabel: () => '', toAbsoluteMedia: value => r.load('app/src/lib/mediaUrl.js').resolveMediaUrl(value) },
 };
 r = createRenderer(width, 'Açık', mocks);
 Row = r.load('app/components/GroupMessageRow.jsx').default;
 const Screen = r.load('app/messages/chat.jsx').default;
 const html = renderToStaticMarkup(React.createElement(Screen));
 return { ...r, html, frames, storyFrames, headerContent };
}
const message = (id, senderId, senderUsername, extra = {}) => ({ id: String(id), senderId: String(senderId), senderName: 'Deniz Yılmaz', senderUsername, text: `Mesaj ${id}`, createdAt: `2026-11-05T12:00:0${id}Z`, ...extra });

test('group chat shows photos and unique usernames for multiple senders and links each profile', () => {
 const r = chatRenderer([
  message(1, 2, 'deniz1', { senderAvatar: 'https://example.test/deniz.jpg', senderRole: 'psychologist' }),
  message(2, 2, 'deniz1'),
  message(3, 3, 'deniz2'),
  message(4, 99, 'ben', { mine: true }),
 ]);
 assert.equal(r.frames[0].message.senderAvatar, 'https://example.test/deniz.jpg');
 assert.ok(r.html.includes('@deniz1'));
 assert.ok(r.html.includes('@deniz2'));
 assert.ok(!r.html.includes('@ben'));
 assert.ok(r.html.includes('DY'), 'no-photo sender has an initials avatar');
 assert.deepEqual(r.frames.map(frame => frame.enabled), [true, true, true, false]);
 assert.deepEqual(r.frames.map(frame => frame.marginTop), [12, 3, 12, 12]);
 const originalDismiss = RN.Keyboard.dismiss;
 RN.Keyboard.dismiss = () => {};
 try {
  r.interactions.find(action => action.accessibilityLabel === 'Deniz Yılmaz, @deniz1 profilini aç').onPress();
  r.interactions.find(action => action.accessibilityLabel === 'Deniz Yılmaz, @deniz2 profilini aç').onPress();
 } finally { RN.Keyboard.dismiss = originalDismiss; }
 assert.deepEqual(r.calls.map(route => route.params.id), ['2', '3']);
 assert.equal(r.calls[0].params.username, 'deniz1');
 assert.equal(r.calls[0].params.role, 'psychologist');
});

test('long names retain constrained sender rows at compact and larger widths', () => {
 for (const width of [320, 390, 768]) {
  const name = 'Çok Uzun Bir Adı Ve Birden Fazla Soyadı Olan Katılımcı';
  const r = chatRenderer([message(1, 2, 'benzersiz_kullanici_adi', { senderName: name })], width);
  assert.ok(r.html.includes(name));
  assert.ok(r.html.includes('@benzersiz_kullanici_adi'));
  const styles = r.styleSheets.find(sheet => sheet.identity && sheet.avatarButton);
  assert.equal(styles.row.flexDirection, 'row');
  assert.equal(styles.row.maxWidth, '92%');
  assert.equal(styles.avatarButton.flexShrink, 0);
  assert.equal(styles.content.minWidth, 0);
  assert.equal(styles.content.flexShrink, 1);
  const Row = r.load('app/components/GroupMessageRow.jsx').default;
  const tree = Row({ enabled: true, message: { senderName: name, senderId: '2' } });
  const findName = node => {
   if (!node || typeof node !== 'object') return null;
   if (Array.isArray(node)) return node.map(findName).find(Boolean);
   return node.props?.children === name ? node : findName(node.props?.children);
  };
  assert.equal(findName(tree).props.numberOfLines, 1);
  assert.equal(findName(tree).props.ellipsizeMode, 'tail');
 }
});

test('direct chats and deleted group messages keep their existing presentation', () => {
 const direct = chatRenderer([message(1, 2, 'deniz1')], 390, false);
 assert.ok(!direct.html.includes('@deniz1'));
 assert.equal(direct.frames[0].enabled, false);
 const deleted = chatRenderer([message(1, 2, 'deniz1', { isDeleted: true })]);
 assert.ok(deleted.html.includes('Bu mesaj silindi'));
 assert.equal(deleted.frames[0].enabled, false);
});

test('direct chat from a profile displays its avatar in the header with an initials fallback', () => {
 const r = chatRenderer([], 390, false, {
  conversationId: '', targetName: 'Deniz Yılmaz', targetAvatar: 'profiles/deniz.jpg',
 });
 const Avatar = r.load('app/components/AvatarWithFallback.jsx').default;
 const avatarWrap = r.headerContent.props.children[0];
 const avatar = React.Children.toArray(avatarWrap.props.children).find(node => node.type === Avatar);
 assert.equal(avatar.props.uri, 'https://example.test/storage/profiles/deniz.jpg');
 assert.equal(avatar.props.label, 'DY');
});

test('sender identity supports API, realtime and normalized message fields', () => {
 const r = createRenderer();
 const identity = r.load('app/src/lib/messageAvatar.js');
 const raw = { user_id: 2, user: { name: 'Deniz', username: '@deniz2', role: 'psychologist', profile_image: 'photos/current.jpg' } };
 const normalized = identity.messageSenderIdentity(raw);
 assert.equal(normalized.senderId, '2');
 assert.equal(normalized.senderUsername, 'deniz2');
 assert.equal(normalized.senderRole, 'psychologist');
 assert.ok(normalized.senderAvatar.endsWith('/storage/photos/current.jpg'));
 assert.deepEqual(identity.messageSenderIdentity(normalized), normalized);
 assert.equal(identity.sameMessageSender(raw, normalized), true);
 assert.equal(identity.sameMessageSender(raw, { user_id: 3 }), false);
 assert.equal(identity.sameMessageSender({}, {}), false);
 assert.equal(identity.messageSenderProfileRoute({}), null);
});

test('sender avatar displays the supplied photo and falls back when missing or broken', () => {
 let failed = false;
 const r = createRenderer(390, 'Açık', {
  react: { ...React, useState: () => [failed, next => { failed = next; }], useEffect() {}, useMemo: fn => fn() },
 });
 const Avatar = r.load('app/components/AvatarWithFallback.jsx').default;
 const props = { uri: 'https://example.test/person.jpg', label: 'Deniz Yılmaz', style: { width: 36, height: 36 } };
 const photo = Avatar(props);
 assert.equal(photo.type, RN.Image);
 assert.equal(photo.props.source.uri, props.uri);
 photo.props.onError();
 assert.equal(Avatar(props).type, RN.View);
 assert.equal(Avatar(props).props.children.props.children, 'DY');
 failed = false;
 assert.equal(Avatar({ ...props, uri: null }).props.children.props.children, 'DY');
});

test('direct Story replies show a card and the reply body, with the correct owner on each side', () => {
 const r=chatRenderer([
  message(1,99,'ben',{mine:true,text:'Hikâyene yanıt · #21\nÇok güzel!'}),
  message(2,2,'deniz',{text:'Hikâyene yanıt · #31\nTeşekkürler\nİkinci satır'}),
  message(3,2,'deniz',{text:'Normal mesaj #21'}),
 ],390,false);
 assert.deepEqual(r.storyFrames.map(p=>[p.storyId,p.storyOwnerId,p.viewerId,p.mine]),[[21,2,99,true],[31,99,99,false]]);
 assert.ok(r.html.includes('Çok güzel!'));assert.ok(r.html.includes('İkinci satır'));assert.ok(r.html.includes('Normal mesaj #21'));
 assert.ok(!r.html.includes('Hikâyene yanıt · #'));
});
test('deleted replies and group text cannot expose a Story preview', () => {
 const deleted=chatRenderer([message(1,2,'deniz',{text:'Hikâyene yanıt · #21\ngizli',isDeleted:true})],390,false);
 assert.equal(deleted.storyFrames.length,0);assert.ok(!deleted.html.includes('gizli'));
 const group=chatRenderer([message(1,2,'deniz',{text:'Hikâyene yanıt · #21\nnormal grup metni'})]);assert.equal(group.storyFrames.length,0);
});
