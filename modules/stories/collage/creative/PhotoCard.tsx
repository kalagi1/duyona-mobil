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
  return <View style={{width,height,borderRadius:frame.radius,overflow:'hidden'}}>
    <View style={{position:'absolute',left:frame.left,top:frame.top,width:frame.width,height:frame.height,overflow:'hidden',borderRadius:content.frame==='rounded' ? Math.max(0,frame.radius-frame.top) : frame.radius*.65}}>
      {onCrop ? <TransformSurface asset={content.asset} width={frame.width} height={frame.height} value={crop} cell selected disabled={false} onSelect={()=>{}} onBusy={()=>{}} onCommit={onCrop}>{photo}</TransformSurface> : <View style={{position:'absolute',...rect,transform:[{rotate:`${crop.rotation}rad`}]}}>{photo}</View>}
    </View>
  </View>;
}
