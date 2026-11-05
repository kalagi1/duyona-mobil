const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const babel=require('@babel/core'),React=require('react');

// Execute the actual host and document model. Native views, children and network
// boundaries are replaced, so no camera, upload or navigation happens on a device.
function createHost({draft=false,canGoBack=true,photosAllowed=true,source,publishFailAt=0}={}){
 const slots=[],effects=[],cache=new Map(),backs=new Set(),animations=[];
 let index=0,dirty=false,alive=true,tree;
 const calls={back:0,replace:[],alerts:[],photoPermissions:[],covers:[],uploads:[],removed:[]};
 const foregroundEvents=new Set();
 const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
 const hooks={...React,
  useState(initial){const i=index++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],value=>{const next=typeof value==='function'?value(slots[i]):value;if(!Object.is(next,slots[i])){slots[i]=next;dirty=true;}}];},
  useRef(initial){return hooks.useState(()=>({current:initial}))[0];},
  useReducer(reducer,initial,init){const[state,set]=hooks.useState(()=>init?init(initial):initial);return[state,action=>set(previous=>reducer(previous,action))];},
  useMemo(fn,deps){const i=index++;if(!slots[i]||!same(slots[i].deps,deps))slots[i]={deps,value:fn()};return slots[i].value;},
  useCallback(fn,deps){return hooks.useMemo(()=>fn,deps);},
  useEffect(fn,deps){const i=index++;if(!slots[i]||!same(slots[i].deps,deps)){const old=slots[i],slot={deps};slots[i]=slot;effects.push(()=>{old?.cleanup?.();slot.cleanup=fn();});}},
 };
 const mock=type=>({__esModule:true,default:props=>React.createElement(type,props)});
 const native={View:'View',Text:'Text',Pressable:'Pressable',ScrollView:'ScrollView',ActivityIndicator:'ActivityIndicator',
  StyleSheet:{create:s=>s,absoluteFill:{position:'absolute',top:0,left:0,right:0,bottom:0}},
  useWindowDimensions:()=>({width:390,height:844}),
  AppState:{addEventListener:(_,fn)=>{foregroundEvents.add(fn);return{remove:()=>foregroundEvents.delete(fn)};}},
  BackHandler:{addEventListener:(_,fn)=>{backs.add(fn);return{remove:()=>backs.delete(fn)};}},
  Animated:{View:'AnimatedView',Value:class{constructor(value){this.value=value;}stopAnimation(){}setValue(value){this.value=value;}},timing(value,options){animations.push(options);return{start(){value.value=options.toValue;},stop(){options.stopped=true;}};}},
 };
 function load(file){
  if(cache.has(file))return cache.get(file);
  const mod={exports:{}};
  const code=babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,babelrc:false,configFile:false,plugins:[['@babel/plugin-transform-react-jsx',{runtime:'automatic'}],'@babel/plugin-transform-modules-commonjs']}).code;
  const req=name=>{
   if(name==='react')return hooks;
   if(name==='react/jsx-runtime')return require(name);
   if(name==='react-native')return native;
   if(name==='expo-router')return{router:{canGoBack:()=>canGoBack,back:()=>calls.back++,replace:url=>calls.replace.push(url)},Stack:{Screen:'StackScreen'},useLocalSearchParams:()=>({draft_id:draft?'saved':undefined,source})};
   if(name==='expo-status-bar')return{StatusBar:'StatusBar'};
   if(name==='expo-image')return{Image:'Image'};
   if(name==='@expo/vector-icons')return{Ionicons:'Icon'};
   if(name==='react-native-safe-area-context')return{useSafeAreaInsets:()=>({top:48,bottom:34,left:0,right:0})};
   if(name==='react-native-gesture-handler')return{GestureHandlerRootView:'GestureRoot'};
   if(name==='expo-file-system/legacy')return{getInfoAsync:async()=>({exists:true,size:128})};
   if(name.endsWith('/feedback/store'))return{Alert:{alert:(...args)=>calls.alerts.push(args)}};
   if(name.endsWith('/apiClient'))return{__esModule:true,default:{post:async(url,form)=>{calls.uploads.push({url,form});if(calls.uploads.length===publishFailAt)throw Error('Bağlantı kesildi');return{data:{id:calls.uploads.length}};}}};
   if(name.endsWith('/queryClient'))return{queryClient:{invalidateQueries:async()=>{}}};
   if(name.endsWith('/MenuBottomSheet'))return mock('Sheet');
   if(name.endsWith('/media-picker/useStoryMediaLibrary'))return{storyMediaLibrary:{permission:async request=>{calls.photoPermissions.push(request);return{granted:photosAllowed,accessPrivileges:photosAllowed?'all':'none'};},clearCovers(){},cover:async album=>{calls.covers.push(album.id);return{id:'recent',uri:'ph://recent'};}}};
   if(name==='./components/StoryGallery')return mock('Gallery');
   if(name==='./camera/StoryCameraScreen')return mock('Camera');
   if(name==='./editor/StoryEditorScreen')return mock('Editor');
   if(name==='./export/useStoryExport')return{__esModule:true,default:()=>({running:false,photoRenderer:{},videoOverlayRenderer:{}})};
   if(name.startsWith('./export/')||name==='./components/StoryExportScene')return mock('Export');
   if(name==='./storage/drafts')return{storyDraftRepository:{saveSequence:async docs=>docs,remove:async id=>calls.removed.push(id),list:async()=>draft?[{...model.createStoryDocument({uri:'file:///draft.jpg',type:'image',width:1080,height:1920}),id:'saved'}]:[]}};
   if(name.startsWith('.')){let target=path.resolve(path.dirname(file),name);if(!path.extname(target))target=['.js','.jsx'].map(ext=>target+ext).find(fs.existsSync);return load(target);}
   throw Error('Unexpected boundary '+name);
  };
  vm.runInThisContext('(function(require,module,exports){'+code+'\n})',{filename:file})(req,mod,mod.exports);cache.set(file,mod.exports);return mod.exports;
 }
 const model=load(path.resolve('modules/stories/core/document.js'));
 const Screen=load(path.resolve('modules/stories/StoryCreateScreen.jsx')).default;
 function expand(element){if(!element||typeof element!=='object')return element;if(Array.isArray(element))return element.map(expand);if(typeof element.type==='function')return expand(element.type(element.props));return{type:element.type,props:element.props,children:expand(element.props?.children)};}
 function render(){if(!alive)return;index=0;dirty=false;tree=expand(Screen());effects.splice(0).forEach(fn=>fn());}
 function find(type,node=tree){if(!node)return[];if(Array.isArray(node))return node.flatMap(child=>find(type,child));if(typeof node!=='object')return[];return[...(node.type===type?[node]:[]),...(node.children?find(type,node.children):[])];}
 async function settle(){for(let i=0;i<8;i++){await new Promise(done=>setImmediate(done));if(dirty)render();}}
 render();
 return{foreground:value=>foregroundEvents.forEach(fn=>fn(value)),setPhotosAllowed:value=>{photosAllowed=value;},calls,animations,find,render,settle,back(){return[...backs].reverse().some(fn=>fn());},unmount(){alive=false;slots.forEach(slot=>slot?.cleanup?.());}};
}

test('fresh Story creation opens the existing camera; gallery shortcut fades in the retained gallery',async()=>{
 const r=createHost();try{
  await r.settle();assert.equal(r.find('Camera').length,1);assert.equal(r.find('Editor').length,0);assert.equal(r.find('Gallery').length,0);
  assert.deepEqual(r.calls.photoPermissions,[false]);
  assert.equal(r.find('Camera')[0].props.galleryThumbnail.id,'recent');
  r.find('Camera')[0].props.onGallery();await r.settle();
  assert.equal(r.find('Camera').length,0);assert.equal(r.find('Gallery')[0].props.active,true);
  assert.ok(r.animations.some(a=>a.duration===160&&a.useNativeDriver));
  r.find('Gallery')[0].props.onCamera();await r.settle();assert.equal(r.find('Camera').length,1);
 }finally{r.unmount();}
});
test('camera close and hardware back exit once; root entry uses a safe fallback route',async()=>{
 for(const canGoBack of [true,false]){
  const r=createHost({canGoBack});try{
   await r.settle();const close=r.find('Camera')[0].props.onClose;close();close();r.back();
   assert.equal(r.calls.back,canGoBack?1:0);assert.deepEqual(r.calls.replace,canGoBack?[]:['/']);
  }finally{r.unmount();}
 }
});
test('existing capture and gallery callbacks still enter the editor and preserve a draft on return',async()=>{
 const r=createHost();try{
  await r.settle();r.find('Camera')[0].props.onCapture({uri:'file:///capture.jpg',type:'image',width:1080,height:1920});await r.settle();
  assert.equal(r.find('Editor').length,1);
  r.find('Editor')[0].props.onAddMedia();await r.settle();
  assert.equal(r.find('Gallery')[0].props.active,true);
  r.find('Gallery')[0].props.onCamera();await r.settle();r.find('Camera')[0].props.onClose();await r.settle();
  assert.equal(r.find('Editor')[0].props.state.document.media.uri,'file:///capture.jpg');assert.equal(r.calls.back,0);
 }finally{r.unmount();}
});
test('opening an existing draft bypasses fresh camera startup',async()=>{
 const r=createHost({draft:true});try{await r.settle();assert.equal(r.find('Camera').length,0);assert.equal(r.find('Editor')[0].props.state.document.id,'saved');}finally{r.unmount();}
});

test('camera entry does not request photo access or query a cover when gallery access is denied',async()=>{
 const r=createHost({photosAllowed:false});try{
  await r.settle();assert.equal(r.find('Camera').length,1);assert.equal(r.find('Gallery').length,0);
  assert.equal(r.find('Camera')[0].props.galleryThumbnail,null);assert.deepEqual(r.calls.photoPermissions,[false]);assert.deepEqual(r.calls.covers,[]);
 }finally{r.unmount();}
});

test('thumbnail refresh after foreground clears media when access has been revoked',async()=>{
 const r=createHost();try{
  await r.settle();assert.equal(r.find('Camera')[0].props.galleryThumbnail.id,'recent');
  r.foreground('background');await r.settle();assert.equal(r.find('Camera')[0].props.galleryThumbnail,null);
  r.setPhotosAllowed(false);r.foreground('active');await r.settle();
  assert.equal(r.find('Camera')[0].props.galleryThumbnail,null);assert.deepEqual(r.calls.photoPermissions,[false,false]);assert.equal(r.calls.covers.length,1);
 }finally{r.unmount();}
});

// Gallery entry from the new source chooser must not briefly activate the camera.
test('gallery source opens gallery directly without requesting a camera thumbnail',async()=>{
 const r=createHost({source:'gallery'});try{await r.settle();assert.equal(r.find('Camera').length,0);assert.equal(r.find('Gallery')[0].props.active,true);assert.deepEqual(r.calls.photoPermissions,[]);r.find('Gallery')[0].props.onCamera();await r.settle();assert.equal(r.find('Camera').length,1);}finally{r.unmount();}
});

async function readyToPublish(h,count=1){
 await h.settle();h.find('Camera')[0].props.onGallery();await h.settle();h.find('Gallery')[0].props.onSelect(Array.from({length:count},(_,i)=>({uri:`file:///video-${i}.mp4`,type:'video',width:1080,height:1920,duration:1000})));await h.settle();h.find('Editor')[0].props.onShare('public');await h.settle();
}
function control(h,label){const found=h.find('Pressable').find(n=>n.props.accessibilityLabel===label);assert.ok(found,label);return found.props;}
test('confirmed publication shows the success design and back exits without reopening the editor',async()=>{
 const h=createHost();try{await readyToPublish(h);await control(h,'Hikâyeyi paylaş').onPress();await h.settle();assert.equal(h.calls.uploads.length,1);assert.equal(h.find('Sheet')[0].props.title,'Hikâyen yayında.');assert.deepEqual(h.calls.replace,[]);h.back();assert.deepEqual(h.calls.replace,['/']);}finally{h.unmount();}
});
test('partial publication shows recovery design and retries only unconfirmed stories',async()=>{
 const h=createHost({publishFailAt:2});try{await readyToPublish(h,2);await control(h,'Hikâyeyi paylaş').onPress();await h.settle();assert.equal(h.find('Sheet')[0].props.title,'Bazı hikâyeler paylaşıldı.');assert.equal(h.find('Editor')[0].props.sequence.length,1);await control(h,'Paylaşımı tekrar dene').onPress();await h.settle();assert.equal(h.calls.uploads.length,3);assert.equal(h.find('Sheet')[0].props.title,'Hikâyen yayında.');}finally{h.unmount();}
});
