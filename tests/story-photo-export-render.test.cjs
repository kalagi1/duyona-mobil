const test=require('node:test'),assert=require('node:assert/strict');
const {createEditorRenderer}=require('./helpers/story-editor-render.cjs');
async function setup({blur=false,hidden=false}={}){
  const {adaptPhotoExport}=await import('../modules/stories/export/adapter.js');
  const h=createEditorRenderer(),doc=JSON.parse(JSON.stringify(h.state.document));doc.backgroundBlur=blur;doc.media.visible=!hidden;
  doc.layers=[{id:'text',type:'text',text:'İyi ki 🌿',fontFamily:'Roboto',fontSize:72,x:120,y:240,width:650,height:190,rotation:.4,scale:1.3,zIndex:4,visible:true,shadow:true},{id:'ink',type:'drawing',points:[[10,20],[90,100]],strokeWidth:12,size:{width:1080,height:1920},x:0,y:0,width:12,height:1920,zIndex:5,visible:true},{id:'hidden',type:'sticker',visible:false,text:'hidden'}];
  const completed=[],errors=[],job={spec:adaptPhotoExport(doc),complete:uri=>completed.push(uri),fail:error=>errors.push(error)};
  return{h,job,completed,errors};
}
function layouts(h){for(const v of h.views)v.props.onLayout?.({nativeEvent:{layout:{width:360,height:640}}});}
function images(h){return h.views.filter(v=>v.type==='Image'&&v.props.onLoad);}
test('actual export JSX waits for fonts, decoded main/background images and every layer layout before native captureRef',async()=>{
  const {h,job,completed,errors}=await setup({blur:true});let fontsReady;h.setFontGate(new Promise(r=>fontsReady=r));h.mountPhotoExport(job);await h.settle();assert.equal(h.calls.exports.length,0);assert.equal(h.views.length,0);
  fontsReady();await h.settle();assert.ok(h.calls.decoded.at(-1).options.maxWidth>0);layouts(h);await h.settle();assert.equal(h.calls.exports.length,0);
  const loads=images(h);assert.equal(loads.length,2);loads[0].props.onLoad();await h.settle();assert.equal(h.calls.exports.length,0);loads[1].props.onLoad();await h.settle();
  assert.equal(h.calls.exports.length,1);assert.deepEqual(h.calls.exports[0],{width:1080,height:1920,format:'jpg',quality:.96,result:'tmpfile'});assert.equal(completed[0],'file:///native/photo-export.jpg');assert.equal(errors.length,0);
  layouts(h);loads.forEach(v=>v.props.onLoad());await h.settle();assert.equal(h.calls.exports.length,1);h.unmount();
});
test('actual export JSX renders shared text/sticker/drawing styles and omits hidden layers',async()=>{
  const {h,job}=await setup();h.mountPhotoExport(job);await h.settle();
  const text=h.views.find(v=>v.type==='Text'&&v.props.children==='İyi ki 🌿');assert.equal(text.props.style.fontSize,24);assert.ok(Math.abs(text.props.style.textShadowRadius-5/3)<1e-9);
  assert.ok(h.views.some(v=>v.type==='Polyline'&&v.props.strokeWidth===12&&v.props.points==='10,20 90,100'));
  assert.ok(!h.views.some(v=>v.type==='Text'&&v.props.children==='hidden'));
  const frame=h.views.find(v=>v.props.style?.left===40&&v.props.style?.top===80);assert.deepEqual(frame.props.style.transform,[{scale:1.3},{rotate:'0.4rad'}]);h.unmount();
});
test('hidden source does not block PNG rendering and source load errors reach the export job',async()=>{
  const {h,job,completed}=await setup({hidden:true});job.spec.document.background='transparent';job.spec.output.format='png';h.mountPhotoExport(job);await h.settle();layouts(h);await h.settle();assert.equal(completed[0],'file:///native/photo-export.png');h.unmount();
  const other=await setup();other.h.mountPhotoExport(other.job);await other.h.settle();images(other.h)[0].props.onError({error:'source missing'});assert.match(other.errors[0].message,/çözümlenemedi/);assert.equal(other.completed.length,0);other.h.unmount();
});
test('native capture returning after unmount is handed back to the bridge for cleanup; decoded image references release',async()=>{
  const {h,job,completed}=await setup();let release;h.setCaptureGate(new Promise(r=>release=r));h.mountPhotoExport(job);await h.settle();layouts(h);images(h).forEach(v=>v.props.onLoad());await h.settle();assert.equal(h.calls.exports.length,1);h.unmount();release();await new Promise(r=>setImmediate(r));assert.equal(completed[0],'file:///native/photo-export.jpg');assert.ok(h.calls.released>=1);
});
