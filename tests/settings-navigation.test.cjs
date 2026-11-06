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
  const r = renderer(320, { react: { ...React, useCallback: fn => fn, useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = value; }]; } }, 'expo-router': { router: { push: route => navigated.push(route) } } });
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
