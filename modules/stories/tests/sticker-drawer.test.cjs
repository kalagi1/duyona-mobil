/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
function fixture(file='StickerTool.tsx'){
 let cursor=0,pan;const hooks=[],done=[];
 const react={useRef:value=>{const i=cursor++;return hooks[i]??(hooks[i]={current:value});},useState:value=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof value==='function'?value():value;return[hooks[i],value=>{hooks[i]=typeof value==='function'?value(hooks[i]):value;}];},useEffect:()=>{}};
 const jsx=(type,props)=>({type,props});const deps={'../ui/StoryUserAvatar':{__esModule:true,default:'Avatar'},'../feedback/haptics':{storyHaptic(){}},'./StickerPreview':{__esModule:true,default:'StickerPreview'},'./stickerStudio':load('editor/stickerStudio.ts'),'../ui/StoryIcon':{__esModule:true,default:'Icon'},'../config':load('config.ts'),react,'react/jsx-runtime':{jsx,jsxs:jsx},'@expo/vector-icons':{Ionicons:'Icon'},'react-native-safe-area-context':{useSafeAreaInsets:()=>({bottom:34})},'react-native':{ActivityIndicator:'Spinner',Animated:{Value:class{setValue(){}},View:'View',spring:()=>({start(){}})},FlatList:'List',ScrollView:'ScrollView',Keyboard:{dismiss(){}},KeyboardAvoidingView:'KeyboardAvoidingView',PanResponder:{create:config=>{pan=config;return{panHandlers:{}};}},Platform:{OS:'ios'},Pressable:'Button',StyleSheet:{create:x=>x,absoluteFill:{}},Text:'Text',TextInput:'Input',View:'View'},'./tools':load('editor/tools.ts'),'../stickers/widgets':load('stickers/widgets.ts'),'./WidgetForm':{__esModule:true,default:()=>null},'../stickers/search':{searchStickers:async()=>{throw Error('Unexpected search in render test');}}};
 const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../editor',file),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{if(!(name in deps))throw Error(name);return deps[name];},m,m.exports);
 const props={onDone:content=>done.push(content),onCancel(){},onOpen:()=>done.push('open'),disabled:false};
 function flatten(n){if(Array.isArray(n))return n.flatMap(flatten);if(!n||typeof n!=='object')return[];return[n,...flatten(n.props?.children)];}
 function render(){cursor=0;return flatten(m.exports.default(props));}
 function find(label){const node=render().find(n=>n.props?.accessibilityLabel===label);assert.ok(node,label);return node;}
 return{props,render,find,done,pan:()=>pan};
}
test('drawer offers real person/location/link/keyboard modes with no GIF or fixed emoji grid',()=>{
 const f=fixture();const labels=f.render().map(n=>n.props?.accessibilityLabel).filter(Boolean);
 for(const label of ['Konum ekle','Kişi etiketle','Bağlantı ekle','Klavyeden emoji ekle'])assert.ok(labels.includes(label));
 assert.ok(!labels.some(v=>/gif/i.test(v)));assert.ok(!f.render().some(n=>n.type==='List'));
 f.find('Klavyeden emoji ekle').props.onPress();f.find('Emoji klavyesi').props.onChangeText('🧑🏿‍🚀');f.find('Emoji klavyesi').props.onSubmitEditing();assert.deepEqual(f.done,[{kind:'emoji',value:'🧑🏿‍🚀'}]);
});
test('link input validates the actual destination before inserting a sticker',()=>{
 const f=fixture();f.find('Bağlantı ekle').props.onPress();f.find('Bağlantı adresi').props.onChangeText('duyona.com');
 assert.equal(f.render().find(n=>n.type==='StickerPreview').props.content.label,'duyona.com');
 f.find('Bağlantı yazısı').props.onChangeText('Duyona');
 const button=f.render().find(n=>n.type==='Button'&&n.props.children?.props?.children==='Ekle');button.props.onPress();assert.deepEqual(f.done,[{kind:'link',url:'https://duyona.com/',label:'Duyona'}]);
});
test('bottom handle accepts upward swipe or tap, ignores sideways/down gestures and honors disabled state',()=>{
 const f=fixture('StickerTrayHandle.tsx');f.render();const h=f.pan();h.onPanResponderRelease({}, {dx:0,dy:-45});h.onPanResponderRelease({}, {dx:0,dy:0});h.onPanResponderRelease({}, {dx:55,dy:-5});h.onPanResponderRelease({}, {dx:0,dy:45});assert.deepEqual(f.done,['open','open']);
 const g=fixture('StickerTrayHandle.tsx');g.props.disabled=true;g.render();assert.equal(g.pan().onStartShouldSetPanResponder(),false);g.pan().onPanResponderRelease({}, {dx:0,dy:-70});assert.deepEqual(g.done,[]);
});
test('catalog search filters locally, recovers on clear and does not mix widget edit drafts',()=>{
 const f=fixture();f.find('Çıkartma türü ara').props.onChangeText('ANKET');
 assert.ok(f.find('Anket ekle'));assert.ok(!f.render().some(n=>n.props?.accessibilityLabel==='Konum ekle'));
 f.find('Çıkartma türü ara').props.onChangeText('olmayan');assert.ok(!f.render().some(n=>n.props?.accessibilityLabel==='Anket ekle'));
 f.find('Çıkartma aramasını temizle').props.onPress();assert.ok(f.find('Konum ekle'));
 const edit=fixture();edit.props.initial={kind:'poll',label:'Eski soru',tone:'brand',options:[{id:'a',label:'A'},{id:'b',label:'B'}]};
 edit.render();edit.find('Çıkartmalara dön').props.onPress();edit.find('Soru kutusu ekle').props.onPress();
 const form=edit.render().find(n=>typeof n.type==='function'&&n.props?.kind==='question');assert.equal(form.props.initial,undefined);
});
test('editing an existing chain retains its source Story rather than creating a new chain',()=>{
 const f=fixture();f.props.initial={kind:'chain',label:'Güzel bir an',sourceStoryId:42};
 assert.ok(!f.render().some(n=>n.props?.accessibilityLabel==='Zincir konusu'));
 f.find('Zinciri Story’ye ekle').props.onPress();assert.deepEqual(f.done,[f.props.initial]);
});
