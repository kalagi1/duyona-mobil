/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
function fixture({search}={}){
 let cursor=0;const hooks=[],alerts=[],done=[],cancelled=[],dismissed=[],layoutEffects=[];
 const react={useRef:value=>{const i=cursor++;return hooks[i]??(hooks[i]={current:value});},useState:value=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof value==='function'?value():value;return[hooks[i],value=>{hooks[i]=typeof value==='function'?value(hooks[i]):value;}];},useEffect(){},useLayoutEffect:fn=>layoutEffects.push(fn)};
 const jsx=(type,props)=>({type,props});const rn={Alert:{alert:(...args)=>alerts.push(args)},Keyboard:{dismiss:()=>dismissed.push(true)},StyleSheet:{create:x=>x,absoluteFill:{}},Platform:{OS:'ios'},BackHandler:{addEventListener:()=>({remove(){}})}};
 for(const name of ['ActivityIndicator','FlatList','KeyboardAvoidingView','Pressable','ScrollView','Text','TextInput','View'])rn[name]=name;
 const deps={'../ui/StoryUserAvatar':{__esModule:true,default:'Avatar'},'../ui/StoryIcon':{__esModule:true,default:'Icon'},'../config':load('config.ts'),react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'expo-image':{Image:'Image'},'expo-linear-gradient':{LinearGradient:'Gradient'},'@expo/vector-icons':{Ionicons:'Icon'},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:47,bottom:34})},'./ColorPalette':{__esModule:true,default:'ColorPalette'},'./tools':load('editor/tools.ts'),'./fonts':{fontStyle:()=>({})},'./SceneObject':{ObjectContent:'ObjectContent'},'./mentions':load('editor/mentions.ts'),'../stickers/mentionUsers':{searchMentionUsers:search|| (async()=>{throw Error('Unexpected network');})}};
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../editor/TextTool.tsx'),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{if(!(name in deps))throw Error(name);return deps[name];},m,m.exports);
 const props={initial:{...load('editor/tools.ts').newText(),text:'Özgün metin',transform:{x:.3,y:.4,scale:1.4,rotation:.1}},width:390,top:55,onDone:v=>done.push(v),onCancel:()=>cancelled.push(true)};
 function flatten(n){if(Array.isArray(n))return n.flatMap(flatten);if(!n||typeof n!=='object')return[];return[n,...flatten(n.props?.children)];}
 function render(){cursor=0;const tree=flatten(m.exports.default(props));layoutEffects.splice(0).forEach(fn=>fn());return tree;}
 function find(label){const node=render().find(n=>n.props?.accessibilityLabel===label);assert.ok(node,label);return node.props;}
 return{props,find,render,alerts,done,cancelled,dismissed};
}
test('multiline text keeps native caret ownership, newline input and existing layer identity',()=>{
 const f=fixture(),input=f.find('Story metni');assert.equal(input.multiline,true);assert.equal(input.submitBehavior,'newline');assert.equal(input.scrollEnabled,false);assert.equal(input.allowFontScaling,false);assert.ok(!('selection'in input));
 input.onChangeText('Birinci satır\nİkinci satır\n  ');f.find('Metni tamamla').onPress();
 assert.equal(f.done[0].text,'Birinci satır\nİkinci satır\n  ');assert.equal(f.done[0].id,f.props.initial.id);assert.deepEqual(f.done[0].transform,f.props.initial.transform);
});
test('background color can be picked while text remains editable on the same canvas',()=>{
 const f=fixture(),colors=[];
 f.props.canvasColor='#102421';f.props.onCanvasColor=color=>colors.push(color);
 f.find('Story arka plan rengini seç').onPress();
 assert.equal(f.find('Arka plan rengini seç').accessibilityState.selected,true);
 const picker=f.render().find(node=>node.type==='ColorPalette');
 assert.equal(picker.props.color,'#102421');picker.props.onColor('#AABBCC');
 assert.deepEqual(colors,['#AABBCC']);
 assert.equal(f.find('Story metni').value,'Özgün metin');
 f.find('Yazı rengini seç').onPress();
 f.render().find(node=>node.type==='ColorPalette').props.onColor('#123456');
 f.find('Metni tamamla').onPress();assert.equal(f.done[0].color,'#123456');
});
test('closing changed text asks before discard and keeps the draft until explicitly discarded',()=>{
 const f=fixture();f.find('Story metni').onChangeText('Yeni\nmetin');f.find('Metni iptal et').onPress();
 assert.equal(f.cancelled.length,0);assert.equal(f.alerts.length,1);assert.equal(f.find('Story metni').value,'Yeni\nmetin');
 const buttons=f.alerts[0][2];assert.equal(buttons.find(b=>b.style==='cancel').text,'Devam et');buttons.find(b=>b.style==='destructive').onPress();assert.equal(f.cancelled.length,1);assert.equal(f.dismissed.length,1);
 const untouched=fixture();untouched.find('Metni iptal et').onPress();assert.equal(untouched.alerts.length,0);assert.equal(untouched.cancelled.length,1);
});
test('at-sign mode appears without forcing a controlled selection onto native TextInput',()=>{
 const f=fixture();f.find('Story metni').onChangeText('Merhaba\n@');
 const tree=f.render();assert.ok(tree.some(n=>n.props?.children==='Kişi etiketle'));assert.ok(!('selection'in f.find('Story metni')));
});

test('typing a plain @username and finishing saves a linked mention even without selecting a suggestion',async()=>{
 const f=fixture({search:async()=>[{id:'42',username:'deniz',name:'Deniz'}]});
 f.find('Story metni').onChangeText('Merhaba @deniz');f.find('Metni tamamla').onPress();
 assert.equal(f.find('Metni tamamla').disabled,true);assert.equal(f.find('Story metni').editable,false);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.done.length,1);assert.equal(f.done[0].text,'Merhaba @deniz');
 assert.deepEqual(f.done[0].mentions,[{start:8,end:14,username:'deniz',userId:'42'}]);
});
test('unresolved typed mentions remain editable and do not silently publish unlinked text',async()=>{
 const f=fixture({search:async()=>[{id:'5',username:'denizli'}]});
 f.find('Story metni').onChangeText('@deniz');f.find('Metni tamamla').onPress();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.done.length,0);assert.equal(f.find('Story metni').editable,true);
 assert.ok(f.render().some(n=>typeof n.props?.children==='string'&&n.props.children.includes('@deniz bulunamadı')));
});
