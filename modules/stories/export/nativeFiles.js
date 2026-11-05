import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import { releaseCapture } from 'react-native-view-shot';
import { validatePhotoFile, base64Bytes, inspectImageHeader } from './validatePhoto.js';
export const photoExportFiles=FileSystem;
export async function decodePhotoProbe(uri){
  const image=await Image.loadAsync(uri,{maxWidth:32,maxHeight:32});
  try{if(!(image.width>0&&image.height>0))throw new Error('Empty image');}finally{image.release?.();}
}
export const validateNativePhoto=(uri,expected)=>validatePhotoFile(uri,expected,{files:FileSystem,decodeProbe:decodePhotoProbe});
export async function releaseNativePhoto(uri){releaseCapture(uri);await FileSystem.deleteAsync(uri,{idempotent:true});}
export const photoExportCacheRoot=FileSystem.cacheDirectory?`${FileSystem.cacheDirectory}story-photo-export/`:null;

export async function inspectNativePhotoSource(uri,fallback){
  try{
    const info=await FileSystem.getInfoAsync(uri),bytes=base64Bytes(await FileSystem.readAsStringAsync(uri,{encoding:'base64',position:0,length:Math.min(info.size,262144)}));
    const header=inspectImageHeader(bytes),swapped=header.orientation>=5&&header.orientation<=8;
    return {...header,width:swapped?header.height:header.width,height:swapped?header.width:header.height};
  }catch{return {width:fallback.width||0,height:fallback.height||0,orientation:null};}
}
