import { Image, type ImageProps } from 'expo-image';
import { useEffect, useState } from 'react';
import { exportNative } from '../export/native';
import { filterParameters, originalFilter, type FilterSettings } from './model';
export default function FilteredPhoto({ uri, filter, onError, onLoad, ...props }: Omit<ImageProps, 'source'> & { uri: string; filter?: FilterSettings }) {
 const json=JSON.stringify(filterParameters(filter)),original=originalFilter(filter);
 const [result,setResult]=useState<{key:string;uri:string}|null>(null),key=uri+json;
 useEffect(()=>{if(original)return;let alive=true;const timer=setTimeout(()=>{exportNative().filterPhotoAsync(uri,json).then(value=>{if(alive)setResult({key,uri:value});}).catch(()=>{if(alive)onError?.({error:'Filtre uygulanamadı.'});});},70);return()=>{alive=false;clearTimeout(timer);};},[uri,json,key,original,onError]);
 return <Image {...props} source={original?{uri}:result?{uri:result.uri}:{uri}} onError={onError} onLoad={event=>{if(original||result?.key===key)onLoad?.(event);}} transition={0}/>;
}
