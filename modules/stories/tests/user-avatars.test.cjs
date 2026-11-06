/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
function compile(file,deps={}){
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{assert.ok(name in deps,name);return deps[name];},m,m.exports);return m.exports;
}
function fixture(file,props){
 let cursor=0,dirty;const hooks=[],effects=[];
 const react={useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{const next=typeof v==='function'?v(hooks[i]):v;if(next!==hooks[i]){hooks[i]=next;dirty=true;}}];},useEffect:(fn,deps)=>{const i=cursor++;if(!hooks[i]||deps.some((v,n)=>v!==hooks[i][n])){hooks[i]=deps;effects.push(fn);}},useMemo:fn=>fn()};
 const jsx=(type,props,key)=>({type,props,key}),rn={View:'View',Text:'Text',Image:'Image',StyleSheet:{create:v=>v,flatten:styles=>Object.assign({},...styles.flat(Infinity).filter(Boolean))}};
 const app=path.join(__dirname,'../../../app'),avatar=compile(path.join(app,'src/lib/avatar.js')),actor=compile(path.join(app,'src/lib/notificationActor.js'));
 const media=compile(path.join(app,'src/lib/mediaUrl.js'),{'../config/api':{API_CONFIG:{FRONT_URL:'https://api.duyona.com/public'}}});
 const deps={react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'../src/lib/avatar':avatar,'../../../app/components/AvatarWithFallback':{__esModule:true,default:'BaseAvatar'},'../../../app/src/lib/mediaUrl':media,'../../../app/src/lib/notificationActor':actor,'../config':load('config.ts')};
 const component=compile(file,deps).default;
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 return{props,render(){for(let i=0;i<10;i++){cursor=0;dirty=false;const result=flat(component(props));effects.splice(0).forEach(fn=>fn());if(!dirty)return result;}throw Error('render loop');}};
}
test('shared Story avatar resolves real profile photos, prefers uploaded images and resets identity on person changes',()=>{
 const f=fixture(path.join(__dirname,'../ui/StoryUserAvatar.tsx'),{user:{id:1,name:'Ada Veli',profile_image:'avatars/ada.jpg',avatar_url:'https://cdn.example.com/old.jpg'},size:36});
 const base=()=>f.render().find(n=>n.type==='BaseAvatar');
 assert.equal(base().props.uri,'https://api.duyona.com/public/storage/avatars/ada.jpg');assert.equal(base().props.style.width,36);
 const key=base().key;f.props.user={id:2,name:'Yeni kullanıcı',avatar_url:'https://cdn.example.com/second.jpg'};
 assert.equal(base().props.uri,'https://cdn.example.com/second.jpg');assert.notEqual(base().key,key);
 f.props.user={id:3,name:'Fotoğrafsız',profile_image:'null',avatar_url:'undefined'};assert.equal(base().props.uri,null);assert.equal(base().props.label,'Fotoğrafsız');
});
test('existing avatar component falls back on image failure and recovers when a real photo changes',()=>{
 const f=fixture(path.join(__dirname,'../../../app/components/AvatarWithFallback.jsx'),{uri:'https://cdn.example.com/broken.jpg',label:'Ada Veli',style:{width:36,height:36}});
 let image=f.render().find(n=>n.type==='Image');assert.deepEqual(image.props.source,{uri:f.props.uri});image.props.onError();
 assert.ok(!f.render().some(n=>n.type==='Image'));assert.ok(f.render().some(n=>n.props?.children==='AV'));
 f.props.uri='https://cdn.example.com/new.jpg';assert.equal(f.render().find(n=>n.type==='Image').props.source.uri,f.props.uri);
});
test('participant and response parsers preserve optional photos and tolerate older or malformed avatar metadata',()=>{
 const {parseChainPage}=load('viewer/chainState.ts'),{parseWidgetState}=load('viewer/widgetState.ts');
 const person={story_id:7,user_id:2,name:'User',profile_image:' avatars/person.jpg ',avatar_url:'https://cdn.example.com/person.jpg'};
 const page=parseChainPage({prompt:'Konu',can_join:true,next_cursor:null,participants:[person]});assert.equal(page.participants[0].profile_image,'avatars/person.jpg');assert.equal(page.participants[0].avatar_url,person.avatar_url);
 const user={id:2,name:'User',username:null,profile_image:'avatars/person.jpg',avatar_url:{invalid:true}};
 const state=parseWidgetState({story_id:7,sticker_id:'widget',kind:'question',server_now:'2026-11-06T12:00:00Z',active:true,can_respond:false,mine:null,count:1,responses:[{id:1,user,answer:{text:'Yanıt'},created_at:'2026-11-06T12:00:00Z'}],next_cursor:null},7,'widget');
 assert.equal(state.responses[0].user.profile_image,'avatars/person.jpg');assert.equal(state.responses[0].user.avatar_url,null);assert.equal(state.responses[0].user.username,null);
 assert.equal(parseChainPage({prompt:'Konu',can_join:true,next_cursor:null,participants:[{story_id:7,user_id:2,name:'Old user'}]}).participants[0].user_id,2);
});
