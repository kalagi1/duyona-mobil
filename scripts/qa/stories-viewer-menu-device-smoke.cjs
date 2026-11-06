// Actual rendered callbacks on a physical development client, NOT finger gestures.
// Does not confirm delete, send reports/DMs/likes, publish, or substitute feed data.
const {runDeviceProbe}=require('./stories-inspector-client.cjs');
async function probe(mod){
 const fs=mod('node_modules/expo-file-system/src/legacy/index.ts');if(!fs.documentDirectory.includes('/var/mobile/'))throw Error('Physical iPhone required');
 const api=mod('app/src/lib/apiClient.js').default,router=mod('node_modules/expo-router/build/imperative-api.js').router;
 const owner=(await api.get('/profile')).data,feed=(await api.get('/stories')).data,item=feed.find(g=>g.user.id===owner.id)?.items.find(i=>i.media_type==='image');if(!item)throw Error('Existing owner photo Story required');
 const caps=(await api.get('/stories/publishing-capabilities')).data,hook=globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;
 const walk=f=>{const list=[];function visit(n){if(!n)return;list.push(n);for(let c=n.child;c;c=c.sibling)visit(c);}visit(f);return list;};
 const all=()=>{const list=[];for(const id of hook.renderers.keys())for(const r of hook.getFiberRoots(id))list.push(...walk(r.current));return list;};
 const nodes=()=>walk(all().find(n=>n.memoizedProps?.item?.id===item.id&&typeof n.memoizedProps?.onMove==='function'));
 const label=x=>{const n=nodes().find(n=>n.memoizedProps?.accessibilityLabel===x&&typeof n.memoizedProps.onPress==='function');if(!n)throw Error('Missing UI control: '+x);n.memoizedProps.onPress();};
 const row=x=>{const n=nodes().find(n=>n.memoizedProps?.label===x&&typeof n.memoizedProps?.onPress==='function');if(!n)throw Error('Missing menu row: '+x);n.memoizedProps.onPress();};
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),root=fs.documentDirectory+'story-viewer-082-qa/';await fs.makeDirectoryAsync(root,{intermediates:true});
 const capture=async name=>{const shot=mod('node_modules/react-native-view-shot/src/index.tsx'),uri=await shot.captureScreen({format:'png',result:'tmpfile'});await fs.copyAsync({from:uri.startsWith('file:')?uri:'file://'+uri,to:root+name});shot.releaseCapture(uri);};
 router.push({pathname:'/story/viewer',params:{userId:String(owner.id),storyId:String(item.id),scope:'profile'}});await wait(2800);
 const report={physical:true,usesLiveStory:true,storyId:item.id,ownerId:owner.id,programmaticComponentCallbacks:true,physicalFingerGestures:false,destructiveActions:false,interactionsSupported:caps.interactions_version===1,audienceUpdateSupported:caps.audience_update===true,checks:[]};
 await capture('video-viewer.png');label('Hikâye seçenekleri');await wait(450);const progress=()=>nodes().flatMap(n=>{const styles=[n.memoizedProps?.style].flat(3).filter(Boolean);const style=Object.assign({},...styles.filter(v=>typeof v==='object'));return style.backgroundColor==='#fff'&&style.height==='100%'?[style.width]:[];});const a=JSON.stringify(progress());await wait(700);const b=JSON.stringify(progress());if(a!==b)throw Error('Options sheet did not pause photo clock');
 report.photoProgress={pauseStart:a,pauseEnd:b};report.checks.push('real photo Viewer; options sheet freezes progress');
 await capture('own-menu.png');row('Sil');await wait(300);if(!nodes().some(n=>n.memoizedProps?.label==='Vazgeç'))throw Error('Delete confirmation absent');
 await capture('delete-confirmation.png');row('Vazgeç');await wait(200);label('Menüyü kapat');await wait(650);report.checks.push('delete confirmation and cancellation; no DELETE sent; menu close returns to Viewer');
 const after=(await api.get('/stories')).data.find(g=>g.user.id===owner.id)?.items;if(!after?.some(i=>i.id===item.id))throw Error('Source Story disappeared');report.lifetimes=after.map(i=>({id:i.id,hours:(Date.parse(i.expires_at)-Date.parse(i.created_at))/3600000}));
 await fs.writeAsStringAsync(root+'report.json',JSON.stringify(report,null,2));return report;
}
runDeviceProbe(probe,{},'iPhone').then(r=>{console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
