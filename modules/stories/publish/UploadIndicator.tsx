import {useState} from 'react';
import { ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
 const{items,queue,failed,pending,published,recoveryError,retry}=useUploadIndicator(),[open,setOpen]=useState(false);
 if(!items.length&&!recoveryError)return null;
 const current=pending||failed||published,label=current?uploadLabel(current):'Kuyruk okunamadı';
 return <><Pressable accessibilityRole="button" accessibilityLabel={`Story paylaşım kuyruğu: ${label}`} onPress={()=>setOpen(true)} style={s.row}>
  {pending?.phase==='working'?<ActivityIndicator size="small" color="#B55239"/>:<Ionicons name={failed||recoveryError?'alert-circle':published&&!pending?'checkmark-circle':'time-outline'} size={14} color="#B55239"/>}<Text numberOfLines={1} style={s.label}>{label}</Text>
 </Pressable><Modal visible={open} transparent animationType="slide" onRequestClose={()=>setOpen(false)}><View style={s.backdrop}><Pressable accessibilityLabel="Paylaşım kuyruğunu kapat" onPress={()=>setOpen(false)} style={{flex:1}}/><View style={s.sheet}><View style={s.handle}/><Text style={s.title}>Hikâyelerin</Text><ScrollView style={{maxHeight:360}}>
  {items.map((item,index)=><View key={item.job.id} style={s.entry}><View style={{flex:1}}><Text style={s.text}>{index+1}. {uploadLabel(item)}</Text>{item.phase==='error'&&<Text style={s.message}>{item.message}</Text>}{item.phase==='queued'&&item.job.queue?.attempts? <Text style={s.message}>Bağlantı hazır olduğunda yeniden denenecek.</Text>:null}</View>
   {item.phase==='error'&&<Pressable accessibilityLabel="Başarısız Story için yeniden dene" onPress={()=>void queue.retry(item.job.id)} style={s.action}><Text style={s.accent}>Yeniden dene</Text></Pressable>}
   {['error','queued','paused'].includes(item.phase)&&<Pressable accessibilityLabel="Bekleyen Story paylaşımından vazgeç" onPress={()=>void queue.discard(item.job.id)} style={s.action}><Text style={s.muted}>Vazgeç</Text></Pressable>}
  </View>)}
  {recoveryError&&<Pressable onPress={retry} style={s.action}><Text style={s.accent}>Kuyruk okunamadı · Tekrar dene</Text></Pressable>}
 </ScrollView><Pressable onPress={()=>setOpen(false)} style={s.action}><Text style={[s.text,{textAlign:'center'}]}>Kapat</Text></Pressable></View></View></Modal></>;
}
const s=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3,maxWidth:84},label:{color:'#B55239',fontSize:10,fontWeight:'600',flexShrink:1},backdrop:{flex:1,backgroundColor:'#0006'},sheet:{backgroundColor:'#191919',borderTopLeftRadius:24,borderTopRightRadius:24,padding:18,paddingBottom:34},handle:{width:34,height:4,borderRadius:2,backgroundColor:'#777',alignSelf:'center',marginBottom:18},title:{color:'white',fontSize:18,fontWeight:'700',marginBottom:14},entry:{flexDirection:'row',alignItems:'center',gap:5,paddingVertical:12},text:{color:'white',fontSize:14},message:{color:'#bbb',fontSize:12,marginTop:5},action:{padding:10,minHeight:44,justifyContent:'center'},accent:{color:'#efb19e',fontSize:12},muted:{color:'#ccc',fontSize:12}});
