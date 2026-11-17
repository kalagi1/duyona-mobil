/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function fixture({playing=true,cancelled=false,fail=false,background=false,unmount=false}={}){
 const source=fs.readFileSync(path.join(__dirname,'../editor/EditorScreen.tsx'),'utf8');
 const ast=ts.createSourceFile('editor.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 let fn;
 function visit(node){if(ts.isFunctionDeclaration(node)&&node.name?.text==='pickPhotos')fn=node.getText(ast);ts.forEachChild(node,visit);}visit(ast);
 const calls=[],lock={current:false},mounted={current:true},state={currentState:'active'};
 let release;
 const player={clock:()=>({time:7,playing}),pause:()=>calls.push('pause'),play:()=>calls.push('play')};
 const picker=async()=>{await new Promise(resolve=>{release=resolve;});if(background)state.currentState='background';if(unmount)mounted.current=false;return{canceled:cancelled,assets:[{uri:'file:///image.jpg',width:100,height:200}]};};
 const module={exports:{}};
 const code=ts.transpileModule(fn+'\nmodule.exports=pickPhotos;',{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInNewContext(code,{module,pendingPhotoResume:{current:false},photoImportLock:lock,mounted,AppState:state,current:{current:{present:{layers:[]}}},isPhoto:()=>false,video:{current:player},setPhotoPicking:value=>calls.push(['busy',value]),setToolError:message=>calls.push(['error',message]),ImagePicker:{launchImageLibraryAsync:picker},session:{id:'draft',ownerId:12},newLayerId:()=> 'photo-id',persistCollagePhoto:async(_,asset)=>{if(fail)throw Error('disk full');return asset;},photoLayer:asset=>({id:'layer',content:{asset,crop:{}} ,transform:{x:.5,y:.5}}),act:action=>calls.push(action.type),setSelected:()=>{}});
 return{run:module.exports,calls,release:()=>release(),lock};
}
test('photo import resumes a playing video on success, cancellation and error',async()=>{
 for(const config of [{},{cancelled:true},{fail:true}]){
  const f=fixture(config),pending=f.run(false);assert.equal(f.lock.current,true);
  await f.run(false);assert.equal(f.calls.filter(call=>call==='pause').length,1);
  f.release();await pending;assert.equal(f.calls.filter(call=>call==='play').length,1);assert.equal(f.lock.current,false);
  assert.deepEqual(f.calls.at(-2),['busy',false]);
 }
});
test('paused video, inactive app and unmounted editor never auto-play after importing',async()=>{
 for(const config of [{playing:false},{background:true},{unmount:true}]){
  const f=fixture(config),pending=f.run(false);f.release();await pending;assert.ok(!f.calls.includes('play'));assert.equal(f.lock.current,false);
 }
});
