const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

const agenda = { id: 7, title: 'Birlikte yaşamanın yeni yolları: mahallemizde dayanışma', category: { name: 'Toplum' }, description: 'Gündelik yaşamda küçük dayanışma adımları üzerine konuşuyoruz.', published_at: '2026-11-05', post_count: 12 };

test('editorial cards retain complete headlines, real dates and the open action on mobile widths', () => {
  for (const width of [320, 390, 430]) {
    const r = createRenderer(width);
    const Card = r.load('app/components/feed/AgendaListItem.jsx').default;
    let opened = 0;
    const html = renderToStaticMarkup(r.React.createElement(Card, { agenda, featured: true, onPress: () => opened++ }));
    for (const text of [agenda.title, agenda.description, 'Toplum', '5 Kasım 2026', '12 paylaşım', 'MANŞET']) assert.ok(html.includes(text), text);
    const button = r.interactions.find(p => p.accessibilityRole === 'button');
    button.onPress(); assert.equal(opened, 1);
  }
});

test('missing or invalid publication dates stay absent; category objects safely fall back', () => {
  const r = createRenderer();
  const { AgendaMetadata } = r.load('app/components/feed/AgendaListItem.jsx');
  for (const published_at of [undefined, '', 'not-a-date']) {
    const html = renderToStaticMarkup(r.React.createElement(AgendaMetadata, { agenda: { category: { id: 9 }, badge: 'Yaşam', published_at } }));
    assert.ok(html.includes('Yaşam'));
    assert.ok(!html.includes('Invalid Date'));
    assert.ok(!html.includes('Kasım'));
  }
  const { agendaDateLabel } = r.load('app/src/lib/agendaPresentation.js');
  assert.equal(agendaDateLabel('2026-11-05 09:00:00'), '5 Kasım 2026');
});

test('actual home entry preserves agenda navigation and publication metadata', () => {
  const source = fs.readFileSync('app/home/index.jsx', 'utf8');
  const ast = ts.createSourceFile('home.jsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  let initializer;
  function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'renderAgendaCards') initializer = node.initializer.getText(ast); ts.forEachChild(node, visit); }
  visit(ast); assert.ok(initializer);
  const routes = [];
  const { outputText } = ts.transpileModule('module.exports = ' + initializer, { fileName: 'entry.jsx', compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } });
  const mod = { exports: {} };
  vm.runInNewContext(outputText, {
    module: mod, exports: mod.exports, require,
    agendas: [agenda], agendasLoading: false, feedViewportHeight: 0,
    AgendaGazette: 'Gazette', AgendaMasthead: 'Masthead', AgendaListSkeleton: 'Skeleton',
    agendaCategoryLabel: value => value.category.name,
    router: { push: route => routes.push(route) },
  });
  const tree = mod.exports();
  assert.equal(tree.type, 'Gazette');
  assert.equal(tree.props.agendas.length, 1);
  tree.props.onOpen(agenda);
  assert.equal(routes[0].pathname, '/agenda/[id]');
  assert.equal(routes[0].params.id, '7'); assert.equal(routes[0].params.badge, 'Toplum');
  assert.equal(routes[0].params.published_at, agenda.published_at);
});

test('detail page renders the editorial intro and keeps all share destinations', () => {
  const routes = [], slots = [];
  let cursor = 0;
  const React = require('react');
  const r = createRenderer(320, 'Açık', {
    react: { ...React, useEffect() {}, useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => slots[i] = typeof value === 'function' ? value(slots[i]) : value]; }, useMemo: fn => fn() },
    'expo-router': { useLocalSearchParams: () => ({ id: '7', title: agenda.title, description: agenda.description, badge: 'Toplum', published_at: agenda.published_at }), router: { push: value => routes.push(value), back() {} } },
    'react-native-safe-area-context': { SafeAreaView: require('react-native-web').View, useSafeAreaInsets: () => ({ top: 44, bottom: 34 }) },
    '../components/MenuBottomSheet': { __esModule: true, default: props => props.visible ? React.createElement('div', null, props.children) : null },
    '../components/SnakeRefreshControl': { __esModule: true, default: ({ children }) => children },
    '../components/PostLikersSheet': { __esModule: true, default: () => null },
    '../components/agenda/AgendaContent': { __esModule: true, default: ({ agenda, kicker }) => React.createElement('div', null, kicker, React.createElement('h1', null, agenda.title), agenda.description) },
    '../components/FeedPostCard': { __esModule: true, default: () => null },
    '../components/feed/FeedSkeleton': { __esModule: true, default: () => null },
    '../src/hooks/useAppQueries': { useUserBlocksQuery: () => ({ data: [] }) },
    '../src/lib/feedback/store': { Alert: { alert() {} } }, '../src/lib/apiClient': {},
    '../src/services/archivedPosts': { saveArchivedPost() {} },
  });
  const Screen = r.load('app/agenda/[id].jsx').default;
  const [header] = Screen().props.children;
  assert.equal(header.props.rightIcon, undefined);
  assert.equal(header.props.onRightPress, undefined);
  const render = () => { cursor = 0; return renderToStaticMarkup(React.createElement(Screen)); };
  const html = render();
  assert.ok(html.includes(agenda.title)); assert.ok(html.includes('5 Kasım 2026')); assert.ok(html.includes('Toplum'));
  assert.ok(!r.interactions.some(p => p.accessibilityLabel === 'Bu gündemde paylaşım oluştur'));
  const shareCard = r.interactions.find(p => React.Children.toArray(p.children)
    .some(child => child.props?.children === 'Sen de düşünceni paylaş'));
  assert.ok(shareCard);
  shareCard.onPress();
  render();
  const shareActions = r.interactions.filter(p => p.style?.minHeight === 72);
  assert.equal(shareActions.length, 2);
  for (const action of shareActions) action.onPress();
  assert.equal(routes.length, 2);
  for (const route of routes) { assert.equal(route.params.agenda_id, '7'); assert.equal(route.params.agenda_title, agenda.title); }
});


test('newspaper columns adapt to narrow screens and large text without losing topics', () => {
  const React = require('react');
  const RN = require('react-native-web');
  const agendas = [agenda, { ...agenda, id: 8, title: 'İkinci gündem' }, { ...agenda, id: 9, title: 'Üçüncü gündem' }, { ...agenda, id: 10, title: 'Dördüncü gündem' }];
  for (const [width, fontScale, expectColumns] of [[320, 1, false], [390, 1, true], [430, 1, true], [390, 2, false]]) {
    const buttons = [], opened = [];
    const r = createRenderer(width, 'Açık', {
      'react-native': { ...RN, useWindowDimensions: () => ({ width, height: 844, fontScale }), TouchableOpacity: props => { buttons.push(props); return React.createElement(RN.TouchableOpacity, props); } },
    });
    const { AgendaNewspaper } = r.load('app/components/feed/AgendaListItem.jsx');
    const props = { agendas, onOpen: value => opened.push(value.id) };
    const tree = AgendaNewspaper(props);
    const grid = tree.props.children[3];
    const columnCount = grid.filter(node => node.props?.children?.some?.(child => child?.props?.children?.props?.column)).length;
    assert.equal(columnCount > 0, expectColumns);
    const html = renderToStaticMarkup(React.createElement(AgendaNewspaper, props));
    for (const item of agendas) assert.ok(html.includes(item.title));
    assert.ok(html.includes('4 konu'));
    assert.equal(buttons.length, 4);
    for (const button of buttons) button.onPress();
    assert.deepEqual(opened, [7, 8, 9, 10]);
  }
});
