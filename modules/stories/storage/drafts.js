import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { createDraftRepository } from './createDraftRepository';
import { validateNativePhoto } from '../export/nativeFiles';
import { validateNativeVideo } from '../export/video/service';

export const storyDraftRepository = createDraftRepository({
  storage: AsyncStorage, files: FileSystem,
  validatePhotoExport: artifact => validateNativePhoto(artifact.uri, artifact),
  validateVideoExport: async artifact => {
    const video = await validateNativeVideo(artifact.uri,artifact);
    await validateNativePhoto(artifact.coverUri,{width:artifact.width,height:artifact.height,format:'jpg'});
    return video;
  },
  root: `${FileSystem.documentDirectory}story-documents/`,
});
