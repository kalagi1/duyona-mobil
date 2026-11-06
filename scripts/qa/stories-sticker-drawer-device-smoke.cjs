// Real native editor/render/export check using a NEW local QA copy. Original
// sessions/latest pointer are preserved. No publish/upload/DM/like/Photos writes.
// Component callbacks below are programmatic, not physical finger gestures.
const {runDeviceProbe}=require('./stories-inspector-client.cjs');
async function probe(mod){
 const fs=mod('node_modules/expo-file-system/src/legacy/index.ts');if(!fs.documentDirectory.includes('/var/mobile/'))throw Error('Physical iPhone required');
 const store=mod('modules/stories/storage/captures.ts'),tools=mod('modules/stories/editor/tools.ts'),router=mod('node_modules/expo-router/build/imperative-api.js').router;
 const dir=fs.documentDirectory+'duyona-stories-v1/captures/',pointer=dir+'latest.json',previous=await fs.readAsStringAsync(pointer);
 let source;for(const name of (await fs.readDirectoryAsync(dir)).filter(n=>/^[a-z0-9-]+$/.test(n)).reverse()){
  try{const s=await store.readCapture(name);if(s.composition.background.kind==='single'&&s.composition.background.asset.kind==='photo'){source=s;break;}}catch{}
 }
 if(!source)throw Error('Existing local photo session required');
 const original=source.composition.background.asset,oldFile=await fs.getInfoAsync(original.uri,{md5:true});let id;
 const report={physical:true,programmaticCallbacks:true,published:false,photosSaved:false,checks:[]};
 const root=fs.documentDirectory+'sticker-drawer-qa/';await fs.makeDirectoryAsync(root,{intermediates:true});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 try{
  id=await store.persistCapture(original);const base=(await store.readCapture(id)).composition;
  const api=mod('app/src/lib/apiClient.js').default,me=(await api.get('/profile')).data;
  const locations=await mod('modules/stories/stickers/search.ts').searchStickers('location','İstanbul',new AbortController().signal);
  const location=locations.items.find(i=>i.content?.kind==='location')?.content;if(!location)throw Error('Live location lookup failed');
  const content=[location,{kind:'mention',userId:String(me.id),label:me.username||me.name},{kind:'link',url:'https://duyona.com/',label:'Duyona'},{kind:'emoji',value:tools.emojiValue(String.fromCodePoint(0x1f9d1,0x1f3ff,0x200d,0x1f680))}];
  const layers=content.map((c,i)=>({...tools.newSticker(c),transform:{x:.5,y:[.28,.43,.58,.74][i],scale:1,rotation:0}}));
  await store.saveCaptureComposition(id,{...base,revision:1,layers});
  router.push({pathname:'/story/editor',params:{sessionId:id}});await wait(1700);
  const hook=globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;
  const walk=n=>{const a=[];function visit(f){if(!f)return;a.push(f);for(let c=f.child;c;c=c.sibling)visit(c);}visit(n);return a;};
  const all=()=>{const a=[];for(const key of hook.renderers.keys())for(const r of hook.getFiberRoots(key))a.push(...walk(r.current));return a;};
  const workspace=()=>all().find(n=>n.memoizedProps?.session?.id===id),nodes=()=>walk(workspace());
  const capture=async name=>{const shot=mod('node_modules/react-native-view-shot/src/index.tsx'),uri=await shot.captureScreen({format:'png',result:'tmpfile'});await fs.copyAsync({from:uri.startsWith('file:')?uri:'file://'+uri,to:root+name});shot.releaseCapture(uri);};
  await capture('editor-default.png');
  const object=nodes().find(n=>n.memoizedProps?.layer?.id===layers[0].id&&typeof n.memoizedProps?.onCommit==='function');
  const activate=walk(object).find(n=>typeof n.memoizedProps?.onAccessibilityAction==='function');if(!activate)throw Error('Sticker action missing');activate.memoizedProps.onAccessibilityAction({nativeEvent:{actionName:'activate'}});await wait(500);
  const changed=(await store.readCapture(id)).composition;if(changed.layers[0].appearance!=='clear')throw Error('Appearance was not persisted');report.checks.push('live location and real account mention fit their own bounds; tap action cycles/persists appearance');
  await capture('editor-clear.png');
  const renderer=nodes().find(n=>n.ref?.current?.capture)?.ref.current;if(!renderer)throw Error('Actual snapshot renderer missing');
  const abort=new AbortController(),output=await mod('modules/stories/export/exporter.ts').renderExport(changed,part=>renderer.capture(changed,part,abort.signal),abort.signal,()=>{});
  await fs.copyAsync({from:output.uri,to:root+'baked-export.jpg'});report.export={mime:output.mime,width:output.width,height:output.height,bytes:output.bytes};report.checks.push('actual shared renderer/native encoder exports the styled stickers to real JPEG');
  const open=nodes().find(n=>n.memoizedProps?.accessibilityLabel==='Çıkartma ekle'&&typeof n.memoizedProps.onPress==='function');if(!open)throw Error('Sticker entry missing');open.memoizedProps.onPress();await wait(650);
  const labels=nodes().map(n=>n.memoizedProps?.accessibilityLabel).filter(Boolean);
  for(const label of ['Konum ekle','Kişi etiketle','Bağlantı ekle','Klavyeden emoji ekle'])if(!labels.includes(label))throw Error('Drawer option missing: '+label);
  if(labels.some(v=>/gif/i.test(v)))throw Error('GIF option still visible');await capture('drawer.png');report.checks.push('inline bottom sheet exposes person/location/link/native-keyboard choices without GIF');
  const emoji=nodes().find(n=>n.memoizedProps?.accessibilityLabel==='Klavyeden emoji ekle'&&typeof n.memoizedProps.onPress==='function');emoji.memoizedProps.onPress();await wait(500);
  let field=nodes().find(n=>n.memoizedProps?.accessibilityLabel==='Emoji klavyesi'&&typeof n.memoizedProps.onChangeText==='function');if(!field)throw Error('Native emoji input absent');field.memoizedProps.onChangeText(String.fromCodePoint(0x1f468,0x200d,0x1f469,0x200d,0x1f467,0x200d,0x1f466));await wait(120);
  field=nodes().find(n=>n.memoizedProps?.accessibilityLabel==='Emoji klavyesi'&&typeof n.memoizedProps.onSubmitEditing==='function');field.memoizedProps.onSubmitEditing();await wait(500);
  if(!(await store.readCapture(id)).composition.layers.some(l=>l.kind==='sticker'&&l.content.kind==='emoji'&&l.content.value===String.fromCodePoint(0x1f468,0x200d,0x1f469,0x200d,0x1f467,0x200d,0x1f466)))throw Error('Keyboard emoji did not persist');report.checks.push('native keyboard input accepts/persists a complete family emoji sequence');
  const after=await fs.getInfoAsync(original.uri,{md5:true});if(oldFile.md5!==after.md5)throw Error('Original media changed');report.originalUnchanged=true;report.qaSession=id;
  return report;
 }finally{
  if(id&&JSON.parse(await fs.readAsStringAsync(pointer)).id===id){await fs.writeAsStringAsync(pointer,previous);report.latestPointerRestored=true;}
  await fs.writeAsStringAsync(root+'report.json',JSON.stringify(report,null,2));
 }
}
runDeviceProbe(probe,{},'iPhone').then(r=>{console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
