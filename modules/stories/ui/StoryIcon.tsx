import { Feather, Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View, type StyleProp, type TextStyle } from 'react-native';
import GridIcon from './GridIcon';
const names: Record<string,ComponentProps<typeof Feather>['name']>={
  close:'x', 'chevron-back':'chevron-left','chevron-forward':'chevron-right',
  'chevron-down':'chevron-down','chevron-up':'chevron-up',
  flash:'zap','flash-off':'zap-off','camera-reverse-outline':'refresh-ccw',
  'camera-outline':'camera','images-outline':'image','image-outline':'image',
  'happy-outline':'smile','color-filter-outline':'aperture','options-outline':'sliders',
  'settings-outline':'settings','timer-outline':'clock','musical-notes-outline':'music',
  'brush-outline':'edit-3','create-outline':'edit-2','download-outline':'download',
  'cut-outline':'scissors','text-outline':'type','trash-outline':'trash-2',
  'copy-outline':'copy','albums-outline':'layers','layers-outline':'layers',
  'arrow-up':'arrow-up','arrow-down':'arrow-down','arrow-forward':'arrow-right',
  'volume-high':'volume-2','volume-mute':'volume-x',play:'play',pause:'pause',
  checkmark:'check',add:'plus',remove:'minus','sparkles-outline':'star',
  'scan-outline':'maximize','ellipsis-horizontal':'more-horizontal','arrow-undo':'rotate-ccw','arrow-redo':'rotate-cw',
};
export default function StoryIcon({name,size=26,color='white',style}: {name:string;size?:number;color?:string;style?:StyleProp<TextStyle>}) {
  if(name==='grid-outline')return <View pointerEvents="none" style={style}><GridIcon size={size} color={color}/></View>;
  const icon=names[name];
  return icon?<Feather name={icon} size={size} color={color} style={style}/>:<Ionicons name={name as ComponentProps<typeof Ionicons>['name']} size={size} color={color} style={style}/>;
}
