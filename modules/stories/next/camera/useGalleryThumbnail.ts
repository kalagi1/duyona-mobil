import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as MediaLibrary from 'expo-media-library/legacy';

/** Permission inspection only. The gallery shortcut must never prompt on entry. */
export function useGalleryThumbnail(active: boolean) {
  const [thumbnail, setThumbnail] = useState<{ uri: string; video: boolean } | null>(null);
  useEffect(() => {
    if (!active || Platform.OS === 'web') return;
    let current = true;
    const load = async () => {
      try {
        const permission = await MediaLibrary.getPermissionsAsync(false, ['photo', 'video']);
        if (!permission.granted && permission.accessPrivileges !== 'limited') { if (current) setThumbnail(null); return; }
        const page = await MediaLibrary.getAssetsAsync({ first: 1, mediaType: ['photo', 'video'], sortBy: [['creationTime', false]] });
        const asset = page.assets[0];
        if (current) setThumbnail(asset ? { uri: asset.uri, video: asset.mediaType === 'video' } : null);
      } catch { if (current) setThumbnail(null); }
    };
    void load();
    const subscription = MediaLibrary.addListener(() => { void load(); });
    return () => { current = false; subscription.remove(); };
  }, [active]);
  return thumbnail;
}
