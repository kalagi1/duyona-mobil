import { storySceneLayout, STORY_EXPORT_SIZE } from '../../../app/src/lib/storyLayout.js';

// Chrome overlays the common media scene. Opening drawers, adding documents
// and changing safe areas never changes the scene's scale, position or crop.
export function storyEditorLayout({width,height,insets={},count=1,canvas=STORY_EXPORT_SIZE}){
  const left=Math.max(0,insets.left||0),right=Math.max(0,insets.right||0),top=Math.max(0,insets.top||0),bottom=Math.max(12,insets.bottom||0);
  const headerTop=top+8,headerHeight=44,footerHeight=56,trayHeight=count>1?56:0,padding=12;
  const bodyTop=headerTop+headerHeight+8,bodyBottom=Math.max(bodyTop+44,height-bottom-footerHeight-trayHeight);
  const bodyHeight=Math.max(44,bodyBottom-bodyTop);
  const shared=storySceneLayout({width,height,canvas});
  return{header:{top:headerTop,left:left+padding,right:right+padding,height:headerHeight},
    body:{top:bodyTop,bottom:bottom+footerHeight+trayHeight,height:bodyHeight},
    scene:shared.scene,
    rail:{right:right+padding,top:bodyTop+4,width:44,height:Math.max(44,bodyHeight-8)},
    footer:{left,right,bottom,height:footerHeight},tray:{left:left+padding,right:right+padding,bottom:bottom+footerHeight,height:trayHeight},
    drawer:{left:left+padding,right:right+padding,bottom:bottom+footerHeight+trayHeight,maxHeight:Math.max(44,Math.min(264,bodyHeight*.46,bodyHeight))},
    ratio:shared.ratio,
  };
}
