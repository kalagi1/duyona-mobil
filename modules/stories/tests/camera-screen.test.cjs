/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
const modes=load('camera/modes.ts'),capture=load('camera/captureController.ts');
function fixture({supported=true,cameraGranted=true,micGranted=true,width=390,height=844}={}){
 let layoutDraft=load('collage/draft.ts').emptyLayout();
 let cursor=0,dirty=false,now=0,nextTimer=1,tree,lastRef,recordResolve,photos=0,stops=0,micRequests=0,settings=0;
 const haptics=[];
 const hooks=[],effects=[],timers=new Map(),listeners=new Set(),backs=new Set(),navigations=[],recordings=[],saved=[],processed=[];
 const equal=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
 const schedule=(fn,ms,interval=0)=>{const id=nextTimer++;timers.set(id,{fn,at:now+ms,interval});return id;};
 const react={
  useRef:value=>{const i=cursor++;return hooks[i]??(hooks[i]={current:value});},
  useState:value=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof value==='function'?value():value;return[hooks[i],update=>{const next=typeof update==='function'?update(hooks[i]):update;if(!Object.is(next,hooks[i])){hooks[i]=next;dirty=true;}}];},
  useCallback:(fn,deps)=>{const i=cursor++;if(!hooks[i]||!equal(hooks[i].deps,deps))hooks[i]={fn,deps};return hooks[i].fn;},
  useEffect:(fn,deps)=>{const i=cursor++;if(!hooks[i]||!equal(hooks[i].deps,deps)){const old=hooks[i];hooks[i]={deps,cleanup:old?.cleanup};effects.push(()=>{hooks[i].cleanup?.();hooks[i].cleanup=fn();});}},
 };
 react.useLayoutEffect=react.useEffect;
 const jsx=(type,props)=>({type,props});
 const permission={granted:cameraGranted,canAskAgain:false},mic={granted:micGranted,canAskAgain:false};
 const AppState={currentState:'active',addEventListener:(_,fn)=>{listeners.add(fn);return{remove:()=>listeners.delete(fn)};}};
 const camera={takePictureAsync:async()=>{photos++;return{uri:'file:///photo.jpg',width:1080,height:1920};},recordAsync:options=>{recordings.push({...options,at:now});return new Promise(resolve=>{recordResolve=resolve;});},stopRecording:()=>{stops++;recordResolve?.({uri:'file:///video.mov'});recordResolve=null;}};
 const native={cameraEffectsVersion:supported?1:undefined,cameraCapabilitiesAsync:async()=>({version:1,boomerang:true,speeds:[.5,1,2],fps:30})};
 const deps={'../ui/StoryProgress':{__esModule:true,default:'StoryProgress'},'../ui/GridIcon':{__esModule:true,default:'GridIcon'},'../ui/StoryIcon':{__esModule:true,default:'Icon'},'./StoryIcon':{__esModule:true,default:'Icon'}, '../feedback/haptics': { storyHaptic:kind=>haptics.push(kind||'selection') },'../ui/StoryActionSheet':{__esModule:true,default:'StoryActionSheet'},


  'expo-file-system/legacy': { deleteAsync: async () => {} },
  react,'react/jsx-runtime':{jsx,jsxs:jsx},
  '../filters/FilterSwipe':{default:'FilterSwipe'},'../filters/NativePreview':{default:'NativePreview',filtersAvailable:()=>false},'../filters/FilterControls':{default:'FilterControls'},'../filters/model':load('filters/model.ts'),
  '../../../app/src/hooks/useAppQueries':{useProfileQuery:()=>({data:{id:12}})},'../drafts/DraftsScreen':{DraftsLink:'DraftsLink'},'@expo/vector-icons':{Ionicons:'Icon'},
  'expo-camera':{CameraView:'CameraView',useCameraPermissions:()=>[permission,async()=>permission,async()=>permission],useMicrophonePermissions:()=>[mic,async()=>{micRequests++;return mic;},async()=>mic]},
  'expo-router':{router:{replace:value=>navigations.push(value),push:value=>navigations.push(value),canGoBack:()=>true,back:()=>navigations.push('back')},useFocusEffect:fn=>react.useEffect(fn,[fn])},
  'expo-status-bar':{StatusBar:'StatusBar'},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:30,bottom:30})},
  'react-native':{ActivityIndicator:'ActivityIndicator',Alert:{alert(){}},findNodeHandle:()=>null,AppState,BackHandler:{addEventListener:(_,fn)=>{backs.add(fn);return{remove:()=>backs.delete(fn)};}},Linking:{openSettings:async()=>{settings++;}},PanResponder:{create:handlers=>({panHandlers:handlers})},Platform:{OS:'ios'},Pressable:'Pressable',ScrollView:'ScrollView',StyleSheet:{create:value=>value,absoluteFill:{}},Text:'Text',View:'View',useWindowDimensions:()=>({width,height})},
  'react-native-svg':{__esModule:true,default:'Svg',Circle:'Circle'},'../export/native':{exportNative:()=>native},'./processing':{processCameraCapture:async(asset,recipe,owner,recovery,onRecovery)=>{processed.push({asset,recipe,owner,recovery});onRecovery('recovery');return'processed-session';}},
  './modes':{...modes,createCameraCountdown:deps=>modes.createCameraCountdown({...deps,now:()=>now,schedule,clear:id=>timers.delete(id)})},'../config':load('config.ts'),
  '../storage/captures':{persistCreateDraft:async owner=>{saved.push({owner});return 'create-session';},inspectVideo:async()=>({kind:'video',uri:'file:///durable-video.mov',width:1080,height:1920,durationMs:1000,hasAudio:micGranted}),persistCapture:async(asset,owner)=>{saved.push({asset,owner});return'session';},persistCollage:async(photos,collage,owner)=>{saved.push({photos,collage,owner});return 'collage';}},
  './captureController':{createCaptureController:deps=>capture.createCaptureController({...deps,now:()=>now,schedule,cancel:id=>timers.delete(id)})},'./zoom':load('camera/zoom.ts'),
  '../collage/draft':load('collage/draft.ts'),'../storage/layoutDraft':{addLayoutPhoto:async(index,photo)=>{layoutDraft=load('collage/draft.ts').putLayoutPhoto(layoutDraft,index,photo);return layoutDraft;},readLayoutDraft:async()=>layoutDraft,updateLayoutDraft:async update=>(layoutDraft=update(layoutDraft))},'./LayoutOverlay':{__esModule:true,default:'LayoutOverlay',LayoutChoices:'LayoutChoices'},
 };
 const module={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../camera/CameraScreen.tsx'),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const FakeDate=class extends Date{static now(){return now;}};
 vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{Date:FakeDate,setTimeout:(fn,ms)=>schedule(fn,ms),clearTimeout:id=>timers.delete(id),setInterval:(fn,ms)=>schedule(fn,ms,ms),clearInterval:id=>timers.delete(id)})(name=>{if(!(name in deps))throw Error(name);return deps[name];},module,module.exports);
 const workspace=module.exports.default();
 function flatten(value){if(Array.isArray(value))return value.flatMap(flatten);if(!value||typeof value!=='object')return[];return[value,...flatten(value.props?.children)];}
 function render(){for(let i=0;i<20;i++){cursor=0;dirty=false;tree=workspace.type(workspace.props);const view=flatten(tree).find(n=>n.type==='CameraView');if(lastRef&&!view)lastRef.current=null;if(view){lastRef=view.props.ref;lastRef.current=camera;}while(effects.length)effects.shift()();if(!dirty)return flatten(tree);}throw Error('render did not settle');}
 function find(label){const node=render().find(n=>n.props?.accessibilityLabel===label);assert.ok(node,label);return node;}
 render();
 const view=render().find(n=>n.type==='CameraView');if(view)view.props.onCameraReady();render();
 return{
  render,find,haptics,recordings,saved,processed,navigations,get photos(){return photos;},get stops(){return stops;},get micRequests(){return micRequests;},get settings(){return settings;},
  tap(label){const node=find(label);assert.ok(!node.props.disabled,`${label} disabled`);node.props.onPress();render();},
  async flush(){for(let i=0;i<8;i++){await new Promise(resolve=>setImmediate(resolve));render();}},
  advance(ms){const end=now+ms;while(true){const item=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!item||item[1].at>end)break;const[id,t]=item;now=t.at;timers.delete(id);if(t.interval)timers.set(id,{...t,at:now+t.interval});t.fn();render();}now=end;render();},
  background(){AppState.currentState='background';[...listeners].forEach(fn=>fn('background'));render();},
  swipe(dx,dy=0){const node=render().find(n=>n.props?.onPanResponderRelease);node.props.onPanResponderGrant({nativeEvent:{touches:[{pageX:10,pageY:10}]}});node.props.onPanResponderRelease({}, {dx,dy});render();},
  back(){[...backs].forEach(fn=>fn());render();},
  dispose(){hooks.forEach(h=>h?.cleanup?.());},
 };
}
test('one camera handles normal photo taps and hold/release video without a duplicate photo',async()=>{
 const f=fixture();await f.flush();assert.equal(f.render().filter(n=>n.type==='CameraView').length,1);
 const shutter=f.find('Fotoğraf çek; video için basılı tut');shutter.props.onPressIn();shutter.props.onPressOut();shutter.props.onPress();await f.flush();assert.equal(f.photos,1);assert.equal(f.micRequests,0);assert.equal(f.saved[0].owner,12);f.dispose();
 const v=fixture();await v.flush();const hold=v.find('Fotoğraf çek; video için basılı tut');hold.props.onPressIn();hold.props.onLongPress();await v.flush();assert.equal(v.recordings.length,1);assert.equal(v.recordings[0].maxDuration,60);
 v.find('Kaydı durdur').props.onPressOut();v.advance(500);await v.flush();assert.equal(v.stops,1);assert.equal(v.photos,0);assert.equal(v.saved.length,1);v.dispose();
});
test('hands-free release keeps recording; second tap stops and recording locks navigation/mode switching',async()=>{
 const f=fixture();await f.flush();f.tap('Eller Serbest çekim modu');f.tap('Eller Serbest çekimini başlat');await f.flush();
 f.find('Kaydı durdur').props.onPressOut();f.advance(500);assert.equal(f.stops,0);assert.equal(f.find('Galeriyi aç').props.disabled,true);assert.equal(f.find('Kamerayı değiştir').props.disabled,true);
 f.swipe(-100);assert.equal(f.find('Eller Serbest çekim modu').props.accessibilityState.selected,true);f.back();assert.deepEqual(f.navigations,[]);
 f.tap('Kaydı durdur');f.advance(1);await f.flush();assert.equal(f.stops,1);assert.equal(f.saved.length,1);f.dispose();
});
test('3/10 second timers fire once, cancel on background/back, and never take a late photo',async()=>{
 const f=fixture();await f.flush();f.tap('Zamanlayıcı çekim modu');f.tap('Zamanlayıcı çekimini başlat');f.advance(2999);assert.equal(f.photos,0);f.advance(1);await f.flush();assert.equal(f.photos,1);f.dispose();
 const c=fixture();await c.flush();c.tap('Zamanlayıcı çekim modu');c.tap('Kamera ayarları');c.tap('Zamanlayıcı 3 saniye');c.tap('Zamanlayıcı çekimini başlat');c.advance(4000);c.background();c.advance(10000);await c.flush();assert.equal(c.photos,0);c.dispose();
 const b=fixture();await b.flush();b.tap('Zamanlayıcı çekim modu');b.tap('Zamanlayıcı çekimini başlat');b.back();b.advance(5000);await b.flush();assert.equal(b.photos,0);assert.deepEqual(b.navigations,[]);b.dispose();
});
test('Boomerang and speed recipes reach real processing; unsupported builds hide those controls',async()=>{
 const f=fixture();await f.flush();f.tap('Boomerang çekim modu');assert.equal(f.render().find(n=>n.type==='CameraView').props.mute,true);f.tap('Boomerang çekimini başlat');await f.flush();assert.equal(f.recordings[0].maxDuration,2);f.advance(500);f.tap('Kaydı durdur');f.advance(1);await f.flush();assert.deepEqual(JSON.parse(JSON.stringify(f.processed[0].recipe)),{mode:'boomerang',speed:1});assert.equal(f.saved.length,0);f.dispose();
 const s=fixture();await s.flush();s.tap('Kamera ayarları');s.tap('Çekim hızı 1x');s.tap('Çekim hızı 2x');s.tap('Eller Serbest çekim modu');s.tap('Eller Serbest çekimini başlat');await s.flush();assert.equal(s.recordings[0].maxDuration,30);s.advance(500);s.tap('Kaydı durdur');s.advance(1);await s.flush();assert.equal(s.processed[0].recipe.speed,.5);s.dispose();
 const old=fixture({supported:false});await old.flush();assert.ok(!old.render().some(n=>/Boomerang çekim|Çekim hızı/.test(n.props?.accessibilityLabel||'')));old.dispose();
});
test('background safely stops hands-free recording and suppresses editor navigation until foreground',async()=>{
 const f=fixture();await f.flush();f.tap('Eller Serbest çekim modu');f.tap('Eller Serbest çekimini başlat');await f.flush();f.background();f.advance(500);await f.flush();assert.equal(f.stops,1);assert.equal(f.saved.length,1);assert.deepEqual(f.navigations,[]);f.dispose();
});
test('denied camera permission offers settings and never starts a hidden recording',async()=>{
 const f=fixture({cameraGranted:false});await f.flush();f.tap('Kamera izni ver');await f.flush();assert.equal(f.settings,1);assert.equal(f.recordings.length,0);assert.equal(f.photos,0);assert.equal(f.render().filter(n=>n.type==='CameraView').length,0);f.dispose();
});

test('Create Mode opens an owned editor draft without camera permission', async () => {
 const f=fixture({cameraGranted:false});
 f.tap('Fotoğrafsız Story oluştur');await f.flush();
 assert.equal(f.saved[0].owner,12);assert.equal(f.photos,0);
 assert.equal(f.navigations[0].pathname,'/story/editor');
 assert.equal(f.navigations[0].params.sessionId,'create-session');f.dispose();
});

test('grid uses the normal story frame and template picker opens on demand', async () => {
 for (const [width,height] of [[390,844],[360,640],[430,932]]) {
  const f=fixture({width,height});await f.flush();
  const normal=f.render().find(n=>n.props?.testID==='story-camera-frame').props.style;
  assert.equal(normal.top,30);assert.ok(normal.height<height);
  if(height>=844){assert.equal(normal.left,0);assert.equal(normal.width,width);}
  assert.ok(Math.abs(normal.width/normal.height-9/16)<0.001);
  f.tap('Layout modu');await f.flush();
  assert.ok(!f.render().some(n=>n.type==='LayoutChoices'));
  for (const template of load('collage/draft.ts').cameraTemplates()) {
   f.tap('Grid şablonunu değiştir');
   assert.equal(f.find('Grid şablonunu değiştir').props.accessibilityState.expanded,true);
   f.render().find(n=>n.type==='LayoutChoices').props.onChoose(template.id);await f.flush();
   assert.ok(!f.render().some(n=>n.type==='LayoutChoices'));
   const overlay=f.render().find(n=>n.type==='LayoutOverlay');
   assert.equal(overlay.props.width,normal.width);assert.equal(overlay.props.height,normal.height);
   const frame=template.frames[overlay.props.cameraCell];
   const preview=f.render().find(n=>n.type==='CameraView').props.style;
   assert.equal(preview.left,frame.x*normal.width);
   assert.equal(preview.top,frame.y*normal.height);
   assert.equal(preview.width,frame.width*normal.width);
   assert.equal(preview.height,frame.height*normal.height);
  }
  f.tap('Layout modu');await f.flush();
  assert.ok(!f.render().some(n=>n.type==='LayoutOverlay'));
  assert.deepEqual(f.render().find(n=>n.props?.testID==='story-camera-frame').props.style,normal);
  assert.equal(normal.borderRadius,24);assert.equal(normal.overflow,'hidden');
  assert.ok(normal.top+normal.height<=height-94);
  const root=f.render()[0];root.props.onLayout({nativeEvent:{layout:{width:width-20,height:height-40}}});
  const resized=f.render().find(n=>n.props?.testID==='story-camera-frame').props.style;
  assert.ok(resized.left+resized.width<=width-20);assert.ok(resized.top+resized.height<=height-40-94);
  f.dispose();
 }
});

test('reference layout keeps shutter inside the frame and gallery and flip in the footer', async()=>{
 const f=fixture();await f.flush();
 const nodes=f.render(),frame=nodes.find(n=>n.props?.testID==='story-camera-frame').props.style;
 const shutterRow=nodes.find(n=>Array.isArray(n.props?.style)&&n.props.style[1]?.top===frame.top+frame.height-104);
 assert.ok(shutterRow);assert.ok(shutterRow.props.style[1].top+86<frame.top+frame.height);
 assert.ok(nodes.some(n=>n.type==='StatusBar'&&n.props.style==='light'&&!n.props.hidden));
 for(const label of ['Galeriyi aç','Kamerayı değiştir']){
  const parent=nodes.find(n=>[n.props?.children].flat().some(c=>c?.props?.accessibilityLabel===label));
  assert.ok(parent.props.style.bottom>=30);
 }
 f.dispose();
});

test('empty grid cells activate immediately; completed layout confirms from the shutter and supports undo',async()=>{
 const f=fixture();await f.flush();f.tap('Layout modu');await f.flush();
 assert.ok(!f.render().some(n=>n.type==='LayoutChoices'));
 f.render().find(n=>n.type==='LayoutOverlay').props.onCell(1);await f.flush();
 assert.equal(f.render().find(n=>n.type==='LayoutOverlay').props.cameraCell,1);
 assert.ok(!f.render().some(n=>n.type==='StoryActionSheet'));
 for(let i=0;i<4;i++){f.tap('Seçili karoya fotoğraf çek');await f.flush();f.advance(1000);}
 assert.equal(f.find('Layout tamamla').props.disabled,false);
 assert.equal(f.render().filter(n=>n.props?.accessibilityLabel==='Layout tamamla').length,1);
 f.tap('Son kareyi geri al');await f.flush();
 assert.ok(!f.render().some(n=>n.props?.accessibilityLabel==='Layout tamamla'));
 f.tap('Seçili karoya fotoğraf çek');await f.flush();
 f.render().find(n=>n.type==='LayoutOverlay').props.onCell(2);
 const menu=f.render().find(n=>n.type==='StoryActionSheet').props;
 assert.equal(menu.menu.title,'3. kare');menu.onClose();
 f.tap('Layout tamamla');await f.flush();
 assert.equal(f.saved.at(-1).photos.length,4);assert.equal(f.saved.at(-1).owner,12);
 assert.equal(f.navigations.at(-1).params.sessionId,'collage');f.dispose();
});
test('selecting the same grid again clears captured tiles and restarts the camera at tile zero',async()=>{
 const f=fixture();await f.flush();
 f.tap('Layout modu');await f.flush();
 f.tap('Seçili karoya fotoğraf çek');await f.flush();
 let overlay=f.render().find(node=>node.type==='LayoutOverlay');
 assert.equal(overlay.props.draft.slots.filter(Boolean).length,1);
 f.tap('Grid şablonunu değiştir');
 const picker=f.render().find(node=>node.type==='LayoutChoices');
 picker.props.onChoose(overlay.props.draft.templateId);await f.flush();
 overlay=f.render().find(node=>node.type==='LayoutOverlay');
 assert.equal(overlay.props.draft.slots.filter(Boolean).length,0);
 assert.equal(overlay.props.cameraCell,0);
 assert.ok(!f.render().some(node=>node.props?.accessibilityLabel==='Son kareyi geri al'));
 f.dispose();
});
test('capture tools show Grid and Text while camera settings open explicitly',async()=>{
 const f=fixture();await f.flush();assert.ok(!f.render().some(n=>n.props?.accessibilityLabel==='Çekim hızı 1x'));
 assert.ok(!f.render().some(node=>['Kamera filtreleri','Araçları daralt','Araçları genişlet'].includes(node.props?.accessibilityLabel)));
 assert.ok(f.find('Fotoğrafsız Story oluştur'));
 assert.ok(f.find('Layout modu'));
 assert.ok(f.find('Layout modu'));f.tap('Kamera ayarları');assert.ok(f.find('Çekim hızı 1x'));
 f.tap('Kamera ayarları');assert.ok(!f.render().some(n=>n.props?.accessibilityLabel==='Çekim hızı 1x'));f.dispose();
});

test('dragging modes selects during scroll, ticks once per change, and captures the selected recipe',async()=>{
 const f=fixture();await f.flush();
 const strip=()=>f.render().find(n=>n.props?.testID==='story-mode-strip').props;
 assert.equal(strip().snapToInterval,124);
 strip().onScrollBeginDrag();strip().onScroll({nativeEvent:{contentOffset:{x:124}}});
 assert.equal(f.find('Boomerang çekim modu').props.accessibilityState.selected,true);
 assert.equal(f.haptics.filter(h=>h==='selection').length,1);
 strip().onScroll({nativeEvent:{contentOffset:{x:130}}});
 assert.equal(f.haptics.filter(h=>h==='selection').length,1);
 strip().onMomentumScrollEnd({nativeEvent:{contentOffset:{x:124}}});
 f.tap('Boomerang çekimini başlat');await f.flush();assert.equal(f.recordings[0].maxDuration,2);
 strip().onScrollBeginDrag();strip().onScroll({nativeEvent:{contentOffset:{x:248}}});
 assert.equal(f.find('Boomerang çekim modu').props.accessibilityState.selected,true);
 assert.equal(f.haptics.filter(h=>h==='selection').length,1);
 f.advance(500);f.tap('Kaydı durdur');f.advance(1);await f.flush();
 assert.equal(f.processed[0].recipe.mode,'boomerang');f.dispose();
});
test('scroll selects hands-free and timer; repeated taps and programmatic scroll do not tick',async()=>{
 const f=fixture();await f.flush();
 const strip=()=>f.render().find(n=>n.props?.testID==='story-mode-strip').props;
 strip().onScrollBeginDrag();strip().onScroll({nativeEvent:{contentOffset:{x:248}}});
 strip().onMomentumScrollEnd({nativeEvent:{contentOffset:{x:248}}});
 assert.equal(f.find('Eller Serbest çekim modu').props.accessibilityState.selected,true);
 f.tap('Eller Serbest çekim modu');assert.equal(f.haptics.length,1);
 strip().onScroll({nativeEvent:{contentOffset:{x:0}}});
 assert.equal(f.find('Eller Serbest çekim modu').props.accessibilityState.selected,true);
 f.tap('Eller Serbest çekimini başlat');await f.flush();f.find('Kaydı durdur').props.onPressOut();
 f.advance(500);assert.equal(f.stops,0);f.tap('Kaydı durdur');f.advance(1);await f.flush();f.dispose();
 const t=fixture({supported:false});await t.flush();const s=()=>t.render().find(n=>n.props?.testID==='story-mode-strip').props;
 s().onScrollBeginDrag();s().onScroll({nativeEvent:{contentOffset:{x:248}}});s().onMomentumScrollEnd({nativeEvent:{contentOffset:{x:248}}});
 assert.equal(t.find('Zamanlayıcı çekim modu').props.accessibilityState.selected,true);
 t.tap('Zamanlayıcı çekimini başlat');t.advance(3000);await t.flush();assert.equal(t.photos,1);t.dispose();
});

test('Boomerang stops automatically at two seconds even when native maxDuration does not resolve',async()=>{
 const f=fixture();await f.flush();f.tap('Boomerang çekim modu');f.tap('Boomerang çekimini başlat');await f.flush();
 assert.equal(f.recordings.length,1);f.advance(1999);assert.equal(f.stops,0);
 f.advance(1);await f.flush();assert.equal(f.stops,1);assert.equal(f.processed.length,1);assert.equal(f.processed[0].recipe.mode,'boomerang');
 f.advance(5000);await f.flush();assert.equal(f.stops,1);assert.equal(f.processed.length,1);f.dispose();
});
test('recording timer sits below the flash row and cannot intercept its touches',async()=>{
 const f=fixture();await f.flush();f.tap('Eller Serbest çekim modu');f.tap('Eller Serbest çekimini başlat');await f.flush();
 const nodes=f.render();const timer=nodes.find(n=>n.props?.pointerEvents==='none'&&Array.isArray(n.props.style)&&n.props.style[1]?.top===52);
 assert.ok(timer);assert.equal(timer.props.style[1].position,'absolute');
 f.advance(500);f.tap('Kaydı durdur');f.advance(1);await f.flush();f.dispose();
});
