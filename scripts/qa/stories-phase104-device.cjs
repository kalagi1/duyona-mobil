// Real iPhone files and native renders. No physical touch or backend writes claimed.
const {runDeviceProbe}=require('./stories-inspector-client.cjs');
async function probe(mod){
 const fs=mod('node_modules/expo-file-system/src/legacy/index.ts'),router=mod('node_modules/expo-router/build/imperative-api.js').router;
 const store=mod('modules/stories/storage/captures.ts'),native=mod('modules/stories/export/native.ts').exportNative(),filters=mod('modules/stories/filters/model.ts'),tools=mod('modules/stories/editor/tools.ts');
 if(native.filtersVersion!==1)throw Error('Filter native build missing');
 const api=mod('app/src/lib/apiClient.js').default,owner=(await api.get('/stories/publishing-capabilities')).data.owner_id;
 const root=fs.documentDirectory+'phase104-qa/';await fs.makeDirectoryAsync(root,{intermediates:true});
 const pointer=fs.documentDirectory+'duyona-stories-v1/captures/latest.json',previous=await fs.readAsStringAsync(pointer),owned=[];
 const report={nativeDevice:true,physicalGestures:false,backendMutations:false,filterTimes:{},exports:{},checks:[]};
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));let session;
 function all(root){const out=[];function walk(n){if(!n)return;out.push(n);for(let c=n.child;c;c=c.sibling)walk(c);}if(root)walk(root);else{const h=globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;for(const id of h.renderers.keys())for(const r of h.getFiberRoots(id))walk(r.current);}return out;}
 const workspace=()=>all().find(n=>n.type?.name==='EditorWorkspace'&&n.memoizedProps?.session?.id===session);
 async function until(test){for(let i=0;i<70;i++){const v=test();if(v)return v;await sleep(100);}throw Error('Editor readiness timed out');}
 async function screen(name){const shot=mod('node_modules/react-native-view-shot/src/index.tsx'),uri=await shot.captureScreen({format:'png',result:'tmpfile'});await fs.copyAsync({from:uri.startsWith('file:')?uri:'file://'+uri,to:root+name+'.png'});shot.releaseCapture(uri);}
 try{
 const photo=fs.documentDirectory+'story-export-qa/base.png',before=await fs.getInfoAsync(photo,{md5:true});if(!before.exists)throw Error('Synthetic fixture missing');
 for(const preset of filters.FILTERS){const start=Date.now(),uri=await native.filterPhotoAsync(photo,JSON.stringify(filters.filterParameters({...filters.ORIGINAL,preset})));report.filterTimes[preset]=Date.now()-start;await fs.copyAsync({from:uri,to:root+preset.replace('&','and')+'.png'});}
 const layers=[{...tools.newText(),text:'Duyona filtre testi',color:'#FFFFFF'},{...tools.newSticker({kind:'emoji',value:'✨'}),transform:{x:.5,y:.7,scale:1,rotation:0}}];
 async function open(id){session=id;owned.push(id);const stored=await store.readCapture(id,owner);await store.saveCaptureComposition(id,{...stored.composition,revision:1,layers},owner);router.push({pathname:'/story/editor',params:{sessionId:id}});await until(workspace);await sleep(1500);}
 async function render(name){const scene=(await store.readCapture(session,owner)).composition,renderer=all(workspace()).find(n=>n.ref?.current?.capture)?.ref.current;if(!renderer)throw Error('Snapshot unavailable');const start=Date.now(),signal=new AbortController().signal;const out=await mod('modules/stories/export/exporter.ts').renderExport(scene,part=>renderer.capture(scene,part,signal),signal,()=>{});report.exports[name]={elapsedMs:Date.now()-start,...await native.inspectAsync(out.uri)};await fs.copyAsync({from:out.uri,to:root+name+(out.mime==='video/mp4'?'.mp4':'.jpg')});await screen(name+'-preview');}
 await open(await store.persistCapture({id:'base',uri:photo,kind:'photo',width:1080,height:1920},owner));await render('original');router.back();await sleep(200);
 await open(await store.persistCapture({id:'warm',uri:photo,kind:'photo',width:1080,height:1920,filter:{...filters.ORIGINAL,preset:'Warm',sharpness:.25}},owner));await render('warm');
 const filterButton=all(workspace()).find(n=>n.memoizedProps?.accessibilityLabel==='Filtreler'&&typeof n.memoizedProps?.onPress==='function');filterButton.memoizedProps.onPress();await sleep(600);await screen('filter-controls');
 router.back();await sleep(200);
 const video=fs.documentDirectory+'story-export-qa/source.mp4',info=await native.inspectAsync(video);
 await open(await store.persistCapture({id:'bw-video',uri:video,kind:'video',width:info.width,height:info.height,durationMs:info.durationMs,hasAudio:info.hasAudio,filter:{...filters.ORIGINAL,preset:'B&W'}},owner));await render('bw-video');router.back();await sleep(200);
 await open(await store.persistCollage(['Warm','Cool','Vintage','B&W'].map((preset,i)=>({id:'collage-'+i,uri:photo,kind:'photo',width:1080,height:1920,filter:{...filters.ORIGINAL,preset}})),undefined,owner));await render('collage');
 report.originalUnchanged=(await fs.getInfoAsync(photo,{md5:true})).md5===before.md5;report.checks.push('Six native photo filters','JPEG and MP4 through shared export engine','Four independently filtered collage cells','Original media hash preserved');
 await fs.writeAsStringAsync(root+'report.json',JSON.stringify(report,null,2));return report;
 }catch(e){report.error=String(e.message||e);await fs.writeAsStringAsync(root+'report.json',JSON.stringify(report,null,2));throw e;}
 finally{if(owned.includes(JSON.parse(await fs.readAsStringAsync(pointer)).id))await fs.writeAsStringAsync(pointer,previous);}
}
runDeviceProbe(probe,{},'iPhone',120000).then(r=>{console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
