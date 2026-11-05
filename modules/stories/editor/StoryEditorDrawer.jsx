import { useMemo } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { STORY } from '../theme';
export default function StoryEditorDrawer({title,geometry,onClose,children,dismissOnBackdrop=false}){
  const swipe=useMemo(()=>PanResponder.create({onMoveShouldSetPanResponder:(_,g)=>g.dy>8&&Math.abs(g.dx)<g.dy,onPanResponderRelease:(_,g)=>{if(g.dy>36||g.vy>.7)onClose();}}),[onClose]);
  const panel=<Animated.View entering={FadeInDown.duration(160).reduceMotion(ReduceMotion.System)} exiting={FadeOutDown.duration(120).reduceMotion(ReduceMotion.System)} style={[s.root,geometry]} testID="story-editor-drawer">
    <View style={s.grip} {...swipe.panHandlers}><View style={s.handle}/></View>
    <View style={s.header} {...swipe.panHandlers}><Text style={s.title}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Araç panelini kapat" onPress={onClose} style={s.close}><Ionicons name="close" size={21} color={STORY.ink}/></Pressable></View>
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>{children}</ScrollView>
  </Animated.View>;
  return dismissOnBackdrop?<View pointerEvents="box-none" style={s.backdrop}><Pressable accessibilityRole="button" accessibilityLabel="Sticker çekmecesini kapat" style={StyleSheet.absoluteFill} onPress={onClose}/>{panel}</View>:panel;
}
const s=StyleSheet.create({backdrop:{...StyleSheet.absoluteFillObject,zIndex:20},root:{position:'absolute',zIndex:20,backgroundColor:STORY.panel,borderTopLeftRadius:STORY.panelRadius,borderTopRightRadius:STORY.panelRadius,overflow:'hidden',shadowColor:'#211A14',shadowOpacity:.12,shadowRadius:20,elevation:8},grip:{height:18,alignItems:'center',justifyContent:'center'},handle:{width:34,height:4,borderRadius:2,backgroundColor:STORY.line},header:{height:44,paddingLeft:18,paddingRight:6,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},title:{fontSize:17,fontWeight:'600',color:STORY.ink},close:{width:44,height:44,alignItems:'center',justifyContent:'center'},content:{paddingHorizontal:18,paddingBottom:16,gap:10}});
