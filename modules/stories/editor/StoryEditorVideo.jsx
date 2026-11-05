import { memo, useEffect, useRef } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

const StoryEditorVideo = memo(function StoryEditorVideo({media,paused,seek,frameRequest,onFrame,onFrameSettled,onReady,onTime,onMetadata,onThumbnails,onError}){
  const callbacks=useRef({onTime,onMetadata,onThumbnails,onError,onFrame,onFrameSettled,onReady});
  useEffect(()=>{callbacks.current={onTime,onMetadata,onThumbnails,onError,onFrame,onFrameSettled,onReady};},[onTime,onMetadata,onThumbnails,onError,onFrame,onFrameSettled,onReady]);
  const player=useVideoPlayer(media.uri,p=>{p.loop=false;p.timeUpdateEventInterval=.2;});
  const range=useRef({start:media.trimStartMs||0,end:media.trimEndMs||media.durationMs,paused});
  useEffect(()=>{range.current={start:media.trimStartMs||0,end:media.trimEndMs||media.durationMs,paused};player.muted=!!media.muted;if(paused)player.pause();else player.play();},[player,media.muted,media.trimStartMs,media.trimEndMs,media.durationMs,paused]);
  useEffect(()=>{if(seek)player.currentTime=seek.at/1000;},[player,seek]);
  useEffect(()=>{const start=(media.trimStartMs||0)/1000,end=(media.trimEndMs||media.durationMs)/1000;if(player.currentTime<start||player.currentTime>end)player.currentTime=start;},[player,media.trimStartMs,media.trimEndMs,media.durationMs]);
  useEffect(()=>{
    if(!frameRequest)return;
    let active=true;
    const capture=async()=>{
      let frames=[];
      try{frames=await player.generateThumbnailsAsync([frameRequest.timeMs/1000],{maxWidth:1080,maxHeight:1920});if(active&&frames[0])await callbacks.current.onFrame?.({image:frames[0],timeMs:frameRequest.timeMs});}
      catch{if(active)callbacks.current.onError?.('Kapak karesi alınamadı. Tekrar deneyebilirsin.');}
      finally{frames.forEach(image=>image.release?.());if(active)callbacks.current.onFrameSettled?.();}
    };
    void capture();
    return()=>{active=false;callbacks.current.onFrameSettled?.();};
  },[player,frameRequest]);
  useEffect(()=>{
    let active=true,thumbs=[],generating=false;
    const metadata=()=>{const track=player.videoTrack;if(player.duration>0)callbacks.current.onMetadata?.({durationMs:Math.round(player.duration*1000),...(track?.size?{width:track.size.width,height:track.size.height}:{})});};
    const generate=async()=>{
      if(generating||player.duration<=0)return;generating=true;
      try{
        const times=Array.from({length:6},(_,i)=>Math.max(0,Math.min(player.duration-.05,player.duration*i/5)));
        const result=await player.generateThumbnailsAsync(times,{maxWidth:140,maxHeight:180});
        if(!active){result.forEach(t=>t.release?.());return;}
        thumbs=result;callbacks.current.onThumbnails?.(result.map((image,index)=>({image,timeMs:Math.round(times[index]*1000)})));
      }catch{if(active)callbacks.current.onThumbnails?.([]);}
    };
    const time=player.addListener('timeUpdate',event=>{
      if(!active)return;
      const {start,end,paused}=range.current;const ms=event.currentTime*1000;
      if(end>start&&ms>=end){player.currentTime=start/1000;if(!paused)player.play();}
      callbacks.current.onTime?.(ms);
    });
    const status=player.addListener('statusChange',event=>{if(event.status==='readyToPlay'){metadata();callbacks.current.onReady?.();void generate();}if(event.status==='error')callbacks.current.onError?.('Video açılamadı. Galeriden yeniden seçebilirsin.');});
    const source=player.addListener('sourceLoad',()=>{metadata();void generate();});
    const end=player.addListener('playToEnd',()=>{player.currentTime=range.current.start/1000;if(!range.current.paused)player.play();});
    const background=AppState.addEventListener('change',value=>{if(value!=='active')player.pause();});
    if(player.status==='readyToPlay'){metadata();callbacks.current.onReady?.();void generate();}
    return()=>{active=false;time.remove();status.remove();source.remove();end.remove();background.remove();callbacks.current.onThumbnails?.([]);thumbs.forEach(t=>t.release?.());};
  },[player]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="fill" nativeControls={false} surfaceType="textureView" allowsPictureInPicture={false}/>;
});
export default StoryEditorVideo;
