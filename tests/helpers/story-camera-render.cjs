const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const babel=require('@babel/core'),React=require('react');
function createCameraRenderer({permission={granted:true,canAskAgain:true},microphone={granted:true,canAskAgain:true},width=390,height=844,insets={top:48,bottom:34,left:0,right:0},mediaWidth=1080,mediaHeight=1920,galleryThumbnail}={}) {
  const slots=[],effects=[],cache=new Map(),buttons=[],views=[],cameraViews=[],events=new Set(),backEvents=new Set(),styleSheets=[];
  const animations=[],gestures=[];
  const calls={photos:[],videos:[],stops:0,deleted:[],delivered:[],gallery:0,closed:0,settings:0,cameraRequests:0,micRequests:0};
  let tree,index=0,dirty=false,alive=true,focused=true,cameraAccess=permission,micAccess=microphone,latest,recordResolve;
  const same=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
  const hooks={...React,memo:fn=>fn,
    useState(initial){const i=index++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],value=>{const next=typeof value==='function'?value(slots[i]):value;if(!Object.is(next,slots[i])){slots[i]=next;dirty=true;}}];},
    useRef(initial){const [ref]=hooks.useState(()=>({current:initial}));return ref;},
    useMemo(fn,deps){const i=index++;if(!slots[i]||!same(slots[i].deps,deps))slots[i]={deps,value:fn()};return slots[i].value;},
    useCallback(fn,deps){return hooks.useMemo(()=>fn,deps);},
    useEffect(fn,deps){const i=index++;if(!slots[i]||!same(slots[i].deps,deps)){const previous=slots[i];slots[i]={deps,fn,cleanup:previous?.cleanup};effects.push(()=>{previous?.cleanup?.();slots[i].cleanup=fn();});}},
    useSyncExternalStore(subscribe,snapshot){hooks.useEffect(()=>subscribe(()=>{dirty=true;}),[subscribe]);return snapshot();},
  };
  const cameraHandle={takePictureAsync:async options=>{calls.photos.push(options);return{uri:'file:///real/camera-photo.jpg',width:mediaWidth,height:mediaHeight};},recordAsync:options=>{calls.videos.push(options);return new Promise(resolve=>{recordResolve=resolve;});},stopRecording(){calls.stops++;recordResolve?.({uri:'file:///real/camera-video.mov'});}};
  const cameraView=props=>{cameraViews.push(props);if(props.ref)props.ref.current=cameraHandle;return React.createElement('CameraView',props);};
  const player={status:'readyToPlay',duration:1.25,videoTrack:{size:{width:mediaWidth===1080?720:mediaWidth,height:mediaHeight===1920?1280:mediaHeight}},play(){},pause(){},addListener(){return{remove(){}};}};
  const imageComponent=props=>React.createElement('Image',props);
  imageComponent.loadAsync=async uri=>({uri,width:latest?.state.captured?.width||mediaWidth,height:latest?.state.captured?.height||mediaHeight,release(){}});
  const native={
    ScrollView:'ScrollView',View:'View',Text:'Text',Pressable:'Pressable',ActivityIndicator:'ActivityIndicator',
    // Match RN 0.86: absoluteFillObject is no longer exported.
    StyleSheet:{create:s=>{styleSheets.push(s);return s;},absoluteFill:{position:'absolute',top:0,left:0,right:0,bottom:0}},
    Animated:{View:'AnimatedView',Value:class{constructor(value){this.value=value;}setValue(value){this.value=value;}stopAnimation(){this.stopped=true;}},timing(value,options){animations.push(options);return{start(){value.value=options.toValue;},stop(){options.stopped=true;}};}},
    useWindowDimensions:()=>({width,height}),
    AppState:{currentState:'active',addEventListener:(_,callback)=>{events.add(callback);return{remove:()=>events.delete(callback)};}},
    BackHandler:{addEventListener:(_,callback)=>{backEvents.add(callback);return{remove:()=>backEvents.delete(callback)};}},
    Linking:{openSettings:async()=>{calls.settings++;}},
  };
  const gesture=type=>{
    const result={type,config:{},callbacks:{}};
    for(const method of ['enabled','runOnJS','maxPointers','activeOffsetX','failOffsetY'])result[method]=value=>{result.config[method]=value;return result;};
    for(const method of ['onStart','onUpdate','onEnd','onFinalize'])result[method]=callback=>{result.callbacks[method]=callback;return result;};
    gestures.push(result);return result;
  };
  const reanimated={__esModule:true,default:{View:'AnimatedView'},
    useSharedValue:initial=>hooks.useState(()=>{let value=initial;return{get:()=>value,set:next=>{value=next;}};})[0],
    useAnimatedStyle:fn=>fn(),cancelAnimation:()=>{},runOnJS:fn=>fn,
    withTiming:(value,options={},done)=>{animations.push({...options,toValue:value,driver:'reanimated'});done?.(true);return value;},
    interpolateColor:(value,range,colors)=>value>=range[1]?colors.at(-1):colors[0],
  };
  function load(file){
    if(cache.has(file))return cache.get(file);
    const code=babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,babelrc:false,configFile:false,plugins:[['@babel/plugin-transform-react-jsx',{runtime:'automatic'}],'@babel/plugin-transform-modules-commonjs']}).code;
    const mod={exports:{}};
    const req=name=>{
      if(name==='react')return hooks;
      if(name==='react-native')return native;
      if(name==='react-native-reanimated')return reanimated;
      if(name==='react-native-gesture-handler')return{Gesture:{Pinch:()=>gesture('pinch'),Pan:()=>gesture('pan')},GestureDetector:'GestureDetector'};
      if(name==='expo-camera')return{CameraView:cameraView,Camera:{getCameraPermissionsAsync:async()=>cameraAccess,requestCameraPermissionsAsync:async()=>{calls.cameraRequests++;return cameraAccess;},getMicrophonePermissionsAsync:async()=>micAccess,requestMicrophonePermissionsAsync:async()=>{calls.micRequests++;return micAccess;}}};
      if(name==='expo-file-system/legacy')return{deleteAsync:async uri=>calls.deleted.push(uri)};
      if(name.includes('safeNavigation'))return{useIsFocused:()=>focused};
      if(name==='expo-image')return{Image:imageComponent};
      if(name==='react-native-svg')return{__esModule:true,default:'Svg',Path:'Path',Polyline:'Polyline',Defs:'Defs',Mask:'Mask',Rect:'Rect',Circle:'Circle'};
      if(name==='expo-video')return{VideoView:'VideoView',useVideoPlayer:()=>player};
      if(name==='expo-linear-gradient')return{LinearGradient:'LinearGradient'};
      if(name==='@expo/vector-icons')return{Ionicons:'Icon'};
      if(name==='react-native-safe-area-context')return{useSafeAreaInsets:()=>insets};
      if(name.startsWith('.')){
        let resolved=path.resolve(path.dirname(file),name);
        resolved=['.js','.jsx'].map(ext=>resolved+ext).find(fs.existsSync)||resolved;
        const result=load(resolved);
        if(name==='./useStoryCamera')return{...result,__esModule:true,default:props=>{latest=result.default(props);return latest;}};
        return result;
      }
      return require(name);
    };
    vm.runInThisContext('(function(require,module,exports){'+code+'\n})',{filename:file})(req,mod,mod.exports);cache.set(file,mod.exports);return mod.exports;
  }
  const Screen=load(path.resolve('modules/stories/camera/StoryCameraScreen.jsx')).default;
  const props={galleryThumbnail,onCapture:asset=>calls.delivered.push(asset),onClose:()=>calls.closed++,onGallery:()=>calls.gallery++};
  function expand(element){
    if(!element||typeof element!=='object')return element;
    if(Array.isArray(element))return element.map(expand);
    if(typeof element.type==='function')return expand(element.type(element.props));
    if(element.type==='Pressable')buttons.push(element.props);
    views.push({type:element.type,props:element.props});return {type:element.type,props:element.props,children:expand(element.props?.children)};
  }
  function render(){if(!alive)return;index=0;dirty=false;buttons.length=0;views.length=0;cameraViews.length=0;tree=expand(Screen(props));if(!cameraViews.length&&latest)latest.camera.current=null;effects.splice(0).forEach(effect=>effect());}
  async function settle(){for(let i=0;i<12;i++){await new Promise(resolve=>setImmediate(resolve));if(dirty)render();}}
  const button=label=>{const b=buttons.find(b=>b.accessibilityLabel===label);if(!b)throw Error('Button missing: '+label);return b;};
  render();
  return {get tree(){return tree;},animations,gestures,calls,buttons,cameraViews,views,styleSheets,settle,render,button,get state(){return latest.state;},get session(){return latest.session;},
    ready(){cameraViews.at(-1)?.onCameraReady();},
    tap(){const b=buttons.find(b=>b.delayLongPress);b.onTouchStart?.();b.onPressIn();b.onPressOut();b.onPress();},
    setCameraAccess:value=>{cameraAccess=value;},setMicAccess:value=>{micAccess=value;},
    foreground(value){for(const event of [...events])event(value);},focus(value){focused=value;dirty=true;},
    replayEffects(){for(const slot of slots)slot?.cleanup?.();for(const slot of slots)if(slot?.fn)slot.cleanup=slot.fn();},
    unmount(){alive=false;for(const slot of slots)slot?.cleanup?.();},
  };
}
module.exports={createCameraRenderer};
