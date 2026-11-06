const React = require('react');
const RN = require('react-native-web');
const { createRenderer } = require('./feed-render.cjs');
const badge = createRenderer().load('app/components/PremiumBadge.jsx');
const tick = () => new Promise(resolve => setImmediate(resolve));

function checkout({ platform = 'ios', active = false, sdkActive = false, missingMonthly = false, verificationFails = false, verificationReturnsFalse = false, profileFails = false, slowPurchase = false } = {}) {
  let cursor = 0, dirty = false, callbacks, purchaseResolve, failedProfile = profileFails;
  const slots = [], effects = [], calls = [], routes = [], dialogs = [];
  let entitled = active;
  const sdkInfo = () => ({ entitlements: { active: sdkActive ? { premium: {} } : {} } });
  const user = () => ({ id: 42, role: 'user', is_premium: entitled, premium_until: entitled ? '2099-01-01' : null });
  const same = (a,b) => a && b && a.length === b.length && a.every((v,i) => Object.is(v,b[i]));
  const hooks = { ...React,
    useState(initial) { const i=cursor++; if(!(i in slots)) slots[i]={value:typeof initial==='function'?initial():initial,set:next=>{slots[i].value=typeof next==='function'?next(slots[i].value):next;dirty=true;}};return[slots[i].value,slots[i].set]; },
    useRef(initial) { const i=cursor++;return slots[i] ||= {current:initial}; },
    useMemo(fn,deps) { const i=cursor++;if(!same(slots[i]?.deps,deps))slots[i]={deps,value:fn()};return slots[i].value; },
    useCallback(fn,deps) { return hooks.useMemo(()=>fn,deps); },
    useEffect(fn,deps) { const i=cursor++;if(!same(slots[i]?.deps,deps)){const prior=slots[i];slots[i]={deps};effects.push(()=>{prior?.cleanup?.();slots[i].cleanup=fn();});} },
  };
  const androidSubs = [{id:'duyona_aylik',displayPrice:'₺123,00',subscriptionOffers:[{id:'monthly',offerTokenAndroid:'monthly-token',displayPrice:'₺123,00'}]},{id:'duyona_yillik',displayPrice:'₺987,00',subscriptionOffers:[{id:'annual',offerTokenAndroid:'annual-token',displayPrice:'₺987,00'}]}].filter(p=>!missingMonthly||p.id!=='duyona_aylik');
  const appleSubs=[{id:'com.duyona.premium.monthly',displayPrice:'₺123,00',currency:'TRY'},{id:'com.duyona.premium.yearly',displayPrice:'₺987,00',currency:'TRY'}].filter(p=>!missingMonthly||!p.id.endsWith('monthly'));
  const subs=platform==='ios'?appleSubs:androidSubs;
  const packages={monthly:missingMonthly?null:{product:{identifier:'premium.monthly',priceString:'₺123,00'}},yearly:{product:{identifier:'premium.yearly',priceString:'₺987,00'}}};
  const api = { post: async (url,body) => {
    calls.push([url,body]);
    if(url.endsWith('/start'))return{data:{ready:true,payment_id:7,product_id:body.plan==='monthly'?'duyona_aylik':'duyona_yillik',package_name:'com.example.test'}};
    if(verificationFails)throw Error('Doğrulama tamamlanamadı');entitled=true;return{data:{status:'paid'}};
  } };
  const nativeIap = { connected:true, products:[],subscriptions:subs,activeSubscriptions:sdkActive?[{productId:platform==='ios'?'com.duyona.premium.monthly':'duyona_aylik',isActive:true}]:[],fetchProducts:async()=>{},getActiveSubscriptions:async()=>{},finishTransaction:async opts=>calls.push(['finish',opts]),reconnect:async()=>true,requestPurchase:async opts=>{calls.push([platform==='ios'?'ios-purchase':'android-purchase',opts]);} };
  const rc = {
    findRevenueCatPackageForPlan:(offers,plan)=>offers?.[plan]||null,
    getRevenueCatOfferings:async()=>packages,getRevenueCatCustomerInfo:async()=>sdkInfo(),hasActiveRevenueCatEntitlement:info=>Boolean(info?.entitlements?.active?.premium),
    isRevenueCatPurchaseCancelled:error=>Boolean(error?.userCancelled),
    purchaseRevenueCatPackageForPlan:async(plan,id)=>{calls.push(['ios-purchase',plan,id]);if(slowPurchase)await new Promise(resolve=>{purchaseResolve=resolve;});sdkActive=true;return{customerInfo:sdkInfo()};},
    restoreRevenueCatPurchases:async id=>{calls.push(['ios-restore',id]);return sdkInfo();},
    syncPremiumWithServer:async id=>{calls.push(['ios-verify',id]);if(verificationFails)throw Error('Doğrulama tamamlanamadı');entitled=!verificationReturnsFalse;return{is_premium:entitled,premium_until:'2099-01-01'};},
  };
  const apple = {
    getApplePremiumProductIds:()=>['com.duyona.premium.monthly','com.duyona.premium.yearly'],
    findApplePremiumProduct:(products,plan)=>products.find(p=>p.id===`com.duyona.premium.${plan}`),
    loadApplePremiumCatalog:async()=>appleSubs,
    startApplePremiumPurchase:async(plan,id)=>{calls.push(['ios-start',plan,id]);return {product_id:`com.duyona.premium.${plan}`,app_account_token:'fixture-account-token'};},
    confirmApplePremiumPurchase:async(purchase,id)=>{calls.push(['ios-verify',id]);if(verificationFails)throw Error('Doğrulama tamamlanamadı');entitled=!verificationReturnsFalse;if(!entitled)throw Error('Abonelik aktif değil');return user();},
    restoreApplePremiumPurchases:async id=>{calls.push(['ios-restore',id]);const purchase={productId:'com.duyona.premium.monthly'};return{profile:await apple.confirmApplePremiumPurchase(purchase,id),purchase};},
  };
  const r=createRenderer(390,'Açık',{
    '../../assets/images/subscription-monthly.jpeg':{},'../../assets/images/subscription-yearly.jpeg':{},
    'expo-constants':{__esModule:true,default:{expoConfig:{extra:{}}}},
    react:hooks,'react-native':{...RN,Platform:{OS:platform},BackHandler:{addEventListener:()=>({remove(){}})},Linking:{openURL:async url=>calls.push(['open-url',url])}},
    'expo-router':{useLocalSearchParams:()=>({type:'premium',plan:'monthly'}),Stack:{Screen:'Options'},router:{back:()=>routes.push('back'),replace:path=>routes.push(path),dismissTo:path=>routes.push(path)}},
    'expo-iap':{ErrorCode:{UserCancelled:'cancel'},useIAP:opts=>{callbacks=opts;return nativeIap;},getActiveSubscriptions:async()=>[{productId:'duyona_yillik',isActive:true,purchaseTokenAndroid:'restored-token'}]},
    'expo-status-bar':{StatusBar:()=>null},'@react-native-async-storage/async-storage':{getItem:async key=>key==='user'?JSON.stringify(user()):'test-token',setItem:async()=>{}},
    '../components/PremiumSubscriptionScreen':{__esModule:true,default:'Paywall'},'../components/PremiumBadge':badge,
    '../components/AppAlert':{__esModule:true,default:'Alert'},'../components/AppHeader':{__esModule:true,default:'Header'},'../components/AppButton':{__esModule:true,default:'Button'},
    '../src/lib/feedback/store':{Alert:{alert:(...args)=>dialogs.push(args)}},
    '../src/services/premiumProfileService':{refreshPremiumProfile:async(_,id)=>{calls.push(['profile',id]);if(failedProfile)throw Error('Profil yüklenemedi');if(id!==42)throw Error('Hesap değişti');return user();}},
    '../src/lib/apiClient':{__esModule:true,default:api},'../lib/apiClient':{__esModule:true,default:api},
    '../src/services/revenueCatService':rc,'../src/services/applePremiumService':apple,'../src/config/api':{API_CONFIG:{IS_MISCONFIGURED:false}},
    '../src/lib/adTracking':{parseDisplayPrice:()=>123,trackPurchase(){}},
    '../src/services/donationIapService':{getDonationProductIds:()=>[],getDonationPackageOptions:()=>[],findDonationProduct:()=>null},
  });
  const Screen=r.load('app/appointment/payment.jsx').default;
  const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
  const render=()=>{cursor=0;dirty=false;return flat(Screen());};
  const paywall=()=>render().find(n=>n.type==='Paywall').props;
  async function settle(){for(let i=0;i<12;i++){render();while(effects.length)effects.shift()();await tick();if(!effects.length&&!dirty)return;}throw Error('Checkout did not settle');}
  return {paywall,settle,calls,routes,dialogs,render,callback:()=>callbacks,resolvePurchase:()=>purchaseResolve?.(),profileSuccess:()=>{failedProfile=false;}};
}
module.exports={checkout};
