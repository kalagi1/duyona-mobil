import type { LibraryItem, LibraryPage } from './model';
export type GallerySnapshot = Readonly<{ items: readonly LibraryItem[]; loading: boolean; error: string | null; hasMore: boolean }>;
export function createGalleryPager(load: (album: string | null, offset: number) => Promise<LibraryPage>, onChange: (state: GallerySnapshot) => void) {
  let generation = 0, disposed = false, loading = false;
  let album: string | null = null, offset: number | null = 0;
  let items: readonly LibraryItem[] = [];
  const emit = (error: string | null = null) => { if (!disposed) onChange({ items, loading, error, hasMore: offset !== null }); };
  const next = async () => {
    if (disposed || loading || offset === null) return;
    const token = generation, start = offset;
    loading = true; emit();
    try {
      const page = await load(album, start);
      if (disposed || token !== generation) return;
      if (page.nextOffset !== null && page.nextOffset <= start) throw new Error('Galeri sayfası yenilenemedi.');
      const ids = new Set(items.map(item => item.id));
      items = [...items, ...page.items.filter(item => { if (ids.has(item.id)) return false; ids.add(item.id); return true; })];
      offset = page.nextOffset; loading = false; emit();
    } catch {
      if (disposed || token !== generation) return;
      loading = false; emit('Medya yüklenemedi. Yeniden dene.');
    }
  };
  return {
    next,
    reset(id: string | null) { generation++; album = id; items = []; offset = 0; loading = false; return next(); },
    clear() { generation++; items = []; offset = null; loading = false; emit(); },
    dispose() { disposed = true; generation++; },
  };
}
