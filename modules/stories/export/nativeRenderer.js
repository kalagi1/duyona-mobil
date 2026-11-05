import { PhotoExportError } from './adapter.js';
export function createNativePhotoRenderer({release,timeoutMs=60000,onCleanupError=()=>{}}){
  let current=null,attached=0;const listeners=new Set();
  const notify=()=>listeners.forEach(fn=>fn());
  const releaseLate=uri=>{void Promise.resolve().then(()=>release(uri)).catch(error=>onCleanupError(error,uri));};
  const finish=(job,error,uri)=>{
    if(current!==job){if(uri)releaseLate(uri);return;}
    current=null;clearTimeout(job.timer);job.unsubscribe?.();notify();
    if(error)job.reject(error);else job.resolve(uri);
  };
  return {
    subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},getSnapshot:()=>current,release,
    attach(){attached++;return()=>{attached--;if(!attached&&current)finish(current,new PhotoExportError('RENDERER_UNMOUNTED','Export ekranı kapatıldı.'));};},
    render(spec,{signal}={}){
      if(!attached)return Promise.reject(new PhotoExportError('NO_RENDERER','Fotoğraf render alanı hazır değil.'));
      if(current)return Promise.reject(new PhotoExportError('RENDERER_BUSY','Render alanı başka bir fotoğrafı hazırlıyor.'));
      signal?.throwIfAborted();
      return new Promise((resolve,reject)=>{
        const job={spec,resolve,reject};current=job;
        job.complete=uri=>finish(job,null,uri);job.fail=error=>finish(job,error);
        job.timer=setTimeout(()=>finish(job,new PhotoExportError('RENDER_TIMEOUT','Fotoğraf hazırlanması zaman aşımına uğradı. Tekrar deneyebilirsin.')),timeoutMs);
        job.unsubscribe=signal?.subscribe(()=>finish(job,new PhotoExportError('CANCELLED','Fotoğraf export işlemi iptal edildi.')));
        notify();
      });
    },
  };
}
