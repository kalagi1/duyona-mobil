const test=require('node:test'),assert=require('node:assert/strict');
const {checkout}=require('./helpers/premium-checkout.cjs');

test('checkout loads real catalog strings and permits navigation while loading',async()=>{
 const r=checkout();const initial=r.paywall();assert.equal(initial.busy,false);assert.equal(initial.catalogLoading,true);initial.onClose();assert.deepEqual(r.routes,['back']);
 await r.settle();assert.equal(r.paywall().prices.monthly,'₺123,00');assert.equal(r.paywall().prices.yearly,'₺987,00');assert.equal(r.paywall().canPurchase,true);assert.equal(r.paywall().catalogLoading,false);
});
test('a store entitlement alone offers verification without claiming active account access',async()=>{
 const r=checkout({sdkActive:true,verificationFails:true});await r.settle();assert.equal(r.paywall().storeActive,true);assert.equal(r.paywall().active,false);
 await r.paywall().onSubscribe();await r.settle();assert.ok(r.calls.some(x=>x[0]==='ios-restore'));assert.ok(!r.calls.some(x=>x[0]==='ios-purchase'));assert.equal(r.paywall().active,false);assert.equal(r.paywall().busy,false);
});
test('rapid purchase taps start only one iOS transaction and unlock after verification',async()=>{
 const r=checkout();await r.settle();const view=r.paywall();await Promise.all([view.onSubscribe(),view.onSubscribe()]);
 assert.equal(r.calls.filter(x=>x[0]==='ios-purchase').length,1);assert.equal(r.paywall().busy,true);
 const request=r.calls.find(x=>x[0]==='ios-purchase')[1];assert.equal(request.request.apple.appAccountToken,'fixture-account-token');assert.equal(request.request.apple.andDangerouslyFinishTransactionAutomatically,false);
 await r.callback().onPurchaseSuccess({productId:'com.duyona.premium.monthly',purchaseState:'purchased',purchaseToken:'signed.fixture.receipt'});await r.settle();
 assert.equal(r.paywall().active,true);assert.deepEqual(r.calls.find(x=>x[0]==='ios-verify'),['ios-verify',42]);assert.equal(r.paywall().busy,false);
});
test('profile loading failure is recoverable and never enables purchases',async()=>{
 const r=checkout({profileFails:true});await r.settle();assert.equal(r.paywall().canPurchase,false);assert.match(r.paywall().catalogError,/Profil/);assert.equal(r.paywall().busy,false);
 r.profileSuccess();r.paywall().onRetry();await r.settle();assert.equal(r.paywall().canPurchase,true);assert.equal(r.paywall().catalogError,'');
});
test('Android never replaces a missing monthly product with an annual purchase',async()=>{
 const r=checkout({platform:'android',missingMonthly:true});await r.settle();assert.equal(r.paywall().prices.monthly,undefined);assert.equal(r.paywall().prices.yearly,'₺987,00');
 await r.paywall().onSubscribe();assert.ok(!r.calls.some(x=>x[0]==='android-purchase'));assert.equal(r.paywall().busy,false);
});
test('Android handles matching receipts once, then uses the verified profile',async()=>{
 const r=checkout({platform:'android'});await r.settle();const v=r.paywall();await Promise.all([v.onSubscribe(),v.onSubscribe()]);
 assert.equal(r.calls.filter(x=>x[0]==='android-purchase').length,1);assert.equal(r.paywall().busy,true);
 await r.callback().onPurchaseSuccess({productId:'duyona_yillik',purchaseToken:'wrong-token'});assert.ok(!r.calls.some(x=>x[0].endsWith('/confirm')));
 const receipt={productId:'duyona_aylik',purchaseToken:'valid-token',purchaseState:'purchased'};await Promise.all([r.callback().onPurchaseSuccess(receipt),r.callback().onPurchaseSuccess(receipt)]);await r.settle();
 assert.equal(r.calls.filter(x=>x[0].endsWith('/confirm')).length,1);assert.equal(r.calls.filter(x=>x[0]==='finish').length,1);assert.equal(r.paywall().active,true);assert.equal(r.paywall().busy,false);
});
test('Android restore confirms a fresh store token without making a purchase',async()=>{
 const r=checkout({platform:'android'});await r.settle();await r.paywall().onRestore();await r.settle();
 const request=r.calls.find(x=>x[0].endsWith('/confirm'));assert.equal(request[1].purchase_token,'restored-token');assert.equal(r.paywall().active,true);assert.ok(!r.calls.some(x=>x[0]==='android-purchase'));
});

test('an Android verification failure preserves restore access and never starts another purchase',async()=>{
 const r=checkout({platform:'android',verificationFails:true});await r.settle();await r.paywall().onSubscribe();
 await r.callback().onPurchaseSuccess({productId:'duyona_aylik',purchaseToken:'paid-token',purchaseState:'purchased'});await r.settle();
 assert.equal(r.paywall().storeActive,true);assert.equal(r.paywall().active,false);assert.equal(r.paywall().busy,false);
 await r.paywall().onSubscribe();assert.equal(r.calls.filter(x=>x[0]==='android-purchase').length,1);
});
test('pending Google Play approval neither verifies nor finishes an unpaid transaction',async()=>{
 const r=checkout({platform:'android'});await r.settle();await r.paywall().onSubscribe();
 await r.callback().onPurchaseSuccess({productId:'duyona_aylik',purchaseToken:'pending-token',purchaseState:'pending'});await r.settle();
 assert.equal(r.paywall().purchasePending,true);assert.equal(r.paywall().active,false);assert.equal(r.paywall().busy,false);
 assert.ok(!r.calls.some(x=>x[0]==='finish'||x[0].endsWith('/confirm')));
});

test('active access from an unknown store asks which store to manage instead of guessing',async()=>{
 const r=checkout({active:true});await r.settle();assert.equal(r.paywall().active,true);r.paywall().onManage();
 assert.equal(r.dialogs.length,1);const buttons=r.dialogs[0][2];await buttons.find(x=>x.text==='Google Play').onPress();await new Promise(resolve=>setImmediate(resolve));
 assert.ok(r.calls.some(x=>x[0]==='open-url'&&x[1]==='https://play.google.com/store/account/subscriptions'));assert.ok(!r.calls.some(x=>x[0]==='ios-purchase'));
});

test('a negative server restore response removes stale active membership from the checkout',async()=>{
 const r=checkout({active:true,sdkActive:true,verificationReturnsFalse:true});await r.settle();assert.equal(r.paywall().active,true);
 await r.paywall().onRestore();await r.settle();assert.equal(r.paywall().active,false);assert.equal(r.paywall().busy,false);
});

test('Apple restore verifies the server even when the entitlement mapping is empty',async()=>{
 const r=checkout({sdkActive:false});await r.settle();await r.paywall().onRestore();await r.settle();
 assert.ok(r.calls.some(x=>x[0]==='ios-restore'));assert.ok(r.calls.some(x=>x[0]==='ios-verify'));assert.equal(r.paywall().active,true);
 assert.ok(!r.calls.some(x=>x[0]==='ios-purchase'));
});
test('an empty Apple entitlement never grants Premium if server verification fails',async()=>{
 const r=checkout({sdkActive:false,verificationFails:true});await r.settle();await r.paywall().onRestore();await r.settle();
 assert.ok(r.calls.some(x=>x[0]==='ios-verify'));assert.equal(r.paywall().active,false);assert.equal(r.paywall().busy,false);
});

test('Apple callback verifies one matching native transaction before finishing it',async()=>{
 const r=checkout();await r.settle();await r.paywall().onSubscribe();
 await r.callback().onPurchaseSuccess({productId:'com.duyona.premium.yearly',purchaseState:'purchased'});assert.ok(!r.calls.some(x=>x[0]==='ios-verify'));
 const receipt={productId:'com.duyona.premium.monthly',purchaseState:'purchased'};
 await Promise.all([r.callback().onPurchaseSuccess(receipt),r.callback().onPurchaseSuccess(receipt)]);await r.settle();
 assert.equal(r.calls.filter(x=>x[0]==='ios-verify').length,1);assert.equal(r.calls.filter(x=>x[0]==='finish').length,1);assert.equal(r.paywall().active,true);
});
test('deferred Apple approval never grants a badge or finishes an unpaid transaction',async()=>{
 const r=checkout();await r.settle();await r.paywall().onSubscribe();
 await r.callback().onPurchaseSuccess({productId:'com.duyona.premium.monthly',purchaseState:'pending'});await r.settle();
 assert.equal(r.paywall().purchasePending,true);assert.equal(r.paywall().active,false);assert.ok(!r.calls.some(x=>x[0]==='finish'||x[0]==='ios-verify'));
});
