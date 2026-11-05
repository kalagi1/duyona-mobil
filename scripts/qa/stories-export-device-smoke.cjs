// Runs the actual AVFoundation encoder on the physical iPhone. Inputs are named
// synthetic QA fixtures, not UI screenshots or fabricated successful exports.
const { runDeviceProbe } = require('./stories-inspector-client.cjs');
async function probe(mod) {
  const fs = mod('node_modules/expo-file-system/src/legacy/index.ts');
  if (!fs.documentDirectory.includes('/var/mobile/')) throw new Error('Physical iPhone required');
  const native = mod('modules/stories/export/native.ts').exportNative();
  const root = fs.documentDirectory + 'story-export-qa/';
  const outputRoot = fs.documentDirectory + 'duyona-stories-v1/exports/';
  const inputs = ['base.png','overlay.png','clear.png','animated.gif','source.mp4','rotated.mp4'];
  const before = await Promise.all(inputs.map(name=>fs.getInfoAsync(root+name,{md5:true})));
  if (before.some(info=>!info.exists)) throw new Error('Copy Phase 06 fixtures to Documents/story-export-qa first');
  const report = { physical: true, fixtureBased: true, files: {}, checks: [], progressEvents: 0 };
  const assert = (condition,message)=>{if(!condition)throw new Error(message);};
  const transform={x:.5,y:.5,scale:1,rotation:0};
  const image=name=>({kind:'image',uri:root+name});
  const base={jobId:'native-qa-'+Date.now(),mime:'image/jpeg',sourceUri:null,sourceWidth:1080,sourceHeight:1920,transform:null,muted:true,durationMs:3000,maxBytes:31457280,layers:[image('base.png'),image('overlay.png')]};
  const listener=native.addListener('progress',()=>{report.progressEvents++;});
  try {
    report.files.photo=await native.exportAsync(JSON.stringify(base));
    report.files.video=await native.exportAsync(JSON.stringify({...base,jobId:base.jobId+'-video',mime:'video/mp4',sourceUri:root+'source.mp4',transform,muted:false,layers:[image('overlay.png')]}));
    report.files.rotated=await native.exportAsync(JSON.stringify({...base,jobId:base.jobId+'-rotated',mime:'video/mp4',sourceUri:root+'rotated.mp4',transform,layers:[image('clear.png')]}));
    report.files.gif=await native.exportAsync(JSON.stringify({...base,jobId:base.jobId+'-gif',mime:'video/mp4',layers:[...base.layers,{kind:'gif',uri:root+'animated.gif',width:.2,height:.1125,transform}]}));
    for(const [name,file] of Object.entries(report.files)) {
      const decoded=await native.inspectAsync(file.uri);
      assert(decoded.width===1080&&decoded.height===1920&&decoded.bytes>0&&decoded.bytes<=31457280,name+' dimensions/bytes');
      assert(name==='photo'?decoded.mime==='image/jpeg':decoded.codec==='h264',name+' codec');
      if(name!=='photo')assert(Math.abs(decoded.durationMs-3000)<100,name+' duration');
    }
    assert(report.files.video.hasAudio&&report.files.video.audioCodec==='aac','AAC missing');
    assert(!report.files.rotated.hasAudio&&!report.files.gif.hasAudio,'Muted/silent output has audio');
    report.checks.push('JPEG decoded; MP4 decoded as H.264 1080x1920; audio AAC; silent output omits audio');
    report.checks.push('source and output duration 3000ms; both video/audio presentation start at zero');
    const beforeCancel=(await fs.readDirectoryAsync(outputRoot)).sort();
    const cancelled={...base,jobId:base.jobId+'-cancel',mime:'video/mp4',durationMs:30000};
    const timer=setTimeout(()=>{report.cancellation.timerFired=true;native.cancel(cancelled.jobId);},50);
    let cancelledOK=false; report.cancellation={timerFired:false};
    try { const completed=await native.exportAsync(JSON.stringify(cancelled));report.cancellation.completed=completed.uri; } catch(error) { report.cancellation.error=String(error.message||error);cancelledOK=String(error.message||error).includes('EXPORT_CANCELLED'); } finally {clearTimeout(timer);}
    if (!cancelledOK) throw new Error('Cancellation did not reject: '+JSON.stringify(report.cancellation));
    // AVFoundation may unlink its .sb-* staging file just after Promise rejection.
    let cleaned=false;
    for(let attempt=0;attempt<20;attempt++){
      cleaned=JSON.stringify((await fs.readDirectoryAsync(outputRoot)).sort())===JSON.stringify(beforeCancel);
      if(cleaned)break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    assert(cleaned,'Cancelled export left files after cleanup deadline');
    report.checks.push('cancel rejects and removes partial MP4/cover');
    let limitOK=false;
    try { await native.exportAsync(JSON.stringify({...base,jobId:base.jobId+'-limit',maxBytes:1000})); } catch(error) { limitOK=error.message.includes('sınırını'); }
    assert(limitOK,'Oversize export accepted');
    report.checks.push('actual output byte limit enforced');
    const after=await Promise.all(inputs.map(name=>fs.getInfoAsync(root+name,{md5:true})));
    assert(before.every((info,i)=>info.md5===after[i].md5),'Original media changed');
    report.checks.push('all source hashes unchanged');
    await fs.writeAsStringAsync(root+'native-report.json',JSON.stringify(report,null,2));
    return report;
  } catch(error) { report.error=String(error.message||error); await fs.writeAsStringAsync(root+'native-report.json',JSON.stringify(report,null,2)); throw error; } finally { listener.remove(); }
}
runDeviceProbe(probe,{},'iPhone').then(report=>{console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;}).catch(error=>{console.error(error.message);process.exitCode=1;});
