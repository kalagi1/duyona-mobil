import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
// The installed SDK 57 exposes the paginated API through this compatibility entry.
import * as MediaLibrary from 'expo-media-library/legacy';
import * as FileSystem from 'expo-file-system/legacy';
import { canReadLibrary, createMediaPager, createStoryMediaLibrary, libraryAccessChanged, RECENT_ALBUM } from './library';

export const storyMediaLibrary = createStoryMediaLibrary(MediaLibrary, async uri => {
  const info = await FileSystem.getInfoAsync(uri);
  return info.exists ? info.size ?? null : null;
}, { platform: Platform.OS });

export default function useStoryMediaLibrary(onAccessChange) {
  const [permission, setPermission] = useState(null);
  const [assets, setAssets] = useState([]);
  const [albums, setAlbums] = useState([RECENT_ALBUM]);
  const [album, setAlbum] = useState(RECENT_ALBUM);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [error, setError] = useState('');
  const [albumError, setAlbumError] = useState('');
  const [contentUpdate, setContentUpdate] = useState({ version: 0, reset: true });
  const [coverVersion, setCoverVersion] = useState(0);
  const pager = useMemo(() => createMediaPager(storyMediaLibrary), []);
  const mounted = useRef(false);
  const activeAlbum = useRef(RECENT_ALBUM);
  const permissionRef = useRef(null);
  const refreshToken = useRef(0);
  const callbacks = useRef(onAccessChange);
  useEffect(() => { callbacks.current = onAccessChange; }, [onAccessChange]);

  const load = useCallback(async (nextAlbum, append = false, preserve = false) => {
    if (append && (pager.loading || !pager.hasMore)) return null;
    if (!append && !preserve) { setAssets([]); setAlbum(nextAlbum); activeAlbum.current = nextAlbum; }
    if (preserve) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const page = await pager.load(nextAlbum, append, { preserve });
      if (!mounted.current || !page) return null;
      if (!append) {
        // Snapshot the visible row immediately before replacing metadata.
        await callbacks.current?.(permissionRef.current, { type: 'before-update', reset: !preserve });
        if (!mounted.current || !pager.isCurrent(page) || activeAlbum.current.id !== nextAlbum.id) return null;
        setContentUpdate(previous => ({ version: previous.version + 1, reset: !preserve }));
      }
      setAssets(page.assets);
      return page;
    } catch {
      if (mounted.current) setError('Medya yüklenemedi. Bağlantını kontrol edip tekrar dene.');
      return null;
    } finally {
      if (mounted.current && !pager.loading) { setLoading(false); setRefreshing(false); }
    }
  }, [pager]);

  const refresh = useCallback(async (request = false, reason = 'foreground') => {
    if (!mounted.current) return;
    const token = ++refreshToken.current;
    setCheckingAccess(true);
    setError('');
    try {
      let next = await storyMediaLibrary.permission(false);
      if (request || (next.status === 'undetermined' && next.canAskAgain)) next = await storyMediaLibrary.permission(true);
      if (!mounted.current || token !== refreshToken.current) return;
      const reset = libraryAccessChanged(permissionRef.current, next, reason);
      permissionRef.current = next;
      setPermission(next);
      storyMediaLibrary.clearCovers();
      setCoverVersion(previous => previous + 1);
      if (reset || !canReadLibrary(next)) {
        pager.invalidate();
        setAssets([]);
        setAlbums([RECENT_ALBUM]);
      }
      await callbacks.current?.(next, { type: 'access', reset });
      if (!mounted.current || token !== refreshToken.current) return;
      setCheckingAccess(false);
      if (!canReadLibrary(next)) { setLoading(false); setRefreshing(false); return; }
      const itemsRequest = storyMediaLibrary.albums();
      // Attach an immediate rejection handler while the grid pages are loading.
      const albumResult = itemsRequest.then(items => ({ items }), () => ({ error: true }));
      await load(activeAlbum.current, false, !reset && pager.count > 0);
      const result = await albumResult;
      if (!mounted.current || token !== refreshToken.current) return;
      if (result.error) setAlbumError('Albümler alınamadı. Yeniden dene.');
      else {
        setAlbums(result.items);
        setAlbumError('');
        if (!result.items.some(item => item.id === activeAlbum.current.id)) await load(RECENT_ALBUM);
      }
    } catch {
      if (mounted.current && token === refreshToken.current) {
        pager.invalidate();
        permissionRef.current = null;
        setPermission(null);
        setAssets([]);
        setAlbums([RECENT_ALBUM]);
        storyMediaLibrary.clearCovers();
        void Promise.resolve(callbacks.current?.(null, { type: 'access', reset: true })).catch(() => {});
        setCheckingAccess(false);
        setError('Galeri erişimi açılamadı. İzinlerini kontrol edip tekrar dene.');
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [load, pager]);

  useEffect(() => {
    mounted.current = true;
    let timer = null, pendingReason = 'library';
    void Promise.resolve().then(() => { if (mounted.current) return refresh(false, 'initial'); });
    const schedule = reason => {
      clearTimeout(timer);
      pendingReason = reason === 'permissions' || pendingReason === 'permissions' ? 'permissions' : reason;
      timer = setTimeout(() => { const nextReason = pendingReason; pendingReason = 'library'; if (mounted.current) void refresh(false, nextReason); }, 250);
    };
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') schedule('foreground');
    });
    const changes = MediaLibrary.addListener(event => schedule(event?.hasIncrementalChanges === false ? 'permissions' : 'library'));
    return () => { mounted.current = false; clearTimeout(timer); pager.invalidate(); subscription.remove(); changes.remove(); };
  }, [refresh, pager]);

  const manageAccess = async () => {
    try {
      await MediaLibrary.presentPermissionsPickerAsync(['photo', 'video']);
      await refresh(false, 'permissions');
    } catch {
      if (mounted.current) setError('Erişim seçimi açılamadı. Ayarlardan fotoğraf izinlerini düzenleyebilirsin.');
    }
  };

  const selectAlbum = useCallback(next => { refreshToken.current++; return load(next); }, [load]);
  const loadMore = useCallback(() => load(activeAlbum.current, true), [load]);
  const retry = useCallback(() => load(activeAlbum.current, false, pager.count > 0), [load, pager]);

  return {
    permission, assets, albums, album, loading, refreshing, checkingAccess, error, albumError,
    contentUpdate, coverVersion, refresh, manageAccess,
    selectAlbum, loadMore, retry,
  };
}
