/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { load } = require('./runtime.cjs');
function component(file) {
  let responder;
  const element = name => function NativeBoundary({ children }) { return React.createElement(name, {}, children); };
  const rn = { View: element('div'), Text: element('span'), Platform: { OS: 'ios' }, StyleSheet: { absoluteFill: {} }, AppState: { addEventListener: () => ({ remove() {} }) }, PanResponder: { create: handlers => { responder = handlers; return { panHandlers: {} }; } } };
  const deps = { '../ui/StoryIcon': { __esModule:true, default:element('svg') }, '../feedback/haptics': { storyHaptic() {} },   '../collage/creative/model': load('collage/creative/model.ts'), '../collage/creative/PhotoCard': { __esModule: true, default: element('div') }, react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn, 'expo-image': { Image: element('img') }, './fonts': { fontStyle: () => ({}) }, './ObjectFrame': { __esModule: true, default: element('div') }, './tools': load('editor/tools.ts'), '../stickers/widgets': load('stickers/widgets.ts'), '../stickers/WidgetCard': { __esModule: true, default: element('div') }, './mentions': load('editor/mentions.ts'), './objectGesture': load('editor/objectGesture.ts'), './geometry': load('editor/geometry.ts'), '../collage/placement': load('collage/placement.ts'), 'react-native-svg': { __esModule: true, default: element('svg'), Defs: element('defs'), Mask: props => React.createElement('mask', { id: props.id }, props.children), Rect: element('rect'), Path: props => React.createElement('path', { d: props.d, stroke: props.stroke, mask: props.mask }) } };
  deps['../collage/creative/PhotoCard'] = { __esModule: true, default: element('div') };
  deps['../collage/creative/model'] = load('collage/creative/model.ts');
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../editor/', file), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const m = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name => { if (!(name in deps)) throw Error(name); return deps[name]; }, m, m.exports);
  return { ...m.exports, handlers: () => responder };
}
const event = (...points) => ({ nativeEvent: { touches: points.map(([x,y], identifier) => ({ pageX:x, pageY:y, locationX:x, locationY:y, identifier })) } });
test('photos stay frameless and taps cycle corners without opening an editor', async () => {
  const { photoLayer, cyclePhotoCorners, frameInsets } = load('collage/creative/model.ts');
  const layer = photoLayer({ kind: 'photo', id: 'asset', uri: 'file:///photo.jpg', width: 400, height: 300 }, 'photo');
  const c = component('SceneObject.tsx'), saved = [], edits = [];
  renderToStaticMarkup(React.createElement(c.default, { layer, width: 400, height: 720, canvasTop: 0, onSelect() {}, onCommit: value => saved.push(value), onEdit: () => edits.push(true), onDelete() {}, onDrag() {}, onError() {} }));
  const h = c.handlers();
  assert.equal(layer.content.color, '#FFFFFF');
  assert.equal(layer.content.frame, 'plain');
  assert.equal(layer.content.thickness, 0);
  h.onPanResponderGrant(event([100, 200])); h.onPanResponderRelease();
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(saved[0].content.frame, 'plain');
  assert.equal(saved[0].content.cornerRadius, .08);
  assert.deepEqual(cyclePhotoCorners(cyclePhotoCorners(cyclePhotoCorners(saved[0]))), layer);
  const square = frameInsets(layer.content, 200, 300);
  const rounded = frameInsets(saved[0].content, 200, 300);
  assert.equal(square.top, 0);
  assert.ok(rounded.radius > square.radius);
  assert.deepEqual({ ...rounded, radius: square.radius }, square);
  h.onPanResponderGrant(event([100, 200]));
  h.onPanResponderStart(event([100, 200], [120, 200])); h.onPanResponderRelease();
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(saved.length, 1);
  h.onPanResponderGrant(event([100, 200])); h.onPanResponderRelease();
  h.onPanResponderGrant(event([100, 200])); h.onPanResponderRelease();
  assert.equal(edits.length, 0);
  assert.equal(saved.length, 3);
  h.onPanResponderGrant(event([100, 200]));
  await new Promise(resolve => setTimeout(resolve, 480));
  h.onPanResponderRelease();
  assert.equal(edits.length, 0);
  assert.equal(saved.length, 3);
});
test('native object responder commits pinch once, selects on tap and edits only on double tap', () => {
  const c = component('SceneObject.tsx'), saved = [], edits = [], deleted = [];
  const layer = load('editor/tools.ts').newSticker({ kind: 'emoji', value: '✨' });
  renderToStaticMarkup(React.createElement(c.default, { layer, width: 400, height: 720, canvasTop: 0, onSelect() {}, onCommit: v => saved.push(v), onEdit: () => edits.push(true), onDelete: () => deleted.push(true), onDrag() {}, onError() {} }));
  const h = c.handlers(); h.onPanResponderGrant(event([100,200], [200,200])); h.onPanResponderMove(event([150,100], [150,300])); h.onPanResponderRelease();
  assert.equal(saved.length, 1); assert.equal(saved[0].transform.scale, 2); assert.equal(saved[0].transform.rotation, Math.PI / 2); assert.equal(edits.length, 0);
  h.onPanResponderGrant(event([100,200])); h.onPanResponderRelease(); assert.equal(edits.length, 0);
  h.onPanResponderGrant(event([100,200])); h.onPanResponderRelease(); assert.equal(edits.length, 1);
  h.onPanResponderGrant(event([100,200])); h.onPanResponderMove(event([200,679])); h.onPanResponderRelease(); assert.equal(deleted.length, 1);
  h.onPanResponderGrant(event([100,200])); h.onPanResponderMove(event([200,679])); h.onPanResponderTerminate(); assert.equal(deleted.length, 1); assert.equal(saved.length, 2);
});
test('eraser mask affects earlier ink but never the stroke painted after erasing', () => {
  const c = component('DrawingPlane.tsx');
  const brush = { id: 'first', kind: 'stroke', tool: 'brush', color: '#fff', width: .01, points: [{ x:.2,y:.3 }] };
  const markup = renderToStaticMarkup(React.createElement(c.Drawing, { strokes: [brush, { ...brush, id:'eraser', tool:'eraser' }, { ...brush, id:'last' }] }));
  assert.match(markup, /<mask id="ink-first">.*stroke="black"/);
  const last = markup.split('<mask id="ink-last">')[1].split('</mask>')[0]; assert.doesNotMatch(last, /stroke="black"/);
  assert.match(markup, /mask="url\(#ink-first\)"/); assert.match(markup, /mask="url\(#ink-last\)"/);
});

test('semantic tap changes design, long hold edits, and a drag never cycles the design',async()=>{
 const c=component('SceneObject.tsx'),saved=[],edits=[];
 const layer=load('editor/tools.ts').newSticker({kind:'location',placeId:'1',label:'İstanbul',latitude:41,longitude:29});
 renderToStaticMarkup(React.createElement(c.default,{layer,width:390,height:693,canvasTop:0,selected:true,onSelect(){},onCommit:v=>saved.push(v),onEdit:()=>edits.push(true),onDelete(){},onDrag(){},onError(){}}));
 const h=c.handlers();h.onPanResponderGrant(event([100,200]));h.onPanResponderRelease();await new Promise(resolve=>setTimeout(resolve,300));assert.equal(saved[0].appearance,'clear');assert.equal(edits.length,0);
 h.onPanResponderGrant(event([100,200]));await new Promise(resolve=>setTimeout(resolve,480));h.onPanResponderRelease();assert.equal(edits.length,1);assert.equal(saved.length,1);
 h.onPanResponderGrant(event([100,200]));h.onPanResponderMove(event([140,250]));await new Promise(resolve=>setTimeout(resolve,480));h.onPanResponderRelease();assert.equal(edits.length,1);assert.equal(saved.at(-1).appearance,'paper');assert.notDeepEqual(saved.at(-1).transform,layer.transform);
});

test('background and collage ignore single-finger movement; lifting one finger stops transforms', () => {
  for (const cell of [false,true]) {
    const c=component('TransformSurface.tsx'),saved=[],taps=[],selected=[],busy=[];
    const value={x:.5,y:.5,scale:1,rotation:0};
    renderToStaticMarkup(React.createElement(c.default,{asset:{width:400,height:720},width:400,height:720,value,cell,selected:false,disabled:false,onSelect:()=>selected.push(true),onBusy:v=>busy.push(v),onCommit:v=>saved.push(v),onTap:()=>taps.push(true)}));
    const h=c.handlers();
    h.onPanResponderGrant(event([100,200]));h.onPanResponderMove(event([200,300]));h.onPanResponderRelease();
    assert.equal(saved.length,0);assert.equal(taps.length,0);assert.equal(selected.length,0);assert.equal(busy.length,0);
    h.onPanResponderGrant(event([100,200]));h.onPanResponderRelease();assert.equal(taps.length,1);
    h.onPanResponderGrant(event([100,200],[200,200]));h.onPanResponderMove(event([80,200],[220,200]));
    h.onPanResponderMove(event([220,200]));h.onPanResponderMove(event([380,600]));h.onPanResponderRelease();
    assert.equal(saved.length,1);assert.equal(saved[0].scale,1.4);assert.equal(taps.length,1);
  }
});

test('viewer inline mention targets retain independent user IDs and pause callbacks',()=>{
 const c=component('SceneObject.tsx'),opened=[],held=[];
 const layer={...load('editor/tools.ts').newText(),text:'@deniz\n@sena',mentions:[{start:0,end:6,userId:'2',username:'deniz'},{start:7,end:12,userId:'3',username:'sena'}]};
 const rendered=c.ObjectContent({layer,width:390,height:693,invisible:true,onMention:m=>opened.push(m.userId),onHold:v=>held.push(v)});
 const links=[]; function visit(node){ React.Children.forEach(node,child=>{ if(!React.isValidElement(child))return; if(child.props.onPress)links.push(child); visit(child.props.children); }); } visit(rendered.props.children);
 assert.equal(links.length,2);links[0].props.onPressIn();links[0].props.onPress();links[0].props.onPressOut();links[1].props.onPress();
 assert.deepEqual(opened,['2','3']);assert.deepEqual(held,[true,false]);
 assert.equal(rendered.props.style.at(-1).opacity,0);
});


test('object drag snaps its committed transform and only notifies parent on guide/trash changes',()=>{
 const c=component('SceneObject.tsx'),saved=[],guides=[],drag=[];
 const layer={...load('editor/tools.ts').newText(),text:'Independent',transform:{x:.3,y:.3,scale:1,rotation:0}};
 renderToStaticMarkup(React.createElement(c.default,{layer,width:400,height:720,canvasTop:20,canvasLeft:10,onSelect(){},onCommit:v=>saved.push(v),onEdit(){throw Error('drag edited');},onDelete(){throw Error('drag deleted');},onDrag:(...v)=>drag.push(v),onGuides:v=>guides.push(v),onError(){}}));
 const h=c.handlers();h.onPanResponderGrant(event([100,100]));h.onPanResponderMove(event([179,243]));
 assert.deepEqual(guides.at(-1),{x:true,y:true});const reports=drag.length;
 h.onPanResponderMove(event([180,244]));assert.equal(drag.length,reports);
 h.onPanResponderRelease();assert.equal(saved[0].transform.x,.5);assert.equal(saved[0].transform.y,.5);assert.deepEqual(guides.at(-1),{x:false,y:false});
});
test('bottom edge misses do not delete, trash hover cancels on termination, and a pinch never deletes',()=>{
 const c=component('SceneObject.tsx'),saved=[],deleted=[];
 const layer=load('editor/tools.ts').newSticker({kind:'emoji',value:'✨'});
 renderToStaticMarkup(React.createElement(c.default,{layer,width:400,height:720,canvasTop:20,canvasLeft:10,onSelect(){},onCommit:v=>saved.push(v),onEdit(){},onDelete:()=>deleted.push(true),onDrag(){},onError(){}}));const h=c.handlers();
 h.onPanResponderGrant(event([100,200]));h.onPanResponderMove(event([35,699]));h.onPanResponderRelease();assert.equal(deleted.length,0);
 h.onPanResponderGrant(event([100,200]));h.onPanResponderMove(event([210,699]));h.onPanResponderTerminate();assert.equal(deleted.length,0);
 h.onPanResponderGrant(event([100,200],[200,200]));h.onPanResponderMove(event([160,699],[260,699]));h.onPanResponderMove(event([210,699]));h.onPanResponderRelease();assert.equal(deleted.length,0);
 h.onPanResponderGrant(event([100,200]));h.onPanResponderMove(event([210,699]));h.onPanResponderRelease();assert.equal(deleted.length,1);assert.equal(saved.length,3);
});
test('semantic double tap opens edit without restyling; a second tap that becomes a drag never edits',async()=>{
 const c=component('SceneObject.tsx'),saved=[],edits=[];
 const layer=load('editor/tools.ts').newSticker({kind:'link',url:'https://duyona.com/',label:'Duyona'});
 renderToStaticMarkup(React.createElement(c.default,{layer,width:400,height:720,canvasTop:0,onSelect(){},onCommit:v=>saved.push(v),onEdit:()=>edits.push(true),onDelete(){},onDrag(){},onError(){}}));const h=c.handlers();
 h.onPanResponderGrant(event([100,200]));h.onPanResponderRelease();h.onPanResponderGrant(event([101,200]));h.onPanResponderRelease();await new Promise(r=>setTimeout(r,300));assert.equal(edits.length,1);assert.equal(saved.length,0);
 h.onPanResponderGrant(event([100,200]));h.onPanResponderRelease();h.onPanResponderGrant(event([100,200]));h.onPanResponderMove(event([130,230]));h.onPanResponderRelease();await new Promise(r=>setTimeout(r,300));assert.equal(edits.length,1);assert.equal(saved.length,1);assert.equal(saved[0].appearance,'paper');
});

test('music sticker renders the selected title and artist in all four appearances on the shared export scene',()=>{
 const c=component('SceneObject.tsx'),tools=load('editor/tools.ts');
 let layer=tools.newSticker({kind:'music',trackId:'audio-real',label:'Kendi Kaydım',artist:'Duyona'});
 for(let i=0;i<4;i++){
  const markup=renderToStaticMarkup(React.createElement(c.ObjectContent,{layer,width:1080,height:1920}));
  assert.match(markup,/Kendi Kaydım/);assert.match(markup,/Duyona/);
  layer=tools.cycleStickerAppearance(layer);
 }
 assert.equal(layer.appearance,'paper');
});
