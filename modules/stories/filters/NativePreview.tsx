import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { Platform, type ViewProps } from 'react-native';
import { useState, type ComponentType } from 'react';
export function filtersAvailable(){return Platform.OS==='ios'&&requireOptionalNativeModule<{filtersVersion:number}>('StoryMediaExport')?.filtersVersion===1;}
export type FilterPreviewProps=ViewProps&{sourceUri?:string;filterJSON:string;paused?:boolean;muted?:boolean;volume?:number;onClock?:(event:{nativeEvent:{time:number;playing:boolean}})=>void;seekTime?:number;restartToken?:number;camera?:boolean;onState?:(event:{nativeEvent:{ready:boolean;playing:boolean;error:boolean;thumbnailUri?:string}})=>void};
export default function NativePreview(props:FilterPreviewProps){const [View]=useState<ComponentType<FilterPreviewProps>>(()=>requireNativeView('StoryMediaExport'));return <View {...props}/>;}
