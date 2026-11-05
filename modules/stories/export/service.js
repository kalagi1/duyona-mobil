import { createPhotoExportManager } from './manager';
import { createNativePhotoRenderer } from './nativeRenderer';
import { photoExportFiles, photoExportCacheRoot, validateNativePhoto, releaseNativePhoto, inspectNativePhotoSource } from './nativeFiles';
export function createPhotoExportService(repository){
  const lateCleanupErrors=[];
  const renderer=createNativePhotoRenderer({release:releaseNativePhoto,onCleanupError:(_,uri)=>lateCleanupErrors.push(uri)});
  const manager=createPhotoExportManager({files:photoExportFiles,temporaryRoot:photoExportCacheRoot,renderer,validate:validateNativePhoto,inspectSource:inspectNativePhotoSource,
    persist:({original,document,artifact,sequenceId,index})=>repository.save({...((original.schema)?document:original),photoExport:artifact,sequenceId,sequenceIndex:index}),
  });
  return {renderer,manager,lateCleanupErrors};
}
