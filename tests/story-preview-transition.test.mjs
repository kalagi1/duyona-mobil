import test from 'node:test';
import assert from 'node:assert/strict';
import { galleryCellOrigin, previewTransform } from '../modules/stories/media-picker/previewTransition.js';
test('native touch coordinates locate a 4:5 cell without asynchronous measurements', () => {
  assert.deepEqual(galleryCellOrigin({nativeEvent:{pageX:210,pageY:600,locationX:10,locationY:30}},100),{x:200,y:570,width:100,height:125});
  assert.equal(galleryCellOrigin(undefined,100),null);
});
test('origin-aware preview animation remains bounded for far-away scrolled cells', () => {
  const target={x:0,y:100,width:390,height:300};
  const left=previewTransform({x:0,y:600,width:128,height:160},target);
  const right=previewTransform({x:260,y:600,width:128,height:160},target);
  assert.ok(left.x<0 && right.x>0);
  assert.ok(left.scale>=0.4 && left.scale<1);
  assert.equal(left.y,75);
  assert.ok(previewTransform(null,null).scale>0);
});
