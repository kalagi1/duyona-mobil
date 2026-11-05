import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { storyMediaLibrary } from '../media-picker/useStoryMediaLibrary';
import { canReadLibrary, RECENT_ALBUM } from '../media-picker/library';

// Read through the existing repository only when already authorized. Opening
// the camera must never trigger the gallery's initial permission request.
export default function useStoryCameraThumbnail(active) {
  const [thumbnail, setThumbnail] = useState(null);
  useEffect(() => {
    if (!active) return;
    let live = true, revision = 0;
    const refresh = async () => {
      const request = ++revision;
      try {
        const permission = await storyMediaLibrary.permission(false);
        if (!live || request !== revision) return;
        if (!canReadLibrary(permission)) { setThumbnail(null); return; }
        storyMediaLibrary.clearCovers();
        const cover = await storyMediaLibrary.cover(RECENT_ALBUM);
        if (live && request === revision) setThumbnail(cover);
      } catch {
        if (live && request === revision) setThumbnail(null);
      }
    };
    void refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
      else { revision++; setThumbnail(null); }
    });
    return () => { live = false; revision++; subscription.remove(); };
  }, [active]);
  return thumbnail;
}
