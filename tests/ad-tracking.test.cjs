const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');

function load({ os, att = 'denied', stored = null }) {
  const calls = [], storage = { '@duyona_ad_measurement': stored };
  const Settings = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); } });
  const mocks = {
    'react-native': { AppState: { currentState: 'active' }, Platform: { OS: os } },
    '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async k => storage[k], setItem: async (k, v) => { storage[k] = v; } } },
    'react-native-fbsdk-next': { Settings, AppEventsLogger: { logEvent: name => calls.push(['event', name]), logPurchase: amount => calls.push(['purchase', amount]) } },
    'expo-modules-core': { requireOptionalNativeModule: () => ({}) },
    'expo-tracking-transparency': { requestTrackingPermissionsAsync: async () => ({ status: att }) },
  };
  const mod = { exports: {} };
  const { code } = babel.transformSync(fs.readFileSync('app/src/lib/adTracking.js', 'utf8'), { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] });
  vm.runInThisContext('(function(require,module,exports,setTimeout){' + code + '\n})')(n => mocks[n], mod, mod.exports, fn => fn());
  return { ...mod.exports, calls, sent: () => calls.filter(c => ['initializeSDK', 'event', 'purchase'].includes(c[0])).map(c => c[0]) };
}

test('nothing reaches Meta without permission and older auto logging is switched off', async () => {
  for (const options of [{ os: 'ios', att: 'denied' }, { os: 'android' }, { os: 'android', stored: '0' }]) {
    const h = load(options);
    await h.initAdTracking(); await h.trackRegistration(); await h.trackPurchase({ value: 10 });
    assert.deepEqual(h.sent(), []);
    assert.deepEqual(h.calls.find(c => c[0] === 'setAutoLogAppEventsEnabled'), ['setAutoLogAppEventsEnabled', false]);
  }
});

test('events are sent after permission; Android can withdraw it and never collects an ad id', async () => {
  const ios = load({ os: 'ios', att: 'granted' });
  await ios.trackPurchase({ value: 10 }); assert.deepEqual(ios.sent(), ['initializeSDK', 'purchase']);
  const android = load({ os: 'android' });
  await android.setAndroidAdConsent(true); await android.trackRegistration();
  assert.deepEqual(android.sent(), ['initializeSDK', 'event']);
  assert.equal(android.calls.some(c => c[0] === 'setAdvertiserIDCollectionEnabled' && c[1]), false);
  await android.setAndroidAdConsent(false); await android.trackRegistration();
  assert.deepEqual(android.sent(), ['initializeSDK', 'event']);
});
