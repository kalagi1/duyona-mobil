import test from 'node:test';
import assert from 'node:assert/strict';
import { storyEditorLayout } from '../modules/stories/editor/editorLayout.js';
import { storySceneLayout } from '../app/src/lib/storyLayout.js';
for(const screen of [
  {width:320,height:568,insets:{top:20,bottom:0}},
  {width:390,height:844,insets:{top:47,bottom:34}},
  {width:430,height:932,insets:{top:59,bottom:34}},
  {width:360,height:800,insets:{top:24,bottom:24}},
  {width:844,height:390,insets:{top:0,bottom:21,left:44,right:44}},
])test(`safe-area layout ${screen.width}×${screen.height} overlays controls without changing the scene for one and ten items`,()=>{
  for(const count of [1,10]){
    const g=storyEditorLayout({...screen,count}),s=g.scene,r=g.rail,h=g.header,f=g.footer;
    assert.ok(Math.abs(s.width/s.height-9/16)<1e-9);
    assert.deepEqual(s,storySceneLayout(screen).scene);
    assert.ok(s.left>=0&&s.top>=0&&s.left+s.width<=screen.width+1e-7&&s.top+s.height<=screen.height+1e-7);
    assert.ok(h.top>=(screen.insets.top||0));
    assert.ok(r.right>=(screen.insets.right||0)&&r.width===44);
    assert.ok(r.top+r.height<=screen.height-f.bottom-f.height-g.tray.height+1e-7);
    assert.ok(f.bottom>=Math.max(12,screen.insets.bottom||0));
    assert.ok(g.drawer.maxHeight<=264);assert.ok(g.drawer.maxHeight<=g.body.height);
    assert.equal(g.tray.height,count>1?56:0);
  }
});
test('drawer geometry and reserved tools do not change canonical coordinates or existing custom canvas aspect',()=>{
  const canvas={width:1080,height:1350},g=storyEditorLayout({width:390,height:844,canvas});assert.equal(g.scene.width/g.scene.height,1080/1350);assert.deepEqual(canvas,{width:1080,height:1350});assert.equal(g.ratio,g.scene.width/1080);
});
test('keyboard-sized content still bounds the scene, rail and scrollable drawer',()=>{
  const g=storyEditorLayout({width:320,height:360,insets:{top:20,bottom:0},count:2});assert.deepEqual(g.scene,storySceneLayout({width:320,height:360}).scene);assert.ok(g.drawer.maxHeight<=g.body.height);assert.ok(g.drawer.maxHeight>=44);
});
