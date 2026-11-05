const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const babel=require('@babel/core'),React=require('react');
function createEditorRenderer({video=false,count=1,width=390,height=844,platform='ios',insets={top:48,bottom:34,left:0,right:0},mediaWidth,mediaHeight,stickerSearch={},storage=new Map()}={}){
  let tree,dirty=false,alive=true,state,documents=[],focused=true,gestureId=0,current,visited=new Set(),pending=[],coverGate=null,blocked=false,exportDocument=null,photoJob=null,videoOverlayJob=null,fontGate=null,captureGate=null;
  const contexts=new Map();
  const views=[],buttons=[],gestures=[],responders=[],events=new Set(),keyboardEvents=new Map(),players=[],calls={focuses:0,fontRequests:[],scrolls:[],saved:0,scrolled:[],shared:[],next:[],closed:0,added:0,decoded:[],released:0,covers:[],thumbnailRequests:[],exports:[],exported:[],actions:[]};
  const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
  function withContext(key,fn){let ctx=contexts.get(key);if(!ctx){ctx={slots:[],index:0,active:true};contexts.set(key,ctx);}ctx.index=0;visited.add(key);const previous=current;current=ctx;try{return fn();}finally{current=previous;}}
  const hooks={...React,memo:fn=>fn,
    useState(initial){const ctx=current,i=ctx.index++;if(!(i in ctx.slots))ctx.slots[i]=typeof initial==='function'?initial():initial;return[ctx.slots[i],value=>{if(!ctx.active||!alive)return;const next=typeof value==='function'?value(ctx.slots[i]):value;if(!Object.is(next,ctx.slots[i])){ctx.slots[i]=next;dirty=true;}}];},
    useRef(value){const [ref]=hooks.useState(()=>({current:value}));return ref;},
    useMemo(fn,deps){const ctx=current,i=ctx.index++;if(!ctx.slots[i]||!same(ctx.slots[i].deps,deps))ctx.slots[i]={deps,value:fn()};return ctx.slots[i].value;},
    useCallback(fn,deps){return hooks.useMemo(()=>fn,deps);},
    useEffect(fn,deps){const ctx=current,i=ctx.index++;if(!ctx.slots[i]||!same(ctx.slots[i].deps,deps)){const old=ctx.slots[i];ctx.slots[i]={deps,cleanup:old?.cleanup};pending.push(()=>{if(!ctx.active)return;old?.cleanup?.();ctx.slots[i].cleanup=fn();});}},
  };
  class Builder{constructor(type){this.type=type;this.id=++gestureId;this.handlers={};}enabled(value){this.isEnabled=value;return this;}minDistance(){return this;}maxPointers(){return this;}numberOfTaps(value){this.taps=value;return this;}onStart(fn){this.handlers.start=fn;return this;}onUpdate(fn){this.handlers.update=fn;return this;}onFinalize(fn){this.handlers.finalize=fn;return this;}onEnd(fn){this.handlers.end=fn;return this;}}
  const Gesture={Pan:()=>new Builder('pan'),Pinch:()=>new Builder('pinch'),Rotation:()=>new Builder('rotate'),Tap:()=>new Builder('tap'),Simultaneous:(...children)=>({type:'simultaneous',children}),Exclusive:(...children)=>({type:'exclusive',children}),Race:(...children)=>({type:'race',children})};
  const imageComponent=props=>React.createElement('Image',props);
  imageComponent.loadAsync=async(uri,options)=>{calls.decoded.push({uri,options});return{width:mediaWidth||(video?720:1600),height:mediaHeight||(video?1280:900),uri,release(){calls.released++;}};};
  const native={Linking:{openURL:async()=>{}},Keyboard:{dismiss(){},addListener(name,fn){if(!keyboardEvents.has(name))keyboardEvents.set(name,new Set());keyboardEvents.get(name).add(fn);return{remove:()=>keyboardEvents.get(name).delete(fn)};}},PixelRatio:{get:()=>3},View:'View',Text:'Text',TextInput:'TextInput',Pressable:'Pressable',ActivityIndicator:'ActivityIndicator',ScrollView:'ScrollView',KeyboardAvoidingView:'KeyboardAvoidingView',Platform:{OS:platform},useWindowDimensions:()=>({width,height}),StyleSheet:{create:s=>s,absoluteFill:{position:'absolute',left:0,top:0,right:0,bottom:0},absoluteFillObject:{position:'absolute',left:0,top:0,right:0,bottom:0}},PanResponder:{create:handlers=>{responders.push(handlers);return{panHandlers:handlers};}},AppState:{currentState:'active',addEventListener:(_,fn)=>{events.add(fn);return{remove:()=>events.delete(fn)};}},BackHandler:{addEventListener:()=>({remove(){}})}};
  const cache=new Map();
  function load(file){
    if(cache.has(file))return cache.get(file);
    const source=fs.readFileSync(file,'utf8');
    const code=babel.transformSync(source,{filename:file,babelrc:false,configFile:false,plugins:[['@babel/plugin-transform-react-jsx',{runtime:'automatic'}],'@babel/plugin-transform-modules-commonjs']}).code;
    const mod={exports:{}};
    const req=name=>{
      if(name==='react')return hooks;if(name==='react-native')return native;
      if(name==='expo-image')return{Image:imageComponent};
      if(name==='expo-linear-gradient')return{LinearGradient:'LinearGradient'};
      if(name==='expo-image-manipulator')return{SaveFormat:{JPEG:'jpeg'},ImageManipulator:{manipulate:source=>({async renderAsync(){return{async saveAsync(){calls.covers.push(source);if(coverGate)await coverGate;return{uri:'file:///native/generated-cover.jpg'};},release(){}};},release(){}})}};
      if(name==='expo-video')return{VideoView:'VideoView',useVideoPlayer:uri=>{
        const [player]=hooks.useState(()=>{const listeners=new Map(),p={uri,status:'readyToPlay',duration:10,currentTime:0,videoTrack:{size:{width:mediaWidth||720,height:mediaHeight||1280}},muted:false,playing:false,play(){this.playing=true;},pause(){this.playing=false;},addListener(event,fn){if(!listeners.has(event))listeners.set(event,new Set());listeners.get(event).add(fn);return{remove:()=>listeners.get(event).delete(fn)};},emit(event,payload){listeners.get(event)?.forEach(fn=>fn(payload));},async generateThumbnailsAsync(times,options){calls.thumbnailRequests.push({times,options});return times.map(time=>({time,release(){calls.released++;}}));}};players.push(p);return p;});return player;
      }};
      if(name==='react-native-reanimated')return{FadeInDown:{duration:ms=>({duration:ms,reduceMotion:mode=>({duration:ms,reduceMotion:mode})})},FadeOutDown:{duration:ms=>({duration:ms,reduceMotion:mode=>({duration:ms,reduceMotion:mode})})},ReduceMotion:{System:'system'},__esModule:true,default:{View:'AnimatedView'},runOnJS:fn=>fn,useAnimatedStyle:fn=>fn(),useSharedValue:value=>hooks.useState(()=>({value}))[0]};
      if(name==='react-native-gesture-handler')return{Gesture,GestureDetector:props=>{gestures.push(props.gesture);return props.children;}};
      if(name.endsWith('/fonts'))return{preparePhotoFonts:async layers=>{calls.fontRequests.push(layers);if(fontGate)await fontGate;}};
      if(name==='react-native-view-shot')return{captureRef:async(ref,options)=>{calls.exports.push(options);if(captureGate)await captureGate;return 'file:///native/photo-export.'+options.format;},__esModule:true,default:props=>{if(props.ref)props.ref.current={capture:async options=>{calls.exports.push(options||props.options);return 'file:///native/composition.jpg';}};return React.createElement('ViewShot',props,props.children);}};
      if(name==='react-native-svg')return{__esModule:true,default:'Svg',Polyline:'Polyline',Circle:'Circle',Rect:'Rect',Defs:'Defs',Mask:'Mask',G:'G'};
      if(name==='@react-native-async-storage/async-storage')return{__esModule:true,default:{getItem:async key=>storage.get(key)||null,setItem:async(key,value)=>storage.set(key,value)}};
      if(name.endsWith('/services/stickerSearch'))return{searchMentionUsers:stickerSearch.mentions|| (async()=>[]),searchStoryLocations:stickerSearch.locations|| (async()=>[])};
      if(name==='react-native-safe-area-context')return{useSafeAreaInsets:()=>insets};
      if(name==='@expo/vector-icons')return{Ionicons:'Icon'};
      if(name.endsWith('safeNavigation'))return{useIsFocused:()=>focused};
      if(name.endsWith('AppModal'))return{__esModule:true,default:props=>React.createElement('Modal',props,props.children)};
      if(name.startsWith('.')){let target=path.resolve(path.dirname(file),name);if(!path.extname(target))target=['.js','.jsx'].map(ext=>target+ext).find(fs.existsSync);return load(target);}
      return require(name);
    };
    vm.runInThisContext('(function(require,module,exports){const requestAnimationFrame=fn=>setImmediate(fn),cancelAnimationFrame=clearImmediate;'+code+'\n})',{filename:file})(req,mod,mod.exports);cache.set(file,mod.exports);return mod.exports;
  }
  const model=load(path.resolve('modules/stories/core/document.js'));
  documents=Array.from({length:count},(_,i)=>model.createStoryDocument({uri:`file:///real/media-${i}.${video?'mp4':'jpg'}`,type:video?'video':'image',width:mediaWidth||(video?720:1600),height:mediaHeight||(video?1280:900),duration:video?10000:0}));
  state=model.createEditorState(documents[0]);const histories=new Map();
  const dispatch=action=>{calls.actions.push(action);const next=model.storyEditorReducer(state,action);if(next!==state){state=next;dirty=true;}};
  const Screen=load(path.resolve('modules/stories/editor/StoryEditorScreen.jsx')).default;
  function resetHooks(){for(const ctx of contexts.values())ctx.active=false;for(const ctx of contexts.values())for(const slot of ctx.slots)slot?.cleanup?.();contexts.clear();pending=[];}
  const open=item=>{histories.set(state.document.id,state);documents=documents.map(d=>d.id===state.document.id?state.document:d);state=histories.get(item.id)||model.createEditorState(item);resetHooks();dirty=true;};
  function expand(element,location='screen'){
    if(!element||typeof element!=='object')return element;
    if(Array.isArray(element))return element.map((child,i)=>expand(child,`${location}/${child?.key!=null?'key:'+child.key:'index:'+i}`));
    if(typeof element.type==='function'){const key=`${location}/component:${element.type.name}`;const result=withContext(key,()=>element.type(element.props));return expand(result,key);}
    if(element.type==='TextInput'&&element.props.ref)element.props.ref.current={focus:()=>calls.focuses++};
    if(element.type==='ScrollView'&&element.props.ref)element.props.ref.current={scrollTo:options=>{calls.scrolls.push(options);calls.scrolled.push(options);}};
    if(element.type==='Pressable')buttons.push(element.props);views.push({type:element.type,props:element.props});return {type:element.type,props:element.props,children:expand(element.props?.children,`${location}/children`)};
  }
  function render(){if(!alive)return;dirty=false;visited=new Set();buttons.length=0;views.length=0;gestures.length=0;responders.length=0;const sequence=documents.map(d=>d.id===state.document.id?state.document:d);
    const result=withContext('root',()=>videoOverlayJob?load(path.resolve('modules/stories/export/video/VideoOverlayHost.jsx')).VideoOverlayScene({job:videoOverlayJob}):photoJob?load(path.resolve('modules/stories/export/PhotoExportScene.jsx')).default({job:photoJob}):exportDocument?load(path.resolve('modules/stories/components/StoryExportScene.jsx')).default({document:exportDocument,width:360,onComplete:uri=>calls.exported.push(uri),onError:error=>{throw error;}}):Screen({blocked,state,dispatch,sequence,onOpenDocument:open,onAddMedia:()=>calls.added++,onClose:()=>calls.closed++,onSaveDraft:()=>calls.saved++,onShare:audience=>calls.shared.push(audience),onNext:value=>calls.next.push(value)}));tree=expand(result);
    for(const [key,ctx]of contexts)if(!visited.has(key)){ctx.active=false;for(const slot of ctx.slots)slot?.cleanup?.();contexts.delete(key);}
    for(const effect of pending.splice(0))effect();
  }
  async function settle(){for(let i=0;i<14;i++){await new Promise(resolve=>setImmediate(resolve));if(dirty)render();}}
  const button=label=>{const b=buttons.find(b=>b.accessibilityLabel===label);if(!b)throw Error('Missing button '+label);return b;};
  render();
  return{get tree(){return tree;},keyboard:(name,payload)=>keyboardEvents.get(name)?.forEach(fn=>fn(payload)),mountVideoOverlay:job=>{resetHooks();videoOverlayJob=job;dirty=true;},setFontGate:gate=>{fontGate=gate;},setCaptureGate:gate=>{captureGate=gate;},mountPhotoExport:job=>{resetHooks();photoJob=job;dirty=true;},mountExport:doc=>{resetHooks();exportDocument=doc;dirty=true;},block:value=>{blocked=value;dirty=true;},setCoverGate:gate=>{coverGate=gate;},settle,render,button,buttons,views,gestures,responders,players,calls,dispatch,get state(){return state;},get sequence(){return documents;},model,focus:value=>{focused=value;dirty=true;},foreground:value=>events.forEach(fn=>fn(value)),unmount(){alive=false;resetHooks();}};
}
module.exports={createEditorRenderer};
