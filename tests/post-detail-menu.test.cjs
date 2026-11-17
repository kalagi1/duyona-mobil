const assert = require('node:assert/strict');
const test = require('node:test');
const React = require('react');
const { createRenderer } = require('./helpers/feed-render.cjs');

function setup(viewerId, post) {
  const states = [post, false];
  const requests = [], changes = [];
  let cursor = 0;
  const AppHeader = () => null;
  AppHeader.IconButton = () => null;
  const renderer = createRenderer(390, 'Açık', {
    react: {
      ...React,
      useState(initial) {
        const index = cursor++;
        if (!(index in states)) states[index] = initial;
        return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
      },
      useEffect() {},
      useMemo: create => create(),
      useRef: initial => ({ current: initial }),
    },
    'expo-router': { router: {}, useLocalSearchParams: () => ({ id: '42', open_comments: '1', comment_id: '87' }) },
    '../components/AppHeader': { __esModule: true, default: AppHeader },
    '../components/MenuBottomSheet': { __esModule: true, default: 'PostMenu' },
    '../components/PostOwnerMenuItems': { __esModule: true, default: 'PostOwnerMenuItems' },
    '../components/PostLikersSheet': { __esModule: true, default: 'PostLikersSheet' },
    '../src/hooks/useAppQueries': { useProfileQuery: () => ({ data: viewerId ? { id: viewerId } : null }) },
    '../src/services/reposts': { publishPostChange: (...args) => changes.push(args) },
    '../src/services/archivedPosts': { saveArchivedPost: async () => {} },
    '../src/lib/apiClient': { __esModule: true, default: {
      patch: async (path, settings) => { requests.push([path, settings]); return { data: settings }; },
    } },
  });
  const Screen = renderer.load('app/post/detail.jsx').default;
  function render() {
    cursor = 0;
    const flattened = [];
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!React.isValidElement(node)) return;
      flattened.push(node);
      visit(node.props.children);
    }
    visit(Screen());
    return flattened;
  }
  return { render, header: () => render().find(node => node.type === AppHeader), requests, changes };
}

test('the owner menu is in the fixed header of a notification-linked post', async () => {
  const screen = setup(8, { id: 42, user_id: '8', user: { id: null, name: 'Rumuz' } });
  const menuButton = screen.header().props.rightContent;
  assert.equal(menuButton.props.icon, 'ellipsis-horizontal');
  menuButton.props.onPress();
  const menu = screen.render().find(node => node.type === 'PostOwnerMenuItems');
  assert.equal(menu.props.ownerId, 8);
  await menu.props.onUpdate(menu.props.post, { comments_closed: true });
  assert.deepEqual(screen.requests, [['/posts/42/settings', { comments_closed: true }]]);
  assert.deepEqual(screen.changes, [[42, { comments_closed: true }]]);
});

test('there is no owner menu for another author or an unidentified viewer', () => {
  assert.equal(setup(9, { id: 42, user: { id: 8 } }).header().props.rightContent, null);
  assert.equal(setup(null, { id: 42, user_id: 8 }).header().props.rightContent, null);
});

test('inline comments use padding for keyboard overlap without forcing a shorter screen', () => {
  const [wrapper] = setup(8, { id: 42, user: { id: 8 } }).render();
  assert.equal(wrapper.props.behavior, 'padding');
  assert.equal(wrapper.props.style.flex, 1);
});
