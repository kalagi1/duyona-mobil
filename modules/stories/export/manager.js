import { adaptPhotoExport, PHOTO_EXPORT_SCHEMA, PhotoExportError } from './adapter.js';
import { createExportCancellation } from './cancellation.js';
import { createExportFileScope } from './temporaryFiles.js';
export function createPhotoExportManager({files,temporaryRoot,renderer,validate,persist,inspectSource,makeId=()=>`export-${Date.now()}-${Math.random().toString(36).slice(2,10)}`,yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0))}){
  let running=false,cancellation=null;
  return {
    get running(){return running;},cancel(){cancellation?.cancel();},
    async exportSequence(items,{onProgress=()=>{},format,quality,transparent=false,width,height,sequenceId,indexOffset=0}={}){
      if(running)throw new PhotoExportError('BUSY','Bir fotoğraf export işlemi zaten sürüyor.');
      if(!Array.isArray(items)||items.some(item=>!item||typeof item!=='object'))throw new PhotoExportError('SEQUENCE','Medya sırası okunamadı.');
      running=true;cancellation=createExportCancellation();const signal=cancellation,id=makeId(),results=[],cleanupErrors=[];
      let processed=0;const total=items.filter(item=>(item.schema?item.source?.type:item.media?.type)==='image').length;
      const progress=(stage,index,extra={})=>{try{onProgress({stage,index,total,completed:processed,percent:total?Math.round(processed/total*100):100,...extra});}catch{/* UI observers cannot invalidate files. */}};
      try{
        for(let index=0;index<items.length;index++){
          const original=items[index],documentId=original.documentId||original.id;
          if((original.schema?original.source?.type:original.media?.type)!=='image'){results.push({index,documentId,status:'skipped',reason:'video-out-of-scope',document:original});continue;}
          if(signal.aborted){results.push({index,documentId,status:'cancelled',document:original});continue;}
          const scope=createExportFileScope(files,temporaryRoot,`${id}-${index}`);let spec;
          try{
            progress('preparing',index);await yieldTask();signal.throwIfAborted();
            spec=adaptPhotoExport(original,{format,quality,transparent,width,height});
            const source=await files.getInfoAsync(spec.sourceUri);if(!source.exists||source.isDirectory)throw new PhotoExportError('SOURCE','Kaynak fotoğraf silinmiş veya erişilemiyor.');
            if(inspectSource){const metadata=await inspectSource(spec.sourceUri,spec.document.media);if(metadata){spec.sourceMetadata=metadata;spec.document.media={...spec.document.media,width:metadata.width,height:metadata.height};}}
            await scope.prepare();signal.throwIfAborted();
            progress('rendering',index);
            const nativeUri=await renderer.render(spec,{signal});scope.track(nativeUri,()=>renderer.release(nativeUri));signal.throwIfAborted();
            const staged=scope.track(scope.path(`photo.${spec.output.format}`));await files.copyAsync({from:nativeUri,to:staged});signal.throwIfAborted();
            progress('validating',index);const output=await validate(staged,spec.output);signal.throwIfAborted();
            const artifact={schema:PHOTO_EXPORT_SCHEMA,revision:1,exportId:`${id}-${index}`,transparent:spec.output.transparent,uri:staged,width:output.width,height:output.height,format:output.format,mimeType:output.mimeType,fileSize:output.fileSize,hasAlphaChannel:output.hasAlphaChannel,orientation:output.orientation,signature:spec.signature,sourceOrientation:spec.sourceMetadata?.orientation??null,createdAt:new Date().toISOString()};
            progress('saving',index);
            const saved=await persist({original,document:spec.document,artifact,sequenceId,index:index+indexOffset,exportId:`${id}-${index}`});
            if(!saved?.photoExport?.uri||saved.photoExport.uri.startsWith(scope.directory)||saved.photoExport.uri===nativeUri)throw new PhotoExportError('PERSISTENCE','Görsel kalıcı taslak alanına kaydedilemedi.');
            // Cancellation during a completed save does not erase a valid, owned file.
            cleanupErrors.push(...(saved.photoExport.cleanupWarnings||[]));
            results.push({index,documentId,status:'success',document:saved,artifact:saved.photoExport,composition:spec.composition});
          }catch(error){cleanupErrors.push(...(error.cleanupErrors||[]));results.push({index,documentId,status:signal.aborted?'cancelled':'failed',document:original,error:{code:error.code||'EXPORT_FAILED',message:error.message||'Fotoğraf dışa aktarılamadı.'}});}
          finally{cleanupErrors.push(...await scope.cleanup());processed++;progress('item-complete',index);}
        }
        const report={schema:'duyona.story.photo-export-report',revision:1,results,successful:results.filter(r=>r.status==='success').length,failed:results.filter(r=>r.status==='failed').length,cancelled:results.filter(r=>r.status==='cancelled').length,skipped:results.filter(r=>r.status==='skipped').length,cleanupErrors};
        progress('complete',items.length,{report});return report;
      }finally{running=false;cancellation=null;}
    },
  };
}
