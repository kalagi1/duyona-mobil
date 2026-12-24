/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { load } = require('./runtime.cjs');
const composition = load('core/composition.ts').createComposition('scene', {kind:'single',asset:{id:'photo',kind:'photo',uri:'file:///photo.jpg',width:1080,height:1920},transform:{x:.5,y:.5,scale:1,rotation:0},muted:false});
const size={width:360,height:640}, tick=()=>new Promise(resolve=>setImmediate(resolve));
function control({ platform='ios', enqueue=async()=>{}, videoEncoder=false }={}) {
  const states=[], calls=[],cleanups=[];
  const caps={ownerId:1,video:true,audiences:['public','close_friends'],closeFriendsCount:1};
  const jsx=(type,props)=>({type,props});
  const deps={'../ui/StoryIcon':{__esModule:true,default:'Icon'},'./StoryIcon':{__esModule:true,default:'Icon'}, '../feedback/haptics': { storyHaptic() {} },'../config':load('config.ts'),
    '@expo/vector-icons':{Ionicons:'Icon'},'react/jsx-runtime':{jsx,jsxs:jsx},'expo-router':{router:{push(){},replace:path=>calls.push(['navigate',path])}},
    react:{useRef:current=>({current}),useState:initial=>[initial,value=>states.push(value)],useEffect:effect=>{const cleanup=effect();if(cleanup)cleanups.push(cleanup);},useCallback:fn=>fn},
    'react-native':{Platform:{OS:platform},StyleSheet:{create:v=>v},View:'View',Text:'Text',Pressable:'Pressable',ActivityIndicator:'Spinner'},
    '@tanstack/react-query':{useQuery:()=>({data:caps,isError:false,isPending:false,refetch:async()=>{}})},
    '../../../app/src/hooks/useAppQueries':{useProfileQuery:()=>({data:{id:1}})},'../../../app/src/lib/safeNavigation':{useFocusEffect:()=>{}},
    '../core/composition':load('core/composition.ts'),'./retry': { retryable: () => false }, '../viewer/interactions':load('viewer/interactions.ts'),
    '../export/native':{videoExportAvailable:()=>videoEncoder},
    './api':{getCapabilities:async()=>caps,publishError:e=>e.message},
    './storage':{getJob:async(ownerId,scene,audience)=>({ownerId,composition:scene,audience})},
    './PublicationProvider':{usePublicationQueue:()=>({queue:{enqueue:async(job,size)=>{calls.push(['enqueue',job,size]);await enqueue(job);}}})},
  };
  const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../publish/ShareControls.tsx'),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{if(!(name in deps))throw Error(name);return deps[name];},m,m.exports);
  return {api:m.exports.useStoryPublication(),component:m.exports.default,calls,states,unmount:()=>cleanups.forEach(fn=>fn())};
}
test('share returns home after durable handoff, without awaiting export/upload or showing success',async()=>{
  let saved=false,complete;const f=control({enqueue:()=>{assert.ok(saved);return new Promise(resolve=>{complete=resolve;});}});
  const start=f.api.start(composition,'public',size,async()=>{saved=true;});await tick();
  assert.equal(f.calls.filter(c=>c[0]==='navigate').length,0);
  complete();await start;assert.deepEqual(f.calls.at(-1),['navigate','/home']);assert.equal(f.states.at(-1),null);
  assert.ok(!f.states.some(s=>s?.phase==='published'));
});
test('double tap hands off only once; editor unmount never cancels the app queue',async()=>{
  let complete;const f=control({enqueue:()=>new Promise(resolve=>{complete=resolve;})});
  const first=f.api.start(composition,'close_friends',size);await tick();await f.api.start(composition,'public',size);
  assert.equal(f.calls.filter(c=>c[0]==='enqueue').length,1);f.unmount();complete();await first;
  assert.equal(f.calls.filter(c=>c[0]==='navigate').length,0);
});
test('Android enqueues like iOS; unsupported platforms still cannot',async()=>{
  const f=control({platform:'android'});await f.api.start(composition,'public',size);assert.deepEqual(f.calls.at(-1),['navigate','/home']);
  const w=control({platform:'web'});await w.api.start(composition,'public',size);assert.equal(w.calls.length,0);assert.equal(w.states.at(-1).phase,'error');
});
test('local save/queue storage failure stays in editor and never navigates',async()=>{
  const f=control();await f.api.start(composition,'public',size,async()=>{throw Error('disk full');});assert.equal(f.calls.length,0);assert.equal(f.states.at(-1).phase,'error');
  const g=control({enqueue:async()=>{throw Error('queue disk full');}});await g.api.start(composition,'public',size);assert.equal(g.calls.filter(c=>c[0]==='navigate').length,0);assert.equal(g.states.at(-1).phase,'error');
});
test('inline retry persists the scene again before handing off',async()=>{
  let saves=0,writable=false;const f=control();
  await f.api.start(composition,'public',size,async()=>{saves++;if(!writable)throw Error('disk full');});
  f.api.retry();await tick();assert.equal(saves,2);assert.equal(f.calls.length,0);
  writable=true;f.api.retry();await tick();assert.equal(saves,3);assert.deepEqual(f.calls.at(-1),['navigate','/home']);
});
