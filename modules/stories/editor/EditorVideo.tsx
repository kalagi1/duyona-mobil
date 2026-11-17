/* eslint-disable react-hooks/immutability -- Expo VideoPlayer uses native setters for volume, mute and seeking. */
import NativePreview, { filtersAvailable } from '../filters/NativePreview';
import { filterParameters, type FilterSettings } from '../filters/model';
import { useState, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useImperativeHandle, type Ref } from 'react';
import { AppState, StyleSheet } from 'react-native';
export type VideoControl = { seek: (seconds: number) => void; toggle: () => void; play: () => void; pause: () => void; restart: () => void; clock: () => { time: number; playing: boolean } | null };
export type VideoState = Readonly<{ ready: boolean; playing: boolean; error: boolean }>;
function OriginalVideo({ uri, muted, volume = 1, controlRef, onState }: { uri: string; muted: boolean; volume?: number; controlRef: Ref<VideoControl>; onState: (value: VideoState) => void }) {
  const player = useVideoPlayer({ uri }, value => { value.loop = true; value.muted = muted; value.volume = volume; value.audioMixingMode = 'mixWithOthers'; value.staysActiveInBackground = false; if (AppState.currentState === 'active') value.play(); });
  const pause = useCallback(() => { try { player.pause(); } catch { /* Expo may already have released the native player. */ } }, [player]);
  useImperativeHandle(controlRef, () => ({ seek: seconds => { try { player.pause(); player.currentTime = seconds; } catch { /* Native release. */ } }, toggle: () => { try { if (player.playing) player.pause(); else if (AppState.currentState === 'active') player.play(); } catch { /* Navigation may have released the player. */ } }, play: () => { try { if (AppState.currentState === 'active') player.play(); } catch { /* Native release. */ } }, pause, restart: () => { try { player.currentTime = 0; if (AppState.currentState === 'active') player.play(); } catch { /* Native release. */ } }, clock: () => { try { return { time: player.currentTime, playing: player.playing && player.status === 'readyToPlay' }; } catch { return null; } } }), [player, pause]);
  useEffect(() => {
    try {
      // The Expo player deliberately exposes mutable native audio properties.
      player.muted = muted;
      player.volume = volume;
    } catch { /* Ignore a queued mute update after native release. */ }
  }, [player, muted, volume]);
  useEffect(() => {
    const report = () => onState({ ready: player.status === 'readyToPlay', playing: player.playing, error: player.status === 'error' });
    const status = player.addListener('statusChange', report);
    const playback = player.addListener('playingChange', report);
    report();
    return () => { status.remove(); playback.remove(); };
  }, [player, onState]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') pause(); }); return () => sub.remove(); }, [pause]);
  useFocusEffect(useCallback(() => pause, [pause]));
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="fill" nativeControls={false} surfaceType="textureView" />;
}

export default function EditorVideo(props: {uri:string;muted:boolean;volume?:number;filter?:FilterSettings;controlRef:Ref<VideoControl>;onState:(value:VideoState)=>void}){return filtersAvailable()?<FilteredVideo {...props}/>:<OriginalVideo {...props}/>;}
function FilteredVideo({uri,muted,volume=1,filter,controlRef,onState}:{uri:string;muted:boolean;volume?:number;filter?:FilterSettings;controlRef:Ref<VideoControl>;onState:(value:VideoState)=>void}){
 const audioTimeline = useRef<{time:number;playing:boolean}|null>(null);
 const nativeState = useRef<VideoState>({ready:false,playing:false,error:false});
 const [seekTime, setSeekTime] = useState<number>();
 const [restartToken,setRestartToken]=useState(0);
 const [paused,setPaused]=useState(false),[active,setActive]=useState(AppState.currentState==='active');
 useImperativeHandle(controlRef,()=>({seek: seconds => { setPaused(true); setSeekTime(seconds); }, toggle:()=>setPaused(v=>!v),play:()=>setPaused(false),pause:()=>setPaused(true),restart:()=>{setPaused(false);setRestartToken(v=>v+1);},clock:()=>audioTimeline.current}),[]);
 useEffect(()=>{const sub=AppState.addEventListener('change',s=>setActive(s==='active'));return()=>sub.remove();},[]);
 useFocusEffect(useCallback(()=>()=>setPaused(true),[]));
 return <NativePreview volume={volume} onClock={event=>{audioTimeline.current=event.nativeEvent;onState({...nativeState.current,playing:event.nativeEvent.playing});}} sourceUri={uri} muted={muted} restartToken={restartToken} {...(seekTime === undefined ? {} : { seekTime })} paused={paused||!active} filterJSON={JSON.stringify(filterParameters(filter))} style={StyleSheet.absoluteFill} onState={event=>{nativeState.current=event.nativeEvent;onState(event.nativeEvent);}}/>;
}
