/* global __dirname */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const { load } = require('./runtime.cjs');
const { validateMusic, musicTime, searchTracks } = load('audio/model.ts');
const { createComposition, centeredTransform, validateComposition } = load('core/composition.ts');
const { exportPlan } = load('export/plan.ts');
const { createEditorHistory, editHistory } = load('editor/history.ts');
const { newSticker, cycleStickerAppearance } = load('editor/tools.ts');
const track = { id:'audio-test', uri:'file:///music.wav', title:'İzinli parça', artist:'Duyona', durationMs:90000, waveform:Array(80).fill(.5) };
const music = () => ({ track, startMs:12000, endMs:27000, volume:.65, rights:{ basis:'permission', confirmedAt:1, version:1 } });
const photo = () => createComposition('audio-scene', { kind:'single', asset:{ id:'photo', kind:'photo', uri:'file:///source.jpg', width:1080, height:1920 }, transform:centeredTransform(), muted:false });
test('audio ranges, finite gains, rights and real waveform shape fail closed', () => {
  validateMusic(music());
  for (const patch of [{ startMs:-1 }, { endMs:95000 }, { endMs:12001 }, { endMs:73000 }, { volume:NaN }, { volume:1.01 }, { rights:null }, { rights:{ basis:'streaming-subscription', confirmedAt:1, version:1 } }, { track:{...track, waveform:[.5]} }, { track:{...track, uri:'https://unknown.test/music.mp3'} }]) assert.throws(() => validateMusic({...music(),...patch}));
});
test('photo and collage music become MP4; video length is preserved and selected audio is never looped', () => {
  const c = {...photo(), music:music(), originalVolume:.25};
  assert.equal(exportPlan(photo()).mime,'image/jpeg');
  assert.equal(exportPlan(c).mime,'video/mp4'); assert.equal(exportPlan(c).durationMs,15000);
  const collage = load('collage/templates.ts').makeCollage([c.background.asset,{...c.background.asset,id:'second'}]);
  assert.equal(exportPlan({...c,background:collage}).durationMs,15000);
  const video = {...c,background:{...c.background,asset:{...c.background.asset,kind:'video',uri:'file:///video.mov',durationMs:30000,hasAudio:true}}};
  assert.equal(exportPlan(video).durationMs,30000); assert.equal(exportPlan(video).originalVolume,.25);
  assert.equal(musicTime(c.music,0),12); assert.equal(musicTime(c.music,14999),26.999); assert.equal(musicTime(c.music,15000),null); assert.equal(musicTime(c.music,-1),null);
});
test('audio and music sticker edits are atomic, undoable, removable and retain transforms across restyling', () => {
  const c=photo(), sticker=newSticker({kind:'music',trackId:track.id,label:track.title,artist:track.artist});
  let history=editHistory(createEditorHistory(c),{type:'audio',music:music(),originalVolume:.4,sticker});
  const moved={...history.present.layers[0],transform:{x:.2,y:.8,scale:1.5,rotation:.9}};
  history=editHistory(history,{type:'put-layer',layer:cycleStickerAppearance(moved)});
  assert.deepEqual(history.present.layers[0].transform,moved.transform); assert.equal(history.present.layers[0].appearance,'clear');
  const removed=editHistory(history,{type:'audio',music:null,originalVolume:0});
  assert.equal(removed.present.layers.length,0); assert.equal(exportPlan(removed.present).mime,'image/jpeg');
  const undone=editHistory(removed,{type:'undo'}); assert.deepEqual(undone.present.music,music()); assert.deepEqual(undone.present.layers[0].transform,moved.transform);
  const cancelled=editHistory(undone,{type:'cancel'}); assert.equal(cancelled.present.music,undefined); assert.equal(cancelled.present.layers.length,0);
  assert.throws(()=>validateComposition({...c,layers:[sticker]}),/eşleşmiyor/);
});
test('search only returns imported real tracks by Turkish title or artist', () => {
  assert.equal(searchTracks([track],'izinli').length,1); assert.equal(searchTracks([track],'duyona').length,1); assert.deepEqual(searchTracks([track],'unlicensed hit'),[]);
});
function preview({enabled=true, delayedSeek=false}={}) {
  const effects=[], cleanups=[], focusCleanups=[], calls=[], errors=[]; let interval, change, finishSeek;
  const state={time:0,playing:true}, AppState={currentState:'active',addEventListener:(_,fn)=>{change=fn;return{remove(){}};}};
  const player={isLoaded:true,playing:false,currentTime:0,volume:1,pause(){this.playing=false;calls.push('pause');},play(){this.playing=true;calls.push('play');},seekTo:async time=>{calls.push(['seek',time]);if(delayedSeek)await new Promise(resolve=>{finishSeek=resolve;});player.currentTime=time;}};
  const deps={react:{useRef:current=>({current}),useEffect:fn=>effects.push(fn),useCallback:fn=>fn},'expo-audio':{setAudioModeAsync:async()=>{},useAudioPlayer:()=>player,useAudioPlayerStatus:()=>({error:null})},'expo-router':{useFocusEffect:fn=>effects.push(()=>{focusCleanups.push(fn());})},'react-native':{AppState},'./model':load('audio/model.ts')};
  const module={exports:{}};
  const source=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../audio/AudioPreview.tsx'),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`,{setInterval:fn=>{interval=fn;return 1;},clearInterval(){},Date})(name=>deps[name],module,module.exports);
  module.exports.default({music:music(),enabled,durationMs:30000,clock:()=>state,onError:e=>errors.push(e)});
  effects.forEach(fn=>{const cleanup=fn();if(cleanup)cleanups.push(cleanup);});
  return {player,state,calls,errors,tick:async()=>{interval();await new Promise(resolve=>setImmediate(resolve));},background(){AppState.currentState='background';change('background');},blur(){focusCleanups.forEach(fn=>fn?.());},finish:()=>finishSeek?.(),cleanups};
}
test('editor music follows authoritative video clock, stops on trim end, pause, blur and background', async () => {
  const f=preview();await f.tick();assert.equal(f.player.currentTime,12);assert.equal(f.player.volume,.65);assert.ok(f.player.playing);
  f.state.time=3;await f.tick();assert.equal(f.player.currentTime,15);
  f.state.playing=false;await f.tick();assert.equal(f.player.playing,false);
  f.state.playing=true;f.state.time=15;await f.tick();assert.equal(f.player.playing,false);
  f.state.time=0;await f.tick();assert.ok(f.player.playing);f.blur();await f.tick();assert.equal(f.player.playing,false);
  f.background();await f.tick();assert.equal(f.player.playing,false);assert.deepEqual(f.errors,[]);f.cleanups.forEach(fn=>fn());
});
test('seek completing after background/unmount cannot restart audio',async()=>{
 const f=preview({delayedSeek:true});f.background();f.finish();await f.tick();assert.equal(f.player.playing,false);f.cleanups.forEach(fn=>fn());
 const disabled=preview({enabled:false});await disabled.tick();assert.equal(disabled.player.playing,false);disabled.cleanups.forEach(fn=>fn());
});
test('unmuting restores audible original gain after the audio mixer set it to zero',()=>{
 const c=photo(),video={...c,background:{...c.background,asset:{...c.background.asset,kind:'video',uri:'file:///clip.mov',durationMs:3000,hasAudio:true}}};
 const silent=editHistory(createEditorHistory(video),{type:'audio',music:null,originalVolume:0});assert.equal(silent.present.background.muted,true);
 const audible=editHistory(silent,{type:'mute'});assert.equal(audible.present.background.muted,false);assert.equal(audible.present.originalVolume,1);
});
