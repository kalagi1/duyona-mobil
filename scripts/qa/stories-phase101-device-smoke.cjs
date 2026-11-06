// Native iPhone render/export and real user-search probe. UI callbacks are invoked
// through the development inspector, NOT physical touches. No backend mutations.
const {runDeviceProbe}=require('./stories-inspector-client.cjs');
async function probe(mod){
 const fs=mod('node_modules/expo-file-system/src/legacy/index.ts');
 if(!fs.documentDirectory.includes('/var/mobile/'))throw Error('Physical iPhone required');
 const store=mod('modules/stories/storage/captures.ts'),tools=mod('modules/stories/editor/tools.ts'),history=mod('modules/stories/editor/history.ts');
 const users=mod('modules/stories/stickers/mentionUsers.ts'),router=mod('node_modules/expo-router/build/imperative-api.js').router;
 const native=mod('modules/stories/export/native.ts').exportNative(),exporter=mod('modules/stories/export/exporter.ts');
 const shot=mod('node_modules/react-native-view-shot/src/index.tsx');
 const api=mod('app/src/lib/apiClient.js').default;
 const root=fs.documentDirectory+'story-phase101-qa/';await fs.makeDirectoryAsync(root,{intermediates:true});
 const pointer=fs.documentDirectory+'duyona-stories-v1/captures/latest.json',previous=await fs.readAsStringAsync(pointer),owned=[];
 const report={physical:true,physicalGestures:false,uiCallbacks:true,backendMutations:false,sessions:{},exports:{},screenshots:[],checks:[]};
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 function all(root){const list=[];function visit(n){if(!n)return;list.push(n);for(let c=n.child;c;c=c.sibling)visit(c);}if(root)visit(root);else{const hook=globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;for(const id of hook.renderers.keys())for(const r of hook.getFiberRoots(id))visit(r.current);}return list;}
 let session;
 const workspace=()=>all().find(n=>n.type?.name==='EditorWorkspace'&&n.memoizedProps?.session?.id===session);
 const find=label=>all(workspace()).find(n=>n.memoizedProps?.accessibilityLabel===label&&typeof n.memoizedProps?.onPress==='function');
 const input=()=>all(workspace()).find(n=>n.memoizedProps?.accessibilityLabel==='Story metni'&&typeof n.memoizedProps?.onChangeText==='function');
 async function wait(test){for(let i=0;i<50;i++){const found=test();if(found)return found;await pause(100);}throw Error('UI state timed out');}
 async function capture(name){const uri=await shot.captureScreen({format:'png',result:'tmpfile'});await fs.copyAsync({from:uri.startsWith('file:')?uri:'file://'+uri,to:root+name});shot.releaseCapture(uri);report.screenshots.push(name);}
 try{
  report.capabilities=(await api.get('/stories/publishing-capabilities')).data;
  const people=await users.searchMentionUsers('a',new AbortController().signal);if(people.length<2)throw Error('Two real users needed for mention check');
  const fixture=fs.documentDirectory+'story-export-qa/base.png',original=await fs.getInfoAsync(fixture,{md5:true});if(!original.exists)throw Error('Named synthetic photo fixture missing');
  session=await store.persistCapture({id:'phase101-fixture',kind:'photo',uri:fixture,width:1080,height:1920});owned.push(session);report.sessions.photo=session;
  router.push({pathname:'/story/editor',params:{sessionId:session}});await wait(workspace);await pause(700);
  (await wait(()=>find('Metin ekle'))).memoizedProps.onPress();await wait(input);
  let text='Küçük anlar,\ngüzel hikâyeler.\n';
  for(const person of people.slice(0,2)){
   text+=`@${person.username}`;input().memoizedProps.onChangeText(text);await pause(100);
   input().memoizedProps.onSelectionChange({nativeEvent:{selection:{start:text.length,end:text.length}}});
   const choice=await wait(()=>find(`@${person.username} etiketle`));
   if(report.screenshots.length===0)await capture('mention-search.png');
   choice.memoizedProps.onPress();await pause(150);text=input().memoizedProps.value;
  }
  input().memoizedProps.onChangeText(text+'\nBirlikte daha güzel.');await pause(600);
  await capture('text-editor.png');find('Metni tamamla').memoizedProps.onPress();await pause(600);
  const saved=await store.readCapture(session),layer=saved.composition.layers.find(l=>l.kind==='text');
  if(layer?.mentions?.length!==2||!layer.text.includes('\n'))throw Error('Multiline mention persistence failed');
  let state=history.createEditorHistory(saved.composition);
  for(const [i,emoji]of ['✨','❤️','\ud83c\udf3f'].entries())state=history.editHistory(state,{type:'put-layer',layer:{...tools.newSticker({kind:'emoji',value:emoji}),transform:{x:.25+i*.25,y:.75,scale:.6,rotation:(i-1)*.2}}});
  const expected=JSON.stringify(state.present.layers);state=history.editHistory(state,{type:'delete-layer',id:state.present.layers[1].id});state=history.editHistory(state,{type:'undo'});
  if(JSON.stringify(state.present.layers)!==expected)throw Error('Multi-sticker undo mismatch');
  await store.saveCaptureComposition(session,state.present);
  router.replace({pathname:'/story/editor',params:{sessionId:session}});await pause(800);
  // Use a fresh route key for the stored QA scene, rather than changing a user draft.
  router.back();await pause(150);router.push({pathname:'/story/editor',params:{sessionId:session}});await wait(workspace);await pause(700);
  await capture('editor-photo.png');
  async function render(kind,scene){const renderer=all(workspace()).find(n=>typeof n.ref?.current?.capture==='function');if(!renderer)throw Error('Snapshot renderer not found');const start=Date.now();const out=await exporter.renderExport(scene,part=>renderer.ref.current.capture(scene,part,new AbortController().signal),new AbortController().signal,()=>{});const inspected=await native.inspectAsync(out.uri);if(inspected.width!==1080||inspected.height!==1920)throw Error('Export dimensions mismatch');report.exports[kind]={...out,elapsedMs:Date.now()-start,inspected};await fs.copyAsync({from:out.uri,to:root+(kind==='photo'?'photo.jpg':'video.mp4')});}
  await render('photo',(await store.readCapture(session)).composition);
  const videoUri=fs.documentDirectory+'story-export-qa/source.mp4',info=await native.inspectAsync(videoUri);
  session=await store.persistCapture({id:'phase101-video',kind:'video',uri:videoUri,width:info.width,height:info.height,durationMs:info.durationMs,hasAudio:info.hasAudio});owned.push(session);report.sessions.video=session;
  const video=await store.readCapture(session);await store.saveCaptureComposition(session,{...video.composition,revision:1,layers:state.present.layers});
  router.replace({pathname:'/story/editor',params:{sessionId:session}});await wait(workspace);await pause(700);
  await render('video',(await store.readCapture(session)).composition);
  report.originalUnchanged=(await fs.getInfoAsync(fixture,{md5:true})).md5===original.md5;
  report.checks.push('real user search and two independent IDs','native multiline TextInput callbacks and durable mentions','three separate stickers and undo','shared SnapshotRenderer JPEG and native MP4 export');
  await fs.writeAsStringAsync(root+'report.json',JSON.stringify(report,null,2));return report;
 }catch(error){report.error=String(error.message||error);await fs.writeAsStringAsync(root+'report.json',JSON.stringify(report,null,2));throw error;}
 finally{if(owned.includes(JSON.parse(await fs.readAsStringAsync(pointer)).id))await fs.writeAsStringAsync(pointer,previous);}
}
runDeviceProbe(probe,{},'iPhone').then(r=>{console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
