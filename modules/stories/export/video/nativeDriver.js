import { requireOptionalNativeModule } from 'expo';
import { processColor } from 'react-native';
import { PhotoExportError } from '../adapter';
const module=requireOptionalNativeModule('DuyonaStoryVideo');
function required(){if(!module)throw new PhotoExportError('NATIVE_BUILD_REQUIRED','Video export modülü bu uygulama derlemesinde yok. Yeni iOS/Android development build kurmalısın. Expo Go desteklenmiyor.');return module;}
export const nativeVideoDriver={
  async probe(uri,{signal,timeoutMs=15000}={}){
    const native=required();signal?.throwIfAborted();let timer,unsubscribe;
    const stopped=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new PhotoExportError('TIMEOUT','Video bilgisi zaman aşımına uğradı.')),timeoutMs);
      unsubscribe=signal?.subscribe(()=>reject(new PhotoExportError('CANCELLED','Video işlemi iptal edildi.')));
    });
    // Probe is read-only: a late result after timeout cannot create output files.
    try{return await Promise.race([native.probe(uri),stopped]);}catch(error){if(['TIMEOUT','CANCELLED'].includes(error.code))throw error;throw new PhotoExportError('CORRUPT_VIDEO','Video açılamadı. Dosya bozuk, erişilemiyor veya codec desteklenmiyor.');}finally{clearTimeout(timer);unsubscribe?.();}
  },
  async exportVideo(config,{signal,onProgress=()=>{}}={}){
    const native=required(),color=processColor(config.background||'#171416');
    if(typeof color!=='number')throw new PhotoExportError('BACKGROUND','Arka plan rengi çözümlenemedi.');
    const alpha=(color>>>24)/255,backgroundRGBA=[((color>>>16)&255)/255*alpha,((color>>>8)&255)/255*alpha,(color&255)/255*alpha,1];
    signal?.throwIfAborted();
    const listener=native.addListener('onProgress',event=>{if(event.jobId===config.jobId)onProgress(event.progress);});
    // Submit before subscribing so an abort cannot overtake registration on the native queue.
    const pending=native.exportVideo({...config,backgroundRGBA});
    const unsubscribe=signal?.subscribe(()=>{void native.cancel(config.jobId).catch(()=>{});});
    try{return await pending;}finally{unsubscribe?.();listener.remove();}
  },
};
