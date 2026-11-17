import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORY_UI } from '../config';
import StoryProgress from '../ui/StoryProgress';
import {useState} from 'react';
import { ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,View } from 'react-native';
import Ionicons from '../ui/StoryIcon';
import { usePublicationQueue } from './PublicationProvider';
import type {QueuedPublication} from './queue';
export function uploadLabel(item:QueuedPublication){
 if(item.phase==='published')return 'Paylaşıldı';
 if(item.phase==='error')return 'Başarısız';
 if(item.phase==='saving')return 'Hazırlanıyor';
 if(item.phase!=='working')return 'Bekliyor';
 return item.progress?.stage==='rendering'?'Hazırlanıyor':item.progress?.stage==='uploading'?`Yükleniyor · %${Math.round(item.progress.fraction*100)}`:'Yayın doğrulanıyor';
}
export function useUploadIndicator(){
 const{items,queue,recoveryError,reload}=usePublicationQueue();
 const failed=items.find(i=>i.phase==='error'),pending=items.find(i=>i.phase!=='error'&&i.phase!=='published'),published=items.find(i=>i.phase==='published');
 const retry=()=>{if(failed)void queue.retry(failed.job.id);else if(recoveryError)reload();};
 return{items,queue,failed,pending,published,recoveryError,retry};
}
export default function UploadIndicator(){
 const insets=useSafeAreaInsets();
 const{items,queue,failed,pending,published,recoveryError,retry}=useUploadIndicator(),[open,setOpen]=useState(false);
 if(!items.length&&!recoveryError)return null;
 const current=pending||failed||published,label=current?uploadLabel(current):'Kuyruk okunamadı';
 return <><Pressable accessibilityRole="button" accessibilityLabel={`Story paylaşım kuyruğu: ${label}`} onPress={()=>setOpen(true)} style={s.row}>
  <View style={s.statusLine}>{pending?<ActivityIndicator size="small" color={STORY_UI.muted}/>:<Ionicons name={failed||recoveryError?'alert-circle':published?'checkmark':'timer-outline'} size={15} color={failed?'#ffab9c':STORY_UI.muted}/>}<Text numberOfLines={1} style={s.label}>{label}</Text></View>
  {pending&&<View style={s.track}><View style={[s.fill,{width:`${Math.round(Math.max(0,Math.min(1,pending.progress?.fraction??0))*100)}%`}]}/></View>}

 </Pressable><Modal visible={open} transparent animationType="slide" onRequestClose={()=>setOpen(false)}><View style={s.backdrop}><Pressable accessibilityLabel="Paylaşım kuyruğunu kapat" onPress={()=>setOpen(false)} style={{flex:1}}/><View style={[s.sheet,{paddingBottom:Math.max(18,insets.bottom)}]}><View style={s.handle}/><Text style={s.title}>Hikâyelerin</Text><ScrollView style={{maxHeight:360}}>
  {items.map((item,index)=><View key={item.job.id} style={s.entry}><View style={{flex:1}}>{item.phase==='working'?<StoryProgress label={item.progress?.stage==='uploading'?'Yükleniyor':item.progress?.stage==='rendering'?'Hazırlanıyor':'Yayın doğrulanıyor'} fraction={item.progress?.fraction}/>:<Text style={s.text}>{index+1}. {uploadLabel(item)}</Text>}{item.phase==='error'&&<Text style={s.message}>{item.message}</Text>}{item.phase==='queued'&&item.job.queue?.attempts? <Text style={s.message}>Bağlantı hazır olduğunda yeniden denenecek.</Text>:null}</View>
   {item.phase==='error'&&<Pressable accessibilityLabel="Başarısız Story için yeniden dene" onPress={()=>void queue.retry(item.job.id)} style={s.action}><Text style={s.accent}>Yeniden dene</Text></Pressable>}
   {['error','queued','paused'].includes(item.phase)&&<Pressable accessibilityLabel="Bekleyen Story paylaşımından vazgeç" onPress={()=>void queue.discard(item.job.id)} style={s.action}><Text style={s.muted}>Vazgeç</Text></Pressable>}
  </View>)}
  {recoveryError&&<Pressable onPress={retry} style={s.action}><Text style={s.accent}>Kuyruk okunamadı · Tekrar dene</Text></Pressable>}
 </ScrollView><Pressable onPress={()=>setOpen(false)} style={s.action}><Text style={[s.text,{textAlign:'center'}]}>Kapat</Text></Pressable></View></View></Modal></>;
}
const s=StyleSheet.create({row:{minHeight:36,maxWidth:108,justifyContent:'center',gap:5},statusLine:{flexDirection:'row',alignItems:'center',gap:5},label:{color:'#85878d',fontSize:10,fontWeight:'500',flexShrink:1},track:{height:2,borderRadius:1,overflow:'hidden',backgroundColor:'#88888825'},fill:{height:2,borderRadius:1,backgroundColor:'#9d9fa6'},backdrop:{flex:1,backgroundColor:'#0006'},sheet:{backgroundColor:STORY_UI.surface,borderTopLeftRadius:STORY_UI.sheetRadius,borderTopRightRadius:STORY_UI.sheetRadius,padding:18},handle:{width:34,height:4,borderRadius:2,backgroundColor:'#ffffff40',alignSelf:'center',marginBottom:18},title:{color:'white',fontSize:18,fontWeight:'700',marginBottom:14},entry:{flexDirection:'row',alignItems:'center',gap:5,paddingVertical:12},text:{color:'white',fontSize:14},message:{color:STORY_UI.muted,fontSize:12,marginTop:5},action:{padding:10,minHeight:44,justifyContent:'center'},accent:{color:'white',fontSize:12},muted:{color:STORY_UI.muted,fontSize:12}});
