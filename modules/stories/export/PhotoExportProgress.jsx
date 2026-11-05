import { STORY } from '../theme';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
const STAGES={preparing:'Hazırlanıyor',overlays:'Videon hazırlanıyor',rendering:'Medya oluşturuluyor',validating:'Son dokunuşlar',saving:'Taslağa kaydediliyor','item-complete':'Medya işlendi',complete:'İşlem tamamlandı'};
export default function PhotoExportProgress({progress,onCancel}){
  const total=progress?.total||0,completed=progress?.completed||0;
  return <View style={s.root} accessibilityViewIsModal>
    <ActivityIndicator color="#B55239" size="large"/><Text style={s.title}>{STAGES[progress?.stage]||'Hazırlanıyor'}</Text>
    <Text accessibilityLiveRegion="polite" style={s.text}>{total} hikâyeden {completed} tanesi hazır</Text>
    <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:total||1,now:completed}} style={s.track}><View style={[s.fill,{width:`${total?completed/total*100:0}%`}]}/></View>
    {progress?.mediaType==='video' && progress?.stage==='rendering' && <Text style={s.text}>{Number.isFinite(progress.itemProgress)?`Video: %${Math.round(progress.itemProgress*100)}`:'Video işleniyor…'}</Text>}
    <Text style={s.hint}>Anın hazırlanıyor. Düzenlemelerin taslakta korunur.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Medya export işlemini iptal et" onPress={onCancel} style={s.cancel}><Text style={s.text}>İptal</Text></Pressable>
  </View>;
}
const s=StyleSheet.create({root:{...StyleSheet.absoluteFillObject,zIndex:1000,elevation:1000,backgroundColor:STORY.paper,alignItems:'center',justifyContent:'center',gap:16,paddingHorizontal:32},title:{color:STORY.ink,fontSize:24,fontWeight:'500',textAlign:'center'},text:{color:STORY.ink,fontSize:14},track:{height:4,width:'100%',borderRadius:2,backgroundColor:STORY.line,overflow:'hidden'},fill:{height:4,backgroundColor:'#B55239'},hint:{color:STORY.muted,fontSize:12,textAlign:'center',lineHeight:18},cancel:{minHeight:44,paddingHorizontal:24,borderRadius:24,borderWidth:1,borderColor:STORY.line,justifyContent:'center'}});
