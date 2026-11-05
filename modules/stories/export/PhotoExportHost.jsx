import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import PhotoExportScene from './PhotoExportScene';
export default function PhotoExportHost({renderer}){
  const job=useSyncExternalStore(renderer.subscribe,renderer.getSnapshot,renderer.getSnapshot);
  useEffect(()=>renderer.attach(),[renderer]);
  if(!job)return null;
  // Mounted under the progress overlay: never opacity:0, display:none, a
  // virtualized row, or captureScreen (which could capture unrelated controls).
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={s.host}><PhotoExportScene key={job.spec.signature} job={job}/></View>;
}
const s=StyleSheet.create({host:{position:'absolute',top:0,left:0,overflow:'visible'}});
