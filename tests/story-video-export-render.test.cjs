const test=require('node:test'),assert=require('node:assert/strict');
const {createEditorRenderer}=require('./helpers/story-editor-render.cjs');
const layers=[{id:'t',type:'text',text:'Duyona 🌿',fontFamily:'Roboto',fontSize:90,color:'#B55239',shadow:true,x:120,y:240,width:600,height:200,scale:1.4,rotation:.5},{id:'d',type:'drawing',x:0,y:0,width:18,height:1920,strokeWidth:18,size:{width:1080,height:1920},points:[[10,20],[100,200]],color:'#fff'}];
test('video overlay capture uses actual shared text/drawing renderer and waits for fonts plus every visible layer layout',async()=>{
  const h=createEditorRenderer();let release;h.setFontGate(new Promise(r=>release=r));const completed=[],errors=[];h.mountVideoOverlay({spec:{layers,width:1080,height:1920},complete:u=>completed.push(u),fail:e=>errors.push(e)});await h.settle();assert.equal(h.views.length,0);release();await h.settle();assert.equal(h.calls.exports.length,0);
  const text=h.views.find(v=>v.type==='Text'&&v.props.children==='Duyona 🌿');assert.equal(text.props.style.fontSize,30);assert.equal(text.props.style.color,'#B55239');assert.ok(h.views.some(v=>v.type==='Polyline'&&v.props.strokeWidth===18));
  const layoutViews=h.views.filter(v=>v.props.onLayout);assert.equal(layoutViews.length,3);layoutViews[0].props.onLayout();layoutViews[1].props.onLayout();await h.settle();assert.equal(h.calls.exports.length,0);layoutViews[2].props.onLayout();await h.settle();assert.deepEqual(h.calls.exports[0],{width:1080,height:1920,format:'png',result:'tmpfile'});assert.equal(completed.length,1);assert.equal(errors.length,0);h.unmount();
});
test('video overlay native capture errors fail the job and do not return a successful texture URI',async()=>{
  const h=createEditorRenderer(),errors=[],completed=[];let reject;h.setCaptureGate(new Promise((_,r)=>{reject=r;}));h.mountVideoOverlay({spec:{layers,width:1080,height:1920},complete:u=>completed.push(u),fail:e=>errors.push(e)});await h.settle();h.views.forEach(v=>v.props.onLayout?.());await h.settle();reject(Error('native capture failed'));await h.settle();assert.equal(completed.length,0);assert.match(errors[0].message,/native capture failed/);h.unmount();
});
