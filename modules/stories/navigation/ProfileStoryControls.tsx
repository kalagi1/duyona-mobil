import { useState } from 'react';
import type { ReactNode } from 'react';
import { Alert as NativeAlert, Platform, Pressable, Text } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Alert as AppAlert } from '../../../app/src/lib/feedback/store';
import { useStoryFeed } from '../viewer/useStoryFeed';
import { getStoryControls, setStoryControls, type StoryControls } from '../viewer/safety';
import { storyFeedKey } from '../publish/api';
type Props = {
  userId: number;
  renderTrigger?: (trigger: { busy: boolean; onPress: () => void }) => ReactNode;
};

export default function ProfileStoryControls({userId, renderTrigger}: Props) {
 const [busy,setBusy]=useState(false),client=useQueryClient(),feed=useStoryFeed();
 const Alert = Platform.OS === 'android' ? AppAlert : NativeAlert;
 async function open(){if(busy)return;setBusy(true);try{const data=await getStoryControls(userId);const own=userId===feed.ownerId;
  const change=async(key:keyof Omit<StoryControls,'user_id'>)=>{setBusy(true);try{await setStoryControls(userId,{[key]:!data[key]});await client.invalidateQueries({queryKey:storyFeedKey(feed.ownerId)});}catch{Alert.alert('Kaydedilemedi','Bağlantını kontrol edip tekrar dene.');}finally{setBusy(false);}};
  Alert.alert('Hikâye ayarları','',own?[{text:data.replies_disabled?'Yanıtları aç':'Yanıtları kapat',onPress:()=>void change('replies_disabled')},{text:'İptal',style:'cancel'}]:[
   {text:data.muted?'Sessizden çıkar':'Hikâyelerini sessize al',onPress:()=>void change('muted')},
   {text:'Gizleme seçenekleri',onPress:()=>Alert.alert('Hikâye gizliliği','',[
     {text:data.hidden?'Hikâyelerini yeniden göster':'Hikâyelerini görme',onPress:()=>void change('hidden')},
     {text:data.hide_from?'Hikâyemi göster':'Hikâyemi bu kişiden gizle',onPress:()=>void change('hide_from')},
     {text:'İptal',style:'cancel'},
   ])},
   {text:'İptal',style:'cancel'},
  ]);
 }catch{Alert.alert('Hikâye ayarları açılamadı','Sunucu güncellemesini ve bağlantını kontrol et.');}finally{setBusy(false);}}
 if(!Number.isSafeInteger(userId)||userId<=0)return null;
 if (renderTrigger) return renderTrigger({ busy, onPress: () => void open() });
 return <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void open()} style={{paddingVertical:10,alignItems:'center'}}><Text style={{fontSize:12,color:'#B55239'}}>{busy?'Yükleniyor…':'Hikâye ayarları'}</Text></Pressable>;
}
