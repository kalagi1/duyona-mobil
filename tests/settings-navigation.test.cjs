const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { renderer } = require('./helpers/settings-render.cjs');

test('settings search respects Turkish case, groups and preserves original routes', () => {
  const { filterSettingsSections: filter } = renderer().load('app/src/lib/settingsNavigation.js');
  const route = { pathname: '/profile/account', params: { source: 'settings' } };
  const sections = [{ title: 'Hesabım', items: [{ label: 'E-posta ve Şifre', route }, { label: 'Profil Bilgileri', route: '/profile/edit' }] }, { title: 'Gizlilik', items: [{ label: 'Engellenen Kişiler', route: '/profile/blocked-users' }] }];
  assert.equal(filter(sections, '  '), sections);
  assert.equal(filter(sections, 'ŞİFRE')[0].items[0].route, route);
  assert.equal(filter(sections, 'GİZLİLİK')[0].items[0].route, '/profile/blocked-users');
  assert.deepEqual(filter(sections, 'bulunamaz'), []);
  assert.equal(sections[0].items.length, 2);
});

test('menu search navigates to matching real destinations and clearing restores the full menu', () => {
  let cursor = 0; const slots = [], navigated = [];
  const r = renderer(320, { '../../modules/stories/navigation/ProfileStoryControls': { __esModule: true, default: () => null }, react: { ...React, useCallback: fn => fn, useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = value; }]; } }, 'expo-router': { router: { push: route => navigated.push(route), replace: () => assert.fail('The menu must remain behind its child for swiping') } } });
  const Screen = r.load('app/profile/menu.jsx').default;
  const flatten = n => Array.isArray(n) ? n.flatMap(flatten) : !n || typeof n !== 'object' ? [] : [n, ...flatten(n.props?.children)];
  const render = () => { cursor = 0; return flatten(Screen()); };
  const buttons = () => render().filter(n => n.props?.accessibilityRole === 'button');
  const search = () => render().find(n => n.props?.placeholder === 'Ayarlarda ara').props;
  assert.ok(buttons().some(n => n.props.accessibilityLabel === 'Bildirim Ayarları'));
  search().onChangeText('ŞİFRE');
  assert.ok(!buttons().some(n => n.props.accessibilityLabel === 'Bildirim Ayarları'));
  buttons().find(n => n.props.accessibilityLabel === 'E-posta ve Şifre').props.onPress();
  assert.deepEqual(navigated, ['/profile/account']);
  search().onChangeText('bilinmeyen');assert.ok(render().some(n => n.props?.children === 'Bir ayar bulunamadı'));
  search().onChangeText('');assert.ok(buttons().some(n => n.props.accessibilityLabel === 'Bildirim Ayarları'));
  assert.ok(!buttons().some(n => /Terapi|Randevularım|İptal Süreçlerim/.test(n.props.accessibilityLabel)));
});

test('confirming logout closes the settings stack and opens home when a saved account becomes active', async () => {
  let cursor = 0;
  const slots = [], navigated = [];
  const Screen = renderer(390, {
    react: { ...React, useCallback: fn => fn, useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => { slots[index] = value; }];
    } },
    '../../modules/stories/navigation/ProfileStoryControls': { __esModule: true, default: () => null },
    '../src/services/authService': { logout: async () => ({ id: 2 }) },
    'expo-router': { router: {
      canDismiss: () => true,
      dismissAll: () => navigated.push('dismiss'),
      replace: route => navigated.push(route),
    } },
  }).load('app/profile/menu.jsx').default;
  const flatten = node => Array.isArray(node) ? node.flatMap(flatten) : !node?.props ? [] : [node, ...flatten(node.props.children)];
  const render = () => { cursor = 0; return flatten(Screen()); };
  render().find(node => node.props.accessibilityLabel === 'Çıkış Yap').props.onPress();
  const confirm = render().find(node => node.props.onPress && node.props.children?.props?.children === 'Evet, Çıkış Yap');
  await confirm.props.onPress();
  assert.deepEqual(navigated, ['dismiss', '/']);
  assert.equal(render().find(node => node.props.onRequestClose)?.props.visible, false);
});

test('redesigned settings pages render real controls and content at narrow and wide widths', () => {
  for (const width of [320, 390, 768]) {
    for (const [page, required] of [['menu', 'Yakın Arkadaşlar'], ['account', 'E-posta doğrulama'], ['notification-settings', 'Anlık Bildirimler'], ['privacy', 'Hikâye yanıtları'], ['help-center', 'İletişim Kanalları'], ['terms', 'Kullanım Koşulları'], ['about', 'Hakkımızda'], ['delete-account', 'Hesabımı sil'], ['privacy-policy', 'Kişisel Verilerin Korunması']]) {
      const r = renderer(width), Screen = r.load(`app/profile/${page}.jsx`).default;
      const html = renderToStaticMarkup(React.createElement(Screen));
      // Account verification appears only after requesting a code; initial controls remain present.
      assert.ok(html.includes(page === 'account' ? 'Doğrulama Kodu Gönder' : required), `${page} at ${width}`);
      if (page === 'notification-settings') {
        assert.equal((html.match(/role="switch"/g) || []).length, 8);
        assert.equal((html.match(/role="radio"/g) || []).length, 4);
      }
    }
  }
});

test('compact notification rows retain the real save callback and accessible switch labels', async () => {
  const defaults = { push: true, messages: true, social: true, marketing: true, marketingFrequency: 'balanced' }, saved = [];
  const r = renderer(320, {
    react: { ...React, useState: initial => [initial, () => {}], useEffect() {} },
    '../src/services/pushNotifications': { DEFAULT_NOTIFICATION_SETTINGS: defaults, syncNotificationSettings: async next => saved.push(next) },
  });
  const Screen = r.load('app/profile/notification-settings.jsx').default;
  const flat = n => Array.isArray(n) ? n.flatMap(flat) : !n || typeof n !== 'object' ? [] : [n, ...flat(n.props?.children)];
  const row = flat(Screen()).find(n => n.props?.title === 'Yenilikler ve Tanıtımlar');
  const control = flat(row.type(row.props)).find(n => n.props?.onValueChange);
  assert.equal(control.props.accessibilityLabel, 'Yenilikler ve Tanıtımlar');
  await control.props.onValueChange(false);
  assert.equal(saved.length, 1);assert.equal(saved[0].marketing, false);assert.equal(saved[0].marketingFrequency, 'off');
  assert.equal(saved[0].social, true);assert.equal(defaults.marketing, true);
});

test('settings back buttons return to the existing menu without generic profile back navigation', () => {
  for (const page of ['account', 'notification-settings', 'privacy', 'help-center', 'terms', 'about', 'delete-account', 'privacy-policy']) {
    const headers = [], targets = [];
    const r = renderer(390, {
      'expo-router': { router: { dismissTo: route => targets.push(route), back: () => assert.fail('Must target the menu explicitly') } },
      '../components/AppHeader': { __esModule: true, default: props => { headers.push(props); return null; } },
    });
    const Screen = r.load(`app/profile/${page}.jsx`).default;
    renderToStaticMarkup(React.createElement(Screen));
    assert.ok(headers[0]?.showBack, page);
    headers[0].onBackPress();
    assert.deepEqual(targets, ['/profile/menu'], page);
  }
});

test('Android back is handled only on settings children, including Story archive and reservations', () => {
  const targets = [], r = renderer(390, { 'expo-router': { router: { dismissTo: route => targets.push(route), back: () => assert.fail('Must target the menu explicitly') } } });
  const { handleSettingsHardwareBack: back } = r.load('app/src/lib/settingsNavigation.js');
  for (const route of ['/profile/account', '/profile/edit', '/profile/notification-settings', '/profile/close-friends', '/profile/saved-posts', '/profile/archived-posts', '/profile/privacy', '/profile/blocked-users', '/profile/delete-account', '/profile/help-center', '/profile/terms', '/profile/about', '/profile/privacy-policy', '/profile/favorite-managers', '/profile/daily-quote', '/story/archive', '/rooms/my-reservations/']) {
    assert.equal(back(route), true, route);
    assert.equal(targets.at(-1), '/profile/menu');
  }
  const count = targets.length;
  for (const route of ['/', '/profile/menu', '/profile', '/profile/following', '/post/detail', '/rooms/42', undefined]) assert.equal(back(route), false, String(route));
  assert.equal(targets.length, count);
});

test('native back swipes and the back button both return to the retained menu', () => {
  const { StackRouter, StackActions } = require('../node_modules/expo-router/build/react-navigation/routers/StackRouter.js');
  const stack = StackRouter({ initialRouteName: 'menu' });
  const options = { routeNames: ['index', 'menu', 'account', 'privacy', 'notification-settings'], routeParamList: {}, routeGetIdList: {} };
  let state = stack.getInitialState(options);
  const apply = action => { state = stack.getStateForAction(state, action, options);assert.ok(state); };
  const r = renderer(390, { 'expo-router': { router: { dismissTo: route => apply(StackActions.popTo(route.replace('/profile/', ''))) } } });
  const { backToSettings } = r.load('app/src/lib/settingsNavigation.js');
  for (const name of ['account', 'privacy', 'notification-settings', 'account']) {
    apply(StackActions.push(name));
    assert.equal(state.routes[state.index - 1].name, 'menu');
    // The native stack dispatches POP after a completed edge swipe.
    apply(StackActions.pop());assert.equal(state.routes[state.index].name, 'menu');
    apply(StackActions.push(name));backToSettings();
    assert.equal(state.routes[state.index].name, 'menu');assert.equal(state.routes.length, 1);
  }
  state = { ...state, index: 1, routes: [{ key: 'profile-index', name: 'index' }, { key: 'privacy-child', name: 'privacy' }] };
  backToSettings();assert.equal(state.routes[state.index].name, 'menu');
});

test('compact frequency tabs keep every limit accessible and save the selected option', async () => {
  let state = { marketing: false, marketingFrequency: 'off', social: true };const saved = [];
  const r = renderer(320, {
    react: { ...React, useState: () => [state, next => { state = next; }], useEffect() {} },
    '../src/services/pushNotifications': { DEFAULT_NOTIFICATION_SETTINGS: state, syncNotificationSettings: async next => saved.push(next) },
  });
  const Screen = r.load('app/profile/notification-settings.jsx').default;
  const flat = n => Array.isArray(n) ? n.flatMap(flat) : !n || typeof n !== 'object' ? [] : [n, ...flat(n.props?.children)];
  const render = () => flat(Screen());
  const choice = render().find(n => n.props?.accessibilityRole === 'radio' && n.props.accessibilityLabel.startsWith('Dengeli.'));
  assert.equal(render().filter(n => n.props?.accessibilityRole === 'radio').length, 4);
  await choice.props.onPress();
  assert.deepEqual(saved, [{ marketing: true, marketingFrequency: 'balanced', social: true }]);
  assert.equal(render().find(n => n.props?.accessibilityLiveRegion === 'polite').props.children, 'Haftada en fazla 5');
  assert.equal(render().find(n => n.props?.accessibilityLabel === choice.props.accessibilityLabel).props.accessibilityState.checked, true);
});
