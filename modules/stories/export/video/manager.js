import { adaptVideoExport, VIDEO_EXPORT_SCHEMA } from './adapter.js';
import { createExportCancellation } from '../cancellation.js';
import { createExportFileScope } from '../temporaryFiles.js';
import { PhotoExportError } from '../adapter.js';
export function createVideoExportManager({files,temporaryRoot,driver,overlays,validate,validateCover,persist,makeId=()=>`video-${Date.now()}-${Math.random().toString(36).slice(2,10)}`}){
  let running=false,signal=null;
  return{get running(){return running;},cancel(){signal?.cancel();},async exportSequence(items,{sequenceId,indexOffset=0,onProgress=()=>{}}={}){
    if(running)throw new PhotoExportError('BUSY','Bir video işlemi zaten sürüyor.');
    if(!Array.isArray(items))throw new PhotoExportError('SEQUENCE','Medya sırası geçersiz.');
    running=true;signal=createExportCancellation();const results=[],cleanupErrors=[],id=makeId();let completed=0;
    const total=items.filter(d=>d.media?.type==='video'||d.source?.type==='video').length;
    const progress=(stage,index,itemProgress=null)=>{try{onProgress({stage,index,total,completed,itemProgress,mediaType:'video'});}catch{/* observers cannot invalidate files */}};
    try{for(let index=0;index<items.length;index++){
      const original=items[index],documentId=original.id||original.documentId;
      if((original.media?.type||original.source?.type)!=='video'){results.push({index,documentId,status:'skipped',document:original});continue;}
      if(signal.aborted){results.push({index,documentId,status:'cancelled',document:original});continue;}
      const scope=createExportFileScope(files,temporaryRoot,`${id}-${index}`);
      try{
        progress('preparing',index);const sourceUri=original.media?.uri||original.source?.uri;
        const metadata=await driver.probe(sourceUri,{signal});signal.throwIfAborted();const spec=adaptVideoExport(original,metadata);
        if(files.getFreeDiskStorageAsync){const free=await files.getFreeDiskStorageAsync(),needed=(metadata.fileSize||0)+spec.output.bitrate*spec.output.durationMs/8000*2+32*1024*1024;if(Number.isFinite(free)&&free<needed)throw new PhotoExportError('STORAGE','Video ve kapak için yeterli boş alan yok.');}
        await scope.prepare();const config={jobId:`${id}-${index}`,sourceUri,...spec.output,outputUri:scope.track(scope.path('video.mp4')),coverUri:scope.track(scope.path('cover.jpg')),geometry:spec.geometry,transform:spec.transform,visible:spec.visible,muted:!spec.output.hasAudio,blur:spec.blur,blurRadius:spec.blurRadius,background:spec.background,timeoutMs:180000};
        for(const [key,layers]of [['underlayUri',spec.under],['overlayUri',spec.over]])if(layers.length){
          progress('overlays',index);const raw=await overlays.render({layers,width:spec.output.width,height:spec.output.height,signature:`${spec.signature}-${key}`},{signal});scope.track(raw,()=>overlays.release(raw));signal.throwIfAborted();
          const path=scope.track(scope.path(`${key}.png`));await files.copyAsync({from:raw,to:path});await validateCover(path,{width:spec.output.width,height:spec.output.height,format:'png',transparent:true});config[key]=path;
        }
        signal.throwIfAborted();progress('rendering',index,0);
        const native=await driver.exportVideo(config,{signal,onProgress:value=>progress('rendering',index,Number.isFinite(value)?Math.min(.99,Math.max(0,value)):null)});
        signal.throwIfAborted();progress('validating',index);
        const actual=await validate(config.outputUri,spec.output);
        await validateCover(config.coverUri,{width:spec.output.width,height:spec.output.height,format:'jpg'});signal.throwIfAborted();
        const artifact={...actual,schema:VIDEO_EXPORT_SCHEMA,revision:1,exportId:`${id}-${index}`,coverUri:config.coverUri,coverTimeMs:native.coverTimeMs,sourceCoverTimeMs:spec.output.coverSourceMs,trimStartMs:spec.output.startMs,trimEndMs:spec.output.endMs,sourceUri,sourceDurationMs:metadata.durationMs,requestedBitrate:spec.output.bitrate,signature:spec.signature,createdAt:new Date().toISOString()};
        progress('saving',index);const saved=await persist({original,document:spec.document,artifact,sequenceId,index:index+indexOffset});
        if(!saved?.videoExport?.uri||!saved.videoExport.coverUri||saved.videoExport.uri.startsWith(scope.directory)||saved.videoExport.coverUri.startsWith(scope.directory))throw new PhotoExportError('PERSISTENCE','Video kalıcı taslağa kaydedilemedi.');
        results.push({index,documentId,status:'success',mediaType:'video',document:saved,artifact:saved.videoExport,composition:spec.composition});cleanupErrors.push(...(saved.videoExport.cleanupWarnings||[]));
      }catch(error){cleanupErrors.push(...(error.cleanupErrors||[]));results.push({index,documentId,status:signal.aborted||String(error.code||'').endsWith('CANCELLED')?'cancelled':'failed',mediaType:'video',document:original,error:{code:error.code||'VIDEO_EXPORT_FAILED',message:error.message||'Video oluşturulamadı.'}});}
      finally{cleanupErrors.push(...await scope.cleanup());completed++;progress('item-complete',index);}
    }
    return{schema:'duyona.story.video-export-report',revision:1,results,successful:results.filter(r=>r.status==='success').length,failed:results.filter(r=>r.status==='failed').length,cancelled:results.filter(r=>r.status==='cancelled').length,skipped:results.filter(r=>r.status==='skipped').length,cleanupErrors};
    }finally{running=false;signal=null;}
  }};
}
