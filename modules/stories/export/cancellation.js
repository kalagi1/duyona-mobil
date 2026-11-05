import { PhotoExportError } from './adapter.js';
export function createExportCancellation(){
  let aborted=false;const listeners=new Set();
  return {get aborted(){return aborted;},throwIfAborted(){if(aborted)throw new PhotoExportError('CANCELLED','Fotoğraf export işlemi iptal edildi.');},subscribe(fn){if(aborted)fn();else listeners.add(fn);return()=>listeners.delete(fn);},cancel(){if(aborted)return;aborted=true;listeners.forEach(fn=>fn());listeners.clear();}};
}
