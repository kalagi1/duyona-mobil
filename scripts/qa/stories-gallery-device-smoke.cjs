// Explicit local-media QA. Reads the authorized library; --prepare-collage copies
// up to six photos into one new app-owned session. Never uploads, deletes, or
// changes camera-roll assets. Restores the previous latest-session pointer when
// no concurrent user capture has replaced it. Does not simulate UI gestures.
const http = require('node:http');
const WebSocket = require('ws');
const prepare = process.argv.includes('--prepare-collage');
const prepareVideo = process.argv.includes('--prepare-video');
function targets() {
  return new Promise((resolve, reject) => {
    const req = http.get('http://127.0.0.1:8081/json/list', res => {
      let data = ''; res.on('data', value => { data += value; });
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch (error) { reject(error); } });
    });
    req.setTimeout(10000, () => req.destroy(new Error('Metro timed out.'))); req.on('error', reject);
  });
}
async function main() {
  const matches = (await targets()).filter(value => value.appId === 'com.duyonaPsyApp');
  if (matches.length !== 1) throw new Error('Exactly one connected Duyona development runtime is required.');
  const url = new URL(matches[0].webSocketDebuggerUrl);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Inspector must be local.');
  const ws = new WebSocket(url, { origin: 'http://127.0.0.1:8081' });
  const pending = new Map(); let seq = 0;
  ws.on('message', bytes => { const message = JSON.parse(String(bytes)); const call = pending.get(message.id); if (!call) return; pending.delete(message.id); if (message.error || message.result?.exceptionDetails) call.reject(new Error(JSON.stringify(message.error || message.result.exceptionDetails))); else call.resolve(message.result.result.value); });
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const evaluate = expression => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } })); });
  const key = '__duyonaGalleryQA' + Date.now();
  const deadline = setTimeout(() => { ws.terminate(); process.exitCode = 1; console.error('Native QA timed out; native download may still be running.'); }, 60000);
  try {
    const expression = `globalThis[${JSON.stringify(key)}]={running:true};
      (async()=>{
        const report={hermes:typeof HermesInternal!=='undefined',checks:[]};
        function mod(suffix){for(const [id,m] of __r.getModules())if((m.verboseName||'').endsWith(suffix))return __r(id);throw new Error('Module not loaded: '+suffix);}
        try{
          const library=mod('modules/stories/gallery/library.ts');
          const store=mod('modules/stories/storage/captures.ts');
          const ml=mod('node_modules/expo-media-library/src/index.ts');
          const fs=mod('node_modules/expo-file-system/src/legacy/index.ts');
          const permission=await ml.getPermissionsAsync(false,['photo','video']);
          if(!permission.granted&&permission.accessPrivileges!=='limited')throw new Error('Gallery permission is not granted; no prompt was requested by this probe.');
          report.access=permission.accessPrivileges;
          const first=await library.loadLibraryPage(null,0);
          if(first.items.some(item=>item.thumbnailUri.startsWith('ph://ph://')))throw new Error('Invalid thumbnail URI');
          report.firstPageCount=first.items.length; report.checks.push('native metadata and thumbnail URIs');
          if(first.nextOffset!==null){const second=await library.loadLibraryPage(null,first.nextOffset);if(second.items.some(x=>first.items.some(y=>x.id===y.id)))throw new Error('Repeated second page');report.secondPageCount=second.items.length;report.checks.push('native second page');}
          const albums=await library.loadLibraryAlbums();report.albumCount=albums.length;
          if(albums.length){await library.loadLibraryPage(albums[0].id,0);report.checks.push('native album query');}
          if(${JSON.stringify(prepareVideo)}){
            const videos=await new ml.Query().eq(ml.AssetField.MEDIA_TYPE,ml.MediaType.VIDEO).lte(ml.AssetField.DURATION,30000).orderBy({key:ml.AssetField.CREATION_TIME,ascending:false}).limit(1).exeForMetadata();
            if(videos.length){
              const clip=await library.resolveLibraryItem({id:videos[0].id,kind:'video',thumbnailUri:videos[0].id,durationMs:videos[0].duration||0},new AbortController().signal);
              if(clip.kind!=='video'||clip.durationMs<=0||clip.width<=0||clip.height<=0)throw new Error('Video decode failed');
              report.video={width:clip.width,height:clip.height,durationMs:clip.durationMs,hasAudio:clip.hasAudio};report.checks.push('real gallery video resolution and decoded thumbnail');
            }else report.videoSkipped='No accessible clip up to 30 seconds.';
          }
          if(${JSON.stringify(prepare)}){
            const selected=first.items.filter(item=>item.kind==='photo').slice(0,6);
            if(selected.length<2)throw new Error('At least two accessible photos are required.');
            const originals=[];for(const item of selected)originals.push(await library.resolveLibraryItem(item,new AbortController().signal));
            if(originals.some(x=>!x.uri.startsWith('file://')||x.width<=0||x.height<=0))throw new Error('Photo resolution failed');
            report.photoCount=originals.length;report.dimensions=originals.map(x=>[x.width,x.height]);report.checks.push('real native photo normalization');
            const pointer=fs.documentDirectory+'duyona-stories-v1/captures/latest.json';
            let previous=null;try{previous=await fs.readAsStringAsync(pointer);}catch{}
            const id=await store.persistCollage(originals);report.sessionId=id;
            try{
              let session=await store.readCapture(id);
              const bg=session.composition.background;
              if(bg.kind!=='collage'||bg.cells.length!==selected.length)throw new Error('Collage round trip failed');
              report.checks.push('durable collage sources and composition');
              await store.saveCaptureComposition(id,{...session.composition,revision:1,background:{...bg,cells:bg.cells.map((cell,index)=>index===0?{...cell,transform:{...cell.transform,scale:1.4}}:cell)}});
              session=await store.readCapture(id);
              if(session.composition.revision!==1||session.composition.background.cells[0].transform.scale!==1.4)throw new Error('Placement recovery failed');
              report.checks.push('placement write and recovery');
            }finally{
              const current=JSON.parse(await fs.readAsStringAsync(pointer));
              if(previous&&current.id===id){await fs.writeAsStringAsync(pointer,previous);report.previousLatestRestored=true;}
            }
          }
          report.passed=true;
        }catch(error){report.passed=false;report.error=String(error.message||error);}
        globalThis[${JSON.stringify(key)}]={running:false,report};
      })(); 'started';`;
    await evaluate(expression);
    while (ws.readyState === WebSocket.OPEN) {
      const value = JSON.parse(await evaluate(`JSON.stringify(globalThis[${JSON.stringify(key)}])`));
      if (!value.running) {
        await evaluate(`delete globalThis[${JSON.stringify(key)}]; true;`);
        console.log(JSON.stringify({ device: matches[0].deviceName, ...value.report }, null, 2));
        if (!value.report.passed) process.exitCode = 1;
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  } finally { clearTimeout(deadline); ws.close(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
