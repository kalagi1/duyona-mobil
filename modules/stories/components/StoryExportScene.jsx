import { useCallback, useEffect, useRef, useState } from 'react';
import ViewShot from 'react-native-view-shot';
import StoryScene from '../editor/StoryScene';

// Only the presentation scene is shared with the editor. Export timing, file
// ownership and the caller's existing publication flow remain independent.
export default function StoryExportScene({ document, width, onComplete, onError }) {
  const shot=useRef(null),started=useRef(false);
  const [loaded,setLoaded]=useState(document.media.visible===false),[backgroundLoaded,setBackgroundLoaded]=useState(!document.backgroundBlur),[laidOut,setLaidOut]=useState(false);
  const capture=useCallback(async()=>{
    try{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      onComplete(await shot.current.capture());
    }catch(error){onError(error);}
  },[onComplete,onError]);
  useEffect(()=>{if(loaded&&backgroundLoaded&&laidOut&&!started.current){started.current=true;void capture();}},[loaded,backgroundLoaded,laidOut,capture]);
  return <ViewShot options={{width:1080,height:1920,format:'jpg',quality:.94,result:'tmpfile'}} ref={shot} onLayout={()=>setLaidOut(true)} style={{width,height:width*16/9,overflow:'hidden'}}><StoryScene document={document} width={width} onMediaLoad={()=>setLoaded(true)} onBackgroundLoad={()=>setBackgroundLoaded(true)} onMediaError={()=>onError(new Error('Fotoğraf hazırlanamadı. Galeriden tekrar seç.'))}/></ViewShot>;
}
