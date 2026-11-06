import { useRef } from 'react';
import { View, type ViewStyle } from 'react-native';
import { FILTERS, type FilterSettings } from './model';
import { storyHaptic } from '../feedback/haptics';
export default function FilterSwipe({value,onChange,style}:{value:FilterSettings;onChange:(v:FilterSettings)=>void;style:ViewStyle}){
 const start=useRef({x:0,y:0,multiple:false});
 return <View style={style} onStartShouldSetResponder={()=>true} onResponderGrant={e=>{start.current={x:e.nativeEvent.pageX,y:e.nativeEvent.pageY,multiple:e.nativeEvent.touches.length!==1};}} onResponderMove={e=>{if(e.nativeEvent.touches.length>1)start.current.multiple=true;}} onResponderRelease={e=>{const dx=e.nativeEvent.pageX-start.current.x,dy=e.nativeEvent.pageY-start.current.y;if(!start.current.multiple&&Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.3){const i=FILTERS.indexOf(value.preset);storyHaptic();onChange({...value,preset:FILTERS[(i+(dx<0?1:-1)+FILTERS.length)%FILTERS.length]});}}}/>;
}
