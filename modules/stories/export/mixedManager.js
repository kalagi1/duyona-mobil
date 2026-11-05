import { PhotoExportError } from './adapter.js';
export function createMixedExportManager(photo,video){
  let running=false,cancelled=false;
  return{cancel(){cancelled=true;photo.cancel();video.cancel();},get running(){return running;},async exportSequence(documents,{sequenceId,onProgress=()=>{}}={}){
    if(running)throw new PhotoExportError('BUSY','Medya export işlemi zaten sürüyor.');running=true;cancelled=false;
    const results=[],cleanupErrors=[];
    const emit=p=>{try{onProgress(p);}catch{/* UI observers cannot invalidate a committed artifact. */}};
    try{for(let index=0;index<documents.length;index++){
      const doc=documents[index],mediaType=doc.media.type;
      if(cancelled){results.push({index,documentId:doc.id,status:'cancelled',mediaType,document:doc});continue;}
      const manager=mediaType==='video'?video:photo;
      try{
        const report=await manager.exportSequence([doc],{sequenceId,indexOffset:index,onProgress:p=>{if(!['complete','item-complete'].includes(p.stage))emit({...p,index,completed:index,total:documents.length,mediaType});}});
        if(report.results[0]?.status==='cancelled')cancelled=true;
        results.push({...report.results[0],index,mediaType});cleanupErrors.push(...report.cleanupErrors);
      }catch(error){results.push({index,documentId:doc.id,document:doc,mediaType,status:cancelled?'cancelled':'failed',error:{code:error.code||'EXPORT_FAILED',message:error.message}});}
      emit({stage:'item-complete',completed:index+1,total:documents.length,mediaType});
    }
    return{schema:'duyona.story.export-report',revision:1,results,successful:results.filter(r=>r.status==='success').length,failed:results.filter(r=>r.status==='failed').length,cancelled:results.filter(r=>r.status==='cancelled').length,skipped:results.filter(r=>r.status==='skipped').length,cleanupErrors};
    }finally{running=false;}
  }};
}
