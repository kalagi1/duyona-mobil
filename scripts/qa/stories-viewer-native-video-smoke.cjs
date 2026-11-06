// Native playback/authorized-read checks on physical iPhone. No UI gesture claims,
// publications, likes or DMs. A local exported MP4 is NOT a live video Story.
const {runDeviceProbe}=require('./stories-inspector-client.cjs');
async function probe(mod){
 const fs=mod('node_modules/expo-file-system/src/legacy/index.ts');
 if(!fs.documentDirectory.includes('/var/mobile/'))throw Error('Physical iPhone required');
 const api=mod('app/src/lib/apiClient.js').default;
 const me=(await api.get('/profile')).data;
 const feed=(await api.get('/stories')).data;
 const own=feed.find(g=>g.user.id===me.id)?.items[0];
 const other=feed.find(g=>g.user.id!==me.id)?.items[0];
 const report={physical:true,usesActualViewerForVideo:false,videoSource:'local exported MP4',checks:[]};
 if(own){const viewers=await api.get(`/stories/${own.id}/viewers`);if(viewers.data.story_id!==own.id||!Array.isArray(viewers.data.data))throw Error('Viewer response mismatch');report.checks.push('live owner viewers GET accepted');}
 if(other){let status;try{await api.get(`/stories/${other.id}/viewers`);}catch(e){status=e.response?.status;}if(status!==403)throw Error('Foreign viewer list not denied');report.checks.push('live non-owner viewers GET denied with 403');}
 const conversations=await api.get('/messages/conversations');if(!Array.isArray(conversations.data))throw Error('DM conversation list mismatch');report.checks.push('live existing DM conversations GET accepted; no message sent');
 const root=fs.documentDirectory+'duyona-stories-v1/exports/';
 const files=(await fs.readDirectoryAsync(root)).filter(n=>n.endsWith('.mp4'));
 if(!files.length){report.videoSkipped='No local exported MP4';return report;}
 const {createVideoPlayer}=mod('node_modules/expo-video/build/index.js');
 const player=createVideoPlayer(null);
 try{
  player.muted=true;await player.replaceAsync({uri:root+files[0]});
  if(player.status!=='readyToPlay')await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{sub.remove();reject(Error('Video readiness timeout'));},12000);const sub=player.addListener('statusChange',e=>{if(e.status==='readyToPlay'||e.status==='error'){clearTimeout(timer);sub.remove();e.status==='readyToPlay'?resolve():reject(Error('Video error'));}});});
  const duration=player.duration;player.play();await new Promise(r=>setTimeout(r,850));const playingTime=player.currentTime;
  player.pause();await new Promise(r=>setTimeout(r,150));const pausedAt=player.currentTime;await new Promise(r=>setTimeout(r,450));const pausedEnd=player.currentTime;
  if(!(duration>0&&playingTime>0&&Math.abs(pausedEnd-pausedAt)<.08))throw Error('Native play/pause clock mismatch');
  const ratio=mod('modules/stories/viewer/feed.ts').videoProgress(playingTime,duration);
  if(!(ratio>0&&ratio<=1))throw Error('Viewer video ratio mismatch');
  report.video={duration,playingTime,pausedAt,pausedEnd,progress:ratio};report.checks.push('real local native MP4 clock advances, pause freezes, Viewer ratio uses native duration');
 }finally{player.release();}
 return report;
}
runDeviceProbe(probe,{},'iPhone').then(r=>{console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
