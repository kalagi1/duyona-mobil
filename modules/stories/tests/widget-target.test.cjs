/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(kind='poll',own=false){
 let cursor=0;const hooks=[],writes=[],holds=[],reads=[];let fail=true;
 const react={useRef:v=>{const i=cursor++;return hooks[i]??(hooks[i]={current:v});},useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{hooks[i]=typeof v==='function'?v(hooks[i]):v;}];},useEffect(){},useCallback:fn=>fn};
 const query={data:{story_id:7,sticker_id:'widget',kind,server_now:'2026-11-05T12:00:00Z',active:true,can_respond:!own,mine:null,count:own?0:null},dataUpdatedAt:Date.now(),isError:false,refetch:async()=>{}};
 const jsx=(type,props)=>({type,props});const rn={Platform:{OS:'ios'},Keyboard:{dismiss(){}},AppState:{addEventListener:()=>({remove(){}})}};for(const n of ['ActivityIndicator','FlatList','KeyboardAvoidingView','Modal','Pressable','Text','TextInput','View'])rn[n]=n;
 const deps={react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'@tanstack/react-query':{useQuery:()=>query,useQueryClient:()=>({setQueryData:(_,value)=>{query.data=typeof value==='function'?value(query.data):value;}})},'../editor/ObjectFrame':{__esModule:true,default:'Frame'},'../stickers/WidgetCard':{__esModule:true,default:'Card',SliderInput:'Slider'},'./widgetsApi':{answerWidget:async(story,id,answer)=>{writes.push(structuredClone(answer));if(fail)throw Error('timeout');return{...query.data,mine:answer,can_respond:false,count:1};},getWidget:async(...args)=>{reads.push(args);return{...query.data,responses:[],next_cursor:null};}}};
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/WidgetTarget.tsx'),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{if(!(name in deps))throw Error(name);return deps[name];},m,m.exports);
 const props={layer:{id:'widget',kind:'sticker',width:.74,height:.3,transform:{x:.5,y:.5,scale:1,rotation:0},content:{kind,label:'Question',tone:'paper',options:[{id:'a',label:'A'},{id:'b',label:'B'}],emoji:'❤️'}},storyId:7,ownerId:2,own,width:390,height:693,active:true,onHold:(...v)=>holds.push(v)};
 function flatten(n){if(Array.isArray(n))return n.flatMap(flatten);if(!n||typeof n!=='object')return[];return[n,...flatten(n.props?.children),...flatten(n.props?.footer)];}
 function render(){cursor=0;return flatten(m.exports.default(props));}
 const card=()=>render().find(n=>n.type==='Card').props;
 const find=label=>{const n=render().find(n=>n.props?.accessibilityLabel===label);assert.ok(n,label);return n.props;};
 return{card,find,render,writes,holds,reads,query,success:()=>{fail=false;}};
}
test('ambiguous vote freezes controls and retries the exact same answer without a second payload',async()=>{
 const f=fixture();f.card().onVote('a');await tick();assert.equal(f.writes.length,1);assert.equal(f.card().onVote,undefined);
 f.success();f.find('Sticker yanıtını tekrar dene').onPress();await tick();assert.deepEqual(f.writes,[{optionId:'a'},{optionId:'a'}]);assert.deepEqual(f.query.data.mine,{optionId:'a'});assert.equal(f.card().onVote,undefined);assert.deepEqual(f.holds.at(-1),[false,'widget']);
});
test('question sends through sticker API, closes after confirmation and releases viewer pause',async()=>{
 const f=fixture('question');f.success();f.card().onQuestion();f.find('Soru kutusu yanıtı').onChangeText('Yanıtım');
 const button=f.render().find(n=>n.type==='Pressable'&&n.props?.children?.props?.children==='Yanıt gönder');button.props.onPress();await tick();assert.deepEqual(f.writes,[{text:'Yanıtım'}]);assert.deepEqual(f.holds.at(-1),[false,'widget']);assert.equal(f.render().find(n=>n.type==='Modal').props.visible,false);
});
test('only owner UI offers result pages and never voting controls',async()=>{
 const owner=fixture('poll',true);assert.equal(owner.card().onVote,undefined);owner.find('Sticker sonuçlarını gör').onPress();await tick();assert.equal(owner.reads[0][3],true);
 const other=fixture();assert.ok(!other.render().some(n=>n.props?.accessibilityLabel==='Sticker sonuçlarını gör'));
});


test('slider touch release cannot clear the independent network pause hold',async()=>{
 const f=fixture('slider'),slider=f.card().slider.props;slider.onHold(true);slider.onValue(.75);slider.onHold(false);
 const held=new Set();for(const [active,id]of f.holds){if(active)held.add(id);else held.delete(id);}assert.ok(held.has('widget'));assert.ok(!held.has('widget-touch'));
 await tick();assert.deepEqual(f.writes,[{value:.75}]);
});
