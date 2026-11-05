const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const babel=require('@babel/core');

// Runs the real hook, repository and pager, replacing only native APIs and the
// React scheduler. Effect dependency changes and unmount cleanup are retained.
function session({platform='ios',permission={status:'granted',granted:true,accessPrivileges:'all'},total=200}={}) {
  const slots=[],pendingEffects=[],calls=[],events={};
  let index=0,dirty=false,active=true,current,requests=0,access=permission;
  let records=Array.from({length:total},(_,i)=>({id:`asset-${i}`,uri:`ph://fixture-${i}`,mediaType:i%3?'photo':'video',modificationTime:1}));
  let beforeRead=null,permissionError=false;
  const accessEvents=[];
  const equal=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
  const hooks={
    useState(initial) { const i=index++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],value=>{const next=typeof value==='function'?value(slots[i]):value;if(!Object.is(next,slots[i])){slots[i]=next;dirty=true;}}]; },
    useRef(value) { const [ref]=hooks.useState(()=>({current:value}));return ref; },
    useMemo(fn,deps) {const i=index++;if(!slots[i]||!equal(slots[i].deps,deps))slots[i]={deps,value:fn()};return slots[i].value;},
    useCallback(fn,deps) {return hooks.useMemo(()=>fn,deps);},
    useEffect(fn,deps) {const i=index++;if(!slots[i]||!equal(slots[i].deps,deps)){const previous=slots[i];slots[i]={deps,cleanup:previous?.cleanup};pendingEffects.push(()=>{previous?.cleanup?.();slots[i].cleanup=fn();});}},
  };
  const native={
    getPermissionsAsync:async()=>{if(permissionError)throw Error('native unavailable');return access;},
    requestPermissionsAsync:async()=>{requests++;access={status:'granted',granted:true,accessPrivileges:'all'};return access;},
    getAlbumsAsync:async()=>[{id:'camera',title:'Kamera',assetCount:records.length}],
    getAssetsAsync:async query=>{
      calls.push(query);if(beforeRead)await beforeRead(query);
      const visible=records.filter(a=>query.mediaType.includes(a.mediaType));
      const start=query.after?visible.findIndex(a=>a.id===query.after)+1:0;
      const assets=visible.slice(start,start+query.first).map(a=>({...a}));
      return {assets,endCursor:assets.at(-1)?.id,hasNextPage:start+query.first<visible.length,totalCount:visible.length};
    },
    addListener:callback=>{events.library=callback;return {remove(){delete events.library;}};},
    presentPermissionsPickerAsync:async()=>{},
  };
  const cache=new Map();
  function load(file) {
    if(cache.has(file))return cache.get(file);
    const code=babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,babelrc:false,configFile:false,plugins:['@babel/plugin-transform-modules-commonjs']}).code;
    const mod={exports:{}};
    const req=name=>{
      if(name==='react')return hooks;
      if(name==='react-native')return {Platform:{OS:platform},AppState:{addEventListener:(_,cb)=>{events.app=cb;return {remove(){delete events.app;}};}}};
      if(name==='expo-media-library/legacy')return native;
      if(name==='expo-file-system/legacy')return {getInfoAsync:async()=>({exists:false})};
      if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.js');
      return require(name);
    };
    vm.runInThisContext('(function(require,module,exports){'+code+'\n})',{filename:file})(req,mod,mod.exports);
    cache.set(file,mod.exports);return mod.exports;
  }
  const invokeHook=load(path.resolve('modules/stories/media-picker/useStoryMediaLibrary.js')).default;
  const onAccess=async (p,event)=>accessEvents.push({permission:p,event});
  function render(){if(!active)return;index=0;dirty=false;current=invokeHook(onAccess);for(const effect of pendingEffects.splice(0))effect();}
  async function settle(){for(let i=0;i<8;i++){await new Promise(resolve=>setImmediate(resolve));if(dirty)render();}return current;}
  render();
  return {
    settle,calls,accessEvents,
    get value(){if(dirty)render();return current;},get requests(){return requests;},
    setPermission:p=>{access=p;},setRecords:next=>{records=next;},get records(){return records;},
    onRead:fn=>{beforeRead=fn;},setPermissionError:value=>{permissionError=value;},
    emit:(event={hasIncrementalChanges:true})=>events.library?.(event),
    foreground:()=>events.app?.('active'),
    async flushEvents(){await new Promise(resolve=>setTimeout(resolve,280));return settle();},
    unmount(){active=false;for(const slot of slots)slot?.cleanup?.();},
  };
}

test('initial undetermined permission prompts once and reads only the first grid page',async()=>{
  const s=session({permission:{status:'undetermined',granted:false,canAskAgain:true}});
  try {const v=await s.settle();assert.equal(s.requests,1);assert.equal(v.assets.length,60);assert.equal(v.loading,false);assert.equal(v.checkingAccess,false);assert.equal(s.calls.filter(c=>c.first===60).length,1);} finally{s.unmount();}
});
test('denied access does not prompt repeatedly; granting in Settings refreshes on foreground',async()=>{
  const s=session({permission:{status:'denied',granted:false,canAskAgain:false,accessPrivileges:'none'}});
  try {
    assert.equal((await s.settle()).assets.length,0);assert.equal(s.requests,0);
    s.setPermission({status:'granted',granted:true,accessPrivileges:'all'});s.foreground();
    assert.equal((await s.flushEvents()).assets.length,60);assert.equal(s.requests,0);
  }finally{s.unmount();}
});
test('burst library changes refresh only visited pages, keep stable assets, and preserve scroll intent',async()=>{
  const s=session({total:1000});
  try {
    await s.settle();await s.value.loadMore();await s.settle();await s.value.loadMore();await s.settle();
    const stable=s.value.assets[80],before=s.calls.filter(c=>c.first===60).length;
    s.setRecords([{id:'new',uri:'ph://new',mediaType:'photo'},...s.records.filter(a=>a.id!=='asset-20')]);
    for(let i=0;i<20;i++)s.emit();
    await s.flushEvents();
    assert.equal(s.value.assets.length,180);assert.equal(s.value.assets[0].id,'new');
    assert.equal(s.value.assets.find(a=>a.id===stable.id),stable);
    assert.equal(s.calls.filter(c=>c.first===60).length-before,3);
    assert.equal(s.value.contentUpdate.reset,false);
    assert.ok(!s.value.assets.some(a=>a.id==='asset-20'));
  }finally{s.unmount();}
});
test('limited access scope changes discard cached pages and return only the new permitted set on iOS and Android',async()=>{
  for(const platform of ['ios','android']){
    const s=session({platform,permission:{status:'granted',granted:true,accessPrivileges:'limited'}});
    try {
      await s.settle();s.setRecords(s.records.slice(4,9));
      s.emit(platform==='ios'?{hasIncrementalChanges:false}:{});
      await s.flushEvents();
      assert.deepEqual(s.value.assets.map(a=>a.id),['asset-4','asset-5','asset-6','asset-7','asset-8']);
      assert.equal(s.value.contentUpdate.reset,true);
      assert.equal(s.requests,0);
    }finally{s.unmount();}
  }
});
test('revocation and native permission lookup failures hide old media',async()=>{
  const s=session();
  try {
    await s.settle();s.setPermission({status:'denied',granted:false,accessPrivileges:'none'});s.foreground();await s.flushEvents();
    assert.equal(s.value.assets.length,0);assert.equal(s.value.permission.granted,false);
    s.setPermission({status:'granted',granted:true,accessPrivileges:'all'});s.foreground();await s.flushEvents();assert.equal(s.value.assets.length,60);
    s.setPermissionError(true);s.foreground();await s.flushEvents();
    assert.equal(s.value.assets.length,0);assert.equal(s.value.permission,null);assert.ok(s.value.error);
  }finally{s.unmount();}
});
test('an obsolete album request cannot overwrite a later album or force the old scroll position',async()=>{
  const s=session();
  try {
    await s.settle();let release;
    s.onRead(query=>query.album==='old'?new Promise(resolve=>{release=resolve;}):Promise.resolve());
    const old=s.value.selectAlbum({id:'old',title:'Eski'});await s.settle();
    const latest=s.value.selectAlbum({id:'new',title:'Yeni'});await latest;await s.settle();
    release();await old;await s.settle();
    assert.equal(s.value.album.id,'new');assert.equal(s.value.contentUpdate.reset,true);
  }finally{s.unmount();}
});
test('unmount cancels queued refresh work and unsubscribes native listeners',async()=>{
  const s=session();await s.settle();const count=s.calls.length;
  s.emit();s.unmount();await s.flushEvents();assert.equal(s.calls.length,count);
});
