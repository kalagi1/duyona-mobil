const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const React = require('react');
const ts = require('typescript');
const { createRenderer } = require('./helpers/feed-render.cjs');

const source = ts.createSourceFile('LiveRoomExperience.tsx',
  fs.readFileSync('app/components/LiveRoomExperience.tsx', 'utf8'),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function loadFunction(name, context = {}) {
  let initializer;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) {
      initializer = node.initializer;
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(initializer);
  const code = ts.transpileModule(`(${initializer.getText(source)})`, {
    compilerOptions: { jsx: ts.JsxEmit.React },
  }).outputText;
  return vm.runInNewContext(code, context);
}

const SHADOW_GHOST_ICON = 42;
const isAnonymousRoomRequest = loadFunction('isAnonymousRoomRequest');

test('the join-request banner uses the ghost before looking up an anonymous requester’s photo', async () => {
  const lookups = [];
  const resolveAvatar = loadFunction('resolveJoinRequestAvatar', {
    SHADOW_GHOST_ICON,
    isAnonymousRoomRequest,
    getJoinRequestAvatar: request => { lookups.push(request); return request.profile_image; },
  });
  for (const flag of [{ is_anonymous: true }, { isAnonim: 1 }, { is_anonim: '1' }]) {
    assert.equal(await resolveAvatar({ ...flag, profile_image: 'profile.jpg' }), SHADOW_GHOST_ICON);
  }
  assert.deepEqual(lookups, []);
  assert.equal(await resolveAvatar({ is_anonymous: '0', profile_image: 'profile.jpg' }), 'profile.jpg');
  assert.equal(lookups.length, 1);
});

test('only anonymous join requests use the smaller avatar in the request list', () => {
  const styles = { avatarMic: 'default', avatarMicImage: 'default-image', requestGhostAvatar: 'compact', requestGhostImage: 'compact-image' };
  const RequestAvatar = loadFunction('RequestAvatar', {
    React, styles, SHADOW_GHOST_ICON, isAnonymousRoomRequest,
    View: 'view', Image: 'image', Text: 'text', normalizeList: value => value, toAbsoluteMedia: value => value,
  });
  const anonymous = RequestAvatar({ request: { is_anonymous: true }, compactAnonymous: true });
  assert.equal(anonymous.props.style[1], 'compact');
  assert.equal(anonymous.props.children.props.style, 'compact-image');
  assert.equal(anonymous.props.children.props.source, SHADOW_GHOST_ICON);
  const named = RequestAvatar({ request: { profile_image: 'profile.jpg' }, compactAnonymous: true });
  assert.equal(named.props.children.props.style, 'default-image');
  assert.equal(named.props.children.props.source.uri, 'profile.jpg');
  const mic = RequestAvatar({ request: { is_anonymous: true } });
  assert.equal(mic.props.children.props.style, 'default-image');
});

test('self, tracked guests, and presence-only guests use the ghost instead of a cached profile photo', () => {
  const roomParticipant = createRenderer().load('app/src/lib/roomParticipant.js');
  const TrackCard = loadFunction('TrackCard', {
    React, SHADOW_GHOST_ICON, ...roomParticipant,
    Animated: { Value: class {} },
    useState: value => [value, () => {}],
    useRef: current => ({ current }),
    useEffect() {},
    isTrackReference: item => Boolean(item?.participant),
    useParticipantVoice: () => ({ micEnabled: false, speaking: false }),
    styles: { participantGhostBackground: 'orange', participantGhostIcon: 'ghost', participantGhostIconInset: 'inset-ghost' },
    View: 'view', TouchableOpacity: 'button', Image: 'image', Text: 'text',
    PremiumBadge: 'badge', toAbsoluteMedia: value => value,
  });
  const photo = { name: 'Deniz', profile_image: 'profile.jpg' };
  for (const props of [
    { item: photo, displayName: 'Sen', anonymousAvatar: true, highlightSelf: true },
    { item: { participant: { name: 'Rumuz' } }, displayUser: photo },
    { item: { ...photo, is_anonim: '1' } },
    { item: photo, displayParticipant: { metadata: '{"is_anonymous":true}' } },
    { item: photo, displayParticipant: { metadata: '{"is_anonymous":false}' }, anonymousAvatar: true },
  ]) {
    const card = TrackCard({ ...props, avatarUrl: 'profile.jpg' });
    const button = card.props.children[0].props.children[1].props.children;
    assert.equal(button.props.accessibilityLabel, props.highlightSelf ? 'Sen' : 'Rumuz');
    assert.ok(button.props.style.includes('orange'));
    assert.equal(button.props.children.props.source, SHADOW_GHOST_ICON);
    assert.equal(button.props.children.props.style, 'ghost');
    assert.equal(button.props.children.props.resizeMode, 'contain');
  }
  for (const item of [{ ...photo, is_anonim: '1' }, { participant: { name: 'Rumuz' } }]) {
    const compact = TrackCard({ item, insetAnonymousAvatar: true });
    const image = compact.props.children[0].props.children[1].props.children.props.children;
    assert.equal(image.props.style, 'inset-ghost');
    assert.equal(image.props.resizeMode, 'contain');
  }
  const named = TrackCard({ item: photo, displayName: 'Deniz', insetAnonymousAvatar: true });
  const namedButton = named.props.children[0].props.children[1].props.children;
  assert.equal(namedButton.props.children.props.source.uri, 'profile.jpg');
  assert.equal(roomParticipant.isAnonymousRoomParticipant(
    { name: 'Deniz', metadata: '{"is_anonymous":false}' },
    { ...photo, is_anonymous: true },
  ), false);
  assert.equal(roomParticipant.getRoomParticipantProfile({
    name: 'Deniz', identity: '1', metadata: '{"is_anonymous":false}', anonymousAvatar: true,
  }), null);
  assert.equal(roomParticipant.getRoomParticipantProfile({ name: 'Rumuz', identity: '1' }), null);
});
