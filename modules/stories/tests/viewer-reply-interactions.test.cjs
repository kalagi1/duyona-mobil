/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs'),tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
 let cursor=0,failure=Error('timeout');const hooks=[],writes=[];
 const react={useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{hooks[i]=typeof v==='function'?v(hooks[i]):v;}];},useRef:v=>{const i=cursor++;return hooks[i]??(hooks[i]={current:v});},useEffect(){},useCallback:fn=>fn};
 const jsx=(type,props)=>({type,props}),rn={StyleSheet:{create:v=>v,absoluteFill:{}},Platform:{OS:'ios'},useWindowDimensions:()=>({width:390,height:844}),AppState:{currentState:'active'},Keyboard:{dismiss(){}},PanResponder:{create:panHandlers=>({panHandlers})},Animated:{Value:class{setValue(){}},View:'AnimatedView'}};
 for(const n of ['View','Text','Pressable','TextInput','ActivityIndicator','KeyboardAvoidingView'])rn[n]=n;
 const deps={react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'expo-router':{router:{},useFocusEffect(){}},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:30,bottom:30})},'expo-image':{Image:'Image'},'expo-linear-gradient':{LinearGradient:'Gradient'},'../config':load('config.ts'),'./feed':load('viewer/feed.ts'),'./gestures':load('viewer/gestures.ts'),'./interactions':load('viewer/interactions.ts'),'./api':{sendStoryReply:async(...args)=>{writes.push(args);if(failure)throw failure;return{id:'17'};}},'./analytics':{createStoryVisit:()=>({event:async()=>{}})},'../feedback/haptics':{storyHaptic(){}}};
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/ViewerScreen.tsx'),'utf8')+'\nexport {Slide};',{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>deps[name]||{__esModule:true,default:name},m,m.exports);
 const item={id:7,media_type:'image',liked_by_me:false,seen:true,replies_allowed:true,interactions:[],created_at:'2026-11-06T12:00:00Z',expires_at:'2099-01-01T00:00:00Z'};
 const props={ownerId:1,group:{user:{id:2,username:'author'},serverOffsetMs:0,items:[item]},item,index:0,onMove(){},onClose(){},onRefresh:async()=>{},onSeen(){},onDeleted(){},takeWarm(){},suspended:false};
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 const render=()=>{cursor=0;return flat(m.exports.Slide(props));};
 const find=label=>{const n=render().find(n=>n.props?.accessibilityLabel===label);assert.ok(n,label);return n.props;};
 return{writes,find,render,success:()=>{failure=null;},reject:status=>{failure={response:{status,data:{message:'Sunucu reddetti'}}};}};
}
test('an uncertain Story DM retries the original text and message key, and confirms success once',async()=>{
 const f=fixture();f.find('Hikâyeye DM yanıtı').onChangeText('Merhaba');f.find('DM yanıtını gönder').onPress();await tick();
 assert.equal(f.find('Hikâyeye DM yanıtı').editable,false);f.success();f.find('Aynı DM yanıtını tekrar gönder').onPress();await tick();
 assert.equal(f.writes.length,2);assert.equal(f.writes[0][3],'Merhaba');assert.equal(f.writes[1][3],'Merhaba');assert.equal(f.writes[0][5],f.writes[1][5]);
 assert.equal(f.find('Hikâyeye DM yanıtı').value,'');assert.equal(f.find('Hikâyeye DM yanıtı').editable,true);
});
test('a rejected Story DM can be corrected without freezing the composer',async()=>{
 const f=fixture();f.reject(422);f.find('Hikâyeye DM yanıtı').onChangeText('İlk metin');f.find('DM yanıtını gönder').onPress();await tick();
 assert.equal(f.find('Hikâyeye DM yanıtı').editable,true);f.find('Hikâyeye DM yanıtı').onChangeText('Yeni metin');f.success();f.find('DM yanıtını gönder').onPress();await tick();
 assert.equal(f.writes[1][3],'Yeni metin');assert.notEqual(f.writes[0][5],f.writes[1][5]);
});
