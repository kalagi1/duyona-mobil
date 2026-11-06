/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function menu({own=true,capability=false,save=async()=>{}}={}){
 let cursor=0;const hooks=[],calls=[];let cached=[{user:{id:1},items:[{id:10},{id:11}]}];
 const react={useRef:initial=>{const i=cursor++;return hooks[i]??(hooks[i]={current:initial});},useState:initial=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof initial==='function'?initial():initial;return[hooks[i],value=>{hooks[i]=typeof value==='function'?value(hooks[i]):value;}];},useEffect:()=>{}};
 const jsx=(type,props)=>({type,props});
 const deps={'../config':require('./runtime.cjs').load('config.ts'),'react-native-safe-area-context':{useSafeAreaInsets:()=>({bottom:34})},'../ui/StoryIcon':{__esModule:true,default:'Icon'},'@expo/vector-icons':{Ionicons:'Icon'},'@tanstack/react-query':{useQuery:({queryKey})=>queryKey.includes('capabilities')?({data:{ownerId:1,audienceUpdate:capability,publicLabel:'Herkes'}}):({}),useQueryClient:()=>({cancelQueries:async()=>{},setQueryData:(_,fn)=>{cached=fn(cached);},removeQueries:()=>{},invalidateQueries:async()=>{}})},'expo-router':{router:{push:value=>calls.push(['navigate',value])}},react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{ActivityIndicator:'Spinner',ScrollView:'ScrollView',Modal:'Modal',Platform:{OS:'ios'},Pressable:'Pressable',Text:'Text',View:'View',StyleSheet:{create:v=>v}},'../publish/api':{getCapabilities:async()=>{},publishError:e=>e.message,storyFeedKey:id=>['feed',id]},'./management':{deleteStory:async(...args)=>calls.push(['delete',...args]),reportStory:async(...args)=>calls.push(['report',...args]),setStoryAudience:async(...args)=>calls.push(['audience',...args]),withoutStory:(groups,id)=>groups.map(g=>({...g,items:g.items.filter(i=>i.id!==id)}))},'./safety':{blockStoryAuthor:async id=>calls.push(['block',id]),getStoryControls:async()=>{},setStoryControls:async()=>{}},'./saveStory':{saveOwnStory:async(...args)=>{calls.push(['save']);await save(...args);}}};
 const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/StoryMenu.tsx'),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{if(!(name in deps))throw Error(name);return deps[name];},m,m.exports);
 const props={ownerId:1,user:{id:own?1:2},item:{id:10,close_friends_only:false},onClose:()=>calls.push(['close']),onDeleted:()=>calls.push(['removed']),onNotice:message=>calls.push(['notice',message])};
 function expand(node){if(Array.isArray(node))return node.flatMap(expand);if(!node||typeof node!=='object')return[];if(typeof node.type==='function')return expand(node.type(node.props));return[node,...expand(node.props?.children)];}
 function render(){cursor=0;return expand(m.exports.default(props));}
 function label(node){const text=node.props?.children;return typeof text==='string'?text:Array.isArray(text)?text.map(n=>typeof n==='string'?n:label(n||{})).join(''):text?.props?label(text):'';}
 function press(text){const button=render().find(node=>node.type==='Pressable'&&label(node)===text);assert.ok(button,'button '+text);button.props.onPress();}
 return{render,press,calls,cached:()=>cached,labels:()=>render().filter(n=>n.type==='Pressable').map(label)};
}
test('own delete opens confirmation first; cancel never calls backend; confirm updates the common cache',async()=>{
 const f=menu();f.press('Sil');assert.ok(f.labels().includes('Vazgeç'));assert.ok(!f.calls.some(c=>c[0]==='delete'));
 f.press('Vazgeç');assert.ok(!f.calls.some(c=>c[0]==='delete'));f.press('Sil');f.press('Sil');await tick();
 assert.equal(f.calls.filter(c=>c[0]==='delete').length,1);assert.deepEqual(f.cached()[0].items,[{id:11}]);assert.ok(f.calls.some(c=>c[0]==='removed'));
});
test('other Story never exposes delete/save/settings; reporting waits for a selected reason',async()=>{
 const f=menu({own:false});assert.ok(!f.labels().includes('Sil'));assert.ok(!f.labels().includes('Kaydet'));f.press('Şikâyet Et');assert.ok(!f.calls.length);f.press('Spam veya yanıltıcı içerik');await tick();assert.equal(f.calls[0][0],'report');
});
test('settings expose only actual account routes until backend supports per-Story audiences',async()=>{
 const f=menu();f.press('Paylaşım Ayarları');assert.ok(!f.labels().some(l=>l.startsWith('Hikâyen ·')));f.press('Yakın arkadaşlarını düzenle');assert.deepEqual(f.calls.at(-1),['navigate','/profile/close-friends']);
 const g=menu({capability:true});g.press('Paylaşım Ayarları');g.press('Yakın Arkadaşlar');await tick();assert.deepEqual(g.calls[0],['audience',10,'close_friends']);
});
test('double save taps start only one real Photos operation',async()=>{
 let complete;const f=menu({save:()=>new Promise(resolve=>{complete=resolve;})});f.press('Kaydet');f.press('Kaydet');assert.equal(f.calls.filter(c=>c[0]==='save').length,1);complete();await tick();assert.ok(f.calls.some(c=>c[0]==='notice'&&/kaydedildi/.test(c[1])));
});

test('blocking from a Story requires confirmation before calling the account block endpoint', async () => {
 const f = menu({ own: false });
 f.press('Kullanıcıyı engelle'); f.press('Vazgeç');
 assert.deepEqual(f.calls, []);
 f.press('Kullanıcıyı engelle'); f.press('Engelle');
 await tick();
 assert.deepEqual(f.calls[0], ['block', 2]);
});
