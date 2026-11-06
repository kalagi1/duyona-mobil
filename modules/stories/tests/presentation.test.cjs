/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
const {storyFrame,STORY_UI}=load('config.ts');
function component(file,props){
 let cursor=0;const hooks=[];
 const react={useRef:v=>{const i=cursor++;return hooks[i]??(hooks[i]={current:v});},useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],next=>{hooks[i]=typeof next==='function'?next(hooks[i]):next;}];},useEffect(){}};
 const jsx=(type,props)=>({type,props}),rn={StyleSheet:{create:v=>v,absoluteFill:{position:'absolute',top:0,bottom:0,left:0,right:0}}};
 for(const n of ['View','Text','TextInput','Modal','Pressable','ScrollView'])rn[n]=n;
 const deps={'../ui/GridIcon':{__esModule:true,default:'GridIcon'},'../ui/StoryIcon':{__esModule:true,default:'Icon'},'./StoryIcon':{__esModule:true,default:'Icon'},react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:30,bottom:34})},'@expo/vector-icons':{Ionicons:'Icon'},'../config':load('config.ts'),'../collage/draft':load('collage/draft.ts'),'../filters/FilteredPhoto':{__esModule:true,default:'Photo'},'../editor/TransformSurface':{__esModule:true,default:'TransformSurface'},'../export/native':{},'./model':load('filters/model.ts'),'./FilteredPhoto':{__esModule:true,default:'Photo'}};
 deps['../feedback/haptics']={storyHaptic(){}};
 deps['./colors']=load('editor/colors.ts');
 deps['expo-linear-gradient']={LinearGradient:'Gradient'};
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{assert.ok(name in deps,name);return deps[name];},m,m.exports);
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 return {render(name){cursor=0;return flat((name?m.exports[name]:m.exports.default)(props));}};
}
test('custom color picker accepts exact HEX and exposes hue plus saturation controls',()=>{
 const changes=[],props={color:'#FFFFFF',onColor:value=>{props.color=value;changes.push(value);}};
 const c=component('editor/ColorPalette.tsx',props);
 c.render().find(node=>node.props?.accessibilityLabel==='Özel renk seçici').props.onPress();
 const hex=c.render().find(node=>node.props?.accessibilityLabel==='Özel renk HEX kodu');
 hex.props.onChangeText('#12');assert.equal(changes.length,0);
 hex.props.onChangeText('#12ab34');assert.equal(changes.at(-1),'#12AB34');
 const area=c.render().find(node=>node.props?.accessibilityLabel==='Renk doygunluğu ve parlaklığı');
 area.props.onLayout({nativeEvent:{layout:{width:200,height:96}}});
 area.props.onResponderGrant({nativeEvent:{locationX:0,locationY:0}});
 assert.equal(changes.at(-1),'#FFFFFF');
 c.render().find(node=>node.props?.accessibilityLabel==='Renk tonu').props.onAccessibilityAction({nativeEvent:{actionName:'increment'}});
 assert.match(changes.at(-1),/^#[A-F0-9]{6}$/);
});
test('shared color palette offers many shades and keeps RGB through HSV conversion',()=>{
 const {STORY_COLORS,hexToHsv,hsvToHex}=load('editor/colors.ts');
 assert.ok(STORY_COLORS.length>70);
 for(const color of STORY_COLORS){const hsv=hexToHsv(color);assert.equal(hsvToHex(hsv.h,hsv.s,hsv.v),color);}
 assert.equal(hsvToHex(0,1,1),'#FF0000');
 assert.equal(hsvToHex(120,1,1),'#00FF00');
 assert.equal(hsvToHex(240,1,1),'#0000FF');
});
test('shared story frame preserves 9:16 within screen, safe areas and keyboard',()=>{
 for(const [width,height] of [[390,844],[430,932],[360,640],[844,390],[320,568]])for(const keyboard of [0,220]){
  const f=storyFrame(width,height,{top:47,bottom:34},keyboard);
  assert.equal(f.top,47);assert.ok(f.width>=0&&f.height>=0);
  assert.ok(f.left>=0&&f.left+f.width<=width+.001);
  assert.ok(f.top+f.height<=Math.max(47,height-98-keyboard)+.001);
  if(f.height)assert.ok(Math.abs(f.width/f.height-9/16)<.0001);
 }
 const f=storyFrame(390,844,{top:47,bottom:34});assert.equal(f.width,390);assert.equal(f.left,0);
 assert.equal(STORY_UI.frameRadius,24);
});
test('every real grid choice is selectable and exposes its selected and disabled states',()=>{
 const draft=load('collage/draft.ts').emptyLayout(),picked=[];
 const props={draft,disabled:false,onChoose:id=>picked.push(id),onClose(){}};
 const c=component('camera/LayoutOverlay.tsx',props),buttons=()=>c.render('LayoutChoices').filter(n=>n.props?.accessibilityLabel?.includes('fotoğraf,'));
 assert.equal(buttons().length,8);
 const templates=load('collage/draft.ts').cameraTemplates();
 for(const [i,template] of templates.entries()){
  buttons()[i].props.onPress();assert.equal(picked.at(-1),template.id);
  props.draft=load('collage/draft.ts').chooseLayout(props.draft,template.id);
  assert.equal(buttons().filter(n=>n.props.accessibilityState.selected).length,1);
  assert.equal(buttons()[i].props.accessibilityState.selected,true);
 }
 props.disabled=true;assert.ok(buttons().every(n=>n.props.disabled));
});
test('shared action menu dismisses before executing selection and preserves nested menus',()=>{
 const calls=[],props={menu:{title:'Fotoğraf',actions:[{text:'Galeri',selected:true,onPress:()=>calls.push('select')}]},onClose:()=>calls.push('close')};
 const c=component('ui/StoryActionSheet.tsx',props);
 const action=c.render().find(n=>n.props?.accessibilityLabel==='Galeri');
 assert.equal(action.props.accessibilityState.selected,true);action.props.onPress();assert.deepEqual(calls,['close','select']);
 props.disabled=true;assert.equal(c.render().find(n=>n.props?.accessibilityLabel==='Galeri').props.disabled,true);
});
test('inline filter selection wraps in both directions and preserves existing adjustments',()=>{
 const model=load('filters/model.ts'),changes=[],props={value:{...model.ORIGINAL,intensity:.7},onChange:v=>{props.value=v;changes.push(v);},onClose(){}};
 const c=component('filters/FilterControls.tsx',props);
 c.render().find(n=>n.props?.accessibilityLabel==='Önceki filtre').props.onPress();
 assert.equal(changes.at(-1).preset,'B&W');assert.equal(changes.at(-1).intensity,.7);
 const nodes=c.render();assert.ok(!nodes.some(n=>n.type==='Modal'||n.type==='ScrollView'));
 const selector=nodes.find(n=>n.props?.accessibilityRole==='adjustable');
 assert.equal(selector.props.accessibilityValue.text,'B&W');
 selector.props.onAccessibilityAction({nativeEvent:{actionName:'increment'}});
 assert.equal(changes.at(-1).preset,'Natural');assert.equal(changes.at(-1).intensity,.7);
});

test('canvas swipes change filters while vertical and multi-finger gestures do not',()=>{
 const model=load('filters/model.ts'),changes=[],props={value:model.ORIGINAL,onChange:v=>changes.push(v),style:{}};
 const c=component('filters/FilterSwipe.tsx',props);
 const surface=c.render()[0];
 const event=(x,y,count=1)=>({nativeEvent:{pageX:x,pageY:y,touches:Array(count).fill({})}});
 surface.props.onResponderGrant(event(100,100));surface.props.onResponderRelease(event(20,100));
 assert.equal(changes.at(-1).preset,'Warm');
 surface.props.onResponderGrant(event(100,100));surface.props.onResponderRelease(event(180,100));
 assert.equal(changes.at(-1).preset,'B&W');
 surface.props.onResponderGrant(event(100,100));surface.props.onResponderRelease(event(100,200));
 surface.props.onResponderGrant(event(100,100));surface.props.onResponderMove(event(20,100,2));surface.props.onResponderRelease(event(20,100));
 assert.equal(changes.length,2);
});
