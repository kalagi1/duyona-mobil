import { MAX_COLLAGE_PHOTOS } from '../config';
export type LibraryItem = Readonly<{
  id: string;
  kind: 'photo' | 'video';
  thumbnailUri: string;
  durationMs: number;
}>;
export type LibraryAlbum = Readonly<{ id: string; title: string }>;
export type LibraryPage = Readonly<{ items: readonly LibraryItem[]; nextOffset: number | null }>;
export function togglePhotoSelection(current: readonly LibraryItem[], item: LibraryItem): readonly LibraryItem[] {
  if (current.some(value => value.id === item.id)) return current.filter(value => value.id !== item.id);
  if (item.kind !== 'photo') throw new Error('Kolaj için yalnızca fotoğraf seçebilirsin.');
  if (current.length >= MAX_COLLAGE_PHOTOS) throw new Error('En fazla 6 fotoğraf seçebilirsin.');
  return [...current, item];
}
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
export function galleryAccess(permission: { granted: boolean; canAskAgain: boolean; accessPrivileges?: string }) {
  if (permission.accessPrivileges === 'limited') return 'limited' as const;
  if (permission.granted) return 'full' as const;
  return permission.canAskAgain ? 'denied' as const : 'blocked' as const;
}
export type PhotoSelection = Readonly<{ items: readonly LibraryItem[]; error: string | null }>;
export function photoSelectionReducer(state: PhotoSelection, action: { type: 'reset' } | { type: 'toggle'; item: LibraryItem }): PhotoSelection {
  if (action.type === 'reset') return { items: [], error: null };
  try { return { items: togglePhotoSelection(state.items, action.item), error: null }; }
  catch (error) { return { ...state, error: error instanceof Error ? error.message : 'Seçim yapılamadı.' }; }
}
