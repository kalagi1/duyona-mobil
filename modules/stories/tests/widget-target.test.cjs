/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(kind='poll',own=false){
 let cursor=0;const hooks=[],writes=[],holds=[],reads=[];let fail=true,failureStatus,resultPage,readFailure;
 const react={useRef:v=>{const i=cursor++;return hooks[i]??(hooks[i]={current:v});},useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{hooks[i]=typeof v==='function'?v(hooks[i]):v;}];},useEffect(){},useCallback:fn=>fn};
 const query={data:{story_id:7,sticker_id:'widget',kind,server_now:'2026-11-05T12:00:00Z',active:true,can_respond:kind!=='countdown',mine:null,count:own?0:null},dataUpdatedAt:Date.now(),isError:false,refetch:async()=>{}};
 const jsx=(type,props)=>({type,props});const rn={StyleSheet:{create:x=>x},Platform:{OS:'ios'},Keyboard:{dismiss(){}},AppState:{addEventListener:()=>({remove(){}})}};for(const n of ['ActivityIndicator','FlatList','ScrollView','KeyboardAvoidingView','Modal','Pressable','Text','TextInput','View'])rn[n]=n;
 const deps={'../ui/StoryUserAvatar':{__esModule:true,default:'Avatar'},'../config':require('./runtime.cjs').load('config.ts'),'../editor/stickerStudio':require('./runtime.cjs').load('editor/stickerStudio.ts'),'../feedback/haptics':{storyHaptic(){}},'../ui/StoryIcon':{__esModule:true,default:'Icon'},'react-native-safe-area-context':{useSafeAreaInsets:()=>({bottom:34})},'./widgetState':require('./runtime.cjs').load('viewer/widgetState.ts'),react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'@tanstack/react-query':{useQuery:()=>query,useQueryClient:()=>({setQueryData:(_,value)=>{query.data=typeof value==='function'?value(query.data):value;}})},'../editor/ObjectFrame':{__esModule:true,default:'Frame'},'../stickers/WidgetCard':{__esModule:true,default:'Card',SliderInput:'Slider'},'./widgetsApi':{answerWidget:async(story,id,answer)=>{writes.push(structuredClone(answer));if(fail){const e=Error('timeout');if(failureStatus)e.response={status:failureStatus,data:{message:'Sunucu reddetti'}};throw e;}return{...query.data,mine:answer,can_respond:false,count:1};},getWidget:async(...args)=>{reads.push(args);if(readFailure)throw readFailure;return resultPage||{...query.data,responses:[],next_cursor:null};}}};
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/WidgetTarget.tsx'),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{if(!(name in deps))throw Error(name);return deps[name];},m,m.exports);
 const props={layer:{id:'widget',kind:'sticker',width:.74,height:.3,transform:{x:.5,y:.5,scale:1,rotation:0},content:{kind,label:'Question',tone:'paper',options:[{id:'a',label:'A'},{id:'b',label:'B'}],emoji:'❤️'}},storyId:7,ownerId:2,own,width:390,height:693,active:true,onHold:(...v)=>holds.push(v)};
 function flatten(n){if(Array.isArray(n))return n.flatMap(flatten);if(!n||typeof n!=='object')return[];return[n,...flatten(n.props?.children),...flatten(n.props?.footer)];}
 function render(){cursor=0;return flatten(m.exports.default(props));}
 const card=()=>render().find(n=>n.type==='Card').props;
 const find=label=>{const n=render().find(n=>n.props?.accessibilityLabel===label);assert.ok(n,label);return n.props;};
 return{card,find,render,writes,holds,reads,query,props,success:()=>{fail=false;},failWith:status=>{fail=true;failureStatus=status;},result:page=>{resultPage=page;readFailure=undefined;},failRead:()=>{readFailure=Error('offline');}};
}
test('ambiguous vote freezes controls and retries the exact same answer without a second payload',async()=>{
 const f=fixture();f.card().onVote('a');await tick();assert.equal(f.writes.length,1);assert.equal(f.card().onVote,undefined);
 f.success();f.find('Sticker yanıtını tekrar dene').onPress();await tick();assert.deepEqual(f.writes,[{optionId:'a'},{optionId:'a'}]);assert.deepEqual(f.query.data.mine,{optionId:'a'});assert.equal(f.card().onVote,undefined);assert.deepEqual(f.holds.at(-1),[false,'widget']);
});
test('question sends through sticker API, closes after confirmation and releases viewer pause',async()=>{
 const f=fixture('question');f.success();f.card().onQuestion();f.find('Soru kutusu yanıtı').onChangeText('Yanıtım');
 const button=f.render().find(n=>n.type==='Pressable'&&n.props?.children?.props?.children==='Yanıt gönder');button.props.onPress();await tick();assert.deepEqual(f.writes,[{text:'Yanıtım'}]);assert.deepEqual(f.holds.at(-1),[false,'widget']);assert.equal(f.render().find(n=>n.type==='Modal').props.visible,false);
});
test('owner can vote in their poll and independently open owner-only results',async()=>{
 const owner=fixture('poll',true);assert.equal(typeof owner.card().onVote,'function');owner.find('Sticker sonuçlarını gör').onPress();await tick();assert.equal(owner.reads[0][3],true);
 owner.success();owner.card().onVote('b');await tick();assert.deepEqual(owner.writes,[{optionId:'b'}]);assert.equal(owner.card().selectedOptionId,'b');assert.equal(owner.card().onVote,undefined);assert.ok(owner.find('Sticker sonuçlarını gör'));
 const other=fixture();assert.ok(!other.render().some(n=>n.props?.accessibilityLabel==='Sticker sonuçlarını gör'));
});
test('owner poll timeouts safely retry the same vote and keep results available',async()=>{
 const owner=fixture('poll',true);owner.card().onVote('a');await tick();assert.equal(owner.card().onVote,undefined);
 owner.success();owner.find('Sticker yanıtını tekrar dene').onPress();await tick();assert.deepEqual(owner.writes,[{optionId:'a'},{optionId:'a'}]);assert.equal(owner.card().selectedOptionId,'a');assert.ok(owner.find('Sticker sonuçlarını gör'));
});
test('owner question opens the answer composer, records once and still offers results',async()=>{
 const f=fixture('question',true);f.success();f.card().onQuestion();assert.equal(f.reads.length,0);
 f.find('Soru kutusu yanıtı').onChangeText('Kendi yanıtım');f.find('Soru yanıtını gönder').onPress();await tick();
 assert.deepEqual(f.writes,[{text:'Kendi yanıtım'}]);assert.ok(f.find('Sticker sonuçlarını gör'));
 f.card().onQuestion();assert.equal(f.find('Soru kutusu yanıtı').value,'Kendi yanıtım');assert.equal(f.find('Soru kutusu yanıtı').editable,false);
 f.find('Sticker panelini kapat').onPress();f.find('Sticker sonuçlarını gör').onPress();await tick();assert.equal(f.reads.at(-1)[3],true);
});
test('owner emoji slider accepts their reaction with the same retry and result controls',async()=>{
 const f=fixture('slider',true);const slider=f.card().slider.props;slider.onValue(.65);await tick();assert.equal(f.card().slider,undefined);
 f.success();f.find('Sticker yanıtını tekrar dene').onPress();await tick();assert.deepEqual(f.writes,[{value:.65},{value:.65}]);assert.deepEqual(f.query.data.mine,{value:.65});assert.ok(f.find('Sticker sonuçlarını gör'));
});


test('slider touch release cannot clear the independent network pause hold',async()=>{
 const f=fixture('slider'),slider=f.card().slider.props;slider.onHold(true);slider.onValue(.75);slider.onHold(false);
 const held=new Set();for(const [active,id]of f.holds){if(active)held.add(id);else held.delete(id);}assert.ok(held.has('widget'));assert.ok(!held.has('widget-touch'));
 await tick();assert.deepEqual(f.writes,[{value:.75}]);
});
test('confirmed poll choice is retained and an inactive viewer cannot send or show a modal',async()=>{
 const f=fixture();f.success();f.card().onVote('b');await tick();assert.equal(f.card().selectedOptionId,'b');
 f.props.active=false;assert.equal(f.card().onVote,undefined);assert.equal(f.render().find(n=>n.type==='Modal').props.visible,false);
});
test('a definitive validation error lets the user edit and send a corrected question answer',async()=>{
 const f=fixture('question');f.failWith(422);f.card().onQuestion();f.find('Soru kutusu yanıtı').onChangeText('İlk yanıt');
 f.find('Soru yanıtını gönder').onPress();await tick();assert.equal(f.find('Soru kutusu yanıtı').editable,true);
 f.find('Soru kutusu yanıtı').onChangeText('Düzeltilmiş yanıt');f.success();f.find('Soru yanıtını gönder').onPress();await tick();
 assert.deepEqual(f.writes,[{text:'İlk yanıt'},{text:'Düzeltilmiş yanıt'}]);assert.equal(f.reads.length,0);
});
test('closing a question during a request releases only the modal hold; saved answers reopen read-only',async()=>{
 const f=fixture('question');f.success();f.card().onQuestion();f.find('Soru kutusu yanıtı').onChangeText('Merhaba');f.find('Soru yanıtını gönder').onPress();
 f.find('Sticker panelini kapat').onPress();const held=new Set();for(const [active,id]of f.holds){if(active)held.add(id);else held.delete(id);}assert.ok(held.has('widget'));assert.ok(!held.has('widget-modal'));
 await tick();f.card().onQuestion();assert.equal(f.find('Soru kutusu yanıtı').value,'Merhaba');assert.equal(f.find('Soru kutusu yanıtı').editable,false);
 assert.ok(!f.render().some(n=>n.props?.accessibilityLabel==='Soru yanıtını gönder'));
});
test('conflict reconciliation shows the server answer rather than the attempted choice',async()=>{
 const f=fixture();f.failWith(409);f.result({...f.query.data,mine:{optionId:'b'},can_respond:false,count:1});
 f.card().onVote('a');await tick();assert.equal(f.card().selectedOptionId,'b');assert.equal(f.writes.length,1);
});
test('owner result pagination preserves rows, deduplicates overlap and retries the failed cursor',async()=>{
 const f=fixture('question',true),row=id=>({id,user:{id,name:'User',username:'user'},answer:{text:'Yanıt '+id},created_at:'2026-11-06T12:00:00Z'});
 f.result({...f.query.data,responses:[row(1),row(2)],next_cursor:2,count:3});f.find('Sticker sonuçlarını gör').onPress();await tick();
 const list=()=>f.render().find(n=>n.type==='FlatList').props;
 f.failRead();list().ListFooterComponent.props.onPress();await tick();assert.equal(list().data.length,2);
 f.result({...f.query.data,responses:[row(2),row(3)],next_cursor:null,count:3});f.find('Sticker sonuçlarını tekrar yükle').onPress();await tick();
 assert.equal(f.reads.at(-1)[4],2);assert.deepEqual(list().data.map(r=>r.id),[1,2,3]);
});
test('response rows use the responding user photo, including null-user fallbacks',async()=>{
 const f=fixture('question',true),user={id:3,name:'Yanıtlayan',username:'user3',profile_image:'avatars/response.jpg',avatar_url:null};
 const row={id:1,user,answer:{text:'Yanıt'},created_at:'2026-11-06T12:00:00Z'};
 f.result({...f.query.data,responses:[row],next_cursor:null,count:1});f.find('Sticker sonuçlarını gör').onPress();await tick();
 const list=f.render().find(n=>n.type==='FlatList').props;
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 assert.equal(flat(list.renderItem({item:row})).find(n=>n.type==='Avatar').props.user.profile_image,user.profile_image);
 assert.equal(flat(list.renderItem({item:{...row,user:null}})).find(n=>n.type==='Avatar').props.user,null);
});

test('slider retains attempted position through timeout and confirmed position after retry',async()=>{
 const f=fixture('slider');f.props.layer.transform.scale=1.8;f.props.layer.transform.rotation=35;
 const slider=f.card().slider.props;assert.equal(slider.scale,1.8);assert.equal(slider.rotation,35);
 slider.onValue(.82);assert.equal(f.card().sliderValue,.82);await tick();assert.equal(f.card().sliderValue,.82);
 f.success();f.find('Sticker yanıtını tekrar dene').onPress();await tick();assert.equal(f.card().sliderValue,.82);assert.deepEqual(f.writes,[{value:.82},{value:.82}]);
});
test('slider discards a rejected attempt and shows the actual server value on conflict',async()=>{
 const rejected=fixture('slider');rejected.failWith(422);rejected.card().slider.props.onValue(.8);await tick();assert.equal(rejected.card().sliderValue,undefined);assert.ok(rejected.card().slider);
 const conflict=fixture('slider');conflict.failWith(409);conflict.result({...conflict.query.data,mine:{value:.3},can_respond:false});conflict.card().slider.props.onValue(.8);await tick();assert.equal(conflict.card().sliderValue,.3);
});

test('server-disabled owner slider explains unavailability without bypassing permissions',()=>{
 const f=fixture('slider',true);f.query.data.can_respond=false;assert.equal(f.card().slider,undefined);
 assert.ok(f.render().some(n=>n.props?.children==='Bu çıkartma şu anda tepki kabul etmiyor.'));assert.equal(f.writes.length,0);
});
