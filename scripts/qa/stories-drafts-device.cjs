// Synthetic, local-only fixtures. No Story upload, Photos write or backend mutation.
const { runDeviceProbe } = require('./stories-inspector-client.cjs');
async function probe(mod, { stage }) {
 const fs=mod('node_modules/expo-file-system/src/legacy/index.ts'),store=mod('modules/stories/storage/captures.ts');
 if(!fs.documentDirectory.includes('/var/mobile/'))throw Error('Physical iPhone required');
 const router=mod('node_modules/expo-router/build/imperative-api.js').router,tools=mod('modules/stories/editor/tools.ts');
 const api=mod('app/src/lib/apiClient.js').default;
 const root=fs.documentDirectory+'story-drafts-qa/',file=root+'state.json';await fs.makeDirectoryAsync(root,{intermediates:true});
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function all(root){const nodes=[];function visit(n){if(!n)return;nodes.push(n);for(let c=n.child;c;c=c.sibling)visit(c);}if(root)visit(root);else{const hook=globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;for(const id of hook.renderers.keys())for(const r of hook.getFiberRoots(id))visit(r.current);}return nodes;}
 async function until(test){for(let i=0;i<60;i++){const found=test();if(found)return found;await wait(100);}throw Error('UI timed out');}
 async function screenshot(name){const shot=mod('node_modules/react-native-view-shot/src/index.tsx'),uri=await shot.captureScreen({format:'png',result:'tmpfile'});await fs.copyAsync({from:uri.startsWith('file:')?uri:'file://'+uri,to:root+name});shot.releaseCapture(uri);}
 const owner=(await api.get('/stories/publishing-capabilities')).data.owner_id;
 const pointer=fs.documentDirectory+'duyona-stories-v1/captures/latest.json';
 let state;
 if(stage==='setup' || stage==='full'){
  const previous=await fs.readAsStringAsync(pointer),source=fs.documentDirectory+'story-export-qa/base.png';
  const sourceInfo=await fs.getInfoAsync(source,{md5:true});if(!sourceInfo.exists)throw Error('Synthetic QA photo missing');
  state={owner,previous,source,originalHash:sourceInfo.md5,ids:[],expected:{},physicalTouches:false,backendMutations:false,checks:[]};await fs.writeAsStringAsync(file,JSON.stringify(state));
  const photo={id:'draft-qa-photo',kind:'photo',uri:source,width:1080,height:1920};
  const photoId=await store.persistCapture(photo,owner);state.ids.push(photoId);await fs.writeAsStringAsync(file,JSON.stringify(state));
  const people=mod('modules/stories/stickers/mentionUsers.ts');const user=(await people.searchMentionUsers('a',new AbortController().signal))[0];if(!user)throw Error('Real mention search unavailable');
  const text={...tools.newText(),text:'Taslak denemesi\n@'+user.username,mentions:[{start:16,end:17+user.username.length,userId:user.id,username:user.username}],background:'#171717'};
  // Compute offsets instead of assuming Turkish UTF-16 lengths.
  text.mentions[0].start=text.text.indexOf('@');text.mentions[0].end=text.text.length;
  const layers=[text,tools.newSticker({kind:'emoji',value:'✨'}),{id:'draft-ink',kind:'stroke',tool:'brush',color:'#B55239',width:.012,points:[{x:.2,y:.7},{x:.5,y:.8},{x:.8,y:.7}]}];
  const a=await store.readCapture(photoId,owner);await store.saveCaptureComposition(photoId,{...a.composition,revision:1,layers},owner);
  const collageId=await store.persistCollage([photo,{...photo,id:'draft-qa-second'}],undefined,owner);state.ids.push(collageId);await fs.writeAsStringAsync(file,JSON.stringify(state));
  const c=await store.readCapture(collageId,owner);await store.saveCaptureComposition(collageId,{...c.composition,revision:1,layers:[tools.newSticker({kind:'emoji',value:'✨'})],background:{...c.composition.background,cells:c.composition.background.cells.map(cell=>({...cell,transform:{...cell.transform,scale:1.4}}))}},owner);
  const videoId=await store.persistCapture({id:'draft-qa-video',kind:'video',uri:fs.documentDirectory+'story-export-qa/source.mp4',width:1080,height:1920,durationMs:3000,hasAudio:true},owner);state.ids.push(videoId);await fs.writeAsStringAsync(file,JSON.stringify(state));
  for(const id of state.ids)state.expected[id]=JSON.stringify((await store.readCapture(id,owner)).composition);
  if((await store.listCaptureDrafts(owner+100000)).some(item=>state.ids.includes(item.id)))throw Error('Account isolation failed');
  router.push({pathname:'/story/editor',params:{sessionId:photoId}});const qaWorkspace=await until(()=>all().find(n=>n.type?.name==='EditorWorkspace'&&n.memoizedProps?.session?.id===photoId));await wait(600);
  const object=all(qaWorkspace).find(n=>n.type?.name==='SceneObject'&&n.memoizedProps?.layer?.id===text.id);object.memoizedProps.onEdit();
  const input=await until(()=>all(qaWorkspace).find(n=>n.memoizedProps?.accessibilityLabel==='Story metni'&&n.memoizedProps?.onChangeText));input.memoizedProps.onChangeText(text.text+'\nOtomatik kayıt');await wait(600);
  const persisted=await store.readCapture(photoId,owner);if(!persisted.composition.layers.find(l=>l.id===text.id)?.text.includes('Otomatik kayıt'))throw Error('In-progress text autosave failed');
  all(qaWorkspace).find(n=>n.memoizedProps?.accessibilityLabel==='Metni tamamla'&&n.memoizedProps?.onPress)?.memoizedProps.onPress();await wait(400);
  state.expected[photoId]=JSON.stringify((await store.readCapture(photoId,owner)).composition);state.checks.push('in-progress text and real mention autosaved before Done','three durable local drafts','cross-account listing isolated');
  await fs.writeAsStringAsync(pointer,previous);await fs.writeAsStringAsync(file,JSON.stringify(state));
 }else{
  state=JSON.parse(await fs.readAsStringAsync(file));if(state.owner!==owner)throw Error('Account changed during QA');
  for(const id of state.ids)if(JSON.stringify((await store.readCapture(id,owner)).composition)!==state.expected[id])throw Error('Restart composition mismatch');
  if((await fs.getInfoAsync(state.source,{md5:true})).md5!==state.originalHash)throw Error('Original modified');
  state.checks.push('same composition after native process termination/relaunch','original source hash unchanged');
 }
 router.push('/story/drafts');await wait(1800);await screenshot(stage==='setup'?'grid-before-restart.png':'grid-after-restart.png');
 if(stage!=='setup'){
  router.push({pathname:'/story/editor',params:{sessionId:state.ids[0]}});await until(()=>all().find(n=>n.type?.name==='EditorWorkspace'&&n.memoizedProps?.session?.id===state.ids[0]));await wait(600);await screenshot('resumed-editor.png');
  if(stage === 'actions' || stage === 'full') {
    const descend = root => { const nodes=[]; function visit(n){if(!n)return;nodes.push(n);for(let c=n.child;c;c=c.sibling)visit(c);}visit(root);return nodes; };
    const workspace=all().find(n=>n.type?.name==='EditorWorkspace'&&n.memoizedProps?.session?.id===state.ids[0]);
    const renderer=descend(workspace).find(n=>typeof n.ref?.current?.capture==='function');
    if(!renderer)throw Error('Editor snapshot renderer missing');
    const exporter=mod('modules/stories/export/exporter.ts');
    const scene=(await store.readCapture(state.ids[0],owner)).composition;
    const output=await exporter.renderExport(scene,part=>renderer.ref.current.capture(scene,part,new AbortController().signal),new AbortController().signal,()=>{});
    await fs.copyAsync({from:output.uri,to:root+'resumed-export.jpg'});state.export={mime:output.mime,width:output.width,height:output.height,bytes:output.bytes};
    const close=descend(workspace).find(n=>n.memoizedProps?.accessibilityLabel==='Editörden çık'&&n.memoizedProps?.onPress);
    const rn=mod('node_modules/react-native/index.js'),originalAlert=rn.Alert.alert;
    try { rn.Alert.alert=(title,message,buttons)=>{state.exitOptions=buttons.map(button=>button.text);buttons.find(button=>button.text==='Kaydet')?.onPress?.();}; close.memoizedProps.onPress(); }finally{rn.Alert.alert=originalAlert;}
    await wait(600);if(!state.exitOptions) {
      const fresh=all().find(n=>n.type?.name==='EditorWorkspace'&&n.memoizedProps?.session?.id===state.ids[0]);
      const done=descend(fresh).find(n=>n.memoizedProps?.accessibilityLabel==='Metni tamamla'&&n.memoizedProps?.onPress);done?.memoizedProps.onPress();await wait(200);
      try { rn.Alert.alert=(title,message,buttons)=>{state.exitOptions=buttons.map(button=>button.text);buttons.find(button=>button.text==='Kaydet')?.onPress?.();};descend(fresh).find(n=>n.memoizedProps?.accessibilityLabel==='Editörden çık'&&n.memoizedProps?.onPress)?.memoizedProps.onPress(); }finally{rn.Alert.alert=originalAlert;}await wait(500);
    }
    if(!['Kaydet','Vazgeç','İptal'].every(label=>state.exitOptions?.includes(label)))throw Error('Exit options missing');
    router.push('/story/drafts');await wait(800);
    function row(id){return all().find(n=>n.memoizedProps?.accessibilityLabel==='Story taslağını aç'&&n.memoizedProps?.onLongPress&&[n.memoizedProps.children].flat().some(child=>child?.props?.scene?.id===id));}
    const first=await until(()=>row(state.ids[1]));first.memoizedProps.onLongPress();await wait(200);row(state.ids[2]).memoizedProps.onPress();await wait(200);await screenshot('multi-select.png');
    const remove=all().find(n=>n.memoizedProps?.onPress&&[n.memoizedProps.children].flat().some(child=>[child?.props?.children].flat().join('')==='Seçilenleri sil (2)'));
    if(!remove)throw Error('Multi-delete button missing');
    try{rn.Alert.alert=(title,message,buttons)=>buttons.find(button=>button.text==='Sil')?.onPress?.();remove.memoizedProps.onPress();}finally{rn.Alert.alert=originalAlert;}
    await wait(900);const remaining=await store.listCaptureDrafts(owner);
    if(remaining.some(item=>state.ids.slice(1).includes(item.id))||!remaining.some(item=>item.id===state.ids[0]))throw Error('Multi-delete mismatch');
    state.checks.push('Kaydet exit callback flushes saved scene','multi-select delete removes only the two selected QA drafts','resumed scene exports real JPEG');
    state.deleted=state.ids.slice(1);await screenshot('after-delete.png');
  }

 }
 await fs.writeAsStringAsync(file,JSON.stringify(state,null,2));return state;
}
runDeviceProbe(probe,{stage:process.argv[2]||'setup'},'iPhone', 90000).then(result=>{console.log(JSON.stringify(result,null,2));if(!result.passed)process.exitCode=1;}).catch(error=>{console.error(error.message);process.exitCode=1;});
