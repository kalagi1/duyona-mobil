import { PhotoExportError } from '../adapter.js';
import { base64Bytes } from '../validatePhoto.js';
const bad=message=>{throw new PhotoExportError('INVALID_VIDEO_OUTPUT',message);};
export async function validateVideoFile(uri,expected,{files,probe}){
  const info=await files.getInfoAsync(uri);
  if(!info.exists||info.isDirectory||!Number.isFinite(info.size)||info.size<128)bad('Video dosyası boş veya okunamıyor.');
  const bytes=base64Bytes(await files.readAsStringAsync(uri,{encoding:'base64',position:0,length:32}));
  if(String.fromCharCode(...bytes.slice(4,8))!=='ftyp')bad('Çıktı MP4 dosyası değil.');
  const actual=await probe(uri);
  if(actual.width!==expected.width||actual.height!==expected.height)bad('Video çıktı boyutları farklı.');
  if(Math.abs(actual.durationMs-expected.durationMs)>Math.max(150,2000/expected.fps))bad('Gerçek video süresi seçilen kesme aralığıyla eşleşmiyor.');
  if(actual.hasAudio!==expected.hasAudio)bad('Video ses kanalı beklenen durumla eşleşmiyor.');
  if(!['avc1','h264','video/avc'].includes(actual.codec))bad('H.264 çıktı üretilemedi.');
  if(actual.hasAudio&&!['aac','mp4a','audio/mp4a-latm'].includes(actual.audioCodec))bad('AAC ses çıktısı üretilemedi.');
  if(actual.rotation&&actual.rotation%360!==0)bad('Video yönü normalize edilmedi.');
  return{...actual,uri,fileSize:info.size,mimeType:'video/mp4',format:'mp4'};
}
