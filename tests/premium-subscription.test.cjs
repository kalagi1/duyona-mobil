const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');

function load(file, mocks) {
  const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] });
  const mod = { exports: {} };
  vm.runInNewContext('(function(require,module,exports){' + code + '\n})', { __DEV__: false, process: { env: {} } })(name => {
    if (name in mocks) return mocks[name];
    return require(name);
  }, mod, mod.exports);
  return mod.exports;
}
function setup() {
  const storage = new Map([['user', JSON.stringify({ id: 42, is_premium: false })]]);
  const calls = [];
  const activeInfo = { entitlements: { active: { premium: { isActive: true } } } };
  let info = activeInfo;
  let customerInfoListener;
  const Purchases = {
    setLogLevel() {}, configure: async options => calls.push(['configure', options.appUserID]),
    addCustomerInfoUpdateListener(listener) { customerInfoListener = listener; }, getCustomerInfo: async () => { calls.push(['info']); return info; },
    invalidateCustomerInfoCache: async () => calls.push(['invalidate']),
    logIn: async id => { calls.push(['login', id]); return { customerInfo: info }; },
    logOut: async () => { calls.push(['logout']); return { entitlements: { active: {} } }; },
    restorePurchases: async () => { calls.push(['restore']); return info; },
    getOfferings: async () => ({}),
  };
  const api = { post: async () => ({ data: { is_premium: true, premium_until: '2030-01-01' } }), get: async () => ({ data: { id: 42, is_premium: false, name: 'Test' } }) };
  const query = { cancelQueries: async () => calls.push(['cancel']), setQueryData: (key, data) => calls.push(['profile', data]), invalidateQueries: async () => calls.push(['queries']) };
  const storageMock = { getItem: async key => storage.get(key) ?? null, setItem: async (key, value) => storage.set(key, value) };
  const profileModule = load('app/src/services/premiumProfileService.js', { '@react-native-async-storage/async-storage': storageMock, '../lib/apiClient': api, '../lib/queryClient': { queryClient: query } });
  const service = load('app/src/services/revenueCatService.js', {
    '@react-native-async-storage/async-storage': storageMock, '../lib/apiClient': api,
    './premiumProfileService': profileModule,
    'expo-constants': { expoConfig: { extra: { revenueCatAppleApiKey: 'test-key', applePremiumMonthlyProductId: 'premium.monthly', applePremiumYearlyProductId: 'premium.yearly' } } },
    'react-native': { Platform: { OS: 'ios' } },
    'react-native-purchases': { __esModule: true, default: Purchases, LOG_LEVEL: { DEBUG: 1, WARN: 2 } },
  });
  return { service, storage, calls, api, setInfo: value => { info = value; }, profileModule, customerInfoUpdated: value => customerInfoListener(value) };
}

test('restore identifies the signed-in user even before bootstrap runs', async () => {
  const r=setup();
  const info=await r.service.restoreRevenueCatPurchases();
  assert.equal(r.calls[0][0], 'configure'); assert.equal(r.calls[0][1], '42');
  assert.equal(r.calls.at(-1)[0], 'restore');
  assert.equal(r.service.hasActiveRevenueCatEntitlement(info), true);
});
test('account switch logs into the new account before restoring', async () => {
  const r=setup(); await r.service.initializeRevenueCat('42');
  r.storage.set('user', JSON.stringify({ id: 91 }));
  await r.service.restoreRevenueCatPurchases();
  const login=r.calls.findIndex(x=>x[0]==='login'); const restore=r.calls.findIndex(x=>x[0]==='restore');
  assert.equal(r.calls[login][1], '91'); assert.ok(login<restore);
});
test('fresh membership check invalidates stale SDK data', async () => {
  const r=setup(); await r.service.getRevenueCatCustomerInfo({refresh:true});
  const invalidate=r.calls.findIndex(x=>x[0]==='invalidate');
  assert.ok(invalidate>=0); assert.equal(r.calls[invalidate+1][0], 'info');
});
test('successful verification replaces stale profile and stored user flags', async () => {
  const r=setup(); await r.service.syncPremiumWithServer();
  assert.equal(JSON.parse(r.storage.get('user')).is_premium, true);
  assert.equal(r.calls.find(x=>x[0]==='profile')[1].premium_until, '2030-01-01');
  assert.ok(r.calls.some(x=>x[0]==='queries'));
});
test('server errors are surfaced and do not mark the local profile premium', async () => {
  const r=setup(); r.api.post=async()=>{throw Error('verification unavailable');};
  await assert.rejects(r.service.syncPremiumWithServer(), /verification unavailable/);
  assert.equal(JSON.parse(r.storage.get('user')).is_premium, false);
});
test('expired memberships are not restored as active', async () => {
  const r=setup(); r.setInfo({entitlements:{active:{},all:{premium:{isActive:false}}}});
  assert.equal(r.service.hasActiveRevenueCatEntitlement(await r.service.restoreRevenueCatPurchases()), false);
});
test('monthly selection cannot silently purchase the only annual package', () => {
  const r=setup(); const annual={packageType:'ANNUAL',product:{identifier:'premium.yearly'}};
  assert.equal(r.service.findRevenueCatPackageForPlan({current:{availablePackages:[annual]}},'monthly'),null);
  assert.equal(r.service.findRevenueCatPackageForPlan({current:{availablePackages:[annual]}},'yearly'),annual);
});
test('concurrent SDK entry points configure the customer once', async () => {
  const r=setup(); await Promise.all([r.service.getRevenueCatCustomerInfo(),r.service.getRevenueCatOfferings(),r.service.initializeRevenueCat('42')]);
  assert.equal(r.calls.filter(x=>x[0]==='configure').length,1);
});

test('premium screens render active membership without selling another plan', () => {
  const React=require('react'); const RN=require('react-native-web'); const {renderToStaticMarkup}=require('react-dom/server');
  const interactions=[];
  const Screen=load('app/components/PremiumSubscriptionScreen.jsx',{
    '../src/theme/settings':require('./helpers/feed-render.cjs').createRenderer().load('app/src/theme/settings.js'),
    'react-native':{...RN,TouchableOpacity:props=>{interactions.push(props);return React.createElement(RN.TouchableOpacity,props);}},
    '@expo/vector-icons':{Ionicons:()=>null}, 'expo-router':{router:{push(){}}},
    'react-native-safe-area-context':{SafeAreaView:RN.View},
    './AppHeader':{__esModule:true,default:({title})=>React.createElement(RN.Text,null,title)},
  }).default;
  let managed=0, restored=0;
  const onManage=()=>managed++; const onRestore=()=>restored++;
  const html=renderToStaticMarkup(React.createElement(Screen,{active:true,onManage,onRestore}));
  assert.ok(html.includes('Aboneliğin aktif')); assert.ok(!html.includes('Sana uygun planı seç'));
  const buttons=interactions.filter(x=>x.onPress);
  buttons.find(x=>x.onPress===onRestore).onPress();
  buttons.find(x=>x.onPress===onManage).onPress();
  assert.equal(restored,1); assert.equal(managed,1);
});

test('Android restore accepts the fresh active purchase and platform token field', () => {
  const service=load('app/src/services/premiumIapService.js',{'expo-constants':{expoConfig:{extra:{}}},'../lib/apiClient':{}});
  const [monthly,yearly]=service.getPremiumProductIds();
  const snapshot=[{productId:monthly,isActive:false,purchaseToken:'expired'}, {productId:'donation',isActive:true,purchaseToken:'other'}, {productId:yearly,isActive:true,purchaseTokenAndroid:'valid-token'}];
  const purchase=service.findRestorablePremiumSubscription(snapshot);
  assert.equal(purchase.productId,yearly); assert.equal(purchase.purchaseToken,'valid-token');
  assert.equal(service.findRestorablePremiumSubscription([]),null);
  assert.equal(service.findRestorablePremiumSubscription([{productId:monthly,isActive:true}]),null);
});


test('store renewal and expiration refresh the server-verified profile badge state', async () => {
  const r = setup(); await r.service.initializeRevenueCat('42');
  r.api.post = async () => ({ data: { is_premium: true, premium_until: '2099-06-01T00:00:00Z' } });
  await r.customerInfoUpdated({ entitlements: { active: { premium: {} } } });
  assert.equal(JSON.parse(r.storage.get('user')).premium_until, '2099-06-01T00:00:00Z');
  r.api.post = async () => ({ data: { is_premium: false, premium_until: '2000-01-01T00:00:00Z' } });
  await r.customerInfoUpdated({ entitlements: { active: {} } });
  assert.equal(JSON.parse(r.storage.get('user')).is_premium, false);
  assert.equal(r.calls.filter(call => call[0] === 'profile').at(-1)[1].is_premium, false);
});

test('store callbacks never grant an unverified badge or overwrite another signed-in account', async () => {
  const r = setup(); await r.service.initializeRevenueCat('42');
  r.api.post = async () => { throw Error('offline'); };
  await r.customerInfoUpdated({ entitlements: { active: { premium: {} } } });
  assert.equal(JSON.parse(r.storage.get('user')).is_premium, false);
  r.storage.set('user', JSON.stringify({ id: 91, is_premium: false }));
  await r.customerInfoUpdated({ entitlements: { active: { premium: {} } } });
  assert.equal(JSON.parse(r.storage.get('user')).id, 91);
  assert.equal(JSON.parse(r.storage.get('user')).is_premium, false);
  await assert.rejects(r.profileModule.refreshPremiumProfile({ is_premium: true }, '42'), /hesabı değişti/);
  assert.equal(JSON.parse(r.storage.get('user')).id, 91);
});
