// Exercises actual rendered UI callbacks; does NOT simulate physical finger input.
// Opens options/confirmation and cancels. No DELETE, report, like, DM or publish.
const {runDeviceProbe}=require('./stories-inspector-client.cjs');
async function probe(mod){
 const fs=mod('node_modules/expo-file-system/src/legacy/index.ts'),rn=mod('node_modules/react-native/index.js'),shot=mod('node_modules/react-native-view-shot/src/index.tsx'),hook=globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;
 if(!fs.documentDirectory.includes('/var/mobile/'))throw Error('Physical iPhone required');
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const walk=n=>{const list=[];function visit(f){if(!f)return;list.push(f);for(let c=f.child;c;c=c.sibling)visit(c);}visit(n);return list;};
 const all=()=>{const list=[];for(const id of hook.renderers.keys())for(const r of hook.getFiberRoots(id))list.push(...walk(r.current));return list;};
 const focused=n=>{for(let f=n.return;f;f=f.return){const nav=f.memoizedProps?.navigation||f.memoizedProps?.value?.navigation;if(nav?.isFocused)return nav.isFocused();}return false;};
 const current=()=>all().find(n=>n.memoizedProps?.item?.id&&typeof n.memoizedProps?.onMove==='function'&&focused(n));
 const nodes=()=>walk(current());
 let slide=current();
 if(!slide||slide.memoizedProps.ownerId!==slide.memoizedProps.group.user.id){
  const api=mod('app/src/lib/apiClient.js').default,owner=(await api.get('/profile')).data,feed=(await api.get('/stories')).data,own=feed.find(g=>g.user.id===owner.id),item=own?.items.find(i=>i.media_type==='video')||own?.items[0];
  if(!item)throw Error('An existing own Story is required');
  mod('node_modules/expo-router/build/imperative-api.js').router.push({pathname:'/story/viewer',params:{userId:String(owner.id),storyId:String(item.id),scope:'profile'}});await wait(2500);slide=current();
 }
 if(!slide)throw Error('Current Viewer not ready');
 const root=fs.documentDirectory+'story-viewer-082-qa/';await fs.makeDirectoryAsync(root,{intermediates:true});
 const press=(key,value)=>{const n=nodes().find(f=>f.memoizedProps?.[key]===value&&typeof f.memoizedProps.onPress==='function');if(!n)throw Error('Missing control: '+value);n.memoizedProps.onPress();};
 const capture=async name=>{
  const node=nodes().find(n=>n.stateNode&&rn.StyleSheet.flatten(n.memoizedProps?.style)?.backgroundColor==='#202020');if(!node)throw Error('Native sheet surface not found');
  const handle=node.stateNode.canonical?.nativeTag||node.stateNode._nativeTag||rn.findNodeHandle(node.stateNode);if(!handle)throw Error('Native sheet handle absent');
  const uri=await shot.captureRef(handle,{format:'png',result:'tmpfile',useRenderInContext:true});await fs.copyAsync({from:uri.startsWith('file:')?uri:'file://'+uri,to:root+name});shot.releaseCapture(uri);
 };
 press('accessibilityLabel','Hikâye seçenekleri');await wait(650);await capture('sheet-options.png');
 press('label','Sil');await wait(450);await capture('sheet-confirm.png');press('label','Vazgeç');await wait(250);press('accessibilityLabel','Menüyü kapat');await wait(300);
 const report={physical:true,storyId:slide.memoizedProps.item.id,programmaticComponentCallbacks:true,physicalFingerGestures:false,deleteConfirmed:false,captureMethod:'captureRef of opaque native sheet with useRenderInContext',checks:['actual own options sheet renders','delete opens confirmation','cancel/close returns without DELETE']};
 await fs.writeAsStringAsync(root+'sheet-report.json',JSON.stringify(report,null,2));return report;
}
runDeviceProbe(probe,{},'iPhone').then(r=>{console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
