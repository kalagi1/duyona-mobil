import { STORY_UI, STORY_BRAND_COLOR } from '../../config';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PhotoCard from './PhotoCard';
import { FRAME_STYLES, type PhotoLayer } from './model';
const colors=['#FFFFFF','#171717','#B55239','#E7D9BD','#F0B8B6','#9BAD9C'];
const labels={plain:'Çerçevesiz',polaroid:'Polaroid',border:'İnce',rounded:'Yuvarlak',film:'Film',analog:'Analog'};
export default function PhotoTool({ initial, onDone, onCancel }: { initial: PhotoLayer; onDone: (layer: PhotoLayer)=>void; onCancel:()=>void }) {
 const [layer,setLayer]=useState(initial), insets=useSafeAreaInsets();
 const change=(patch:Partial<PhotoLayer['content']>)=>setLayer(previous=>({...previous,content:{...previous.content,...patch}}));
 return <Modal transparent animationType="fade" onRequestClose={onCancel}><View style={[s.root,{paddingTop:insets.top+8,paddingBottom:insets.bottom+12}]}>
  <View style={s.row}><Pressable onPress={onCancel}><Text style={s.text}>İptal</Text></Pressable><Text style={s.text}>Fotoğraf</Text><Pressable onPress={()=>onDone(layer)}><Text style={s.text}>Bitti</Text></Pressable></View>
  <View style={{flex:1,alignItems:'center',justifyContent:'center'}}><PhotoCard content={layer.content} width={260} height={Math.min(430,260*layer.height*16/9/layer.width)} onCrop={crop=>change({crop})}/></View>
  <Text style={[s.text,{textAlign:'center',fontSize:12,opacity:.65,marginBottom:16}]}>İki parmakla fotoğrafı çerçeve içinde konumlandır</Text>
  <ScrollView horizontal style={{flexGrow:0}} contentContainerStyle={{gap:8,paddingVertical:12}}>{FRAME_STYLES.map(frame=><Pressable key={frame} accessibilityRole="button" accessibilityState={{selected:layer.content.frame===frame}} onPress={()=>change({frame})} style={[s.choice,layer.content.frame===frame&&{backgroundColor:STORY_BRAND_COLOR}]}><Text style={s.text}>{labels[frame]}</Text></Pressable>)}</ScrollView>
  <View style={s.row}>{colors.map(color=><Pressable key={color} accessibilityRole="button" accessibilityState={{selected:layer.content.color===color}} accessibilityLabel={`Çerçeve rengi ${color}`} onPress={()=>change({color})} style={{width:44,height:44,borderRadius:22,backgroundColor:color,borderColor:layer.content.color===color?'#B55239':'#555',borderWidth:3}}/>)}</View>
  <View style={[s.row,{marginTop:18}]}><Pressable accessibilityLabel="Çerçeveyi incelt" onPress={()=>change({thickness:Math.max(0,layer.content.thickness-.01)})}><Text style={s.text}>−</Text></Pressable><Text style={s.text}>Çerçeve kalınlığı · {Math.round(layer.content.thickness*100)}</Text><Pressable accessibilityLabel="Çerçeveyi kalınlaştır" onPress={()=>change({thickness:Math.min(.12,layer.content.thickness+.01)})}><Text style={s.text}>＋</Text></Pressable></View>
 </View></Modal>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:STORY_UI.background,paddingHorizontal:20},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},text:{color:'white',fontSize:16,fontWeight:'600'},choice:{minHeight:44,justifyContent:'center',padding:12,borderRadius:22,backgroundColor:STORY_UI.control}});
