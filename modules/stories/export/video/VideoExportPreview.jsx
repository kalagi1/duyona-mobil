import { STORY } from '../../theme';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Modal from '../../../../app/components/AppModal';
export default function VideoExportPreview({result,onClose}){
  const insets=useSafeAreaInsets(),player=useVideoPlayer(result.artifact.uri,p=>{p.loop=true;});
  useEffect(()=>{player.play();return()=>player.pause();},[player]);
  return <Modal visible presentationStyle="fullScreen" onRequestClose={onClose}><View style={{flex:1,backgroundColor:STORY.media,paddingTop:insets.top,paddingBottom:insets.bottom}}><Pressable accessibilityRole="button" accessibilityLabel="Video çıktısını kapat" onPress={onClose} style={{minHeight:48,paddingHorizontal:20,justifyContent:'center'}}><Text style={{color:'#fff'}}>Kapat · Hikâye önizlemesi</Text></Pressable><VideoView player={player} nativeControls contentFit="contain" style={{flex:1}}/></View></Modal>;
}
