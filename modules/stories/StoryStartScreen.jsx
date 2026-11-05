import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useFocusEffect } from '../../app/src/lib/safeNavigation';
import { storyDraftRepository } from './storage/drafts';
import StoryPage from './components/StoryPage';
import { STORY } from './theme';

export default function StoryStartScreen() {
  const [draft,setDraft]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useFocusEffect(useCallback(()=>{
    let active=true;
    setLoading(true);setError('');
    storyDraftRepository.list().then(items=>{if(active)setDraft([...items].filter(item=>item.publication?.status!=='published').sort((a,b)=>new Date(b.updatedAt)-new Date(a.updatedAt))[0]||null);}).catch(()=>{if(active)setError('Son taslağın şu anda açılamıyor. Taslaklar sayfasından yeniden deneyebilirsin.');}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[]));
  const action=(title,copy,icon,onPress)=><Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={s.action}><View style={s.icon}><Ionicons name={icon} size={25} color={STORY.brand}/></View><View style={s.copy}><Text style={s.title}>{title}</Text><Text style={s.description}>{copy}</Text></View><Ionicons name="chevron-forward" size={18} color={STORY.muted}/></Pressable>;
  return <StoryPage title="Hikâye oluştur" heading="Bir anını paylaş." description="Sana iyi gelen küçük şeyler. Olduğu gibi, senin gözünden.">
    <View style={s.mark}><Ionicons name="leaf-outline" size={54} color={STORY.brand}/><Text style={s.markText}>Her anın bir hikâyesi var.</Text></View>
    {action('Kamerayı aç','Yeni bir fotoğraf veya video çek.','camera-outline',()=>router.push('/story/create'))}
    {action('Galeriden seç','Bir anını hikâyeye dönüştür.','images-outline',()=>router.push({pathname:'/story/create',params:{source:'gallery'}}))}
    {action('Taslakların','Düzenlemelerinle kaldığın yerden devam et.','bookmark-outline',()=>router.push('/profile/story-drafts'))}
    {loading?<ActivityIndicator color={STORY.brand} style={{marginTop:24}}/>:draft?<View style={s.resume}><Text style={s.title}>Bir hikâyen seni bekliyor.</Text><Text style={s.description}>Kaydettiğin son taslağı açıp düzenlemeye devam edebilirsin.</Text><Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/story/create',params:{draft_id:draft.id}})} style={s.resumeButton}><Text style={s.resumeText}>Taslağa devam et</Text><Ionicons name="arrow-forward" size={18} color="#fff"/></Pressable></View>:null}
    {!!error&&<Text accessibilityRole="alert" style={s.description}>{error}</Text>}
  </StoryPage>;
}
const s=StyleSheet.create({mark:{backgroundColor:STORY.soft,borderRadius:22,padding:28,alignItems:'center',gap:16,marginBottom:18},markText:{fontSize:16,color:STORY.muted},action:{minHeight:90,flexDirection:'row',alignItems:'center',gap:14,borderBottomWidth:1,borderColor:STORY.line,paddingVertical:16},icon:{width:52,height:52,borderRadius:26,backgroundColor:STORY.panel,alignItems:'center',justifyContent:'center'},copy:{flex:1,gap:5},title:{fontSize:16,fontWeight:'600',color:STORY.ink},description:{fontSize:13,lineHeight:20,color:STORY.muted},resume:{marginTop:24,gap:10,padding:18,borderRadius:18,backgroundColor:STORY.panel},resumeButton:{minHeight:46,borderRadius:24,paddingHorizontal:18,backgroundColor:STORY.brand,flexDirection:'row',gap:10,alignItems:'center',justifyContent:'center',marginTop:4},resumeText:{color:'#fff',fontSize:14,fontWeight:'600'}});
