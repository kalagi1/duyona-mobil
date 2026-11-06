const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');
function load(file, mocks) {
 const { code } = babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,babelrc:false,configFile:false,plugins:[['@babel/plugin-transform-react-jsx',{runtime:'automatic'}],'@babel/plugin-transform-modules-commonjs']});
 const mod={exports:{}};
 vm.runInThisContext('(function(require,module,exports){'+code+'\n})')(name=>{
  if(name in mocks)return mocks[name];
  if(name==='react/jsx-runtime')return require(name);
  return new Proxy({__esModule:true,default:'Mock'},{get:(obj,key)=>key in obj?obj[key]:()=>null});
 },mod,mod.exports);
 return mod.exports;
}
function findAll(node, predicate, result=[]) {
 if(Array.isArray(node)){node.forEach(n=>findAll(n,predicate,result));return result;}
 if(!React.isValidElement(node))return result;
 if(predicate(node))result.push(node);
 findAll(node.props.children,predicate,result);return result;
}
function fixture({top=47,width=390,hasCover=true,canGoBack=true,camera=false,permission={granted:true}}={}) {
 const values=[],refs=[],status=[],popped=[],routes=[];
 let index=0,refIndex=0,dirty=false,focus,root;
 const profile={id:1,name:'Deniz',cover_image:hasCover?'https://example.test/cover.jpg':null};
 const native={...RN,View:'View',ScrollView:'Scroll',Image:'Image',KeyboardAvoidingView:'Keyboard',Text:'Text',TouchableOpacity:'Button',ActivityIndicator:'Spinner',
  Dimensions:{get:()=>({width,height:844})},useWindowDimensions:()=>({width,height:844}),Platform:{OS:'ios'},
  StatusBar:{pushStackEntry:entry=>{status.push(entry);return entry;},popStackEntry:entry=>popped.push(entry)},
 };
 const shared={
  react:{...React,useState:init=>{const i=index++;if(!(i in values))values[i]=typeof init==='function'?init():init;return[values[i],next=>{const value=typeof next==='function'?next(values[i]):next;if(!Object.is(value,values[i])){values[i]=value;dirty=true;}}];},useRef:init=>{const i=refIndex++;return refs[i]||(refs[i]={current:init});},useEffect(){},useCallback:fn=>fn},
  'react-native':native,'react-native-safe-area-context':{SafeAreaView:'Safe',useSafeAreaInsets:()=>({top,bottom:34,left:0,right:0})},
  'expo-router':{router:{canGoBack:()=>canGoBack,back:()=>routes.push('back'),replace:path=>routes.push(path),dismissTo:path=>routes.push(path)}},
  '../src/lib/safeNavigation':{useFocusEffect:fn=>{focus=fn;}},
  '../components/AppHeader':{__esModule:true,default:'Header'},
  '../components/ProfileCoverFallback':{__esModule:true,default:'Fallback'},
  '../src/hooks/useAppQueries':{useProfileQuery:()=>({data:profile})},
  '../src/config/api':{API_CONFIG:{FRONT_URL:'https://example.test/'}},
  'expo-linear-gradient':{LinearGradient:'Gradient'},
  'expo-camera':{CameraView:'Camera',useCameraPermissions:()=>[permission,()=>{}]},
  'expo-blur':{BlurView:'Blur'},'@expo/vector-icons':{Ionicons:'Icon',MaterialIcons:'Icon'},
 };
 shared['../src/lib/settingsNavigation']=load('app/src/lib/settingsNavigation.js',{'expo-router':shared['expo-router']});
 const Screen=load(camera?'app/post/book-cover-camera.jsx':'app/profile/edit.jsx',shared).default;
 function render(){let attempts=0;do{dirty=false;index=0;refIndex=0;root=Screen();assert.ok(attempts++<10);}while(dirty);return root;}
 function renderHeader(props){
  const Header=load('app/components/AppHeader.jsx',{react:React,'react-native':native,'react-native-safe-area-context':shared['react-native-safe-area-context'],'../src/theme/header':{HEADER_BUTTON_SIZE:36,HEADER_BUTTON_SHAPE:{width:36,height:36,borderRadius:18}}}).default;
  return Header(props);
 }
 render();
 return{render,root:()=>root,focus:()=>focus(),status,popped,routes,renderHeader};
}

test('profile editor cover reaches the top while compact controls remain below each iPhone safe inset',()=>{
 for(const top of [0,20,47,59])for(const width of [320,390])for(const hasCover of [false,true]){
  const f=fixture({top,width,hasCover});const root=f.root();
  assert.equal(root.type,'Safe');assert.deepEqual(root.props.edges,['left','right']);
  const scroll=findAll(root,n=>n.type==='Scroll')[0];
  assert.equal(scroll.props.contentInsetAdjustmentBehavior,'never');assert.equal(scroll.props.automaticallyAdjustContentInsets,false);
  assert.equal(RN.StyleSheet.flatten(scroll.props.contentContainerStyle).paddingTop,0);
  const header=findAll(root,n=>n.type==='Header')[0];assert.ok(header);
  assert.equal(header.props.transparent,true);assert.equal(RN.StyleSheet.flatten(header.props.style).top,top);
  const rendered=f.renderHeader(header.props);const wrapper=RN.StyleSheet.flatten(rendered.props.style);
  assert.equal(wrapper.backgroundColor,'transparent');assert.equal(wrapper.borderBottomWidth,0);
  assert.equal(RN.StyleSheet.flatten(header.props.titleStyle).alignSelf,'flex-start');
  const cover=findAll(root,n=>n.type==='View'&&RN.StyleSheet.flatten(n.props.style)?.height===138+top)[0];
  assert.ok(cover);assert.equal(findAll(cover,n=>n.type===(hasCover?'Image':'Fallback')).length,1);
  header.props.onBackPress();assert.deepEqual(f.routes,['/profile/menu']);
 }
});
test('editor status bar stays readable over cover and form, restores on exit, and deep links return to the settings menu',()=>{
 const f=fixture({canGoBack:false});let leave=f.focus();
 assert.equal(f.status.at(-1).barStyle,'light-content');
 findAll(f.root(),n=>n.type==='Header')[0].props.onBackPress();assert.deepEqual(f.routes,['/profile/menu']);
 findAll(f.root(),n=>n.type==='Scroll')[0].props.onScroll({nativeEvent:{contentOffset:{y:200}}});
 f.render();leave();leave=f.focus();
 assert.equal(f.status.at(-1).barStyle,'dark-content');
 leave();assert.equal(f.popped.length,2);
 assert.equal(f.status.at(-1),f.popped.at(-1));
});
test('book cover camera has no opaque top header and honors the safe area and permission screen',()=>{
 const f=fixture({camera:true});const header=findAll(f.root(),n=>n.type==='Header')[0];
 assert.equal(header.props.transparent,true);assert.equal(header.props.safeTop,true);
 const rendered=f.renderHeader(header.props);const wrapper=RN.StyleSheet.flatten(rendered.props.style);
 assert.equal(wrapper.backgroundColor,'transparent');assert.equal(wrapper.paddingTop,47);
 let leave=f.focus();assert.equal(f.status.at(-1).barStyle,'light-content');leave();
 const denied=fixture({camera:true,permission:{granted:false}});leave=denied.focus();
 assert.equal(denied.status.at(-1).barStyle,'dark-content');leave();
});
