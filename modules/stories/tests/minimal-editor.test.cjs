/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
function editor(){
 let cursor=0;const hooks=[];
 const react={useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{hooks[i]=typeof v==='function'?v(hooks[i]):v;}];},useRef:v=>{const i=cursor++;return hooks[i]??(hooks[i]={current:v});},useCallback:f=>f,useEffect(){}};
 const jsx=(type,props)=>({type,props}),rn={StyleSheet:{create:v=>v,absoluteFill:{}},useWindowDimensions:()=>({width:390,height:844})};
 for(const n of ['View','Text','Pressable','ScrollView','ActivityIndicator'])rn[n]=n;
 const deps={react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:30,bottom:30})},'./history':load('editor/history.ts'),'./objectGesture':load('editor/objectGesture.ts'),'./animation':load('editor/animation.ts'),'../config':load('config.ts'),'../audio/model':load('audio/model.ts'),'../filters/model':load('filters/model.ts'),'../collage/creative/model':load('collage/creative/model.ts'),'../filters/NativePreview':{filtersAvailable:()=>true},'../export/ExportControl':{__esModule:true,default:'ExportControl',useStoryExport:()=>({busy:false,state:null})},'../publish/ShareControls':{__esModule:true,default:'ShareControls',useStoryPublication:()=>({busy:false})}};
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../editor/EditorScreen.tsx'),'utf8')+'\nexport {EditorWorkspace};',{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 const m={exports:{}};
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>deps[name]||{__esModule:true,default:name},m,m.exports);
 const composition=load('core/composition.ts').createComposition('scene',{kind:'single',asset:{kind:'photo',id:'photo',uri:'file:///photo.jpg',width:1080,height:1920},transform:{x:.5,y:.5,scale:1,rotation:0},muted:false});
 const props={session:{id:'session',ownerId:12,composition}};
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 function render(){cursor=0;return flat(m.exports.EditorWorkspace(props));}
 function button(label){const node=render().find(n=>n.props?.accessibilityLabel===label||n.props?.label===label);assert.ok(node,label);return node.props;}
 return{render,button,composition};
}
test('editor exposes all tools in a vertical rail on the right',()=>{
 const f=editor();
 for(const label of ['Metin ekle','Çıkartma ekle','Müzik ve ses ekle veya düzenle'])assert.ok(f.button(label));
 assert.ok(f.button('Çizim yap'));assert.ok(f.button('Galeriye kaydet'));assert.ok(f.button('Tam ekran önizleme'));
 const rail=f.render().find(n=>n.props?.testID==='story-editor-tools');
 assert.ok(!rail.props.horizontal);
 const style=Object.assign({},...rail.props.style);
 assert.ok(style.right>=0);assert.ok(style.height>44);assert.equal(style.width,52);
});
test('clean preview hides editing and publishing controls and returns to the same scene',()=>{
 const f=editor();f.button('Tam ekran önizleme').onPress();
 const tree=f.render();assert.ok(tree.some(n=>n.props?.accessibilityLabel==='Önizlemeyi kapat'));
 assert.ok(!tree.some(n=>n.type==='ShareControls'));
 const canvas=tree.find(n=>n.props?.testID==='story-editor-canvas');assert.ok(canvas);
 const rail=tree.find(n=>n.type==='ScrollView');assert.equal(rail.props.pointerEvents,'none');
 const historySurface=tree.find(n=>n.props?.asset?.id==='photo');assert.ok(historySurface.props.disabled);
 f.button('Önizlemeyi kapat').onPress();
 assert.ok(f.render().some(n=>n.type==='ShareControls'));
 assert.equal(f.render().find(n=>n.props?.asset?.id==='photo').props.asset.uri,'file:///photo.jpg');
});
