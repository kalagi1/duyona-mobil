const path=require('node:path'),fs=require('node:fs');
const root=process.cwd(),React=require(path.join(root,'node_modules/react')),RN=require(path.join(root,'node_modules/react-native-web'));
const {renderToStaticMarkup}=require(path.join(root,'node_modules/react-dom/server'));
const {loadNext,document}=require(path.join(root,'modules/stories/next/tests/runtime.cjs'));
const out=path.join(root,'artifacts/stories-rebuild-phase02/visuals');fs.mkdirSync(out,{recursive:true});
const glyph=require(path.join(root,'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json'));
fs.copyFileSync(path.join(root,'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf'),path.join(out,'Ionicons.ttf'));
function Icon(props){return React.createElement('span',{style:{fontFamily:'Ionicons',fontSize:props.size,color:props.color,lineHeight:1}},String.fromCodePoint(glyph[props.name]||glyph['ellipse-outline']));}
for(const kind of ['camera','recording','permission','photo-preview']){
 const props={runtime:{},active:true,onCapture(){},onClose(){},onGallery(){}};
 const state={capabilities:{front:{available:true,flash:false,zoom:true},back:{available:true,flash:true,zoom:true}},status:kind==='permission'?'denied':kind==='recording'?'recording':'ready',generation:1,facing:'back',flash:'off',nativeMode:kind==='recording'?'video':'picture',zoom:0,silent:false,holding:kind==='recording',microphoneDenied:false,microphoneBlocked:false,elapsedMs:12500,error:null};
 const session={getSnapshot:()=>state,beginZoom(){},pinchZoom(){},pressIn(){},pressOut(){},press(){},longPress(){},cancelGesture(){},setActive(){},ready(){},mountError(){},toggleFlash(){},flip(){},requestPermission(){},allowSilentVideo(){}};
 const chain=()=>{const g={};for(const n of ['runOnJS','enabled','onStart','onUpdate'])g[n]=()=>g;return g;};
 const overrides={
  'react-native':{...RN,useWindowDimensions:()=>({width:390,height:844}),Animated:{...RN.Animated,Value:class{constructor(){return {__qaOpacity:1};}},timing:()=>({start(){},stop(){}}),View:props=>React.createElement(RN.View,{...props,style:[props.style,{opacity:1}]})}},
  '@expo/vector-icons':{Ionicons:Icon},
  'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:47,bottom:34,left:0,right:0})},
  './useCameraController':{useCameraController:()=>({camera:{current:null},session,state,active:true,mountCamera:kind!=='permission'})},
  './useGalleryThumbnail':{useGalleryThumbnail:()=>null},
  './RecordingRing':{__esModule:true,default:props=>props.recording?React.createElement('svg',{width:88,height:88,style:{position:'absolute',left:-6,top:-6}},React.createElement('circle',{cx:44,cy:44,r:40,fill:'none',stroke:'#B55239',strokeWidth:4,strokeDasharray:'63 251',transform:'rotate(-90 44 44)'})):null},
  'react-native-gesture-handler':{Gesture:{Pinch:chain},GestureDetector:props=>props.children},
  'expo-camera':{CameraView:()=>React.createElement(RN.View,{style:{position:'absolute',inset:0,backgroundColor:'#141414'}})},
  'expo-image':{Image:props=>React.createElement(RN.Image,props)},
  '@react-navigation/native':{useIsFocused:()=>true},
  'expo-video':{},
 };
 let Component;
 if(kind==='photo-preview'){
  const doc=document();doc.media.uri='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><rect width="1080" height="1920" fill="#6b786d"/><rect x="80" y="80" width="920" height="1760" fill="none" stroke="#c1c5b9" stroke-width="3"/><path d="M0 960h1080M540 0v1920" stroke="#c1c5b9" stroke-width="2"/></svg>');
  Object.assign(props,{document:doc,editorPending:false,verifyMedia:async()=>true,onRetake(){},onNext(){},onReturn(){}});
  let i=0;const values=[true,true,false,false,false];
  overrides.react={...React,useState:initial=>{const n=i++;return [n<5?values[n]:typeof initial==='function'?initial():initial,()=>{}];},useEffect(){}};
  Component=loadNext('camera/CapturePreview.tsx',overrides).default;
 }else Component=loadNext('camera/CameraScreen.tsx',overrides).default;
 RN.AppRegistry.registerComponent(kind,()=>()=>React.createElement(RN.View,{style:{width:390,height:844,overflow:'hidden'}},React.createElement(Component,props)));
 const app=RN.AppRegistry.getApplication(kind);
 const html='<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+renderToStaticMarkup(app.getStyleElement())+'<style>@font-face{font-family:Ionicons;src:url(Ionicons.ttf)}body{margin:0;background:#ece9e3;font-family:Arial}main{width:390px;margin:24px auto}p{font-size:12px;color:#444;margin:8px 0}</style></head><body><main><p>Phase 02 · UI kontrolü · native kamera ikame edildi</p>'+renderToStaticMarkup(app.element)+'</main></body></html>';
 fs.writeFileSync(path.join(out,kind+'.html'),html);
}
console.log(out);
