import test from 'node:test';
import assert from 'node:assert/strict';
import {storyCameraUiLayout,pinchZoom,modeAfterSwipe,CAMERA_TOUCH_SIZE} from '../modules/stories/camera/cameraUi.js';

test('9:16 camera scene remains fully visible on compact, tall, notched and landscape viewports',()=>{
  for(const [width,height,insets]of [[320,568,{top:20,bottom:0}],[393,852,{top:59,bottom:34}],[430,932,{top:59,bottom:34}],[360,800,{top:24,bottom:24}],[844,390,{left:44,right:44,bottom:21}]]){
    const layout=storyCameraUiLayout(width,height,insets),frame=layout.preview;
    assert.ok(Math.abs(frame.width/frame.height-9/16)<1e-10);
    assert.ok(frame.left>=0&&frame.top>=0);assert.ok(frame.left+frame.width<=width+1e-9);assert.ok(frame.top+frame.height<=height+1e-9);
    assert.ok(layout.headerTop>=(insets.top||0)+8);assert.ok(layout.bottomSpace>=(insets.bottom||0));
    assert.ok(layout.sideInset>=Math.max(insets.left||0,insets.right||0));
    assert.ok(layout.shutterSize>=68&&layout.shutterSize<=84);
    const footerHeight=layout.bottomSpace+44+12+layout.shutterSize+(layout.compact?16:24);
    assert.ok(height-footerHeight>layout.headerTop+CAMERA_TOUCH_SIZE);
  }
});
test('pinch zoom preserves its initial level, handles invalid scale, and clamps to the existing native range',()=>{
  assert.equal(pinchZoom(.2,1),.2);assert.equal(pinchZoom(0,2),.24);assert.ok(Math.abs(pinchZoom(.4,.5)-.16)<1e-12);
  assert.equal(pinchZoom(.9,16),1);assert.equal(pinchZoom(.1,1/16),0);
  for(const invalid of [0,-1,NaN,Infinity])assert.equal(pinchZoom(.4,invalid),.4);
});
test('mode swipe ignores accidental drift and switches only between the implemented photo/video modes',()=>{
  assert.equal(modeAfterSwipe('picture',-10,100),'picture');assert.equal(modeAfterSwipe('picture',-40,0),'video');
  assert.equal(modeAfterSwipe('video',40,0),'picture');assert.equal(modeAfterSwipe('picture',-2,-500),'video');
  assert.equal(modeAfterSwipe('video',2,500),'picture');assert.equal(modeAfterSwipe('video',-80,-500),'video');
});
