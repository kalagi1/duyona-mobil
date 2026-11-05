import { Ionicons } from '@expo/vector-icons';
import FilteredPhoto from '../filters/FilteredPhoto';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cameraTemplates, layoutTemplate, type LayoutDraft } from '../collage/draft';
import TransformSurface from '../editor/TransformSurface';
import type { Transform } from '../editor/model';
import { STORY_BRAND_COLOR } from '../config';
export function LayoutChoices({ draft, disabled, onChoose }: { draft: LayoutDraft; disabled: boolean; onChoose: (id:string)=>void }) {
  return <View style={s.choices}>{cameraTemplates().map(template=><Pressable key={template.id} accessibilityRole="button" accessibilityLabel={`${template.frames.length} fotoğraf, ${template.label}`} accessibilityState={{selected:draft.templateId===template.id,disabled}} disabled={disabled} onPress={()=>onChoose(template.id)} style={[s.choice,draft.templateId===template.id&&s.active]}><View style={{width:19,height:32}}>{template.frames.map((f,i)=><View key={i} style={{position:'absolute',left:f.x*19,top:f.y*32,width:f.width*19,height:f.height*32,borderWidth:.6,borderColor:'#222',backgroundColor:'white'}}/>)}</View></Pressable>)}</View>;
}
export default function LayoutOverlay({draft,width,height,cameraCell,disabled,onCell,onTransform,onBusy}:{draft:LayoutDraft;width:number;height:number;cameraCell:number|null;disabled:boolean;onCell:(index:number)=>void;onTransform:(index:number,value:Transform)=>void;onBusy:(busy:boolean)=>void}){
  return <View pointerEvents="box-none" style={{width,height}}>{layoutTemplate(draft).frames.map((frame,index)=>{
    const slot=draft.slots[index],w=frame.width*width,h=frame.height*height;
    return <View key={index} style={{position:'absolute',left:frame.x*width,top:frame.y*height,width:w,height:h,overflow:'hidden'}}>
      {slot&&cameraCell!==index ? <TransformSurface asset={slot.photo} width={w} height={h} value={slot.transform} cell selected={false} disabled={disabled} onSelect={()=>{}} onTap={()=>onCell(index)} onBusy={onBusy} onCommit={value=>onTransform(index,value)}><FilteredPhoto uri={slot.photo.uri} filter={slot.photo.filter} contentFit="fill" style={StyleSheet.absoluteFill}/></TransformSurface> : <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={`${index+1}. karoya fotoğraf ekle`} onPress={()=>onCell(index)} style={[StyleSheet.absoluteFill,s.empty,{backgroundColor:cameraCell===index?'transparent':'#191919'}]}>{cameraCell!==index&&<Ionicons name="add" color="#fff9" size={24}/>}</Pressable>}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill,{borderWidth:.5,borderColor:'#ffffffaa'}]}/>
      {cameraCell===index&&<View pointerEvents="none" style={s.number}><Text style={s.count}>{index+1}</Text></View>}
    </View>;
  })}</View>;
}
const s=StyleSheet.create({empty:{alignItems:'center',justifyContent:'center'},choices:{flexDirection:'row',gap:5,alignSelf:'center'},choice:{padding:5,borderRadius:7,borderWidth:1,borderColor:'#ffffff44',backgroundColor:'#0008'},active:{borderColor:STORY_BRAND_COLOR},number:{position:'absolute',left:8,top:8,backgroundColor:'#0006',borderRadius:10,width:20,height:20,alignItems:'center',justifyContent:'center'},count:{color:'white',fontSize:11}});
