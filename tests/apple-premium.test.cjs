const test=require('node:test'),assert=require('node:assert/strict'),{createRenderer}=require('./helpers/feed-render.cjs');
function setup(){
 let user={id:42,is_premium:false},available=[],signed='header.payload.signature',response={status:'paid',is_premium:true,premium_until:'2099-01-01'};
 const calls=[];let post;
 const api={post:async(url,body)=>{calls.push([url,body]);return post?post(url,body):{data:response};}};
 const native={initConnection:async()=>{calls.push(['connect']);return true;},syncIOS:async()=>{calls.push(['restore']);return true;},getAvailablePurchases:async()=>available,getTransactionJwsIOS:async id=>{calls.push(['jws',id]);return signed;},fetchProducts:async options=>{calls.push(['catalog',options]);return [{id:'com.duyona.premium.monthly',displayPrice:'₺123,00'}];}};
 const r=createRenderer(390,'Açık',{
  'expo-iap':native,'expo-constants':{__esModule:true,default:{expoConfig:{extra:{}}}},
  'react-native':{Platform:{OS:'ios'}},'@react-native-async-storage/async-storage':{getItem:async()=>JSON.stringify(user)},
  '../lib/apiClient':{__esModule:true,default:api},'./premiumProfileService':{refreshPremiumProfile:async data=>{user={...user,...data};calls.push(['profile',data]);return user;}},
 });
 return{service:r.load('app/src/services/applePremiumService.js'),calls,user:()=>user,setUser:value=>user=value,setAvailable:value=>available=value,setSigned:value=>signed=value,setResponse:value=>response=value,setPost:value=>post=value};
}
test('Apple catalog uses the existing native store and exact configured products',async()=>{
 const r=setup();const products=await r.service.loadApplePremiumCatalog();assert.equal(products[0].displayPrice,'₺123,00');assert.equal(r.service.findApplePremiumProduct(products,'yearly'),null);assert.deepEqual(r.calls[1][1].skus,['com.duyona.premium.monthly','com.duyona.premium.yearly']);
});
test('Apple receipt is sent to the authenticated backend before any badge is updated',async()=>{
 const r=setup();await r.service.confirmApplePremiumPurchase({productId:'com.duyona.premium.monthly'},42);
 assert.equal(r.calls.find(x=>x[0]==='/premium/apple/confirm')[1].signed_transaction,'header.payload.signature');assert.equal(r.user().is_premium,true);assert.equal(r.calls.at(-1)[0],'profile');
});
test('missing signed proof and provider failures never unlock locally',async()=>{
 const r=setup();r.setSigned(null);await assert.rejects(r.service.confirmApplePremiumPurchase({productId:'com.duyona.premium.monthly'},42),/belgesi/);assert.equal(r.user().is_premium,false);
 r.setSigned('proof');r.setPost(async()=>{throw Error('offline');});await assert.rejects(r.service.confirmApplePremiumPurchase({productId:'com.duyona.premium.monthly'},42),/offline/);assert.equal(r.user().is_premium,false);
});
test('Apple restore synchronizes the store, ignores donations and confirms the subscription',async()=>{
 const r=setup();r.setAvailable([{productId:'donation'},{productId:'com.duyona.premium.yearly',purchaseToken:'signed.store.transaction'}]);const {profile}=await r.service.restoreApplePremiumPurchases(42);
 assert.equal(profile.is_premium,true);assert.equal(r.calls.filter(x=>x[0]==='restore').length,1);assert.equal(r.calls.find(x=>x[0]==='/premium/apple/confirm')[1].signed_transaction,'signed.store.transaction');
});
test('account changes during Apple verification do not update the new account badge',async()=>{
 const r=setup();r.setPost(async()=>{r.setUser({id:91,is_premium:false});return{data:{status:'paid',is_premium:true}};});
 await assert.rejects(r.service.confirmApplePremiumPurchase({productId:'com.duyona.premium.monthly'},42),/hesabı değişti/);assert.equal(r.user().is_premium,false);assert.ok(!r.calls.some(x=>x[0]==='profile'));
});
test('expired Apple response refreshes inactive profile and does not report a restored subscription',async()=>{
 const r=setup();r.setResponse({status:'inactive',is_premium:false,premium_until:null});await assert.rejects(r.service.confirmApplePremiumPurchase({productId:'com.duyona.premium.monthly'},42),/aktif Premium/);assert.equal(r.user().is_premium,false);
});
test('start requires exact server SKU and signed-in account before opening a native payment sheet',async()=>{
 const r=setup();r.setResponse({product_id:'wrong',app_account_token:'token'});await assert.rejects(r.service.startApplePremiumPurchase('monthly',42),/planı/);
 r.setResponse({product_id:'com.duyona.premium.monthly',app_account_token:'token'});assert.equal((await r.service.startApplePremiumPurchase('monthly',42)).app_account_token,'token');
});
