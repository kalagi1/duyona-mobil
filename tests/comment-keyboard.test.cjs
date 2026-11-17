const assert = require('node:assert/strict');
const test = require('node:test');
const React = require('react');
const RN = require('react-native-web');
const { createRenderer } = require('./helpers/feed-render.cjs');

function setup(platform, commentsQuery = {}) {
  const state = [];
  const refs = [];
  const keyboardEvents = {};
  let index = 0;
  let refIndex = 0;
  let effects = [];
  const useQuery = { __esModule: true, default: () => ({}) };
  const renderer = createRenderer(390, 'Açık', {
    react: {
      ...React,
      useState: initial => {
        const slot = index++;
        if (!(slot in state)) state[slot] = initial;
        return [state[slot], value => { state[slot] = value; }];
      },
      useRef: value => {
        const slot = refIndex++;
        return refs[slot] ??= { current: value };
      },
      useMemo: create => create(),
      useCallback: callback => callback,
      useEffect: (effect, dependencies) => {
        if (!dependencies.length) effect();
        else effects.push(effect);
      },
    },
    'react-native': {
      ...RN,
      Platform: { OS: platform },
      KeyboardAvoidingView: 'KeyboardAvoidingView',
      Keyboard: { addListener: (name, listener) => { keyboardEvents[name] = listener; } },
      PanResponder: { create: panHandlers => ({ panHandlers }) },
      useWindowDimensions: () => ({ height: 800 }),
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 24 }) },
    'expo-image-picker': {},
    '../../src/lib/optimizeImageUpload': {},
    '../../src/lib/reportNavigation': {},
    '../../src/services/commentsService': { resolveUserId: () => 1, mediaUrl: value => value },
    '../../src/hooks/useAppQueries': { useProfileQuery: () => ({}) },
    '../../src/hooks/comments/usePostComments': { __esModule: true, default: () => commentsQuery },
    '../../src/hooks/comments/useCreateComment': useQuery,
    '../../src/hooks/comments/useToggleCommentLike': useQuery,
    '../../src/hooks/comments/useCommentMenuActions': { __esModule: true, default: () => ({ editComment: {} }) },
    '../AppModal': { __esModule: true, default: 'Modal' },
    '../AppAlert': { __esModule: true, default: 'Alert' },
    '../AppHeader': { __esModule: true, default: { IconButton: 'IconButton' } },
    '../MenuBottomSheet': { __esModule: true, default: 'MenuBottomSheet' },
    './CommentItem': { __esModule: true, default: 'CommentItem' },
    '../../src/lib/apiClient': {},
  });
  const CommentsSheet = renderer.load('app/components/comments/CommentsSheet.jsx').default;
  const CommentInput = renderer.load('app/components/comments/CommentInput.jsx').default;
  const render = (inline = false, props = {}) => {
    index = 0;
    refIndex = 0;
    effects = [];
    const overlay = CommentsSheet({ visible: true, postId: 42, inline, ...props }).props.children;
    const sheet = overlay.props.children[1];
    const list = sheet.props.children[1].props.children;
    const input = CommentInput(sheet.props.children.at(-1).props);
    return {
      overlay, list, flushEffects: () => effects.map(effect => effect()),
      sheetStyle: RN.StyleSheet.flatten(sheet.props.style), inputStyle: RN.StyleSheet.flatten(input.props.style),
    };
  };
  return { render, keyboardEvents };
}

test('Android comments use one keyboard adjustment and a small composer inset in the sheet and detail', () => {
  const { render, keyboardEvents } = setup('android');
  assert.equal(render().inputStyle.paddingBottom, 24);
  keyboardEvents.keyboardDidShow({ endCoordinates: { height: 300 } });
  const modal = render();
  assert.equal(modal.overlay.type, 'KeyboardAvoidingView');
  assert.equal(modal.overlay.props.behavior, 'padding');
  assert.equal(modal.sheetStyle.paddingBottom, 0);
  assert.equal(modal.sheetStyle.flexShrink, 1);
  const inline = render(true);
  assert.equal(inline.overlay.type, RN.View);
  assert.equal(modal.inputStyle.paddingBottom, 6);
  assert.equal(inline.inputStyle.paddingBottom, 6);
  keyboardEvents.keyboardDidHide();
  assert.equal(render().inputStyle.paddingBottom, 24);
});

test('the iOS comments sheet keeps its existing keyboard and safe-area insets', () => {
  const { render, keyboardEvents } = setup('ios');
  render();
  keyboardEvents.keyboardWillShow({ endCoordinates: { height: 300 } });
  const { overlay, sheetStyle, inputStyle } = render();
  assert.equal(overlay.type, RN.View);
  assert.equal(sheetStyle.paddingBottom, 300);
  assert.equal(inputStyle.paddingBottom, 24);
});

test('a comment notification reveals the list while loading and when its comment is missing', () => {
  const scrolls = [];
  const refreshes = [];
  const query = { isPending: true, refetch: options => refreshes.push(options) };
  const { render } = setup('android', query);
  const props = { focusComments: 1, targetCommentId: '87' };
  const initial = render(true, props);
  initial.list.props.ref.current = { scrollToOffset: options => scrolls.push(options) };
  const [header] = initial.list.props.ListHeaderComponent.props.children[0].props.children;
  header.props.onLayout({ nativeEvent: { layout: { height: 550 } } });

  render(true, props).flushEffects();
  assert.deepEqual(scrolls, [{ offset: 550, animated: false }]);
  assert.deepEqual(refreshes, [{ cancelRefetch: false }]);

  Object.assign(query, { isPending: false, isSuccess: true, data: [{ id: 14, replies: [] }] });
  const settled = render(true, props);
  settled.flushEffects();
  assert.deepEqual(scrolls[1], { offset: 550, animated: false });
  assert.equal(settled.list.props.data[0].id, 14);
  assert.match(settled.list.props.ListHeaderComponent.props.children[1].props.children, /Bu yorum silinmiş/);
  settled.list.props.onScrollToIndexFailed({ index: 12, averageItemLength: 70 });
  assert.deepEqual(scrolls[2], { offset: 1390, animated: false });
});

test('a notified reply expands its parent and scrolls to the exact reply', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const query = { data: [{ id: 14, replies: [{ id: 87 }] }], refetch() {} };
  const { render } = setup('ios', query);
  const { list, flushEffects } = render(true, { focusComments: 1, targetCommentId: '87' });
  const row = list.props.renderItem({ item: query.data[0] }).props.children;
  assert.equal(row.props.targetCommentId, '87');
  assert.equal(row.props.repliesExpanded, true);

  const scrolls = [];
  list.props.ref.current = {
    getNativeScrollRef: () => ({ measureInWindow: callback => callback(0, 50, 390, 550) }),
    scrollToOffset: options => scrolls.push(options),
  };
  list.props.onScroll({ nativeEvent: { contentOffset: { y: 550 } } });
  row.props.onTargetRef({ measureInWindow: callback => callback(0, 220, 390, 50) });
  const cleanups = flushEffects();
  t.mock.timers.tick(300);
  assert.deepEqual(scrolls, [{ offset: 704, animated: false }]);
  cleanups.filter(Boolean).forEach(cleanup => cleanup());
});
