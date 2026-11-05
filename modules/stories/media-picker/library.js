export const RECENT_ALBUM = { id: '__recent', title: 'Son eklenenler' };
export const VIDEO_ALBUM = { id: '__videos', title: 'Videolar', mediaType: 'video' };
export const MEDIA_PAGE_SIZE = 60;
export const canReadLibrary = permission => permission?.accessPrivileges !== 'none' && !!(permission?.granted || permission?.accessPrivileges === 'limited');
export function libraryAccessChanged(previous, next, reason = 'library') {
  return !previous || previous.status !== next.status || previous.granted !== next.granted ||
    previous.accessPrivileges !== next.accessPrivileges || reason === 'permissions' || next.accessPrivileges === 'limited';
}
const assetQuery = (album, first, after) => ({
  first,
  mediaType: album.mediaType ? [album.mediaType] : ['photo', 'video'],
  sortBy: [['creationTime', false]],
  ...(album.id !== RECENT_ALBUM.id && album.id !== VIDEO_ALBUM.id ? { album: album.id } : {}),
  ...(after ? { after } : {}),
});
const sameAsset = (a, b) => ['id', 'uri', 'thumbnailUri', 'modificationTime', 'mediaType', 'width', 'height', 'duration'].every(key => a[key] === b[key]);

// Injection keeps native permission, pagination and handoff behavior testable.
export function createStoryMediaLibrary(api, getFileSize = async () => null, { platform } = {}) {
  let permittedTypes = ['photo', 'video'];
  const readAssets = query => {
    const mediaType = query.mediaType.filter(type => permittedTypes.includes(type));
    return mediaType.length ? api.getAssetsAsync({ ...query, mediaType }) : Promise.resolve({ assets: [], totalCount: 0, hasNextPage: false, endCursor: null });
  };
  const covers = new Map(), coverQueue = [];
  let coverGeneration = 0, activeCovers = 0;
  const drainCovers = () => {
    while (activeCovers < 3 && coverQueue.length) {
      const task = coverQueue.shift();
      if (task.generation !== coverGeneration) { task.resolve(null); continue; }
      activeCovers++;
      Promise.resolve().then(task.run).then(task.resolve, task.reject).finally(() => { activeCovers--; drainCovers(); });
    }
  };
  return {
    clearCovers() { covers.clear(); coverGeneration++; drainCovers(); },
    cover(album) {
      if (album.cover) return Promise.resolve(album.cover);
      if (covers.has(album.id)) {
        const cached = covers.get(album.id);
        covers.delete(album.id); covers.set(album.id, cached);
        return cached;
      }
      const promise = new Promise((resolve, reject) => {
        coverQueue.push({ generation: coverGeneration, run: async () => (await readAssets(assetQuery(album, 1))).assets[0] || null, resolve, reject });
      });
      covers.set(album.id, promise);
      if (covers.size > 32) covers.delete(covers.keys().next().value);
      drainCovers();
      void promise.catch(() => { if (covers.get(album.id) === promise) covers.delete(album.id); });
      return promise;
    },
    async permission(request = false) {
      const permission = await (request ? api.requestPermissionsAsync(false, ['photo', 'video']) : api.getPermissionsAsync(false, ['photo', 'video']));
      permittedTypes = canReadLibrary(permission) ? ['photo', 'video'] : [];
      // Android can grant photos while denying videos (or vice versa). The
      // aggregate response alone would otherwise hide the permitted category.
      if (platform === 'android' && !canReadLibrary(permission) && permission.status !== 'undetermined') {
        const categories = await Promise.all(['photo', 'video'].map(type => api.getPermissionsAsync(false, [type])));
        permittedTypes = ['photo', 'video'].filter((_, index) => canReadLibrary(categories[index]));
        if (permittedTypes.length) return { ...permission, status: 'granted', granted: true, accessPrivileges: 'limited', permittedMediaTypes: permittedTypes, partialTypes: true };
      }
      return permission;
    },
    async albums() {
      const [albums, recent, videos] = await Promise.all([
        api.getAlbumsAsync({ includeSmartAlbums: true }),
        readAssets({ first: 1, mediaType: ['photo', 'video'] }),
        readAssets({ first: 1, mediaType: ['video'] }),
      ]);
      return [
        { ...RECENT_ALBUM, assetCount: recent.totalCount, cover: recent.assets?.[0] },
        { ...VIDEO_ALBUM, assetCount: videos.totalCount, cover: videos.assets?.[0] },
        ...albums.filter(album => album.assetCount > 0),
      ];
    },
    page(album = RECENT_ALBUM, after) {
      return readAssets(assetQuery(album, MEDIA_PAGE_SIZE, after));
    },
    async resolve(asset, selectionOrder = 1) {
      const info = await api.getAssetInfoAsync(asset.id, { shouldDownloadFromNetwork: true });
      const uri = info.localUri || info.uri;
      if (!uri || /^(ph|assets-library):/.test(uri)) {
        throw new Error('Bu medya cihazına indirilemedi. İnternet bağlantını kontrol edip tekrar dene.');
      }
      let fileSize = info.fileSize ?? asset.fileSize ?? null;
      if (fileSize == null) {
        try { fileSize = await getFileSize(uri); } catch { /* Some content providers do not expose file size. */ }
      }
      return {
        ...asset,
        assetId: asset.id,
        uri,
        thumbnailUri: asset.thumbnailUri || asset.uri,
        mediaType: asset.mediaType,
        type: asset.mediaType === 'video' ? 'video' : 'image',
        width: info.width ?? asset.width,
        height: info.height ?? asset.height,
        duration: Number(info.duration ?? asset.duration ?? 0) * 1000,
        fileSize,
        selectionOrder,
      };
    },
    async accessibleIds(assets) {
      const results = await Promise.allSettled(assets.map(asset => api.getAssetInfoAsync(asset.id, { shouldDownloadFromNetwork: false })));
      return assets.filter((_, index) => results[index].status === 'fulfilled').map(asset => asset.id);
    },
  };
}

// Album generations cancel stale responses; only already visited pages are
// refreshed, using the same bounded native requests as forward pagination.
export function createMediaPager(library) {
  let generation = 0, cursor = null, more = true, loading = false, assets = [], ids = new Set();
  return {
    invalidate() { generation++; loading = false; cursor = null; more = true; assets = []; ids = new Set(); },
    get loading() { return loading; },
    get hasMore() { return more; },
    get count() { return assets.length; },
    isCurrent(page) { return page.generation === generation; },
    async load(album, append = false, { preserve = false } = {}) {
      if (append && (loading || !more)) return null;
      const token = append ? generation : ++generation;
      const targetCount = preserve ? Math.max(MEDIA_PAGE_SIZE, assets.length) : MEDIA_PAGE_SIZE;
      const oldAssets = preserve ? new Map(assets.map(asset => [asset.id, asset])) : null;
      if (!append && !preserve) { cursor = null; more = true; assets = []; ids = new Set(); }
      loading = true;
      try {
        let nextCursor = append ? cursor : null, hasNextPage = true, totalCount;
        const incoming = [], seen = append ? ids : new Set();
        do {
          const page = await library.page(album, nextCursor);
          if (token !== generation) return null;
          for (const asset of page.assets) {
            if (seen.has(asset.id)) continue;
            seen.add(asset.id);
            const old = oldAssets?.get(asset.id);
            incoming.push(old && sameAsset(old, asset) ? old : asset);
          }
          const progressed = page.endCursor && page.endCursor !== nextCursor;
          nextCursor = page.endCursor;
          hasNextPage = !!(page.hasNextPage && progressed);
          totalCount = page.totalCount;
        } while (preserve && hasNextPage && incoming.length < targetCount);
        cursor = nextCursor;
        more = hasNextPage;
        ids = seen;
        assets = append ? assets.concat(incoming) : incoming;
        return { assets, totalCount, hasNextPage: more, generation: token };
      } catch (error) {
        if (token !== generation) return null;
        throw error;
      } finally {
        if (token === generation) loading = false;
      }
    },
  };
}
