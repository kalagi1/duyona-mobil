import { Ionicons } from '@expo/vector-icons';
import FilteredPhoto from '../filters/FilteredPhoto';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { cameraTemplates, layoutTemplate, type LayoutDraft } from '../collage/draft';
import TransformSurface from '../editor/TransformSurface';
import type { Transform } from '../editor/model';
import { STORY_BRAND_COLOR } from '../config';
export function LayoutChoices({ draft, disabled, onChoose, onClose }: { draft: LayoutDraft; disabled: boolean; onChoose: (id:string)=>void; onClose:()=>void }) {
  return <Modal transparent animationType="fade" onRequestClose={onClose}>
    <View style={s.modal}>
      <Pressable accessibilityLabel="Grid seçeneklerini kapat" style={StyleSheet.absoluteFill} onPress={onClose}/>
      <View style={s.panel}>
        <View style={s.heading}><View><Text style={s.title}>Grid düzeni</Text><Text style={s.subtitle}>Hikayen için bir şablon seç</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Şablon menüsünü kapat" onPress={onClose} style={s.close}><Ionicons name="close" size={22} color="white"/></Pressable></View>
        <View style={s.choices}>{cameraTemplates().map(template=>{
          const selected=draft.templateId===template.id;
          return <Pressable key={template.id} accessibilityRole="button" accessibilityLabel={`${template.frames.length} fotoğraf, ${template.label}`} accessibilityState={{selected,disabled}} disabled={disabled} onPress={()=>onChoose(template.id)} style={[s.choice,selected&&s.active,disabled&&{opacity:.5}]}>
            <View pointerEvents="none" style={s.miniature}>{template.frames.map((f,i)=><View key={i} style={{position:'absolute',left:f.x*36,top:f.y*64,width:f.width*36,height:f.height*64,borderWidth:1,borderColor:'#222228',backgroundColor:selected?STORY_BRAND_COLOR:'#ececf0'}}/>)}</View>
            <Text style={s.choiceLabel}>{template.frames.length} fotoğraf</Text>
            {selected&&<Ionicons name="checkmark-circle" size={17} color={STORY_BRAND_COLOR} style={{position:'absolute',right:4,top:4}}/>}
          </Pressable>;
        })}</View>
      </View>
    </View>
  </Modal>;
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
const s=StyleSheet.create({empty:{alignItems:'center',justifyContent:'center'},modal:{flex:1,backgroundColor:'#0008',justifyContent:'center',padding:20},panel:{width:'100%',maxWidth:400,alignSelf:'center',padding:16,borderRadius:28,backgroundColor:'#1b1b20',borderWidth:1,borderColor:'#ffffff14'},heading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:20},title:{color:'white',fontSize:19,fontWeight:'700'},subtitle:{color:'#aaaab4',fontSize:12,marginTop:4},close:{width:40,height:40,borderRadius:20,backgroundColor:'#ffffff0c',alignItems:'center',justifyContent:'center'},choices:{flexDirection:'row',flexWrap:'wrap',gap:8},choice:{width:'22%',flexGrow:1,height:106,alignItems:'center',justifyContent:'center',gap:8,borderRadius:14,borderWidth:1,borderColor:'#ffffff12',backgroundColor:'#ffffff06'},miniature:{width:36,height:64,overflow:'hidden',borderRadius:4},choiceLabel:{fontSize:9,color:'#dadade'},active:{borderColor:STORY_BRAND_COLOR,backgroundColor:'#ffffff10'},number:{position:'absolute',left:8,top:8,backgroundColor:'#0006',borderRadius:10,width:20,height:20,alignItems:'center',justifyContent:'center'},count:{color:'white',fontSize:11}});
