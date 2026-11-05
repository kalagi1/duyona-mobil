import { publishJob, type Job, type PublishIO, type PublishProgress } from './publisher';
import { MAX_AUTOMATIC_ATTEMPTS, retryable, retryDelay } from './retry';
export type QueuedPublication = { job: Job; phase: 'saving' | 'queued' | 'working' | 'paused' | 'error' | 'published'; progress?: PublishProgress; message?: string };
type Dependencies = { initiallyOnline?: boolean; io: (signal: AbortSignal) => PublishIO; save: (job: Job) => Promise<void>; error: (error: unknown) => string; published: (ownerId: number, job: Job) => void; cleanup?: (job:Job)=>Promise<void>; now?:()=>number; random?:()=>number; schedule?:(fn:()=>void,ms:number)=>ReturnType<typeof setTimeout>; clear?:(timer:ReturnType<typeof setTimeout>)=>void };
// A single worker owns render/upload/publish. Screens never own its lifetime.
export function createPublicationQueue(deps: Dependencies) {
 const entries=new Map<string,QueuedPublication>(),listeners=new Set<()=>void>(),saving=new Map<string,Promise<void>>();
 const now=deps.now||Date.now,schedule=deps.schedule||setTimeout,clear=deps.clear||clearTimeout;
 let owner:number|null=null,foreground=false,online=deps.initiallyOnline ?? true,active:{id:string;abort:AbortController}|null=null,timer:ReturnType<typeof setTimeout>|undefined;
 let snapshot:QueuedPublication[]=[];
 const emit=()=>{snapshot=[...entries.values()].filter(e=>e.job.ownerId===owner);listeners.forEach(fn=>fn());};
 const replace=(id:string,patch:Partial<QueuedPublication>)=>{const entry=entries.get(id);if(entry){entries.set(id,{...entry,...patch});emit();}};
 function confirmed(id:string,job:Job){
  replace(id,{job,phase:'published',message:undefined,progress:undefined});
  try{deps.published(job.ownerId,job);}catch{ /* Feed refresh retries on focus. */ }
  void deps.cleanup?.(job).catch(()=>{});
  schedule(()=>{if(entries.get(id)?.phase==='published'){entries.delete(id);emit();}},8000);
 }
 async function work(id:string,abort:AbortController){
  try{
   const entry=entries.get(id)!,io=deps.io(abort.signal);
   const result=await publishJob(entry.job,{...io,save:async job=>{
    const stored={...job,queue:job.story?undefined:{...entries.get(id)!.job.queue!,status:'pending' as const}};
    // Never expose a new stage before it is durable. A failed write preserves
    // the same identity and the previous checkpoint for receipt reconciliation.
    await deps.save(stored);replace(id,{job:stored});
   }},abort.signal,progress=>replace(id,{progress}));
   confirmed(id,{...result,queue:undefined});
  }catch(error){
   const current=entries.get(id);if(!current)return;
   if(abort.signal.aborted)replace(id,{phase:'paused',message:undefined});
   else{
    const attempts=(current.job.queue?.attempts||0)+1,automatic=retryable(error)&&attempts<MAX_AUTOMATIC_ATTEMPTS;
    const message=deps.error(error),job={...current.job,queue:{...current.job.queue!,status:automatic?'pending' as const:'error' as const,message,attempts,nextAttemptAt:automatic?now()+retryDelay(attempts,deps.random):undefined}};
    let stored=true;try{await deps.save(job);}catch{stored=false;}
    replace(id,{job,phase:automatic&&stored?'queued':'error',message:stored?message:'Paylaşım durumu kaydedilemedi. Taslağın korunuyor.'});
   }
  }finally{active=null;pump();}
 }
 function pump(){
  if(timer){clear(timer);timer=undefined;}
  if(active||!foreground||!online||owner===null)return;
  const entriesForOwner=[...entries.values()].filter(e=>e.job.ownerId===owner&&(e.phase==='queued'||e.phase==='paused'));
  // Retry deadlines never start a hot loop; later ready jobs can run meanwhile.
  const entry=entriesForOwner.find(e=>(e.job.queue?.nextAttemptAt||0)<=now());
  if(!entry){const dates=entriesForOwner.map(e=>e.job.queue?.nextAttemptAt||0).filter(n=>n>now());if(dates.length)timer=schedule(pump,Math.min(60000,Math.max(1,Math.min(...dates)-now())));return;}
  const abort=new AbortController();active={id:entry.job.id,abort};replace(entry.job.id,{phase:'working',message:undefined});void work(entry.job.id,abort);
 }
 return{
  subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},getSnapshot:()=>snapshot,
  setOwner(next:number|null){if(next===owner)return;active?.abort.abort();owner=next;emit();pump();},
  setForeground(value:boolean){foreground=value;if(!value)active?.abort.abort();pump();},
  setOnline(value:boolean){online=value;if(!value)active?.abort.abort();emit();pump();},
  async enqueue(job:Job,size:{width:number;height:number}){
   if(job.ownerId!==owner)throw Error('Paylaşım hesabı değişti.');
   if(job.queue?.status==='cancelled')throw Error('Bu paylaşım iptal edilmiş. Taslağın korunuyor.');
   if(saving.has(job.id)){await saving.get(job.id);return;}if(entries.has(job.id))return;
   if(![size.width,size.height].every(n=>Number.isFinite(n)&&n>0&&n<=5000))throw Error('Sahne boyutu geçersiz.');
   const queued={...job,queue:{...size,status:'pending' as const,attempts:0,createdAt:job.queue?.createdAt||now()}};
   entries.set(job.id,{job:queued,phase:'saving'});emit();
   const write=Promise.resolve().then(()=>deps.save(queued));saving.set(job.id,write);
   try{await write;}catch(error){entries.delete(job.id);emit();throw error;}finally{saving.delete(job.id);}
   if(job.story){confirmed(job.id,queued);return;}replace(job.id,{phase:'queued'});pump();
  },
  restore(jobs:Job[],forOwner:number){
   if(owner!==forOwner)return;
   for(const job of jobs){if(job.ownerId!==owner||!job.queue||job.story||job.queue.status==='cancelled'||entries.has(job.id))continue;entries.set(job.id,{job,phase:job.queue.status==='error'?'error':'queued',message:job.queue.message});}emit();pump();
  },
  async retry(id:string){
   const entry=entries.get(id);if(!entry||entry.job.ownerId!==owner||entry.phase!=='error')return;
   const job={...entry.job,queue:{...entry.job.queue!,status:'pending' as const,attempts:0,nextAttemptAt:undefined,message:undefined}};
   replace(id,{phase:'saving'});
   try{await deps.save(job);replace(id,{job,phase:'queued',message:undefined});pump();}catch{replace(id,{phase:'error',message:'Paylaşım durumu kaydedilemedi.'});}
  },
  async discard(id:string){
   const entry=entries.get(id);if(!entry||entry.job.ownerId!==owner||['working','saving','published'].includes(entry.phase))return;
   replace(id,{phase:'saving'});
   const controller=new AbortController(),account=owner;
   try{
    // A publish response may have been lost. Discard is not deletion: check
    // the server before claiming the queued request has been cancelled.
    if(entry.job.publishing){
     if(!online)throw Error('Yayın durumu için internete bağlanıp tekrar dene.');
     const io=deps.io(controller.signal),caps=await io.capabilities();if(caps.ownerId!==account||owner!==account)throw Error('Hesap değişti.');
     const story=await io.receipt(entry.job);if(owner!==account)throw Error('Hesap değişti.');
     if(story){const job={...entry.job,story,queue:undefined};await deps.save(job);confirmed(id,job);return;}
    }
    const job={...entry.job,queue:{...entry.job.queue!,status:'cancelled' as const,nextAttemptAt:undefined}};
    await deps.save(job);entries.delete(id);emit();
   }catch(error){replace(id,{phase:'error',message:deps.error(error)});}finally{pump();}
  },
 };
}
