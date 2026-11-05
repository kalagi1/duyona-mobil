/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function video(paused=false){
 const events={},removed=[],calls=[],cleanups=[];
 const player={status:'readyToPlay',duration:32.5,play:()=>calls.push('play'),pause:()=>calls.push('pause'),addListener:(name,callback)=>{events[name]=callback;return{remove:()=>removed.push(name)};}};
 const deps={'react':{useRef:current=>({current}),useEffect:fn=>{const cleanup=fn();if(cleanup)cleanups.push(cleanup);}},'react/jsx-runtime':{jsx:(type,props)=>({type,props})},'react-native':{StyleSheet:{absoluteFill:{}}},'expo-video':{VideoView:'VideoView',useVideoPlayer:(source,setup)=>{setup?.(player);return player;}},'./feed':require('./runtime.cjs').load('viewer/feed.ts')};
 const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/StoryVideo.tsx'),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>deps[name],m,m.exports);
 const props={source:{uri:'https://api.test/stories/1/media'},paused,muted:true,onReady:value=>calls.push(['ready',value]),onProgress:value=>calls.push(['progress',value]),onEnd:()=>calls.push('end'),onError:()=>calls.push('error')};
 const wrapper=m.exports.default(props);const tree=wrapper.type(wrapper.props);return{player,events,removed,calls,tree,cleanups};
}
test('Story video uses native clock, renders first frame before ready, and reports buffering/errors',()=>{
 const f=video();assert.equal(f.player.loop,false);assert.equal(f.player.staysActiveInBackground,false);assert.equal(f.player.muted,true);assert.ok(f.calls.includes('play'));
 f.events.statusChange({status:'readyToPlay'});assert.deepEqual(f.calls.at(-1),['ready',false]);
 f.tree.props.onFirstFrameRender();assert.deepEqual(f.calls.at(-1),['ready',true]);
 f.events.timeUpdate({currentTime:16.25});assert.deepEqual(f.calls.at(-1),['progress',.5]);
 f.events.statusChange({status:'loading'});assert.deepEqual(f.calls.at(-1),['ready',false]);
 f.events.statusChange({status:'error'});assert.equal(f.calls.at(-1),'error');
 f.events.playToEnd();assert.equal(f.calls.at(-1),'end');
 f.cleanups.forEach(fn=>fn());assert.deepEqual(f.removed.sort(),['playToEnd','statusChange','timeUpdate']);
});
test('hold, background, input or loss of focus pauses the same native player via paused input',()=>{
 const f=video(true);assert.ok(f.calls.includes('pause'));assert.ok(!f.calls.includes('play'));
});
