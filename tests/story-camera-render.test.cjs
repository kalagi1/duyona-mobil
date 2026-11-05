const test=require('node:test'),assert=require('node:assert/strict');
const {createCameraRenderer}=require('./helpers/story-camera-render.cjs');
async function boot(options){const r=createCameraRenderer(options);await r.settle();r.ready();await r.settle();return r;}

test('real screen mounts a full-bleed native camera, keeps safe-area controls, and flips both lenses',async()=>{
  const r=await boot();try{
    assert.equal(r.cameraViews.length,1);assert.deepEqual(r.cameraViews[0].style,{position:'absolute',top:0,left:0,right:0,bottom:0});assert.equal(r.cameraViews[0].facing,'back');
    r.button('Ön ve arka kamerayı değiştir').onPress();await r.settle();r.ready();await r.settle();
    assert.equal(r.cameraViews[0].facing,'front');assert.equal(r.cameraViews[0].mirror,true);assert.equal(r.buttons.some(b=>/^Flaş:/.test(b.accessibilityLabel||'')),false);
    r.button('Ön ve arka kamerayı değiştir').onPress();await r.settle();r.ready();await r.settle();assert.equal(r.cameraViews[0].facing,'back');
  }finally{r.unmount();await r.settle();}
});
test('photo tap previews the actual captured URI, removes the camera, and confirms into the existing callback',async()=>{
  const r=await boot();try{
    r.tap();await r.settle();assert.equal(r.calls.photos.length,1);assert.equal(r.cameraViews.length,0);assert.equal(r.calls.delivered.length,0);
    const image=r.views.find(v=>v.type==='Image');assert.equal(image.props.source.uri,'file:///real/camera-photo.jpg');image.props.onLoad();await r.settle();
    assert.equal(r.button('Çekilen medyayı kullan').disabled,false);await r.button('Çekilen medyayı kullan').onPress();await r.settle();assert.equal(r.calls.delivered[0].uri,'file:///real/camera-photo.jpg');
  }finally{r.unmount();await r.settle();}assert.equal(r.calls.deleted.length,0);
});
test('hold recording keeps the same native session until stop and provides a video review with real metadata',async()=>{
  const r=await boot();try{
    const shutter=r.buttons.find(b=>b.delayLongPress);shutter.onPressIn();shutter.onLongPress();await r.settle();r.ready();await r.settle();
    assert.equal(r.state.status,'recording');const generation=r.state.generation;assert.equal(r.cameraViews[0].mode,'video');assert.equal(r.cameraViews[0].mute,false);
    r.button('Flaş: kapalı').onPress();await r.settle();assert.equal(r.cameraViews[0].enableTorch,true);assert.equal(r.state.generation,generation);assert.equal(r.calls.videos.length,1);
    assert.equal(r.button('Ön ve arka kamerayı değiştir').disabled,true);assert.equal(r.button('Duyona Story galerisini aç').disabled,true);
    r.buttons.find(b=>b.delayLongPress).onPressOut();await r.settle();assert.equal(r.calls.stops,1);assert.equal(r.cameraViews.length,0);assert.equal(r.calls.photos.length,0);
    assert.ok(r.views.find(v=>v.type==='VideoView'&&v.props.nativeControls));assert.equal(r.state.captured.duration,1250);assert.equal(r.state.captured.width,720);
    await r.button('Çekilen medyayı kullan').onPress();assert.equal(r.calls.delivered[0].type,'video');
  }finally{r.unmount();await r.settle();}
});
test('gallery shortcut invokes the custom gallery callback and leaves no active camera',async()=>{
  const r=await boot();try{r.button('Duyona Story galerisini aç').onPress();await r.settle();assert.equal(r.calls.gallery,1);assert.equal(r.cameraViews.length,0);}finally{r.unmount();await r.settle();}
});
test('permanently denied camera permission shows Settings and still permits custom gallery access',async()=>{
  const r=createCameraRenderer({permission:{granted:false,canAskAgain:false}});try{
    await r.settle();assert.equal(r.cameraViews.length,0);const settings=r.buttons.find(b=>b.onPress&&!b.accessibilityLabel);await settings.onPress();assert.equal(r.calls.settings,1);assert.equal(r.calls.cameraRequests,0);
    r.setCameraAccess({granted:true,canAskAgain:true});r.foreground('active');await r.settle();r.ready();await r.settle();assert.equal(r.cameraViews.length,1);
  }finally{r.unmount();await r.settle();}
});
test('focus loss and backgrounding unmount the camera and cancel recordings without editor delivery',async()=>{
  const r=await boot();try{
    const shutter=r.buttons.find(b=>b.delayLongPress);shutter.onPressIn();shutter.onLongPress();await r.settle();r.ready();await r.settle();
    r.foreground('background');await r.settle();assert.equal(r.calls.stops,1);assert.equal(r.cameraViews.length,0);assert.equal(r.calls.delivered.length,0);
    r.foreground('active');await r.settle();r.ready();await r.settle();r.focus(false);await r.settle();assert.equal(r.cameraViews.length,0);
  }finally{r.unmount();await r.settle();}
});
test('effect replay preserves the live controller while real unmount releases it',async()=>{
  const r=await boot();try{r.replayEffects();await r.settle();r.ready();await r.settle();r.tap();await r.settle();assert.equal(r.calls.photos.length,1);}finally{r.unmount();await r.settle();}
});

test('releasing before a microphone lookup resolves never opens a late permission prompt',async()=>{
  const r=await boot();try{
    let resolve;const pending=new Promise(done=>{resolve=done;});r.setMicAccess(pending);
    const shutter=r.buttons.find(b=>b.delayLongPress);shutter.onPressIn();shutter.onLongPress();shutter.onPressOut();
    resolve({granted:false,canAskAgain:true});await r.settle();
    assert.equal(r.calls.micRequests,0);assert.equal(r.calls.videos.length,0);assert.equal(r.calls.photos.length,0);
  }finally{r.unmount();await r.settle();}
});
test('mount failure exposes retry and keeps a route to the custom media picker',async()=>{
  const r=await boot();try{
    r.cameraViews[0].onMountError({message:'Kamera meşgul'});await r.settle();assert.equal(r.cameraViews.length,0);assert.equal(r.state.status,'error');
    const retry=r.buttons.find(b=>!b.accessibilityLabel&&b.onPress);retry.onPress();await r.settle();r.ready();await r.settle();assert.equal(r.cameraViews.length,1);
    r.button('Duyona Story galerisini aç').onPress();assert.equal(r.calls.gallery,1);
  }finally{r.unmount();await r.settle();}
});

test('photo and video reviews have a full-screen parent using the installed native StyleSheet API',async()=>{
  const assertFill=style=>{
    assert.equal(style.position,'absolute');
    for(const edge of ['top','left','right','bottom'])assert.equal(style[edge],0,edge);
  };
  for(const type of ['image','video']){
    const r=await boot();try{
      if(type==='image')r.tap();
      else {
        const shutter=r.buttons.find(b=>b.delayLongPress);shutter.onPressIn();shutter.onLongPress();
        await r.settle();r.ready();await r.settle();r.buttons.find(b=>b.delayLongPress).onPressOut();
      }
      await r.settle();
      const review=r.styleSheets.find(styles=>styles.root&&styles.footer&&styles.use);
      assert.ok(review);assertFill(review.root);assertFill(review.loading);
      assert.ok(r.views.some(view=>view.type==='View'&&view.props.style===review.root));
      const media=r.views.find(view=>view.type===(type==='image'?'Image':'VideoView'));
      assert.ok(media);assertFill(media.props.style);
      assert.equal(r.state.captured.type,type);
      const screen=r.styleSheets.find(styles=>styles.captureFlash&&styles.shutter);
      assertFill(screen.loading);assertFill(screen.captureFlash);
    }finally{r.unmount();await r.settle();}
  }
});

const flatten=style=>Object.assign({},...(Array.isArray(style)?style.flat(Infinity):[style]).filter(Boolean));
test('camera chrome fits compact, notched, home-button and tall phones while preview stays edge to edge',async()=>{
  const devices=[
    {width:320,height:568,insets:{top:20,bottom:0,left:0,right:0}},
    {width:393,height:852,insets:{top:59,bottom:34,left:0,right:0}},
    {width:375,height:667,insets:{top:20,bottom:0,left:0,right:0}},
    {width:320,height:640,insets:{top:24,bottom:24,left:0,right:0}},
    {width:412,height:915,insets:{top:32,bottom:24,left:0,right:0}},
    {width:844,height:390,insets:{top:0,bottom:21,left:44,right:44}},
  ];
  for(const device of devices){
    const r=await boot(device);try{
      assert.deepEqual(r.cameraViews[0].style,{position:'absolute',top:0,left:0,right:0,bottom:0});
      const styles=r.styleSheets.find(s=>s.shutter&&s.topShade);
      assert.equal(styles.root.borderRadius,undefined);
      const header=flatten(r.views.find(v=>Array.isArray(v.props.style)&&v.props.style[0]===styles.header).props.style);
      assert.equal(header.top,device.insets.top+8);
      assert.ok(header.paddingHorizontal>=Math.max(device.insets.left,device.insets.right));
      const bottom=flatten(r.views.find(v=>v.type==='AnimatedView'&&Array.isArray(v.props.style)&&v.props.style[0]===styles.bottom).props.style);
      assert.ok(bottom.paddingBottom>=device.insets.bottom);
      const shutter=flatten(r.buttons.find(b=>b.delayLongPress).style);
      assert.ok(shutter.width>=68&&shutter.width<=86);assert.equal(shutter.width,shutter.height);
      assert.ok(r.views.some(v=>v.type==='AnimatedView'&&v.props.style?.width===shutter.width-14&&v.props.style.backgroundColor==='#FFFFFF'));
      for(const control of ['Kamerayı kapat','Kamera seçenekleri','Ön ve arka kamerayı değiştir']){
        const target=flatten(r.button(control).style);assert.ok(target.width>=44&&target.height>=44);
      }
      assert.ok(r.views.some(v=>v.type==='GestureDetector'&&v.props.gesture.type==='pan'));
      assert.equal(styles.root.backgroundColor,'#000');
      assert.equal(r.button('Fotoğraf modu').accessibilityState.selected,true);
    }finally{r.unmount();await r.settle();}
  }
});
test('pinch controls zoom and compact options retain timer; flip resets the original controller',async()=>{
  const r=await boot();try{
    const pinch=r.gestures.findLast(g=>g.type==='pinch'&&g.config.enabled);
    pinch.callbacks.onStart();pinch.callbacks.onUpdate({scale:2});await r.settle();assert.equal(r.cameraViews[0].zoom,.24);
    pinch.callbacks.onEnd({scale:1});pinch.callbacks.onFinalize();await r.settle();assert.equal(r.cameraViews[0].zoom,0);
    r.button('Kamera seçenekleri').onPress();await r.settle();
    assert.equal(r.button('Kamera seçenekleri').accessibilityState.expanded,true);
    r.button('Zamanlayıcı: kapalı').onPress();await r.settle();assert.equal(r.state.photoDelay,3);
    r.button('Zamanlayıcı: 3 saniye').onPress();await r.settle();assert.equal(r.state.photoDelay,10);
    r.button('Zamanlayıcı: 10 saniye').onPress();await r.settle();assert.equal(r.state.photoDelay,0);
    r.button('Kamera seçeneklerini kapat').onPress();await r.settle();
    assert.equal(r.button('Kamera seçenekleri').accessibilityState.expanded,false);
    r.button('Flaş: kapalı').onPress();await r.settle();r.button('Flaş: açık').onPress();await r.settle();
    assert.equal(r.cameraViews[0].flash,'auto');
    r.button('Ön ve arka kamerayı değiştir').onPress();await r.settle();r.ready();await r.settle();
    assert.equal(r.cameraViews[0].facing,'front');assert.equal(r.cameraViews[0].zoom,0);assert.equal(r.cameraViews[0].flash,'off');
  }finally{r.unmount();await r.settle();}
});
test('white video shutter starts and stops once and native torch remains live while recording',async()=>{
  const r=await boot();try{
    r.button('Video modu').onPress();await r.settle();r.ready();await r.settle();
    assert.equal(r.button('Video modu').accessibilityState.selected,true);
    r.tap();await r.settle();r.ready();await r.settle();
    assert.equal(r.state.status,'recording');
    assert.equal(r.calls.videos.length,1);
    assert.equal(r.button('Fotoğraf modu').disabled,true);
    assert.equal(r.button('Kamera seçenekleri').disabled,true);
    const pinch=r.gestures.findLast(g=>g.type==='pinch'&&g.config.enabled);pinch.callbacks.onStart();pinch.callbacks.onEnd({scale:2});pinch.callbacks.onFinalize();await r.settle();assert.equal(r.cameraViews[0].zoom,.24);
    r.button('Flaş: kapalı').onPress();await r.settle();assert.equal(r.cameraViews[0].enableTorch,true);
    assert.ok(r.views.some(v=>v.type==='Text'&&String(v.props.children).includes(' / ')));
    r.tap();r.tap();await r.settle();assert.equal(r.calls.stops,1);assert.equal(r.calls.photos.length,0);
  }finally{r.unmount();await r.settle();}
});
test('capture animations use Reanimated and rapid taps cannot create overlapping photos',async()=>{
  const r=await boot();try{
    assert.ok(r.animations.some(a=>a.duration===180&&a.toValue===0&&a.driver==='reanimated'));
    r.tap();r.tap();await r.settle();
    assert.equal(r.calls.photos.length,1);assert.equal(r.calls.videos.length,0);
    assert.ok(r.animations.some(a=>a.duration===90&&a.toValue===.94&&a.driver==='reanimated'));
    assert.ok(r.animations.some(a=>a.duration===160&&a.toValue===0&&a.driver==='reanimated'));
  }finally{r.unmount();await r.settle();}
});
test('gallery button displays the provided library thumbnail without requesting library access',async()=>{
  const r=await boot({galleryThumbnail:{id:'allowed',uri:'ph://allowed',thumbnailUri:'file:///thumb.jpg'}});try{
    const image=r.views.find(v=>v.type==='Image');assert.equal(image.props.source.uri,'file:///thumb.jpg');assert.equal(image.props.contentFit,'cover');
    r.button('Duyona Story galerisini aç').onPress();await r.settle();assert.equal(r.calls.gallery,1);assert.equal(r.cameraViews.length,0);
  }finally{r.unmount();await r.settle();}
});
test('denied microphone keeps photo capture and a working settings route',async()=>{
  const r=await boot({microphone:{granted:false,canAskAgain:false}});try{
    const shutter=r.buttons.find(b=>b.delayLongPress);shutter.onPressIn();shutter.onLongPress();await r.settle();shutter.onPressOut();await r.settle();
    assert.equal(r.calls.videos.length,0);assert.equal(r.state.permissionIssue,'microphone');
    const settings=r.buttons.find(b=>!b.accessibilityLabel&&b.onPress);assert.ok(settings);await settings.onPress();assert.equal(r.calls.settings,1);
    r.tap();await r.settle();assert.equal(r.calls.photos.length,1);
  }finally{r.unmount();await r.settle();}
});

test('starting camera has close on the left, flash and lens on the right, and no opaque startup mask',async()=>{
 const r=await boot();try{
  const close=r.buttons.indexOf(r.button('Kamerayı kapat'));
  const flash=r.buttons.indexOf(r.button('Flaş: kapalı'));
  const flip=r.buttons.indexOf(r.button('Ön ve arka kamerayı değiştir'));
  assert.ok(close<flip&&flip<flash);
  const styles=r.styleSheets.find(s=>s.cameraReveal);
  assert.equal(styles.cameraReveal.backgroundColor,'#FFFFFF10');
 }finally{r.unmount();await r.settle();}
});
test('rapid gallery and close taps deliver only one navigation callback and release the camera',async()=>{
 const r=await boot();try{
  const gallery=r.button('Duyona Story galerisini aç').onPress,close=r.button('Kamerayı kapat').onPress;
  gallery();gallery();close();await r.settle();
  assert.equal(r.calls.gallery,1);assert.equal(r.calls.closed,0);assert.equal(r.cameraViews.length,0);
 }finally{r.unmount();await r.settle();}
});

test('mode gestures swipe between photo and video and reject another switch during camera preparation',async()=>{
  const r=await boot();try{
    const pan=r.gestures.findLast(g=>g.type==='pan'&&g.config.enabled);
    assert.deepEqual(pan.config.activeOffsetX,[-14,14]);assert.deepEqual(pan.config.failOffsetY,[-12,12]);assert.equal(pan.config.maxPointers,1);
    pan.callbacks.onEnd({translationX:-45,velocityX:0});await r.settle();assert.equal(r.state.mode,'video');
    const generation=r.state.generation;pan.callbacks.onEnd({translationX:45,velocityX:0});await r.settle();assert.equal(r.state.generation,generation);
    r.ready();await r.settle();
    const back=r.gestures.findLast(g=>g.type==='pan'&&g.config.enabled);back.callbacks.onEnd({translationX:40,velocityX:0});await r.settle();assert.equal(r.state.mode,'picture');
    assert.ok(r.animations.some(a=>a.duration===160&&a.toValue===80&&a.driver==='reanimated'));
  }finally{r.unmount();await r.settle();}
});
test('pinch finalizes the requested zoom, exposes reset, and preserves the live camera generation',async()=>{
  const r=await boot();try{
    const pinch=r.gestures.findLast(g=>g.type==='pinch'&&g.config.enabled),generation=r.state.generation;
    pinch.callbacks.onStart();pinch.callbacks.onUpdate({scale:2});pinch.callbacks.onEnd({scale:4});pinch.callbacks.onFinalize();await r.settle();
    assert.equal(r.cameraViews[0].zoom,.48);assert.equal(r.state.generation,generation);
    r.button('Yakınlaştırma yüzde 48, sıfırla').onPress();await r.settle();assert.equal(r.state.zoom,0);assert.equal(r.state.generation,generation);
  }finally{r.unmount();await r.settle();}
});
test('dragging a hold off the shutter and back cannot become a photo while microphone permission is pending',async()=>{
  const r=await boot();try{
    let resolve;const pending=new Promise(done=>{resolve=done;});r.setMicAccess(pending);
    const shutter=r.buttons.find(b=>b.delayLongPress);assert.equal(shutter.pressRetentionOffset,0);
    shutter.onTouchStart();shutter.onPressIn();shutter.onLongPress();shutter.onPressOut();
    shutter.onPressIn();shutter.onPressOut();shutter.onPress();await r.settle();
    assert.equal(r.calls.photos.length,0);assert.equal(r.calls.videos.length,0);
    resolve({granted:true,canAskAgain:true});await r.settle();assert.equal(r.calls.videos.length,0);
    r.tap();await r.settle();assert.equal(r.calls.photos.length,1);
  }finally{r.unmount();await r.settle();}
});
test('a cancelled shutter touch is ignored and the next real tap still takes exactly one photo',async()=>{
  const r=await boot();try{
    const shutter=r.buttons.find(b=>b.delayLongPress);shutter.onTouchStart();shutter.onPressIn();shutter.onTouchCancel();shutter.onPress();await r.settle();
    assert.equal(r.calls.photos.length,0);r.tap();await r.settle();assert.equal(r.calls.photos.length,1);
  }finally{r.unmount();await r.settle();}
});
test('camera geometry and readiness callbacks stay stable when opening and closing compact UI tools',async()=>{
  const r=await boot();try{
    const callback=r.cameraViews[0].onCameraReady;
    const scene=r.views.find(v=>v.type==='View'&&v.props.style?.width&&v.props.style?.position==='absolute').props.style;
    r.button('Kamera seçenekleri').onPress();await r.settle();
    assert.equal(r.cameraViews[0].onCameraReady,callback);
    assert.equal(r.views.find(v=>v.type==='View'&&v.props.style?.width&&v.props.style?.position==='absolute').props.style,scene);
    r.button('Kamera seçeneklerini kapat').onPress();await r.settle();assert.equal(r.cameraViews[0].onCameraReady,callback);
  }finally{r.unmount();await r.settle();}
});
test('gallery chrome fades through Reanimated and rapid navigation still dispatches only one existing callback',async()=>{
  const r=await boot();try{
    const gallery=r.button('Duyona Story galerisini aç').onPress,close=r.button('Kamerayı kapat').onPress;
    gallery();gallery();close();await r.settle();
    assert.equal(r.calls.gallery,1);assert.equal(r.calls.closed,0);assert.equal(r.cameraViews.length,0);
    assert.ok(r.animations.some(a=>a.duration===120&&a.toValue===0&&a.driver==='reanimated'));
  }finally{r.unmount();await r.settle();}
});
