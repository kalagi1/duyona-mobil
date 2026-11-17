import { Image, type ImageProps } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { exportNative } from '../export/native';
import { filterParameters, originalFilter, type FilterSettings } from './model';
export default function FilteredPhoto({ uri, filter, onError, onLoad, ...props }: Omit<ImageProps, 'source'> & { uri: string; filter?: FilterSettings }) {
 const json=JSON.stringify(filterParameters(filter)),original=originalFilter(filter);
 const [result,setResult]=useState<{key:string;uri:string}|null>(null),key=uri+json;
 const errorCallback=useRef(onError);
 useEffect(()=>{errorCallback.current=onError;},[onError]);
 useEffect(()=>{if(original)return;let alive=true;
   try { void exportNative().filterPhotoAsync(uri,json).then(value=>{if(alive)setResult({key,uri:value});}).catch(()=>{if(alive)errorCallback.current?.({error:'Filtre uygulanamadı.'});}); }
   catch { if(alive)errorCallback.current?.({error:'Filtre uygulanamadı.'}); }
   return()=>{alive=false;};
 },[uri,json,key,original]);
 return <Image {...props} source={original?{uri}:result?.key===key?{uri:result.uri}:{uri}} onError={onError} onLoad={event=>{if(original||result?.key===key)onLoad?.(event);}} transition={0}/>;
}
