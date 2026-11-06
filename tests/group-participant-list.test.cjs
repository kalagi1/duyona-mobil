const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const RN = require('react-native-web');
const { createRenderer } = require('./helpers/feed-render.cjs');

function groupScreen(count, canManage) {
  const members = Array.from({ length: count }, (_, index) => ({
    id: index + 1, name: `Katılımcı ${index + 1}`, username: `uye${index + 1}`,
    profile_image: `https://example.test/member-${index + 1}.jpg`, is_admin: index === 0,
  }));
  const group = { id: 99, name: 'Test grubu', members, can_manage_members: canManage };
  let slot = 0;
  const routes = [], alerts = [], removals = [];
  const state = [group];
  const r = createRenderer(390, 'Açık', {
    react: { ...React,
      useState(initial) { const index = slot++; if (!(index in state)) state[index] = initial; return [state[index], next => { state[index] = typeof next === 'function' ? next(state[index]) : next; }]; },
      useRef: value => ({ current: value }), useEffect() {},
    },
    'react-native': { ...RN, Platform: { OS: 'ios', select: options => options.ios }, ScrollView: 'ScrollView' },
    'expo-router': { router: { push: route => routes.push(route) }, useLocalSearchParams: () => ({ conversationId: '99' }) },
    'react-native-safe-area-context': { SafeAreaView: 'SafeArea', SafeAreaProvider: 'Provider', useSafeAreaInsets: () => ({ top: 47, bottom: 34 }) },
    'expo-image-picker': {},
    '../components/AppHeader': { __esModule: true, default: 'Header' },
    '../components/AppModal': { __esModule: true, default: 'Modal' },
    '../components/SearchInput': { __esModule: true, default: 'Search' },
    '../components/AvatarWithFallback': { __esModule: true, default: 'Avatar' },
    '../src/lib/feedback/store': { Alert: { alert: (...args) => alerts.push(args) } },
    '../src/lib/optimizeImageUpload': {}, '../src/lib/mediaUpload': {}, '../src/services/directMessages': {},
    '../src/lib/apiClient': { __esModule: true, default: { delete: async path => {
      removals.push(path);
      return { data: { ...group, members: members.filter(member => member.id !== count) } };
    } } },
  });
  const Screen = r.load('app/messages/group-detail.jsx').default;
  function render() {
    slot = 0;
    const nodes = [];
    function walk(node) {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!React.isValidElement(node)) return;
      nodes.push(node); walk(node.props.children);
    }
    walk(Screen());
    return nodes;
  }
  return { render, routes, alerts, removals, state };
}

for (const count of [6, 10, 25, 50]) {
  for (const canManage of [false, true]) {
    test(`iOS group detail retains all ${count} participants (${canManage ? 'admin' : 'member'})`, () => {
      const r = groupScreen(count, canManage);
      const nodes = r.render();
      const profiles = nodes.filter(node => node.props.accessibilityLabel?.endsWith('profilini aç'));
      assert.equal(profiles.length, count);
      assert.equal(new Set(profiles.map(node => node.key || node.props.accessibilityLabel)).size, count);
      const list = nodes.find(node => node.type === 'ScrollView' && node.props.accessibilityLabel);
      assert.equal(list.props.style.flex, 1, 'scroll viewport fills bounded screen');
      assert.equal(list.props.contentContainerStyle.paddingBottom, 50, 'last row clears iOS home indicator');
      assert.equal(list.props.showsVerticalScrollIndicator, true);
      assert.ok(list.props.accessibilityLabel.includes(`${count} katılımcı`));
      const last = profiles.at(-1);
      last.props.onPress();
      assert.equal(r.routes[0].pathname, '/appointment/detail');
      assert.equal(r.routes[0].params.id, String(count));
      assert.equal(nodes.filter(node => node.type === 'Avatar' && node.props.label?.startsWith('Katılımcı')).length, count);
      assert.equal(nodes.filter(node => node.props.accessibilityLabel?.endsWith('kişisini gruptan çıkar')).length, canManage ? count - 1 : 0);
    });
  }
}

test('last participant remains manageable and removal updates the complete list', async () => {
  const r = groupScreen(10, true);
  r.render().find(node => node.props.accessibilityLabel === 'Katılımcı 10 kişisini gruptan çıkar').props.onPress();
  assert.equal(r.removals.length, 0, 'confirmation required before removing');
  await r.alerts[0][2].find(button => button.text === 'Çıkar').onPress();
  assert.deepEqual(r.removals, ['/messages/groups/99/members/10']);
  assert.equal(r.render().filter(node => node.props.accessibilityLabel?.endsWith('profilini aç')).length, 9);
  assert.equal(r.state[0].members.at(-1).id, 9);
});
