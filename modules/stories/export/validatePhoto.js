import { PhotoExportError } from './adapter.js';
const bad=message=>{throw new PhotoExportError('INVALID_OUTPUT',message);};
export function base64Bytes(value){
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',text=value.replace(/\s/g,'');
  if(text.length%4||/[^A-Za-z0-9+/=]/.test(text))bad('Çıktı dosyası okunamadı.');
  const bytes=[];for(let i=0;i<text.length;i+=4){const a=alphabet.indexOf(text[i]),b=alphabet.indexOf(text[i+1]),c=alphabet.indexOf(text[i+2]),d=alphabet.indexOf(text[i+3]);bytes.push((a<<2)|(b>>4));if(text[i+2]!=='=')bytes.push(((b&15)<<4)|(c>>2));if(text[i+3]!=='=')bytes.push(((c&3)<<6)|d);}return Uint8Array.from(bytes);
}
const u16=(bytes,offset,little=false)=>little?bytes[offset]|bytes[offset+1]<<8:bytes[offset]<<8|bytes[offset+1];
const u32=(bytes,offset,little=false)=>little?(bytes[offset]|bytes[offset+1]<<8|bytes[offset+2]<<16|bytes[offset+3]<<24)>>>0:(bytes[offset]*16777216+(bytes[offset+1]<<16)+(bytes[offset+2]<<8)+bytes[offset+3])>>>0;
function exifOrientation(bytes,start,end){
  if(end-start<14||String.fromCharCode(...bytes.slice(start,start+6))!=='Exif\0\0')return 1;
  const base=start+6,little=bytes[base]===0x49&&bytes[base+1]===0x49;
  if(!little&&!(bytes[base]===0x4d&&bytes[base+1]===0x4d))bad('JPEG yön bilgisi geçersiz.');
  const ifd=base+u32(bytes,base+4,little);if(ifd+2>end)bad('JPEG yön bilgisi eksik.');
  const count=u16(bytes,ifd,little);for(let i=0;i<count;i++){const at=ifd+2+i*12;if(at+12>end)bad('JPEG yön bilgisi eksik.');if(u16(bytes,at,little)===0x112)return u16(bytes,at+8,little);}return 1;
}
export function inspectImageHeader(bytes){
  if(bytes.length>=33&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)){
    if(u32(bytes,8)!==13||String.fromCharCode(...bytes.slice(12,16))!=='IHDR')bad('PNG başlığı geçersiz.');
    const colorType=bytes[25];let alpha=colorType===4||colorType===6;
    for(let at=8;at+12<=bytes.length;){const length=u32(bytes,at),kind=String.fromCharCode(...bytes.slice(at+4,at+8));if(kind==='tRNS')alpha=true;if(length>bytes.length-at-12)break;at+=length+12;}
    return {format:'png',width:u32(bytes,16),height:u32(bytes,20),hasAlphaChannel:alpha,orientation:1};
  }
  if(bytes[0]===0xff&&bytes[1]===0xd8){
    let width,height,orientation=1;
    for(let at=2;at+4<=bytes.length;){
      if(bytes[at]!==0xff)bad('JPEG işaretçisi geçersiz.');while(bytes[at]===0xff)at++;const marker=bytes[at++];
      if(marker===0xda||marker===0xd9)break;if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
      const length=u16(bytes,at);if(length<2)bad('JPEG bölüm uzunluğu geçersiz.');if(at+length>bytes.length)break;
      if(marker===0xe1)orientation=exifOrientation(bytes,at+2,at+length);
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){if(length<8)bad('JPEG ölçüleri eksik.');height=u16(bytes,at+3);width=u16(bytes,at+5);}
      at+=length;
    }
    if(!width||!height)bad('JPEG ölçüleri okunamadı.');return {format:'jpg',width,height,hasAlphaChannel:false,orientation};
  }
  bad('Dosya JPEG veya PNG görseli değil.');
}
export async function validatePhotoFile(uri,expected,{files,decodeProbe}){
  const info=await files.getInfoAsync(uri);
  if(!info.exists||info.isDirectory||!Number.isFinite(info.size)||info.size<32)bad('Çıktı dosyası boş veya erişilemiyor.');
  const bytes=base64Bytes(await files.readAsStringAsync(uri,{encoding:'base64',position:0,length:Math.min(info.size,262144)}));
  const header=inspectImageHeader(bytes);
  if(header.format!==expected.format)bad('Üretilen dosyanın formatı istenen formatla eşleşmiyor.');
  if(header.width!==expected.width||header.height!==expected.height)bad('Üretilen görselin piksel ölçüleri yanlış.');
  if(header.orientation!==1)bad('Çıktının EXIF yön bilgisi normalize edilmemiş.');
  if(expected.transparent&&!header.hasAlphaChannel)bad('Şeffaf çıktı için alfa kanalı bulunamadı.');
  const length=header.format==='png'?12:2,tail=base64Bytes(await files.readAsStringAsync(uri,{encoding:'base64',position:info.size-length,length}));
  if(header.format==='jpg'&&(tail[0]!==255||tail[1]!==217))bad('JPEG dosyası tamamlanmamış.');
  if(header.format==='png'&&!([0,0,0,0,73,69,78,68,174,66,96,130].every((v,i)=>tail[i]===v)))bad('PNG dosyası tamamlanmamış.');
  if(typeof decodeProbe!=='function')bad('Görsel çözücü doğrulaması kullanılamıyor.');
  try{await decodeProbe(uri);}catch{bad('Üretilen görsel çözümlenemedi.');}
  return {...header,uri,fileSize:info.size,mimeType:header.format==='png'?'image/png':'image/jpeg'};
}
