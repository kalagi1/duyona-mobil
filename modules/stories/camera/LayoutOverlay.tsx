import Ionicons from '../ui/StoryIcon';
import GridIcon from '../ui/GridIcon';
import FilteredPhoto from '../filters/FilteredPhoto';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cameraTemplates, layoutTemplate, type LayoutDraft } from '../collage/draft';
import TransformSurface from '../editor/TransformSurface';
import type { Transform } from '../editor/model';
export function LayoutChoices({ draft, disabled, onChoose, onClose }: { draft: LayoutDraft; disabled: boolean; onChoose: (id:string)=>void; onClose:()=>void }) {
  return <View accessibilityViewIsModal style={s.panel}>
    <View style={s.heading}><Text style={s.title}>Izgarayı değiştir</Text><Pressable accessibilityRole="button" accessibilityLabel="Şablon menüsünü kapat" onPress={onClose} style={s.close}><Ionicons name="close" size={18}/></Pressable></View>
    <View style={s.choices}>{cameraTemplates().map(template=>{
      const selected=draft.templateId===template.id;
      return <Pressable key={template.id} accessibilityRole="button" accessibilityLabel={`${template.frames.length} fotoğraf, ${template.label}`} accessibilityState={{selected,disabled}} disabled={disabled} onPress={()=>onChoose(template.id)} style={[s.choice,selected&&s.active,disabled&&{opacity:.4}]}>
        <GridIcon frames={template.frames} size={30} color="white"/>
      </Pressable>;
    })}</View>
  </View>;
}
export default function LayoutOverlay({draft,width,height,cameraCell,disabled,onCell,onTransform,onBusy}:{draft:LayoutDraft;width:number;height:number;cameraCell:number|null;disabled:boolean;onCell:(index:number)=>void;onTransform:(index:number,value:Transform)=>void;onBusy:(busy:boolean)=>void}){
  return <View pointerEvents="box-none" style={{width,height}}>{layoutTemplate(draft).frames.map((frame,index)=>{
    const slot=draft.slots[index],w=frame.width*width,h=frame.height*height;
    return <View key={index} style={{position:'absolute',left:frame.x*width,top:frame.y*height,width:w,height:h,overflow:'hidden'}}>
      {slot&&cameraCell!==index ? <TransformSurface asset={slot.photo} width={w} height={h} value={slot.transform} cell selected={false} disabled={disabled} onSelect={()=>{}} onTap={()=>onCell(index)} onBusy={onBusy} onCommit={value=>onTransform(index,value)}><FilteredPhoto uri={slot.photo.uri} filter={slot.photo.filter} contentFit="fill" style={StyleSheet.absoluteFill}/></TransformSurface> : <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={`${index+1}. karoya fotoğraf ekle`} accessibilityState={{selected:cameraCell===index,disabled}} onPress={()=>onCell(index)} style={[StyleSheet.absoluteFill,{backgroundColor:cameraCell===index?'transparent':'#20242999'}]}/>}
      {frame.x+frame.width<.999&&<View pointerEvents="none" style={{position:'absolute',right:0,top:0,bottom:0,width:StyleSheet.hairlineWidth,backgroundColor:'#ffffff60'}}/>}
      {frame.y+frame.height<.999&&<View pointerEvents="none" style={{position:'absolute',bottom:0,left:0,right:0,height:StyleSheet.hairlineWidth,backgroundColor:'#ffffff60'}}/>}
    </View>;
  })}</View>;
}
const s=StyleSheet.create({panel:{width:'100%',padding:8},heading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingLeft:8},title:{color:'#ddd',fontSize:11,fontWeight:'500'},close:{width:44,height:36,alignItems:'center',justifyContent:'center'},choices:{flexDirection:'row',flexWrap:'wrap',gap:4},choice:{width:'23%',flexGrow:1,height:48,alignItems:'center',justifyContent:'center',borderRadius:12},active:{borderWidth:1.5,borderColor:'white'}});
