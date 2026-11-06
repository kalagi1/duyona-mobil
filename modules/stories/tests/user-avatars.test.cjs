/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
function compile(file,deps={}){
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{assert.ok(name in deps,name);return deps[name];},m,m.exports);return m.exports;
}
function fixture(file,props){
 let cursor=0,dirty,profile,profileResponse;const hooks=[],effects=[],queries=[],requests=[];
 const react={useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{const next=typeof v==='function'?v(hooks[i]):v;if(next!==hooks[i]){hooks[i]=next;dirty=true;}}];},useEffect:(fn,deps)=>{const i=cursor++;if(!hooks[i]||deps.some((v,n)=>v!==hooks[i][n])){hooks[i]=deps;effects.push(fn);}},useMemo:fn=>fn()};
 const jsx=(type,props,key)=>({type,props,key}),rn={View:'View',Text:'Text',Image:'Image',StyleSheet:{create:v=>v,flatten:styles=>Object.assign({},...styles.flat(Infinity).filter(Boolean))}};
 const app=path.join(__dirname,'../../../app'),avatar=compile(path.join(app,'src/lib/avatar.js')),actor=compile(path.join(app,'src/lib/notificationActor.js'));
 const media=compile(path.join(app,'src/lib/mediaUrl.js'),{'../config/api':{API_CONFIG:{FRONT_URL:'https://api.duyona.com/public'}}});
 const deps={react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'@tanstack/react-query':{useQuery:options=>{queries.push(options);return{data:profile};}},'../../../app/src/lib/apiClient':{__esModule:true,default:{get:async(url,options)=>{requests.push({url,options});return{data:profileResponse};}}},'../src/lib/avatar':avatar,'../../../app/components/AvatarWithFallback':{__esModule:true,default:'BaseAvatar'},'../../../app/src/lib/mediaUrl':media,'../../../app/src/lib/notificationActor':actor,'../config':load('config.ts')};
 const component=compile(file,deps).default;
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 return{props,queries,requests,setProfile:value=>{profile=value;},setProfileResponse:value=>{profileResponse=value;},render(){for(let i=0;i<10;i++){cursor=0;dirty=false;const result=flat(component(props));effects.splice(0).forEach(fn=>fn());if(!dirty)return result;}throw Error('render loop');}};
}
test('shared Story avatar resolves real profile photos, prefers uploaded images and resets identity on person changes',()=>{
 const f=fixture(path.join(__dirname,'../ui/StoryUserAvatar.tsx'),{user:{id:1,name:'Ada Veli',profile_image:'avatars/ada.jpg',avatar_url:'https://cdn.example.com/old.jpg'},size:36});
 const image=()=>f.render().find(n=>n.type==='Image');
 assert.equal(image().props.source.uri,'https://api.duyona.com/public/storage/avatars/ada.jpg');assert.equal(image().props.style.width,36);assert.equal(f.queries.at(-1).enabled,false);
 const key=image().key;f.props.user={id:2,name:'Yeni kullanıcı',avatar_url:'https://cdn.example.com/second.jpg'};
 assert.equal(image().props.source.uri,'https://cdn.example.com/second.jpg');assert.notEqual(image().key,key);
 f.props.user={id:3,name:'Fotoğrafsız',profile_image:'null',avatar_url:'undefined'};assert.equal(image(),undefined);assert.equal(f.render().find(n=>n.type==='BaseAvatar').props.label,'Fotoğrafsız');assert.equal(f.queries.at(-1).enabled,true);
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
test('legacy replies without photo metadata load the real matching profile using the existing endpoint',async()=>{
 const f=fixture(path.join(__dirname,'../ui/StoryUserAvatar.tsx'),{user:{id:12,name:'Yanıtlayan'}});f.render();
 const query=f.queries.at(-1);assert.equal(query.enabled,true);assert.deepEqual(query.queryKey,['stories-v1','avatar','12']);
 f.setProfileResponse({user:{id:12,name:'Yanıtlayan',profile_image:'avatars/reply.jpg'}});const signal=new AbortController().signal;
 f.setProfile(await query.queryFn({signal}));const image=f.render().find(n=>n.type==='Image');assert.equal(image.props.source.uri,'https://api.duyona.com/public/storage/avatars/reply.jpg');assert.equal(f.requests[0].url,'/users/12/profile');assert.equal(f.requests[0].options.signal,signal);assert.deepEqual(image.props.source,{uri:image.props.source.uri});
});
test('broken primary photos try the alternative URL before looking up a profile and never loop failed images',()=>{
 const f=fixture(path.join(__dirname,'../ui/StoryUserAvatar.tsx'),{user:{id:1,name:'User',profile_image:'avatars/old.jpg',avatar_url:'https://cdn.example.com/current.jpg'}});
 f.render().find(n=>n.type==='Image').props.onError();let image=f.render().find(n=>n.type==='Image');assert.equal(image.props.source.uri,'https://cdn.example.com/current.jpg');assert.equal(f.queries.at(-1).enabled,false);
 image.props.onError();assert.ok(!f.render().some(n=>n.type==='Image'));assert.equal(f.queries.at(-1).enabled,true);
 f.setProfile({id:1,profile_image:'avatars/old.jpg',avatar_url:'https://cdn.example.com/current.jpg'});assert.ok(!f.render().some(n=>n.type==='Image'));assert.equal(f.requests.length,0);
});
test('profile lookup rejects mismatched users and recycled reply rows cannot show a previous person photo',async()=>{
 const f=fixture(path.join(__dirname,'../ui/StoryUserAvatar.tsx'),{user:{id:1,name:'First'}});f.render();f.setProfileResponse({id:2,profile_image:'avatars/other.jpg'});
 await assert.rejects(f.queries.at(-1).queryFn({signal:new AbortController().signal}),/eşleşmiyor/);
 f.setProfile({id:1,profile_image:'avatars/first.jpg'});assert.ok(f.render().some(n=>n.type==='Image'));
 f.props.user={id:2,name:'Second'};assert.ok(!f.render().some(n=>n.type==='Image'));
 f.props.user=null;f.render();assert.equal(f.queries.at(-1).enabled,false);
});
