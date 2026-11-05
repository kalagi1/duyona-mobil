import * as files from 'expo-file-system/legacy';
import { createNativePhotoRenderer } from '../nativeRenderer';
import { releaseNativePhoto, validateNativePhoto } from '../nativeFiles';
import { createVideoExportManager } from './manager';
import { nativeVideoDriver } from './nativeDriver';
import { validateVideoFile } from './validateVideo';
export const validateNativeVideo=(uri,expected)=>validateVideoFile(uri,expected,{files,probe:nativeVideoDriver.probe});
export function createVideoExportService(repository){
  const lateCleanupErrors=[],overlays=createNativePhotoRenderer({release:releaseNativePhoto,onCleanupError:(_,uri)=>lateCleanupErrors.push(uri)});
  const manager=createVideoExportManager({files,temporaryRoot:files.cacheDirectory?`${files.cacheDirectory}story-video-export/`:null,driver:nativeVideoDriver,overlays,validate:validateNativeVideo,validateCover:validateNativePhoto,
    persist:({original,document,artifact,sequenceId,index})=>repository.save({...((original.schema)?document:original),videoExport:artifact,sequenceId,sequenceIndex:index}),
  });return{manager,overlays,lateCleanupErrors};
}
