import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { createPhotoExportService } from './service';
import { createVideoExportService } from './video/service';
import { createMixedExportManager } from './mixedManager';
export default function useStoryExport(repository){
  const [service]=useState(()=>{const photo=createPhotoExportService(repository),video=createVideoExportService(repository);return{photo,video,manager:createMixedExportManager(photo.manager,video.manager)};});
  const [running,setRunning]=useState(false),[progress,setProgress]=useState(null),mounted=useRef(false);
  useEffect(()=>{mounted.current=true;const sub=AppState.addEventListener('change',value=>{if(value!=='active')service.manager.cancel();});return()=>{mounted.current=false;sub.remove();service.manager.cancel();};},[service]);
  const run=useCallback(async(documents,options)=>{
    if(service.manager.running)throw new Error('Medya export işlemi zaten sürüyor.');setRunning(true);setProgress({stage:'preparing',completed:0,total:documents.length});
    try{const report=await service.manager.exportSequence(documents,{...options,onProgress:p=>{if(mounted.current)setProgress(p);}});report.cleanupErrors.push(...service.photo.lateCleanupErrors.splice(0),...service.video.lateCleanupErrors.splice(0));return report;}
    finally{if(mounted.current)setRunning(false);}
  },[service]);
  return{run,running,progress,cancel:service.manager.cancel,photoRenderer:service.photo.renderer,videoOverlayRenderer:service.video.overlays};
}
