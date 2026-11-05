const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const React = require('react');
const RN = require('react-native-web');
const { createRenderer } = require('./helpers/feed-render.cjs');

function account() {
  const source = fs.readFileSync('app/profile/account.jsx', 'utf8');
  const names = [...source.matchAll(/const \[(\w+),\s*\w+\] = useState\(/g)].map(match => match[1]);
  const state = {}, refs = [], requests = [], alerts = [], logouts = [], routes = [];
  let index = 0, refIndex = 0, fail;
  const r = createRenderer(390, 'Açık', {
    react: { ...React,
      useState(initial) { const name = names[index++]; if (!(name in state)) state[name] = typeof initial === 'function' ? initial() : initial; return [state[name], value => { state[name] = typeof value === 'function' ? value(state[name]) : value; }]; },
      // This harness invokes Screen directly, so every React hook must stay
      // inside the test dispatcher rather than calling React's real dispatcher.
      useCallback(callback) { return callback; },
      useRef(initial) { const slot = refIndex++; return refs[slot] || (refs[slot] = { current: initial }); }, useEffect() {},
    },
    'react-native': { ...RN, Platform: { OS: 'ios' } },
    'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ top: 47, bottom: 34 }) },
    'expo-router': { router: { replace: route => routes.push(route) } },
    '../src/services/sessionGuard': { forceLogout: async value => logouts.push(value) },
    '../src/lib/feedback/store': { Alert: { alert: (...args) => alerts.push(args) } },
    '../src/hooks/useAppQueries': { useProfileQuery: () => ({ data: { email: 'registered@example.test' } }) },
    '../components/AppHeader': { __esModule: true, default: 'Header' },
    '../components/AppButton': { __esModule: true, default: 'Button' },
    '../components/TurkishUppercaseText': { __esModule: true, default: 'Uppercase' },
    '../src/lib/apiClient': { __esModule: true, default: { post: async (url, body) => {
      requests.push({ url, body });
      if (fail) throw fail;
      return { data: url.endsWith('security-code') ? { expires_in: 600, retry_after: 60 } : { reauthenticate: true, message: 'Şifren güncellendi. Yeniden giriş yap.' } };
    } } },
  });
  const Screen = r.load('app/profile/account.jsx').default;
  function render() {
    index = 0; refIndex = 0;
    const nodes = [];
    function walk(node) {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!React.isValidElement(node)) return;
      nodes.push(node); walk(node.props.children);
    }
    walk(Screen()); return nodes;
  }
  return { render, state, requests, alerts, logouts, routes, fail: value => { fail = value; } };
}
function button(r, title) { const found = r.render().find(node => node.type === 'Button' && node.props.title === title); assert.ok(found, title); return found.props; }
function fill(r) { r.render(); Object.assign(r.state, { currentPassword: 'old-test-password', newPassword: 'new-test-password', confirmPassword: 'new-test-password' }); }

test('password form requests email code before changing password, validates code and logs out on success', async () => {
  const r = account(); fill(r);
  await button(r, 'Doğrulama Kodu Gönder').onPress();
  assert.equal(r.requests[0].url, '/profile/security-code');
  assert.equal(r.requests[0].body.purpose, 'password');
  assert.equal(r.requests[0].body.email, undefined, 'recipient is server-controlled');
  assert.equal(r.requests[0].body.new_password, undefined);
  assert.equal(button(r, 'Kodu Doğrula ve Onayla').disabled, true);
  const codeField = r.render().find(node => node.props.label === 'E-posta doğrulama kodu');
  assert.equal(codeField.props.textContentType, 'oneTimeCode');
  codeField.props.onChangeText('1a234567'); assert.equal(r.state.code, '123456');
  await button(r, 'Kodu Doğrula ve Onayla').onPress();
  assert.equal(r.requests[1].url, '/profile/change-password');
  assert.equal(r.requests[1].body.code, '123456');
  assert.equal(r.requests[1].body.new_password_confirmation, 'new-test-password');
  assert.equal(r.state.currentPassword, ''); assert.equal(r.state.newPassword, ''); assert.equal(r.state.code, '');
  assert.equal(r.logouts.length, 1); assert.deepEqual(r.routes, ['/login']);
});

test('wrong/expired codes and server resend limits surface without clearing password or logging out', async () => {
  const r = account(); fill(r); await button(r, 'Doğrulama Kodu Gönder').onPress();
  assert.equal(r.render().find(node => node.type === 'Button' && node.props.title.startsWith('Tekrar gönder')).props.disabled, true);
  r.state.code = '111111';
  r.fail({ response: { data: { message: 'Kod veya mevcut şifre hatalı.' } } });
  await button(r, 'Kodu Doğrula ve Onayla').onPress();
  assert.equal(r.alerts.at(-1)[1], 'Kod veya mevcut şifre hatalı.');
  assert.equal(r.state.newPassword, 'new-test-password'); assert.equal(r.logouts.length, 0);
  r.fail({ response: { data: { code: 'CODE_EXPIRED', message: 'Kodun süresi doldu.' } } });
  await button(r, 'Kodu Doğrula ve Onayla').onPress(); assert.equal(r.state.code, '');
  r.state.now = r.state.challenge.retryAt + 1;
  r.fail({ response: { data: { retry_after: 120, message: 'Biraz bekle.' } } });
  await button(r, 'Kodu tekrar gönder').onPress();
  assert.ok(r.state.challenge.retryAt > Date.now() + 119000);
  assert.equal(r.alerts.at(-1)[1], 'Biraz bekle.');
});

test('email change uses its own challenge and target instead of the old profile update endpoint', async () => {
  const r = account(); fill(r); r.state.newEmail = 'new@example.test';
  await button(r, 'E-posta Değişikliği İçin Kod Gönder').onPress();
  assert.equal(r.requests[0].body.purpose, 'email');
  assert.equal(r.requests[0].body.new_email, 'new@example.test');
  r.state.code = '123456';
  await button(r, 'Kodu Doğrula ve Onayla').onPress();
  assert.equal(r.requests[1].url, '/profile/change-email');
  assert.equal(r.requests[1].body.new_email, 'new@example.test');
  assert.equal(r.logouts.length, 1);
});

test('invalid password confirmation prevents sending a code', async () => {
  const r = account(); fill(r); r.state.confirmPassword = 'different';
  await button(r, 'Doğrulama Kodu Gönder').onPress();
  assert.equal(r.requests.length, 0);
  assert.equal(r.alerts.at(-1)[1], 'Yeni şifreler eşleşmiyor.');
});
