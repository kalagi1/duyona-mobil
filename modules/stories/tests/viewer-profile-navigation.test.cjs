/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
function fixture({fail=false,kind='photo'}={}){
 let cursor=0,dirty=false,focus;const hooks=[],effects=[],routes=[],moves=[],closed=[];
 const equal=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
 const react={useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{const next=typeof v==='function'?v(hooks[i]):v;if(!Object.is(next,hooks[i])){hooks[i]=next;dirty=true;}}];},useRef:v=>{const i=cursor++;return hooks[i]??(hooks[i]={current:v});},useCallback:(fn,deps)=>{const i=cursor++;if(!hooks[i]||!equal(hooks[i].deps,deps))hooks[i]={fn,deps};return hooks[i].fn;},useEffect:(fn,deps)=>{const i=cursor++;if(!hooks[i]||!equal(hooks[i].deps,deps)){const old=hooks[i];hooks[i]={deps,cleanup:old?.cleanup};effects.push(()=>{hooks[i].cleanup?.();hooks[i].cleanup=fn();});}}};
 const jsx=(type,props)=>({type,props});
 const rn={StyleSheet:{create:v=>v,absoluteFill:{}},Platform:{OS:'ios'},useWindowDimensions:()=>({width:390,height:844}),AppState:{currentState:'active',addEventListener:()=>({remove(){}})},Keyboard:{addListener:()=>({remove(){}}),dismiss(){}},PanResponder:{create:handlers=>({panHandlers:handlers})},Animated:{Value:class{constructor(v){this.value=v;}setValue(v){this.value=v;}},View:'AnimatedView',timing:()=>({start(){}}),spring:()=>({start(){}})}};
 for(const n of ['View','Text','Pressable','TextInput','ActivityIndicator','KeyboardAvoidingView'])rn[n]=n;
 const deps={react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'expo-router':{router:{push:route=>{if(fail)throw Error('routing failed');routes.push(route);}},useFocusEffect:fn=>{focus=fn;react.useEffect(fn,[fn]);}},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:30,bottom:30})},'expo-image':{Image:'Image'},'expo-linear-gradient':{LinearGradient:'Gradient'},'../config':load('config.ts'),'./feed':load('viewer/feed.ts'),'./gestures':load('viewer/gestures.ts'),'./interactions':load('viewer/interactions.ts'),'./api':{mediaSource:async()=>({uri:'file:///story.jpg',headers:{Authorization:'test'}}),markSeen:async()=>{}},'./analytics':{createStoryVisit:()=>({event:async()=>{}})},'../feedback/haptics':{storyHaptic(){}},'./StickerTargets':{__esModule:true,default:'StickerTargets'},'./StoryVideo':{__esModule:true,default:'StoryVideo',StoryPlayback:'Playback'}};
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/ViewerScreen.tsx'),'utf8')+'\nexport {Slide};',{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText,m={exports:{}};
 vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{AbortController,Date,setTimeout:()=>1,clearTimeout(){},requestAnimationFrame:()=>1,cancelAnimationFrame(){}})(name=>deps[name]||{__esModule:true,default:name},m,m.exports);
 const item={id:7,media_type:kind,liked_by_me:false,seen:true,interactions:[],expires_at:'2099-01-01T00:00:00Z'};
 const props={ownerId:1,group:{user:{id:2,username:'author'},items:[item]},item,index:0,onMove:v=>moves.push(v),onClose:()=>closed.push(true),onRefresh:async()=>{},onSeen(){},onDeleted(){},takeWarm:()=>undefined,suspended:false};
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 function render(){for(let i=0;i<20;i++){cursor=0;dirty=false;const tree=flat(m.exports.Slide(props));while(effects.length)effects.shift()();if(!dirty)return tree;}throw Error('render loop');}
 const find=label=>{const n=render().find(n=>n.props?.accessibilityLabel===label);assert.ok(n,label);return n.props;};
 return{routes,moves,closed,render,find,async ready(){await new Promise(resolve=>setImmediate(resolve));render();const media=render().find(n=>n.type==='Image'||n.type==='StoryVideo');if(kind==='photo')media.props.onLoad();else media.props.onReady(true);render();},refocus(){focus();render();}};
}
test('mention opens the tagged profile once and blocks end/close gestures until viewer returns',async()=>{
 for(const kind of ['photo','video']){
  const f=fixture({kind});f.render();await f.ready();
  const targets=f.render().find(n=>n.type==='StickerTargets').props;
  targets.onOpen({id:'mention-1',content:{kind:'mention',userId:'44',label:'tagged'}});
  assert.deepEqual(JSON.parse(JSON.stringify(f.routes)),[{pathname:'/appointment/detail',params:{id:'44'}}]);
  targets.onOpen({content:{kind:'mention',userId:'44',label:'tagged'}});
  f.find('Hikâyeyi kapat').onPress();
  const pan=f.render().find(n=>n.props?.onPanResponderGrant&&n.props?.onPanResponderRelease);
  pan.props.onPanResponderGrant();pan.props.onPanResponderRelease({nativeEvent:{pageX:350}},{dx:0,dy:0,vy:0});
  assert.equal(f.routes.length,1);assert.equal(f.closed.length,0);assert.equal(f.moves.length,0);
  if(kind==='video')assert.equal(f.render().find(n=>n.type==='StoryVideo').props.paused,true);
  f.refocus();f.find('Hikâyeyi kapat').onPress();assert.equal(f.closed.length,1);
 }
});
test('profile header uses the same route and failed navigation releases the story lock',async()=>{
 const f=fixture();f.render();await f.ready();f.find('Profili gör').onPress();assert.equal(f.routes[0].params.id,'2');
 const failed=fixture({fail:true});failed.render();await failed.ready();failed.find('Profili gör').onPress();
 assert.ok(failed.render().some(n=>n.props?.children==='Profil açılamadı.'));
 failed.find('Hikâyeyi kapat').onPress();assert.equal(failed.closed.length,1);
});
