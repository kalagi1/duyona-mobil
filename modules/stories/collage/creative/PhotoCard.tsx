import { StyleSheet, View } from 'react-native';
import FilteredPhoto from '../../filters/FilteredPhoto';
import { constrainPlacement } from '../placement';
import { mediaRect } from '../../editor/geometry';
import TransformSurface from '../../editor/TransformSurface';
import { frameInsets, type PhotoContent } from './model';
import type { Transform } from '../../editor/model';
export default function PhotoCard({ content, width, height, onLoad, onError, onCrop }: { content: PhotoContent; width: number; height: number; onLoad?: () => void; onError?: () => void; onCrop?: (crop: Transform) => void }) {
  if (content.cutout) return <FilteredPhoto uri={content.asset.uri} contentFit="contain" style={{ width, height }} onLoad={onLoad} onError={onError} />;
  const frame = frameInsets(content,width,height);
  const crop = constrainPlacement(content.asset,frame.width,frame.height,content.crop);
  const rect = mediaRect(content.asset,frame.width,frame.height,crop);
  const photo = <FilteredPhoto uri={content.asset.uri} filter={content.asset.filter} contentFit="fill" transition={0} style={StyleSheet.absoluteFill} onLoad={onLoad} onError={onError}/>;
  return <View style={{width,height,backgroundColor:content.color,borderRadius:frame.radius,overflow:'hidden'}}>
    <View style={{position:'absolute',left:frame.left,top:frame.top,width:frame.width,height:frame.height,overflow:'hidden',borderRadius:content.frame==='rounded' ? Math.max(0,frame.radius-frame.top) : frame.radius*.65}}>
      {onCrop ? <TransformSurface asset={content.asset} width={frame.width} height={frame.height} value={crop} cell selected disabled={false} onSelect={()=>{}} onBusy={()=>{}} onCommit={onCrop}>{photo}</TransformSurface> : <View style={{position:'absolute',...rect,transform:[{rotate:`${crop.rotation}rad`}]}}>{photo}</View>}
    </View>
    {content.frame==='film' && [0,1].map(side=><View pointerEvents="none" key={side} style={{position:'absolute',left:side?width-frame.left*.8:frame.left*.2,top:height*.04,bottom:height*.04,justifyContent:'space-around'}}>{Array.from({length:8},(_,i)=><View key={i} style={{width:frame.left*.55,height:height*.035,borderRadius:1,backgroundColor:'#151515'}}/>)}</View>)}
  </View>;
}
