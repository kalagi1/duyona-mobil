import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { storySceneLayout, STORY_EXPORT_SIZE } from '../app/src/lib/storyLayout.js';
import { storyCameraUiLayout } from '../modules/stories/camera/cameraUi.js';
import { storyEditorLayout } from '../modules/stories/editor/editorLayout.js';
import { createStoryDocument } from '../modules/stories/core/document.js';
import { mediaGeometry } from '../modules/stories/core/editorModel.js';
import { buildScenePlan, compareScenePlans } from '../modules/stories/export/sceneBuilder.js';
const require=createRequire(import.meta.url);
const {createCameraRenderer}=require('./helpers/story-camera-render.cjs');
const {createEditorRenderer}=require('./helpers/story-editor-render.cjs');
const options={width:393,height:852,insets:{top:59,bottom:34,left:0,right:0}};
for(const screen of [options,{width:320,height:568,insets:{top:20,bottom:0}},{width:360,height:800,insets:{top:24,bottom:24}},{width:430,height:932,insets:{top:59,bottom:34}},{width:844,height:390,insets:{top:0,bottom:21,left:44,right:44}}]){
  test(`camera and editor share the complete 9:16 scene on ${screen.width}x${screen.height}`,()=>{
    const shared=storySceneLayout(screen),camera=storyCameraUiLayout(screen.width,screen.height,screen.insets).preview;
    const {position,...frame}=camera;
    assert.equal(position,'absolute');assert.deepEqual(frame,shared.scene);
    for(const count of [1,2,10])assert.deepEqual(storyEditorLayout({...screen,count}).scene,shared.scene);
    assert.deepEqual(storyEditorLayout({...screen,insets:{top:0,bottom:0,left:0,right:0}}).scene,shared.scene);
    assert.ok(Math.abs(shared.scene.width/shared.scene.height-9/16)<1e-10);
    assert.deepEqual(shared.canvas,STORY_EXPORT_SIZE);
  });
}
test('camera sensor center-cover and review/editor crop agree for portrait, landscape and square media',()=>{
  for(const [width,height]of [[4032,3024],[3024,4032],[1080,1920],[1920,1080],[1600,1600]]){
    const asset={uri:'file:///real/supplied-media',type:'image',width,height};
    const document=createStoryDocument(asset),scene=storySceneLayout(options).scene;
    const sensor=mediaGeometry({...asset,fit:'cover',crop:{x:0,y:0,width:1,height:1}},scene.width,scene.height);
    const rendered=buildScenePlan(document,scene.width);
    assert.deepEqual(rendered.geometry,sensor);
    assert.ok(compareScenePlans(rendered,buildScenePlan(document,1080)).matches);
  }
});
test('crop, fit, translation, scale and rotation survive source handoff and export scaling',()=>{
  for(const type of ['image','video'])for(const fit of ['cover','contain']){
    const asset={uri:'file:///real/supplied-media',type,width:4032,height:3024,duration:3000,fit,crop:{x:.2,y:.1,width:.6,height:.8},transform:{x:42,y:-65,scale:1.3,rotation:.12}};
    const document=createStoryDocument(asset);
    assert.deepEqual(document.media.crop,asset.crop);assert.deepEqual(document.media.transform,asset.transform);assert.equal(document.media.fit,fit);
    const before=JSON.stringify(document);
    for(const sceneWidth of [202.5,320,393,430,1080])assert.ok(compareScenePlans(buildScenePlan(document,sceneWidth),buildScenePlan(document,1080)).matches);
    assert.equal(JSON.stringify(document),before);
  }
});
for(const video of [false,true])test(`actual ${video?'video':'photo'} camera, review and editor component trees use the identical scene`,async()=>{
  const camera=createCameraRenderer({...options,mediaWidth:4032,mediaHeight:3024});
  const editor=createEditorRenderer({...options,video,mediaWidth:4032,mediaHeight:3024});
  try{
    await camera.settle();camera.ready();await camera.settle();await editor.settle();
    const frame=camera.views.find(v=>v.type==='View'&&v.props.style?.position==='absolute'&&v.props.style?.width&&v.props.style?.height).props.style;
    if(video){const shutter=camera.buttons.find(b=>b.delayLongPress);shutter.onTouchStart();shutter.onPressIn();shutter.onLongPress();await camera.settle();camera.ready();await camera.settle();camera.buttons.find(b=>b.delayLongPress).onPressOut();}
    else camera.tap();
    await camera.settle();
    const review=camera.views.find(v=>v.props.testID==='story-review-scene').props.style[1];
    const editorFrame=editor.views.find(v=>v.props.testID==='story-editor-scene').props.style[1];
    const {position,...cameraFrame}=frame;assert.equal(position,'absolute');
    assert.deepEqual(review,cameraFrame);assert.deepEqual(editorFrame,cameraFrame);
    const refGeometry=buildScenePlan(editor.state.document,editorFrame.width).geometry;
    assert.ok(camera.views.some(v=>v.type==='View'&&v.props.style?.width===refGeometry.width&&v.props.style?.height===refGeometry.height&&v.props.style?.left===refGeometry.left));
  }finally{camera.unmount();await camera.settle();editor.unmount();await editor.settle();}
});
test('switching among ten source files keeps scene geometry and each media crop intact',async()=>{
  const r=createEditorRenderer({...options,count:10});
  try{
    await r.settle();const frame=()=>r.views.find(v=>v.props.testID==='story-editor-scene').props.style[1];const original={...frame()};
    r.dispatch({type:'media',patch:{crop:{x:.2,y:.1,width:.6,height:.8},transform:{x:33,y:25,scale:1.5,rotation:.1}}});await r.settle();
    const media=JSON.parse(JSON.stringify(r.state.document.media));
    r.button('10. medyayı düzenle').onPress();await r.settle();assert.deepEqual(frame(),original);
    r.button('1. medyayı düzenle').onPress();await r.settle();assert.deepEqual(frame(),original);assert.deepEqual(r.state.document.media,media);
  }finally{r.unmount();await r.settle();}
});
