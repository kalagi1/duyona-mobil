import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { createPhotoExportService } from './service';
export default function usePhotoExport(repository){
  const [service]=useState(()=>createPhotoExportService(repository));
  const [progress,setProgress]=useState(null),[running,setRunning]=useState(false),mounted=useRef(false);
  useEffect(()=>{mounted.current=true;const sub=AppState.addEventListener('change',state=>{if(state!=='active')service.manager.cancel();});return()=>{mounted.current=false;sub.remove();service.manager.cancel();};},[service]);
  const run=useCallback(async(documents,options={})=>{
    if(service.manager.running)throw new Error('Fotoğraf export işlemi zaten sürüyor.');
    setRunning(true);setProgress({stage:'preparing',completed:0,total:documents.filter(d=>d.media?.type==='image').length,percent:0});
    try{
      const report=await service.manager.exportSequence(documents,{...options,onProgress:event=>{if(mounted.current)setProgress(event);}});
      report.cleanupErrors.push(...service.lateCleanupErrors.splice(0));return report;
    }finally{if(mounted.current)setRunning(false);}
  },[service]);
  return {run,progress,running,renderer:service.renderer,cancel:service.manager.cancel};
}
