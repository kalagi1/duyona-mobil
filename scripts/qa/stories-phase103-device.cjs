// Physical iPhone native rendering/export and programmatic UI callback checks.
// Does not claim physical finger testing. No backend writes or Photos saves.
const {runDeviceProbe}=require('./stories-inspector-client.cjs');
async function probe(mod){
 const fs=mod('node_modules/expo-file-system/src/legacy/index.ts');if(!fs.documentDirectory.includes('/var/mobile/'))throw Error('Physical iPhone required');
 const store=mod('modules/stories/storage/captures.ts'),tools=mod('modules/stories/editor/tools.ts'),snap=mod('modules/stories/editor/objectGesture.ts');
 const router=mod('node_modules/expo-router/build/imperative-api.js').router,api=mod('app/src/lib/apiClient.js').default;
 const root=fs.documentDirectory+'phase103-qa/';await fs.makeDirectoryAsync(root,{intermediates:true});
 const pointer=fs.documentDirectory+'duyona-stories-v1/captures/latest.json',previous=await fs.readAsStringAsync(pointer),owned=[];
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const all=root=>{const out=[];function visit(n){if(!n)return;out.push(n);for(let c=n.child;c;c=c.sibling)visit(c);}if(root)visit(root);else{const h=globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;for(const k of h.renderers.keys())for(const r of h.getFiberRoots(k))visit(r.current);}return out;};
 let session;
 const workspace=()=>all().filter(n=>n.memoizedProps?.session?.id===session).at(-1),nodes=()=>all(workspace());
 const until=async(test,label)=>{for(let i=0;i<80;i++){const value=await test();if(value)return value;await wait(150);}throw Error('Timed out: '+label);};
 const button=label=>nodes().find(n=>n.memoizedProps?.accessibilityLabel===label&&typeof n.memoizedProps?.onPress==='function'&&!n.memoizedProps.disabled);
 const object=id=>nodes().find(n=>n.memoizedProps?.layer?.id===id&&typeof n.memoizedProps?.onGuides==='function')?.memoizedProps;
 const field=()=>nodes().find(n=>n.memoizedProps?.accessibilityLabel==='Story metni'&&typeof n.memoizedProps?.onChangeText==='function')?.memoizedProps;
 async function capture(name){const shot=mod('node_modules/react-native-view-shot/src/index.tsx'),uri=await shot.captureScreen({format:'png',result:'tmpfile'});await fs.copyAsync({from:uri.startsWith('file:')?uri:'file://'+uri,to:root+name});shot.releaseCapture(uri);}
 const report={physicalDevice:true,physicalGestures:false,programmaticCallbacks:true,backendMutations:false,photosSaved:false,checks:[],exports:{},sessions:[]};
 try{
  const capabilities=(await api.get('/stories/publishing-capabilities')).data;report.liveTextMentions=capabilities.text_mentions_version===1;
  const source=fs.documentDirectory+'story-export-qa/base.png',original=await fs.getInfoAsync(source,{md5:true});if(!original.exists)throw Error('Named synthetic fixture missing');
  session=await store.persistCapture({id:'phase103-photo',kind:'photo',uri:source,width:1080,height:1920});owned.push(session);report.sessions.push(session);const photoSession=session;
  const base=(await store.readCapture(session)).composition;
  const text={...tools.newText(),text:'Ortaya hizala\nDuyona',transform:{x:.3,y:.4,scale:1,rotation:0}},second={...tools.newText(),text:'Bu metin bagimsiz',transform:{x:.5,y:.7,scale:.8,rotation:0}};
  const emoji=tools.newSticker({kind:'emoji',value:String.fromCodePoint(0x1f49b)}),link=tools.newSticker({kind:'link',url:'https://duyona.com/',label:'Duyona'});
  const layers=[text,second,{...emoji,transform:{x:.25,y:.82,scale:.7,rotation:0}},{...link,transform:{x:.5,y:.23,scale:1,rotation:0}}];
  await store.saveCaptureComposition(session,{...base,revision:1,layers});router.push({pathname:'/story/editor',params:{sessionId:session}});await until(workspace,'editor');await wait(700);
  object(text.id).onSelect();await wait(180);
  if(!button('Öğeyi düzenle')||!button('Seçimi bırak')||button('Metin ekle'))throw Error('Context tools mismatch');
  const p=object(text.id),aligned=snap.snapObject({...p.layer.transform,x:.5+4/p.width,y:.5+4/p.height},snap.NO_GUIDES,p.width,p.height);
  p.onCommit({...p.layer,transform:aligned.value});await wait(250);object(text.id).onDrag(true,false,false);object(text.id).onGuides(aligned.guides);await wait(180);
  if(!nodes().some(n=>n.memoizedProps?.testID==='story-align-x')||!nodes().some(n=>n.memoizedProps?.testID==='story-align-y'))throw Error('Center guides missing');await capture('center-guides.png');
  object(text.id).onDrag(true,true,true);await wait(180);if(!nodes().some(n=>n.memoizedProps?.testID==='story-trash-target'))throw Error('Trash target missing');await capture('trash-target.png');
  object(text.id).onDrag(false,false,false);object(text.id).onGuides(snap.NO_GUIDES);await wait(100);
  if(nodes().some(n=>['story-align-x','story-align-y','story-trash-target'].includes(n.memoizedProps?.testID)))throw Error('Transient chrome remained');
  button('Öğeyi düzenle').memoizedProps.onPress();await until(field,'text editor');
  field().onChangeText('Ortaya hizala\nDuyona\n@a');await wait(120);
  // Use actual caret length, allowing the real search/selection path to run.
  const length=field().value.length;field().onSelectionChange({nativeEvent:{selection:{start:length,end:length}}});
  const person=await until(()=>nodes().find(n=>/^@.+ etiketle$/.test(n.memoizedProps?.accessibilityLabel||'')&&typeof n.memoizedProps.onPress==='function'),'real mention suggestion');
  person.memoizedProps.onPress();await wait(220);field().onChangeText(field().value+'\nYeni satir.');await wait(250);await capture('multiline-text.png');
  button('Metni tamamla').memoizedProps.onPress();await wait(500);
  const scene=await until(async()=>{const c=(await store.readCapture(session)).composition;return c.layers.find(l=>l.id===text.id)?.mentions?.length?c:null;},'saved mentions');
  const edited=scene.layers.find(l=>l.id===text.id);
  if(edited.transform.x!==.5||edited.transform.y!==.5||edited.text.split('\n').length!==4||JSON.stringify(scene.layers.find(l=>l.id===second.id))!==JSON.stringify(second))throw Error('Independent layer persistence failed');
  report.checks.push('Contextual tools and ephemeral center/trash UI','Native multiline input, real mention lookup, independent layer identities and centered durable transform');
  if(nodes().some(n=>['Geri al','Yeniden yap'].includes(n.memoizedProps?.accessibilityLabel)))throw Error('Undo/redo visible');
  if(button('Seçimi bırak'))button('Seçimi bırak').memoizedProps.onPress();await wait(150);await capture('editor-photo.png');
  async function render(name,composition){const renderer=nodes().find(n=>n.ref?.current?.capture)?.ref.current;if(!renderer)throw Error('Native renderer missing');const abort=new AbortController();const out=await mod('modules/stories/export/exporter.ts').renderExport(composition,part=>renderer.capture(composition,part,abort.signal),abort.signal,()=>{});const info=await mod('modules/stories/export/native.ts').exportNative().inspectAsync(out.uri);if(info.width!==1080||info.height!==1920||!out.bytes)throw Error('Export invalid');report.exports[name]={mime:out.mime,width:out.width,height:out.height,bytes:out.bytes,durationMs:info.durationMs,hasAudio:info.hasAudio};}
  await render('jpeg',scene);
  const native=mod('modules/stories/export/native.ts').exportNative(),videoUri=fs.documentDirectory+'story-export-qa/source.mp4',videoInfo=await native.inspectAsync(videoUri);
  session=await store.persistCapture({id:'phase103-video',kind:'video',uri:videoUri,width:videoInfo.width,height:videoInfo.height,durationMs:videoInfo.durationMs,hasAudio:videoInfo.hasAudio});owned.push(session);report.sessions.push(session);
  const video=(await store.readCapture(session)).composition;await store.saveCaptureComposition(session,{...video,revision:1,layers:scene.layers});router.push({pathname:'/story/editor',params:{sessionId:session}});await until(workspace,'video editor');await wait(500);await render('mp4',(await store.readCapture(session)).composition);
  report.checks.push('Actual shared scene renders the same centered edits into 1080x1920 native JPEG and MP4');
  report.originalUnchanged=(await fs.getInfoAsync(source,{md5:true})).md5===original.md5;if(!report.originalUnchanged)throw Error('Source modified');
  session=photoSession;router.push({pathname:'/story/editor',params:{sessionId:session}});await until(workspace,'manual check scene');report.manualSession=photoSession;return report;
 }catch(error){report.error=String(error.message||error);throw error;}
 finally{if(owned.includes(JSON.parse(await fs.readAsStringAsync(pointer)).id)){await fs.writeAsStringAsync(pointer,previous);report.latestPointerRestored=true;}await fs.writeAsStringAsync(root+'report.json',JSON.stringify(report,null,2));}
}
runDeviceProbe(probe,{},'iPhone',120000).then(r=>{console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
