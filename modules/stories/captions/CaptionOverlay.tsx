import { View } from 'react-native';
import { ObjectContent } from '../editor/SceneObject';
import ObjectFrame from '../editor/ObjectFrame';
import { activeCaption,captionLayer,type Captions } from './model';
export default function CaptionOverlay({captions,timeMs,width,height}:{captions:Captions;timeMs:number;width:number;height:number}){
 const cue=activeCaption(captions,timeMs);if(!cue)return null;
 const layer=captionLayer(captions,cue);
 return <View pointerEvents="none" accessibilityLabel={cue.text} accessibilityLiveRegion="polite" style={{position:'absolute',left:0,right:0,top:0,bottom:0}}><ObjectFrame transform={layer.transform} objectWidth={layer.width*width} width={width} height={height}><ObjectContent layer={layer} width={width} height={height}/></ObjectFrame></View>;
}
