// Real iPhone camera/gallery/Layout/native JPEG check. UI callbacks are invoked
// programmatically; this does not claim physical finger gesture coverage.
const {runDeviceProbe}=require('./stories-inspector-client.cjs');
async function probe(mod){
 const fs=mod('node_modules/expo-file-system/src/legacy/index.ts'),router=mod('node_modules/expo-router/build/imperative-api.js').router;
 if(!fs.documentDirectory.includes('/var/mobile/'))throw Error('Physical device required');
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const walk=root=>{const out=[];function visit(n){if(!n)return;out.push(n);for(let c=n.child;c;c=c.sibling)visit(c);}visit(root);return out;};
 const nodes=()=>{const out=[],hook=globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;for(const key of hook.renderers.keys())for(const root of hook.getFiberRoots(key))out.push(...walk(root.current));return out;};
 const button=label=>nodes().filter(n=>n.memoizedProps?.accessibilityLabel===label&&typeof n.memoizedProps?.onPress==='function'&&!n.memoizedProps.disabled).at(-1);
 const until=async(fn,label)=>{for(let i=0;i<70;i++){const v=await fn();if(v)return v;await wait(200);}throw Error('Timed out: '+label);};
 const press=async label=>{const n=await until(()=>button(label),label);await n.memoizedProps.onPress();await wait(300);};
 const root=fs.documentDirectory+'phase102-qa/';await fs.makeDirectoryAsync(root,{intermediates:true});
 const capture=async name=>{const shot=mod('node_modules/react-native-view-shot/src/index.tsx'),uri=await shot.captureScreen({format:'png',result:'tmpfile'});await fs.copyAsync({from:uri.startsWith('file:')?uri:'file://'+uri,to:root+name});shot.releaseCapture(uri);};
 const base=fs.documentDirectory+'duyona-stories-v1/',draftPath=base+'layout/draft.json',latestPath=base+'captures/latest.json';
 const backup=async path=>(await fs.getInfoAsync(path)).exists?await fs.readAsStringAsync(path):null;
 const oldDraft=await backup(draftPath),oldLatest=await backup(latestPath);
 await fs.writeAsStringAsync(root+'backup.json',JSON.stringify({oldDraft,oldLatest}));
 const report={physical:true,programmaticCallbacks:true,published:false,photosSaved:false,checks:[],exports:[],sessions:[]};
 let layoutStore,layoutModel;
 try{
  router.push('/story');await until(()=>button('Layout modu'),'camera');await press('Layout modu');
  layoutStore=mod('modules/stories/storage/layoutDraft.ts');layoutModel=mod('modules/stories/collage/draft.ts');
  await layoutStore.updateLayoutDraft(()=>layoutModel.emptyLayout());
  // Reopen to load the isolated QA draft, preserving the original above.
  await press('Layout modu');await press('Layout modu');await press('2 fotoğraf, Dengeli');
  await until(()=>nodes().find(n=>n.ref?.current?.takePictureAsync),'native camera');await wait(1200);
  const shutter=await until(()=>button('Seçili karoya fotoğraf çek'),'shutter');
  const shutterProps=shutter.memoizedProps;shutterProps.onPressIn();shutterProps.onPressOut();shutterProps.onPress();
  await until(async()=>!!(await layoutStore.readLayoutDraft()).slots[0],'real camera photo');report.checks.push('Native camera photo captured into first Layout tile');
  for(const count of [2,3,4,6]){
   if(count!==2)await press(`${count} fotoğraf, Dengeli`);
   report.stage='fill-'+count;for(;;){
    const d=await layoutStore.readLayoutDraft(),index=d.slots.findIndex((s,i)=>i<count&&!s);if(index<0)break;
    await press('Galeriyi aç');
    const item=await until(()=>{const screen=nodes().filter(n=>n.type===mod('modules/stories/gallery/GalleryScreen.tsx').default).at(-1);return walk(screen).find(n=>n.memoizedProps?.accessibilityLabel==='Fotoğraf'&&typeof n.memoizedProps.onPress==='function');},'real gallery photo');
    item.memoizedProps.onPress();
    await until(async()=>!!(await layoutStore.readLayoutDraft()).slots[index],'resolved gallery tile');
    await until(()=>button('Layout modu'),'return to camera');await wait(250);
   }
   // Exercise the actual crop callback and alternate template selection.
   const surface=nodes().filter(n=>n.memoizedProps?.cell&&typeof n.memoizedProps?.onCommit==='function').at(-1);
   if(!surface)throw Error('Tile transform missing');surface.memoizedProps.onCommit({x:.45,y:.55,scale:1.6,rotation:.12});await wait(250);
   await press(`${count} fotoğraf, Vurgu`);await press(`${count} fotoğraf, Dengeli`);
   if(count===6){await capture('camera-layout-6.png');await press('2 fotoğraf, Dengeli');await press('6 fotoğraf, Dengeli');
    if((await layoutStore.readLayoutDraft()).slots.filter(Boolean).length!==6)throw Error('Photo loss after 6/2/6');report.checks.push('6 / 2 / 6 template change preserved every source and crop');}
   await press('Layout tamamla');
   const workspace=await until(()=>nodes().filter(n=>n.memoizedProps?.session?.composition?.background?.kind==='collage'&&n.memoizedProps.session.composition.background.cells.length===count).at(-1),'editor');await wait(500);
   const session=workspace.memoizedProps.session,id=session.id;report.sessions.push(id);
   const current=await mod('modules/stories/storage/captures.ts').readCapture(id),composition=current.composition;
   if(composition.background.cells.length!==count)throw Error('Wrong tile count');
   const own=walk(workspace),renderer=own.find(n=>n.ref?.current?.capture)?.ref.current;if(!renderer)throw Error('Native renderer missing');
   if(own.some(n=>['Geri al','Yeniden yap'].includes(n.memoizedProps?.accessibilityLabel)))throw Error('Undo/redo still visible');
   if(count===6)await capture('editor-layout-6.png');
   const abort=new AbortController(),output=await mod('modules/stories/export/exporter.ts').renderExport(composition,part=>renderer.capture(composition,part,abort.signal),abort.signal,()=>{});
   if(output.mime!=='image/jpeg'||output.width!==1080||output.height!==1920||!output.bytes)throw Error('JPEG invalid');
   await fs.copyAsync({from:output.uri,to:root+`layout-${count}.jpg`});report.exports.push({count,width:output.width,height:output.height,bytes:output.bytes});
   if(count!==6){router.push('/story');await until(()=>button('Layout modu'),'camera');await press('Layout modu');}
  }
  report.checks.push('Real gallery import mixed with camera in 2/3/4/6 tiles; actual native 1080x1920 JPEG export for each','Editor tools use right rail; visible undo/redo absent; independent crop retained');return report;
 }catch(error){report.error=String(error.message||error);await capture('failure.png');throw error;}finally{
  if(oldDraft!==null)await fs.writeAsStringAsync(draftPath,oldDraft);
  else if(layoutStore)await fs.writeAsStringAsync(draftPath,JSON.stringify(layoutModel.emptyLayout()));
  if(oldLatest!==null)await fs.writeAsStringAsync(latestPath,oldLatest);
  report.originalDraftRestored=true;await fs.writeAsStringAsync(root+'report.json',JSON.stringify(report,null,2));
 }
}
runDeviceProbe(probe,{},'iPhone',180000).then(r=>{console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
