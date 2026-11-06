/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
function fixture(file='editor/WidgetForm.tsx',props={kind:'poll'}){
 let cursor=0,pan;const hooks=[],done=[];const react={useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{hooks[i]=typeof v==='function'?v(hooks[i]):v;}];},useRef:v=>{const i=cursor++;return hooks[i]??(hooks[i]={current:v});},useEffect(){},useLayoutEffect(fn){fn();}};
 const jsx=(type,props)=>({type,props});const rn={StyleSheet:{create:x=>x},Platform:{OS:'ios'},PanResponder:{create:config=>{pan=config;return{panHandlers:{}};}}};for(const n of ['Pressable','ScrollView','Text','TextInput','View'])rn[n]=n;
 const deps={'../feedback/haptics':{storyHaptic(){}},'./StickerPreview':{__esModule:true,default:'StickerPreview'},'./stickerStudio':load('editor/stickerStudio.ts'),'../config':load('config.ts'),react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'@react-native-community/datetimepicker':{__esModule:true,default:'Picker'},'./stickerPresentation':load('editor/stickerPresentation.ts'),'./tools':load('editor/tools.ts'),'../stickers/widgets':load('stickers/widgets.ts'),'./widgets':load('stickers/widgets.ts')};
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{if(!(name in deps))throw Error(name);return deps[name];},m,m.exports);
 const p={...props,onDone:v=>done.push(v)};
 function flat(n){if(Array.isArray(n))return n.flatMap(flat);if(!n||typeof n!=='object')return[];return[n,...flat(n.props?.children)];}
 function render(exportName){cursor=0;return flat((exportName?m.exports[exportName]:m.exports.default)(p));}
 function find(label){const n=render().find(n=>n.props?.accessibilityLabel===label);assert.ok(n,label);return n.props;}
 return{p,render,find,done,pan:()=>pan};
}
test('poll form creates 2-4 real options, preserves option IDs and validates empty fields',()=>{
 const f=fixture();f.find('Etkileşimli sticker ekle').onPress();assert.equal(f.done.length,0);
 f.find('Sticker başlığı').onChangeText('Hangisi?');for(const n of [1,2])f.find(`${n}. seçenek`).onChangeText('Seçenek '+n);
 for(const n of [3,4]){f.render().find(n=>n.type==='Pressable'&&n.props.children?.props?.children==='Seçenek ekle').props.onPress();f.find(`${n}. seçenek`).onChangeText('Seçenek '+n);}
 assert.ok(!f.render().some(n=>n.props?.children?.props?.children==='Seçenek ekle'));f.find('Sticker teması brand').onPress();f.find('Etkileşimli sticker ekle').onPress();assert.equal(f.done[0].options.length,4);assert.equal(f.done[0].tone,'brand');assert.equal(new Set(f.done[0].options.map(o=>o.id)).size,4);
 const edit=fixture(undefined,{kind:'poll',initial:f.done[0]});edit.find('4. seçeneği kaldır').onPress();edit.find('3. seçeneği kaldır').onPress();edit.find('Etkileşimli sticker ekle').onPress();assert.deepEqual(edit.done[0].options.map(o=>o.id),f.done[0].options.slice(0,2).map(o=>o.id));
});
test('slider accepts full native emoji sequences and countdown applies a real date/time',()=>{
 const s=fixture(undefined,{kind:'slider'});s.find('Sticker başlığı').onChangeText('Tepkin?');s.find('Kaydırıcı emojisi').onChangeText('abc');s.find('Etkileşimli sticker ekle').onPress();assert.equal(s.done.length,0);s.find('Kaydırıcı emojisi').onChangeText('🧑🏿‍🚀');s.find('Etkileşimli sticker ekle').onPress();assert.equal(s.done[0].emoji,'🧑🏿‍🚀');
 const c=fixture(undefined,{kind:'countdown'});c.find('Sticker başlığı').onChangeText('Buluşma');c.find('Geri sayım tarihi').onPress();const target=new Date(Date.now()+86400000);c.render().find(n=>n.type==='Picker').props.onChange({},target);c.find('Etkileşimli sticker ekle').onPress();assert.equal(c.done[0].endsAt,target.toISOString());
});
test('shared exported cards retain titles, option text, exact bounds and theme',()=>{
 const contents=[{kind:'poll',label:'Anket',tone:'paper',options:[{id:'a',label:'Evet'},{id:'b',label:'Hayır'}]},{kind:'question',label:'Soru kutusu',tone:'brand'},{kind:'slider',label:'Tepki',tone:'dark',emoji:'❤️'},{kind:'countdown',label:'Buluşma',tone:'paper',endsAt:'2027-01-01T12:00:00.000Z'}];
 for(const content of contents){const f=fixture('stickers/WidgetCard.tsx',{content,width:288.6,height:132}),tree=f.render();assert.ok(tree.some(n=>n.props?.children===content.label));assert.equal(tree[0].props.style.width,288.6);assert.equal(tree[0].props.style.height,132);assert.equal(tree[0].props.style.backgroundColor,content.tone==='brand'?'#B55239':content.tone==='dark'?'#171717':'#FFFFFF');if(content.kind==='poll')assert.ok(tree.some(n=>n.props?.children==='Evet'));if(content.kind==='countdown')assert.ok(tree.some(n=>n.props?.children==='GERİ SAYIM'));}
});
test('emoji slider uses screen deltas, sends once on release and cancels interruptions',()=>{
 const values=[],held=[],f=fixture('stickers/WidgetCard.tsx',{emoji:'❤️',disabled:false,onValue:v=>values.push(v),onHold:v=>held.push(v)});
 const root=()=>f.render('SliderInput')[0].props;
 root();const h=f.pan();assert.equal(h.onStartShouldSetPanResponder(),false);
 root().onLayout({nativeEvent:{layout:{width:228}}});assert.equal(h.onStartShouldSetPanResponder(),true);
 h.onPanResponderGrant({nativeEvent:{locationX:54}});
 h.onPanResponderMove({nativeEvent:{locationX:1}},{dx:100,dy:0});
 assert.equal(root().accessibilityValue.now,70);assert.equal(values.length,0);
 h.onPanResponderRelease({}, {dx:110,dy:0});h.onPanResponderRelease({}, {dx:110,dy:0});
 assert.deepEqual(values,[.75]);assert.deepEqual(held.slice(0,2),[true,false]);
 h.onPanResponderGrant({nativeEvent:{locationX:180}});h.onPanResponderTerminate();h.onPanResponderRelease({}, {dx:30,dy:0});
 assert.equal(values.length,1);assert.equal(held.at(-1),false);
});
test('slider respects rotated and scaled stickers and does not submit taps or vertical swipes',()=>{
 for(const [scale,rotation,dx,dy] of [[2,0,200,0],[2,Math.PI/2,0,200],[.5,Math.PI,-50,0]]){
  const values=[],f=fixture('stickers/WidgetCard.tsx',{emoji:'🔥',disabled:false,scale,rotation,onValue:v=>values.push(v),onHold(){}});
  f.render('SliderInput')[0].props.onLayout({nativeEvent:{layout:{width:228}}});const h=f.pan();
  h.onPanResponderGrant({nativeEvent:{locationX:54}});h.onPanResponderRelease({}, {dx,dy});assert.deepEqual(values,[.7]);
 }
 const values=[],f=fixture('stickers/WidgetCard.tsx',{emoji:'❤️',disabled:false,onValue:v=>values.push(v),onHold(){}});
 f.render('SliderInput')[0].props.onLayout({nativeEvent:{layout:{width:228}}});const h=f.pan();
 for(const state of [{dx:0,dy:0},{dx:1,dy:70}]){h.onPanResponderGrant({nativeEvent:{locationX:80}});h.onPanResponderRelease({},state);}
 assert.deepEqual(values,[]);
 h.onPanResponderGrant({nativeEvent:{locationX:80}});f.p.disabled=true;f.render('SliderInput');h.onPanResponderRelease({}, {dx:90,dy:0});assert.deepEqual(values,[]);
});
test('passive reaction meter preserves the actual selected position and clamps to its track',()=>{
 const f=fixture('stickers/WidgetCard.tsx',{emoji:'❤️',value:.75,tone:'paper'});
 const tree=f.render('ReactionMeter'),emoji=tree.find(n=>n.props?.children==='❤️');assert.equal(emoji.props.style.left,'75%');
 f.p.value=2;assert.equal(f.render('ReactionMeter').find(n=>n.props?.children==='❤️').props.style.left,'100%');
});
test('live preview tracks edits and matches the actual submitted content without publishing placeholders',()=>{
 const f=fixture();
 const preview=()=>f.render().find(n=>n.type==='StickerPreview').props.content;
 assert.equal(preview().label,'Hangisini seçerdin?');
 f.find('Etkileşimli sticker ekle').onPress();assert.equal(f.done.length,0);
 f.find('Sticker başlığı').onChangeText('Bugün hangisi?');
 f.find('1. seçenek').onChangeText('Deniz');f.find('2. seçenek').onChangeText('Orman');
 f.find('Sticker teması dark').onPress();
 const shown=preview();f.find('Etkileşimli sticker ekle').onPress();assert.deepEqual(f.done[0],shown);
 const slider=fixture(undefined,{kind:'slider'});slider.find('Kaydırıcı emojisi').onChangeText('yanlış');
 assert.equal(slider.render().find(n=>n.type==='StickerPreview').props.content.emoji,'❤️');
 slider.find('Etkileşimli sticker ekle').onPress();assert.equal(slider.done.length,0);
});
