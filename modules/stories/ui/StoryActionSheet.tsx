import Ionicons from './StoryIcon';
import { useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORY_UI, STORY_SHEET } from '../config';
import { storyHaptic } from '../feedback/haptics';
export type StoryAction = { text: string; selected?: boolean; destructive?: boolean; onPress: () => void };
export type StoryActionMenu = { title: string; actions: StoryAction[] };
export default function StoryActionSheet({ menu, disabled = false, onClose }: { menu: StoryActionMenu; disabled?: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [visible,setVisible]=useState(true);
  const closing=useRef(false),finished=useRef(false),pending=useRef<(()=>void)|null>(null);
  const finish=()=>{if(finished.current)return;finished.current=true;const action=pending.current;pending.current=null;onClose();action?.();};
  const dismiss=(action?:()=>void)=>{
    if(closing.current)return;
    closing.current=true;pending.current=action??null;
    if(Platform.OS==='ios')setVisible(false);
    else {setVisible(false);finish();}
  };
  return <Modal visible={visible} transparent animationType="slide" onDismiss={()=>{if(Platform.OS==='ios')finish();}} onRequestClose={()=>dismiss()}>
    <View style={s.backdrop}>
      <Pressable accessibilityRole="button" accessibilityLabel="Seçenekleri kapat" style={StyleSheet.absoluteFill} onPress={()=>dismiss()}/>
      <View accessibilityViewIsModal style={[s.sheet,{paddingBottom:Math.max(16,insets.bottom)}]}>
        <View style={s.handle}/>
        <View style={s.header}><Text accessibilityRole="header" style={s.title}>{menu.title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Menüyü kapat" onPress={()=>dismiss()} style={s.close}><Ionicons name="close" size={22} color="white"/></Pressable></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10,flexDirection:'row',flexWrap:'wrap',paddingBottom:10}}>
          {menu.actions.map(action=><Pressable key={action.text} accessibilityRole="button" accessibilityLabel={action.text} accessibilityState={{selected:action.selected,disabled}} disabled={disabled} onPress={()=>{if(!disabled){storyHaptic();dismiss(action.onPress);}}} style={[s.action,action.destructive&&s.destructive,action.selected&&s.selected,disabled&&{opacity:.4}]}><Text style={[s.label,action.selected&&s.selectedLabel,action.destructive&&{color:'#ffab9c'}]}>{action.text}</Text>{action.selected&&<Ionicons name="checkmark-circle" size={20} color={STORY_UI.selectedText}/>}</Pressable>)}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
const s=StyleSheet.create({backdrop:{flex:1,justifyContent:'flex-end',backgroundColor:'#0008'},sheet:{...STORY_SHEET,maxHeight:'75%',paddingHorizontal:18,paddingTop:10,borderTopLeftRadius:STORY_UI.sheetRadius,borderTopRightRadius:STORY_UI.sheetRadius,backgroundColor:STORY_UI.surface},handle:{width:34,height:4,borderRadius:2,backgroundColor:'#ffffff44',alignSelf:'center'},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingVertical:12},title:{fontSize:18,fontWeight:'700',color:'white'},close:{width:44,height:44,borderRadius:12,backgroundColor:STORY_UI.card,alignItems:'center',justifyContent:'center'},action:{width:'48%',flexGrow:1,minHeight:48,paddingHorizontal:16,borderRadius:STORY_UI.cardRadius,backgroundColor:STORY_UI.card,borderWidth:1,borderColor:'transparent',flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},destructive:{width:'100%'},selected:{borderColor:STORY_UI.selected,backgroundColor:STORY_UI.selected},selectedLabel:{color:STORY_UI.selectedText},label:{fontSize:15,color:'white',flexShrink:1}});
