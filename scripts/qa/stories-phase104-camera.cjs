const {runDeviceProbe}=require('./stories-inspector-client.cjs');
async function probe(mod){
 const fs=mod('node_modules/expo-file-system/src/legacy/index.ts'),router=mod('node_modules/expo-router/build/imperative-api.js').router,store=mod('modules/stories/storage/captures.ts');
 const root=fs.documentDirectory+'phase104-qa/';await fs.makeDirectoryAsync(root,{intermediates:true});
 const pointer=fs.documentDirectory+'duyona-stories-v1/captures/latest.json',previous=await fs.readAsStringAsync(pointer),owned=[];
 const report={nativeCamera:true,physicalGestures:false,backendMutations:false,photosLibraryWrites:false};
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 function all(){const out=[];function walk(n){if(!n)return;out.push(n);for(let c=n.child;c;c=c.sibling)walk(c);}const h=globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;for(const id of h.renderers.keys())for(const r of h.getFiberRoots(id))walk(r.current);return out.reverse();}
 const button=label=>all().find(n=>n.memoizedProps?.accessibilityLabel===label&&typeof n.memoizedProps.onPress==='function'&&!n.memoizedProps.disabled)?.memoizedProps;
 async function until(test){for(let i=0;i<90;i++){const v=await test();if(v)return v;await sleep(100);}throw Error('Camera UI timed out');}
 async function screen(name){const shot=mod('node_modules/react-native-view-shot/src/index.tsx'),uri=await shot.captureScreen({format:'png',result:'tmpfile'});await fs.copyAsync({from:uri.startsWith('file:')?uri:'file://'+uri,to:root+name+'.png'});shot.releaseCapture(uri);}
 try{
 router.dismissAll();await sleep(300);router.push('/story');await until(()=>button('Kamera filtreleri'));await sleep(1500);button('Kamera filtreleri').onPress();await until(()=>button('B&W filtresi'));button('B&W filtresi').onPress();await sleep(2000);
 const preview=all().find(n=>n.memoizedProps?.camera===true&&n.memoizedProps?.filterJSON);if(!preview)throw Error('Native camera filter not mounted');
 const drawer=await until(()=>all().find(n=>n.type?.name==='FilterControls'&&n.memoizedProps.uri));
 report.thumbnail=drawer.memoizedProps.uri;await screen('live-camera-bw');drawer.memoizedProps.onClose();await sleep(250);
 const key='Fotoğraf çek; video için basılı tut';button(key).onPress();
 const photoId=await until(async()=>{const id=JSON.parse(await fs.readAsStringAsync(pointer)).id;return JSON.stringify({id})!==previous?id:null;});owned.push(photoId);report.photo=await store.readCapture(photoId);if(report.photo.composition.background.asset.filter?.preset!=='B&W')throw Error('Captured photo lost filter');
 await sleep(800);await screen('captured-photo-bw');router.push('/story');await until(()=>button('Kamera filtreleri'));await sleep(1000);button('Kamera filtreleri').onPress();await until(()=>button('B&W filtresi'));button('B&W filtresi').onPress();await sleep(500);all().find(n=>n.type?.name==='FilterControls').memoizedProps.onClose();await until(()=>button(key));await sleep(200);
 const before=JSON.parse(await fs.readAsStringAsync(pointer)).id;
 const shutter=await until(()=>button(key));shutter.onPressIn();void shutter.onLongPress();await sleep(2200);shutter.onPressOut();
 const videoId=await until(async()=>{const id=JSON.parse(await fs.readAsStringAsync(pointer)).id;return id!==before?id:null;});owned.push(videoId);report.video=await store.readCapture(videoId);if(report.video.composition.background.asset.filter?.preset!=='B&W')throw Error('Captured video lost filter');await sleep(1000);await screen('captured-video-bw');
 report.passed=true;await fs.writeAsStringAsync(root+'camera-report.json',JSON.stringify(report,null,2));return {passed:true,photoId,videoId,thumbnail:report.thumbnail};
 }catch(e){report.error=String(e.message||e);await screen('camera-error');await fs.writeAsStringAsync(root+'camera-report.json',JSON.stringify(report,null,2));throw e;}finally{if(owned.includes(JSON.parse(await fs.readAsStringAsync(pointer)).id))await fs.writeAsStringAsync(pointer,previous);}
}
runDeviceProbe(probe,{},'iPhone',120000).then(r=>{console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
