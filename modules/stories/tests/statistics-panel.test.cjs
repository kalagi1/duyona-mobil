/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs'),tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
 let cursor=0,response;const hooks=[],effects=[],timers=new Map(),calls=[];let nextTimer=0;
 const summary={story_id:7,views:8,unique_viewers:4,likes:2,dm_replies:1,widget_responses:3,mention_taps:1,link_taps:2,sticker_taps:4,forward:5,back:1,exits:2,engagement_rate:.5};
 const person=id=>({id,user:{id,name:'User '+id,username:'user'+id,profile_image:'avatars/'+id+'.jpg'},liked:true});
 response=(url)=>url.endsWith('/viewers')?{data:[person(1)],next_cursor:1}:summary;
 const react={useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{hooks[i]=typeof v==='function'?v(hooks[i]):v;}];},useRef:v=>{const i=cursor++;return hooks[i]??(hooks[i]={current:v});},useEffect:(fn,deps)=>{const i=cursor++,old=hooks[i];if(!old||deps.some((v,n)=>v!==old.deps[n])){hooks[i]={deps};effects.push(()=>{old?.cleanup?.();hooks[i].cleanup=fn();});}}};
 const jsx=(type,props)=>({type,props}),rn={Platform:{OS:'ios'},StyleSheet:{create:v=>v},Keyboard:{dismiss(){}}};for(const n of ['ActivityIndicator','KeyboardAvoidingView','Modal','Pressable','ScrollView','Text','TextInput','View'])rn[n]=n;
 const deps={react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'react-native-safe-area-context':{useSafeAreaInsets:()=>({bottom:34})},'../config':load('config.ts'),'../ui/StoryUserAvatar':{__esModule:true,default:'Avatar'},'../ui/StoryIcon':{__esModule:true,default:'Icon'},'../feedback/haptics':{storyHaptic(){}},'expo-router':{router:{push(){}}},'../../../app/src/lib/apiClient':{__esModule:true,default:{get:async(url,options)=>{calls.push({url,options});return{data:await response(url,options)};}}}};
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/Statistics.tsx'),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{AbortController,Number,setTimeout:fn=>{timers.set(++nextTimer,fn);return nextTimer;},clearTimeout:id=>timers.delete(id)})(name=>{assert.ok(name in deps,name);return deps[name];},m,m.exports);
 const props={storyId:7,open:true,onClose(){}};
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 const render=()=>{cursor=0;const tree=flat(m.exports.default(props));effects.splice(0).forEach(fn=>fn());return tree;};
 const find=label=>{const node=render().find(n=>n.props?.accessibilityLabel===label);assert.ok(node,label);return node.props;};
 return{calls,summary,person,render,find,setResponse:fn=>{response=fn;},async settle(){for(let i=0;i<3;i++){render();const jobs=[...timers.values()];timers.clear();jobs.forEach(fn=>fn());await tick();}return render();}};
}
test('compact statistics show three real totals and disclose secondary metrics on request',async()=>{
 const f=fixture();await f.settle();
 f.find('Görüntüleme: 8');f.find('Beğeni: 2');f.find('Yanıt: 4');
 assert.ok(!f.render().some(n=>n.props?.children==='DM yanıtı'));
 const detail=f.find('İstatistik ayrıntılarını göster');assert.equal(detail.accessibilityState.expanded,false);detail.onPress();
 assert.equal(f.find('İstatistik ayrıntılarını göster').accessibilityState.expanded,true);assert.ok(f.render().some(n=>n.props?.children==='DM yanıtı'));
 f.find('İstatistik ayrıntılarını göster').onPress();assert.ok(!f.render().some(n=>n.props?.children==='DM yanıtı'));f.find('Yanıt: 4');
});
test('viewer search is optional and does not reload summary totals; avatars remain attached to people',async()=>{
 const f=fixture();await f.settle();assert.ok(!f.render().some(n=>n.props?.accessibilityLabel==='Görüntüleyenlerde ara'));
 f.find('Görüntüleyenlerde aramayı aç').onPress();f.find('Görüntüleyenlerde ara').onChangeText('Ada');await f.settle();
 assert.equal(f.calls.filter(c=>c.url.endsWith('/statistics')).length,1);assert.equal(f.calls.at(-1).options.params.q,'Ada');
 assert.equal(f.render().find(n=>n.type==='Avatar').props.user.profile_image,'avatars/1.jpg');f.find('Görüntüleyen aramasını kapat').onPress();await f.settle();assert.equal(f.calls.at(-1).options.params.q,'');f.find('Görüntüleme: 8');
});
test('pagination locks duplicate taps and discards a late page from an older search',async()=>{
 const f=fixture();let resolvePage;
 f.setResponse((url,options)=>{if(!url.endsWith('/viewers'))return f.summary;if(options.params.cursor)return new Promise(resolve=>{resolvePage=resolve;});return{data:[f.person(options.params.q?3:1)],next_cursor:options.params.q?null:1};});
 await f.settle();const more=f.find('Daha fazla görüntüleyen yükle');more.onPress();more.onPress();await tick();assert.equal(f.calls.filter(c=>c.options.params?.cursor).length,1);
 f.find('Görüntüleyenlerde aramayı aç').onPress();f.find('Görüntüleyenlerde ara').onChangeText('Yeni');await f.settle();
 resolvePage({data:[f.person(2)],next_cursor:null});await tick();assert.deepEqual(Array.from(f.render().filter(n=>n.type==='Avatar').map(n=>n.props.user.id)),[3]);
});
