import { STORY } from '../theme';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Modal from '../../../app/components/AppModal';
import StoryScene from '../editor/StoryScene';
import { documentFromComposition } from './adapter';
export default function PhotoExportPreview({result,onClose}){
  const [output,setOutput]=useState(true),insets=useSafeAreaInsets(),window=useWindowDimensions(),document=documentFromComposition(result.composition);
  document.media.uri=result.document.media.uri;
  const width=Math.min(window.width,(window.height-insets.top-insets.bottom-110)*document.canvas.width/document.canvas.height),height=width*document.canvas.height/document.canvas.width;
  return <Modal visible presentationStyle="fullScreen" onRequestClose={onClose}><View style={[s.root,{paddingTop:insets.top,paddingBottom:insets.bottom}]}>
    <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Export önizlemesini kapat" onPress={onClose} style={s.button}><Text style={s.text}>Kapat</Text></Pressable><Text style={s.text}>Hikâye önizlemesi</Text></View>
    <View style={s.canvas}>{output?<Image source={{uri:result.artifact.uri}} style={{width,height}} contentFit="contain"/>:<StoryScene document={document} width={width}/>}</View>
    <View style={s.tabs}><Pressable accessibilityRole="button" accessibilityState={{selected:!output}} onPress={()=>setOutput(false)} style={[s.button,!output&&s.active]}><Text style={s.text}>Düzenleme</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{selected:output}} onPress={()=>setOutput(true)} style={[s.button,output&&s.active]}><Text style={s.text}>Son görünüm</Text></Pressable></View>
  </View></Modal>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:STORY.media},header:{height:52,paddingHorizontal:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},text:{color:'#fff',fontSize:13},canvas:{flex:1,alignItems:'center',justifyContent:'center'},button:{minHeight:44,paddingHorizontal:16,borderRadius:22,backgroundColor:STORY.glass,alignItems:'center',justifyContent:'center'},tabs:{flexDirection:'row',justifyContent:'center',gap:12,paddingVertical:8},active:{backgroundColor:'#B55239'}});
